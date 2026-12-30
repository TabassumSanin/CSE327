"""Claim writes (claims session 1, D2).

Every write is one call to a SECURITY DEFINER function in app_private. The
backend never writes claims or listings itself: app_backend has no table write
grant. This module only binds parameters and turns the functions' fixed error
keys into HTTP errors. Database text is never passed to the client.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.engine import Result
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from app.identity.errors import (
    bad_request,
    conflict,
    forbidden,
    not_found,
    unprocessable,
)

_EXPIRE = text("SELECT app_private.expire_stale_claims()")
_CREATE = text(
    "SELECT app_private.create_claim(CAST(:listing_id AS uuid),"
    " CAST(:quantity AS numeric))"
)
_CONFIRM = text("SELECT app_private.confirm_claim(CAST(:claim_id AS uuid))")
_CANCEL = text(
    "SELECT app_private.cancel_claim(CAST(:claim_id AS uuid), CAST(:reason AS text))"
)

# MESSAGE keys raised by the functions (SQLSTATE P0001).
_ERRORS: dict[str, HTTPException] = {
    "claim_no_identity": forbidden(),
    "claim_org_required": bad_request("X-Organisation-Id is required to reserve food"),
    "claim_not_eligible": forbidden("This organisation cannot reserve food"),
    "claim_listing_not_found": not_found("Listing not found"),
    "claim_listing_unavailable": conflict("This listing can no longer be reserved"),
    "claim_limit_reached": conflict("You already have 3 active reservations"),
    "claim_listing_reserved": conflict("This listing is already reserved"),
    "claim_bad_quantity": unprocessable("That quantity is not available"),
    "claim_not_found": not_found("Reservation not found"),
    "claim_bad_reason": unprocessable("A cancellation reason is required"),
    # Collection session 1
    "claim_not_confirmed": conflict("This reservation is not confirmed"),
    "claim_pickup_ended": conflict("The pickup window has ended"),
    "claim_bad_code": unprocessable("That pickup code is not correct"),
}

# Status words returned (not raised) by confirm/cancel for stale state, so the
# release done in the same call is committed. The route answers 409.
STALE_RESULTS: dict[str, str] = {
    "expired": "The hold has ended and the food was released",
    "not_provisional": "This reservation is not waiting for confirmation",
    "pickup_ended": "The pickup window has ended",
    "not_active": "This reservation is no longer active",
}

ACTIVE_CLAIM_INDEX = "uq_active_claim_listing"


def map_database_error(exc: DBAPIError) -> HTTPException | None:
    """The HTTP error for a known claim failure, or None to re-raise."""
    orig = getattr(exc, "orig", None)
    sqlstate = getattr(orig, "sqlstate", None)
    diag = getattr(orig, "diag", None)
    if sqlstate == "P0001":
        return _ERRORS.get(getattr(diag, "message_primary", None) or "")
    if (
        sqlstate == "23505"
        and getattr(diag, "constraint_name", None) == ACTIVE_CLAIM_INDEX
    ):
        return _ERRORS["claim_listing_reserved"]
    return None


def call(session: Session, statement, params: dict) -> Result:
    try:
        return session.execute(statement, params)
    except DBAPIError as exc:
        mapped = map_database_error(exc)
        if mapped is None:
            raise
        raise mapped from None


def _call(session: Session, statement, params: dict) -> object:
    return call(session, statement, params).scalar_one()


def expire_stale_claims(session: Session) -> None:
    """D4: release abandoned holds before serving listing or claim data."""
    session.execute(_EXPIRE)


def create_claim(
    session: Session, listing_id: uuid.UUID, quantity: Decimal
) -> uuid.UUID:
    result = _call(
        session, _CREATE, {"listing_id": str(listing_id), "quantity": str(quantity)}
    )
    return uuid.UUID(str(result))


def confirm_claim(session: Session, claim_id: uuid.UUID) -> str:
    return str(_call(session, _CONFIRM, {"claim_id": str(claim_id)}))


def cancel_claim(session: Session, claim_id: uuid.UUID, reason: str) -> str:
    return str(_call(session, _CANCEL, {"claim_id": str(claim_id), "reason": reason}))
