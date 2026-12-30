from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import (
    clear_session_cookie,
    get_optional_user,
    hash_password,
    set_session_cookie,
    verify_password,
)
from app.database import get_db
from app.errors import AppError
from app.models import User
from app.schemas import LoginRequest, PasswordLoginRequest, RegisterRequest, UserOut

router = APIRouter(prefix="/api/auth", tags=["auth"])

_AVATAR_PALETTE = [
    "#1B3B2B",
    "#4E6E58",
    "#5B8266",
    "#3A5A5E",
    "#6B705C",
    "#7B613E",
]


@router.get("/users", response_model=list[UserOut])
def list_workspace_users(db: Session = Depends(get_db)) -> list[User]:
    return list(db.scalars(select(User).order_by(User.is_demo.desc(), User.name)).all())


@router.get("/session", response_model=UserOut | None)
def get_session(user: User | None = Depends(get_optional_user)) -> User | None:
    return user


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> User:
    existing = db.scalar(select(User).where(User.email == payload.email))
    if existing is not None:
        raise AppError(
            status_code=409,
            code="EMAIL_EXISTS",
            message="An account with this email already exists. Please sign in instead.",
        )

    color = _AVATAR_PALETTE[sum(ord(ch) for ch in payload.email) % len(_AVATAR_PALETTE)]
    user = User(
        id=f"user-{uuid.uuid4().hex[:10]}",
        name=payload.name,
        email=payload.email,
        title=payload.title,
        avatar_color=color,
        password_hash=hash_password(payload.password),
        is_demo=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    set_session_cookie(response, user.id)
    return user


@router.post("/login-password", response_model=UserOut)
def login_with_password(
    payload: PasswordLoginRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> User:
    user = db.scalar(select(User).where(User.email == payload.email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise AppError(
            status_code=401,
            code="INVALID_CREDENTIALS",
            message="Invalid email or password.",
        )
    set_session_cookie(response, user.id)
    return user


@router.post("/login", response_model=UserOut)
def login_demo(
    payload: LoginRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> User:
    """One-click sign-in restricted strictly to seeded demo accounts."""
    user = db.get(User, payload.user_id)
    if user is None:
        raise AppError(
            status_code=404,
            code="USER_NOT_FOUND",
            message="The selected workspace account does not exist.",
        )
    if not user.is_demo:
        raise AppError(
            status_code=403,
            code="PASSWORD_REQUIRED",
            message="Please sign in with your email and password.",
        )
    set_session_cookie(response, user.id)
    return user


@router.post("/logout")
def logout(response: Response) -> dict[str, bool]:
    clear_session_cookie(response)
    return {"ok": True}
