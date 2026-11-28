// NO-PAID-TIERS-2 M2: both voice-build branches check the monthly cap before any model spend.
import { beforeEach, describe, expect, it, vi } from "vitest";

const checkUsage = vi.fn();
const buildWriterProfile = vi.fn();
const buildCustomWriter = vi.fn();

vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1" } }) }));
vi.mock("@/lib/usage", () => ({
  checkRateLimit: async () => ({ allowed: true, remaining: 10 }),
  checkUsage: (...a: unknown[]) => checkUsage(...a),
}));
vi.mock("@/lib/writer-builder", () => ({
  buildWriterProfile: (...a: unknown[]) => buildWriterProfile(...a),
  buildCustomWriter: (...a: unknown[]) => buildCustomWriter(...a),
}));
vi.mock("@/lib/db", () => ({ sql: () => () => Promise.resolve([]) }));

function post(body: object) {
  return new Request("https://doppelwriter.com/api/writers/build", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  checkUsage.mockReset();
  buildWriterProfile.mockReset().mockResolvedValue(1);
  buildCustomWriter.mockReset().mockResolvedValue(2);
});

describe("writers/build monthly cap", () => {
  for (const isCurated of [true, false]) {
    it(`at 20/20 returns 429 and builds nothing (isCurated=${isCurated})`, async () => {
      checkUsage.mockResolvedValue({ allowed: false, reason: "limit", used: 20, limit: 20, plan: "free", throttled: false });
      const { POST } = await import("./route");
      const res = await POST(post({ writerName: "X", isCurated }) as never);
      expect(res.status).toBe(429);
      expect((await res.json()).monthlyLimit).toBe(true);
      expect(buildWriterProfile).not.toHaveBeenCalled();
      expect(buildCustomWriter).not.toHaveBeenCalled();
    });

    it(`unverified returns 403 and builds nothing (isCurated=${isCurated})`, async () => {
      checkUsage.mockResolvedValue({ allowed: false, reason: "unverified", used: 0, limit: 20, plan: "free", throttled: false });
      const { POST } = await import("./route");
      const res = await POST(post({ writerName: "X", isCurated }) as never);
      expect(res.status).toBe(403);
      expect(buildWriterProfile).not.toHaveBeenCalled();
      expect(buildCustomWriter).not.toHaveBeenCalled();
    });
  }

  it("under the cap builds", async () => {
    checkUsage.mockResolvedValue({ allowed: true, used: 3, limit: 20, plan: "free", throttled: false });
    const { POST } = await import("./route");
    const res = await POST(post({ writerName: "X", isCurated: false }) as never);
    expect(res.status).toBe(200);
    expect(buildCustomWriter).toHaveBeenCalledTimes(1);
  });
});
