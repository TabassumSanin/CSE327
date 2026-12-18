from collections.abc import Iterator

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker

from app.config import settings


def normalize_database_url(database_url: str) -> str:
    if database_url.startswith("postgres://"):
        return database_url.replace("postgres://", "postgresql+psycopg://", 1)
    if database_url.startswith("postgresql://"):
        return database_url.replace("postgresql://", "postgresql+psycopg://", 1)
    return database_url


def create_database_engine(database_url: str) -> Engine:
    return create_engine(
        normalize_database_url(database_url),
        pool_pre_ping=True,
    )


def create_session_factory(database_engine: Engine) -> sessionmaker[Session]:
    return sessionmaker(
        bind=database_engine,
        class_=Session,
        autoflush=False,
        expire_on_commit=False,
    )


def get_configured_database_url() -> str | None:
    if settings.database_url is None:
        return None

    database_url = settings.database_url.get_secret_value().strip()
    if not database_url:
        return None
    return normalize_database_url(database_url)


engine: Engine | None = None
SessionLocal: sessionmaker[Session] | None = None

if settings.database_url is not None:
    configured_url = get_configured_database_url()
    if configured_url is not None:
        engine = create_database_engine(configured_url)
        SessionLocal = create_session_factory(engine)


def get_db() -> Iterator[Session]:
    if SessionLocal is None:
        raise RuntimeError("DATABASE_URL is not configured")

    session = SessionLocal()
    try:
        yield session
    finally:
        
        session.close()


def check_database_connection(database_engine: Engine | None = None) -> bool:
    current_engine = database_engine if database_engine is not None else engine
    if current_engine is None:
        return False

    try:
        with current_engine.connect() as connection:
            result = connection.execute(text("SELECT 1")).scalar_one()
        return result == 1
    except SQLAlchemyError:
        return False
