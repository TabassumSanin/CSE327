/**
 * Response shapes of the backend's `/api/v1` endpoints.
 *
 * These mirror `backend/app/api/v1/schemas.py`. The backend deliberately leaves
 * out pickup address, exact location, pickup instructions, transport notes and
 * the donor's identity from listings, and pickup-code data from claims, so
 * those fields do not exist there either. Only PickupDetails and PickupCode,
 * for the recipient of a confirmed reservation, carry them.
 */

export type AppRole = "donor" | "recipient" | "admin";

export const APP_ROLES: readonly AppRole[] = ["donor", "recipient", "admin"];

export function isAppRole(value: unknown): value is AppRole {
  return typeof value === "string" && (APP_ROLES as readonly string[]).includes(value);
}

export interface MembershipSummary {
  organisation_id: string;
  member_role: string;
  status: string;
  /** Null when the organisation is not visible to the caller. */
  organisation_name: string | null;
  organisation_verified: boolean;
  /** Only for the caller's own rejected request. */
  rejection_reason?: string | null;
}

export interface MeResponse {
  id: string;
  full_name: string;
  role: string;
  account_status: string;
  memberships: MembershipSummary[];
}

export interface ListingSummary {
  id: string;
  title: string | null;
  description: string | null;
  category: string | null;
  quantity_total: number | null;
  quantity_unit: string | null;
  available_quantity: number | null;
  allergens: string[];
  safe_until: string | null;
  pickup_start: string | null;
  pickup_end: string | null;
  status: string;
  review_status: string;
  organisation_id: string | null;
  is_own: boolean;
  /** Only filled for the caller's own rejected listing. */
  rejection_reason?: string | null;
}

export interface ClaimSummary {
  id: string;
  listing_id: string;
  status: string;
  quantity_reserved: number;
  reserved_at: string;
  expires_at: string;
  collected_at: string | null;
  side: "recipient" | "donor" | "organisation";
  /** Null when the listing is no longer visible to the caller. */
  listing_title: string | null;
  quantity_unit: string | null;
  /** The organisation's name when the claim was made. */
  recipient_organisation_name: string | null;
}

/** A listing waiting for review, for administrators only. */
export interface PendingListing {
  id: string;
  title: string | null;
  description: string | null;
  category: string | null;
  quantity_total: number | null;
  quantity_unit: string | null;
  storage_condition: string | null;
  temperature_c: number | null;
  allergens: string[];
  prepared_at: string | null;
  rule_safe_until: string | null;
  safe_until: string | null;
  pickup_start: string | null;
  pickup_end: string | null;
  pickup_address: string | null;
  submitted_at: string;
  donor_name: string;
  organisation_name: string | null;
}

/** GET /claims/{id}/pickup: the recipient's own confirmed reservation only. */
export interface PickupDetails {
  pickup_address: string | null;
  pickup_instructions: string | null;
  pickup_start: string | null;
  pickup_end: string | null;
}

/** POST /claims/{id}/pickup-code: the only response that carries a code. */
export interface PickupCode {
  code: string;
  expires_at: string;
}

/** GET /admin/overview, for administrators only. No emails, phones or addresses. */
export interface AdminOverview {
  users: number;
  donations: number;
  pending_reviews: number;
  active_reservations: number;
  completed_collections: number;
  categories: { category: string | null; count: number }[];
  recent_donations: {
    id: string;
    title: string | null;
    category: string | null;
    quantity_total: number | null;
    quantity_unit: string | null;
    available_quantity: number | null;
    status: string;
    review_status: string;
    safe_until: string | null;
    created_at: string;
    donor_name: string;
  }[];
  recent_users: { id: string; full_name: string; role: string; account_status: string; created_at: string }[];
}

/** GET /admin/claims, for administrators only. No pickup address or code. */
export interface AdminClaim {
  id: string;
  status: string;
  quantity_reserved: number;
  quantity_unit: string | null;
  reserved_at: string;
  expires_at: string;
  collected_at: string | null;
  listing_title: string | null;
  donor_name: string;
  recipient_name: string;
  recipient_organisation_name: string | null;
}

/** GET /organisations/joinable: verified organisations a recipient may ask to join. */
export interface JoinableOrganisation {
  id: string;
  name: string;
}

/** GET /admin/memberships/pending, for administrators only. */
export interface PendingMembership {
  id: string;
  full_name: string;
  organisation_name: string;
  requested_at: string;
}

/** GET /demands: the recipient's own food demands. */
export interface DemandSummary {
  id: string;
  category: string | null;
  quantity_needed: number;
  quantity_unit: string;
  urgency: string;
  dietary_needs: string[];
  needed_by: string | null;
  transport: string | null;
  status: string;
  expires_at: string;
  created_at: string;
}

/** GET /matches: a suggestion, with its score and parts from 0 to 100. */
export interface SuggestedMatch {
  listing_id: string;
  demand_id: string;
  score: number;
  shelf_life: number;
  quantity: number;
  dietary: number;
  priority: number;
  ask_donor: string[];
  title: string | null;
  category: string | null;
  available_quantity: number;
  quantity_unit: string | null;
  safe_until: string;
  pickup_end: string;
}

/** GET /notifications: what others did with the caller's food or requests. */
export interface NotificationItem {
  id: string;
  action: string;
  subject: string | null;
  created_at: string;
}

/** GET /admin/users, for administrators only. No emails or phones. */
export interface AdminUser {
  id: string;
  full_name: string;
  role: string;
  account_status: string;
  organisations: string | null;
  created_at: string;
}

/** GET /admin/donations, for administrators only. No pickup address. */
export interface AdminDonation {
  id: string;
  title: string | null;
  category: string | null;
  quantity_total: number | null;
  quantity_unit: string | null;
  available_quantity: number | null;
  status: string;
  review_status: string;
  safe_until: string | null;
  submitted_at: string;
  donor_name: string;
}

/** GET /admin/report, for administrators only. Completed pickups only. */
export interface AdminReport {
  pickups: number;
  kg: number;
  meals: number;
  without_weight: number;
  kg_per_meal: number;
  donors: number;
  recipients: number;
  organisations: number;
  months: { month: string; pickups: number; kg: number }[];
}
