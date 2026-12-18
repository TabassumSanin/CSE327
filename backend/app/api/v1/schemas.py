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

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
)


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


class ProfileCreateIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["donor", "recipient"]


class ProfileOut(BaseModel):
    id: uuid.UUID
    full_name: str
    role: str
    account_status: str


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
    # Only ever filled for the caller's own listing.
    rejection_reason: str | None = None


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


def _text(low: int, high: int) -> StringConstraints:
    # PostgreSQL text cannot hold a NUL character, so refuse it here.
    return StringConstraints(
        strip_whitespace=True, min_length=low, max_length=high, pattern=r"^[^\x00]*$"
    )


class ListingCreateIn(BaseModel):
    """POST /api/v1/listings. The donor is the signed-in user."""

    model_config = ConfigDict(extra="forbid")

    title: Annotated[str, _text(2, 120)]
    description: Annotated[str, _text(0, 2000)] | None = None
    category: Literal["cooked_meals", "bakery", "packaged", "raw_produce", "beverages"]
    quantity: Annotated[Decimal, Field(gt=0, le=100000, decimal_places=2)]
    unit: Literal["kg", "g", "litre", "ml", "pieces", "packs", "boxes", "bags", "trays"]
    storage: Literal["ambient", "hot_holding", "refrigerated", "frozen"]
    temperature: Annotated[Decimal, Field(ge=-40, le=120, decimal_places=2)] | None = (
        None
    )
    allergens: Annotated[
        list[Annotated[str, _text(1, 50)]], Field(min_length=1, max_length=20)
    ]
    prepared_at: AwareDatetime
    safe_until: AwareDatetime
    pickup_start: AwareDatetime
    pickup_end: AwareDatetime
    pickup_address: Annotated[str, _text(3, 300)]
    pickup_instructions: Annotated[str, _text(0, 500)] | None = None
    food_safety_declared: Literal[True]


class PendingListingOut(BaseModel):
    """The admin review queue. The donor's phone and email are left out."""

    id: uuid.UUID
    title: str | None
    description: str | None
    category: str | None
    quantity_total: float | None
    quantity_unit: str | None
    storage_condition: str | None
    temperature_c: float | None
    allergens: list[str]
    prepared_at: datetime | None
    rule_safe_until: datetime | None
    safe_until: datetime | None
    pickup_start: datetime | None
    pickup_end: datetime | None
    pickup_address: str | None
    submitted_at: datetime
    donor_name: str
    organisation_name: str | None


class JoinableOrganisationOut(BaseModel):
    id: uuid.UUID
    name: str


class MembershipRequestIn(BaseModel):
    """The person is the caller; only the organisation is chosen."""

    model_config = ConfigDict(extra="forbid")

    organisation_id: uuid.UUID


class MembershipRequestOut(BaseModel):
    organisation_id: uuid.UUID
    status: str


class PendingMembershipOut(BaseModel):
    """An open request. The person's phone and email are left out."""

    id: uuid.UUID
    full_name: str
    organisation_name: str
    requested_at: datetime


class MembershipDecisionOut(BaseModel):
    id: uuid.UUID
    status: str


class AdminCategoryOut(BaseModel):
    category: str | None
    count: int


class AdminDonationOut(BaseModel):
    id: uuid.UUID
    title: str | None
    category: str | None
    quantity_total: float | None
    quantity_unit: str | None
    available_quantity: float | None
    status: str
    review_status: str
    safe_until: datetime | None
    created_at: datetime
    donor_name: str


class AdminUserOut(BaseModel):
    id: uuid.UUID
    full_name: str
    role: str
    account_status: str
    created_at: datetime


class AdminOverviewOut(BaseModel):
    """The admin dashboard. Emails, phones and addresses are left out."""

    users: int
    donations: int
    pending_reviews: int
    active_reservations: int
    completed_collections: int
    categories: list[AdminCategoryOut]
    recent_donations: list[AdminDonationOut]
    recent_users: list[AdminUserOut]


class AdminClaimOut(BaseModel):
    """A reservation for administrators. No pickup address or code data."""

    id: uuid.UUID
    status: str
    quantity_reserved: float
    quantity_unit: str | None
    reserved_at: datetime
    expires_at: datetime
    collected_at: datetime | None
    listing_title: str | None
    donor_name: str
    recipient_name: str
    recipient_organisation_name: str | None


class ListingRejectIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: Annotated[str, _text(1, 500)]


class ListingReviewOut(BaseModel):
    id: uuid.UUID
    review_status: Literal["approved", "rejected"]


class PickupDetailsOut(BaseModel):
    """Only for the recipient of a confirmed reservation."""

    pickup_address: str | None
    pickup_instructions: str | None
    pickup_start: datetime | None
    pickup_end: datetime | None


class PickupCodeOut(BaseModel):
    """The only response that ever carries a pickup code."""

    code: str
    expires_at: datetime


class ClaimCompleteIn(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)

    code: Annotated[
        str, StringConstraints(strip_whitespace=True, pattern=r"^[0-9]{6}$")
    ]
