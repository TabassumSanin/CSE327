"""Unit tests for resolving a Google identity to a platform account.

No database and no network. A stub session records the SQL it is handed and
returns canned rows, so these tests exercise the query text, the ordering of
the checks, and the error taxonomy without any database driver.
"""

from __future__ import annotations

import uuid

import pytest

from app.auth.accounts import (
    AccountNotActive,
    AccountResolutionError,
    NoAccountForIdentity,
    record_sign_in,
    resolve_user_for_identity,
)
from app.auth.google import GoogleIdentity
from app.models.enums import AccountStatus, UserRole

USER_ID = uuid.UUID("0f8b6f1c-6f6f-4a3a-9d2e-2f0c1b7a5e11")
IDENTITY = GoogleIdentity(
    sub="google-sub-123",
    email="Person@Example.com",
    email_verified=True,
    name="A Person",
    picture=None,
)


class _Result:
    def __init__(self, scalar=None, row=None):
        self._scalar = scalar
        self._row = row

    def scalar_one_or_none(self):
        return self._scalar

    def one_or_none(self):
        return self._row


class _StubSession:
    """Records every execute() and replays a scripted list of results."""

    def __init__(self, results):
        self._results = list(results)
        self.executed = []
        self.rolled_back = 0

    def execute(self, statement, parameters=None):
        self.executed.append((str(statement), parameters))
        if not self._results:
            raise AssertionError("stub session ran out of scripted results")
        return self._results.pop(0)

    def rollback(self):
        self.rolled_back += 1


def _session_for(user_row):
    """Script the two queries resolve_user_for_identity makes."""
    return _StubSession([_Result(scalar=USER_ID), _Result(row=user_row)])


def _user_row(role="donor", status="active"):
    return (USER_ID, "A Person", role, status)


# ------------------------------------------------------------- happy path
def test_active_account_resolves():
    session = _session_for(_user_row())

    resolved = resolve_user_for_identity(session, IDENTITY)

    assert resolved.id == USER_ID
    assert resolved.full_name == "A Person"
    assert resolved.role is UserRole.DONOR
    assert resolved.account_status is AccountStatus.ACTIVE


@pytest.mark.parametrize("role", [r.value for r in UserRole])
def test_every_role_resolves(role):
    resolved = resolve_user_for_identity(_session_for(_user_row(role=role)), IDENTITY)

    assert resolved.role is UserRole(role)


# ------------------------------------------------------------------ SQL
def test_lookup_matches_email_case_insensitively():
    """Google may return a differently-cased address than the stored one."""
    session = _session_for(_user_row())

    resolve_user_for_identity(session, IDENTITY)

    identity_sql, identity_params = session.executed[0]
    assert "lower(email) = lower(:email)" in identity_sql
    assert identity_params == {"email": "Person@Example.com"}


def test_lookup_reads_email_from_auth_users_not_public_users():
    """U11: public.users has no email column, so the lookup goes to auth."""
    session = _session_for(_user_row())

    resolve_user_for_identity(session, IDENTITY)

    identity_sql, _ = session.executed[0]
    assert "FROM auth.users" in identity_sql
    assert "FROM users" not in identity_sql


def test_profile_load_is_scoped_to_the_identity_id():
    session = _session_for(_user_row())

    resolve_user_for_identity(session, IDENTITY)

    profile_sql, profile_params = session.executed[1]
    assert "WHERE id = :user_id" in profile_sql
    assert profile_params == {"user_id": USER_ID}


def test_resolution_makes_exactly_two_queries():
    session = _session_for(_user_row())

    resolve_user_for_identity(session, IDENTITY)

    assert len(session.executed) == 2


# ---------------------------------------------------------------- failures
def test_unknown_email_raises_no_account():
    session = _StubSession([_Result(scalar=None)])

    with pytest.raises(NoAccountForIdentity):
        resolve_user_for_identity(session, IDENTITY)


def test_unknown_email_stops_before_the_profile_query():
    session = _StubSession([_Result(scalar=None)])

    with pytest.raises(NoAccountForIdentity):
        resolve_user_for_identity(session, IDENTITY)

    assert len(session.executed) == 1


def test_identity_without_a_profile_is_an_integrity_error():
    session = _StubSession([_Result(scalar=USER_ID), _Result(row=None)])

    with pytest.raises(AccountResolutionError, match="no matching public.users"):
        resolve_user_for_identity(session, IDENTITY)


@pytest.mark.parametrize("status", ["suspended", "deactivated"])
def test_inactive_account_is_refused(status):
    session = _session_for(_user_row(status=status))

    with pytest.raises(AccountNotActive, match=status):
        resolve_user_for_identity(session, IDENTITY)


def test_inactive_account_resolves_nothing():
    """A suspended account must not produce a session, not even a partial one."""
    session = _session_for(_user_row(status="suspended"))

    with pytest.raises(AccountNotActive):
        resolve_user_for_identity(session, IDENTITY)


@pytest.mark.parametrize("role", ["superuser", "", None])
def test_unknown_role_is_an_integrity_error(role):
    session = _session_for(_user_row(role=role))

    with pytest.raises(AccountResolutionError, match="not a known value"):
        resolve_user_for_identity(session, IDENTITY)


@pytest.mark.parametrize("status", ["pending", "banned", ""])
def test_unknown_status_is_an_integrity_error(status):
    session = _session_for(_user_row(status=status))

    with pytest.raises(AccountResolutionError, match="not a known value"):
        resolve_user_for_identity(session, IDENTITY)


# ------------------------------------------------------------- sign-in stamp
def test_record_sign_in_updates_both_tables():
    session = _StubSession([_Result(), _Result()])

    record_sign_in(session, USER_ID)

    assert len(session.executed) == 2
    identity_sql, identity_params = session.executed[0]
    profile_sql, profile_params = session.executed[1]

    assert "UPDATE auth.users" in identity_sql
    assert "last_sign_in_at = now()" in identity_sql
    assert identity_params == {"user_id": USER_ID}

    assert "UPDATE users" in profile_sql
    assert "last_login_at = now()" in profile_sql
    assert profile_params == {"user_id": USER_ID}


def test_record_sign_in_never_writes_updated_at_by_hand():
    """The trg_users_set_updated_at trigger owns updated_at."""
    session = _StubSession([_Result(), _Result()])

    record_sign_in(session, USER_ID)

    for sql, _ in session.executed:
        assert "updated_at" not in sql


def test_record_sign_in_wraps_a_database_failure():
    from sqlalchemy.exc import OperationalError

    class _FailingSession:
        def execute(self, statement, parameters=None):
            raise OperationalError("UPDATE", {}, Exception("connection lost"))

    with pytest.raises(AccountResolutionError, match="could not record"):
        record_sign_in(_FailingSession(), USER_ID)
