import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/og/metadata";

// SURFACE-SWEEP 2026-10-16: /write is a client page, so it inherited the homepage <title>.
// The category pages and /write/[slug] under it set their own titles, which still win.
// Own canonical / og:url / og:title come from buildPageMetadata (class fix 2026-12-17).
export const metadata: Metadata = buildPageMetadata({
  name: "Write in your voice",
  description:
    "Pick a writing task and DoppelWriter drafts it in your own voice, not generic AI style.",
  path: "/write",
});

export default function WriteLayout({ children }: { children: React.ReactNode }) {
  return children;
}
