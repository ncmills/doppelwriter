// LAUNCH-FIX doppelwriter #13 (terms-match-code): the terms named only "$19/month,
// billed monthly" while checkout also sells an annual plan. This claims-registry
// style test reads the prices from the code (PLANS in stripe.ts, the cycles
// accepted by checkout) and asserts the terms page states every one of them.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PLANS } from "./stripe";

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");
const terms = read("../app/terms/page.tsx").replace(/&apos;/g, "'").replace(/\s+/g, " ");
const checkout = read("../app/api/stripe/checkout/route.ts");

describe("terms state the prices the code sells (#13)", () => {
  it("checkout still sells exactly a monthly and an annual cycle", () => {
    expect(checkout).toContain('cycle === "annual"');
    expect(checkout).toContain("STRIPE_PRO_PRICE_ID");
    expect(checkout).toContain("STRIPE_PRO_ANNUAL_PRICE_ID");
  });

  it("terms state the monthly Pro price billed monthly", () => {
    expect(terms).toContain(`$${PLANS.pro.price}/month, billed monthly`);
  });

  it("terms state the annual Pro price billed annually", () => {
    expect(terms).toContain(`$${PLANS.pro.annualPrice}/year, billed annually`);
  });

  it("terms do not claim there is no annual commitment", () => {
    expect(terms).not.toMatch(/don't lock you into annual contracts/);
  });
});
