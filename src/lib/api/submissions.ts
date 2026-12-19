/**
 * Rules behind the donor's live food form, "My Donations" and the review queue.
 *
 * Pure functions only, so they can be unit-tested without React. The checks
 * here are for convenience: the backend decides again on every request.
 */

import type { ListingSummary } from "./types";
import { formatDateTime } from "../utils";

export const STORAGE_LABELS: Record<string, string> = {
  ambient: "Room temperature",
  hot_holding: "Kept hot",
  refrigerated: "Refrigerated",
  frozen: "Frozen",
};

export const UNITS = ["kg", "g", "litre", "ml", "pieces", "packs", "boxes", "bags", "trays"] as const;

export const ALLERGENS = ["Gluten", "Milk", "Eggs", "Nuts", "Mustard", "Soy", "Fish", "None"] as const;

/**
 * Longest safe time in hours after preparation (SRS 4.2.4, BR-SRS-47).
 * It mirrors app_private.submit_listing, which decides.
 */
const SAFE_HOURS: Record<string, number> = {
  cooked_meals: 2,
  bakery: 12,
  raw_produce: 24,
  beverages: 6,
  packaged: 4320,
};
/** Cooked food kept at 60 °C or hotter, or at 5 °C or colder. */
const COOKED_KEPT_HOURS = 4;

export function safeHours(category: string, storage: string, temperature = ""): number | null {
  const hours = SAFE_HOURS[category];
  if (hours === undefined || !(storage in STORAGE_LABELS)) return null;
  if (category !== "cooked_meals") return hours;
  const given = temperature.trim() !== "";
  const degrees = Number(temperature);
  const keptHot = storage === "hot_holding" && (!given || degrees >= 60);
  const keptCold = needsTemperature(storage) && given && degrees <= 5;
  return keptHot || keptCold ? COOKED_KEPT_HOURS : hours;
}

export function needsTemperature(storage: string): boolean {
  return storage === "refrigerated" || storage === "frozen";
}

/** The latest safe time allowed for what was entered, or null when not known yet. */
export function latestSafeTime(category: string, storage: string, preparedAt: string, temperature = ""): Date | null {
  const hours = safeHours(category, storage, temperature);
  const prepared = new Date(preparedAt).getTime();
  if (hours === null || Number.isNaN(prepared)) return null;
  return new Date(prepared + hours * 3_600_000);
}

export interface ListingForm {
  title: string;
  description: string;
  category: string;
  quantity: string;
  unit: string;
  storage: string;
  temperature: string;
  allergens: string[];
  /** `datetime-local` values, read in the browser's time zone. */
  preparedAt: string;
  safeUntil: string;
  pickupStart: string;
  pickupEnd: string;
  pickupAddress: string;
  pickupInstructions: string;
  declared: boolean;
}

export const EMPTY_FORM: ListingForm = {
  title: "",
  description: "",
  category: "cooked_meals",
  quantity: "",
  unit: "kg",
  storage: "ambient",
  temperature: "",
  allergens: [],
  preparedAt: "",
  safeUntil: "",
  pickupStart: "",
  pickupEnd: "",
  pickupAddress: "",
  pickupInstructions: "",
  declared: false,
};

export type FormErrors = Partial<Record<keyof ListingForm, string>>;

/** Body of POST /api/v1/listings. */
export interface ListingCreateBody {
  title: string;
  description: string | null;
  category: string;
  quantity: string;
  unit: string;
  storage: string;
  temperature: string | null;
  allergens: string[];
  prepared_at: string;
  safe_until: string;
  pickup_start: string;
  pickup_end: string;
  pickup_address: string;
  pickup_instructions: string | null;
  food_safety_declared: true;
}

export type FormCheck = { ok: true; body: ListingCreateBody } | { ok: false; errors: FormErrors };

export function checkListingForm(form: ListingForm, now: number = Date.now()): FormCheck {
  const errors: FormErrors = {};
  const title = form.title.trim();
  if (title.length < 2 || title.length > 120) errors.title = "Enter a food name of 2 to 120 characters.";
  if (form.description.trim().length > 2000) errors.description = "Use at most 2000 characters.";

  const quantity = form.quantity.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(quantity) || Number(quantity) <= 0 || Number(quantity) > 100000) {
    errors.quantity = "Enter a number above zero, with at most two decimals.";
  }

  const temperature = form.temperature.trim();
  if (!temperature) {
    if (needsTemperature(form.storage)) errors.temperature = "Enter the temperature for refrigerated or frozen food.";
  } else if (!/^-?\d+(\.\d{1,2})?$/.test(temperature) || Number(temperature) < -40 || Number(temperature) > 120) {
    errors.temperature = "Enter a temperature in °C, such as 4 or -18.";
  }

  if (form.allergens.length === 0) errors.allergens = "Select the allergens, or None.";

  const time = (value: string) => new Date(value).getTime();
  const prepared = time(form.preparedAt);
  const safe = time(form.safeUntil);
  const start = time(form.pickupStart);
  const end = time(form.pickupEnd);

  if (Number.isNaN(prepared)) errors.preparedAt = "Enter when the food was prepared.";
  else if (prepared > now) errors.preparedAt = "The preparation time cannot be in the future.";

  const latest = latestSafeTime(form.category, form.storage, form.preparedAt, form.temperature);
  if (Number.isNaN(safe)) errors.safeUntil = "Enter until when the food is safe.";
  else if (safe <= now) errors.safeUntil = "The safe time must be in the future.";
  else if (latest && safe > latest.getTime()) {
    errors.safeUntil = `For this food and storage, the latest allowed time is ${formatDateTime(latest.toISOString())}.`;
  }

  if (Number.isNaN(start)) errors.pickupStart = "Enter when pickup can start.";
  if (Number.isNaN(end)) errors.pickupEnd = "Enter when pickup ends.";
  else if (end <= now) errors.pickupEnd = "Pickup must end in the future.";
  else if (end <= start) errors.pickupEnd = "Pickup must end after it starts.";
  else if (end > safe) errors.pickupEnd = "Pickup must end before the safe time.";

  const address = form.pickupAddress.trim();
  if (address.length < 3 || address.length > 300) errors.pickupAddress = "Enter the pickup address (3 to 300 characters).";
  if (form.pickupInstructions.trim().length > 500) errors.pickupInstructions = "Use at most 500 characters.";
  if (!form.declared) errors.declared = "Confirm that the food is safe to share.";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const iso = (value: number) => new Date(value).toISOString();
  return {
    ok: true,
    body: {
      title,
      description: form.description.trim() || null,
      category: form.category,
      quantity,
      unit: form.unit,
      storage: form.storage,
      temperature: temperature || null,
      allergens: form.allergens,
      prepared_at: iso(prepared),
      safe_until: iso(safe),
      pickup_start: iso(start),
      pickup_end: iso(end),
      pickup_address: address,
      pickup_instructions: form.pickupInstructions.trim() || null,
      food_safety_declared: true,
    },
  };
}

/** Adds or removes an allergen; "None" cannot be combined with others. */
export function toggleAllergen(current: string[], allergen: string): string[] {
  if (current.includes(allergen)) return current.filter((item) => item !== allergen);
  if (allergen === "None") return ["None"];
  return [...current.filter((item) => item !== "None"), allergen];
}

export interface DonationStatus {
  badge: string;
  label: string;
}

/** What the donor sees for their own listing. */
export function donationStatus(
  row: Pick<ListingSummary, "status" | "review_status" | "available_quantity" | "safe_until">,
  now: number = Date.now()
): DonationStatus {
  if (row.status === "cancelled") return { badge: "cancelled", label: "Cancelled" };
  if (row.review_status === "rejected") return { badge: "rejected", label: "Rejected" };
  const safe = row.safe_until ? new Date(row.safe_until).getTime() : NaN;
  if (row.status === "expired" || safe <= now) return { badge: "expired", label: "Expired" };
  if (row.status === "draft") return { badge: "pending-review", label: "Waiting for review" };
  if (row.status === "published" && (row.available_quantity ?? 0) > 0) return { badge: "available", label: "Available" };
  if (row.status === "published") return { badge: "reserved", label: "Nothing left to reserve" };
  return { badge: row.status, label: row.status };
}

/** The donor can withdraw food that is waiting for review or published, until its safe time. */
export function canCancelDonation(row: Pick<ListingSummary, "status" | "review_status" | "available_quantity" | "safe_until">): boolean {
  return ["pending-review", "available", "reserved"].includes(donationStatus(row).badge);
}
