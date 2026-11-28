"use client";

import { SiteFooter } from "@/components/SiteFooter";
import Link from "next/link";
import { useSession } from "next-auth/react";

export default function PricingPage() {
  const { data: session } = useSession();

  return (
    <div className="min-h-screen">
      <nav className="border-b border-[var(--color-border)] sticky top-0 bg-[var(--color-surface)]/80 backdrop-blur-sm z-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex items-center h-14 justify-between">
          <Link href="/" className="font-bold text-lg">DoppelWriter</Link>
          <div className="flex gap-4 items-center">
            {session ? (
              <Link href="/home" className="text-sm text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]">Home</Link>
            ) : (
              <Link href="/login" className="text-sm text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]">Log in</Link>
            )}
          </div>
        </div>
      </nav>

      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
        <h1 className="text-3xl sm:text-4xl font-bold text-center mb-3 font-[family-name:var(--font-display)]">DoppelWriter is free</h1>
        <p className="text-[var(--color-fg-muted)] text-center mb-10">Every account gets 20 edits a month. No credit card, no trial.</p>

        <div className="bg-[var(--color-surface-raised)] border border-[var(--color-border)] rounded-[2px] p-6 sm:p-8">
          <h2 className="text-xl font-semibold mb-4 font-[family-name:var(--font-display)]">What&apos;s included</h2>
          <ul className="space-y-2 text-sm text-[var(--color-fg-muted)] mb-8">
            <li>20 edits a month on every account</li>
            <li>Voices: clone your own or use the curated writer profiles</li>
            <li>Custom voice builds</li>
            <li>Email import</li>
          </ul>
          <Link
            href={session ? "/home" : "/signup"}
            className="block text-center py-2.5 bg-[var(--color-fg)] text-[var(--color-surface)] hover:bg-[var(--color-brand)] rounded-[2px] font-medium transition-colors"
          >
            {session ? "Go to your home" : "Start writing"}
          </Link>
        </div>

        <p className="text-center text-[var(--color-fg-muted)] text-sm mt-8 max-w-[60ch] mx-auto">
          Already subscribed? You can manage or cancel your existing subscription in the billing portal, under Settings.
        </p>
      </main>

      <SiteFooter />
    </div>
  );
}
