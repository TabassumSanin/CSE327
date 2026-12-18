import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// Same resolver hook as src/lib/assessment.test.ts.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith(".") && !/\.[cm]?[jt]sx?$/.test(specifier)) {
      try {
        return nextResolve(specifier + ".ts", context);
      } catch {
        /* fall through to the default resolution */
      }
    }
    return nextResolve(specifier, context);
  },
});

const { NOT_GIVEN, browsableListings, categoryLabel, hoursLeft, quantityText, safeUntilText, sortListings } =
  await import("./listings");

/**
 * Tests for the "Available food" listing helpers.
 *
 * Run with: node --experimental-strip-types --test src/lib/api/listings.test.ts
 */

const NOW = Date.parse("2026-12-18T12:00:00Z");
const inHours = (h: number) => new Date(NOW + h * 3_600_000).toISOString();

function listing(overrides: Record<string, unknown> = {}) {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    title: "Vegetable biryani",
    category: "cooked_meals",
    quantity_total: 20,
    quantity_unit: "trays",
    available_quantity: 12,
    allergens: [],
    safe_until: inHours(30),
    pickup_start: null,
    pickup_end: null,
    status: "published",
    review_status: "approved",
    organisation_id: null,
    is_own: false,
    ...overrides,
  };
}

test("labels known categories and keeps unknown ones visible", () => {
  assert.equal(categoryLabel("cooked_meals"), "Cooked meals");
  assert.equal(categoryLabel("raw_produce"), "Raw produce");
  assert.equal(categoryLabel(null), "Uncategorised");
  assert.equal(categoryLabel("something_new"), "something_new");
});

test("quantity text never invents a number", () => {
  assert.equal(quantityText(12, "trays"), "12 trays");
  assert.equal(quantityText(2.5, "litre"), "2.5 litres");
  assert.equal(quantityText(1.23456, "kg"), "1.23 kg");
  assert.equal(quantityText(7, null), "7");
  assert.equal(quantityText(null, "kg"), NOT_GIVEN);
  assert.equal(quantityText(Number.NaN, "kg"), NOT_GIVEN);
});

test("safe-until text covers missing, past, hours and days", () => {
  assert.equal(hoursLeft(null, NOW), null);
  assert.equal(hoursLeft("not a date", NOW), null);
  assert.equal(safeUntilText(null, NOW), NOT_GIVEN);
  assert.equal(safeUntilText(inHours(-1), NOW), "Past safe time");
  assert.equal(safeUntilText(inHours(0.5), NOW), "Less than 1 hour left");
  assert.equal(safeUntilText(inHours(1), NOW), "1 hour left");
  assert.equal(safeUntilText(inHours(5), NOW), "5 hours left");
  assert.equal(safeUntilText(inHours(24), NOW), "1 day left");
  assert.equal(safeUntilText(inHours(72), NOW), "3 days left");
});

test("browsable listings exclude own, unpublished, unapproved, empty and expired rows", () => {
  const rows = [
    listing({ id: "keep" }),
    listing({ id: "keep-no-deadline", safe_until: null }),
    listing({ id: "own", is_own: true }),
    listing({ id: "draft", status: "draft" }),
    listing({ id: "pending", review_status: "pending" }),
    listing({ id: "empty", available_quantity: 0 }),
    listing({ id: "unknown-qty", available_quantity: null }),
    listing({ id: "expired", safe_until: inHours(-0.1) }),
    listing({ id: "bad-date", safe_until: "garbage" }),
  ];
  assert.deepEqual(
    browsableListings(rows, NOW).map((row) => row.id),
    ["keep", "keep-no-deadline"]
  );
});

test("sorting puts the soonest safe-until first and missing deadlines last", () => {
  const rows = [
    listing({ id: "later", safe_until: inHours(50), available_quantity: 1, title: "B" }),
    listing({ id: "none", safe_until: null, available_quantity: 30, title: "C" }),
    listing({ id: "soon", safe_until: inHours(2), available_quantity: 5, title: "A" }),
  ];
  assert.deepEqual(sortListings(rows, "safe_until").map((row) => row.id), ["soon", "later", "none"]);
  assert.deepEqual(sortListings(rows, "quantity").map((row) => row.id), ["none", "soon", "later"]);
  assert.deepEqual(sortListings(rows, "title").map((row) => row.id), ["soon", "later", "none"]);
  // The input order is left alone.
  assert.deepEqual(rows.map((row) => row.id), ["later", "none", "soon"]);
});
