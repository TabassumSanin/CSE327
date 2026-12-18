"""The request dependency: verified token -> one transaction with identity set.

Ordering is enforced by construction (REC-15): token verification, the
transaction, app.user_id, the profile check, the membership check and
app.org_id all happen inside one dependency, in that order.

Identity is set only with set_config(name, value, true), which is SET LOCAL
semantics with a bound parameter (REC-13). It reverts at transaction end, so
a pooled connection never carries one request's identity into the next.
Session-level SET is never used.
"""

from __future__ import annotations

import uuid
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from functools import lru_cache

from fastapi import Depends, Header
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app import database
from app.config import settings
from app.identity.errors import bad_request, forbidden, unauthorized, unavailable
from app.identity.supabase_jwt import (
    KeysUnavailable,
    SupabaseJWTVerifier,
    TokenError,
    VerifiedToken,
    parse_canonical_uuid,
)

ORGANISATION_HEADER = "X-Organisation-Id"

_SET_USER_ID = text("SELECT set_config('app.user_id', :user_id, true)")
_SET_ORG_ID = text("SELECT set_config('app.org_id', :org_id, true)")

# RLS policy users_select_own returns only the caller's row.
_LOAD_PROFILE = text(
    "SELECT id, full_name, role::text AS role, account_status::text AS account_status"
    " FROM public.users WHERE id = :user_id"
)

# The header value is only ever a filter argument here, never propagated
# before this check succeeds (A7-D2).
_ACTIVE_MEMBERSHIP = text(
    "SELECT 1 FROM public.organisation_members"
    " WHERE user_id = :user_id AND organisation_id = :org_id AND status = 'active'"
)

_bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class CurrentUser:
    id: uuid.UUID
    full_name: str
    role: str
    account_status: str


@dataclass(frozen=True)
class RequestContext:
    session: Session
    user: CurrentUser
    org_id: uuid.UUID | None


@lru_cache(maxsize=4)
def _build_verifier(
    supabase_url: str, leeway_seconds: int, jwks_cache_seconds: int
) -> SupabaseJWTVerifier:
    return SupabaseJWTVerifier(
        supabase_url,
        leeway_seconds=leeway_seconds,
        jwks_cache_seconds=jwks_cache_seconds,
    )


def get_verifier() -> SupabaseJWTVerifier | None:
    if settings.supabase_url is None:
        return None
    return _build_verifier(
        settings.supabase_url, settings.jwt_leeway_seconds, settings.jwks_cache_seconds
    )


def get_session_factory() -> sessionmaker[Session] | None:
    # Looked up at call time so configuration and tests see the current value.
    return database.SessionLocal


def get_verified_token(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    verifier: SupabaseJWTVerifier | None = Depends(get_verifier),
) -> VerifiedToken:
    """Step 1. Pure token verification: no database access."""
    if verifier is None:
        raise unavailable("Authentication is not configured on this server")
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise unauthorized()
    try:
        return verifier.verify(credentials.credentials)
    except KeysUnavailable as exc:
        raise unavailable("Authentication keys are temporarily unavailable") from exc
    except TokenError as exc:
        raise unauthorized() from exc


def set_transaction_identity(session: Session, user_id: uuid.UUID) -> None:
    session.execute(_SET_USER_ID, {"user_id": str(user_id)})


def set_transaction_organisation(session: Session, org_id: uuid.UUID) -> None:
    session.execute(_SET_ORG_ID, {"org_id": str(org_id)})


def get_request_context(
    token: VerifiedToken = Depends(get_verified_token),
    organisation_header: str | None = Header(default=None, alias=ORGANISATION_HEADER),
    session_factory: sessionmaker[Session] | None = Depends(get_session_factory),
) -> Iterator[RequestContext]:
    """Steps 2-5. Use with Depends(..., scope="function") so the transaction
    commits or rolls back before the response is sent."""
    requested_org: uuid.UUID | None = None
    if organisation_header is not None:
        try:
            requested_org = parse_canonical_uuid(organisation_header.strip())
        except ValueError as exc:
            raise bad_request(f"{ORGANISATION_HEADER} must be a UUID") from exc

    if session_factory is None:
        raise unavailable("This server has no database configured")

    session = session_factory()
    try:
        with session.begin():
            set_transaction_identity(session, token.user_id)

            profile = (
                session.execute(_LOAD_PROFILE, {"user_id": str(token.user_id)})
                .mappings()
                .one_or_none()
            )
            if profile is None:
                raise forbidden("Profile not provisioned")
            if profile["account_status"] != "active":
                raise forbidden("Account is not active")

            org_id: uuid.UUID | None = None
            if requested_org is not None:
                member = session.execute(
                    _ACTIVE_MEMBERSHIP,
                    {"user_id": str(token.user_id), "org_id": str(requested_org)},
                ).first()
                if member is None:
                    raise forbidden("Not an active member of this organisation")
                set_transaction_organisation(session, requested_org)
                org_id = requested_org

            yield RequestContext(
                session=session,
                user=CurrentUser(
                    id=token.user_id,
                    full_name=profile["full_name"],
                    role=profile["role"],
                    account_status=profile["account_status"],
                ),
                org_id=org_id,
            )
    finally:
        session.close()


def require_role(*roles: str) -> Callable[..., RequestContext]:
    """Default deny: 403 unless the caller's application role is listed.

    The application role comes from public.users, never from the token.
    """
    allowed = frozenset(roles)

    def checker(
        context: RequestContext = Depends(get_request_context, scope="function"),
    ) -> RequestContext:
        if context.user.role not in allowed:
            raise forbidden()
        return context

    return checker
