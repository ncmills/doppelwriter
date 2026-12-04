import { describe, it, expect } from "vitest";
import { SEQUENCES } from "./email-sequences";

// NO-PAID-TIERS-2: DoppelWriter is free, so no drip email may sell a paid plan.
const PAID = /\bPro\b|upgrade|\$\s?\d|coupon|% off|\/pricing/i;

describe("drip emails sell no paid plan", () => {
  it("no subject or body mentions Pro, upgrades, prices, coupons or the pricing page", () => {
    for (const seq of SEQUENCES) {
      expect(seq.subject, seq.key).not.toMatch(PAID);
      expect(seq.html("Sam", "sam@example.com"), seq.key).not.toMatch(PAID);
    }
  });
  it("the 50% off Pro email is gone", () => {
    expect(SEQUENCES.map((s) => s.key)).not.toContain("day7_discount");
  });
  it("the day-5 'almost out' email goes only to users who used 18 or more", () => {
    const seq = SEQUENCES.find((s) => s.key === "day5_scarcity")!;
    expect(seq.condition!({ used: 3, hasProfile: true })).toBe(false);
    expect(seq.condition!({ used: 17, hasProfile: true })).toBe(false);
    expect(seq.condition!({ used: 18, hasProfile: true })).toBe(true);
    expect(seq.html("Sam", "sam@example.com")).toContain("at least 18");
  });
});
