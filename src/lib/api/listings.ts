/**
 * Turns `/api/v1/listings` rows into what the "Available food" screen shows.
 *
 * Pure functions only, so they can be unit-tested without React. Missing
 * values stay missing: nothing here invents a title, a quantity or a deadline.
 */

import type { ListingSummary } from "./types";

/** Labels for the database's `listings.category` values. */
export const CATEGORY_LABELS: Record<string, string> = {
  cooked_meals: "Cooked meals",
  bakery: "Bakery",
  packaged: "Packaged food",
  raw_produce: "Raw produce",
  beverages: "Beverages",
};

/** Labels for the database's `listings.quantity_unit` values. */
const UNIT_LABELS: Record<string, string> = {
  kg: "kg",
  g: "g",
  litre: "litres",
  ml: "ml",
  pieces: "pieces",
  packs: "packs",
  boxes: "boxes",
  bags: "bags",
  trays: "trays",
};

export const NOT_GIVEN = "Not given";

export function categoryLabel(category: string | null): string {
  if (!category) return "Uncategorised";
  return CATEGORY_LABELS[category] ?? category;
}

export function quantityText(quantity: number | null, unit: string | null): string {
  if (quantity === null || !Number.isFinite(quantity)) return NOT_GIVEN;
  const rounded = Number.isInteger(quantity) ? String(quantity) : String(Math.round(quantity * 100) / 100);
  if (!unit) return rounded;
  return `${rounded} ${UNIT_LABELS[unit] ?? unit}`;
}

/** Whole hours until `safeUntil`, or null when there is no usable deadline. */
export function hoursLeft(safeUntil: string | null, now: number = Date.now()): number | null {
  if (!safeUntil) return null;
  const target = new Date(safeUntil).getTime();
  if (Number.isNaN(target)) return null;
  return Math.floor((target - now) / 3_600_000);
}

export function safeUntilText(safeUntil: string | null, now: number = Date.now()): string {
  const hours = hoursLeft(safeUntil, now);
  if (hours === null) return NOT_GIVEN;
  if (hours < 0) return "Past safe time";
  if (hours < 1) return "Less than 1 hour left";
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} left`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} left`;
}

/**
 * Listings a recipient can browse: published, approved by review, with
 * quantity left and not past their safe time. The backend's RLS already limits
 * what is returned; this also drops the caller's own listings.
 */
export function browsableListings(rows: ListingSummary[], now: number = Date.now()): ListingSummary[] {
  return rows.filter((row) => {
    if (row.is_own) return false;
    if (row.status !== "published" || row.review_status !== "approved") return false;
    if (row.available_quantity === null || row.available_quantity <= 0) return false;
    if (row.safe_until !== null) {
      const target = new Date(row.safe_until).getTime();
      if (Number.isNaN(target) || target <= now) return false;
    }
    return true;
  });
}

export type ListingSort = "safe_until" | "quantity" | "title";

export function sortListings(rows: ListingSummary[], sort: ListingSort): ListingSummary[] {
  const copy = [...rows];
  if (sort === "quantity") {
    return copy.sort((a, b) => (b.available_quantity ?? -1) - (a.available_quantity ?? -1));
  }
  if (sort === "title") {
    return copy.sort((a, b) => (a.title ?? "").localeCompare(b.title ?? ""));
  }
  // Soonest safe-until first; listings without one go last.
  return copy.sort((a, b) => {
    const ta = a.safe_until ? new Date(a.safe_until).getTime() : Number.POSITIVE_INFINITY;
    const tb = b.safe_until ? new Date(b.safe_until).getTime() : Number.POSITIVE_INFINITY;
    return ta - tb;
  });
}
