import { describe, it, expect } from "vitest";
import { assessRisk } from "./risk";

const now = new Date("2026-12-10T10:00:00Z");
const proposed = { medium: 34, high: 67, critical: 85 }; // test only, not approved
const later = "2026-12-12T10:00:00Z";

describe("risk assessment", () => {
  it("gives Low for good data but never says safe", () => {
    const r = assessRisk({ expiresAt: later, temperatureC: 4 }, now, proposed);
    expect(r.level).toBe("Low");
    expect(r.note).toContain("does not certify");
  });
  it("gives Medium when expiring soon", () => {
    expect(assessRisk({ expiresAt: "2026-12-10T12:00:00Z", temperatureC: 4 }, now, proposed).level).toBe("Medium");
  });
  it("gives High when expiring soon and warm", () => {
    expect(assessRisk({ expiresAt: "2026-12-10T12:00:00Z", temperatureC: 25 }, now, proposed).level).toBe("High");
  });
  it("gives Critical when expired", () => {
    expect(assessRisk({ expiresAt: "2026-12-09T10:00:00Z", temperatureC: 4 }, now, proposed).level).toBe("Critical");
  });
  it("flags missing data for review", () => {
    expect(assessRisk({}, now, proposed).needsHumanReview).toBe(true);
  });
  it("does not assign a level before approval", () => {
    expect(assessRisk({ expiresAt: later, temperatureC: 4 }, now).level).toBe("Pending approval");
  });
});
