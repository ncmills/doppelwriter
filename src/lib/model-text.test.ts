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
