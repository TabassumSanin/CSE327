import type { DonationAssessment, Donation, RiskLevelData } from "@/types";

/**
 * Sample Perishability Agent logic for the frontend demo.
 *
 * Approved behaviour encoded here (SRS §4.2.4, E15):
 * - Risk score 0–100; four approved levels: Low 0–33, Medium 34–66,
 *   High 67–84, Critical 85–100.
 * - These bands are approved provisional project policy (Stage 4B.1 D2), so
 *   each score maps to exactly one level. AI & QA confirmation of the mapping
 *   remains pending (Appendix C, TBD-8); the rule-based food-safety limits
 *   remain pending (Appendix C, TBD-4).
 * - Critical is the most severe food-perishability risk category. It is NOT
 *   proof of contamination, spoilage or that the food is unsafe.
 * - The assessment never extends the rule-based safe time. The listing's own
 *   safe-until value (entered by the donor) is the ceiling; the AI can only
 *   shorten it, which the assessment result screen states explicitly.
 * - No food-temperature limits are invented here; only storage conditions
 *   already present in the approved vocabulary are referenced.
 */

const BANDS = { low: 33, medium: 66, high: 84 } as const;

export function levelForScore(score: number): RiskLevelData {
  if (score <= BANDS.low) return "low";
  if (score <= BANDS.medium) return "medium";
  if (score <= BANDS.high) return "high";
  return "critical";
}

/**
 * Single source of truth for the four approved risk bands. Screens render
 * these ranges directly so the displayed bands and the applied bands cannot
 * drift apart.
 */
export const RISK_BANDS = [
  { level: "low", label: "Low", range: "0 – 33" },
  { level: "medium", label: "Medium", range: "34 – 66" },
  { level: "high", label: "High", range: "67 – 84" },
  { level: "critical", label: "Critical", range: "85 – 100" },
] as const;

/**
 * The fourth approved level. Critical means the most severe food-perishability
 * risk: the listing is not published and is flagged for priority admin review.
 * It is not proof of contamination or that the food is unsafe.
 */
export const CRITICAL_LEVEL = RISK_BANDS[3];

export function assessFreshness(
  donation: Pick<
    Donation,
    "category" | "description" | "storage" | "temperature" | "allergens" | "expiresAt" | "preparedAt"
  >,
  photos: number
): DonationAssessment {
  const needsTemperature = donation.category === "Refrigerated" || donation.category === "Frozen";
  const hoursUntilExpiry = Math.max(
    0,
    (new Date(donation.expiresAt).getTime() - new Date(donation.preparedAt).getTime()) / 3_600_000
  );

  let score = 10;
  score += needsTemperature
    ? typeof donation.temperature === "string" && donation.temperature.trim()
      ? 10
      : 30
    : 6;
  score += donation.allergens.length > 0 ? 6 : 14;
  score += donation.description.trim().length >= 60 ? 4 : 10;
  score += photos > 0 ? 0 : 12;
  score += hoursUntilExpiry >= 24 ? 2 : hoursUntilExpiry >= 12 ? 18 : 30;
  score = Math.min(100, Math.max(0, Math.round(score)));

  const observations: string[] = [
    `Storage declared as “${donation.storage}”.`,
    needsTemperature
      ? typeof donation.temperature === "string" && donation.temperature.trim()
        ? `Cold-chain temperature recorded: ${donation.temperature}.`
        : "No temperature evidence recorded for a refrigerated or frozen listing."
      : "Temperature evidence optional for this storage condition.",
    donation.allergens.length
      ? `Allergens declared: ${donation.allergens.join(", ")}.`
      : "No allergens declared.",
    `${photos} photo${photos === 1 ? "" : "s"} attached for the freshness check.`,
  ];

  const confidence =
    photos >= 2 && donation.description.trim().length >= 60
      ? "High"
      : photos >= 1
        ? "Medium"
        : "Low";

  // Advice quotes only the SRS §4.2.4 rule wording (initial values, TBD-4):
  // cooked food kept hot "at 60°C or above" or chilled "at 5°C or below".
  // No other numerical limits are introduced here.
  const storageTips: Record<Donation["category"], string> = {
    "Prepared Food": "Keep hot at 60°C or above, or chilled at 5°C or below, until handover.",
    "Packaged Food": "Keep sealed in a cool, dry place away from direct sunlight.",
    Produce: "Keep ventilated and shaded; sort out visibly damaged pieces at handover.",
    Bakery: "Keep in a dry place; cream or filled items follow the cooked-food rules.",
    Refrigerated: "Keep chilled at 5°C or below and maintain the cold chain until collection.",
    Frozen: "Keep the food frozen; the cold chain must not break until collection.",
  };

  return {
    source: "ai",
    score,
    level: levelForScore(score),
    confidence: `${confidence} — based on photo clarity and detail completeness.`,
    observations,
    storageTip: storageTips[donation.category],
    assessedAt: new Date().toISOString(),
  };
}
