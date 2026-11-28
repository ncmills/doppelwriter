// Launch audit 12: the Checkout Session must turn on Stripe Tax.
import { beforeEach, describe, expect, it, vi } from "vitest";

const sessionsCreate = vi.fn(async () => ({ url: "https://checkout.stripe.test/s" }));

vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1", email: "a@b.test" } }) }));
vi.mock("@/lib/track", () => ({ trackServerEvent: vi.fn() }));
vi.mock("@/lib/db", () => ({ sql: () => async () => [{ stripe_customer_id: "cus_1" }] }));
vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({ checkout: { sessions: { create: sessionsCreate } }, customers: { create: vi.fn() } }),
}));

beforeEach(() => {
  sessionsCreate.mockClear();
  process.env.STRIPE_PRO_PRICE_ID = "price_m";
  process.env.STRIPE_PRO_ANNUAL_PRICE_ID = "price_a";
});

function req(cycle?: string) {
  return new Request("https://doppelwriter.com/api/stripe/checkout", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(cycle ? { cycle } : {}),
  });
}

describe("stripe checkout session params", () => {
  it.each(["monthly", "annual"])("%s checkout enables automatic tax", async (cycle) => {
    const { POST } = await import("./route");
    const res = await POST(req(cycle) as never);
    expect(res.status).toBe(200);
    const params = (sessionsCreate.mock.calls[0] as unknown[])[0] as Record<string, unknown>;
    expect(params.automatic_tax).toEqual({ enabled: true });
    expect(params.customer_update).toEqual({ address: "auto" });
    expect(params.line_items).toEqual([{ price: cycle === "annual" ? "price_a" : "price_m", quantity: 1 }]);
  });
});
