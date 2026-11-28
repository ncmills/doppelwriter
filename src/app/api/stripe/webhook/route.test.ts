// LAUNCH-FIX doppelwriter #11 (a failed webhook must be retried, not skipped) and
// #7 (webhook tests with fake events). No Stripe calls: constructEvent is faked
// to parse the body, and the DB is an in-memory fake keyed on the SQL text.
import { describe, expect, it, vi, beforeEach } from "vitest";

process.env.DATABASE_URL = "postgres://user:pass@localhost:5432/dummy";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_fake";

const processed = new Set<string>();
const plans = new Map<string, string>(); // stripe_customer_id -> plan
const updates: string[] = [];
let failUpdates = 0;

vi.mock("@neondatabase/serverless", () => ({
  neon: vi.fn(() => (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join("?").replace(/\s+/g, " ").trim();
    if (text.startsWith("SELECT 1 FROM stripe_events"))
      return Promise.resolve(processed.has(String(values[0])) ? [{ "?column?": 1 }] : []);
    if (text.startsWith("INSERT INTO stripe_events")) {
      processed.add(String(values[0]));
      return Promise.resolve([]);
    }
    if (text.startsWith("DELETE FROM stripe_events")) {
      processed.delete(String(values[0]));
      return Promise.resolve([]);
    }
    if (text.startsWith("UPDATE users SET plan")) {
      updates.push(text);
      if (failUpdates > 0) {
        failUpdates--;
        return Promise.reject(new Error("db down"));
      }
      const plan = text.includes("'pro'") ? "pro" : text.includes("'free'") ? "free" : String(values[0]);
      const cust = String(values[values.length - 1]);
      plans.set(cust, plan);
      return Promise.resolve([{ id: "u1" }]);
    }
    return Promise.resolve([]);
  }),
}));
vi.mock("@/lib/track", () => ({ trackServerEvent: vi.fn() }));
vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    webhooks: { constructEvent: (body: string) => JSON.parse(body) },
  }),
}));

function hook(event: object) {
  return new Request("http://x/api/stripe/webhook", {
    method: "POST",
    headers: { "stripe-signature": "t=1,v1=fake" },
    body: JSON.stringify(event),
  }) as never;
}

const completed = (id: string) => ({
  id,
  type: "checkout.session.completed",
  data: { object: { customer: "cus_1" } },
});

describe("/api/stripe/webhook", () => {
  beforeEach(() => {
    processed.clear();
    plans.clear();
    updates.length = 0;
    failUpdates = 0;
    vi.resetModules();
  });

  it("checkout.session.completed upgrades the customer to pro", async () => {
    const { POST } = await import("./route");
    const res = await POST(hook(completed("evt_a")));
    expect(res.status).toBe(200);
    expect(plans.get("cus_1")).toBe("pro");
  });

  it("customer.subscription.deleted downgrades the customer to free", async () => {
    plans.set("cus_1", "pro");
    const { POST } = await import("./route");
    const res = await POST(
      hook({ id: "evt_d", type: "customer.subscription.deleted", data: { object: { customer: "cus_1" } } })
    );
    expect(res.status).toBe(200);
    expect(plans.get("cus_1")).toBe("free");
  });

  it("a duplicate delivery of a processed event is skipped", async () => {
    const { POST } = await import("./route");
    await POST(hook(completed("evt_dup")));
    await POST(hook(completed("evt_dup")));
    expect(updates).toHaveLength(1);
  });

  it("a handler error returns 500 and Stripe's retry is processed, not skipped (#11)", async () => {
    const { POST } = await import("./route");
    failUpdates = 1;
    const first = await POST(hook(completed("evt_retry")));
    expect(first.status).toBe(500);
    expect(processed.has("evt_retry")).toBe(false);
    expect(plans.get("cus_1")).toBeUndefined();

    const retry = await POST(hook(completed("evt_retry")));
    expect(retry.status).toBe(200);
    expect(updates).toHaveLength(2);
    expect(plans.get("cus_1")).toBe("pro");
    expect(processed.has("evt_retry")).toBe(true);
  });
});
