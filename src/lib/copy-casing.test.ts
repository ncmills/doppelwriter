import { describe, it, expect } from "vitest";
import fs from "fs";
import { inlineTitle } from "./inline-title";

const read = (f: string) => fs.readFileSync(f, "utf8");

describe("inlineTitle keeps brand casing inside sentences (Duet retest 1218)", () => {
  it("lowercases ordinary words and keeps LinkedIn", () => {
    expect(inlineTitle("LinkedIn Post")).toBe("LinkedIn post");
    expect(inlineTitle("Wedding Speech")).toBe("wedding speech");
    expect(inlineTitle("linkedin summary")).toBe("LinkedIn summary");
  });
});

describe("guards: the classes cannot come back", () => {
  it("use-case titles are not lowercased with a bare toLowerCase in the write page", () => {
    expect(read("src/app/write/[slug]/page.tsx")).not.toMatch(/uc\.title\.toLowerCase\(\)/);
  });
  it("the /for page title does not repeat the brand (the layout template adds it)", () => {
    const src = read("src/app/for/page.tsx");
    expect(src).not.toMatch(/title: "DoppelWriter /);
    expect(src).not.toMatch(/title: "DoppelWriter For/);
  });
});
