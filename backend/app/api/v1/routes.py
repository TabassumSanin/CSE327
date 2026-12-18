"""First read endpoints. Every row returned is filtered by RLS, not by Python.

The queries add no ownership condition of their own: what a caller sees is
decided by the session 3 policies keyed on app.user_id / app.org_id. The
caller's id is used only to compute display flags (is_own, side).
"""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import text

from app.api.v1.schemas import ClaimOut, ListingOut, MembershipOut, MeOut
from app.identity.context import RequestContext, require_role

router = APIRouter(prefix="/api/v1", tags=["v1"])

# DEC-1 is undecided, so an admin is treated like any signed-in user here and
# RLS shows them only their own rows.
any_signed_in_role = require_role("donor", "recipient", "admin")

_MY_MEMBERSHIPS = text(
    "SELECT organisation_id, member_role::text AS member_role, status::text AS status"
    " FROM public.organisation_members ORDER BY organisation_id"
)

_LISTINGS = text(
    "SELECT id, title, category, quantity_total, quantity_unit, available_quantity,"
    " allergens, safe_until, pickup_start, pickup_end, status::text AS status,"
    " review_status::text AS review_status, organisation_id,"
    " (donor_user_id = :user_id) AS is_own"
    " FROM public.listings ORDER BY created_at DESC, id"
)

_CLAIMS = text(
    "SELECT c.id, c.listing_id, c.status::text AS status, c.quantity_reserved,"
    " c.reserved_at, c.expires_at, c.collected_at,"
    " CASE WHEN c.recipient_user_id = :user_id THEN 'recipient'"
    "      WHEN EXISTS (SELECT 1 FROM public.listings l"
    "                   WHERE l.id = c.listing_id AND l.donor_user_id = :user_id)"
    "      THEN 'donor' ELSE 'organisation' END AS side"
    " FROM public.claims c ORDER BY c.reserved_at DESC, c.id"
)


@router.get("/me", response_model=MeOut)
def read_me(context: RequestContext = Depends(any_signed_in_role, scope="function")):
    memberships = context.session.execute(_MY_MEMBERSHIPS).mappings().all()
    return MeOut(
        id=context.user.id,
        full_name=context.user.full_name,
        role=context.user.role,
        account_status=context.user.account_status,
        memberships=[MembershipOut(**row) for row in memberships],
    )


@router.get("/listings", response_model=list[ListingOut])
def read_listings(
    context: RequestContext = Depends(any_signed_in_role, scope="function"),
):
    rows = context.session.execute(_LISTINGS, {"user_id": str(context.user.id)})
    return [ListingOut(**row) for row in rows.mappings().all()]


@router.get("/claims", response_model=list[ClaimOut])
def read_claims(
    context: RequestContext = Depends(any_signed_in_role, scope="function"),
):
    rows = context.session.execute(_CLAIMS, {"user_id": str(context.user.id)})
    return [ClaimOut(**row) for row in rows.mappings().all()]
