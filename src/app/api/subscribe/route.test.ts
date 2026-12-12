import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

let rows: { key: string; route: string; created_at: string }[] = [];
let limiterDown = false;
let inserts = 0;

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
    if (/email_captures/i.test(text)) { inserts++; return [{ id: inserts }]; }
    return [];
  },
}));
vi.mock("@/lib/email", () => ({ sendOrThrow: vi.fn() }));

const req = () =>
  new NextRequest("http://x/api/subscribe", {
    method: "POST",
    headers: { "x-vercel-forwarded-for": "203.0.113.10", "content-type": "application/json" },
    body: JSON.stringify({ email: "reader@gmail.com" }),
  });

async function post() {
  vi.resetModules();
  const { POST } = await import("./route");
  return POST(req());
}

beforeEach(() => { rows = []; limiterDown = false; inserts = 0; });

describe("subscribe limiter", () => {
  it("normal path is allowed", async () => {
    const res = await post();
    expect(await res.json()).toEqual({ success: true, isNew: true });
    expect(inserts).toBe(1);
  });
  it("limiter store down -> request is allowed (fail open)", async () => {
    limiterDown = true;
    const res = await post();
    expect(res.status).toBe(200);
    expect(inserts).toBe(1);
  });
  it("over limit -> existing silent success, insert skipped", async () => {
    for (let i = 0; i < 10; i++) await post();
    expect(inserts).toBe(10);
    const res = await post();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, isNew: false });
    expect(inserts).toBe(10);
  });
});
