import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// This route falls back to user-session auth when the request isn't a valid cron call
// (no Bearer CRON_SECRET match), so a no-session auth() resolving to null is the real
// path to 401 here — not a throw.
vi.mock("@/lib/auth", () => ({
  auth: vi.fn(async () => null),
}));
vi.mock("@/lib/style-analyzer", () => ({
  generateProfile: vi.fn(async () => {
    throw new Error("generateProfile must not be touched on the 401 path");
  }),
}));
vi.mock("@/lib/heartbeat", () => ({
  heartbeat: vi.fn(async () => {}),
}));

describe("GET /api/profiles/auto-improve — cron auth", () => {
  const ORIGINAL_ENV = process.env.CRON_SECRET;
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    process.env.CRON_SECRET = "dummy-test-secret";
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    process.env.CRON_SECRET = ORIGINAL_ENV;
    logSpy.mockRestore();
    vi.resetModules();
  });

  it("returns 401 with no authorization header and logs exactly one [cron] line", async () => {
    const { GET } = await import("./route");
    const req = new Request("https://example.com/api/profiles/auto-improve", { method: "GET" });

    const res = await GET(req as never);

    expect(res.status).toBe(401);
    expect(logSpy).toHaveBeenCalledTimes(1);
    const line = logSpy.mock.calls[0][0] as string;
    expect(line).toMatch(/^\[cron\] profiles\/auto-improve status=401 ms=\d+$/);
  });
});

describe("auto-improve refresh query text", () => {
  const source = readFileSync(join(__dirname, "route.ts"), "utf8");
  const query = source.slice(source.indexOf("FROM style_profiles sp"), source.indexOf("LIMIT 10"));

  it("skips curated profiles", () => {
    expect(query).toContain("sp.is_curated IS NOT TRUE");
  });

  it("counts only corrections made by the profile owner", () => {
    expect(query).toContain("vc.user_id = sp.user_id");
  });
});
