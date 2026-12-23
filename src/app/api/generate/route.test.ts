// Route-level wiring proof: /api/generate and /api/editor must reject bad options with 400
// BEFORE verifyProfileAccess or any model call. Deleting the validate* call turns these red.
import { beforeEach, describe, expect, it, vi } from "vitest";

const verifyProfileAccess = vi.fn();
const generateDraft = vi.fn();
const editDraft = vi.fn();

vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1" } }) }));
vi.mock("@/lib/usage", () => ({
  checkRateLimit: async () => ({ allowed: true }),
  checkUsage: async () => ({ allowed: true, throttled: false }),
  logUsage: vi.fn(),
  verifyProfileAccess: (...a: unknown[]) => verifyProfileAccess(...a),
}));
vi.mock("@/lib/track", () => ({ trackServerEvent: vi.fn(), trackFirstGenerationOnce: vi.fn() }));
vi.mock("@/lib/generator", () => ({ generateDraft: (...a: unknown[]) => generateDraft(...a) }));
vi.mock("@/lib/editor", () => ({ editDraft: (...a: unknown[]) => editDraft(...a) }));

function post(url: string, body: Record<string, unknown>) {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetModules();
  verifyProfileAccess.mockReset();
  generateDraft.mockReset();
  editDraft.mockReset();
  verifyProfileAccess.mockResolvedValue(true);
});

describe("POST /api/generate validation wiring", () => {
  it.each([20, 6000, 50.5])("wordCount %s -> 400, no profile check, no model call", async (wordCount) => {
    const { POST } = await import("./route");
    const res = await POST(post("https://x/api/generate", { brief: "b", profileId: 1, wordCount }) as never);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/wordCount/);
    expect(verifyProfileAccess).not.toHaveBeenCalled();
    expect(generateDraft).not.toHaveBeenCalled();
  });
});

describe("POST /api/generate and /api/editor text-only input", () => {
  it.each([[5], [{ length: 1 }], [["a"]]])("brief %j (not text) -> 400, no profile check, no model call", async (brief) => {
    const { POST } = await import("./route");
    const res = await POST(post("https://x/api/generate", { brief, profileId: 1 }) as never);
    expect(res.status).toBe(400);
    expect(verifyProfileAccess).not.toHaveBeenCalled();
    expect(generateDraft).not.toHaveBeenCalled();
  });
  it.each([[5], [{ length: 1 }], [["a"]]])("draft %j (not text) -> 400, no profile check, no model call", async (draft) => {
    const { POST } = await import("../editor/route");
    const res = await POST(post("https://x/api/editor", { draft, profileId: 1 }) as never);
    expect(res.status).toBe(400);
    expect(verifyProfileAccess).not.toHaveBeenCalled();
    expect(editDraft).not.toHaveBeenCalled();
  });
});

describe("POST /api/editor validation wiring", () => {
  it("instructions over the cap -> 400, no profile check, no model call", async () => {
    const { POST } = await import("../editor/route");
    const res = await POST(post("https://x/api/editor", { draft: "d", profileId: 1, instructions: "x".repeat(5001) }) as never);
    expect(res.status).toBe(400);
    expect(verifyProfileAccess).not.toHaveBeenCalled();
    expect(editDraft).not.toHaveBeenCalled();
  });
});
