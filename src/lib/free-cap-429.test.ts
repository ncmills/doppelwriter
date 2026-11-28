// S3: the limit modal opens only for the monthly cap, with the user's real limit (incl. referral bonus).
import { describe, expect, it } from "vitest";
import { monthlyCapBody, parseMonthlyCap } from "./free-cap";

describe("monthly-cap 429 vs rate-limit 429", () => {
  it("a monthly-cap body parses to the real used/limit (25 with one referral)", () => {
    expect(parseMonthlyCap(monthlyCapBody(25, 25))).toEqual({ used: 25, limit: 25 });
  });
  it("the 20/min rate-limit body is not the monthly cap", () => {
    expect(parseMonthlyCap({ error: "Too many requests. Please wait a moment." })).toBeNull();
    expect(parseMonthlyCap(null)).toBeNull();
  });
});
