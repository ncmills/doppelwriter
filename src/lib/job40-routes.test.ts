// Job 40: unknown addresses, /demo, /write, the homepage template links, and
// the home link on /login and /signup. authDecision is the same function the
// middleware runs; the page checks read the real source. Nothing is mocked.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { authDecision } from "./public-paths";

const ROOT = join(__dirname, "..", "..");
const read = (...parts: string[]) => readFileSync(join(ROOT, "src", ...parts), "utf8");
const NEXT = { kind: "next" };
const to = (path: string) => ({ kind: "redirect", to: path });

describe("unknown addresses", () => {
  it("a made-up page address is passed on, so the app answers with its 404", () => {
    expect(authDecision("/no-such-page-job40", false)).toEqual(NEXT);
    expect(authDecision("/no-such-page-job40", true)).toEqual(NEXT);
  });

  it("the app's not-found page exists and shows 404", () => {
    expect(read("app", "not-found.tsx")).toMatch(/404/);
  });

  it("a made-up API address still asks for a session (negative control)", () => {
    expect(authDecision("/api/no-such-route-job40", false)).toEqual(to("/login"));
  });
});

describe("/demo and /write", () => {
  it("/demo lands on /#demo, signed in or not", () => {
    expect(authDecision("/demo", false)).toEqual(to("/#demo"));
    expect(authDecision("/demo", true)).toEqual(to("/#demo"));
  });

  it("/write sends a signed-out visitor to /#demo", () => {
    expect(authDecision("/write", false)).toEqual(to("/#demo"));
  });

  it("/write stays open for a signed-in user", () => {
    expect(authDecision("/write", true)).toEqual(NEXT);
  });

  it("template pages under /write stay public", () => {
    expect(authDecision("/write/cover-letter", false)).toEqual(NEXT);
  });
});

describe("protected pages still require a session", () => {
  it.each(["/home", "/onboarding", "/settings", "/create/personal", "/merge", "/profile/7"])(
    "%s sends a signed-out visitor to /login and opens for a signed-in one",
    (path) => {
      expect(authDecision(path, false)).toEqual(to("/login"));
      expect(authDecision(path, true)).toEqual(NEXT);
    },
  );

  it("a protected API route still sends a signed-out caller to /login", () => {
    expect(authDecision("/api/drafts", false)).toEqual(to("/login"));
  });
});

describe("middleware runs the decision", () => {
  it("calls authDecision and no longer sends every miss to /login itself", () => {
    const middleware = read("middleware.ts");
    expect(middleware).toMatch(/authDecision\(pathname, !!req\.auth\)/);
    expect(middleware).not.toMatch(/new URL\("\/login", req\.url\)/);
  });
});

describe("login and signup logo links home", () => {
  for (const page of ["login", "signup"]) {
    it(`/${page} links its logo to /`, () => {
      expect(read("app", page, "page.tsx")).toMatch(
        /<Link\s+href="\/"\s+aria-label="DoppelWriter[^"]*home"[^>]*>\s*<Logo\b/,
      );
    });
  }
});

describe("homepage demo anchor and template links", () => {
  const home = read("app", "page.tsx");

  it("the demo sits under the #demo anchor", () => {
    expect(home).toMatch(/id="demo">\s*<LandingDemo \/>/);
  });

  it("See templates points to /#demo", () => {
    expect(home).toMatch(/href: "\/#demo",\s*cta: "See templates"/);
  });

  it("All templates points to /#demo", () => {
    expect(home).toMatch(/label: "All templates", href: "\/#demo"/);
  });

  it("no homepage link still points to /write", () => {
    expect(home).not.toMatch(/href: "\/write"/);
  });
});
