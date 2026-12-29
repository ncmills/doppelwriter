// DRV SWEEP-1121-2045: a test-flagged /api/analyze request gets a canned stub and
// never reaches Anthropic, the rate limiter, or the database; a normal request
// still calls Anthropic exactly as before.
import { beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.fn();
const allowAnon = vi.fn();
const dbCalls = vi.fn();

vi.mock("@/lib/models", () => ({
  CLAUDE_MODEL: "m",
  CLAUDE_MODEL_LIGHT: "m",
  getAnthropicClient: () => ({ messages: { create } }),
}));
vi.mock("@/lib/anon-rate-limit", () => ({
  allowAnon: (...a: unknown[]) => allowAnon(...a),
  RateLimitUnavailable: class extends Error {},
}));
vi.mock("@/lib/db", () => ({
  sql: () => {
    dbCalls();
    // The daily AI limit reserves in the database first: the fake says there is room.
    return async (strings: TemplateStringsArray) =>
      strings.join("?").includes("INSERT INTO ai_spend_daily") ? [{ day: "2026-12-28" }] : [];
  },
}));
vi.mock("@/lib/track", () => ({ trackServerEvent: vi.fn() }));

const SECRET = "s3cret";
const TEXT = "The quick brown fox jumps over the lazy dog. ".repeat(5);

function post(headers: Record<string, string> = {}, text = TEXT) {
  return new Request("https://doppelwriter.com/api/analyze", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ text }),
  });
}

beforeEach(() => {
  vi.resetModules();
  create.mockReset();
  allowAnon.mockReset();
  dbCalls.mockReset();
  allowAnon.mockResolvedValue({ allowed: true, hourly: 1, daily: 1 });
  create.mockResolvedValue({ content: [{ type: "text", text: '{"tone":{"primary":"x"}}' }] });
  process.env.SIGNAL_TEST_SECRET = SECRET;
});

describe("analyze test gate", () => {
  it("normal request calls Anthropic and the rate limiter", async () => {
    const { POST } = await import("./route");
    const res = await POST(post() as never);
    expect(res.status).toBe(200);
    expect(create).toHaveBeenCalledTimes(1);
    expect(allowAnon).toHaveBeenCalledTimes(1);
  });

  it("test-flagged request returns a stub, no Anthropic, no db, no limiter", async () => {
    const { POST } = await import("./route");
    const res = await POST(post({ "x-sn-test-run": SECRET }) as never);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.stub).toBe(true);
    expect(body.tone?.primary).toBeTruthy();
    expect(body.shareUrl).toBeUndefined();
    expect(create).not.toHaveBeenCalled();
    expect(dbCalls).not.toHaveBeenCalled();
    expect(allowAnon).not.toHaveBeenCalled();
  });

  it("test-flagged request still gets normal validation errors", async () => {
    const { POST } = await import("./route");
    const res = await POST(post({ "x-sn-test-run": SECRET }, "short") as never);
    expect(res.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it("wrong header value is not test-flagged", async () => {
    const { POST } = await import("./route");
    await POST(post({ "x-sn-test-run": "nope" }) as never);
    expect(create).toHaveBeenCalledTimes(1);
  });
});

describe("analyze global daily cap (route)", () => {
  it("under cap: Anthropic called once and a global row written", async () => {
    const calls: unknown[][] = [];
    vi.doMock("@/lib/analyze-daily-cap", () => ({
      allowGlobalAnalyze: async (...a: unknown[]) => { calls.push(a); return true; },
    }));
    const { POST } = await import("./route");
    const res = await POST(post() as never);
    expect(res.status).toBe(200);
    expect(create).toHaveBeenCalledTimes(1);
    expect(calls).toHaveLength(1);
    vi.doUnmock("@/lib/analyze-daily-cap");
  });

  it("at cap: 503 and Anthropic NOT called", async () => {
    vi.doMock("@/lib/analyze-daily-cap", () => ({ allowGlobalAnalyze: async () => false }));
    const { POST } = await import("./route");
    const res = await POST(post() as never);
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe("Daily limit reached. Try again tomorrow.");
    expect(create).not.toHaveBeenCalled();
    vi.doUnmock("@/lib/analyze-daily-cap");
  });

  it("test-flagged: stub, global cap never consulted", async () => {
    const cap = vi.fn(async () => true);
    vi.doMock("@/lib/analyze-daily-cap", () => ({ allowGlobalAnalyze: cap }));
    const { POST } = await import("./route");
    const res = await POST(post({ "x-sn-test-run": SECRET }) as never);
    expect((await res.json()).stub).toBe(true);
    expect(cap).not.toHaveBeenCalled();
    vi.doUnmock("@/lib/analyze-daily-cap");
  });
});

describe("analyze: first block not text (route)", () => {
  it("a leading thinking block does not fail the request; the text block is parsed", async () => {
    create.mockResolvedValueOnce({
      content: [
        { type: "thinking", thinking: "let me think", signature: "x" },
        { type: "text", text: '{"tone":{"primary":"wry"}}' },
      ],
    });
    const { POST } = await import("./route");
    const res = await POST(post() as never);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.tone.primary).toBe("wry");
  });

  it("no text block at all returns 500 with the same error body", async () => {
    create.mockResolvedValueOnce({ content: [{ type: "thinking", thinking: "x", signature: "x" }] });
    const { POST } = await import("./route");
    const res = await POST(post() as never);
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe("Unexpected response from AI.");
  });
});

describe("RF1208J: model returns no text block", () => {
  it("sends thinking disabled to the model", async () => {
    const { POST } = await import("./route");
    await POST(post() as never);
    expect(create.mock.calls[0][0]).toMatchObject({ thinking: { type: "disabled" } });
    expect(create.mock.calls[0][0].max_tokens).toBeGreaterThanOrEqual(2048);
  });
  it("max_tokens + only a thinking block -> 503 retry message (not a silent 500) and a warning", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    create.mockResolvedValue({ stop_reason: "max_tokens", content: [{ type: "thinking", thinking: "..." }], usage: { input_tokens: 1, output_tokens: 1024 } });
    const { POST } = await import("./route");
    const res = await POST(post() as never);
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/try again/i);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("stop_reason=max_tokens"));
    warn.mockRestore();
  });
  it("no text block, other stop reason -> 500", async () => {
    create.mockResolvedValue({ stop_reason: "end_turn", content: [], usage: {} });
    const { POST } = await import("./route");
    expect((await POST(post() as never)).status).toBe(500);
  });
});
