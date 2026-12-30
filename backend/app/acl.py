from __future__ import annotations

from app.errors import AppError
from app.models import Document, User


def get_access_role(document: Document, user: User) -> str | None:
    if document.owner_id == user.id:
        return "owner"
    for share in document.shares:
        if share.user_id == user.id:
            return share.role
    return None


def require_read_access(document: Document, user: User) -> str:
    role = get_access_role(document, user)
    if role is None:
        raise AppError(
            status_code=403,
            code="FORBIDDEN",
            message="You do not have permission to view this document.",
        )
    return role


def require_edit_access(document: Document, user: User) -> str:
    role = require_read_access(document, user)
    if role not in ("owner", "editor"):
        raise AppError(
            status_code=403,
            code="FORBIDDEN",
            message="You have view-only access to this document.",
        )
    return role


def require_owner_access(document: Document, user: User) -> None:
    if document.owner_id != user.id:
        raise AppError(
            status_code=403,
            code="FORBIDDEN",
            message="Only the document owner can perform this action.",
        )
