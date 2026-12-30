from __future__ import annotations

import threading
from collections.abc import Generator
from pathlib import Path

from sqlalchemy import Engine, create_engine, event, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings


class Base(DeclarativeBase):
    pass


def _ensure_sqlite_dir(url: str) -> None:
    if not url.startswith("sqlite:///") or url == "sqlite:///:memory:":
        return
    file_path = url[len("sqlite:///") :]
    if file_path:
        try:
            Path(file_path).resolve().parent.mkdir(parents=True, exist_ok=True)
        except OSError:
            pass


def create_db_engine(database_url: str) -> Engine:
    _ensure_sqlite_dir(database_url)
    is_sqlite = database_url.startswith("sqlite")
    connect_args = {"check_same_thread": False} if is_sqlite else {}
    engine = create_engine(
        database_url,
        connect_args=connect_args,
        pool_pre_ping=not is_sqlite,
        future=True,
    )
    if is_sqlite:
        @event.listens_for(engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record) -> None:  # type: ignore[no-untyped-def]
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()
    return engine


_engine: Engine | None = None
_session_factory: sessionmaker[Session] | None = None
_init_lock = threading.Lock()
_initialized = False


def get_engine() -> Engine:
    global _engine, _session_factory
    if _engine is None:
        settings = get_settings()
        _engine = create_db_engine(settings.database_url)
        _session_factory = sessionmaker(
            bind=_engine, autoflush=False, autocommit=False, expire_on_commit=False
        )
    return _engine


def get_session_factory() -> sessionmaker[Session]:
    if _session_factory is None:
        get_engine()
    assert _session_factory is not None
    return _session_factory


def ensure_initialized() -> None:
    global _initialized
    if _initialized:
        return
    with _init_lock:
        if _initialized:
            return
        init_db()
        settings = get_settings()
        if settings.auto_seed:
            from app.seed import seed_database

            with get_session_factory()() as session:
                seed_database(session, only_if_empty=True)
        _initialized = True


def get_db() -> Generator[Session, None, None]:
    ensure_initialized()
    session = get_session_factory()()
    try:
        yield session
    finally:
        session.close()


def _ensure_user_columns(engine: Engine) -> None:
    """Safely upgrade pre-existing local SQLite/Postgres databases with new auth columns."""
    inspector = inspect(engine)
    if "users" not in inspector.get_table_names():
        return
    cols = {c["name"] for c in inspector.get_columns("users")}
    with engine.begin() as conn:
        if "password_hash" not in cols:
            conn.execute(text("ALTER TABLE users ADD COLUMN password_hash VARCHAR(255)"))
        if "is_demo" not in cols:
            default_literal = "0" if engine.dialect.name == "sqlite" else "FALSE"
            conn.execute(
                text(f"ALTER TABLE users ADD COLUMN is_demo BOOLEAN NOT NULL DEFAULT {default_literal}")
            )


def init_db(engine: Engine | None = None) -> None:
    from app import models  # noqa: F401  ensure models are registered on Base

    target_engine = engine or get_engine()
    Base.metadata.create_all(bind=target_engine)
    _ensure_user_columns(target_engine)
