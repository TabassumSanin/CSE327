from pathlib import Path

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"

# Google OAuth settings are optional so the application still starts, and the
# health endpoint still answers, when they are absent. The sign-in endpoints
# refuse to run without them rather than failing at import time.
GOOGLE_OAUTH_FIELDS = ("google_client_id", "google_client_secret", "session_secret")


class Settings(BaseSettings):
    app_env: str = "development"
    # One website address, or several separated by commas (the first is the
    # main one), e.g. "https://example.vercel.app,http://localhost:3000".
    frontend_origin: str = "http://localhost:3000"
    database_url: SecretStr | None = None

    # Custom Google OAuth (NOT Supabase Auth). See backend/app/auth/google.py.
    google_client_id: str | None = None
    google_client_secret: SecretStr | None = None
    # Must be at least 32 bytes. Used to sign session tokens with HMAC-SHA256.
    session_secret: SecretStr | None = None
    # Where Google redirects the browser back to. This value must match the
    # redirect URI registered on the Google OAuth client exactly.
    google_redirect_uri: str = "http://localhost:8000/auth/google/callback"
    session_ttl_seconds: int = 7 * 24 * 60 * 60

    # Supabase Auth JWT verification (AUTH-01, A7). Not secrets. Without
    # SUPABASE_URL every /api/v1 endpoint answers 503; /health still works.
    # Example: https://<project-ref>.supabase.co (no trailing path).
    supabase_url: str | None = None
    jwt_leeway_seconds: int = 30
    jwks_cache_seconds: int = 300

    # Keys the pickup-code hashes (U16, TQ6). At least 32 characters. Without
    # it only the pickup-code endpoints answer 503.
    pickup_code_secret: SecretStr | None = None

    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @field_validator(
        "database_url",
        "google_client_id",
        "google_client_secret",
        "session_secret",
        "supabase_url",
        "pickup_code_secret",
        mode="before",
    )
    @classmethod
    def empty_value_to_none(cls, value: object) -> object:
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @property
    def frontend_origins(self) -> list[str]:
        """The allowed website addresses, without trailing slashes. Never "*"."""
        parts = (part.strip().rstrip("/") for part in self.frontend_origin.split(","))
        return [part for part in parts if part and part != "*"]

    @property
    def google_oauth_configured(self) -> bool:
        """True only when a complete Google OAuth configuration is present."""
        return all(getattr(self, field) is not None for field in GOOGLE_OAUTH_FIELDS)


settings = Settings()
