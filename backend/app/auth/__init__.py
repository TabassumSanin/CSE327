"""Custom Google OAuth sign-in for the Smart Food Waste Exchange backend.

This package is written but not exercised against Google, a database, or a
browser. See `app.auth.google` for the OAuth client, `app.auth.session` for
the signed session token, and `app.auth.dependencies` for the request
dependencies that resolve the current user.
"""

from app.auth.google import (
    GoogleIdentity,
    GoogleOAuthError,
    GoogleOAuthNotConfigured,
    build_authorization_url,
    code_challenge_for,
    exchange_code_for_tokens,
    generate_code_verifier,
    generate_state,
    states_match,
    verify_id_token,
)
from app.auth.session import (
    SessionClaims,
    SessionSecretNotConfigured,
    SessionTokenError,
    create_session_token,
    verify_session_token,
)

__all__ = [
    "GoogleIdentity",
    "GoogleOAuthError",
    "GoogleOAuthNotConfigured",
    "SessionClaims",
    "SessionSecretNotConfigured",
    "SessionTokenError",
    "build_authorization_url",
    "code_challenge_for",
    "create_session_token",
    "exchange_code_for_tokens",
    "generate_code_verifier",
    "generate_state",
    "states_match",
    "verify_id_token",
    "verify_session_token",
]
