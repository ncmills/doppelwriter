// No component test harness exists (vitest env=node, include src/**/*.test.ts), so this is a
// SOURCE-LEVEL check of Workspace.tsx: a non-OK response must be handled before the stream
// reader runs, must surface data.error via setError, and must never reach setOutput/trackResultShown.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync(new URL("./Workspace.tsx", import.meta.url), "utf8");
const handle = src.slice(src.indexOf("const handleStream"), src.indexOf("}, []);", src.indexOf("const handleStream")));

describe("Workspace handleStream non-OK path", () => {
  const okIdx = handle.indexOf("if (!res.ok)");
  const readerIdx = handle.indexOf("res.body?.getReader()");
  it("has an !res.ok branch before the stream reader", () => {
    expect(okIdx).toBeGreaterThan(-1);
    expect(readerIdx).toBeGreaterThan(okIdx);
  });
  it("the branch shows data.error and returns without touching the draft or analytics", () => {
    const block = handle.slice(okIdx, readerIdx);
    expect(block).toMatch(/data\.error/);
    expect(block).toMatch(/setError\(/);
    expect(block).toMatch(/return "";/);
    expect(block).not.toMatch(/setOutput|trackResultShown/);
  });
  it("word-count inputs carry the server bounds", () => {
    const inputs = src.match(/<input type="number"[^>]*value=\{wordCount\}/g) ?? [];
    expect(inputs).toHaveLength(2);
    for (const i of inputs) expect(i).toMatch(/min=\{WORD_COUNT_MIN\} max=\{WORD_COUNT_MAX\} step=\{1\}/);
  });
});
