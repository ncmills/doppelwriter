import { notFound } from "next/navigation";
import { SiteFooter } from "@/components/SiteFooter";
import Link from "next/link";
import { inlineTitle } from "@/lib/inline-title";
import { USE_CASES, USE_CASE_CATEGORIES } from "@/lib/use-cases";
import { CURATED_WRITERS } from "@/lib/writer-builder";
import { JsonLd } from "@/components/JsonLd";
import type { Metadata } from "next";
import { brandedTitle, buildOpenGraph } from "@/lib/og/metadata";

/**
 * The `/write-like/[slug]` pages are generated from CURATED_WRITERS, and their
 * slug is derived from the writer's NAME — so "Martin Luther King Jr." becomes
 * `martin-luther-king-jr.` (trailing period and all). The hand-written
 * USE_CASE_WRITERS table below drifted from that: it linked to
 * `/write-like/martin-luther-king-jr` (no period) and to `pablo-neruda`, a
 * writer who isn't in the catalog at all. Both 404'd, and Google reported them
 * (GSC "Not found (404)", doppelwriter.com, 2026-07-03).
 *
 * Rather than hand-patch two slugs, resolve every link through the catalog:
 * a suggestion is rendered only if its writer page actually exists.
 */
function writerSlug(name: string) {
  return name.toLowerCase().replace(/['\u2019]/g, "").replace(/\s+/g, "-");
}

const WRITER_SLUGS_BY_NAME = new Map(
  CURATED_WRITERS.map((w) => [w.name, writerSlug(w.name)])
);
const CATALOG_SLUGS = new Set(WRITER_SLUGS_BY_NAME.values());

/** Drop suggestions with no live page; repair slugs that drifted from the name. */
function resolveWriterLinks(
  entries: { slug: string; name: string }[] | undefined
): { slug: string; name: string }[] {
  if (!entries) return [];
  return entries.flatMap((w) => {
    if (CATALOG_SLUGS.has(w.slug)) return [w];
    const byName = WRITER_SLUGS_BY_NAME.get(w.name);
    return byName ? [{ slug: byName, name: w.name }] : [];
  });
}

const USE_CASE_WRITERS: Record<string, { slug: string; name: string }[]> = {
  // Personal & Life Events
  "wedding-speech": [
    { slug: "david-sedaris", name: "David Sedaris" },
    { slug: "nora-ephron", name: "Nora Ephron" },
    { slug: "kurt-vonnegut", name: "Kurt Vonnegut" },
    { slug: "tina-fey", name: "Tina Fey" },
  ],
  "best-man-speech": [
    { slug: "david-sedaris", name: "David Sedaris" },
    { slug: "jerry-seinfeld", name: "Jerry Seinfeld" },
    { slug: "kurt-vonnegut", name: "Kurt Vonnegut" },
  ],
  "maid-of-honor-speech": [
    { slug: "nora-ephron", name: "Nora Ephron" },
    { slug: "tina-fey", name: "Tina Fey" },
    { slug: "mary-oliver", name: "Mary Oliver" },
  ],
  "wedding-vows": [
    { slug: "mary-oliver", name: "Mary Oliver" },
    { slug: "pablo-neruda", name: "Pablo Neruda" },
    { slug: "ernest-hemingway", name: "Ernest Hemingway" },
  ],
  "wedding-toast": [
    { slug: "david-sedaris", name: "David Sedaris" },
    { slug: "nora-ephron", name: "Nora Ephron" },
    { slug: "jerry-seinfeld", name: "Jerry Seinfeld" },
  ],
  "eulogy": [
    { slug: "mary-oliver", name: "Mary Oliver" },
    { slug: "joan-didion", name: "Joan Didion" },
    { slug: "james-baldwin", name: "James Baldwin" },
    { slug: "toni-morrison", name: "Toni Morrison" },
  ],
  "condolence-message": [
    { slug: "mary-oliver", name: "Mary Oliver" },
    { slug: "joan-didion", name: "Joan Didion" },
  ],
  "love-letter": [
    { slug: "pablo-neruda", name: "Pablo Neruda" },
    { slug: "ernest-hemingway", name: "Ernest Hemingway" },
    { slug: "james-baldwin", name: "James Baldwin" },
  ],
  "graduation-speech": [
    { slug: "david-foster-wallace", name: "David Foster Wallace" },
    { slug: "kurt-vonnegut", name: "Kurt Vonnegut" },
    { slug: "toni-morrison", name: "Toni Morrison" },
    { slug: "barack-obama", name: "Barack Obama" },
  ],
  "retirement-speech": [
    { slug: "warren-buffett", name: "Warren Buffett" },
    { slug: "david-sedaris", name: "David Sedaris" },
    { slug: "kurt-vonnegut", name: "Kurt Vonnegut" },
  ],
  // Professional
  "cover-letter": [
    { slug: "james-clear", name: "James Clear" },
    { slug: "paul-graham", name: "Paul Graham" },
    { slug: "cal-newport", name: "Cal Newport" },
  ],
  "resume": [
    { slug: "james-clear", name: "James Clear" },
    { slug: "paul-graham", name: "Paul Graham" },
  ],
  "personal-statement": [
    { slug: "joan-didion", name: "Joan Didion" },
    { slug: "james-baldwin", name: "James Baldwin" },
    { slug: "george-orwell", name: "George Orwell" },
  ],
  "recommendation-letter": [
    { slug: "warren-buffett", name: "Warren Buffett" },
    { slug: "paul-graham", name: "Paul Graham" },
    { slug: "george-orwell", name: "George Orwell" },
  ],
  "linkedin-post": [
    { slug: "seth-godin", name: "Seth Godin" },
    { slug: "james-clear", name: "James Clear" },
    { slug: "paul-graham", name: "Paul Graham" },
  ],
  "cold-email": [
    { slug: "paul-graham", name: "Paul Graham" },
    { slug: "seth-godin", name: "Seth Godin" },
    { slug: "naval-ravikant", name: "Naval Ravikant" },
  ],
  // Business
  "newsletter": [
    { slug: "seth-godin", name: "Seth Godin" },
    { slug: "james-clear", name: "James Clear" },
    { slug: "maria-popova", name: "Maria Popova" },
    { slug: "ben-thompson", name: "Ben Thompson" },
  ],
  "blog-post": [
    { slug: "paul-graham", name: "Paul Graham" },
    { slug: "seth-godin", name: "Seth Godin" },
    { slug: "james-clear", name: "James Clear" },
    { slug: "maria-popova", name: "Maria Popova" },
  ],
  "essay": [
    { slug: "george-orwell", name: "George Orwell" },
    { slug: "joan-didion", name: "Joan Didion" },
    { slug: "james-baldwin", name: "James Baldwin" },
    { slug: "david-foster-wallace", name: "David Foster Wallace" },
  ],
  "substack-post": [
    { slug: "maria-popova", name: "Maria Popova" },
    { slug: "paul-graham", name: "Paul Graham" },
    { slug: "seth-godin", name: "Seth Godin" },
  ],
  "twitter-thread": [
    { slug: "naval-ravikant", name: "Naval Ravikant" },
    { slug: "seth-godin", name: "Seth Godin" },
    { slug: "paul-graham", name: "Paul Graham" },
  ],
  "press-release": [
    { slug: "george-orwell", name: "George Orwell" },
    { slug: "ernest-hemingway", name: "Ernest Hemingway" },
  ],
  "speech": [
    { slug: "barack-obama", name: "Barack Obama" },
    { slug: "winston-churchill", name: "Winston Churchill" },
    { slug: "martin-luther-king-jr", name: "Martin Luther King Jr." },
    { slug: "toni-morrison", name: "Toni Morrison" },
  ],
  "investor-update": [
    { slug: "warren-buffett", name: "Warren Buffett" },
    { slug: "jeff-bezos", name: "Jeff Bezos" },
    { slug: "morgan-housel", name: "Morgan Housel" },
  ],
  "college-application-essay": [
    { slug: "joan-didion", name: "Joan Didion" },
    { slug: "james-baldwin", name: "James Baldwin" },
    { slug: "david-foster-wallace", name: "David Foster Wallace" },
  ],
  "scholarship-essay": [
    { slug: "george-orwell", name: "George Orwell" },
    { slug: "joan-didion", name: "Joan Didion" },
    { slug: "james-baldwin", name: "James Baldwin" },
  ],
};

function getUseCase(slug: string) {
  return USE_CASES.find((u) => u.slug === slug);
}

// Every valid slug is prerendered below; anything else 404s at routing, before
// write/loading.tsx can stream a 200 (soft 404, SWEEP-0505 5d).
export const dynamicParams = false;

export function generateStaticParams() {
  return USE_CASES.map((u) => ({ slug: u.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const uc = getUseCase(slug);
  if (!uc) return {};

  const name = `Write My ${uc.title} — AI ${uc.title} Writer`;
  const title = brandedTitle(name);
  const description = `Write a ${inlineTitle(uc.title)} that sounds like you, not ChatGPT. DoppelWriter learns your voice from samples, then drafts a ${inlineTitle(uc.title)} in your natural style. Free to try.`;

  return {
    title: { absolute: title },
    description,
    // hasRouteImage: this segment ships write/[slug]/opengraph-image.tsx.
    // Omitting `images` is what lets Next merge that per-route card in.
    openGraph: buildOpenGraph({
      title,
      description,
      url: `/write/${slug}`,
      hasRouteImage: true,
    }),
    twitter: { card: "summary_large_image", title, description },
    alternates: { canonical: `https://doppelwriter.com/write/${slug}` },
  };
}

export default async function WritePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const uc = getUseCase(slug);
  if (!uc) notFound();

  const category = USE_CASE_CATEGORIES.find((c) => c.id === uc.category);
  const related = uc.relatedSlugs.map((s) => USE_CASES.find((u) => u.slug === s)).filter(Boolean);

  return (
    <div className="min-h-screen">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "HowTo",
              name: `How to Write a ${uc.title} with AI`,
              description: `Use DoppelWriter to create a ${inlineTitle(uc.title)} that sounds like you`,
              step: [
                { "@type": "HowToStep", name: "Describe what you need", text: `Tell DoppelWriter about your ${inlineTitle(uc.title)} — who it's for, the tone, and key details.` },
                { "@type": "HowToStep", name: "Share your writing voice", text: "Upload or paste examples of your writing so DoppelWriter captures your personal voice." },
                { "@type": "HowToStep", name: "Get your draft", text: `DoppelWriter generates a ${inlineTitle(uc.title)} that matches your natural voice and style.` },
              ],
              tool: { "@type": "SoftwareApplication", name: "DoppelWriter" },
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Home", item: "https://doppelwriter.com" },
                { "@type": "ListItem", position: 2, name: "Writing Tools", item: "https://doppelwriter.com/write" },
                { "@type": "ListItem", position: 3, name: category?.label ?? uc.category, item: `https://doppelwriter.com/write/${uc.category}` },
                { "@type": "ListItem", position: 4, name: `Write My ${uc.title}` },
              ],
            },
            ...(uc.faqs.length > 0
              ? [{
                  "@type": "FAQPage",
                  mainEntity: uc.faqs.map((f) => ({
                    "@type": "Question",
                    name: f.q,
                    acceptedAnswer: { "@type": "Answer", text: f.a },
                  })),
                }]
              : []),
          ],
        }}
      />

      <nav className="border-b border-[var(--color-border)] sticky top-0 bg-[var(--color-surface)]/90 backdrop-blur-sm z-50">
        <div className="max-w-6xl mx-auto px-6 flex items-center h-14 justify-between">
          <Link href="/" className="font-[family-name:var(--font-display)] font-bold text-lg">DoppelWriter</Link>
          <Link href="/signup" className="text-sm px-4 py-1.5 bg-[var(--color-fg)] text-[var(--color-surface)] hover:bg-[var(--color-brand)] rounded-[2px] transition-colors">
            Try Free
          </Link>
        </div>
      </nav>

      <main className="max-w-3xl mx-auto px-6 py-16">
        <nav aria-label="Breadcrumb" className="text-sm text-[var(--color-fg-muted)] mb-6 flex items-center gap-1.5 flex-wrap">
          <Link href="/" className="hover:text-[var(--color-fg)] transition-colors">Home</Link>
          <span>/</span>
          <Link href="/write" className="hover:text-[var(--color-fg)] transition-colors">Writing Tools</Link>
          <span>/</span>
          <Link href={`/write/${uc.category}`} className="hover:text-[var(--color-fg)] transition-colors">{category?.label}</Link>
          <span>/</span>
          <span className="text-[var(--color-fg)]">Write My {uc.title}</span>
        </nav>
        <p className="text-[var(--color-brand)] text-sm font-medium mb-3 uppercase tracking-wider">{category?.label}</p>
        <h1 className="font-[family-name:var(--font-display)] text-4xl sm:text-5xl font-bold mb-4">
          Write My {uc.title}
        </h1>
        <p className="text-xl text-[var(--color-fg-muted)] mb-8 leading-relaxed">{uc.description}</p>
        {uc.notice && (
          <p className="text-sm font-medium text-[var(--color-fg)] mb-8 -mt-4">{uc.notice}</p>
        )}

        <Link
          href="/signup"
          className="inline-block px-8 py-3 bg-[var(--color-fg)] text-[var(--color-surface)] hover:bg-[var(--color-brand)] rounded-[2px] font-medium text-lg transition-colors mb-12"
        >
          Write My {uc.title} Now
        </Link>

        {/* How it works */}
        <section className="mb-12">
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold mb-6">How It Works</h2>
          <div className="space-y-4">
            {[
              { n: "1", title: "Tell us what you need", desc: `Describe your ${inlineTitle(uc.title)} — who it's for, the tone you want, and any key details. Example: "${uc.samplePrompt}"` },
              { n: "2", title: "Share your writing voice", desc: "Upload a few emails, essays, or any writing samples. Or just record yourself talking. DoppelWriter analyzes your rhythm, vocabulary, and personality at a forensic level." },
              { n: "3", title: "Get a draft that sounds like you", desc: `DoppelWriter generates a ${inlineTitle(uc.title)} in your natural voice — not AI-sounding, not generic. Edit it, revise it, or use it as-is.` },
            ].map((step) => (
              <div key={step.n} className="flex gap-4">
                <div className="w-8 h-8 rounded-[2px] bg-[var(--color-surface-raised)] text-[var(--color-brand)] flex items-center justify-center text-sm font-bold shrink-0 mt-0.5">
                  {step.n}
                </div>
                <div>
                  <h3 className="font-medium mb-1">{step.title}</h3>
                  <p className="text-[var(--color-fg-muted)] text-sm leading-relaxed">{step.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Why DoppelWriter */}
        <section className="mb-12 bg-[var(--color-surface-raised)] border border-[var(--color-border)] rounded-[2px] p-6">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold mb-3">
            Why Not Just Use ChatGPT?
          </h2>
          <p className="text-[var(--color-fg-muted)] text-sm leading-relaxed mb-3">
            ChatGPT writes like ChatGPT. It uses words like &quot;delve,&quot; &quot;tapestry,&quot; and &quot;multifaceted&quot;
            at 150x the rate humans do. It sounds competent but generic — like a college intern who read too many
            business books.
          </p>
          <p className="text-[var(--color-fg-muted)] text-sm leading-relaxed">
            DoppelWriter is different. It analyzes your actual writing — your sentence rhythm, your word choices,
            your punctuation habits, even what you <em>never</em> say — and builds a voice model that&apos;s
            uniquely yours. The result sounds like you wrote it, because your voice is in every word.
          </p>
        </section>

        {/* FAQs */}
        {uc.faqs.length > 0 && (
          <section className="mb-12">
            <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold mb-6">Frequently Asked Questions</h2>
            <div className="space-y-6">
              {uc.faqs.map((faq) => (
                <div key={faq.q}>
                  <h3 className="font-medium mb-2">{faq.q}</h3>
                  <p className="text-[var(--color-fg-muted)] text-sm leading-relaxed">{faq.a}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* CTA */}
        <section className="text-center mb-16 py-8">
          <p className="text-[var(--color-fg-muted)] text-sm mb-4">Sound like yourself, not ChatGPT.</p>
          <Link
            href="/signup"
            className="inline-block px-8 py-3 bg-[var(--color-fg)] text-[var(--color-surface)] hover:bg-[var(--color-brand)] rounded-[2px] font-medium text-lg transition-colors"
          >
            Write My {uc.title} Free
          </Link>
        </section>

        {/* Write This With a Famous Voice */}
        {resolveWriterLinks(USE_CASE_WRITERS[slug]).length > 0 && (
          <section className="mb-12">
            <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold mb-6">
              Write This With a Famous Voice
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {resolveWriterLinks(USE_CASE_WRITERS[slug]).map((w) => (
                <Link
                  key={w.slug}
                  href={`/write-like/${w.slug}`}
                  className="bg-[var(--color-surface-raised)] border border-[var(--color-border)] rounded-[2px] p-4 transition-colors hover:border-[var(--color-fg)] group"
                >
                  <p className="font-medium text-sm group-hover:text-[var(--color-brand)] transition-colors">{w.name}</p>
                  <p className="text-xs text-[var(--color-fg-muted)] mt-1">Write in their voice</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Related use cases */}
        {related.length > 0 && (
          <section>
            <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold mb-6">Related</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {related.map((r) => r && (
                <Link
                  key={r.slug}
                  href={`/write/${r.slug}`}
                  className="bg-[var(--color-surface-raised)] border border-[var(--color-border)] rounded-[2px] p-4 transition-colors hover:border-[var(--color-fg)]"
                >
                  <p className="font-medium text-sm">Write My {r.title}</p>
                  <p className="text-xs text-[var(--color-fg-muted)] mt-1 line-clamp-2">{r.description}</p>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
