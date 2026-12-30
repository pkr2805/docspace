from __future__ import annotations

from datetime import datetime, timezone
from typing import Annotated, Any, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    PlainSerializer,
    field_validator,
    model_validator,
)


def _ensure_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


UtcDateTime = Annotated[
    datetime,
    AfterValidator(_ensure_utc),
    PlainSerializer(
        lambda dt: _ensure_utc(dt).isoformat().replace("+00:00", "Z"),
        return_type=str,
    ),
]

ShareRole = Literal["viewer", "editor"]
AccessRole = Literal["owner", "editor", "viewer"]


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    email: str
    title: str
    avatar_color: str
    is_demo: bool = False


class LoginRequest(BaseModel):
    user_id: str = Field(..., min_length=1, max_length=64)


class PasswordLoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=180)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.strip().lower()


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=3, max_length=180)
    password: str = Field(..., min_length=6, max_length=128)
    title: str = Field(default="Team Member", min_length=1, max_length=120)

    @field_validator("name", "title")
    @classmethod
    def strip_text(cls, value: str) -> str:
        cleaned = " ".join(value.strip().split())
        if not cleaned:
            raise ValueError("Field cannot be empty.")
        return cleaned

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Please enter a valid email address.")
        return cleaned


class ShareOut(BaseModel):
    user: UserOut
    role: ShareRole
    created_at: UtcDateTime


class ShareCreateRequest(BaseModel):
    user_id: str | None = Field(default=None, min_length=1, max_length=64)
    email: str | None = Field(default=None, min_length=3, max_length=180)
    role: ShareRole = "viewer"

    @field_validator("email")
    @classmethod
    def normalize_optional_email(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().lower()
        return cleaned or None

    @model_validator(mode="after")
    def require_target(self) -> ShareCreateRequest:
        if not self.user_id and not self.email:
            raise ValueError("Provide a user_id or email to share with.")
        return self


class ShareUpdateRequest(BaseModel):
    role: ShareRole


class DocumentCreateRequest(BaseModel):
    title: str = Field(default="Untitled Document", min_length=1, max_length=120)
    content_json: dict[str, Any] | None = None

    @field_validator("title")
    @classmethod
    def strip_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Document title cannot be empty.")
        return cleaned


class DocumentUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=120)
    content_json: dict[str, Any] | None = None
    expected_revision: int = Field(..., ge=1)

    @field_validator("title")
    @classmethod
    def strip_optional_title(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Document title cannot be empty.")
        return cleaned


class DocumentSummaryOut(BaseModel):
    id: str
    title: str
    snippet: str
    word_count: int
    revision: int
    access_role: AccessRole
    owner: UserOut
    collaborators: list[ShareOut]
    attachment_count: int = 0
    updated_at: UtcDateTime
    created_at: UtcDateTime


class DocumentListOut(BaseModel):
    owned: list[DocumentSummaryOut]
    shared: list[DocumentSummaryOut]


class DocumentDetailOut(BaseModel):
    id: str
    title: str
    content_json: dict[str, Any]
    plain_text: str
    word_count: int
    revision: int
    access_role: AccessRole
    owner: UserOut
    last_edited_by_user: UserOut | None
    collaborators: list[ShareOut]
    attachment_count: int = 0
    version_count: int = 0
    updated_at: UtcDateTime
    created_at: UtcDateTime


class SharesListOut(BaseModel):
    owner: UserOut
    shares: list[ShareOut]


class DocumentVersionOut(BaseModel):
    id: str
    revision: int
    title: str
    snippet: str
    word_count: int
    author: UserOut | None
    created_at: UtcDateTime


class DocumentAttachmentOut(BaseModel):
    id: str
    filename: str
    content_type: str
    size_bytes: int
    uploaded_by_user: UserOut | None
    created_at: UtcDateTime


class DocumentSyncOut(BaseModel):
    changed: bool
    revision: int
    access_role: AccessRole
    updated_at: UtcDateTime
    document: DocumentDetailOut | None = None
