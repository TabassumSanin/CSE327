/**
 * Rules behind the donor's "Reservations" screen. Pure functions only. The
 * backend checks the code and decides; these checks are for convenience.
 */

import type { ClaimSummary } from "./types";

export const CODE_LENGTH = 6;

/** Keeps only digits, so a pasted "123 456" works. */
export function cleanCode(input: string): string {
  return input.replace(/[^0-9]/g, "").slice(0, CODE_LENGTH);
}

/** The problem with a typed code, or null when it can be sent. */
export function validateCode(code: string): string | null {
  return /^[0-9]{6}$/.test(code) ? null : `Enter the ${CODE_LENGTH}-digit code from the recipient.`;
}

/** Claims on the donor's own food, keeping the backend's order (newest first). */
export function donorClaims(claims: ClaimSummary[]): ClaimSummary[] {
  return claims.filter((claim) => claim.side === "donor");
}

const STATUS: Record<string, { badge: string; label: string }> = {
  provisional: { badge: "provisional", label: "Not confirmed yet" },
  reserved: { badge: "confirmed", label: "Ready for pickup" },
  on_the_way: { badge: "in-progress", label: "On the way" },
  awaiting_confirmation: { badge: "awaiting", label: "Awaiting confirmation" },
  completed: { badge: "completed", label: "Completed" },
  cancelled: { badge: "cancelled", label: "Cancelled" },
  expired: { badge: "expired", label: "Expired" },
};

export function donorStatus(status: string): { badge: string; label: string } {
  return STATUS[status] ?? { badge: status, label: status };
}
