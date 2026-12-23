import logging
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker

from app.core.config import settings

logger = logging.getLogger("checkmate.db")

Base = declarative_base()

import socket
from urllib.parse import urlparse

def _is_pg_alive(db_url: str) -> bool:
    try:
        parsed = urlparse(db_url)
        host = parsed.hostname or "127.0.0.1"
        port = parsed.port or 5432
        with socket.create_connection((host, port), timeout=0.2):
            return True
    except (socket.timeout, ConnectionRefusedError, OSError):
        return False

# Sync Engine for Alembic migrations, initial DDL, and synchronous execution tasks
if _is_pg_alive(settings.DATABASE_URL):
    try:
        sync_engine = create_engine(
            settings.DATABASE_URL,
            connect_args={"connect_timeout": 1},
            pool_pre_ping=True,
            echo=False
        )
        with sync_engine.connect() as conn:
            logger.info("Connected to primary PostgreSQL database.")
    except Exception as e:
        logger.warning(f"PostgreSQL connection failed ({e}). Falling back to SQLite.")
        sync_engine = create_engine(
            settings.SQLITE_FALLBACK_URL,
            connect_args={"check_same_thread": False},
            pool_pre_ping=True,
            echo=False
        )
else:
    logger.info("PostgreSQL service not detected on configured port. Using high-speed SQLite fallback.")
    sync_engine = create_engine(
        settings.SQLITE_FALLBACK_URL,
        connect_args={"check_same_thread": False},
        pool_pre_ping=True,
        echo=False
    )

SyncSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=sync_engine)

def get_db():
    db = SyncSessionLocal()
    try:
        yield db
    finally:
        db.close()

def init_db():
    """Create all tables defined in models"""
    import app.models  # noqa
    Base.metadata.create_all(bind=sync_engine)
    logger.info("Database tables initialized successfully.")
