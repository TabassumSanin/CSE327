"""Pickup codes and completed collection (collection session 1, U16 and U9).

The code is shown to the recipient once. Only an HMAC-SHA-256 of it, keyed
with PICKUP_CODE_SECRET and bound to the claim id, reaches the database.
Never log a code or put one in an error message.
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
import uuid
from datetime import datetime

from sqlalchemy import text
from sqlalchemy.engine import RowMapping
from sqlalchemy.orm import Session

from app.claims.service import call
from app.config import settings
from app.identity.errors import unavailable

MIN_SECRET_LENGTH = 32

_DETAILS = text(
    "SELECT * FROM app_private.claim_pickup_details(CAST(:claim_id AS uuid))"
)
_ISSUE = text(
    "SELECT app_private.issue_pickup_code(CAST(:claim_id AS uuid),"
    " CAST(:code_hash AS text))"
)
_COMPLETE = text(
    "SELECT app_private.complete_claim(CAST(:claim_id AS uuid),"
    " CAST(:code_hash AS text))"
)

# Words returned (not raised) by complete_claim, so a failed attempt is saved.
REFUSALS: dict[str, tuple[int, str]] = {
    "wrong_code": (422, "That pickup code is not correct"),
    "locked": (409, "Too many wrong codes. The recipient must get a new code"),
    "no_code": (409, "The recipient has not created a pickup code yet"),
    "pickup_ended": (409, "The pickup window has ended"),
    "not_open": (409, "This reservation is not ready for collection"),
}


def _secret() -> bytes:
    value = settings.pickup_code_secret
    if value is None or len(value.get_secret_value()) < MIN_SECRET_LENGTH:
        raise unavailable("Pickup codes are not configured on this server")
    return value.get_secret_value().encode()


def code_hash(claim_id: uuid.UUID, code: str) -> str:
    message = f"{claim_id}:{code}".encode()
    return hmac.new(_secret(), message, hashlib.sha256).hexdigest()


def pickup_details(session: Session, claim_id: uuid.UUID) -> RowMapping:
    return call(session, _DETAILS, {"claim_id": str(claim_id)}).mappings().one()


def issue_code(session: Session, claim_id: uuid.UUID) -> tuple[str, datetime]:
    code = f"{secrets.randbelow(1_000_000):06d}"
    params = {"claim_id": str(claim_id), "code_hash": code_hash(claim_id, code)}
    return code, call(session, _ISSUE, params).scalar_one()


def complete_claim(session: Session, claim_id: uuid.UUID, code: str) -> str:
    params = {"claim_id": str(claim_id), "code_hash": code_hash(claim_id, code)}
    return str(call(session, _COMPLETE, params).scalar_one())
