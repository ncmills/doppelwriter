// Owner order 25 Dec: the app does no encryption of its own, so no page may say it does.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : /\.(tsx?|mdx?)$/.test(p) && !/\.test\./.test(p) ? [p] : [];
  });

describe("encryption claim", () => {
  it("no page says content is encrypted", () => {
    const hits = [...walk("src"), ...walk("content")].filter((f) =>
      /\b(are|is) encrypted\b/i.test(fs.readFileSync(f, "utf8")),
    );
    expect(hits).toEqual([]);
  });
});
