import type { Metadata } from "next";
import { buildOpenGraph } from "@/lib/og/metadata";

export const metadata: Metadata = {
  title: "Free, 50 edits a month",
  description:
    "DoppelWriter is free. Every account gets 50 edits a month, with voices, custom voice builds and email import included.",
  alternates: {
    canonical: "https://doppelwriter.com/pricing",
  },
  openGraph: buildOpenGraph({
    title: "Free, 50 edits a month | DoppelWriter",
    description: "DoppelWriter is free: 50 edits a month on every account.",
    url: "/pricing",
  }),
};

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
