import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { POST } from "./route";

describe("checkout route (NO-PAID-TIERS-2)", () => {
  it("returns 410 no_paid_plans", async () => {
    const res = await POST();
    expect(res.status).toBe(410);
    expect(await res.json()).toEqual({ error: "no_paid_plans" });
  });
  it("never imports Stripe", () => {
    const src = readFileSync(new URL("./route.ts", import.meta.url), "utf8");
    // Catches either quote style, a path import (@/lib/stripe), require(), and the getStripe helper.
    expect(src).not.toMatch(/\bfrom\s+["'][^"']*stripe[^"']*["']|require\(\s*["'][^"']*stripe|import\(\s*["'][^"']*stripe|getStripe/i);
  });
});
