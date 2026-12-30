/**
 * Rules behind the live admin pages and membership requests. Pure functions only.
 * Every number comes from the rows the backend returned.
 */

import { categoryLabel } from "./listings";
import type { AdminClaim, AdminOverview, AdminUser, MembershipSummary } from "./types";

const COLORS = ["#245C45", "#E0A13C", "#6FA88C", "#C8694A", "#8A9A5B", "#B7C9BE"];

/** What a recipient still has to do about their organisation. */
export function organisationStep(memberships: MembershipSummary[]): "member" | "waiting" | "rejected" | "ask" {
  const has = (status: string) => memberships.some((item) => item.status === status);
  if (has("active")) return "member";
  if (has("pending")) return "waiting";
  return has("rejected") ? "rejected" : "ask";
}

/** Category shares in whole percent, for the donut chart. */
export function categoryShares(categories: AdminOverview["categories"]) {
  const total = categories.reduce((sum, item) => sum + item.count, 0);
  return categories.map((item, index) => ({
    name: categoryLabel(item.category),
    value: total ? Math.round((item.count / total) * 100) : 0,
    color: COLORS[index % COLORS.length],
  }));
}

const STATUS: Record<string, { badge: string; label: string }> = {
  provisional: { badge: "provisional", label: "Waiting for confirmation" },
  reserved: { badge: "confirmed", label: "Confirmed" },
  on_the_way: { badge: "in-progress", label: "On the way" },
  awaiting_confirmation: { badge: "awaiting", label: "Awaiting confirmation" },
  completed: { badge: "completed", label: "Completed" },
  cancelled: { badge: "cancelled", label: "Cancelled" },
  expired: { badge: "expired", label: "Expired" },
};

export function adminClaimStatus(status: string) {
  return STATUS[status] ?? { badge: status, label: status };
}

export const ADMIN_CLAIM_STATUSES = Object.entries(STATUS).map(([value, { label }]) => ({ value, label }));

export function filterAdminClaims(claims: AdminClaim[], search: string, status: string): AdminClaim[] {
  const text = search.trim().toLowerCase();
  return claims.filter(
    (claim) =>
      (status === "all" || claim.status === status) &&
      [claim.listing_title, claim.donor_name, claim.recipient_name, claim.recipient_organisation_name].some((value) =>
        (value ?? "").toLowerCase().includes(text)
      )
  );
}

export function filterUsers(users: AdminUser[], search: string, role: string, status: string): AdminUser[] {
  const text = search.trim().toLowerCase();
  return users.filter(
    (user) =>
      (role === "all" || user.role === role) &&
      (status === "all" || user.account_status === status) &&
      `${user.full_name} ${user.organisations ?? ""}`.toLowerCase().includes(text)
  );
}

/** "2026-12" becomes "Dec". */
export function monthLabel(month: string): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return month;
  return date.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
}
