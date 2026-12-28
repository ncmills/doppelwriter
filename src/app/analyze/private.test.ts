// DW-01 (fix 2): signed out, no analyzer page or share picture shows a pasted
// text or a result. Checked with an OLD row (saved before DW-01, text kept) and
// a NEW row (saved without the text). Every analyzer page is noindex.
import { readFileSync, existsSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const PASTED = "My private letter to my sister about the house we grew up in";
const RESULT_WORDS = ["OLD RESULT DESCRIPTION", "NEW RESULT DESCRIPTION", "Jane Austen", "sister"];

const result = (description: string) => ({
  tone: { primary: "warm", secondary: "plain", formality: 4 },
  vocabulary: { level: "moderate", uniqueWordRatio: 0.5, signatureWords: ["sister"] },
  sentenceLength: { average: 12, shortest: 3, longest: 30, variation: "high" },
  structure: {
    avgParagraphLength: "short",
    usesFragments: false,
    listHeavy: false,
    preferredTransitions: ["also"],
  },
  personality: { description, strengths: ["s"], quirks: ["q"] },
  similarTo: ["Jane Austen"],
});

const rows: Record<string, unknown>[] = [
  // Old row: saved by the code before DW-01, with the pasted text kept.
  { slug: "abcd1234", input_preview: PASTED, result: result("OLD RESULT DESCRIPTION") },
  // New row: saved without the pasted text.
  { slug: "efgh5678", input_preview: "", result: result("NEW RESULT DESCRIPTION") },
];

vi.mock("@/lib/db", () => ({
  sql: () => async (_strings: TemplateStringsArray, ...values: unknown[]) =>
    rows.filter((r) => r.slug === values[0]),
}));
vi.mock("@/components/SiteFooter", () => ({ SiteFooter: () => null }));

// Collect the text a React tree would show (children only, no attributes).
function textOf(node: unknown): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join(" ");
  if (typeof node === "object" && "props" in node) {
    return textOf((node as { props: { children?: unknown } }).props.children);
  }
  return "";
}

const captured: unknown[] = [];
vi.mock("next/og", () => ({
  ImageResponse: class {
    constructor(element: unknown) {
      captured.push(element);
    }
  },
}));

beforeEach(() => {
  vi.resetModules();
  captured.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ arrayBuffer: async () => new ArrayBuffer(8) })),
  );
});

describe.each(["abcd1234", "efgh5678"])("signed out, result %s", (slug) => {
  it("the page shows only 'This result is private'", async () => {
    const page = await import("./[slug]/page");
    const tree = await page.default({ params: Promise.resolve({ slug }) });
    const text = textOf(tree);
    expect(text).toContain("This result is private");
    expect(text).not.toContain(PASTED.slice(0, 20));
    for (const word of RESULT_WORDS) expect(text).not.toContain(word);
  });

  it("the page metadata is private and noindex", async () => {
    const page = await import("./[slug]/page");
    const meta = await page.generateMetadata({ params: Promise.resolve({ slug }) });
    expect(meta.robots).toEqual({ index: false, follow: false });
    const flat = JSON.stringify(meta);
    expect(flat).not.toContain(PASTED.slice(0, 20));
    for (const word of RESULT_WORDS) expect(flat).not.toContain(word);
  });

  it("the share picture is the default card", async () => {
    const og = await import("./[slug]/opengraph-image");
    await og.default({ params: Promise.resolve({ slug }) });
    expect(captured).toHaveLength(1);
    const text = textOf(captured[0]);
    expect(text).not.toContain(PASTED.slice(0, 20));
    for (const word of RESULT_WORDS) expect(text).not.toContain(word);
  });
});

describe("unknown result address", () => {
  it("the page is not found", async () => {
    const page = await import("./[slug]/page");
    await expect(
      page.default({ params: Promise.resolve({ slug: "nope0000" }) }),
    ).rejects.toThrow();
  });
});

describe("no publish or take-down route exists", () => {
  it("src/app/api/analyze/publish is gone", () => {
    expect(existsSync("src/app/api/analyze/publish/route.ts")).toBe(false);
  });

  it("the analyzer route still returns no link", () => {
    const src = readFileSync("src/app/api/analyze/route.ts", "utf8");
    expect(src).not.toMatch(/shareUrl:\s*`\/analyze\//);
  });
});
