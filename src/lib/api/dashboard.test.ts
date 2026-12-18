import { describe, expect, it } from "vitest";
import { DASHBOARD_ROWS, donorDashboard, recipientDashboard } from "./dashboard";
import type { ClaimSummary, ListingSummary } from "./types";

const NOW = Date.parse("2026-12-19T00:00:00Z");

function listing(id: string, over: Partial<ListingSummary> = {}): ListingSummary {
  return {
    id, title: id, description: null, category: "bakery", quantity_total: 5, quantity_unit: "boxes",
    available_quantity: 5, allergens: [], safe_until: "2026-12-20T00:00:00Z", pickup_start: null,
    pickup_end: null, status: "published", review_status: "approved", organisation_id: null, is_own: false, ...over,
  };
}

function claim(id: string, over: Partial<ClaimSummary> = {}): ClaimSummary {
  return {
    id, listing_id: "l", status: "reserved", quantity_reserved: 1, reserved_at: "2026-12-18T00:00:00Z",
    expires_at: "2026-12-20T00:00:00Z", collected_at: null, side: "recipient", listing_title: id,
    quantity_unit: "boxes", recipient_organisation_name: "Org", ...over,
  };
}

describe("donorDashboard", () => {
  it("counts only the donor's own listings and donor-side claims", () => {
    const result = donorDashboard(
      [
        listing("a", { is_own: true }),
        listing("b", { is_own: true, status: "draft", review_status: "pending" }),
        listing("c", { is_own: true, safe_until: "2026-12-18T00:00:00Z" }),
        listing("other"),
      ],
      [
        claim("1", { side: "donor" }),
        claim("2", { side: "donor", status: "completed" }),
        claim("3", { side: "donor", status: "cancelled" }),
        claim("4"),
      ],
      NOW
    );
    expect(result).toMatchObject({ total: 3, available: 1, waitingReview: 1, readyForPickup: 1, completed: 1 });
    expect(result.activeReservations.map((row) => row.id)).toEqual(["1"]);
  });
});

describe("recipientDashboard", () => {
  it("counts browsable food and the person's own claims", () => {
    const result = recipientDashboard(
      [listing("late", { safe_until: "2026-12-22T00:00:00Z" }), listing("soon"), listing("own", { is_own: true }), listing("gone", { available_quantity: 0 })],
      [
        claim("1", { status: "provisional" }),
        claim("2"),
        claim("3", { status: "completed" }),
        claim("4", { status: "expired" }),
        claim("5", { side: "donor", status: "completed" }),
        claim("6", { side: "organisation" }),
      ],
      NOW
    );
    expect(result).toMatchObject({ available: 2, needsConfirmation: 1, confirmed: 1, completed: 1 });
    expect(result.soonest.map((row) => row.id)).toEqual(["soon", "late"]);
    expect(result.recentReservations.map((row) => row.id)).toEqual(["1", "2", "3", "4"]);
  });

  it("keeps lists short without changing the counts", () => {
    const rows = Array.from({ length: 7 }, (_, index) => listing(`l${index}`));
    const result = recipientDashboard(rows, [], NOW);
    expect(result.available).toBe(7);
    expect(result.soonest).toHaveLength(DASHBOARD_ROWS);
  });
});
