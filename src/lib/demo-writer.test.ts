import { describe, it, expect } from "vitest";
import { DEMO_WRITERS, DEFAULT_DEMO_WRITER, resolveDemoWriter } from "./demo-writer";

describe("resolveDemoWriter", () => {
  it("returns an allowlisted writer as given", () => {
    for (const w of DEMO_WRITERS) expect(resolveDemoWriter(w)).toBe(w);
  });
  it("falls back to the default for anything else", () => {
    expect(resolveDemoWriter(undefined)).toBe(DEFAULT_DEMO_WRITER);
    expect(resolveDemoWriter(42)).toBe(DEFAULT_DEMO_WRITER);
    expect(resolveDemoWriter("Carl Sagan")).toBe(DEFAULT_DEMO_WRITER);
    expect(resolveDemoWriter("Ernest Hemingway; DROP TABLE")).toBe(DEFAULT_DEMO_WRITER);
  });
  it("default is Hemingway, the writer the page was built around", () => {
    expect(DEFAULT_DEMO_WRITER).toBe("Ernest Hemingway");
  });
});
