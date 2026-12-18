import { describe, expect, it } from "vitest";
import { adminClaimStatus, categoryShares, filterAdminClaims, organisationStep } from "./admin";
import type { AdminClaim } from "./types";

const claim = (changes: Partial<AdminClaim>): AdminClaim => ({
  id: "1",
  status: "reserved",
  quantity_reserved: 2,
  quantity_unit: "kg",
  reserved_at: "2026-12-19T00:00:00Z",
  expires_at: "2026-12-19T01:00:00Z",
  collected_at: null,
  listing_title: "Bread",
  donor_name: "Dana",
  recipient_name: "Rana",
  recipient_organisation_name: null,
  ...changes,
});

describe("organisationStep", () => {
  const member = (status: string) => ({
    organisation_id: status,
    member_role: "staff",
    status,
    organisation_name: null,
    organisation_verified: true,
  });

  it.each([
    [[], "ask"],
    [["left"], "ask"],
    [["rejected"], "rejected"],
    [["rejected", "pending"], "waiting"],
    [["pending", "active"], "member"],
  ])("for %j gives %s", (statuses, expected) => {
    expect(organisationStep((statuses as string[]).map(member))).toBe(expected);
  });
});

describe("admin pages", () => {
  it("turns category counts into percentages", () => {
    const shares = categoryShares([
      { category: "bakery", count: 3 },
      { category: null, count: 1 },
    ]);
    expect(shares.map((item) => item.value)).toEqual([75, 25]);
    expect(categoryShares([])).toEqual([]);
  });

  it("names every status and keeps an unknown one readable", () => {
    expect(adminClaimStatus("reserved").label).toBe("Confirmed");
    expect(adminClaimStatus("new_status").label).toBe("new_status");
  });

  it("filters by status and by food, donor, recipient or organisation", () => {
    const rows = [
      claim({ id: "1" }),
      claim({ id: "2", status: "completed", listing_title: null, recipient_organisation_name: "Hope Kitchen" }),
    ];
    const ids = (search: string, status: string) => filterAdminClaims(rows, search, status).map((row) => row.id);
    expect(ids("", "all")).toEqual(["1", "2"]);
    expect(ids("", "completed")).toEqual(["2"]);
    expect(ids(" BREAD ", "all")).toEqual(["1"]);
    expect(ids("hope", "all")).toEqual(["2"]);
    expect(ids("hope", "reserved")).toEqual([]);
  });
});
