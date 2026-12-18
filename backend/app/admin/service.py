"""Read-only admin screens (Admin session 1).

Administrators have no direct read access to other people's rows (DEC-1 is
open). Two database functions check the caller's role again and return only
the columns these screens need.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Any

from sqlalchemy import text
from sqlalchemy.engine import Result, RowMapping
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from app.identity.errors import forbidden

_OVERVIEW = text("SELECT app_private.admin_overview()")
_CLAIMS = text("SELECT * FROM app_private.admin_claims()")


def _call(session: Session, statement) -> Result:
    try:
        return session.execute(statement)
    except DBAPIError as exc:
        orig = getattr(exc, "orig", None)
        key = getattr(getattr(orig, "diag", None), "message_primary", None)
        if getattr(orig, "sqlstate", None) == "P0001" and key == "admin_only":
            raise forbidden() from None
        raise


def overview(session: Session) -> dict[str, Any]:
    return _call(session, _OVERVIEW).scalar_one()


def claims(session: Session) -> Sequence[RowMapping]:
    return _call(session, _CLAIMS).mappings().all()
