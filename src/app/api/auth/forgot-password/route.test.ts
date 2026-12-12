import { beforeEach, describe, expect, it, vi } from "vitest";

let rows: { key: string; route: string; created_at: string }[] = [];
let limiterDown = false;
let userLookups = 0;

vi.mock("@/lib/db", () => ({
  sql: () => async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join("?");
    if (/anon_usage/i.test(text)) {
      if (limiterDown) throw new Error("connection refused");
      if (/CREATE (TABLE|INDEX)/i.test(text)) return [];
      if (/INSERT/i.test(text)) { rows.push({ key: values[0] as string, route: values[1] as string, created_at: values[2] as string }); return []; }
      const [hourAgo, dayAgo, key, routeFilter] = values as string[];
      const mine = rows.filter((r) => r.key === key && (routeFilter == null || r.route === routeFilter));
      return [{ hourly: mine.filter((r) => r.created_at > hourAgo).length, daily: mine.filter((r) => r.created_at > dayAgo).length }];
    }
    if (/FROM users/i.test(text)) { userLookups++; return []; }
    return [];
  },
}));
vi.mock("@/lib/email", () => ({ sendOrThrow: vi.fn() }));

const req = () =>
  new Request("http://x/api/auth/forgot-password", {
    method: "POST",
    headers: { "x-vercel-forwarded-for": "203.0.113.9", "content-type": "application/json" },
    body: JSON.stringify({ email: "a@example.org" }),
  });

async function post() {
  vi.resetModules();
  const { POST } = await import("./route");
  return POST(req());
}

beforeEach(() => { rows = []; limiterDown = false; userLookups = 0; });

describe("forgot-password limiter", () => {
  it("normal path is allowed", async () => {
    const res = await post();
    expect(await res.json()).toEqual({ ok: true });
    expect(userLookups).toBe(1);
  });
  it("limiter store down -> request is allowed (fail open)", async () => {
    limiterDown = true;
    const res = await post();
    expect(res.status).toBe(200);
    expect(userLookups).toBe(1);
  });
  it("over limit -> existing non-enumerating success, work skipped", async () => {
    for (let i = 0; i < 5; i++) await post();
    expect(userLookups).toBe(5);
    const res = await post();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(userLookups).toBe(5);
  });
  it("other routes' rows for the same IP do not count against it", async () => {
    const { anonKey } = await import("@/lib/anon-rate-limit");
    const key = anonKey(req().headers);
    const now = new Date().toISOString();
    for (let i = 0; i < 30; i++) rows.push({ key, route: "analyze-tone", created_at: now });
    const res = await post();
    expect(res.status).toBe(200);
    expect(userLookups).toBe(1);
  });
});
