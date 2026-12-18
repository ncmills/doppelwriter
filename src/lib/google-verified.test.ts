import { describe, it, expect } from "vitest";
import { isGoogleEmailVerified } from "./google-verified";

describe("isGoogleEmailVerified", () => {
  it("true only for explicit email_verified === true", () => {
    expect(isGoogleEmailVerified({ email_verified: true })).toBe(true);
  });
  it("fails closed on false, missing, string, null", () => {
    expect(isGoogleEmailVerified({ email_verified: false })).toBe(false);
    expect(isGoogleEmailVerified({})).toBe(false);
    expect(isGoogleEmailVerified({ email_verified: "true" })).toBe(false);
    expect(isGoogleEmailVerified(undefined)).toBe(false);
    expect(isGoogleEmailVerified(null)).toBe(false);
  });
});
