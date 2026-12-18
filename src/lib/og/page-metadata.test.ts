import { describe, it, expect } from "vitest";
import type { Metadata } from "next";
import { metadata as writeIndex } from "@/app/write/layout";
import { metadata as writePersonal } from "@/app/write/personal/page";
import { metadata as writeContent } from "@/app/write/content/page";
import { metadata as writeBusiness } from "@/app/write/business/page";
import { metadata as writeProfessional } from "@/app/write/professional/page";
import { metadata as writeFormal } from "@/app/write/formal/page";
import { generateMetadata as slugMetadata } from "@/app/write/[slug]/page";
import { metadata as privacy } from "@/app/privacy/page";
import { metadata as terms } from "@/app/terms/page";
import { metadata as login } from "@/app/login/layout";
import { metadata as signup } from "@/app/signup/layout";
import { SITE_URL } from "@/lib/og/metadata";

// Regression for the class fix (2026-12-17): these routes used to inherit the
// root layout's canonical, og:url and og:title (the homepage), and login/signup
// used the homepage <title>. Each must now point at its own URL and carry its
// own title in the site format.

function assertOwnPage(meta: Metadata, path: string) {
  const own = `${SITE_URL}${path}`;
  const alt = meta.alternates?.canonical;
  expect(alt, `canonical for ${path}`).toBe(own);
  const og = meta.openGraph as { url?: unknown; title?: unknown } | undefined;
  expect(String(og?.url), `og:url for ${path}`).toBe(own);
  const title = (meta.title as { absolute?: string } | undefined)?.absolute;
  expect(title, `title for ${path}`).toMatch(/ \| DoppelWriter$/);
  expect(og?.title, `og:title for ${path}`).toBe(title);
  expect(title).not.toBe("DoppelWriter — AI Writing That Sounds Like You");
}

const TEMPLATE_SLUGS = ["wedding-speech", "cover-letter", "newsletter", "blog-post", "linkedin-post"];

describe("per-page canonical, og:url and title", () => {
  it("/write templates index", () => assertOwnPage(writeIndex, "/write"));
  it("/privacy", () => assertOwnPage(privacy, "/privacy"));
  it("/terms", () => assertOwnPage(terms, "/terms"));
  it("/login", () => assertOwnPage(login, "/login"));
  it("/signup", () => assertOwnPage(signup, "/signup"));

  it("/write category pages", () => {
    assertOwnPage(writePersonal, "/write/personal");
    assertOwnPage(writeContent, "/write/content");
    assertOwnPage(writeBusiness, "/write/business");
    assertOwnPage(writeProfessional, "/write/professional");
    assertOwnPage(writeFormal, "/write/formal");
  });

  for (const slug of TEMPLATE_SLUGS) {
    it(`/write/${slug}`, async () => {
      const meta = await slugMetadata({ params: Promise.resolve({ slug }) });
      assertOwnPage(meta, `/write/${slug}`);
    });
  }
});
