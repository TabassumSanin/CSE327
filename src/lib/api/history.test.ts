import { expect, test } from "vitest";
import { collectionClaims, filterHistory, finishedClaims, organisationLine } from "./history";
import type { ClaimSummary, MembershipSummary } from "./types";

const claim = (id: string, side: ClaimSummary["side"], status: string) => ({ id, side, status }) as ClaimSummary;
const ids = (rows: ClaimSummary[]) => rows.map((row) => row.id);
const rows = [
  claim("a", "recipient", "completed"),
  claim("b", "recipient", "reserved"),
  claim("c", "recipient", "expired"),
  claim("d", "donor", "completed"),
  claim("e", "organisation", "cancelled"),
  claim("f", "recipient", "provisional"),
  claim("g", "recipient", "cancelled"),
];

test("history holds only finished claims on the person's own side", () => {
  expect(ids(finishedClaims(rows, "recipient"))).toEqual(["a", "c", "g"]);
  expect(ids(finishedClaims(rows, "donor"))).toEqual(["d"]);
});

test("the history filter picks one outcome or all", () => {
  const mine = finishedClaims(rows, "recipient");
  expect(filterHistory(mine, "all")).toHaveLength(3);
  expect(ids(filterHistory(mine, "expired"))).toEqual(["c"]);
});

test("collections are the recipient's confirmed and completed claims", () => {
  const result = collectionClaims(rows);
  expect(ids(result.ready)).toEqual(["b"]);
  expect(ids(result.completed)).toEqual(["a"]);
});

test("the organisation line names active, visible organisations only", () => {
  const member = (name: string | null, status: string) =>
    ({ organisation_name: name, status }) as MembershipSummary;
  expect(organisationLine([member("A", "active"), member("B", "pending"), member(null, "active")])).toBe("A");
  expect(organisationLine([])).toBeNull();
});
