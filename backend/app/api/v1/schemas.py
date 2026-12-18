"""Response models for /api/v1. These are the API-layer column projections.

Deliberately absent (A7 session 1 D8):
- listings: pickup_address, pickup_location, pickup_instructions,
  transport_notes, donor_user_id
- claims: pickup_code_hash, pickup_code_attempts, admin_override_*
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class MembershipOut(BaseModel):
    organisation_id: uuid.UUID
    member_role: str
    status: str


class MeOut(BaseModel):
    id: uuid.UUID
    full_name: str
    role: str
    account_status: str
    memberships: list[MembershipOut]


class ListingOut(BaseModel):
    id: uuid.UUID
    title: str | None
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
