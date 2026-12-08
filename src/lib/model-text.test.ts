// firstTextBlock: reads the first TEXT block, not content[0]. A non-text lead block
// (e.g. thinking) must not hide the text; no text block must return null.
import { describe, expect, it } from "vitest";
import { firstTextBlock } from "./model-text";

describe("firstTextBlock", () => {
  it("returns text when the text block is first", () => {
    expect(firstTextBlock([{ type: "text", text: "hi" }])).toBe("hi");
  });

  it("skips a leading non-text block and returns the first text block", () => {
    expect(
      firstTextBlock([{ type: "thinking", text: "reasoning" }, { type: "text", text: "{\"a\":1}" }])
    ).toBe('{"a":1}');
  });

  it("returns null when there is no text block", () => {
    expect(firstTextBlock([{ type: "tool_use" }])).toBeNull();
  });

  it("returns null for empty, missing or malformed content (fails closed)", () => {
    expect(firstTextBlock([])).toBeNull();
    expect(firstTextBlock(undefined)).toBeNull();
    expect(firstTextBlock(null)).toBeNull();
    expect(firstTextBlock([null, undefined])).toBeNull();
    expect(firstTextBlock([{ type: "text", text: 42 }])).toBeNull();
  });
});

import { NO_THINKING, noTextFailure, warnIfTruncated } from "./model-text";
import { vi } from "vitest";

describe("RF1208J truncation helpers", () => {
  it("NO_THINKING disables thinking", () => {
    expect(NO_THINKING).toEqual({ thinking: { type: "disabled" } });
  });
  it("warnIfTruncated warns only on max_tokens", () => {
    const w = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(warnIfTruncated("r", { stop_reason: "end_turn" })).toBe(false);
    expect(warnIfTruncated("r", undefined)).toBe(false);
    expect(w).not.toHaveBeenCalled();
    expect(warnIfTruncated("/api/x", { stop_reason: "max_tokens" })).toBe(true);
    expect(w).toHaveBeenCalledWith(expect.stringContaining("stop_reason=max_tokens route=/api/x"));
    w.mockRestore();
  });
  it("noTextFailure: max_tokens -> retryable 503, else 500", () => {
    expect(noTextFailure("max_tokens").status).toBe(503);
    expect(noTextFailure("max_tokens").error).toMatch(/try again/i);
    expect(noTextFailure("end_turn").status).toBe(500);
    expect(noTextFailure(null).status).toBe(500);
  });
});
