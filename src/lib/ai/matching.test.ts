import { describe, it, expect } from "vitest";
import { matchRecipients, Listing, Recipient } from "./matching";

const now = new Date("2026-12-10T10:00:00Z");
const listing: Listing = { category: "cooked", quantity: 20, expiresAt: "2026-12-10T18:00:00Z" };
const base: Recipient = { id: "a", categories: ["cooked"], requiredQuantity: 20, distanceKm: 2, urgency: "Normal", eligible: true };
const run = (r: Partial<Recipient>[], l: Listing = listing) =>
  matchRecipients(l, r.map((x) => ({ ...base, ...x })), now);

describe("matching", () => {
  it("matches the same category with reasons", () => {
    expect(run([{}])[0].reasons.length).toBeGreaterThan(0);
  });
  it("rejects a category mismatch", () => expect(run([{ categories: ["bakery"] }])).toEqual([]));
  it("rejects ineligible recipients", () => expect(run([{ eligible: false }])).toEqual([]));
  it("rejects expired food", () => expect(run([{}], { ...listing, expiresAt: "2026-12-09T00:00:00Z" })).toEqual([]));
  it("rejects too distant recipients", () => expect(run([{ distanceKm: 50 }])).toEqual([]));
  it("ranks the nearer recipient first", () => {
    expect(run([{ id: "far", distanceKm: 15 }, { id: "near", distanceKm: 1 }])[0].recipientId).toBe("near");
  });
  it("ranks urgent higher", () => {
    expect(run([{ id: "n" }, { id: "u", urgency: "Urgent" }])[0].recipientId).toBe("u");
  });
  it("scores low quantity lower", () => {
    expect(run([{ requiredQuantity: 100 }])[0].score).toBeLessThan(run([{}])[0].score);
  });
  it("orders equal scores by id", () => {
    expect(run([{ id: "b" }, { id: "a" }]).map((m) => m.recipientId)).toEqual(["a", "b"]);
  });
});
