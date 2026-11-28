// LAUNCH-FIX doppelwriter #12: the Checkout Session must turn on Stripe Tax.
// No Stripe calls: getStripe is faked and records the create() arguments.
import { describe, expect, it, vi, beforeEach } from "vitest";

process.env.DATABASE_URL = "postgres://user:pass@localhost:5432/dummy";
process.env.STRIPE_PRO_PRICE_ID = "price_test_monthly";
process.env.STRIPE_PRO_ANNUAL_PRICE_ID = "price_test_annual";

const created: Record<string, unknown>[] = [];

vi.mock("@neondatabase/serverless", () => ({
  neon: vi.fn(() => () => Promise.resolve([{ stripe_customer_id: "cus_test" }])),
}));
vi.mock("@/lib/auth", () => ({ auth: vi.fn(async () => ({ user: { id: "u1", email: "a@b.c" } })) }));
vi.mock("@/lib/track", () => ({ trackServerEvent: vi.fn() }));
vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    checkout: {
      sessions: {
        create: async (args: Record<string, unknown>) => {
          created.push(args);
          return { url: "https://checkout.test/s" };
        },
      },
    },
  }),
}));

describe("/api/stripe/checkout", () => {
  beforeEach(() => {
    created.length = 0;
    vi.resetModules();
  });

  for (const cycle of ["monthly", "annual"]) {
    it(`${cycle}: session has automatic_tax enabled and saves the billing address to the customer`, async () => {
      const { POST } = await import("./route");
      const res = await POST(
        new Request("http://x/api/stripe/checkout", { method: "POST", body: JSON.stringify({ cycle }) }) as never
      );
      expect(res.status).toBe(200);
      expect(created).toHaveLength(1);
      expect(created[0].automatic_tax).toEqual({ enabled: true });
      // Stripe Tax on an existing customer needs a tax location; let Checkout
      // collect it and write it back to the customer.
      expect(created[0].customer_update).toMatchObject({ address: "auto" });
    });
  }
});
