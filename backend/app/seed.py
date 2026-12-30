from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth import hash_password
from app.models import Document, DocumentShare, DocumentVersion, User
from app.services.document_json import extract_plain_text

DEMO_PASSWORD = "demo1234"

SEEDED_USERS: list[dict[str, str]] = [
    {
        "id": "user-maya",
        "name": "Maya Chen",
        "email": "maya@ajaia.test",
        "title": "Product Lead",
        "avatar_color": "#1B3B2B",
    },
    {
        "id": "user-priya",
        "name": "Priya Patel",
        "email": "priya@ajaia.test",
        "title": "Staff Engineer",
        "avatar_color": "#4E6E58",
    },
    {
        "id": "user-liam",
        "name": "Liam O'Connor",
        "email": "liam@ajaia.test",
        "title": "Design Lead",
        "avatar_color": "#7B613E",
    },
    {
        "id": "user-jordan",
        "name": "Jordan Brooks",
        "email": "jordan@ajaia.test",
        "title": "Operations",
        "avatar_color": "#3A5A5E",
    },
]


def _p(*parts: dict[str, Any]) -> dict[str, Any]:
    return {"type": "paragraph", "content": list(parts)}


def _t(text: str, *marks: str) -> dict[str, Any]:
    node: dict[str, Any] = {"type": "text", "text": text}
    if marks:
        node["marks"] = [{"type": m} for m in marks]
    return node


def _h(level: int, text: str) -> dict[str, Any]:
    return {"type": "heading", "attrs": {"level": level}, "content": [_t(text)]}


def _li(text_parts: list[dict[str, Any]]) -> dict[str, Any]:
    return {"type": "listItem", "content": [{"type": "paragraph", "content": text_parts}]}


def _build_seed_documents(now: datetime) -> list[dict[str, Any]]:
    roadmap_json = {
        "type": "doc",
        "content": [
            _h(1, "Q1 Product Roadmap"),
            _p(
                _t("This document aligns product, engineering, and design on our "),
                _t("customer-facing priorities", "bold"),
                _t(" for the upcoming quarter."),
            ),
            _h(2, "Core Objectives"),
            {
                "type": "bulletList",
                "content": [
                    _li([_t("Launch "), _t("shared workspace onboarding", "bold"), _t(" to cut first-week setup time in half")]),
                    _li([_t("Streamline document import from "), _t("Word, Markdown, and plain text", "italic")]),
                    _li([_t("Deliver "), _t("reliable mobile reading", "underline"), _t(" for field and ops teams")]),
                ],
            },
            _h(2, "Key Milestones"),
            {
                "type": "orderedList",
                "attrs": {"start": 1},
                "content": [
                    _li([_t("Finalize pilot scope with five internal partner teams")]),
                    _li([_t("Gather qualitative feedback on sharing and version history workflows")]),
                    _li([_t("Roll out general availability with updated help-center guides")]),
                ],
            },
        ],
    }

    migration_json = {
        "type": "doc",
        "content": [
            _h(1, "Quarterly Launch Checklist"),
            _p(
                _t("Cross-functional readiness list shared between "),
                _t("Engineering", "bold"),
                _t(" and "),
                _t("Operations", "bold"),
                _t(" ahead of next week's release."),
            ),
            {
                "type": "bulletList",
                "content": [
                    _li([_t("Confirm final copy sign-off with Product Marketing")]),
                    _li([_t("Verify customer support playbooks and escalation contacts")]),
                    _li([_t("Attach updated rollout schedule to this document")]),
                    _li([_t("Run post-launch check-in 48 hours after announcement")]),
                ],
            },
        ],
    }

    critique_json = {
        "type": "doc",
        "content": [
            _h(1, "Design Critique Notes"),
            _p(
                _t("Feedback captured from Tuesday's review on the "),
                _t("editorial layout refresh", "bold"),
                _t(" and typography system."),
            ),
            {
                "type": "bulletList",
                "content": [
                    _li([_t("Soft off-white canvas reduces fatigue during long writing sessions")]),
                    _li([_t("Generous margins and serif headings improve scanning across briefs")]),
                    _li([_t("Consistent status badges make ownership and permissions clear at a glance")]),
                    _li([_t("Keep motion subtle and calm so attention stays on the content")]),
                ],
            },
        ],
    }

    scratchpad_json = {
        "type": "doc",
        "content": [
            _h(2, "Weekly Notes"),
            _p(
                _t("Private working draft for upcoming team syncs, open questions, and quick follow-ups. Invite colleagues whenever a draft is ready for feedback."),
            ),
        ],
    }

    return [
        {
            "id": "doc-q1-roadmap",
            "owner_id": "user-maya",
            "title": "Q1 Product Roadmap",
            "content_json": roadmap_json,
            "revision": 4,
            "last_edited_by": "user-priya",
            "created_at": now - timedelta(days=3),
            "updated_at": now - timedelta(minutes=18),
            "shares": [
                {"user_id": "user-priya", "role": "editor"},
                {"user_id": "user-liam", "role": "viewer"},
            ],
        },
        {
            "id": "doc-api-migration",
            "owner_id": "user-priya",
            "title": "Quarterly Launch Checklist",
            "content_json": migration_json,
            "revision": 2,
            "last_edited_by": "user-priya",
            "created_at": now - timedelta(days=2),
            "updated_at": now - timedelta(hours=2),
            "shares": [
                {"user_id": "user-maya", "role": "editor"},
            ],
        },
        {
            "id": "doc-design-critique",
            "owner_id": "user-liam",
            "title": "Design Critique Notes",
            "content_json": critique_json,
            "revision": 3,
            "last_edited_by": "user-liam",
            "created_at": now - timedelta(days=4),
            "updated_at": now - timedelta(hours=20),
            "shares": [
                {"user_id": "user-maya", "role": "viewer"},
            ],
        },
        {
            "id": "doc-personal-notes",
            "owner_id": "user-maya",
            "title": "Weekly Notes",
            "content_json": scratchpad_json,
            "revision": 1,
            "last_edited_by": "user-maya",
            "created_at": now - timedelta(days=1),
            "updated_at": now - timedelta(days=1),
            "shares": [],
        },
    ]


def _backfill_demo_flags_and_passwords(db: Session) -> None:
    demo_hash: str | None = None
    for u in SEEDED_USERS:
        existing = db.get(User, u["id"])
        if existing is not None:
            if not existing.is_demo:
                existing.is_demo = True
            if not existing.password_hash:
                if demo_hash is None:
                    demo_hash = hash_password(DEMO_PASSWORD)
                existing.password_hash = demo_hash


def _backfill_initial_versions(db: Session) -> None:
    docs = db.scalars(select(Document)).all()
    for doc in docs:
        count = db.scalar(
            select(func.count(DocumentVersion.id)).where(DocumentVersion.document_id == doc.id)
        )
        if not count:
            db.add(
                DocumentVersion(
                    id=f"ver-{doc.id}-init",
                    document_id=doc.id,
                    revision=doc.revision,
                    title=doc.title,
                    content_json=doc.content_json,
                    plain_text=doc.plain_text,
                    created_by=doc.last_edited_by or doc.owner_id,
                    created_at=doc.updated_at,
                )
            )


def seed_database(db: Session, *, only_if_empty: bool = False) -> None:
    if only_if_empty:
        existing_count = db.scalar(select(func.count(User.id))) or 0
        if existing_count > 0:
            _backfill_demo_flags_and_passwords(db)
            _backfill_initial_versions(db)
            db.commit()
            return

    demo_hash = hash_password(DEMO_PASSWORD)
    for u in SEEDED_USERS:
        existing = db.get(User, u["id"])
        if existing is None:
            db.add(User(**u, password_hash=demo_hash, is_demo=True))
        else:
            existing.is_demo = True
            if not existing.password_hash:
                existing.password_hash = demo_hash
    db.flush()

    now = datetime.now(timezone.utc)
    for d in _build_seed_documents(now):
        existing_doc = db.get(Document, d["id"])
        if existing_doc is not None:
            continue
        shares = d.pop("shares")
        plain = extract_plain_text(d["content_json"])
        db.add(Document(**d, plain_text=plain))
        db.flush()
        db.add(
            DocumentVersion(
                id=f"ver-{d['id']}-r{d['revision']}",
                document_id=d["id"],
                revision=d["revision"],
                title=d["title"],
                content_json=d["content_json"],
                plain_text=plain,
                created_by=d["last_edited_by"] or d["owner_id"],
                created_at=d["updated_at"],
            )
        )
        for s in shares:
            db.add(DocumentShare(document_id=d["id"], user_id=s["user_id"], role=s["role"]))
    db.commit()


if __name__ == "__main__":
    from app.database import get_session_factory, init_db

    init_db()
    with get_session_factory()() as session:
        seed_database(session, only_if_empty=False)
    print("Seeded Ajaia Docs database successfully.")
