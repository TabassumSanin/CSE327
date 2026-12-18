from pathlib import Path

import pytest
from sqlalchemy import create_engine

from app import database
from app.config import ENV_FILE, Settings

SAFE_DATABASE_URL = "postgresql://localhost/test_database"


def test_database_configuration_uses_secret_and_backend_env_file(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", SAFE_DATABASE_URL)

    settings = Settings(_env_file=None)

    assert settings.database_url is not None
    assert settings.database_url.get_secret_value() == SAFE_DATABASE_URL
    assert ENV_FILE.is_absolute()
    assert ENV_FILE == Path(__file__).resolve().parent.parent / ".env"


def test_blank_database_url_is_treated_as_missing():
    settings = Settings(_env_file=None, database_url="")

    assert settings.database_url is None


def test_postgresql_url_selects_psycopg_driver():
    normalized_url = database.normalize_database_url(SAFE_DATABASE_URL)

    assert normalized_url.startswith("postgresql+psycopg://")


def test_engine_can_be_created_without_connecting():
    database_engine = database.create_database_engine(SAFE_DATABASE_URL)

    try:
        assert database_engine.url.drivername == "postgresql+psycopg"
        assert database_engine.dialect.driver == "psycopg"
    finally:
        database_engine.dispose()


def test_session_factory_creates_configured_sessions():
    database_engine = create_engine("sqlite:///:memory:")
    session_factory = database.create_session_factory(database_engine)
    session = session_factory()

    try:
        assert session.bind is database_engine
    finally:
        session.close()
        database_engine.dispose()


def test_database_session_dependency_closes_session(monkeypatch):
    class FakeSession:
        def __init__(self):
            self.closed = False

        def close(self):
            self.closed = True

    session = FakeSession()
    monkeypatch.setattr(database, "SessionLocal", lambda: session)

    session_generator = database.get_db()
    assert next(session_generator) is session
    with pytest.raises(StopIteration):
        next(session_generator)

    assert session.closed is True


def test_missing_database_configuration_is_safe(monkeypatch):
    monkeypatch.setattr(database, "engine", None)
    monkeypatch.setattr(database, "SessionLocal", None)

    assert database.check_database_connection() is False
    with pytest.raises(RuntimeError, match="DATABASE_URL is not configured"):
        next(database.get_db())


def test_connectivity_check_uses_sqlite_without_external_services():
    database_engine = create_engine("sqlite:///:memory:")

    try:
        assert database.check_database_connection(database_engine) is True
    finally:
        database_engine.dispose()
