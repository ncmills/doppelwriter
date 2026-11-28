// LAUNCH-FIX doppelwriter #20 (stored XSS): /api/share stored client HTML as-is and
// /s/[id] rendered it with dangerouslySetInnerHTML. Both the write path and the
// render path must strip script tags and event-handler attributes.
import { describe, expect, it, vi, beforeEach } from "vitest";

process.env.DATABASE_URL = "postgres://user:pass@localhost:5432/dummy";

const PAYLOAD =
  '<p>Hello <b>world</b></p><script>alert(1)</script><img src=x onerror="alert(2)"><a href="javascript:alert(3)">x</a>';

const inserted: unknown[][] = [];
let stored = PAYLOAD;

vi.mock("@neondatabase/serverless", () => ({
  neon: vi.fn(() => (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join("?");
    if (text.includes("INSERT INTO shared_drafts")) inserted.push(values);
    if (text.includes("FROM shared_drafts"))
      return Promise.resolve([{ content: stored, voice_name: null, created_at: new Date() }]);
    return Promise.resolve([]);
  }),
}));
vi.mock("@/lib/auth", () => ({ auth: vi.fn(async () => ({ user: { id: "u1" } })) }));
vi.mock("@/lib/track", () => ({ trackServerEvent: vi.fn() }));

function assertClean(html: string) {
  expect(html).not.toMatch(/<script/i);
  expect(html).not.toMatch(/onerror/i);
  expect(html).not.toMatch(/javascript:/i);
  expect(html).toContain("<b>world</b>");
}

function findInnerHtml(node: unknown): string | null {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const r = findInnerHtml(n);
      if (r !== null) return r;
    }
    return null;
  }
  const props = (node as { props?: Record<string, unknown> }).props;
  if (!props) return null;
  const d = props.dangerouslySetInnerHTML as { __html: string } | undefined;
  if (d) return d.__html;
  return findInnerHtml(props.children);
}

describe("share HTML sanitizing (#20)", () => {
  beforeEach(() => {
    inserted.length = 0;
    stored = PAYLOAD;
    vi.resetModules();
  });

  it("sanitizeShareHtml strips script, onerror and javascript: links", async () => {
    const { sanitizeShareHtml } = await import("./share-sanitize");
    assertClean(sanitizeShareHtml(PAYLOAD));
  });

  it("POST /api/share stores sanitized HTML (write path)", async () => {
    const { POST } = await import("@/app/api/share/route");
    const req = new Request("http://x/api/share", {
      method: "POST",
      body: JSON.stringify({ content: PAYLOAD }),
    });
    const res = await POST(req as never);
    expect(res.status).toBe(200);
    expect(inserted).toHaveLength(1);
    assertClean(String(inserted[0][2]));
  });

  it("/s/[id] renders sanitized HTML even for a row stored before the fix (render path)", async () => {
    const mod = await import("@/app/s/[id]/page");
    const el = await mod.default({ params: Promise.resolve({ id: "abcd1234" }) });
    const html = findInnerHtml(el);
    expect(html).not.toBeNull();
    assertClean(html as string);
  });
});
