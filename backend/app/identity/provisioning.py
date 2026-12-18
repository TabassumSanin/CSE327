"""First sign-in with Google: create the caller's own profile (D14-02).

This is the one /api/v1 write that runs before a profile exists, so it cannot
use get_request_context. The token is verified the same way, and the database
function decides everything else: who the caller is, whether the account is a
Google account, and the name. Database text is never passed on.
"""

from __future__ import annotations

from dataclasses import dataclass

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session, sessionmaker

from app.identity.context import set_transaction_identity
from app.identity.errors import conflict, forbidden, unauthorized, unprocessable
from app.identity.supabase_jwt import VerifiedToken

_CREATE = text("SELECT app_private.create_own_profile(:role)")
# RLS policy users_select_own returns only the caller's row.
_READ = text(
    "SELECT full_name, role::text AS role, account_status::text AS account_status"
    " FROM public.users WHERE id = :user_id"
)

# MESSAGE keys raised by the function (SQLSTATE P0001).
_ERRORS: dict[str, HTTPException] = {
    "profile_bad_role": unprocessable("Choose donor or recipient"),
    "profile_no_account": unauthorized(),
    "profile_not_google": forbidden("Sign in with Google to create a profile"),
    "profile_no_name": unprocessable("Your Google account has no name"),
    "profile_exists": conflict("This account already has a different role"),
}


@dataclass(frozen=True)
class Profile:
    full_name: str
    role: str
    account_status: str


def map_database_error(exc: DBAPIError) -> HTTPException | None:
    """The HTTP error for a known failure, or None to re-raise."""
    orig = getattr(exc, "orig", None)
    if getattr(orig, "sqlstate", None) != "P0001":
        return None
    diag = getattr(orig, "diag", None)
    return _ERRORS.get(getattr(diag, "message_primary", None) or "")


def create_own_profile(
    session_factory: sessionmaker[Session], token: VerifiedToken, role: str
) -> Profile:
    with session_factory() as session, session.begin():
        set_transaction_identity(session, token.user_id)
        try:
            session.execute(_CREATE, {"role": role})
        except DBAPIError as exc:
            mapped = map_database_error(exc)
            if mapped is None:
                raise
            raise mapped from None
        row = session.execute(_READ, {"user_id": str(token.user_id)}).mappings().one()
        return Profile(**row)
