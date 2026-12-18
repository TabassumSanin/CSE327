/**
 * Numbers and short lists behind the live donor and recipient dashboards.
 * Pure functions only. Everything is counted from the rows the backend
 * returned; nothing is estimated.
 */

import { groupClaims } from "./claims";
import { donorClaims } from "./collection";
import { browsableListings, sortListings } from "./listings";
import { donationStatus } from "./submissions";
import type { ClaimSummary, ListingSummary } from "./types";

/** How many rows a dashboard list shows before "View all". */
export const DASHBOARD_ROWS = 4;

const ACTIVE = ["provisional", "reserved", "on_the_way", "awaiting_confirmation"];

export function isActiveClaim(claim: ClaimSummary): boolean {
  return ACTIVE.includes(claim.status);
}

export function donorDashboard(listings: ListingSummary[], claims: ClaimSummary[], now: number = Date.now()) {
  const own = listings.filter((row) => row.is_own);
  const badges = own.map((row) => donationStatus(row, now).badge);
  const mine = donorClaims(claims);
  return {
    total: own.length,
    available: badges.filter((badge) => badge === "available").length,
    waitingReview: badges.filter((badge) => badge === "pending-review").length,
    readyForPickup: mine.filter((claim) => claim.status === "reserved").length,
    completed: mine.filter((claim) => claim.status === "completed").length,
    recentDonations: own.slice(0, DASHBOARD_ROWS),
    activeReservations: mine.filter(isActiveClaim).slice(0, DASHBOARD_ROWS),
  };
}

export function recipientDashboard(listings: ListingSummary[], claims: ClaimSummary[], now: number = Date.now()) {
  const available = browsableListings(listings, now);
  const mine = claims.filter((claim) => claim.side === "recipient");
  const groups = groupClaims(claims);
  return {
    available: available.length,
    needsConfirmation: groups.pending.length,
    confirmed: groups.confirmed.length,
    completed: mine.filter((claim) => claim.status === "completed").length,
    soonest: sortListings(available, "safe_until").slice(0, DASHBOARD_ROWS),
    recentReservations: mine.slice(0, DASHBOARD_ROWS),
  };
}
