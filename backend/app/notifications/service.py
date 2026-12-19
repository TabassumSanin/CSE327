"""In-app notifications (UC-12), read from the caller's own activity history."""

from __future__ import annotations

from collections.abc import Sequence

from sqlalchemy import text
from sqlalchemy.engine import RowMapping
from sqlalchemy.orm import Session

_MINE = text("SELECT * FROM app_private.my_notifications()")


def mine(session: Session) -> Sequence[RowMapping]:
    return session.execute(_MINE).mappings().all()
