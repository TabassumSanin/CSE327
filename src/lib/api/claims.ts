/**
 * Rules behind the reserve form and "My Reservations".
 *
 * Pure functions only, so they can be unit-tested without React. The checks
 * here are for convenience: the backend decides again on every request.
 */

import type { ClaimSummary, MembershipSummary } from "./types";
import { formatDateTime } from "../utils";

/** How long a new reservation is held before it must be confirmed. */
export const HOLD_MINUTES = 15;

export const MAX_REASON_LENGTH = 500;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

export interface EligibleOrganisation {
  id: string;
  name: string;
}

/** Organisations the person can reserve for: active membership, verified organisation. */
export function eligibleOrganisations(memberships: MembershipSummary[]): EligibleOrganisation[] {
  return memberships
    .filter((item) => item.status === "active" && item.organisation_verified === true)
    .map((item) => ({ id: item.organisation_id, name: item.organisation_name || "Unnamed organisation" }));
}

export type QuantityCheck = { ok: true; value: number } | { ok: false; message: string };

/** Checks a typed quantity: above zero, at most two decimals, not above what is available. */
export function validateQuantity(input: string, available: number | null): QuantityCheck {
  const text = input.trim();
  if (!text) return { ok: false, message: "Enter a quantity." };
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(text)) return { ok: false, message: "Enter a number, such as 2 or 1.5." };
  const value = Number(text);
  if (!(value > 0)) return { ok: false, message: "Enter a quantity greater than zero." };
  if ((text.split(".")[1] ?? "").length > 2) return { ok: false, message: "Use at most two decimal places." };
  if (available === null || value > available) {
    return { ok: false, message: "That is more than is available." };
  }
  return { ok: true, value };
}

export type ReasonCheck = { ok: true; value: string } | { ok: false; message: string };

export function validateReason(input: string): ReasonCheck {
  const value = input.trim();
  if (!value) return { ok: false, message: "Enter a reason for cancelling." };
  if (value.length > MAX_REASON_LENGTH) {
    return { ok: false, message: `Use at most ${MAX_REASON_LENGTH} characters.` };
  }
  return { ok: true, value };
}

export type ClaimTab = "pending" | "confirmed" | "progress" | "closed";

export const CLAIM_TABS: ReadonlyArray<{ value: ClaimTab; label: string }> = [
  { value: "pending", label: "Needs confirmation" },
  { value: "confirmed", label: "Confirmed" },
  { value: "progress", label: "In progress" },
  { value: "closed", label: "Closed" },
];

/** The tab for a claim status. An unknown status goes to the read-only "In progress" tab. */
export function claimTab(status: string): ClaimTab {
  if (status === "provisional") return "pending";
  if (status === "reserved") return "confirmed";
  if (status === "cancelled" || status === "expired" || status === "completed") return "closed";
  return "progress";
}

/** The person's own reservations by tab, keeping the backend's order (newest first). */
export function groupClaims(claims: ClaimSummary[]): Record<ClaimTab, ClaimSummary[]> {
  const groups: Record<ClaimTab, ClaimSummary[]> = { pending: [], confirmed: [], progress: [], closed: [] };
  for (const claim of claims) {
    if (claim.side === "recipient") groups[claimTab(claim.status)].push(claim);
  }
  return groups;
}

/** What the claim's deadline means for its status, or null when it no longer matters. */
export function deadlineText(claim: Pick<ClaimSummary, "status" | "expires_at">): string | null {
  if (Number.isNaN(new Date(claim.expires_at).getTime())) return null;
  if (claim.status === "provisional") return `Confirm before ${formatDateTime(claim.expires_at)}`;
  if (claim.status === "reserved") return `Keep until ${formatDateTime(claim.expires_at)}`;
  return null;
}
