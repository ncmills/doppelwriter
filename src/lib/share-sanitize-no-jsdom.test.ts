import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { sanitizeShareHtml } from "./share-sanitize";

// 390 gate 2026-11-28: isomorphic-dompurify pulled jsdom into the /s/[id] server bundle and the
// page 500'd on Vercel. The sanitizer must not depend on jsdom.
describe("share sanitizer has no jsdom dependency", () => {
  it("does not import isomorphic-dompurify or jsdom", () => {
    const src = readFileSync(new URL("./share-sanitize.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/from\s+["'](isomorphic-dompurify|jsdom)["']/);
  });
  it("strips handlers and styles on allowed tags too", () => {
    const out = sanitizeShareHtml('<p onclick="x()" style="color:red">hi</p><a href="javascript:alert(1)" style="x">l</a><a href="https://ok.example">ok</a>');
    expect(out).not.toMatch(/onclick|style=|javascript:/i);
    expect(out).toContain('<a href="https://ok.example">ok</a>');
    expect(out).toContain("<p>hi</p>");
  });
});
