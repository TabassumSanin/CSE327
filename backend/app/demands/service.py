"""Recipient food demands (UC-06) and the suggestions made from them (UC-08).

The rules live in the database functions; their fixed error keys become HTTP
errors here. Database text is never passed on.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import UTC, datetime
from typing import TYPE_CHECKING

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.engine import Result, RowMapping
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from app.identity.errors import conflict, forbidden, unprocessable
from app.matching.score import Match, suggest

if TYPE_CHECKING:
    from app.api.v1.schemas import DemandCreateIn

_CREATE = text(
    "SELECT app_private.create_demand(:category, CAST(:quantity AS numeric), :unit,"
    " :urgency, CAST(:dietary_needs AS text[]), CAST(:needed_by AS timestamptz),"
    " :transport)"
)
_MINE = text("SELECT * FROM app_private.my_demands()")
_CLOSE = text("SELECT app_private.close_demand(CAST(:demand_id AS uuid))")
# RLS decides which food this person may see; food they already hold is left out.
_FOOD = text(
    "SELECT id, title, category, available_quantity, quantity_unit, allergens,"
    " safe_until, pickup_end FROM public.listings"
    " WHERE status = 'published' AND review_status = 'approved'"
    " AND available_quantity > 0 AND safe_until > now() AND pickup_end > now()"
    " AND donor_user_id <> CAST(:user_id AS uuid)"
    " AND NOT app_private.has_active_claim(id)"
)

# MESSAGE keys raised by the functions (SQLSTATE P0001).
_ERRORS: dict[str, HTTPException] = {
    "demand_not_recipient": forbidden(),
    "demand_no_organisation": forbidden(
        "Posting a demand needs a verified organisation"
    ),
    "demand_invalid": unprocessable("Some demand details are not valid"),
    "demand_time_past": unprocessable("The needed-by time must be in the future"),
    "demand_limit_reached": conflict("You already have 3 open demands"),
    "demand_not_open": conflict("This demand is no longer open"),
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


def create(session: Session, body: DemandCreateIn) -> uuid.UUID:
    return _call(session, _CREATE, body.model_dump()).scalar_one()


def mine(session: Session) -> Sequence[RowMapping]:
    return _call(session, _MINE).mappings().all()


def close(session: Session, demand_id: uuid.UUID) -> None:
    _call(session, _CLOSE, {"demand_id": str(demand_id)})


def suggestions(session: Session, user_id: uuid.UUID) -> list[tuple[Match, RowMapping]]:
    food = session.execute(_FOOD, {"user_id": str(user_id)}).mappings().all()
    by_id = {row["id"]: row for row in food}
    matches = suggest(mine(session), food, datetime.now(UTC))
    return [(match, by_id[match.listing_id]) for match in matches]
