import assert from "node:assert/strict";
import { test } from "vitest";
import { EMPTY_DEMAND, demandRequest, openDemands } from "./demands";
import { notificationText } from "./notifications";
import type { DemandSummary } from "./types";

const NOW = Date.parse("2026-12-19T06:00:00Z");

test("a demand needs a quantity and a future time", () => {
  assert.ok(demandRequest(EMPTY_DEMAND, NOW).errors.quantity);
  assert.ok(demandRequest({ ...EMPTY_DEMAND, quantity: "1.234" }, NOW).errors.quantity);
  assert.ok(demandRequest({ ...EMPTY_DEMAND, quantity: "5", neededBy: "2026-12-19T05:00:00Z" }, NOW).errors.neededBy);
  const { body } = demandRequest({ ...EMPTY_DEMAND, quantity: "5", dietaryNeeds: ["Halal"] }, NOW);
  assert.deepEqual(body, {
    category: "cooked_meals",
    quantity: "5",
    unit: "kg",
    urgency: "normal",
    dietary_needs: ["Halal"],
    needed_by: null,
    transport: null,
  });
});

test("only demands that are still open count", () => {
  const demand = (status: string, expires_at: string) => ({ status, expires_at }) as DemandSummary;
  const later = "2026-12-19T07:00:00Z";
  const rows = [demand("open", later), demand("open", "2026-12-19T05:00:00Z"), demand("closed", later)];
  assert.equal(openDemands(rows, NOW).length, 1);
});

test("a notification names the food and never shows an unknown code", () => {
  assert.equal(notificationText({ action: "listing_approved", subject: "Rice" }, "donor").message, "Rice is now visible to recipients.");
  assert.equal(notificationText({ action: "something_new", subject: null }, "donor").title, "Update");
});
