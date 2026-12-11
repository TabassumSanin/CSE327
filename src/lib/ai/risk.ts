export type RiskLevel = "Low" | "Medium" | "High" | "Critical";

export interface FoodInfo {
  expiresAt?: string;
  temperatureC?: number;
  spoilageSigns?: boolean;
}

export interface Thresholds { medium: number; high: number; critical: number }

export interface RiskResult {
  score: number;
  level: RiskLevel | "Pending approval";
  reasons: string[];
  needsHumanReview: boolean;
  assessedAt: string;
  note: string;
}

// PROPOSED rules - needs team approval
export const RULES = { expiringSoonHours: 6, safeColdMaxC: 5, safeHotMinC: 60 };

// D2 thresholds are NOT approved yet. After approval: { medium: 34, high: 67, critical: 85 }
export const APPROVED_THRESHOLDS: Thresholds | null = null;

export function assessRisk(
  food: FoodInfo,
  now: Date = new Date(),
  thresholds: Thresholds | null = APPROVED_THRESHOLDS
): RiskResult {
  let score = 0;
  let uncertain = false;
  const reasons: string[] = [];

  const expiry = food.expiresAt ? Date.parse(food.expiresAt) : NaN;
  if (Number.isNaN(expiry)) {
    score += 40; uncertain = true; reasons.push("Expiry information is missing or invalid.");
  } else if (expiry <= now.getTime()) {
    score += 90; reasons.push("Food has expired.");
  } else if (expiry - now.getTime() <= RULES.expiringSoonHours * 3600_000) {
    score += 35; reasons.push("Food expires soon.");
  }

  const t = food.temperatureC;
  if (t === undefined || !Number.isFinite(t)) {
    score += 20; uncertain = true; reasons.push("Temperature is unknown.");
  } else if (t > RULES.safeColdMaxC && t < RULES.safeHotMinC) {
    score += 35; reasons.push("Temperature is in the risky range.");
  }

  if (food.spoilageSigns) {
    score += 90; reasons.push("Spoilage signs were reported.");
  }

  score = Math.min(score, 100);
  const level = !thresholds ? "Pending approval"
    : score >= thresholds.critical ? "Critical"
    : score >= thresholds.high ? "High"
    : score >= thresholds.medium ? "Medium" : "Low";

  return {
    score,
    level,
    reasons,
    needsHumanReview: uncertain || score > 0 || !thresholds,
    assessedAt: now.toISOString(),
    note: "Advisory only. This does not certify that food is safe.",
  };
}
