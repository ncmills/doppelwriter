import { beforeEach, describe, expect, it, vi } from "vitest";

let session: { user?: { id: string } } | null = null;
let verified = false;
let rows: { key: string; route: string; created_at: string }[] = [];
let failStore = false;
const sendVerificationEmail = vi.fn(async () => {});

vi.mock("@/lib/auth", () => ({ auth: async () => session }));
vi.mock("@/lib/email", () => ({
  isEmailVerified: async () => verified,
  sendVerificationEmail: (...a: unknown[]) => sendVerificationEmail(...(a as [])),
}));
vi.mock("@/lib/db", () => ({
  sql: () => async (strings: TemplateStringsArray, ...values: unknown[]) => {
    if (failStore) throw new Error("connection refused");
    const text = strings.join("?");
    if (/CREATE TABLE/i.test(text)) return [];
    if (/INSERT INTO anon_usage/i.test(text)) {
      const [key, route, created_at] = values as string[];
      rows.push({ key, route, created_at });
      return [];
    }
    if (/FROM anon_usage/i.test(text)) {
      const [minAgo, hrAgo, key] = values as string[];
      const mine = rows.filter((r) => r.key === key);
      return [{
        minute: mine.filter((r) => r.created_at > minAgo).length,
        hour: mine.filter((r) => r.created_at > hrAgo).length,
      }];
    }
    if (/FROM users/i.test(text)) return [{ email: "u@real.test" }];
    return [];
  },
}));

import { POST } from "./route";

beforeEach(() => {
  session = { user: { id: "u1" } };
  verified = false;
  rows = [];
  failStore = false;
  sendVerificationEmail.mockClear();
});

describe("POST /api/auth/resend-verification", () => {
  it("401 when unauthenticated, no email", async () => {
    session = null;
    const res = await POST();
    expect(res.status).toBe(401);
    expect(sendVerificationEmail).not.toHaveBeenCalled();
  });
  it("verified user: alreadyVerified, no email", async () => {
    verified = true;
    const res = await POST();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ alreadyVerified: true });
    expect(sendVerificationEmail).not.toHaveBeenCalled();
  });
  it("unverified: exactly one email to the account address", async () => {
    const res = await POST();
    expect(res.status).toBe(200);
    expect(sendVerificationEmail).toHaveBeenCalledTimes(1);
    expect(sendVerificationEmail).toHaveBeenCalledWith("u@real.test", "u1");
  });
  it("second call inside the window: 429, no second email", async () => {
    await POST();
    const res = await POST();
    expect(res.status).toBe(429);
    expect(sendVerificationEmail).toHaveBeenCalledTimes(1);
  });
  it("hour cap: 5 sends spaced past the minute window pass, the 6th is 429 with no email", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const t0 = new Date("2026-01-01T00:00:00Z").getTime();
      for (let i = 0; i < 5; i++) {
        vi.setSystemTime(t0 + i * 2 * 60_000);
        const ok = await POST();
        expect(ok.status).toBe(200);
      }
      expect(sendVerificationEmail).toHaveBeenCalledTimes(5);
      vi.setSystemTime(t0 + 5 * 2 * 60_000);
      const res = await POST();
      expect(res.status).toBe(429);
      expect(sendVerificationEmail).toHaveBeenCalledTimes(5);
    } finally {
      vi.useRealTimers();
    }
  });
  it("limiter store down: fails closed, no email", async () => {
    failStore = true;
    const res = await POST();
    expect(res.status).toBe(503);
    expect(sendVerificationEmail).not.toHaveBeenCalled();
  });
});
