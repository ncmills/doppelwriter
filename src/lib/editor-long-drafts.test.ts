// Long drafts: the three AI routes allow 300 seconds, and an edit cut off by max_tokens
// ends with a plain notice after a blank line, so the visitor sees the text is unfinished.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const stream = vi.fn();

vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create: vi.fn(), stream: (...a: unknown[]) => stream(...a) };
  },
}));
vi.mock("./models", () => ({ CLAUDE_MODEL: "model-under-test", getAnthropicClient: () => ({}) }));
// The daily AI limit reserves in the database first: the fake says there is room.
vi.mock("./db", () => ({ sql: () => async () => [{ day: "2026-12-28" }] }));
vi.mock("./voice-prompt", () => ({ getVoiceSystemPrompt: async () => "SYSTEM" }));

const NOTE =
  "[This draft is too long to edit in one go. The text above is unfinished. Try it in two parts.]";

beforeEach(() => {
  stream.mockReset();
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

function fakeStream(texts: string[], stopReason: string) {
  const events = texts.map((t) => ({ type: "content_block_delta", delta: { type: "text_delta", text: t } }));
  return {
    async *[Symbol.asyncIterator]() { for (const e of events) yield e; },
    finalMessage: async () => ({ stop_reason: stopReason, usage: { input_tokens: 1, output_tokens: 2 } }),
  };
}

async function collect(gen: AsyncGenerator<string>): Promise<string[]> {
  const out: string[] = [];
  for await (const chunk of gen) out.push(chunk);
  return out;
}

describe("route time budget", () => {
  for (const file of [
    "src/app/api/editor/route.ts",
    "src/app/api/editor/revise/route.ts",
    "src/app/api/generate/route.ts",
  ]) {
    it(`${file} sets maxDuration = 300`, () => {
      expect(readFileSync(resolve(process.cwd(), file), "utf8")).toMatch(/^export const maxDuration = 300;$/m);
    });
  }
});

describe("editDraft and reviseDraft end notice", () => {
  it("editDraft: a max_tokens stop yields the notice last, after a blank line", async () => {
    stream.mockReturnValue(fakeStream(["Hello ", "world"], "max_tokens"));
    const { editDraft } = await import("./editor");
    const chunks = await collect(editDraft("some draft", 1));
    expect(chunks.join("")).toBe("Hello world\n\n" + NOTE);
    expect(chunks[chunks.length - 1]).toBe("\n\n" + NOTE);
  });

  it("reviseDraft: a max_tokens stop yields the notice last, after a blank line", async () => {
    stream.mockReturnValue(fakeStream(["Hello ", "world"], "max_tokens"));
    const { reviseDraft } = await import("./editor");
    const chunks = await collect(reviseDraft("orig", "current", "feedback", 1));
    expect(chunks.join("")).toBe("Hello world\n\n" + NOTE);
    expect(chunks[chunks.length - 1]).toBe("\n\n" + NOTE);
  });

  it("editDraft: a normal end_turn stop adds no notice", async () => {
    stream.mockReturnValue(fakeStream(["Hello ", "world"], "end_turn"));
    const { editDraft } = await import("./editor");
    const text = (await collect(editDraft("some draft", 1))).join("");
    expect(text).toBe("Hello world");
    expect(text).not.toContain("too long to edit");
  });

  it("reviseDraft: a normal end_turn stop adds no notice", async () => {
    stream.mockReturnValue(fakeStream(["Hello ", "world"], "end_turn"));
    const { reviseDraft } = await import("./editor");
    const text = (await collect(reviseDraft("orig", "current", "feedback", 1))).join("");
    expect(text).toBe("Hello world");
    expect(text).not.toContain("too long to edit");
  });
});
