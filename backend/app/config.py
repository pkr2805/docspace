from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

# Load backend/.env if present (never overrides already-set environment vars)
_BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(_BACKEND_DIR / ".env")


def _normalize_database_url(raw_url: str) -> str:
    url = raw_url.strip()
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://") :]
    return url


def _default_sqlite_url() -> str:
    # Vercel serverless filesystems are read-only outside /tmp.
    # Attach Neon Postgres (DATABASE_URL / POSTGRES_URL) for permanent persistence.
    if os.getenv("VERCEL"):
        return "sqlite:////tmp/ajaia.db"
    return "sqlite:///./data/ajaia.db"


class Settings:
    def __init__(self) -> None:
        raw_db = (
            os.getenv("DATABASE_URL")
            or os.getenv("POSTGRES_URL")
            or _default_sqlite_url()
        )
        self.database_url: str = _normalize_database_url(raw_db)
        self.session_secret: str = os.getenv(
            "SESSION_SECRET", "dev-local-secret-change-me-in-production"
        )
        self.session_cookie_name: str = os.getenv("SESSION_COOKIE_NAME", "ajaia_session")
        self.session_max_age_seconds: int = int(
            os.getenv("SESSION_MAX_AGE_SECONDS", str(60 * 60 * 24 * 7))
        )
        self.cookie_secure: bool = os.getenv("COOKIE_SECURE", "false").lower() == "true" or bool(
            os.getenv("VERCEL")
        )
        raw_origins = os.getenv(
            "ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        )
        self.allowed_origins: list[str] = [
            o.strip() for o in raw_origins.split(",") if o.strip()
        ]
        self.auto_seed: bool = os.getenv("AUTO_SEED", "true").lower() == "true"
        self.max_upload_bytes: int = 5 * 1024 * 1024  # 5 MB
        self.max_title_length: int = 120


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
