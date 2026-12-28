// DW-02 (walkthrough 2026-12-27): the homepage demo stops at max_tokens with no
// notice. When the model is cut off, the stream must end with a plain preview
// line. A finished piece gets no extra line.
import { beforeEach, describe, expect, it, vi } from "vitest";

const stopReason = vi.hoisted(() => ({ value: "end_turn" as string }));

vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = {
      stream: () => ({
        async *[Symbol.asyncIterator]() {
          yield { type: "content_block_delta", delta: { type: "text_delta", text: "The letter begins" } };
        },
        finalMessage: async () => ({ stop_reason: stopReason.value, usage: {} }),
      }),
    };
  },
}));
vi.mock("@/lib/db", () => ({
  sql: () => async () => [
    { system_prompt: "You are a test writer.", profile_json: null, exemplar_passages: null, voice_overrides: null },
  ],
}));
vi.mock("@/lib/anon-rate-limit", () => ({
  allowAnon: vi.fn(async () => ({ allowed: true, hourly: 1, daily: 1 })),
  RateLimitUnavailable: class extends Error {},
}));
vi.mock("@/lib/ai-spend", () => ({
  CEILING_MESSAGE: "Free demo is paused for today. Try again tomorrow.",
  costUsd: () => 0,
  isOverCeiling: () => false,
  recordSpend: async () => {},
  spentTodayUsd: async () => 0,
}));
vi.mock("@/lib/llm-usage-log", () => ({ logLlmUsage: vi.fn() }));

beforeEach(() => {
  vi.resetModules();
});

function request() {
  return new Request("https://doppelwriter.com/api/demo", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ brief: "Write a cover letter." }),
  });
}

async function readAll(res: Response) {
  return await res.text();
}

describe("demo output is finished, or says it is a preview", () => {
  it("adds a plain preview line when the model was cut off", async () => {
    stopReason.value = "max_tokens";
    const { POST } = await import("./route");
    const body = await readAll((await POST(request() as never)) as Response);
    expect(body.startsWith("The letter begins")).toBe(true);
    expect(body).toContain("Preview: this is the first part.");
    expect(body).toContain("Create an account");
  });

  it("adds nothing when the piece finished", async () => {
    stopReason.value = "end_turn";
    const { POST } = await import("./route");
    const body = await readAll((await POST(request() as never)) as Response);
    expect(body).toBe("The letter begins");
  });
});
