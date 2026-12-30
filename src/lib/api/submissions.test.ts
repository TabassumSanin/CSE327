import { test } from "vitest";
import assert from "node:assert/strict";
import {
  EMPTY_FORM,
  checkListingForm,
  donationStatus,
  latestSafeTime,
  safeHours,
  toggleAllergen,
  type ListingForm,
} from "./submissions";

const NOW = Date.parse("2026-12-19T06:00:00Z");
const at = (hours: number) => new Date(NOW + hours * 3_600_000).toISOString();

function form(overrides: Partial<ListingForm> = {}): ListingForm {
  return {
    ...EMPTY_FORM,
    title: "Biscuit boxes",
    category: "packaged",
    quantity: "10",
    unit: "boxes",
    allergens: ["Gluten"],
    preparedAt: at(-2),
    safeUntil: at(48),
    pickupStart: at(1),
    pickupEnd: at(24),
    pickupAddress: "12 Test Road",
    declared: true,
    ...overrides,
  };
}

function errorsOf(overrides: Partial<ListingForm>): string[] {
  const result = checkListingForm(form(overrides), NOW);
  return result.ok ? [] : Object.keys(result.errors);
}

test("a complete form becomes the request body", () => {
  const result = checkListingForm(form({ title: "  Biscuit boxes " }), NOW);
  assert.ok(result.ok);
  assert.equal(result.body.title, "Biscuit boxes");
  assert.equal(result.body.description, null);
  assert.equal(result.body.temperature, null);
  assert.equal(result.body.safe_until, at(48));
  assert.equal(result.body.food_safety_declared, true);
});

test("an empty form names every required field", () => {
  const result = checkListingForm(EMPTY_FORM, NOW);
  assert.ok(!result.ok);
  assert.deepEqual(Object.keys(result.errors).sort(), [
    "allergens", "declared", "pickupAddress", "pickupEnd", "pickupStart", "preparedAt", "quantity", "safeUntil", "title",
  ]);
});

test("refuses bad quantities, temperatures and times", () => {
  for (const quantity of ["0", "-1", "1.234", "abc", "1e3"]) assert.deepEqual(errorsOf({ quantity }), ["quantity"]);
  assert.deepEqual(errorsOf({ storage: "refrigerated" }), ["temperature"]);
  assert.deepEqual(errorsOf({ storage: "refrigerated", temperature: "4" }), []);
  assert.deepEqual(errorsOf({ temperature: "cold" }), ["temperature"]);
  assert.deepEqual(errorsOf({ preparedAt: at(1) }), ["preparedAt"]);
  assert.deepEqual(errorsOf({ pickupEnd: at(0.5) }), ["pickupEnd"]);
  assert.deepEqual(errorsOf({ pickupEnd: at(49) }), ["pickupEnd"]);
});

test("the safe time limit follows food and storage", () => {
  assert.equal(safeHours("cooked_meals", "ambient"), 2);
  assert.equal(safeHours("cooked_meals", "hot_holding"), 4);
  assert.equal(safeHours("cooked_meals", "hot_holding", "50"), 2);
  assert.equal(safeHours("cooked_meals", "refrigerated", "4"), 4);
  assert.equal(safeHours("cooked_meals", "refrigerated", "9"), 2);
  assert.equal(safeHours("bakery", "hot_holding"), 12);
  assert.equal(safeHours("raw_produce", "refrigerated", "4"), 24);
  assert.equal(safeHours("beverages", "ambient"), 6);
  assert.equal(safeHours("other", "frozen"), null);
  assert.equal(latestSafeTime("bakery", "ambient", at(-2))?.toISOString(), at(10));
  assert.equal(latestSafeTime("bakery", "ambient", ""), null);
  assert.deepEqual(errorsOf({ category: "bakery", safeUntil: at(10), pickupEnd: at(9) }), []);
  assert.deepEqual(errorsOf({ category: "bakery", safeUntil: at(11), pickupEnd: at(9) }), ["safeUntil"]);
});

test("None is never combined with another allergen", () => {
  assert.deepEqual(toggleAllergen(["None"], "Milk"), ["Milk"]);
  assert.deepEqual(toggleAllergen(["Milk", "Soy"], "None"), ["None"]);
  assert.deepEqual(toggleAllergen(["Milk"], "Milk"), []);
});

test("the donor sees the right status", () => {
  const row = { status: "draft", review_status: "pending", available_quantity: 0, safe_until: at(5) };
  const label = (change: object) => donationStatus({ ...row, ...change }, NOW).label;
  assert.equal(label({}), "Waiting for review");
  assert.equal(label({ review_status: "rejected" }), "Rejected");
  assert.equal(label({ status: "published", review_status: "approved", available_quantity: 3 }), "Available");
  assert.equal(label({ status: "published", review_status: "approved" }), "Nothing left to reserve");
  assert.equal(label({ safe_until: at(-1) }), "Expired");
  assert.equal(label({ status: "cancelled" }), "Cancelled");
});
