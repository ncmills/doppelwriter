// NO-PAID-TIERS-2 M2: both voice-build branches check the monthly cap before any model spend.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CURATED_WRITERS } from "@/lib/writer-data";

// Curated builds must use a real catalog name; custom builds keep the invented name.
const nameFor = (isCurated: boolean) => (isCurated ? "Ernest Hemingway" : "X");

const checkUsage = vi.fn();
const buildWriterProfile = vi.fn();
const buildCustomWriter = vi.fn();
const claimUsage = vi.fn();
const commit = vi.fn();
const release = vi.fn();

vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1" } }) }));
vi.mock("@/lib/usage", () => ({
  checkRateLimit: async () => ({ allowed: true, remaining: 10 }),
  checkUsage: (...a: unknown[]) => checkUsage(...a),
  claimUsage: (...a: unknown[]) => claimUsage(...a),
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
  commit.mockReset().mockResolvedValue(undefined);
  release.mockReset().mockResolvedValue(undefined);
  claimUsage.mockReset().mockResolvedValue({ ok: true, commit, release });
});

describe("writers/build monthly cap", () => {
  for (const isCurated of [true, false]) {
    it(`at 20/20 returns 429 and builds nothing (isCurated=${isCurated})`, async () => {
      checkUsage.mockResolvedValue({ allowed: false, reason: "limit", used: 20, limit: 20, plan: "free", throttled: false });
      const { POST } = await import("./route");
      const res = await POST(post({ writerName: nameFor(isCurated), isCurated }) as never);
      expect(res.status).toBe(429);
      expect((await res.json()).monthlyLimit).toBe(true);
      expect(buildWriterProfile).not.toHaveBeenCalled();
      expect(buildCustomWriter).not.toHaveBeenCalled();
    });

    it(`unverified returns 403 and builds nothing (isCurated=${isCurated})`, async () => {
      checkUsage.mockResolvedValue({ allowed: false, reason: "unverified", used: 0, limit: 20, plan: "free", throttled: false });
      const { POST } = await import("./route");
      const res = await POST(post({ writerName: nameFor(isCurated), isCurated }) as never);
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

  // SN 63 must-fix 2: both branches claim one slot before the build (curated used to write no usage row).
  for (const isCurated of [true, false]) {
    it(`claims a writer_build slot before building and commits (isCurated=${isCurated})`, async () => {
      checkUsage.mockResolvedValue({ allowed: true, used: 3, limit: 20, plan: "free", throttled: false });
      const order: string[] = [];
      claimUsage.mockImplementation(async () => { order.push("claim"); return { ok: true, commit, release }; });
      buildWriterProfile.mockImplementation(async () => { order.push("build"); return 1; });
      buildCustomWriter.mockImplementation(async () => { order.push("build"); return 2; });
      const { POST } = await import("./route");
      const res = await POST(post({ writerName: nameFor(isCurated), isCurated }) as never);
      expect(res.status).toBe(200);
      expect(order).toEqual(["claim", "build"]);
      expect(claimUsage.mock.calls[0][1]).toBe(`writer_build:${nameFor(isCurated)}`);
      expect(commit).toHaveBeenCalledTimes(1);
      expect(release).not.toHaveBeenCalled();
    });

    it(`slot refused (raced to the cap) returns 429 and builds nothing (isCurated=${isCurated})`, async () => {
      checkUsage.mockResolvedValue({ allowed: true, used: 19, limit: 20, plan: "free", throttled: false });
      claimUsage.mockResolvedValue({ ok: false, used: 20 });
      const { POST } = await import("./route");
      const res = await POST(post({ writerName: nameFor(isCurated), isCurated }) as never);
      expect(res.status).toBe(429);
      expect(buildWriterProfile).not.toHaveBeenCalled();
      expect(buildCustomWriter).not.toHaveBeenCalled();
    });

    it(`build failure releases the slot (isCurated=${isCurated})`, async () => {
      checkUsage.mockResolvedValue({ allowed: true, used: 3, limit: 20, plan: "free", throttled: false });
      buildWriterProfile.mockRejectedValue(new Error("boom"));
      buildCustomWriter.mockRejectedValue(new Error("boom"));
      const { POST } = await import("./route");
      const res = await POST(post({ writerName: nameFor(isCurated), isCurated }) as never);
      expect(res.status).toBe(500);
      expect(release).toHaveBeenCalledTimes(1);
      expect(commit).not.toHaveBeenCalled();
    });
  }
});

describe("writers/build curated catalog", () => {
  const hemingway = CURATED_WRITERS.find((w) => w.name === "Ernest Hemingway")!;

  beforeEach(() => {
    checkUsage.mockResolvedValue({ allowed: true, used: 3, limit: 20, plan: "free", throttled: false });
  });

  it("builds a catalog name with the catalog bio even when the body sends another bio", async () => {
    const { POST } = await import("./route");
    const res = await POST(post({ writerName: "Ernest Hemingway", bio: "Forged bio", isCurated: true }) as never);
    expect(res.status).toBe(200);
    expect(buildWriterProfile).toHaveBeenCalledTimes(1);
    expect(buildWriterProfile).toHaveBeenCalledWith("Ernest Hemingway", hemingway.bio);
    expect(buildCustomWriter).not.toHaveBeenCalled();
  });

  it("trims the name before matching the catalog", async () => {
    const { POST } = await import("./route");
    const res = await POST(post({ writerName: "  Ernest Hemingway  ", bio: "Forged bio", isCurated: true }) as never);
    expect(res.status).toBe(200);
    expect(buildWriterProfile).toHaveBeenCalledWith("Ernest Hemingway", hemingway.bio);
  });

  it("returns 400 for an unknown name with isCurated true, builds nothing and claims no slot", async () => {
    const { POST } = await import("./route");
    const res = await POST(post({ writerName: "Totally Made Up", bio: "Anything", isCurated: true }) as never);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Unknown writer" });
    expect(claimUsage).not.toHaveBeenCalled();
    expect(buildWriterProfile).not.toHaveBeenCalled();
    expect(buildCustomWriter).not.toHaveBeenCalled();
  });

  it.each([
    ["a different case", "ernest hemingway"],
    ["an added word", "Ernest Hemingway the Great"],
    ["a dropped word", "Ernest"],
  ])("refuses a name with %s and claims no slot", async (_label, writerName) => {
    const { POST } = await import("./route");
    const res = await POST(post({ writerName, bio: "Anything", isCurated: true }) as never);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Unknown writer" });
    expect(claimUsage).not.toHaveBeenCalled();
    expect(buildWriterProfile).not.toHaveBeenCalled();
  });

  it("returns 400 when writerName is not a string", async () => {
    const { POST } = await import("./route");
    for (const writerName of [42, ["Ernest Hemingway"], { name: "Ernest Hemingway" }]) {
      const res = await POST(post({ writerName, isCurated: true }) as never);
      expect(res.status).toBe(400);
    }
    expect(claimUsage).not.toHaveBeenCalled();
    expect(buildWriterProfile).not.toHaveBeenCalled();
    expect(buildCustomWriter).not.toHaveBeenCalled();
  });

  it("custom build (isCurated false) keeps the body bio and calls buildCustomWriter", async () => {
    const { POST } = await import("./route");
    const res = await POST(post({ writerName: "My Uncle", bio: "Fishing stories", isCurated: false }) as never);
    expect(res.status).toBe(200);
    expect(buildCustomWriter).toHaveBeenCalledWith("u1", "My Uncle", "Fishing stories");
    expect(buildWriterProfile).not.toHaveBeenCalled();
  });
});
