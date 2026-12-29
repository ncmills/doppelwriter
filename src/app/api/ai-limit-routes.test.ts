// At the daily limit a route answers 503 in plain words, takes no usage slot and calls no model.
import { beforeEach, describe, expect, it, vi } from "vitest";

const claimUsage = vi.hoisted(() => vi.fn());
const stream = vi.hoisted(() => vi.fn());
const create = vi.hoisted(() => vi.fn());

vi.mock("@anthropic-ai/sdk", () => ({ default: class { messages = { create, stream }; } }));
vi.mock("@/lib/db", () => ({
  // Today's total is at the limit: the look sees 5, the reservation gets no row.
  sql: () => async (s: TemplateStringsArray) => (s.join("?").includes("SELECT usd") ? [{ usd: "5.000000" }] : []),
}));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1" } }) }));
vi.mock("@/lib/usage", () => ({
  checkRateLimit: async () => ({ allowed: true }),
  checkUsage: async () => ({ allowed: true, used: 0, limit: 50 }),
  claimUsage,
  verifyProfileAccess: async () => true,
}));
vi.mock("@/lib/anon-rate-limit", () => ({ allowAnon: async () => ({ allowed: true }), RateLimitUnavailable: class extends Error {} }));
vi.mock("@/lib/track", () => ({ trackServerEvent: vi.fn(), trackFirstGenerationOnce: vi.fn() }));

import { CEILING_MESSAGE } from "@/lib/ai-spend";

const post = (body: unknown) =>
  new Request("https://doppelwriter.com/api/x", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }) as never;

beforeEach(() => vi.spyOn(console, "warn").mockImplementation(() => {}));

describe("at the daily limit", () => {
  it.each([
    ["generate", () => import("./generate/route"), { brief: "b", profileId: 1 }],
    ["editor", () => import("./editor/route"), { draft: "d", profileId: 1 }],
    ["editor/revise", () => import("./editor/revise/route"), { original: "o", currentEdit: "c", feedback: "f", profileId: 1 }],
    ["analyze-tone", () => import("./analyze-tone/route"), { text: "a long enough email" }],
  ])("%s refuses in plain words", async (_name, load, body) => {
    const { POST } = await load();
    const res = (await POST(post(body))) as Response;
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe(CEILING_MESSAGE);
    expect(claimUsage).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    expect(stream).not.toHaveBeenCalled();
  });
});
