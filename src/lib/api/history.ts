/**
 * Rules behind the live History and Collections pages. Pure functions only.
 * Both pages show claims exactly as the backend returned them.
 */

import type { ClaimSummary, MembershipSummary } from "./types";

export type HistoryFilter = "all" | "completed" | "cancelled" | "expired";

export const HISTORY_FILTERS: ReadonlyArray<{ value: HistoryFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "expired", label: "Expired" },
];

/** Finished claims on one side, keeping the backend's order (newest first). */
export function finishedClaims(claims: ClaimSummary[], side: "donor" | "recipient"): ClaimSummary[] {
  return claims.filter(
    (claim) => claim.side === side && ["completed", "cancelled", "expired"].includes(claim.status)
  );
}

export function filterHistory(claims: ClaimSummary[], filter: HistoryFilter): ClaimSummary[] {
  return filter === "all" ? claims : claims.filter((claim) => claim.status === filter);
}

/** The recipient's own confirmed claims (to collect) and completed ones. */
export function collectionClaims(claims: ClaimSummary[]): { ready: ClaimSummary[]; completed: ClaimSummary[] } {
  const mine = claims.filter((claim) => claim.side === "recipient");
  return {
    ready: mine.filter((claim) => claim.status === "reserved"),
    completed: mine.filter((claim) => claim.status === "completed"),
  };
}

/** Names of the organisations the person is an active member of, or null. */
export function organisationLine(memberships: MembershipSummary[]): string | null {
  const names = memberships
    .filter((item) => item.status === "active" && item.organisation_name)
    .map((item) => item.organisation_name);
  return names.length ? names.join(", ") : null;
}
