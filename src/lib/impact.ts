import type { Reservation } from "@/types";

/**
 * Impact statistics for the frontend demo, following the approved rules
 * (SRS U4/U14/U19; docs/database/DATABASE_DESIGN_DECISIONS.md §6):
 *
 * - Derived from COMPLETED pickups only.
 * - Every completed pickup counts, including pickups with unknown weight.
 * - Kilograms sum only KNOWN actual collected weight; unknown weight is never
 *   guessed and never substituted with the reserved quantity.
 * - Non-weight units (litre, pieces, packs, boxes…) are never summed as kg.
 *   When the listing unit is kg, the collected quantity IS the known weight
 *   (approved U5 rule), so it is used as the collected weight.
 * - Estimated meals use only known kilograms and the approved conversion
 *   (0.4 kg per meal): estimated_meals = known_kg / 0.4.
 *
 * The real platform calculates these values through the impact-statistics
 * database VIEW (U4/U19). This frontend demo SIMULATES the same rules over
 * mock data; it does not claim a live VIEW integration.
 */

/** Approved conversion for estimated meal-equivalent reporting. */
export const KG_PER_MEAL = 0.4;

export interface ImpactStats {
  completedPickups: number;
  pickupsWithKnownWeight: number;
  pickupsWithUnknownWeight: number;
  /** Sum of known actual collected weight in kg; null when nothing is known. */
  kgRescued: number | null;
  /** estimated_meals = kgRescued / KG_PER_MEAL; null when kgRescued is null. */
  estimatedMeals: number | null;
}

export function knownCollectedWeightKg(reservation: Reservation): number | undefined {
  if (typeof reservation.collectedWeightKg === "number") {
    return reservation.collectedWeightKg;
  }
  if (reservation.unit === "kg" && typeof reservation.collectedQty === "number") {
    return reservation.collectedQty;
  }
  return undefined;
}

export function computeImpactStats(reservations: Reservation[]): ImpactStats {
  const completed = reservations.filter((item) => item.status === "completed");
  const known = completed
    .map(knownCollectedWeightKg)
    .filter((value): value is number => typeof value === "number");
  const kgRescued = known.length > 0 ? known.reduce((sum, value) => sum + value, 0) : null;
  return {
    completedPickups: completed.length,
    pickupsWithKnownWeight: known.length,
    pickupsWithUnknownWeight: completed.length - known.length,
    kgRescued,
    estimatedMeals: kgRescued === null ? null : kgRescued / KG_PER_MEAL,
  };
}

export function formatEstimatedMeals(meals: number | null): string {
  if (meals === null) return "—";
  return Number.isInteger(meals) ? String(meals) : meals.toFixed(1);
}
