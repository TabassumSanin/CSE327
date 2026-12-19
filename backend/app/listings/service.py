"""Listing submission and review (listings session 1, D2).

Every call goes to a SECURITY DEFINER function in app_private, which checks
the caller's role again. This module binds parameters and turns the functions'
fixed error keys into HTTP errors. Database text is never passed on.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from typing import TYPE_CHECKING

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.engine import Result, RowMapping
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from app.identity.errors import conflict, forbidden, not_found, unprocessable

if TYPE_CHECKING:
    from app.api.v1.schemas import ListingCreateIn

_SUBMIT = text(
    "SELECT app_private.submit_listing(:title, :description, :category,"
    " CAST(:quantity AS numeric), :unit, :storage, CAST(:temperature AS numeric),"
    " CAST(:allergens AS text[]), CAST(:prepared_at AS timestamptz),"
    " CAST(:safe_until AS timestamptz), CAST(:pickup_start AS timestamptz),"
    " CAST(:pickup_end AS timestamptz), :pickup_address, :pickup_instructions,"
    " CAST(:safety_declared AS boolean))"
)
_PENDING = text("SELECT * FROM app_private.pending_listings()")
_APPROVE = text("SELECT app_private.approve_listing(CAST(:listing_id AS uuid))")
_REJECT = text(
    "SELECT app_private.reject_listing(CAST(:listing_id AS uuid),"
    " CAST(:reason AS text))"
)

_CANCEL = text(
    "SELECT app_private.cancel_listing(CAST(:listing_id AS uuid),"
    " CAST(:reason AS text))"
)

# MESSAGE keys raised by the functions (SQLSTATE P0001).
_ERRORS: dict[str, HTTPException] = {
    "listing_not_donor": forbidden(),
    "listing_not_admin": forbidden(),
    "listing_invalid": unprocessable("Some listing details are not valid"),
    "listing_temperature_required": unprocessable(
        "A temperature is required for refrigerated or frozen food"
    ),
    "listing_prepared_in_future": unprocessable(
        "The preparation time cannot be in the future"
    ),
    "listing_safe_time_past": unprocessable("The safe time has already passed"),
    "listing_safe_time_too_long": unprocessable(
        "The safe time is longer than allowed for this food and storage"
    ),
    "listing_bad_pickup": unprocessable(
        "The pickup window must end in the future and before the safe time"
    ),
    "listing_not_found": not_found("Listing not found"),
    "listing_not_pending": conflict("This listing is not waiting for review"),
    "listing_too_late": conflict("This listing is past its safe time or pickup window"),
    "listing_incomplete": conflict("This listing is missing required details"),
    "listing_not_open": conflict("This listing can no longer be cancelled"),
    "listing_bad_cancel_reason": unprocessable("A cancellation reason is required"),
    "listing_bad_reason": unprocessable("A rejection reason is required"),
}


def map_database_error(exc: DBAPIError) -> HTTPException | None:
    """The HTTP error for a known listing failure, or None to re-raise."""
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


def submit_listing(session: Session, data: ListingCreateIn) -> uuid.UUID:
    params = data.model_dump(exclude={"food_safety_declared"})
    params["safety_declared"] = data.food_safety_declared
    return uuid.UUID(str(_call(session, _SUBMIT, params).scalar_one()))


def pending_listings(session: Session) -> Sequence[RowMapping]:
    return _call(session, _PENDING).mappings().all()


def approve_listing(session: Session, listing_id: uuid.UUID) -> None:
    _call(session, _APPROVE, {"listing_id": str(listing_id)})


def reject_listing(session: Session, listing_id: uuid.UUID, reason: str) -> None:
    _call(session, _REJECT, {"listing_id": str(listing_id), "reason": reason})


def cancel_listing(session: Session, listing_id: uuid.UUID, reason: str) -> None:
    _call(session, _CANCEL, {"listing_id": str(listing_id), "reason": reason})
