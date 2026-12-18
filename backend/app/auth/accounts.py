"""Resolve a verified Google identity to a platform user.

NOTHING IN THIS MODULE HAS BEEN RUN AGAINST A DATABASE. It is covered by
unit tests that use a stub session.

Deliberate limitation: this module never creates an account
-----------------------------------------------------------
A Google sign-in either finds an existing platform account or it fails. It
does not provision one, and that is a deliberate choice rather than an
omission:

* UC-02 requires administrator approval before a recipient can post demands
  or claim food, and the register screen says recipient applications are
  "pending administrator review".
* The approved `account_status` enum is `active | suspended | deactivated`.
  There is **no pending value**, so the schema cannot represent "signed up,
  awaiting approval". Creating a row would therefore have to pick `active`,
  which silently grants an unapproved account.
* `users.role` defaults to `recipient` in the schema, so an unconfigured
  auto-provision would create exactly the account type UC-02 gates.

Choosing a different behaviour — auto-provision as donor, or add a pending
account status, or require an invitation — is a project-lead decision with
schema and product consequences. It is not made here.

Matching is by verified Google email
------------------------------------
U11 puts the login email only in the authentication service, so the lookup
goes through `auth.users.email`, never through `public.users`, which has no
email column. The email is the one Google verified, so it is a sound key.
Google's `sub` is the more durable identifier, but the approved schema has
no column to store it; adding one is a schema change.

`auth.users` is deliberately modelled in the ORM as only its primary key
(`app/models/users.py`), so these queries are raw SQL against the identity
table rather than ORM entities. That keeps the ORM's "Supabase owns this
table" comment true.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.auth.google import GoogleIdentity
from app.models.enums import AccountStatus, UserRole


class AccountResolutionError(Exception):
    """A verified Google identity could not be turned into a session.

    The message is safe to log. `NoAccountForIdentity` is the one case whose
    cause is safe to tell the person signing in, because they can only
    discover it by controlling the Google account in question.
    """


class NoAccountForIdentity(AccountResolutionError):
    """No platform account exists for this Google account's verified email."""


class AccountNotActive(AccountResolutionError):
    """The account exists but is suspended or deactivated."""


@dataclass(frozen=True)
class ResolvedUser:
    """The platform user a session will be issued for.

    `role` and `account_status` are read here for the response body only.
    They are deliberately **not** placed in the session token: the token is a
    bearer credential, and a role inside it cannot be revoked. Every
    authorization decision re-reads them from the database.
    """

    id: uuid.UUID
    full_name: str
    role: UserRole
    account_status: AccountStatus


_FIND_IDENTITY_SQL = text(
    """
    SELECT id
    FROM auth.users
    WHERE email IS NOT NULL
      AND lower(email) = lower(:email)
    """
)

_LOAD_USER_SQL = text(
    """
    SELECT id, full_name, role, account_status
    FROM users
    WHERE id = :user_id
    """
)

_TOUCH_SIGN_IN_SQL = text(
    """
    UPDATE auth.users SET last_sign_in_at = now() WHERE id = :user_id
    """
)

_TOUCH_LOGIN_SQL = text(
    """
    UPDATE users SET last_login_at = now() WHERE id = :user_id
    """
)


def resolve_user_for_identity(
    session: Session,
    identity: GoogleIdentity,
) -> ResolvedUser:
    """Look up the platform account for a verified Google identity.

    Raises `NoAccountForIdentity` when no account matches, `AccountNotActive`
    when the account is suspended or deactivated, and `AccountResolutionError`
    when the identity row exists without a profile row, which is a data
    integrity failure rather than a sign-in failure.
    """
    identity_id = session.execute(
        _FIND_IDENTITY_SQL, {"email": identity.email}
    ).scalar_one_or_none()

    if identity_id is None:
        raise NoAccountForIdentity("no auth.users row for this Google email")

    row = session.execute(
        _LOAD_USER_SQL, {"user_id": identity_id}
    ).one_or_none()

    if row is None:
        # auth.users has a row but public.users does not. The FK is
        # RESTRICT, so this cannot arise from normal writes; it means the
        # identity row was created outside the application.
        raise AccountResolutionError(
            "auth.users row has no matching public.users profile"
        )

    user_id, full_name, role, account_status = row

    try:
        resolved_role = UserRole(role)
        resolved_status = AccountStatus(account_status)
    except ValueError as exc:
        raise AccountResolutionError(
            "stored role or status is not a known value"
        ) from exc

    if resolved_status is not AccountStatus.ACTIVE:
        raise AccountNotActive(f"account_status is {resolved_status.value}")

    return ResolvedUser(
        id=user_id,
        full_name=full_name,
        role=resolved_role,
        account_status=resolved_status,
    )


def record_sign_in(session: Session, user_id: uuid.UUID) -> None:
    """Stamp the two sign-in columns for a successful login.

    `auth.users.last_sign_in_at` and `users.last_login_at` exist for this
    purpose. Both writes happen in the caller's transaction, so a failure
    here rolls the sign-in back rather than issuing a session for a login
    that was not recorded.

    `updated_at` on `users` is advanced by the `trg_users_set_updated_at`
    trigger from migration 0002, not by this statement.
    """
    try:
        session.execute(_TOUCH_SIGN_IN_SQL, {"user_id": user_id})
        session.execute(_TOUCH_LOGIN_SQL, {"user_id": user_id})
    except SQLAlchemyError as exc:
        raise AccountResolutionError("could not record the sign-in") from exc
