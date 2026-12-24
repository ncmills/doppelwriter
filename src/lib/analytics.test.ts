import { describe, it, expect, vi, beforeEach } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// PostHog is mocked so no network call is made and every identify/capture is inspectable.
vi.mock("posthog-js", () => ({
  default: {
    __loaded: true,
    identify: vi.fn(),
    capture: vi.fn(),
    unsetPersonProperties: vi.fn(),
  },
}));

type PosthogMock = {
  __loaded: boolean;
  identify: ReturnType<typeof vi.fn>;
  capture: ReturnType<typeof vi.fn>;
  unsetPersonProperties: ReturnType<typeof vi.fn>;
};

// Fresh module per test so the once-per-page-load flag starts clean.
async function load() {
  vi.resetModules();
  const ph = (await import("posthog-js")).default as unknown as PosthogMock;
  ph.identify.mockClear();
  ph.capture.mockClear();
  ph.unsetPersonProperties.mockClear();
  const mod = await import("./analytics");
  return { ph, mod };
}

// Static scanner: finds identify / trackEvent / capture calls whose arguments carry an
// email or name property (as a key or a shorthand), e.g. `{ email: x }` or `{ name }`.
const CALL_RE = /\b(identifyUser|identify|trackEvent|capture)\s*\(/g;
const LEAK_RE = /(?:^|[{,\s])(email|name)\s*[:,}]/;

function callArguments(source: string, openParenIndex: number): string {
  let depth = 0;
  for (let i = openParenIndex; i < source.length; i++) {
    const ch = source[i];
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth === 0) return source.slice(openParenIndex + 1, i);
    }
  }
  return source.slice(openParenIndex + 1);
}

function findIdentityLeaks(source: string): string[] {
  const leaks: string[] = [];
  for (const match of source.matchAll(CALL_RE)) {
    const openParen = (match.index ?? 0) + match[0].length - 1;
    const args = callArguments(source, openParen);
    if (LEAK_RE.test(args)) leaks.push(`${match[1]}(${args.replace(/\s+/g, " ").trim()})`);
  }
  return leaks;
}

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe("identifyUser", () => {
  it("passes plan and drops email and name and any other key", async () => {
    const { ph, mod } = await load();
    mod.identifyUser("user-1", { email: "person@example.com", name: "Ada Lovelace", plan: "pro", other: 1 });
    expect(ph.identify).toHaveBeenCalledTimes(1);
    const props = ph.identify.mock.calls[0][1];
    expect(Object.keys(props)).toEqual(["plan"]);
    expect(props.plan).toBe("pro");
    const sent = JSON.stringify(ph.identify.mock.calls);
    expect(sent).not.toContain("person@example.com");
    expect(sent).not.toContain("Ada Lovelace");
  });

  it("clears the legacy email and name person properties once per page load", async () => {
    const { ph, mod } = await load();
    mod.identifyUser("user-1", { plan: "free" });
    mod.identifyUser("user-1", { plan: "free" });
    expect(ph.unsetPersonProperties).toHaveBeenCalledTimes(1);
    expect(ph.unsetPersonProperties).toHaveBeenCalledWith(["email", "name"]);
    expect(ph.identify.mock.invocationCallOrder[0]).toBeLessThan(
      ph.unsetPersonProperties.mock.invocationCallOrder[0],
    );
  });
});

describe("typed text never reaches PostHog", () => {
  it("trackEdit and trackGenerate send no voice name", async () => {
    const { ph, mod } = await load();
    mod.trackEdit();
    mod.trackGenerate();
    expect(ph.capture.mock.calls[0][0]).toBe("edit_started");
    expect(ph.capture.mock.calls[0][1]).toBeUndefined();
    expect(ph.capture.mock.calls[1][0]).toBe("generate_started");
    expect(ph.capture.mock.calls[1][1]).toBeUndefined();
  });

  it("trackVoiceProfileCreated sends no name", async () => {
    const { ph, mod } = await load();
    mod.trackVoiceProfileCreated();
    expect(ph.capture.mock.calls[0][0]).toBe("voice_profile_created");
    expect(ph.capture.mock.calls[0][1]).toBeUndefined();
  });
});

describe("identity leak scanner", () => {
  it("flags an email or name given to identify or trackEvent (positive control)", () => {
    expect(findIdentityLeaks(`identifyUser(id, { email: session.user.email, plan })`)).toHaveLength(1);
    expect(findIdentityLeaks(`identifyUser(id, {\n  name: session.user.name,\n})`)).toHaveLength(1);
    expect(findIdentityLeaks(`trackEvent("x", { name })`)).toHaveLength(1);
    expect(findIdentityLeaks(`posthog.identify(id, { email: e })`)).toHaveLength(1);
  });

  it("does not flag plan, event names containing email, or unrelated calls", () => {
    expect(findIdentityLeaks(`identifyUser(id, { plan: p })`)).toEqual([]);
    expect(findIdentityLeaks(`trackEvent("email_captured", { source })`)).toEqual([]);
    expect(findIdentityLeaks(`posthog.capture("email_captured", { source, sourceSlug })`)).toEqual([]);
  });

  it("finds no identify or trackEvent call in src that passes an email or name", () => {
    const srcDir = join(fileURLToPath(new URL(".", import.meta.url)), "..");
    const leaks: string[] = [];
    for (const file of sourceFiles(srcDir)) {
      for (const leak of findIdentityLeaks(readFileSync(file, "utf8"))) {
        leaks.push(`${file}: ${leak}`);
      }
    }
    expect(leaks).toEqual([]);
  });
});
