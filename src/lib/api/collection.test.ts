import { test } from "vitest";
import assert from "node:assert/strict";
import { cleanCode, donorClaims, donorStatus, validateCode } from "./collection";
import type { ClaimSummary } from "./types";

test("a pasted code keeps its digits and leading zeros only", () => {
  assert.equal(cleanCode(" 012 345 "), "012345");
  assert.equal(cleanCode("12a34-5678"), "123456");
});

test("only six digits can be sent", () => {
  assert.equal(validateCode("012345"), null);
  for (const code of ["", "12345", "1234567", "12345a"]) assert.ok(validateCode(code));
});

test("the donor sees only claims on their own food, in order", () => {
  const claim = (id: string, side: ClaimSummary["side"]) => ({ id, side }) as ClaimSummary;
  const rows = [claim("a", "donor"), claim("b", "recipient"), claim("c", "organisation"), claim("d", "donor")];
  assert.deepEqual(donorClaims(rows).map((row) => row.id), ["a", "d"]);
});

test("a confirmed claim is ready for pickup and unknown statuses are kept", () => {
  assert.equal(donorStatus("reserved").label, "Ready for pickup");
  assert.equal(donorStatus("something").label, "something");
});
