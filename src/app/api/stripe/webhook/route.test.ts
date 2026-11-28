// Launch audit 11: the webhook recorded the event id BEFORE the work, so a failed
// upgrade was never retried. A failed handler must leave the event retryable.
import { beforeEach, describe, expect, it, vi } from "vitest";

const processed = new Set<string>();
let failUpdate = false;
let updates = 0;

vi.mock("@/lib/track", () => ({ trackServerEvent: vi.fn() }));
vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({ webhooks: { constructEvent: (body: string) => JSON.parse(body) } }),
}));
vi.mock("@/lib/db", () => ({
  sql: () => async (strings: TemplateStringsArray, ...v: unknown[]) => {
    const q = strings.join("?");
    if (q.includes("SELECT 1 FROM stripe_events")) return processed.has(String(v[0])) ? [{ 1: 1 }] : [];
    if (q.includes("INSERT INTO stripe_events")) { processed.add(String(v[0])); return []; }
    if (q.includes("UPDATE users")) {
      if (failUpdate) throw new Error("db down");
      updates++;
      return [{ id: "u1" }];
    }
    return [];
  },
}));

function deliver(id: string) {
  const event = { id, type: "checkout.session.completed", data: { object: { customer: "cus_1" } } };
  return new Request("https://doppelwriter.com/api/stripe/webhook", {
    method: "POST",
    headers: { "stripe-signature": "sig" },
    body: JSON.stringify(event),
  });
}

beforeEach(() => {
  processed.clear();
  failUpdate = false;
  updates = 0;
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
});

describe("stripe webhook idempotency", () => {
  it("a failed handler returns 500 and leaves the event unprocessed; the retry runs the work", async () => {
    const { POST } = await import("./route");
    failUpdate = true;
    const r1 = await POST(deliver("evt_1") as never);
    expect(r1.status).toBe(500);
    expect(processed.has("evt_1")).toBe(false);
    failUpdate = false;
    const r2 = await POST(deliver("evt_1") as never);
    expect(r2.status).toBe(200);
    expect(updates).toBe(1);
    expect(processed.has("evt_1")).toBe(true);
  });

  it("a successful event delivered twice runs once", async () => {
    const { POST } = await import("./route");
    await POST(deliver("evt_2") as never);
    await POST(deliver("evt_2") as never);
    expect(updates).toBe(1);
  });
});
