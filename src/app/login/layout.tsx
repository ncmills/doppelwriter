import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/og/metadata";

// login/page.tsx is a client component, so it cannot export metadata itself.
// Title matches the document.title the page sets on mount.
export const metadata: Metadata = buildPageMetadata({
  name: "Log In",
  description: "Log in to your DoppelWriter account.",
  path: "/login",
});

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
