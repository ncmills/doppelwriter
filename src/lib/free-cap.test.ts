import { describe, it, expect } from "vitest";
import { FREE_MONTHLY_EDIT_CAP, isUnderCap, limitMessage, nextResetDate } from "./free-cap";
import { PLANS } from "./stripe";

const PAID = /\b(pro|upgrade|subscribe|subscription|pricing|plan)\b|\$\d/i;

describe("free cap (NO-PAID-TIERS-2)", () => {
  it("cap is 50 and is the free plan limit", () => {
    expect(FREE_MONTHLY_EDIT_CAP).toBe(50);
    expect(PLANS.free.monthlyLimit).toBe(FREE_MONTHLY_EDIT_CAP);
  });
  it("under the cap is allowed, at the cap is refused", () => {
    expect(isUnderCap(49, FREE_MONTHLY_EDIT_CAP)).toBe(true);
    expect(isUnderCap(50, FREE_MONTHLY_EDIT_CAP)).toBe(false);
    expect(isUnderCap(60, FREE_MONTHLY_EDIT_CAP)).toBe(false);
  });
  it("limit message says edits left and reset date, no paid words", () => {
    const now = new Date(Date.UTC(2026, 10, 28));
    const msg = limitMessage(50, 50, now);
    expect(msg).toContain("0 of 50 edits left");
    expect(msg).toContain("December 1, 2026");
    expect(msg).not.toMatch(PAID);
    expect(limitMessage(5, 50, now)).toContain("45 of 50 edits left");
  });
  it("reset is the first of next month, across year end", () => {
    expect(nextResetDate(new Date(Date.UTC(2026, 11, 15))).toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });
  it("formerly Pro-only features are free for everyone", () => {
    expect(PLANS.free.personalProfiles).toBe(Infinity);
    expect(PLANS.free.customWriterBuilds).toBe(true);
  });
});
