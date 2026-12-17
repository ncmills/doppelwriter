import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { WRITER_PROFILE_COUNT } from "@/lib/writer-data";
import { windowIndices, windowLabel } from "@/lib/carousel-window";
import { displayName } from "@/lib/writer-display";

const root = path.resolve(__dirname, "..", "..");

describe("writer profile count", () => {
  it("equals the number of curated writer entries in writer-data.ts", () => {
    const src = readFileSync(path.join(root, "src/lib/writer-data.ts"), "utf8");
    const entries = src.split("\n").filter((l) => /^  \{ name: /.test(l)).length;
    expect(WRITER_PROFILE_COUNT).toBe(entries);
    expect(WRITER_PROFILE_COUNT).toBe(129);
  });
});

describe("possessive category heading", () => {
  it("uses a JSX-escaped apostrophe in the Other {category} Voices heading", () => {
    const src = readFileSync(path.join(root, "src/app/write-like/[slug]/page.tsx"), "utf8");
    expect(src).toContain("Other {categoryLabel}&apos; Voices</h2>");
    expect(src).not.toContain("Other {categoryLabel} Voices</h2>");
  });
});

describe("carousel window label", () => {
  it("labels a straight page", () => {
    expect(windowLabel(0, 4, 9)).toBe("1–4");
    expect(windowIndices(0, 4, 9)).toEqual([0, 1, 2, 3]);
  });
  it("labels the wrapped last page as 9–9, 1–3", () => {
    expect(windowIndices(8, 4, 9)).toEqual([8, 0, 1, 2]);
    expect(windowLabel(8, 4, 9)).toBe("9–9, 1–3");
  });
});

describe("display name", () => {
  it("shows Brené Brown while the data name stays Brene Brown", () => {
    expect(displayName("Brene Brown")).toBe("Brené Brown");
    expect(displayName("Ernest Hemingway")).toBe("Ernest Hemingway");
  });
});
