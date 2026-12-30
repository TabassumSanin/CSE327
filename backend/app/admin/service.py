"""Admin screens: overview, reservations, users, donations and report.

Administrators have no direct read access to other people's rows (DEC-1 is
open). Database functions check the caller's role again and return only the
columns these screens need. The one change made here is suspending or
reactivating an account.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from typing import Any

from sqlalchemy import text
from sqlalchemy.engine import Result, RowMapping
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from app.identity.errors import conflict, forbidden, not_found, unprocessable

_OVERVIEW = text("SELECT app_private.admin_overview()")
_CLAIMS = text("SELECT * FROM app_private.admin_claims()")
_USERS = text("SELECT * FROM app_private.admin_users()")
_DONATIONS = text("SELECT * FROM app_private.admin_donations()")
_REPORT = text("SELECT app_private.admin_report()")
_SET_STATUS = text(
    "SELECT app_private.set_account_status(CAST(:user_id AS uuid),"
    " CAST(:suspend AS boolean), CAST(:reason AS text))"
)

# MESSAGE keys raised by the functions (SQLSTATE P0001).
_ERRORS = {
    "admin_only": forbidden(),
    "user_not_found": not_found("User not found"),
    "user_is_admin": conflict("An administrator account cannot be suspended here"),
    "user_status_changed": conflict("This account has already been changed"),
    "user_bad_reason": unprocessable("A reason is required"),
}


def _call(session: Session, statement, params: dict | None = None) -> Result:
    try:
        return session.execute(statement, params or {})
    except DBAPIError as exc:
        orig = getattr(exc, "orig", None)
        key = getattr(getattr(orig, "diag", None), "message_primary", None)
        if getattr(orig, "sqlstate", None) == "P0001" and key in _ERRORS:
            raise _ERRORS[key] from None
        raise


def overview(session: Session) -> dict[str, Any]:
    return _call(session, _OVERVIEW).scalar_one()


def claims(session: Session) -> Sequence[RowMapping]:
    return _call(session, _CLAIMS).mappings().all()


def users(session: Session) -> Sequence[RowMapping]:
    return _call(session, _USERS).mappings().all()


def donations(session: Session) -> Sequence[RowMapping]:
    return _call(session, _DONATIONS).mappings().all()


def report(session: Session) -> dict[str, Any]:
    return _call(session, _REPORT).scalar_one()


def set_account_status(
    session: Session, user_id: uuid.UUID, suspend: bool, reason: str
) -> None:
    params = {"user_id": str(user_id), "suspend": suspend, "reason": reason}
    _call(session, _SET_STATUS, params)
