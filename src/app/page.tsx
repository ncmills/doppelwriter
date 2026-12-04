import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";
import { USE_CASES, USE_CASE_CATEGORIES } from "@/lib/use-cases";
import { CURATED_WRITERS } from "@/lib/writer-data";
import LandingDemo from "@/components/LandingDemo";
import LandingNav from "@/components/LandingNav";
import { Button } from "@/components/ui/Button";
import WriterCarousel from "@/components/WriterCarouselGallery";
import HomepageCinematic from "@/components/HomepageCinematic";
import TrackedClick from "@/components/TrackedClick";

// Live counts — the true numbers, never a rounded-up claim.
const WRITER_COUNT = CURATED_WRITERS.length;
const TEMPLATE_COUNT = USE_CASES.length;

// One scannable map of everything DoppelWriter offers.
const offerings: { title: string; body: string; href: string; cta: string }[] = [
  {
    title: "The Editor",
    body: "Paste a rough draft or start from a brief — refined and streamed in any voice, with word-level tracked changes.",
    href: "/write",
    cta: "Open editor",
  },
  {
    title: "Voice Analyzer",
    body: "Free, no signup. Paste anything you've written and see your rhythm, vocabulary, signature words, and closest-matched writers.",
    href: "/analyze",
    cta: "Analyze free",
  },
  {
    title: `${WRITER_COUNT} Writer Profiles`,
    body: "Prebuilt forensic style profiles — Hemingway to Buffett. Or name anyone and we build one from what is publicly known of their writing.",
    href: "/write-like/authors",
    cta: "Browse writers",
  },
  {
    title: `${TEMPLATE_COUNT} Templates`,
    body: "Wedding speech, cover letter, newsletter, LinkedIn post — every writing task, in your voice.",
    href: "/write",
    cta: "See templates",
  },
  {
    title: "Free, with a monthly cap",
    body: "Free for everyone, no card required: 20 edits a month, and the count resets on the 1st.",
    href: "/pricing",
    cta: "See pricing",
  },
];

const CATEGORY_SUBHEADS: Record<string, string> = {
  personal: "The ones that matter most.",
  professional: "Letters that get opened, read, answered.",
  business: "Proposals, updates, pages that don't sound like a template.",
  content: "Essays, posts, scripts — written the way you'd say it.",
  formal: "Official correspondence, said clearly.",
};

const features = [
  {
    eyebrow: "01 — Clone a voice",
    title: "Any voice you can point to",
    body: "Upload emails, essays, posts — your own, a friend's, a founder's. DoppelWriter reads the voice the way a musician reads sheet music: rhythm, dynamics, the spaces between notes.",
  },
  {
    eyebrow: "02 — Hire the greats",
    title: "Or borrow from the canon",
    body: `Pick from ${WRITER_COUNT} prebuilt voice profiles: Hemingway, Didion, Graham, Morrison, Buffett. Or name anyone — we build a forensic style profile from what is publicly known of their writing.`,
  },
  {
    eyebrow: "03 — Draft & revise",
    title: "Edit in place, stream in voice",
    body: "Paste a rough draft and get it refined. Start from a brief and watch it stream. Word-level tracked changes. Iterate until it sounds like you actually wrote it.",
  },
];

const faqs = [
  {
    q: "How is this different from ChatGPT?",
    a: "ChatGPT writes in one voice — its own. DoppelWriter writes in YOUR voice, or anyone else's. We build close style profiles that match sentence rhythm, word choices, tone, and personality. The result reads like a human wrote it, not an AI.",
  },
  {
    q: "How does voice cloning work?",
    a: "Upload 3-5 samples of someone's writing (emails, essays, social posts), roughly 1,500 words in total. DoppelWriter analyzes their style across 30+ dimensions — sentence length, vocabulary, punctuation habits, tone, rhythm — and builds a voice profile that captures what makes their writing theirs.",
  },
  {
    q: "Is my writing data safe?",
    a: "Your writing samples and generated content are stored securely and never shared with other users. We don't use your content to train models. Once your voice profile is built, the raw writing samples are deleted. To have your whole account and everything in it deleted, email enterprise@doppelwriter.com.",
  },
  {
    q: "Is DoppelWriter free?",
    a: "Yes. DoppelWriter is free, with no credit card and nothing to buy. Every account gets 20 edits a month, and your count resets on the 1st of each month.",
  },
];

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "DoppelWriter",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  url: "https://doppelwriter.com",
  description:
    "AI-powered writing tool that clones your voice or lets you write like any famous author.",
  offers: [
    {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
      name: "Free",
      description: "AI-powered writing tool that clones any voice",
    },
  ],
};

const footerCols: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Product",
    links: [
      { label: "Voice Analyzer", href: "/analyze" },
      { label: "The Editor", href: "/write" },
      { label: "For Writers", href: "/for" },
      { label: "Pricing", href: "/pricing" },
      { label: "Guides", href: "/blog" },
      { label: "How it works", href: "/how-it-works" },
    ],
  },
  {
    title: "Use Cases",
    links: [
      { label: "Wedding speech", href: "/write/wedding-speech" },
      { label: "Cover letter", href: "/write/cover-letter" },
      { label: "Newsletter", href: "/write/newsletter" },
      { label: "Blog post", href: "/write/blog-post" },
      { label: "LinkedIn post", href: "/write/linkedin-post" },
      { label: "All templates", href: "/write" },
    ],
  },
  {
    title: "Compare",
    links: [
      { label: "vs. ChatGPT", href: "/vs/chatgpt" },
      { label: "vs. Jasper", href: "/vs/jasper" },
      { label: "vs. Grammarly", href: "/vs/grammarly" },
      { label: "vs. Copy.ai", href: "/vs/copyai" },
      { label: "vs. Writesonic", href: "/vs/writesonic" },
      { label: "All alternatives", href: "/alternatives" },
    ],
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[var(--color-surface)] text-[var(--color-fg)]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      <LandingNav />

      <main id="main-content">
        {/* ━━━━━━━━━━ HERO ━━━━━━━━━━ */}
        <section className="px-5 sm:px-8 lg:px-20 pt-14 sm:pt-24 pb-10 sm:pb-16">
          <div className="grid gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16">
            {/* Headline block — left */}
            <div className="text-center lg:text-left">
              <p className="text-[11px] uppercase tracking-[0.3em] text-[var(--color-fg-muted)] mb-6">
                <span className="text-[var(--color-brand)]">●</span>{" "}
                Vol. I — AI Writing, Voice-Matched
              </p>
              <h1 className="font-[family-name:var(--font-display)] font-bold text-[44px] sm:text-[64px] md:text-[72px] leading-[1.02] tracking-[-0.02em] mb-6 sm:mb-8">
                Write in anyone&apos;s voice.
                <br />
                <span className="font-normal text-[var(--color-fg-muted)]">
                  Starting with yours.
                </span>
              </h1>
              <p className="text-lg sm:text-2xl text-[var(--color-fg-muted)] max-w-2xl mx-auto lg:mx-0 leading-snug">
                The AI that sounds like you. Or Hemingway. Or your mom.
              </p>
            </div>

            {/* The demo IS the hero — visual/card, right */}
            <div className="mt-10 lg:mt-0">
              <LandingDemo />
            </div>
          </div>
        </section>

        <hr className="rule max-w-6xl mx-auto" />

        {/* ━━━━━━━━━━ CINEMATIC — three voices, one brief, scrubbed by scroll ━━━━━━━━━━ */}
        <section className="cinematic-scroll-track relative" style={{ minHeight: "180vh" }}>
          {/* min-h-screen (not h-screen): at narrow widths the three stacked
              cards are taller than the viewport, and a fixed-height flexbox
              with justify-center overflows the excess out the TOP — drawing
              the panel over the hero headline. Letting the panel grow keeps
              it in flow; the scroll scrub still runs off the track height. */}
          <div className="sticky top-0 min-h-screen py-10 sm:py-0 flex flex-col justify-center px-5 sm:px-8">
            <div className="max-w-6xl mx-auto w-full">
              <HomepageCinematic mode="scrub" />
            </div>
          </div>
        </section>

        <hr className="rule max-w-6xl mx-auto" />

        {/* ━━━━━━━━━━ THREE-UP FEATURES — newspaper columns ━━━━━━━━━━ */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
          <div className="grid md:grid-cols-3 gap-10 md:gap-14">
            {features.map((f) => (
              <div key={f.title}>
                <p className="text-[11px] uppercase tracking-[0.25em] text-[var(--color-brand)] mb-4">
                  {f.eyebrow}
                </p>
                <h3 className="font-[family-name:var(--font-display)] text-[28px] leading-[1.1] mb-4">
                  {f.title}
                </h3>
                <div className="w-8 h-[1px] bg-[var(--color-border)] mb-4" />
                <p className="text-[15px] leading-[1.7] text-[var(--color-fg-muted)]">
                  {f.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        <hr className="rule max-w-6xl mx-auto" />

        {/* ━━━━━━━━━━ THE OFFERING — one scannable map of everything ━━━━━━━━━━ */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
          <div className="mb-12 max-w-2xl">
            <p className="text-[11px] uppercase tracking-[0.3em] text-[var(--color-fg-muted)] mb-3">
              The Masthead
            </p>
            <h2 className="font-[family-name:var(--font-display)] font-bold text-[40px] sm:text-[56px] leading-[1.03] tracking-[-0.02em] mb-4">
              Everything on the desk.
            </h2>
            <p className="text-lg text-[var(--color-fg-muted)]">
              Five tools, one voice — yours or anyone else&apos;s.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-x-8 gap-y-10">
            {offerings.map((o) => (
              <div key={o.title} className="border-t border-[var(--color-fg)] pt-4">
                <h3 className="font-[family-name:var(--font-display)] text-[22px] leading-tight mb-2">
                  {o.title}
                </h3>
                <p className="text-[13px] text-[var(--color-fg-muted)] mb-5 leading-snug">
                  {o.body}
                </p>
                <Link
                  href={o.href}
                  className="ed-link ed-link-accent text-[13px] uppercase tracking-[0.15em]"
                >
                  {o.cta} →
                </Link>
              </div>
            ))}
          </div>
        </section>

        <hr className="rule max-w-6xl mx-auto" />

        {/* ━━━━━━━━━━ VOICE ANALYZER — free on-ramp to a personal profile ━━━━━━━━━━ */}
        <section className="max-w-4xl mx-auto px-5 sm:px-8 py-16 sm:py-24 text-center">
          <p className="text-[11px] uppercase tracking-[0.3em] text-[var(--color-fg-muted)] mb-4">
            The Voice Analyzer — Free, No Signup
          </p>
          <h2 className="font-[family-name:var(--font-display)] font-bold text-[40px] sm:text-[56px] leading-[1.03] tracking-[-0.02em] mb-4">
            Curious how <span className="font-normal">you</span> sound?
          </h2>
          <p className="text-lg text-[var(--color-fg-muted)] max-w-xl mx-auto mb-8">
            Paste anything you&apos;ve written — we&apos;ll break down your style in seconds.
            Sentence rhythm, vocabulary, signature words, the writers you most resemble.
          </p>
          <TrackedClick target="home_analyze">
            <Button href="/analyze" className="uppercase tracking-wide">
              Analyze your writing →
            </Button>
          </TrackedClick>
        </section>

        <hr className="rule max-w-6xl mx-auto" />

        {/* ━━━━━━━━━━ WRITER GALLERY — literary trading cards ━━━━━━━━━━ */}
        <section id="writers" className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
          <div className="flex items-baseline justify-between mb-4 gap-6 flex-wrap">
            <div>
              <p className="text-[11px] uppercase tracking-[0.3em] text-[var(--color-fg-muted)] mb-3">
                The Writers
              </p>
              <h2 className="font-[family-name:var(--font-display)] font-bold text-[40px] sm:text-[56px] leading-[1.03] tracking-[-0.02em]">
                Or borrow <span className="font-normal">someone else&apos;s.</span>
              </h2>
            </div>
            <Link
              href="/write-like/authors"
              className="ed-link text-sm text-[var(--color-fg)]"
            >
              Browse all {WRITER_COUNT} →
            </Link>
          </div>
          <p className="max-w-xl text-[var(--color-fg-muted)] mb-4 text-lg">
            Prebuilt profiles for {WRITER_COUNT} iconic voices. Name anyone else — we&apos;ll
            build a forensic style profile from what is publicly known of their writing.
          </p>
          <p className="max-w-xl text-[13px] leading-relaxed text-[var(--color-fg-muted)] mb-10 italic">
            The lines on each card are illustrative samples of how DoppelWriter renders
            that voice — written by AI, not real quotes.
          </p>
          <WriterCarousel />
        </section>

        <hr className="rule max-w-6xl mx-auto" />

        {/* ━━━━━━━━━━ USE CASES — newspaper columns ━━━━━━━━━━ */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
          <div className="mb-12 max-w-2xl">
            <p className="text-[11px] uppercase tracking-[0.3em] text-[var(--color-fg-muted)] mb-3">
              The Assignments
            </p>
            <h2 className="font-[family-name:var(--font-display)] font-bold text-[40px] sm:text-[56px] leading-[1.03] tracking-[-0.02em] mb-4">
              What will you write?
            </h2>
            <p className="text-lg text-[var(--color-fg-muted)]">
              Any writing task — in any voice.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-x-8 gap-y-10">
            {USE_CASE_CATEGORIES.map((cat) => {
              const cases = USE_CASES.filter((u) => u.category === cat.id).slice(0, 5);
              return (
                <div key={cat.id} className="border-t border-[var(--color-fg)] pt-4">
                  <h3 className="font-[family-name:var(--font-display)] text-[22px] leading-tight mb-2">
                    {cat.label}
                  </h3>
                  <p className="text-[13px] text-[var(--color-fg-muted)] mb-5">
                    — {CATEGORY_SUBHEADS[cat.id]}
                  </p>
                  <ul className="space-y-2.5">
                    {cases.map((uc) => (
                      <li key={uc.slug}>
                        <Link
                          href={`/write/${uc.slug}`}
                          className="ed-link text-[14px] text-[var(--color-fg)] leading-snug"
                        >
                          {uc.title}
                        </Link>
                      </li>
                    ))}
                    <li className="pt-1">
                      <Link
                        href={`/write/${cat.id}`}
                        className="ed-link ed-link-accent text-[13px] uppercase tracking-[0.15em]"
                      >
                        See all →
                      </Link>
                    </li>
                  </ul>
                </div>
              );
            })}
          </div>
        </section>

        <hr className="rule max-w-6xl mx-auto" />

        {/* ━━━━━━━━━━ FAQ — editorial accordion ━━━━━━━━━━ */}
        <section className="max-w-4xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
          <div className="mb-10 max-w-2xl">
            <p className="text-[11px] uppercase tracking-[0.3em] text-[var(--color-fg-muted)] mb-3">
              Frequently Asked
            </p>
            <h2 className="font-[family-name:var(--font-display)] font-bold text-[40px] sm:text-[56px] leading-[1.03] tracking-[-0.02em]">
              Questions.
            </h2>
          </div>
          <div className="border-t border-[var(--color-fg)]">
            {faqs.map((faq) => (
              <details
                key={faq.q}
                className="border-b border-[var(--color-border)] group"
              >
                <summary className="py-5 cursor-pointer list-none flex items-baseline justify-between gap-6">
                  <span className="font-[family-name:var(--font-display)] text-[20px] sm:text-[22px] leading-snug text-[var(--color-fg)]">
                    {faq.q}
                  </span>
                  <span className="text-[var(--color-fg-muted)] group-open:rotate-45 transition-transform text-xl font-light shrink-0">
                    +
                  </span>
                </summary>
                <div className="pb-6 pr-8 text-[15px] leading-[1.7] text-[var(--color-fg-muted)] max-w-[65ch]">
                  {faq.a}
                </div>
              </details>
            ))}
          </div>
        </section>

        <hr className="rule max-w-6xl mx-auto" />

        {/* ━━━━━━━━━━ CTA — ink stamp close ━━━━━━━━━━ */}
        <section className="max-w-4xl mx-auto px-5 sm:px-8 py-20 sm:py-32 text-center">
          <p className="text-[11px] uppercase tracking-[0.3em] text-[var(--color-fg-muted)] mb-6">
            Fin.
          </p>
          <h2 className="font-[family-name:var(--font-display)] font-bold text-[40px] sm:text-[64px] leading-[1.03] tracking-[-0.02em] mb-6">
            Now — <span className="font-normal">your turn.</span>
          </h2>
          <p className="text-lg sm:text-xl text-[var(--color-fg-muted)] max-w-md mx-auto mb-10">
            Free to use. No credit card. Paste your writing, voice built in about a minute.
          </p>
          <TrackedClick target="home_signup">
            <Link
              href="/signup"
              className="inline-block px-8 py-4 bg-[var(--color-fg)] text-[var(--color-surface)] text-sm font-medium tracking-[0.15em] uppercase hover:bg-[var(--color-brand)] transition-colors"
              style={{ borderRadius: "2px" }}
            >
              Start Writing →
            </Link>
          </TrackedClick>
        </section>
      </main>

      {/* ━━━━━━━━━━ FOOTER — 3 columns + cross-site list ━━━━━━━━━━ */}
      <SiteFooter />

      {/* Referral param handler — unchanged */}
      <ReferralHandler />
    </div>
  );
}

function ReferralHandler() {
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: `
          (function() {
            var ref = new URLSearchParams(window.location.search).get('ref');
            if (ref) {
              localStorage.setItem('dw_ref', ref);
              document.cookie = 'dw_ref=' + ref + ';path=/;max-age=2592000';
            }
          })();
        `,
      }}
    />
  );
}
