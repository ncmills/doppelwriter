// SN 63 must-fix 1 + 5: a voice build (new or improve) is rate limited, claims one
// free-cap slot before any model spend, releases it on failure, and improve is owner-only.
import { beforeEach, describe, expect, it, vi } from "vitest";

const checkUsage = vi.fn();
const checkRateLimit = vi.fn();
const claimUsage = vi.fn();
const verifyProfileOwner = vi.fn();
const analyzeAndCategorize = vi.fn();
const generateProfile = vi.fn();
const commit = vi.fn();
const release = vi.fn();

vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1" } }) }));
vi.mock("@/lib/usage", () => ({
  checkProfileLimit: async () => ({ allowed: true, current: 0, limit: Number.MAX_SAFE_INTEGER, plan: "free" }),
  checkRateLimit: (...a: unknown[]) => checkRateLimit(...a),
  checkUsage: (...a: unknown[]) => checkUsage(...a),
  claimUsage: (...a: unknown[]) => claimUsage(...a),
  verifyProfileOwner: (...a: unknown[]) => verifyProfileOwner(...a),
}));
vi.mock("@/lib/style-analyzer", () => ({
  getProfiles: async () => [],
  analyzeAndCategorize: (...a: unknown[]) => analyzeAndCategorize(...a),
  generateProfile: (...a: unknown[]) => generateProfile(...a),
}));
vi.mock("@/lib/ingest", () => ({ getTotalWordCount: async () => 5000 }));
vi.mock("@/lib/track", () => ({ trackServerEvent: () => {} }));
vi.mock("@/lib/db", () => ({ sql: () => () => Promise.resolve([]) }));

function post(body: object) {
  return new Request("https://doppelwriter.com/api/profiles", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const UNDER = { allowed: true, used: 3, limit: 20, plan: "free", throttled: false };

beforeEach(() => {
  for (const f of [checkUsage, checkRateLimit, claimUsage, verifyProfileOwner, analyzeAndCategorize, generateProfile, commit, release]) f.mockReset();
  checkRateLimit.mockResolvedValue({ allowed: true, remaining: 10 });
  checkUsage.mockResolvedValue(UNDER);
  commit.mockResolvedValue(undefined);
  release.mockResolvedValue(undefined);
  claimUsage.mockResolvedValue({ ok: true, commit, release });
  verifyProfileOwner.mockResolvedValue(true);
  analyzeAndCategorize.mockResolvedValue({ categories: ["a"], profileIds: [7] });
  generateProfile.mockResolvedValue(undefined);
});

describe("profiles analyze: voice build cap", () => {
  for (const improveProfileId of [undefined, 9]) {
    const label = improveProfileId ? "improve" : "new";
    it(`${label}: claims a voice_build slot before the build and commits on success`, async () => {
      const { POST } = await import("./route");
      const res = await POST(post({ action: "analyze", improveProfileId }) as never);
      expect(res.status).toBe(200);
      expect(claimUsage).toHaveBeenCalledWith("u1", "voice_build", UNDER);
      expect(commit).toHaveBeenCalledTimes(1);
      expect(release).not.toHaveBeenCalled();
    });

    it(`${label}: at the cap returns 429 and builds nothing`, async () => {
      claimUsage.mockResolvedValue({ ok: false, used: 20 });
      const { POST } = await import("./route");
      const res = await POST(post({ action: "analyze", improveProfileId }) as never);
      expect(res.status).toBe(429);
      expect((await res.json()).monthlyLimit).toBe(true);
      expect(analyzeAndCategorize).not.toHaveBeenCalled();
      expect(generateProfile).not.toHaveBeenCalled();
    });

    it(`${label}: failure releases the slot`, async () => {
      analyzeAndCategorize.mockRejectedValue(new Error("boom"));
      generateProfile.mockRejectedValue(new Error("boom"));
      const { POST } = await import("./route");
      const res = await POST(post({ action: "analyze", improveProfileId }) as never);
      expect(res.status).toBe(500);
      expect(release).toHaveBeenCalledTimes(1);
      expect(commit).not.toHaveBeenCalled();
    });

    it(`${label}: rate limited returns 429 and builds nothing`, async () => {
      checkRateLimit.mockResolvedValue({ allowed: false, remaining: 0 });
      const { POST } = await import("./route");
      const res = await POST(post({ action: "analyze", improveProfileId }) as never);
      expect(res.status).toBe(429);
      expect(claimUsage).not.toHaveBeenCalled();
      expect(analyzeAndCategorize).not.toHaveBeenCalled();
      expect(generateProfile).not.toHaveBeenCalled();
    });

    it(`${label}: unverified email returns 403`, async () => {
      checkUsage.mockResolvedValue({ allowed: false, reason: "unverified", used: 0, limit: 20, plan: "free", throttled: false });
      const { POST } = await import("./route");
      const res = await POST(post({ action: "analyze", improveProfileId }) as never);
      expect(res.status).toBe(403);
      expect(claimUsage).not.toHaveBeenCalled();
    });
  }
});

describe("profiles analyze: improve ownership (must-fix 5)", () => {
  it("improving another user's profile returns 403 and touches nothing", async () => {
    verifyProfileOwner.mockResolvedValue(false);
    const { POST } = await import("./route");
    const res = await POST(post({ action: "analyze", improveProfileId: 42 }) as never);
    expect(res.status).toBe(403);
    expect(verifyProfileOwner).toHaveBeenCalledWith("u1", 42);
    expect(generateProfile).not.toHaveBeenCalled();
    expect(claimUsage).not.toHaveBeenCalled();
  });
});
