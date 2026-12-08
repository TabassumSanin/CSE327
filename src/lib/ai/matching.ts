export type Urgency = "Low" | "Normal" | "High" | "Urgent";

export interface Listing {
  category: string;
  quantity: number;
  expiresAt: string; // ISO date-time
}

export interface Recipient {
  id: string;
  categories: string[];
  requiredQuantity: number;
  distanceKm: number; // given from outside (PostGIS/backend later)
  urgency: Urgency;
  eligible: boolean;
}

export interface Match {
  recipientId: string;
  score: number; // 0-100
  reasons: string[];
}

// PROPOSED values - needs team approval
export const WEIGHTS = { quantity: 35, distance: 35, urgency: 30 };
export const MAX_DISTANCE_KM = 20;
const URGENCY_VALUE: Record<Urgency, number> = { Low: 0.25, Normal: 0.5, High: 0.75, Urgent: 1 };

export function matchRecipients(listing: Listing, recipients: Recipient[], now: Date = new Date()): Match[] {
  const expiry = Date.parse(listing.expiresAt);
  // invalid or expired food is never recommended
  if (Number.isNaN(expiry) || expiry <= now.getTime() || !(listing.quantity > 0)) return [];

  return recipients
    .filter(
      (r) =>
        r.eligible &&
        r.categories.includes(listing.category) &&
        r.requiredQuantity > 0 &&
        r.distanceKm >= 0 &&
        r.distanceKm <= MAX_DISTANCE_KM
    )
    .map((r) => {
      const quantityFit = Math.min(listing.quantity / r.requiredQuantity, 1);
      const distanceFit = 1 - r.distanceKm / MAX_DISTANCE_KM;
      const score = Math.round(
        quantityFit * WEIGHTS.quantity +
          distanceFit * WEIGHTS.distance +
          URGENCY_VALUE[r.urgency] * WEIGHTS.urgency
      );
      const reasons = [
        `Food category "${listing.category}" matches.`,
        `Covers ${Math.round(quantityFit * 100)}% of the required quantity.`,
        `Distance is ${r.distanceKm} km.`,
        `Urgency level: ${r.urgency}.`,
      ];
      return { recipientId: r.id, score, reasons };
    })
    .sort((a, b) => b.score - a.score || a.recipientId.localeCompare(b.recipientId));
}
