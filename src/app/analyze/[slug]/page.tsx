import { notFound } from "next/navigation";
import { SiteFooter } from "@/components/SiteFooter";
import { sql } from "@/lib/db";
import Link from "next/link";
import type { Metadata } from "next";

// DW-01 fix 2: no Voice Analyzer result is shown on the web. Every analyzer
// result page says so, and no search engine may index it.
const NOINDEX = { index: false, follow: false };

async function resultExists(slug: string): Promise<boolean> {
  const db = sql();
  const rows = await db`
    SELECT slug FROM analyzer_results WHERE slug = ${slug} LIMIT 1
  `;
  return rows.length > 0;
}

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  if (!(await resultExists(slug))) return { title: "Not Found", robots: NOINDEX };
  return { title: "Private result", robots: NOINDEX };
}

export default async function AnalyzerResultPage({ params }: PageProps) {
  const { slug } = await params;
  if (!(await resultExists(slug))) notFound();

  return (
    <div className="min-h-screen">
      {/* Nav */}
      <nav className="border-b border-[var(--color-border)] sticky top-0 bg-[var(--color-surface)]/90 backdrop-blur-sm z-50">
        <div className="max-w-6xl mx-auto px-6 flex items-center h-14 justify-between">
          <Link
            href="/"
            className="font-[family-name:var(--font-display)] font-bold text-lg"
          >
            DoppelWriter
          </Link>
          <Link
            href="/analyze"
            className="text-sm px-4 py-1.5 bg-[var(--color-fg)] text-[var(--color-surface)] hover:bg-[var(--color-brand)] rounded-[2px] transition-colors"
          >
            Try Free
          </Link>
        </div>
      </nav>

      <section className="max-w-2xl mx-auto px-6 pt-32 pb-24 text-center">
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight mb-4">
          This result is private
        </h1>
        <p className="text-[var(--color-fg-muted)] mb-8">
          Voice Analyzer results are not shown on the web. Nothing from this one is shown here.
        </p>
        <Link
          href="/analyze"
          className="inline-block px-6 py-2.5 bg-[var(--color-fg)] text-[var(--color-surface)] hover:bg-[var(--color-brand)] rounded-[2px] text-sm font-medium transition-colors"
        >
          Analyze your own writing — free
        </Link>
      </section>

      <SiteFooter />
    </div>
  );
}
