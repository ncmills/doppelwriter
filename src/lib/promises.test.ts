// Proofs for the feature promises registered in src/lib/promises.json.
// scripts/guard-promises.ts requires every row's test_name to exist here.
// Rows named "UNPROVEN: ..." are policy statements that code cannot prove;
// they are it.todo on purpose so they show as todo, never as green.
import fs from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const read = (p: string) => fs.readFileSync(p, "utf8");

const state = { session: { user: { id: "u1" } } as { user: { id: string } } | null, calls: [] as { q: string; v: unknown[] }[], rows: [{ id: 5 }] as unknown[] };
vi.mock("@/lib/auth", () => ({ auth: async () => state.session }));
vi.mock("@/lib/db", () => ({
  sql: () => async (s: TemplateStringsArray, ...v: unknown[]) => {
    state.calls.push({ q: s.join("?").replace(/\s+/g, " ").trim(), v });
    return state.rows;
  },
}));

describe("promises", () => {
  beforeEach(() => {
    state.session = { user: { id: "u1" } };
    state.calls = [];
    state.rows = [{ id: 5 }];
  });

  it("draft DELETE handler deletes only the caller's row", async () => {
    const { DELETE } = await import("@/app/api/drafts/[id]/route");
    const res = await DELETE({} as never, { params: Promise.resolve({ id: "5" }) });
    expect(res.status).toBe(200);
    expect(state.calls[0].q).toMatch(/^DELETE FROM drafts WHERE id = \? AND user_id = \?/);
    expect(state.calls[0].v).toEqual([5, "u1"]);
    state.session = null;
    expect((await DELETE({} as never, { params: Promise.resolve({ id: "5" }) })).status).toBe(401);
  });

  it("drafts are scoped to the signed-in user", () => {
    expect(read("src/app/api/drafts/route.ts")).toMatch(/WHERE d\.user_id = \$\{session\.user\.id\}/);
    expect(read("src/app/api/drafts/[id]/route.ts")).toMatch(/user_id = \$\{session\.user\.id\}/);
  });

  it("signup route takes no payment details", () => {
    const src = read("src/app/api/auth/signup/route.ts");
    expect(src).not.toMatch(/stripe|card|payment/i);
  });

  it("analyze route does not require a session", () => {
    const src = read("src/app/api/analyze/route.ts");
    expect(src).not.toMatch(/\bauth\(\)/);
    expect(src).toMatch(/allowAnon/);
  });

  it("writer builder reads web search results, else the model's own knowledge", () => {
    // Web search is the first path; with no search key, or no results, fetchRealContent falls
    // back to synthesizeFromKnowledge (model memory). So the copy must not say "published work".
    const src = read("src/lib/writer-builder.ts");
    expect(src).toContain("https://api.tavily.com/search");
    expect(src).toMatch(/fetchRealContent\(writerName\)/);
    expect(src).toMatch(/if \(!process\.env\.TAVILY_API_KEY\) \{\s*return \{ content: await synthesizeFromKnowledge\(writerName\), fromWeb: false \}/);
    expect(src).toMatch(/if \(texts\.length > 0\)[\s\S]*?return \{ content: await synthesizeFromKnowledge\(writerName\), fromWeb: false \}/);
    for (const f of ["src/app/page.tsx", "src/app/write-like/[slug]/page.tsx"]) {
      expect(read(f)).not.toMatch(/published work/);
    }
    expect(read("src/app/page.tsx")).toContain("from what is publicly known of their writing");
  });

  it("users can delete their own drafts, samples and favorites in-app", () => {
    for (const f of ["src/app/api/drafts/[id]/route.ts", "src/app/api/samples/route.ts", "src/app/api/favorites/route.ts"]) {
      expect(read(f)).toMatch(/export (async function|const) DELETE/);
    }
  });

  it("profile build purges raw writing samples", () => {
    expect(read("src/lib/style-analyzer.ts")).toMatch(/DELETE FROM writing_samples WHERE user_id = \$\{userId\}/);
  });

  it("profile build deletes raw samples and keeps two quoted passages and phrases", () => {
    const src = read("src/lib/style-analyzer.ts");
    // samples are deleted only after every profile generated
    expect(src.indexOf("await generateProfile(id)")).toBeGreaterThan(-1);
    expect(src.indexOf("DELETE FROM writing_samples WHERE user_id")).toBeGreaterThan(src.indexOf("await generateProfile(id)"));
    // but the profile stores verbatim passages and exact phrases from the samples
    expect(src).toMatch(/select the 2 passages/);
    expect(src).toMatch(/exemplar_passages = \$\{JSON\.stringify\(exemplars\)\}/);
    expect(src).toMatch(/"characteristic_phrases": \["exact phrases/);
    const privacy = read("src/app/privacy/page.tsx");
    expect(privacy).toContain("two short passages quoted from your samples");
    expect(privacy).not.toMatch(/do not retain your original writing samples|not a copy of your words/);
  });

  it("gmail import deletes raw emails after the profile rebuild", () => {
    const src = read("src/lib/gmail-sync.ts");
    expect(src).toMatch(/await ingestText\(/); // emails are written to writing_samples first
    const regen = src.indexOf("await generateProfile(profile.id)");
    expect(regen).toBeGreaterThan(-1);
    expect(src.indexOf("DELETE FROM writing_samples WHERE user_id = ${userId}")).toBeGreaterThan(regen);
    for (const f of ["src/app/privacy/page.tsx", "src/app/create/personal/page.tsx"]) {
      expect(read(f)).not.toMatch(/never stored|never store the raw/);
    }
  });

  it("cancel goes through the Stripe billing portal", () => {
    expect(read("src/app/settings/page.tsx")).toContain("/api/stripe/portal");
    expect(fs.existsSync("src/app/api/stripe/portal/route.ts")).toBe(true);
  });

  it("account deletion contact address is the same everywhere", () => {
    const addr = "enterprise@doppelwriter.com";
    for (const f of ["src/app/privacy/page.tsx", "src/app/terms/page.tsx", "src/app/page.tsx", "src/app/how-it-works/page.tsx", "src/lib/blog-posts.ts"]) expect(read(f)).toContain(addr);
    // there is no in-app account or profile delete (only drafts, samples, favorites); the copy must not claim one
    const routes = ["src/app/api/profiles/route.ts", "src/app/api/account/route.ts", "src/app/api/user/route.ts"];
    for (const f of routes) if (fs.existsSync(f)) expect(read(f)).not.toMatch(/export (async function|const) DELETE/);
    for (const f of ["src/app/page.tsx", "src/app/how-it-works/page.tsx", "src/lib/blog-posts.ts"]) {
      expect(read(f)).not.toMatch(/from your (account )?settings|delete (all )?your data at any time/i);
    }
  });

  it.todo("UNPROVEN: we don't use your content to train models");
  it.todo("UNPROVEN: we don't sell or share data");
  it.todo("UNPROVEN: we don't claim IP over input or output");
  it.todo("UNPROVEN: account and data deletion by email is a manual process");
  it.todo("UNPROVEN: uploaded samples are encrypted");
});
