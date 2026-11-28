import { describe, it, expect } from "vitest";
import { hasExistingSubscription } from "./settings-billing";

describe("settings billing visibility", () => {
  it("free accounts see no paid control", () => {
    expect(hasExistingSubscription("free")).toBe(false);
    expect(hasExistingSubscription(undefined)).toBe(false);
    expect(hasExistingSubscription(null)).toBe(false);
  });
  it("existing subscribers see the portal link", () => {
    expect(hasExistingSubscription("pro")).toBe(true);
  });
});
