// DW-01 (fix 2): a Voice Analyzer result is saved PRIVATELY. The pasted text is
// not stored and no link or result address is returned. Nothing can be made
// public yet, so there is no publish route at all.
import { beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.fn();
const sqlCalls: unknown[][] = [];

vi.mock("@/lib/models", () => ({
  CLAUDE_MODEL_LIGHT: "m",
  getAnthropicClient: () => ({ messages: { create } }),
}));
vi.mock("@/lib/anon-rate-limit", () => ({
  allowAnon: vi.fn(async () => ({ allowed: true, hourly: 1, daily: 1 })),
  RateLimitUnavailable: class extends Error {},
}));
vi.mock("@/lib/analyze-daily-cap", () => ({
  allowGlobalAnalyze: vi.fn(async () => true),
}));
vi.mock("@/lib/llm-usage-log", () => ({ logLlmUsage: vi.fn() }));
vi.mock("@/lib/track", () => ({ trackServerEvent: vi.fn() }));
vi.mock("@/lib/db", () => ({
  sql: () => (strings: TemplateStringsArray, ...values: unknown[]) => {
    if (strings.join("?").includes("ai_spend_daily")) return Promise.resolve([{ day: "2026-12-28" }]); // room under the daily AI limit
    sqlCalls.push(values);
    return Promise.resolve([]);
  },
}));

const TEXT = "My private letter to my sister about the house we grew up in. ".repeat(3);

beforeEach(() => {
  vi.resetModules();
  sqlCalls.length = 0;
  create.mockReset();
  create.mockResolvedValue({
    content: [{ type: "text", text: '{"tone":{"primary":"warm","secondary":"plain","formality":4}}' }],
    stop_reason: "end_turn",
  });
});

describe("analyze: new results stay private", () => {
  it("does not store the pasted text and returns no link and no result address", async () => {
    const { POST } = await import("./route");
    const res = await POST(
      new Request("https://doppelwriter.com/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: TEXT }),
      }) as never,
    );
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.shareUrl).toBeUndefined();
    expect(body.resultId).toBeUndefined();

    expect(sqlCalls).toHaveLength(1);
    const [, preview] = sqlCalls[0] as [string, string, string];
    expect(preview).toBe("");
    expect(JSON.stringify(sqlCalls)).not.toContain("private letter");
  });
});
