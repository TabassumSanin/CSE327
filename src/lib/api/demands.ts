/** Rules behind the live "Post Demand" and "Suggested Matches" pages. Pure functions only. */

import type { DemandSummary } from "./types";

export const MAX_OPEN_DEMANDS = 3;

export const URGENCY_OPTIONS = [
  { value: "low", label: "Low", hint: "Needed when convenient" },
  { value: "normal", label: "Normal", hint: "Needed within the usual week" },
  { value: "high", label: "High", hint: "Needed within a day or two" },
  { value: "urgent", label: "Urgent", hint: "Needed as soon as possible" },
] as const;

export const DIETARY_OPTIONS = ["Vegetarian", "Halal", "No Gluten", "No Milk", "No Eggs", "No Nuts", "No Fish"] as const;

export const TRANSPORT_LABELS: Record<string, string> = { van: "Van", bike: "Bike", on_foot: "On foot" };

export interface DemandForm {
  category: string;
  quantity: string;
  unit: string;
  urgency: string;
  dietaryNeeds: string[];
  neededBy: string;
  transport: string;
}

export const EMPTY_DEMAND: DemandForm = {
  category: "cooked_meals",
  quantity: "",
  unit: "kg",
  urgency: "normal",
  dietaryNeeds: [],
  neededBy: "",
  transport: "",
};

/** The request body, or the messages to show beside the fields. The backend decides again. */
export function demandRequest(form: DemandForm, now: number = Date.now()) {
  const errors: { quantity?: string; neededBy?: string } = {};
  const quantity = form.quantity.trim();
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(quantity) || Number(quantity) <= 0 || Number(quantity) > 100000) {
    errors.quantity = "Enter a quantity above 0, with at most 2 decimals.";
  }
  const needed = form.neededBy ? new Date(form.neededBy) : null;
  if (needed && !(needed.getTime() > now)) errors.neededBy = "The needed-by time must be in the future.";
  if (Object.keys(errors).length) return { errors, body: null };
  return {
    errors,
    body: {
      category: form.category,
      quantity,
      unit: form.unit,
      urgency: form.urgency,
      dietary_needs: form.dietaryNeeds,
      needed_by: needed ? needed.toISOString() : null,
      transport: form.transport || null,
    },
  };
}

export function openDemands(demands: DemandSummary[], now: number = Date.now()): DemandSummary[] {
  return demands.filter((item) => item.status === "open" && new Date(item.expires_at).getTime() > now);
}
