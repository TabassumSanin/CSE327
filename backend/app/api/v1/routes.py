"""The /api/v1 endpoints. Every row returned is filtered by RLS, not by Python.

The read queries add no ownership condition of their own: what a caller sees
is decided by the policies keyed on app.user_id / app.org_id. The caller's id
is used only to compute display flags (is_own, side).

Claim writes (claims session 1) and listing submission and review (listings
session 1) go through app_private functions only; see app.claims.service and
app.listings.service. Abandoned holds are released at the start of every
listing and claim request (D4).
"""

from __future__ import annotations

import uuid
from dataclasses import asdict

from fastapi import APIRouter, Depends, Response, status
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.admin import service as admin
from app.api.v1.schemas import (
    AccountStatusOut,
    AdminClaimOut,
    AdminDonationRowOut,
    AdminOverviewOut,
    AdminReportOut,
    AdminUserRowOut,
    ClaimCancelIn,
    ClaimCompleteIn,
    ClaimCreateIn,
    ClaimOut,
    DemandCreatedOut,
    DemandCreateIn,
    DemandOut,
    JoinableOrganisationOut,
    ListingCancelOut,
    ListingCreateIn,
    ListingOut,
    ListingRejectIn,
    ListingReviewOut,
    MatchOut,
    MembershipDecisionOut,
    MembershipOut,
    MembershipRequestIn,
    MembershipRequestOut,
    MeOut,
    NotificationOut,
    PendingListingOut,
    PendingMembershipOut,
    PickupCodeOut,
    PickupDetailsOut,
    ProfileCreateIn,
    ProfileOut,
    ReasonIn,
)
from app.claims import pickup
from app.claims import service as claims
from app.demands import service as demands
from app.identity.context import (
    RequestContext,
    get_session_factory,
    get_verified_token,
    require_role,
)
from app.identity.errors import bad_request, not_found, unavailable
from app.identity.provisioning import create_own_profile
from app.identity.supabase_jwt import VerifiedToken
from app.listings import service as listings
from app.memberships import service as memberships_service
from app.notifications import service as notifications

router = APIRouter(prefix="/api/v1", tags=["v1"])

# DEC-1 is undecided, so an admin is treated like any signed-in user here and
# RLS shows them only their own rows.
any_signed_in_role = require_role("donor", "recipient", "admin")
# Only recipients reserve food (D3); the functions re-check this.
recipient_only = require_role("recipient")
# Listings session 1: the functions re-check both roles.
donor_only = require_role("donor")
admin_only = require_role("admin")
donor_or_recipient = require_role("donor", "recipient")

# The organisation row is read through RLS (P3 verified, P4 own active
# membership). If it is hidden, the name is NULL and verified is false.
_MY_MEMBERSHIPS = text(
    "SELECT m.organisation_id, m.member_role::text AS member_role,"
    " CASE WHEN m.status = 'rejected' THEN m.decision_note END AS rejection_reason,"
    " m.status::text AS status, o.name AS organisation_name,"
    " COALESCE(o.verification_status = 'verified' AND o.deactivated_at IS NULL,"
    " false) AS organisation_verified"
    " FROM public.organisation_members m"
    " LEFT JOIN public.organisations o ON o.id = m.organisation_id"
    " ORDER BY m.organisation_id"
)

_LISTINGS = text(
    "SELECT id, title, description, category, quantity_total, quantity_unit,"
    " available_quantity, allergens, safe_until, pickup_start, pickup_end,"
    " status::text AS status,"
    " review_status::text AS review_status, organisation_id,"
    " (donor_user_id = :user_id) AS is_own,"
    " CASE WHEN donor_user_id = :user_id THEN rejection_reason END"
    " AS rejection_reason"
    " FROM public.listings ORDER BY created_at DESC, id"
)
# The id filter only picks the row; RLS still decides whether it is visible.
_LISTING_ONE = text(
    "SELECT id, title, description, category, quantity_total, quantity_unit,"
    " available_quantity, allergens, safe_until, pickup_start, pickup_end,"
    " status::text AS status,"
    " review_status::text AS review_status, organisation_id,"
    " (donor_user_id = :user_id) AS is_own,"
    " CASE WHEN donor_user_id = :user_id THEN rejection_reason END"
    " AS rejection_reason"
    " FROM public.listings WHERE id = CAST(:listing_id AS uuid)"
)

_CLAIMS = text(
    "SELECT c.id, c.listing_id, c.status::text AS status, c.quantity_reserved,"
    " c.reserved_at, c.expires_at, c.collected_at,"
    " lt.title AS listing_title, lt.quantity_unit,"
    " c.recipient_organisation_name,"
    " CASE WHEN c.recipient_user_id = :user_id THEN 'recipient'"
    "      WHEN EXISTS (SELECT 1 FROM public.listings l"
    "                   WHERE l.id = c.listing_id AND l.donor_user_id = :user_id)"
    "      THEN 'donor' ELSE 'organisation' END AS side"
    " FROM public.claims c"
    " LEFT JOIN public.listings lt ON lt.id = c.listing_id"
    " ORDER BY c.reserved_at DESC, c.id"
)
_CLAIM_ONE = text(
    "SELECT c.id, c.listing_id, c.status::text AS status, c.quantity_reserved,"
    " c.reserved_at, c.expires_at, c.collected_at,"
    " lt.title AS listing_title, lt.quantity_unit,"
    " c.recipient_organisation_name,"
    " CASE WHEN c.recipient_user_id = :user_id THEN 'recipient'"
    "      WHEN EXISTS (SELECT 1 FROM public.listings l"
    "                   WHERE l.id = c.listing_id AND l.donor_user_id = :user_id)"
    "      THEN 'donor' ELSE 'organisation' END AS side"
    " FROM public.claims c"
    " LEFT JOIN public.listings lt ON lt.id = c.listing_id"
    " WHERE c.id = CAST(:claim_id AS uuid)"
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


@router.post("/profile", response_model=ProfileOut, status_code=status.HTTP_201_CREATED)
def create_profile(
    body: ProfileCreateIn,
    token: VerifiedToken = Depends(get_verified_token),
    session_factory: sessionmaker[Session] | None = Depends(get_session_factory),
):
    """First Google sign-in: the caller picks donor or recipient once."""
    if session_factory is None:
        raise unavailable("This server has no database configured")
    profile = create_own_profile(session_factory, token, body.role)
    return ProfileOut(
        id=token.user_id,
        full_name=profile.full_name,
        role=profile.role,
        account_status=profile.account_status,
    )


@router.get("/listings", response_model=list[ListingOut])
def read_listings(
    context: RequestContext = Depends(any_signed_in_role, scope="function"),
):
    claims.expire_stale_claims(context.session)
    rows = context.session.execute(_LISTINGS, {"user_id": str(context.user.id)})
    return [ListingOut(**row) for row in rows.mappings().all()]


@router.get("/listings/{listing_id}", response_model=ListingOut)
def read_listing(
    listing_id: uuid.UUID,
    context: RequestContext = Depends(any_signed_in_role, scope="function"),
):
    claims.expire_stale_claims(context.session)
    row = (
        context.session.execute(
            _LISTING_ONE,
            {"user_id": str(context.user.id), "listing_id": str(listing_id)},
        )
        .mappings()
        .one_or_none()
    )
    if row is None:
        raise not_found("Listing not found")
    return ListingOut(**row)


@router.get("/claims", response_model=list[ClaimOut])
def read_claims(
    context: RequestContext = Depends(any_signed_in_role, scope="function"),
):
    claims.expire_stale_claims(context.session)
    rows = context.session.execute(_CLAIMS, {"user_id": str(context.user.id)})
    return [ClaimOut(**row) for row in rows.mappings().all()]


def _claim_out(context: RequestContext, claim_id: uuid.UUID) -> ClaimOut:
    row = (
        context.session.execute(
            _CLAIM_ONE, {"user_id": str(context.user.id), "claim_id": str(claim_id)}
        )
        .mappings()
        .one()
    )
    return ClaimOut(**row)


def _stale(result: str) -> JSONResponse:
    # Returned, not raised, so the transaction commits any release first.
    return JSONResponse(
        status_code=status.HTTP_409_CONFLICT,
        content={"detail": claims.STALE_RESULTS.get(result, "Conflict")},
    )


@router.post("/claims", response_model=ClaimOut, status_code=status.HTTP_201_CREATED)
def create_claim(
    body: ClaimCreateIn,
    context: RequestContext = Depends(recipient_only, scope="function"),
):
    # Stage 4B.1 D7: individual claims are unavailable, so an organisation
    # context is required.
    if context.org_id is None:
        raise bad_request("X-Organisation-Id is required to reserve food")
    claims.expire_stale_claims(context.session)
    claim_id = claims.create_claim(context.session, body.listing_id, body.quantity)
    return _claim_out(context, claim_id)


@router.post("/claims/{claim_id}/confirm", response_model=ClaimOut)
def confirm_claim(
    claim_id: uuid.UUID,
    context: RequestContext = Depends(recipient_only, scope="function"),
):
    result = claims.confirm_claim(context.session, claim_id)
    if result != "reserved":
        return _stale(result)
    return _claim_out(context, claim_id)


@router.post("/claims/{claim_id}/cancel", response_model=ClaimOut)
def cancel_claim(
    claim_id: uuid.UUID,
    body: ClaimCancelIn,
    context: RequestContext = Depends(recipient_only, scope="function"),
):
    result = claims.cancel_claim(context.session, claim_id, body.reason)
    if result != "cancelled":
        return _stale(result)
    return _claim_out(context, claim_id)


@router.get("/claims/{claim_id}/pickup", response_model=PickupDetailsOut)
def read_pickup_details(
    claim_id: uuid.UUID,
    context: RequestContext = Depends(recipient_only, scope="function"),
):
    return PickupDetailsOut(**pickup.pickup_details(context.session, claim_id))


@router.post("/claims/{claim_id}/pickup-code", response_model=PickupCodeOut)
def issue_pickup_code(
    claim_id: uuid.UUID,
    response: Response,
    context: RequestContext = Depends(recipient_only, scope="function"),
):
    code, expires_at = pickup.issue_code(context.session, claim_id)
    response.headers["Cache-Control"] = "no-store"
    return PickupCodeOut(code=code, expires_at=expires_at)


@router.post("/claims/{claim_id}/complete", response_model=ClaimOut)
def complete_claim(
    claim_id: uuid.UUID,
    body: ClaimCompleteIn,
    context: RequestContext = Depends(donor_only, scope="function"),
):
    result = pickup.complete_claim(context.session, claim_id, body.code)
    if result != "completed":
        # Returned, not raised, so the failed attempt is committed.
        code, detail = pickup.REFUSALS.get(result, (409, "Conflict"))
        return JSONResponse(status_code=code, content={"detail": detail})
    return _claim_out(context, claim_id)


@router.post(
    "/listings", response_model=ListingOut, status_code=status.HTTP_201_CREATED
)
def submit_listing(
    body: ListingCreateIn,
    context: RequestContext = Depends(donor_only, scope="function"),
):
    listing_id = listings.submit_listing(context.session, body)
    row = (
        context.session.execute(
            _LISTING_ONE,
            {"user_id": str(context.user.id), "listing_id": str(listing_id)},
        )
        .mappings()
        .one()
    )
    return ListingOut(**row)


@router.get("/organisations/joinable", response_model=list[JoinableOrganisationOut])
def read_joinable_organisations(
    context: RequestContext = Depends(recipient_only, scope="function"),
):
    rows = memberships_service.joinable_organisations(context.session)
    return [JoinableOrganisationOut(**row) for row in rows]


@router.post(
    "/memberships",
    response_model=MembershipRequestOut,
    status_code=status.HTTP_201_CREATED,
)
def request_membership(
    body: MembershipRequestIn,
    context: RequestContext = Depends(recipient_only, scope="function"),
):
    memberships_service.request_membership(context.session, body.organisation_id)
    return MembershipRequestOut(organisation_id=body.organisation_id, status="pending")


@router.get("/admin/memberships/pending", response_model=list[PendingMembershipOut])
def read_pending_memberships(
    context: RequestContext = Depends(admin_only, scope="function"),
):
    rows = memberships_service.pending_memberships(context.session)
    return [PendingMembershipOut(**row) for row in rows]


@router.post(
    "/admin/memberships/{membership_id}/approve", response_model=MembershipDecisionOut
)
def approve_membership(
    membership_id: uuid.UUID,
    context: RequestContext = Depends(admin_only, scope="function"),
):
    memberships_service.decide(context.session, membership_id, approve=True)
    return MembershipDecisionOut(id=membership_id, status="active")


@router.post(
    "/admin/memberships/{membership_id}/reject", response_model=MembershipDecisionOut
)
def reject_membership(
    membership_id: uuid.UUID,
    body: ReasonIn,
    context: RequestContext = Depends(admin_only, scope="function"),
):
    memberships_service.decide(
        context.session, membership_id, approve=False, reason=body.reason
    )
    return MembershipDecisionOut(id=membership_id, status="rejected")


@router.get("/admin/overview", response_model=AdminOverviewOut)
def read_admin_overview(
    context: RequestContext = Depends(admin_only, scope="function"),
):
    return AdminOverviewOut(**admin.overview(context.session))


@router.get("/admin/claims", response_model=list[AdminClaimOut])
def read_admin_claims(
    context: RequestContext = Depends(admin_only, scope="function"),
):
    return [AdminClaimOut(**row) for row in admin.claims(context.session)]


@router.get("/admin/listings/pending", response_model=list[PendingListingOut])
def read_pending_listings(
    context: RequestContext = Depends(admin_only, scope="function"),
):
    rows = listings.pending_listings(context.session)
    return [PendingListingOut(**row) for row in rows]


@router.post("/admin/listings/{listing_id}/approve", response_model=ListingReviewOut)
def approve_listing(
    listing_id: uuid.UUID,
    context: RequestContext = Depends(admin_only, scope="function"),
):
    listings.approve_listing(context.session, listing_id)
    return ListingReviewOut(id=listing_id, review_status="approved")


@router.post("/admin/listings/{listing_id}/reject", response_model=ListingReviewOut)
def reject_listing(
    listing_id: uuid.UUID,
    body: ListingRejectIn,
    context: RequestContext = Depends(admin_only, scope="function"),
):
    listings.reject_listing(context.session, listing_id, body.reason)
    return ListingReviewOut(id=listing_id, review_status="rejected")


@router.post("/listings/{listing_id}/cancel", response_model=ListingCancelOut)
def cancel_listing(
    listing_id: uuid.UUID,
    body: ReasonIn,
    context: RequestContext = Depends(donor_only, scope="function"),
):
    listings.cancel_listing(context.session, listing_id, body.reason)
    return ListingCancelOut(id=listing_id, status="cancelled")


@router.get("/demands", response_model=list[DemandOut])
def read_my_demands(
    context: RequestContext = Depends(recipient_only, scope="function"),
):
    return [DemandOut(**row) for row in demands.mine(context.session)]


@router.post(
    "/demands", response_model=DemandCreatedOut, status_code=status.HTTP_201_CREATED
)
def create_demand(
    body: DemandCreateIn,
    context: RequestContext = Depends(recipient_only, scope="function"),
):
    return DemandCreatedOut(id=demands.create(context.session, body), status="open")


@router.post("/demands/{demand_id}/close", response_model=DemandCreatedOut)
def close_demand(
    demand_id: uuid.UUID,
    context: RequestContext = Depends(recipient_only, scope="function"),
):
    demands.close(context.session, demand_id)
    return DemandCreatedOut(id=demand_id, status="closed")


@router.get("/matches", response_model=list[MatchOut])
def read_suggested_matches(
    context: RequestContext = Depends(recipient_only, scope="function"),
):
    """Worked out when asked for. Nothing is stored and no food is reserved."""
    return [
        MatchOut(
            **asdict(match),
            title=food["title"],
            category=food["category"],
            available_quantity=food["available_quantity"],
            quantity_unit=food["quantity_unit"],
            safe_until=food["safe_until"],
            pickup_end=food["pickup_end"],
        )
        for match, food in demands.suggestions(context.session, context.user.id)
    ]


@router.get("/notifications", response_model=list[NotificationOut])
def read_notifications(
    context: RequestContext = Depends(donor_or_recipient, scope="function"),
):
    return [NotificationOut(**row) for row in notifications.mine(context.session)]


@router.get("/admin/users", response_model=list[AdminUserRowOut])
def read_admin_users(context: RequestContext = Depends(admin_only, scope="function")):
    return [AdminUserRowOut(**row) for row in admin.users(context.session)]


@router.post("/admin/users/{user_id}/suspend", response_model=AccountStatusOut)
def suspend_user(
    user_id: uuid.UUID,
    body: ReasonIn,
    context: RequestContext = Depends(admin_only, scope="function"),
):
    admin.set_account_status(context.session, user_id, True, body.reason)
    return AccountStatusOut(id=user_id, account_status="suspended")


@router.post("/admin/users/{user_id}/reactivate", response_model=AccountStatusOut)
def reactivate_user(
    user_id: uuid.UUID,
    body: ReasonIn,
    context: RequestContext = Depends(admin_only, scope="function"),
):
    admin.set_account_status(context.session, user_id, False, body.reason)
    return AccountStatusOut(id=user_id, account_status="active")


@router.get("/admin/donations", response_model=list[AdminDonationRowOut])
def read_admin_donations(
    context: RequestContext = Depends(admin_only, scope="function"),
):
    rows = admin.donations(context.session)
    return [AdminDonationRowOut(**row) for row in rows]


@router.get("/admin/report", response_model=AdminReportOut)
def read_admin_report(context: RequestContext = Depends(admin_only, scope="function")):
    return admin.report(context.session)
