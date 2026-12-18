import { test } from "vitest";
import assert from "node:assert/strict";
import {
  claimTab,
  deadlineText,
  eligibleOrganisations,
  groupClaims,
  isUuid,
  validateQuantity,
  validateReason,
} from "./claims";
import type { ClaimSummary } from "./types";

/**
 * Tests for the reserve form and "My Reservations" helpers.
 *
 * Run with: npm test
 */

function membership(overrides: Record<string, unknown> = {}) {
  return {
    organisation_id: "5c4c8696-cd80-5dcd-95ba-ea53150681ae",
    member_role: "staff",
    status: "active",
    organisation_name: "Hope Community Kitchen" as string | null,
    organisation_verified: true,
    ...overrides,
  };
}

function claim(overrides: Partial<ClaimSummary> = {}): ClaimSummary {
  return {
    id: "c1",
    listing_id: "l1",
    status: "provisional",
    quantity_reserved: 1,
    reserved_at: "2026-12-18T12:00:00Z",
    expires_at: "2026-12-18T12:15:00Z",
    collected_at: null,
    side: "recipient",
    listing_title: "Milk Powder Cartons",
    quantity_unit: "boxes",
    recipient_organisation_name: "Hope Community Kitchen",
    ...overrides,
  };
}

test("only active memberships of verified organisations are eligible", () => {
  const rows = [
    membership({ organisation_id: "ok" }),
    membership({ organisation_id: "pending", status: "pending" }),
    membership({ organisation_id: "unverified", organisation_verified: false }),
    membership({ organisation_id: "old-backend", organisation_verified: undefined }),
    membership({ organisation_id: "no-name", organisation_name: null }),
  ];
  assert.deepEqual(eligibleOrganisations(rows), [
    { id: "ok", name: "Hope Community Kitchen" },
    { id: "no-name", name: "Unnamed organisation" },
  ]);
  assert.deepEqual(eligibleOrganisations([]), []);
});

test("accepts usable quantities up to what is available", () => {
  for (const [input, value] of [["1", 1], [" 2.5 ", 2.5], [".5", 0.5], ["3.", 3], ["0.01", 0.01], ["12", 12]] as const) {
    assert.deepEqual(validateQuantity(input, 12), { ok: true, value }, input);
  }
});

test("refuses empty, zero, negative, over-precise, too large and non-numeric quantities", () => {
  for (const input of ["", "  ", "0", "0.00", "-1", "+1", "1.234", "12.01", "1e1", "0x1", "1,5", "abc", ".", "NaN", "Infinity"]) {
    assert.equal(validateQuantity(input, 12).ok, false, `accepted ${JSON.stringify(input)}`);
  }
  assert.equal(validateQuantity("1", null).ok, false);
});

test("a cancellation reason is trimmed and 1 to 500 characters", () => {
  assert.equal(validateReason("   ").ok, false);
  assert.deepEqual(validateReason("  plans changed "), { ok: true, value: "plans changed" });
  assert.equal(validateReason("x".repeat(500)).ok, true);
  assert.equal(validateReason("x".repeat(501)).ok, false);
});

test("every database status has a tab", () => {
  const tabs = ["provisional", "reserved", "on_the_way", "awaiting_confirmation", "completed", "cancelled", "expired", "new_one"].map(claimTab);
  assert.deepEqual(tabs, ["pending", "confirmed", "progress", "progress", "closed", "closed", "closed", "progress"]);
});

test("groups only the person's own reservations and keeps their order", () => {
  const groups = groupClaims([
    claim({ id: "a" }),
    claim({ id: "donor", side: "donor" }),
    claim({ id: "colleague", side: "organisation" }),
    claim({ id: "b", status: "expired" }),
    claim({ id: "c", status: "cancelled" }),
  ]);
  assert.deepEqual(groups.pending.map((item) => item.id), ["a"]);
  assert.deepEqual(groups.closed.map((item) => item.id), ["b", "c"]);
  assert.deepEqual([groups.confirmed, groups.progress], [[], []]);
});

test("deadline text depends on the status", () => {
  assert.match(deadlineText(claim()) ?? "", /^Confirm before /);
  assert.match(deadlineText(claim({ status: "reserved" })) ?? "", /^Keep until /);
  assert.equal(deadlineText(claim({ status: "expired" })), null);
  assert.equal(deadlineText(claim({ expires_at: "garbage" })), null);
});

test("recognises listing ids", () => {
  assert.equal(isUuid("5c4c8696-cd80-5dcd-95ba-ea53150681ae"), true);
  for (const bad of ["DON-1001", "", "../me", "5c4c8696-cd80-5dcd-95ba-ea53150681ae?x=1"]) assert.equal(isUuid(bad), false);
});
