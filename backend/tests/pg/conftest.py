"""PostgreSQL integration tests (marker: pg). Skipped unless both are set:

TEST_DATABASE_URL        connects AS the runtime role (app_backend), so RLS applies
TEST_OWNER_DATABASE_URL  connects as the table owner, for reference results

Intended for a throwaway local database built from the repository migrations
and seed. Never point these at production. They only read, and every
transaction they open is committed empty or rolled back.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest
from sqlalchemy import create_engine

from app.database import normalize_database_url

# Make the shared tests/identity_helpers.py importable from this subfolder.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

RUNTIME_URL = os.environ.get("TEST_DATABASE_URL", "").strip()
OWNER_URL = os.environ.get("TEST_OWNER_DATABASE_URL", "").strip()


def pytest_configure(config):
    config.addinivalue_line("markers", "pg: needs a real PostgreSQL database")


def pytest_collection_modifyitems(config, items):
    if RUNTIME_URL and OWNER_URL:
        return
    skip = pytest.mark.skip(
        reason="TEST_DATABASE_URL / TEST_OWNER_DATABASE_URL not set"
    )
    for item in items:
        if "pg" in item.keywords:
            item.add_marker(skip)


@pytest.fixture(scope="session")
def runtime_url() -> str:
    return normalize_database_url(RUNTIME_URL)


@pytest.fixture(scope="session")
def owner_engine():
    engine = create_engine(normalize_database_url(OWNER_URL))
    yield engine
    engine.dispose()
