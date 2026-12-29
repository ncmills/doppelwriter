// S4 item 3: /api/generate/research answers the monthly cap with the same 429 + monthlyLimit body
// as the other capped routes (was 403), and a lost atomic reservation is a 429 with no model call.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseMonthlyCap } from "@/lib/free-cap";

const research = vi.fn();
const generateDraft = vi.fn();
let usage: Record<string, unknown>;
let slot: Record<string, unknown>;
const release = vi.fn(async () => {});
const commit = vi.fn(async () => {});

vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1" } }) }));
vi.mock("@/lib/usage", () => ({
  checkRateLimit: async () => ({ allowed: true }),
  checkUsage: async () => usage,
  claimUsage: async () => slot,
  verifyProfileAccess: async () => true,
}));
// /api/generate looks for room under the daily AI limit first: nothing spent yet.
vi.mock("@/lib/db", () => ({ sql: () => async () => [] }));
vi.mock("@/lib/track", () => ({ trackServerEvent: vi.fn() }));
vi.mock("@/lib/generator", () => ({
  research: (...a: unknown[]) => research(...a),
  generateDraft: (...a: unknown[]) => generateDraft(...a),
}));

const post = (url: string, body: unknown) =>
  new Request(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

beforeEach(() => {
  vi.resetModules();
  research.mockReset(); generateDraft.mockReset(); release.mockClear(); commit.mockClear();
  usage = { allowed: true, throttled: false, used: 3, limit: 20, plan: "free" };
  slot = { ok: true, commit, release };
});

describe("POST /api/generate/research monthly cap", () => {
  it("at the cap -> 429 with the monthlyLimit body, no research call", async () => {
    usage = { allowed: false, throttled: false, used: 20, limit: 20, plan: "free", reason: "limit" };
    const { POST } = await import("./route");
    const res = await POST(post("https://x/api/generate/research", { query: "q" }) as never);
    expect(res.status).toBe(429);
    expect(parseMonthlyCap(await res.json())).toEqual({ used: 20, limit: 20 });
    expect(research).not.toHaveBeenCalled();
  });
  it("lost the atomic reservation (concurrent request took the last slot) -> 429, no research call", async () => {
    slot = { ok: false, used: 20 };
    const { POST } = await import("./route");
    const res = await POST(post("https://x/api/generate/research", { query: "q" }) as never);
    expect(res.status).toBe(429);
    expect(parseMonthlyCap(await res.json())).toEqual({ used: 20, limit: 20 });
    expect(research).not.toHaveBeenCalled();
  });
  it("research throws -> the reserved slot is released", async () => {
    research.mockRejectedValue(new Error("boom"));
    const { POST } = await import("./route");
    await expect(POST(post("https://x/api/generate/research", { query: "q" }) as never)).rejects.toThrow("boom");
    expect(release).toHaveBeenCalledTimes(1);
    expect(commit).not.toHaveBeenCalled();
  });
  it("success -> slot committed", async () => {
    research.mockResolvedValue("notes");
    const { POST } = await import("./route");
    const res = await POST(post("https://x/api/generate/research", { query: "q" }) as never);
    expect(res.status).toBe(200);
    expect(commit).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/generate atomic reservation", () => {
  it("lost reservation -> 429 monthlyLimit, no model call", async () => {
    slot = { ok: false, used: 20 };
    const { POST } = await import("../route");
    const res = await POST(post("https://x/api/generate", { brief: "b", profileId: 1 }) as never);
    expect(res.status).toBe(429);
    expect(parseMonthlyCap(await res.json())).toEqual({ used: 20, limit: 20 });
    expect(generateDraft).not.toHaveBeenCalled();
  });
});
