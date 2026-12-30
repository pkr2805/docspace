from __future__ import annotations

import uuid
from pathlib import Path
from typing import Literal

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    Query,
    Response,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, joinedload

from app.acl import (
    get_access_role,
    require_edit_access,
    require_owner_access,
    require_read_access,
)
from app.auth import get_current_user, get_ws_user
from app.config import get_settings
from app.database import get_db, get_session_factory
from app.errors import AppError
from app.models import (
    Document,
    DocumentAttachment,
    DocumentShare,
    DocumentVersion,
    User,
    utcnow,
)
from app.schemas import (
    AccessRole,
    DocumentAttachmentOut,
    DocumentCreateRequest,
    DocumentDetailOut,
    DocumentListOut,
    DocumentSummaryOut,
    DocumentSyncOut,
    DocumentUpdateRequest,
    DocumentVersionOut,
    ShareCreateRequest,
    ShareOut,
    SharesListOut,
    ShareUpdateRequest,
    UserOut,
)
from app.services.document_json import (
    compute_snippet,
    compute_word_count,
    empty_document_json,
    extract_plain_text,
    validate_and_sanitize_doc,
)
from app.services.importer import derive_document_title, parse_uploaded_file
from app.services.realtime import ws_manager

router = APIRouter(prefix="/api/documents", tags=["documents"])

MAX_VERSIONS_PER_DOC = 25
BLOCKED_ATTACHMENT_EXTENSIONS = {
    ".exe",
    ".bat",
    ".cmd",
    ".sh",
    ".ps1",
    ".vbs",
    ".js",
    ".mjs",
    ".html",
    ".htm",
    ".svg",
}


def _load_document_or_404(db: Session, document_id: str) -> Document:
    stmt = (
        select(Document)
        .options(
            joinedload(Document.owner),
            joinedload(Document.editor),
            joinedload(Document.shares).joinedload(DocumentShare.user),
        )
        .where(Document.id == document_id)
    )
    doc = db.scalars(stmt).unique().first()
    if doc is None:
        raise AppError(
            status_code=404,
            code="DOCUMENT_NOT_FOUND",
            message="Document not found.",
        )
    return doc


def _counts_for_document(db: Session, document_id: str) -> tuple[int, int]:
    att_count = (
        db.scalar(
            select(func.count(DocumentAttachment.id)).where(
                DocumentAttachment.document_id == document_id
            )
        )
        or 0
    )
    ver_count = (
        db.scalar(
            select(func.count(DocumentVersion.id)).where(
                DocumentVersion.document_id == document_id
            )
        )
        or 0
    )
    return int(att_count), int(ver_count)


def _attachment_counts_map(db: Session, doc_ids: list[str]) -> dict[str, int]:
    if not doc_ids:
        return {}
    rows = db.execute(
        select(DocumentAttachment.document_id, func.count(DocumentAttachment.id))
        .where(DocumentAttachment.document_id.in_(doc_ids))
        .group_by(DocumentAttachment.document_id)
    ).all()
    return {doc_id: int(cnt) for doc_id, cnt in rows}


def _to_share_out(share: DocumentShare) -> ShareOut:
    role: Literal["viewer", "editor"] = "editor" if share.role == "editor" else "viewer"
    return ShareOut(
        user=UserOut.model_validate(share.user),
        role=role,
        created_at=share.created_at,
    )


def _to_summary(
    doc: Document, access_role: AccessRole, attachment_count: int = 0
) -> DocumentSummaryOut:
    return DocumentSummaryOut(
        id=doc.id,
        title=doc.title,
        snippet=compute_snippet(doc.plain_text),
        word_count=compute_word_count(doc.plain_text),
        revision=doc.revision,
        access_role=access_role,
        owner=UserOut.model_validate(doc.owner),
        collaborators=[_to_share_out(s) for s in doc.shares],
        attachment_count=attachment_count,
        updated_at=doc.updated_at,
        created_at=doc.created_at,
    )


def _to_detail(
    db: Session, doc: Document, access_role: AccessRole
) -> DocumentDetailOut:
    att_count, ver_count = _counts_for_document(db, doc.id)
    return DocumentDetailOut(
        id=doc.id,
        title=doc.title,
        content_json=doc.content_json,
        plain_text=doc.plain_text,
        word_count=compute_word_count(doc.plain_text),
        revision=doc.revision,
        access_role=access_role,
        owner=UserOut.model_validate(doc.owner),
        last_edited_by_user=UserOut.model_validate(doc.editor) if doc.editor else None,
        collaborators=[_to_share_out(s) for s in doc.shares],
        attachment_count=att_count,
        version_count=ver_count,
        updated_at=doc.updated_at,
        created_at=doc.created_at,
    )


def _record_version_snapshot(
    db: Session,
    doc: Document,
    author_id: str | None,
) -> None:
    db.add(
        DocumentVersion(
            id=f"ver-{uuid.uuid4().hex[:12]}",
            document_id=doc.id,
            revision=doc.revision,
            title=doc.title,
            content_json=doc.content_json,
            plain_text=doc.plain_text,
            created_by=author_id,
            created_at=utcnow(),
        )
    )
    db.flush()
    old_versions = db.scalars(
        select(DocumentVersion)
        .where(DocumentVersion.document_id == doc.id)
        .order_by(DocumentVersion.revision.desc())
        .offset(MAX_VERSIONS_PER_DOC)
    ).all()
    for stale in old_versions:
        db.delete(stale)


def _sanitize_attachment_filename(raw_name: str | None) -> str:
    base = Path(raw_name or "attachment").name
    cleaned = " ".join(base.replace("\r", " ").replace("\n", " ").split()).strip()
    if not cleaned:
        return "attachment"
    return cleaned[:180]


@router.get("", response_model=DocumentListOut)
def list_documents(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentListOut:
    owned_stmt = (
        select(Document)
        .options(
            joinedload(Document.owner),
            joinedload(Document.shares).joinedload(DocumentShare.user),
        )
        .where(Document.owner_id == user.id)
        .order_by(Document.updated_at.desc())
    )
    owned_docs = db.scalars(owned_stmt).unique().all()

    shared_stmt = (
        select(Document, DocumentShare.role)
        .join(DocumentShare, DocumentShare.document_id == Document.id)
        .options(
            joinedload(Document.owner),
            joinedload(Document.shares).joinedload(DocumentShare.user),
        )
        .where(DocumentShare.user_id == user.id)
        .order_by(Document.updated_at.desc())
    )
    shared_rows = db.execute(shared_stmt).unique().all()

    all_ids = [d.id for d in owned_docs] + [d.id for d, _ in shared_rows]
    att_map = _attachment_counts_map(db, all_ids)

    return DocumentListOut(
        owned=[_to_summary(doc, "owner", att_map.get(doc.id, 0)) for doc in owned_docs],
        shared=[
            _to_summary(
                doc,
                "editor" if role == "editor" else "viewer",
                att_map.get(doc.id, 0),
            )
            for doc, role in shared_rows
        ],
    )


@router.post("", response_model=DocumentDetailOut, status_code=status.HTTP_201_CREATED)
def create_document(
    payload: DocumentCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentDetailOut:
    raw_content = payload.content_json if payload.content_json is not None else empty_document_json()
    content_json = validate_and_sanitize_doc(raw_content)
    plain_text = extract_plain_text(content_json)
    now = utcnow()
    doc = Document(
        id=f"doc-{uuid.uuid4().hex[:12]}",
        owner_id=user.id,
        title=payload.title,
        content_json=content_json,
        plain_text=plain_text,
        revision=1,
        last_edited_by=user.id,
        created_at=now,
        updated_at=now,
    )
    db.add(doc)
    db.flush()
    _record_version_snapshot(db, doc, user.id)
    db.commit()
    reloaded = _load_document_or_404(db, doc.id)
    return _to_detail(db, reloaded, "owner")


@router.post("/import", response_model=DocumentDetailOut, status_code=status.HTTP_201_CREATED)
async def import_document(
    file: UploadFile = File(...),
    title: str | None = Form(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentDetailOut:
    settings = get_settings()
    raw_bytes = await file.read(settings.max_upload_bytes + 1)
    if len(raw_bytes) > settings.max_upload_bytes:
        raise AppError(
            status_code=400,
            code="FILE_TOO_LARGE",
            message="File exceeds the 5 MB upload limit.",
        )

    derived_title, content_json = parse_uploaded_file(file.filename, raw_bytes)
    final_title = (
        derive_document_title(file.filename, title)
        if (title and title.strip())
        else derived_title
    )
    plain_text = extract_plain_text(content_json)
    now = utcnow()

    doc = Document(
        id=f"doc-{uuid.uuid4().hex[:12]}",
        owner_id=user.id,
        title=final_title,
        content_json=content_json,
        plain_text=plain_text,
        revision=1,
        last_edited_by=user.id,
        created_at=now,
        updated_at=now,
    )
    db.add(doc)
    db.flush()
    _record_version_snapshot(db, doc, user.id)
    db.commit()
    reloaded = _load_document_or_404(db, doc.id)
    return _to_detail(db, reloaded, "owner")


@router.websocket("/ws/{document_id}")
async def document_websocket(websocket: WebSocket, document_id: str) -> None:
    session_factory = get_session_factory()
    with session_factory() as db:
        user = get_ws_user(websocket, db)
        if user is None:
            await websocket.close(code=4401)
            return
        try:
            doc = _load_document_or_404(db, document_id)
        except AppError:
            await websocket.close(code=4404)
            return
        if get_access_role(doc, user) is None:
            await websocket.close(code=4403)
            return
        initial_rev = doc.revision

    await ws_manager.connect(document_id, websocket)
    try:
        await websocket.send_json({"type": "connected", "revision": initial_rev})
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    finally:
        await ws_manager.disconnect(document_id, websocket)


@router.get("/{document_id}/sync", response_model=DocumentSyncOut)
def sync_document(
    document_id: str,
    since_revision: int = Query(default=0, ge=0),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentSyncOut:
    doc = _load_document_or_404(db, document_id)
    role = require_read_access(doc, user)
    changed = doc.revision != since_revision
    return DocumentSyncOut(
        changed=changed,
        revision=doc.revision,
        access_role=role,  # type: ignore[arg-type]
        updated_at=doc.updated_at,
        document=_to_detail(db, doc, role) if changed else None,  # type: ignore[arg-type]
    )


@router.get("/{document_id}", response_model=DocumentDetailOut)
def get_document(
    document_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentDetailOut:
    doc = _load_document_or_404(db, document_id)
    role = require_read_access(doc, user)
    return _to_detail(db, doc, role)  # type: ignore[arg-type]


@router.patch("/{document_id}", response_model=DocumentDetailOut)
async def update_document(
    document_id: str,
    payload: DocumentUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentDetailOut:
    doc = _load_document_or_404(db, document_id)
    role = require_edit_access(doc, user)

    if payload.title is None and payload.content_json is None:
        return _to_detail(db, doc, role)  # type: ignore[arg-type]

    values: dict[str, object] = {
        "revision": payload.expected_revision + 1,
        "updated_at": utcnow(),
        "last_edited_by": user.id,
    }
    if payload.title is not None:
        values["title"] = payload.title
    if payload.content_json is not None:
        sanitized = validate_and_sanitize_doc(payload.content_json)
        values["content_json"] = sanitized
        values["plain_text"] = extract_plain_text(sanitized)

    stmt = (
        update(Document)
        .where(Document.id == document_id, Document.revision == payload.expected_revision)
        .values(**values)
    )
    result = db.execute(stmt)
    if result.rowcount == 0:
        db.rollback()
        latest = _load_document_or_404(db, document_id)
        raise AppError(
            status_code=409,
            code="REVISION_CONFLICT",
            message="This document was updated elsewhere. Reload to get the latest version.",
            details={"current_revision": latest.revision},
        )
    db.flush()
    db.expire_all()
    reloaded = _load_document_or_404(db, document_id)
    _record_version_snapshot(db, reloaded, user.id)
    db.commit()
    detail = _to_detail(db, reloaded, role)  # type: ignore[arg-type]
    await ws_manager.broadcast(
        document_id,
        {"type": "document_updated", "revision": reloaded.revision, "actor_id": user.id},
    )
    return detail


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(
    document_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    doc = _load_document_or_404(db, document_id)
    require_owner_access(doc, user)
    db.delete(doc)
    db.commit()
    await ws_manager.broadcast(document_id, {"type": "document_deleted"})
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------- Version History ----------------


@router.get("/{document_id}/versions", response_model=list[DocumentVersionOut])
def list_versions(
    document_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[DocumentVersionOut]:
    doc = _load_document_or_404(db, document_id)
    require_read_access(doc, user)
    versions = db.scalars(
        select(DocumentVersion)
        .options(joinedload(DocumentVersion.author))
        .where(DocumentVersion.document_id == document_id)
        .order_by(DocumentVersion.revision.desc(), DocumentVersion.created_at.desc())
    ).unique().all()
    return [
        DocumentVersionOut(
            id=v.id,
            revision=v.revision,
            title=v.title,
            snippet=compute_snippet(v.plain_text, 100),
            word_count=compute_word_count(v.plain_text),
            author=UserOut.model_validate(v.author) if v.author else None,
            created_at=v.created_at,
        )
        for v in versions
    ]


@router.post("/{document_id}/versions/{version_id}/restore", response_model=DocumentDetailOut)
async def restore_version(
    document_id: str,
    version_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentDetailOut:
    doc = _load_document_or_404(db, document_id)
    role = require_edit_access(doc, user)

    target = db.get(DocumentVersion, version_id)
    if target is None or target.document_id != document_id:
        raise AppError(
            status_code=404,
            code="VERSION_NOT_FOUND",
            message="Version snapshot not found.",
        )

    doc.title = target.title
    doc.content_json = target.content_json
    doc.plain_text = target.plain_text
    doc.revision = doc.revision + 1
    doc.last_edited_by = user.id
    doc.updated_at = utcnow()
    db.flush()
    _record_version_snapshot(db, doc, user.id)
    db.commit()
    db.expire_all()
    reloaded = _load_document_or_404(db, document_id)
    detail = _to_detail(db, reloaded, role)  # type: ignore[arg-type]
    await ws_manager.broadcast(
        document_id,
        {"type": "document_updated", "revision": reloaded.revision, "actor_id": user.id},
    )
    return detail


# ---------------- Attachments ----------------


@router.get("/{document_id}/attachments", response_model=list[DocumentAttachmentOut])
def list_attachments(
    document_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[DocumentAttachmentOut]:
    doc = _load_document_or_404(db, document_id)
    require_read_access(doc, user)
    rows = db.scalars(
        select(DocumentAttachment)
        .options(joinedload(DocumentAttachment.uploader))
        .where(DocumentAttachment.document_id == document_id)
        .order_by(DocumentAttachment.created_at.desc())
    ).unique().all()
    return [
        DocumentAttachmentOut(
            id=a.id,
            filename=a.filename,
            content_type=a.content_type,
            size_bytes=a.size_bytes,
            uploaded_by_user=UserOut.model_validate(a.uploader) if a.uploader else None,
            created_at=a.created_at,
        )
        for a in rows
    ]


@router.post(
    "/{document_id}/attachments",
    response_model=DocumentAttachmentOut,
    status_code=status.HTTP_201_CREATED,
)
async def upload_attachment(
    document_id: str,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentAttachmentOut:
    doc = _load_document_or_404(db, document_id)
    require_edit_access(doc, user)

    safe_name = _sanitize_attachment_filename(file.filename)
    ext = Path(safe_name).suffix.lower()
    if ext in BLOCKED_ATTACHMENT_EXTENSIONS:
        raise AppError(
            status_code=400,
            code="BLOCKED_FILE_TYPE",
            message=f"Files with extension '{ext}' cannot be attached for security reasons.",
        )

    settings = get_settings()
    raw_bytes = await file.read(settings.max_upload_bytes + 1)
    if len(raw_bytes) == 0:
        raise AppError(
            status_code=400,
            code="EMPTY_FILE",
            message="Cannot attach an empty file.",
        )
    if len(raw_bytes) > settings.max_upload_bytes:
        raise AppError(
            status_code=400,
            code="FILE_TOO_LARGE",
            message="Attachment exceeds the 5 MB size limit.",
        )

    attachment = DocumentAttachment(
        id=f"att-{uuid.uuid4().hex[:12]}",
        document_id=document_id,
        filename=safe_name,
        content_type=file.content_type or "application/octet-stream",
        size_bytes=len(raw_bytes),
        data=raw_bytes,
        uploaded_by=user.id,
        created_at=utcnow(),
    )
    db.add(attachment)
    db.commit()
    db.refresh(attachment)
    await ws_manager.broadcast(document_id, {"type": "attachments_updated"})
    return DocumentAttachmentOut(
        id=attachment.id,
        filename=attachment.filename,
        content_type=attachment.content_type,
        size_bytes=attachment.size_bytes,
        uploaded_by_user=UserOut.model_validate(user),
        created_at=attachment.created_at,
    )


@router.get("/{document_id}/attachments/{attachment_id}/download")
def download_attachment(
    document_id: str,
    attachment_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    doc = _load_document_or_404(db, document_id)
    require_read_access(doc, user)

    attachment = db.get(DocumentAttachment, attachment_id)
    if attachment is None or attachment.document_id != document_id:
        raise AppError(
            status_code=404,
            code="ATTACHMENT_NOT_FOUND",
            message="Attachment not found.",
        )

    quoted_name = attachment.filename.replace('"', "")
    return Response(
        content=attachment.data,
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": f'attachment; filename="{quoted_name}"',
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.delete(
    "/{document_id}/attachments/{attachment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_attachment(
    document_id: str,
    attachment_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    doc = _load_document_or_404(db, document_id)
    require_edit_access(doc, user)

    attachment = db.get(DocumentAttachment, attachment_id)
    if attachment is None or attachment.document_id != document_id:
        raise AppError(
            status_code=404,
            code="ATTACHMENT_NOT_FOUND",
            message="Attachment not found.",
        )
    db.delete(attachment)
    db.commit()
    await ws_manager.broadcast(document_id, {"type": "attachments_updated"})
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------- Sharing ----------------


@router.get("/{document_id}/shares", response_model=SharesListOut)
def list_shares(
    document_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SharesListOut:
    doc = _load_document_or_404(db, document_id)
    require_read_access(doc, user)
    return SharesListOut(
        owner=UserOut.model_validate(doc.owner),
        shares=[_to_share_out(s) for s in doc.shares],
    )


@router.post(
    "/{document_id}/shares",
    response_model=SharesListOut,
    status_code=status.HTTP_201_CREATED,
)
async def add_or_update_share(
    document_id: str,
    payload: ShareCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SharesListOut:
    doc = _load_document_or_404(db, document_id)
    require_owner_access(doc, user)

    if payload.user_id:
        target_user = db.get(User, payload.user_id)
    else:
        target_user = db.scalar(select(User).where(User.email == payload.email))

    if target_user is None:
        raise AppError(
            status_code=404,
            code="USER_NOT_FOUND",
            message="No account found with that email. Ask them to register first.",
        )

    if target_user.id == doc.owner_id:
        raise AppError(
            status_code=400,
            code="SELF_SHARE",
            message="You already own this document.",
        )

    existing = db.get(DocumentShare, (document_id, target_user.id))
    if existing is not None:
        existing.role = payload.role
    else:
        db.add(
            DocumentShare(
                document_id=document_id,
                user_id=target_user.id,
                role=payload.role,
            )
        )
    db.commit()
    db.expire_all()
    reloaded = _load_document_or_404(db, document_id)
    await ws_manager.broadcast(document_id, {"type": "shares_updated"})
    return SharesListOut(
        owner=UserOut.model_validate(reloaded.owner),
        shares=[_to_share_out(s) for s in reloaded.shares],
    )


@router.patch("/{document_id}/shares/{target_user_id}", response_model=SharesListOut)
async def update_share_role(
    document_id: str,
    target_user_id: str,
    payload: ShareUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SharesListOut:
    doc = _load_document_or_404(db, document_id)
    require_owner_access(doc, user)

    existing = db.get(DocumentShare, (document_id, target_user_id))
    if existing is None:
        raise AppError(
            status_code=404,
            code="SHARE_NOT_FOUND",
            message="This user does not currently have access to the document.",
        )
    existing.role = payload.role
    db.commit()
    db.expire_all()
    reloaded = _load_document_or_404(db, document_id)
    await ws_manager.broadcast(document_id, {"type": "shares_updated"})
    return SharesListOut(
        owner=UserOut.model_validate(reloaded.owner),
        shares=[_to_share_out(s) for s in reloaded.shares],
    )


@router.delete("/{document_id}/shares/{target_user_id}", response_model=SharesListOut)
async def revoke_share(
    document_id: str,
    target_user_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SharesListOut:
    doc = _load_document_or_404(db, document_id)
    require_owner_access(doc, user)

    existing = db.get(DocumentShare, (document_id, target_user_id))
    if existing is None:
        raise AppError(
            status_code=404,
            code="SHARE_NOT_FOUND",
            message="This user does not currently have access to the document.",
        )
    db.delete(existing)
    db.commit()
    db.expire_all()
    reloaded = _load_document_or_404(db, document_id)
    await ws_manager.broadcast(document_id, {"type": "shares_updated"})
    return SharesListOut(
        owner=UserOut.model_validate(reloaded.owner),
        shares=[_to_share_out(s) for s in reloaded.shares],
    )
