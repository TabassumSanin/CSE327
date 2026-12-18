"""Response models for /api/v1. These are the API-layer column projections.

Deliberately absent (A7 session 1 D8):
- listings: pickup_address, pickup_location, pickup_instructions,
  transport_notes, donor_user_id
- claims: pickup_code_hash, pickup_code_attempts, admin_override_*
"""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints


class MembershipOut(BaseModel):
    organisation_id: uuid.UUID
    member_role: str
    status: str
    # Read through RLS: NULL / false when the organisation row is hidden.
    organisation_name: str | None = None
    organisation_verified: bool = False


class MeOut(BaseModel):
    id: uuid.UUID
    full_name: str
    role: str
    account_status: str
    memberships: list[MembershipOut]


class ListingOut(BaseModel):
    id: uuid.UUID
    title: str | None
    description: str | None = None
    category: str | None
    quantity_total: float | None
    quantity_unit: str | None
    available_quantity: float | None
    allergens: list[str]
    safe_until: datetime | None
    pickup_start: datetime | None
    pickup_end: datetime | None
    status: str
    review_status: str
    organisation_id: uuid.UUID | None
    is_own: bool


class ClaimOut(BaseModel):
    id: uuid.UUID
    listing_id: uuid.UUID
    status: str
    quantity_reserved: float
    reserved_at: datetime
    expires_at: datetime
    collected_at: datetime | None
    side: Literal["recipient", "donor", "organisation"]
    # NULL when the listing is no longer visible to the caller (RLS).
    listing_title: str | None = None
    quantity_unit: str | None = None
    # U13 snapshot taken when the claim was created.
    recipient_organisation_name: str | None = None


class ClaimCreateIn(BaseModel):
    """POST /api/v1/claims. The organisation comes from X-Organisation-Id."""

    model_config = ConfigDict(extra="forbid")

    listing_id: uuid.UUID
    quantity: Annotated[Decimal, Field(gt=0, max_digits=10, decimal_places=2)]


class ClaimCancelIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)
    ]
