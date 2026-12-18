import { describe, expect, it } from "vitest";
import { formatPickup } from "./pickup-time";

describe("formatPickup", () => {
  it.each([
    ["2026-12-18T20:00", "Dec 18, 8:00 PM"],
    ["2026-01-02T00:05", "Jan 2, 12:05 AM"],
    ["2026-06-30T12:30", "Jun 30, 12:30 PM"],
  ])("writes %s the same way everywhere", (value, expected) => {
    expect(formatPickup(value, "en")).toBe(expected);
  });

  it("uses Bangla digits and month names", () => {
    expect(formatPickup("2026-12-18T20:00", "bn")).toBe("১৮ ডিসে, ৮:০০ PM");
  });

  it("returns text that is not a date unchanged", () => {
    expect(formatPickup("soon", "en")).toBe("soon");
  });
});
