import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/og/metadata";

// signup/page.tsx is a client component, so it cannot export metadata itself.
// Title matches the document.title the page sets on mount.
export const metadata: Metadata = buildPageMetadata({
  name: "Sign Up",
  description: "Create a DoppelWriter account and start writing in your own voice.",
  path: "/signup",
});

export default function SignupLayout({ children }: { children: React.ReactNode }) {
  return children;
}
