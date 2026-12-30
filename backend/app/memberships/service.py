"""Recipients ask to join an organisation and an administrator decides.

The rules live in the database functions. This module calls them and turns
their fixed error keys into HTTP errors; database text is never passed on.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.engine import Result, RowMapping
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from app.identity.errors import conflict, forbidden, not_found, unprocessable

_JOINABLE = text("SELECT * FROM app_private.joinable_organisations()")
_REQUEST = text("SELECT app_private.request_membership(CAST(:organisation_id AS uuid))")
_PENDING = text("SELECT * FROM app_private.pending_memberships()")
_DECIDE = text(
    "SELECT app_private.decide_membership(CAST(:membership_id AS uuid),"
    " CAST(:approve AS boolean), CAST(:reason AS text))"
)

# MESSAGE keys raised by the functions (SQLSTATE P0001).
_ERRORS: dict[str, HTTPException] = {
    "member_not_recipient": forbidden(),
    "member_not_admin": forbidden(),
    "member_no_organisation": conflict("This organisation cannot be joined"),
    "member_exists": conflict("You already have a request or an organisation"),
    "member_not_found": not_found("Request not found"),
    "member_bad_reason": unprocessable("A rejection reason is required"),
    "member_not_pending": conflict("This request has already been decided"),
}


def map_database_error(exc: DBAPIError) -> HTTPException | None:
    """The HTTP error for a known failure, or None to re-raise."""
    orig = getattr(exc, "orig", None)
    if getattr(orig, "sqlstate", None) != "P0001":
        return None
    diag = getattr(orig, "diag", None)
    return _ERRORS.get(getattr(diag, "message_primary", None) or "")


def _call(session: Session, statement, params: dict | None = None) -> Result:
    try:
        return session.execute(statement, params or {})
    except DBAPIError as exc:
        mapped = map_database_error(exc)
        if mapped is None:
            raise
        raise mapped from None


def joinable_organisations(session: Session) -> Sequence[RowMapping]:
    return _call(session, _JOINABLE).mappings().all()


def request_membership(session: Session, organisation_id: uuid.UUID) -> None:
    _call(session, _REQUEST, {"organisation_id": str(organisation_id)})


def pending_memberships(session: Session) -> Sequence[RowMapping]:
    return _call(session, _PENDING).mappings().all()


def decide(
    session: Session, membership_id: uuid.UUID, approve: bool, reason: str | None = None
) -> None:
    _call(
        session,
        _DECIDE,
        {"membership_id": str(membership_id), "approve": approve, "reason": reason},
    )
