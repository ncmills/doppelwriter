// Launch audit item 20: /api/share stored client HTML as-is and /s/[id] rendered it
// raw. The sanitizer must run at write and at render.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { sanitizeShareHtml } from "./sanitize-share";

const EVIL = [
  '<script>alert(1)</script>',
  '<img src=x onerror="alert(2)">',
  '<a href="javascript:alert(3)">x</a>',
  '<svg onload="alert(4)"></svg>',
  '<iframe src="https://evil.test"></iframe>',
  '<p style="background:url(javascript:alert(5))">s</p>',
].join("");

function inert(html: string) {
  expect(html).not.toMatch(/<script|onerror|onload|javascript:|<svg|<iframe|<img|style=/i);
}

describe("sanitizeShareHtml", () => {
  it("makes script, handlers, javascript: URLs, svg, iframe and style inert", () => {
    inert(sanitizeShareHtml(EVIL));
  });
  it("keeps the formatting RichEditor produces", () => {
    const ok = '<p><b>bold</b> <em>it</em> <a href="https://x.com/a">link</a></p><ul><li>one</li></ul>';
    const out = sanitizeShareHtml(ok);
    expect(out).toContain("<b>bold</b>");
    expect(out).toContain("<em>it</em>");
    expect(out).toContain('<a href="https://x.com/a">link</a>');
    expect(out).toContain("<ul><li>one</li></ul>");
  });
});

describe("/api/share write path", () => {
  it("stores sanitized HTML, not the raw payload", async () => {
    const stored: unknown[] = [];
    vi.doMock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1" } }) }));
    vi.doMock("@/lib/track", () => ({ trackServerEvent: vi.fn() }));
    vi.doMock("@/lib/db", () => ({
      sql: () => async (_s: TemplateStringsArray, ...v: unknown[]) => { stored.push(...v); return []; },
    }));
    const { POST } = await import("@/app/api/share/route");
    const req = new Request("https://doppelwriter.com/api/share", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content: "<p>hi</p>" + EVIL }),
    });
    const res = await POST(req as never);
    expect(res.status).toBe(200);
    const content = String(stored[2]);
    expect(content).toContain("<p>hi</p>");
    inert(content);
  });
});

describe("/s/[id] render path", () => {
  it("sanitizes stored content before dangerouslySetInnerHTML", () => {
    const src = readFileSync("src/app/s/[id]/page.tsx", "utf8");
    const uses = src.match(/__html:\s*([^}]+)\}/g) ?? [];
    expect(uses.length).toBeGreaterThan(0);
    for (const u of uses) expect(u).toMatch(/sanitizeShareHtml\(/);
  });
});
