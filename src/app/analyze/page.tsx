"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import LandingNav from "@/components/LandingNav";
import { trackCtaClicked, trackVoiceAnalyzerUsed } from "@/lib/analytics";

interface Analysis {
  sentenceLength: {
    average: number;
    shortest: number;
    longest: number;
    variation: "low" | "medium" | "high";
  };
  vocabulary: {
    level: "simple" | "moderate" | "advanced" | "sophisticated";
    uniqueWordRatio: number;
    signatureWords: string[];
  };
  tone: {
    primary: string;
    secondary: string;
    formality: number;
  };
  structure: {
    avgParagraphLength: string;
    usesFragments: boolean;
    listHeavy: boolean;
    preferredTransitions: string[];
  };
  personality: {
    description: string;
    strengths: string[];
    quirks: string[];
  };
  similarTo: string[];
}

export default function AnalyzePage() {
  const { data: session } = useSession();
  const router = useRouter();
  const [text, setText] = useState("");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function handleSaveVoice() {
    if (!analysis || !text) return;
    trackCtaClicked("save_voice_from_analyzer", "/analyze");
    try {
      sessionStorage.setItem(
        "dw_pending_sample",
        JSON.stringify({
          text,
          tone: analysis.tone?.primary || "",
          savedAt: Date.now(),
        }),
      );
    } catch {
      // sessionStorage quota or SSR — ignore, signup will still work
    }
    if (session?.user) {
      router.push("/create/personal?fromAnalyzer=1");
    } else {
      router.push("/signup?fromAnalyzer=1");
    }
  }

  async function handleAnalyze() {
    setError("");
    setAnalysis(null);

    if (text.length < 100) {
      setError("Please paste at least 100 characters of writing.");
      return;
    }

    if (text.length > 10000) {
      setError("Text must be 10,000 characters or fewer.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });

      if (res.status === 429) {
        setError("Rate limit reached. Try again in an hour.");
        return;
      }

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error || "Something went wrong. Please try again.");
        return;
      }

      const data = await res.json();
      setAnalysis(data);
      trackVoiceAnalyzerUsed();
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen">
      <LandingNav />

      {/* Hero */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 pt-16 sm:pt-24 pb-10 sm:pb-12 text-center">
        <h1 className="font-[family-name:var(--font-display)] text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight leading-tight mb-4">
          Analyze Your{" "}
          <span className="text-[var(--color-brand)]">
            Writing Voice
          </span>
        </h1>
        <p className="text-lg text-[var(--color-fg-muted)] max-w-2xl mx-auto leading-relaxed">
          Paste any text — we&apos;ll break down your style in seconds. Free, no signup.
        </p>
      </section>

      {/* Input */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 pb-8">
        <div className="relative">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste at least 100 characters of your writing..."
            className="w-full min-h-[250px] bg-[var(--color-surface-raised)] border border-[var(--color-border)] rounded-[2px] p-4 text-[var(--color-fg)] placeholder:text-[var(--color-fg-muted)] resize-y focus:outline-none focus:border-[var(--color-fg)] transition-colors text-sm leading-relaxed"
          />
          <div className="flex items-center justify-between mt-3">
            <span className="text-xs text-[var(--color-fg-muted)]">
              {text.length.toLocaleString()} / 10,000 characters
              {text.length > 0 && text.length < 100 && (
                <span className="text-[var(--color-brand)] ml-2">
                  {100 - text.length} more needed
                </span>
              )}
            </span>
            <button
              onClick={handleAnalyze}
              disabled={loading || text.length < 100}
              className="px-6 py-2.5 bg-[var(--color-fg)] text-[var(--color-surface)] hover:bg-[var(--color-brand)] disabled:bg-[var(--color-surface-raised)] disabled:text-[var(--color-fg-muted)] rounded-[2px] font-medium transition-colors text-sm"
            >
              {loading ? "Analyzing..." : "Analyze My Writing"}
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-4 p-3 bg-[var(--color-surface-raised)] border border-red-700/40 rounded-[2px] text-red-700 text-sm">
            {error}
          </div>
        )}
      </section>

      {/* Loading skeleton */}
      {loading && (
        <section className="max-w-4xl mx-auto px-4 sm:px-6 pb-16">
          <div className="space-y-4">
            <div className="bg-[var(--color-surface-raised)] border border-[var(--color-border)] rounded-[2px] p-6 animate-pulse">
              <div className="h-4 bg-[var(--color-border)] rounded w-1/3 mb-3" />
              <div className="h-3 bg-[var(--color-border)]/60 rounded w-full mb-2" />
              <div className="h-3 bg-[var(--color-border)]/60 rounded w-4/5" />
            </div>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[...Array(4)].map((_, i) => (
                <div
                  key={i}
                  className="bg-[var(--color-surface-raised)] border border-[var(--color-border)] rounded-[2px] p-5 animate-pulse"
                >
                  <div className="h-3 bg-[var(--color-border)] rounded w-1/2 mb-3" />
                  <div className="h-6 bg-[var(--color-border)]/60 rounded w-2/3 mb-2" />
                  <div className="h-3 bg-[var(--color-border)]/60 rounded w-3/4" />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Results */}
      {analysis && !loading && (
        <section className="analyze-results max-w-4xl mx-auto px-4 sm:px-6 pb-16 space-y-6">
          {/* Voice Summary */}
          <div
            data-reveal-index="0"
            style={{ ["--reveal-i" as string]: 0 } as React.CSSProperties}
            className="bg-[var(--color-surface-raised)] border border-[var(--color-border)] rounded-[2px] p-6"
          >
            <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold mb-3 text-[var(--color-brand)]">
              Voice Summary
            </h2>
            <p className="text-[var(--color-fg)] leading-relaxed">
              {analysis.personality.description}
            </p>
          </div>

          {/* Metrics Grid */}
          <div
            data-reveal-index="1"
            style={{ ["--reveal-i" as string]: 1 } as React.CSSProperties}
            className="grid md:grid-cols-2 lg:grid-cols-3 gap-4"
          >
            {/* Sentence Length */}
            <div
              style={{ ["--metric-i" as string]: 0 } as React.CSSProperties}
              className="analyze-metric-card bg-[var(--color-surface-raised)] border border-[var(--color-border)] rounded-[2px] p-5"
            >
              <h3 className="text-xs font-medium text-[var(--color-fg-muted)] uppercase tracking-wider mb-2">
                Sentence Length
              </h3>
              <p className="text-2xl font-bold text-[var(--color-fg)] mb-1">
                {analysis.sentenceLength.average}{" "}
                <span className="text-sm font-normal text-[var(--color-fg-muted)]">avg words</span>
              </p>
              <div className="flex items-center gap-2 text-sm text-[var(--color-fg-muted)]">
                <span>Variation:</span>
                <span
                  className={
                    analysis.sentenceLength.variation === "high"
                      ? "text-[var(--color-brand)]"
                      : analysis.sentenceLength.variation === "medium"
                      ? "text-[var(--color-fg)]"
                      : "text-[var(--color-fg-muted)]"
                  }
                >
                  {analysis.sentenceLength.variation}
                </span>
              </div>
              <p className="text-xs text-[var(--color-fg-muted)] mt-1">
                Range: {analysis.sentenceLength.shortest}–{analysis.sentenceLength.longest} words
              </p>
            </div>

            {/* Vocabulary */}
            <div
              style={{ ["--metric-i" as string]: 1 } as React.CSSProperties}
              className="analyze-metric-card bg-[var(--color-surface-raised)] border border-[var(--color-border)] rounded-[2px] p-5"
            >
              <h3 className="text-xs font-medium text-[var(--color-fg-muted)] uppercase tracking-wider mb-2">
                Vocabulary Level
              </h3>
              <p className="text-2xl font-bold text-[var(--color-fg)] capitalize mb-1">
                {analysis.vocabulary.level}
              </p>
              <p className="text-sm text-[var(--color-fg-muted)]">
                {Math.round(analysis.vocabulary.uniqueWordRatio * 100)}% unique words
              </p>
            </div>

            {/* Tone */}
            <div
              style={{ ["--metric-i" as string]: 2 } as React.CSSProperties}
              className="analyze-metric-card bg-[var(--color-surface-raised)] border border-[var(--color-border)] rounded-[2px] p-5"
            >
              <h3 className="text-xs font-medium text-[var(--color-fg-muted)] uppercase tracking-wider mb-2">
                Tone
              </h3>
              <p className="text-lg font-bold text-[var(--color-fg)] capitalize mb-1">
                {analysis.tone.primary}
                <span className="text-sm font-normal text-[var(--color-fg-muted)]">
                  {" "}/ {analysis.tone.secondary}
                </span>
              </p>
              <div className="mt-2">
                <div className="flex items-center justify-between text-xs text-[var(--color-fg-muted)] mb-1">
                  <span>Casual</span>
                  <span>Formal</span>
                </div>
                <div className="h-2 bg-[var(--color-border)] rounded-[2px] overflow-hidden">
                  <div
                    className="formality-fill h-full bg-[var(--color-fg)] rounded-[2px]"
                    style={{ width: `${(analysis.tone.formality / 10) * 100}%` }}
                  />
                </div>
                <p className="text-xs text-[var(--color-fg-muted)] mt-1 text-center">
                  {analysis.tone.formality}/10
                </p>
              </div>
            </div>

            {/* Structure */}
            <div
              style={{ ["--metric-i" as string]: 3 } as React.CSSProperties}
              className="analyze-metric-card bg-[var(--color-surface-raised)] border border-[var(--color-border)] rounded-[2px] p-5"
            >
              <h3 className="text-xs font-medium text-[var(--color-fg-muted)] uppercase tracking-wider mb-2">
                Structure
              </h3>
              <p className="text-sm text-[var(--color-fg)] mb-1">
                Paragraphs: <span className="text-[var(--color-fg)] font-medium">{analysis.structure.avgParagraphLength}</span>
              </p>
              <div className="flex flex-wrap gap-2 mt-2">
                {analysis.structure.usesFragments && (
                  <span className="text-xs px-2 py-0.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[2px] text-[var(--color-fg-muted)]">
                    Uses fragments
                  </span>
                )}
                {analysis.structure.listHeavy && (
                  <span className="text-xs px-2 py-0.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[2px] text-[var(--color-fg-muted)]">
                    List-heavy
                  </span>
                )}
              </div>
              {analysis.structure.preferredTransitions.length > 0 && (
                <p className="text-xs text-[var(--color-fg-muted)] mt-2">
                  Transitions: {analysis.structure.preferredTransitions.join(", ")}
                </p>
              )}
            </div>
          </div>

          {/* Signature Words */}
          {analysis.vocabulary.signatureWords.length > 0 && (
            <div
              data-reveal-index="2"
              style={{ ["--reveal-i" as string]: 2 } as React.CSSProperties}
              className="bg-[var(--color-surface-raised)] border border-[var(--color-border)] rounded-[2px] p-5"
            >
              <h3 className="text-xs font-medium text-[var(--color-fg-muted)] uppercase tracking-wider mb-3">
                Signature Words
              </h3>
              <div className="flex flex-wrap gap-2">
                {analysis.vocabulary.signatureWords.map((word, i) => (
                  <span
                    key={word}
                    style={{ ["--tag-i" as string]: i } as React.CSSProperties}
                    className="signature-tag inline-block px-3 py-1.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[2px] text-[var(--color-brand)] text-sm font-medium"
                  >
                    {word}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Similar To */}
          {analysis.similarTo.length > 0 && (
            <div
              data-reveal-index="3"
              style={{ ["--reveal-i" as string]: 3 } as React.CSSProperties}
              className="bg-[var(--color-surface-raised)] border border-[var(--color-border)] rounded-[2px] p-5"
            >
              <h3 className="text-xs font-medium text-[var(--color-fg-muted)] uppercase tracking-wider mb-3">
                Your Writing Resembles
              </h3>
              <ul className="space-y-2">
                {analysis.similarTo.map((writer) => (
                  <li key={writer} className="text-[var(--color-fg)] text-sm leading-relaxed">
                    <span className="text-[var(--color-fg)] font-medium">{writer}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Strengths & Quirks */}
          <div
            data-reveal-index="4"
            style={{ ["--reveal-i" as string]: 4 } as React.CSSProperties}
            className="grid md:grid-cols-2 gap-4"
          >
            {analysis.personality.strengths.length > 0 && (
              <div className="bg-[var(--color-surface-raised)] border border-[var(--color-border)] rounded-[2px] p-5">
                <h3 className="text-xs font-medium text-[var(--color-fg-muted)] uppercase tracking-wider mb-3">
                  Strengths
                </h3>
                <ul className="space-y-1.5">
                  {analysis.personality.strengths.map((s) => (
                    <li key={s} className="text-sm text-[var(--color-fg)] flex items-start gap-2">
                      <span className="text-[var(--color-brand)] mt-0.5 shrink-0">+</span>
                      {s}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {analysis.personality.quirks.length > 0 && (
              <div className="bg-[var(--color-surface-raised)] border border-[var(--color-border)] rounded-[2px] p-5">
                <h3 className="text-xs font-medium text-[var(--color-fg-muted)] uppercase tracking-wider mb-3">
                  Quirks
                </h3>
                <ul className="space-y-1.5">
                  {analysis.personality.quirks.map((q) => (
                    <li key={q} className="text-sm text-[var(--color-fg)] flex items-start gap-2">
                      <span className="text-[var(--color-fg-muted)] mt-0.5 shrink-0">~</span>
                      {q}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* CTA Banner — graduation to full voice profile */}
          <div
            data-reveal-index="6"
            style={{ ["--reveal-i" as string]: 6 } as React.CSSProperties}
            className="bg-[var(--color-surface-raised)] border border-[var(--color-border)] rounded-[2px] p-5 sm:p-8 text-center"
          >
            <h3 className="font-[family-name:var(--font-display)] text-xl sm:text-2xl font-semibold mb-2">
              Keep this voice — build your full profile
            </h3>
            <p className="text-[var(--color-fg)] mb-5 max-w-lg mx-auto">
              We&apos;ll use this sample as your starting point. Add a few more and DoppelWriter writes new content in your voice.
            </p>
            <button
              onClick={handleSaveVoice}
              className="inline-block px-6 py-3 bg-[var(--color-fg)] text-[var(--color-surface)] hover:bg-[var(--color-brand)] rounded-[2px] font-semibold transition-colors"
            >
              {session?.user ? "Save This Voice →" : "Save This Voice — Sign Up Free"}
            </button>
          </div>
        </section>
      )}

      {/* Footer spacer when no results */}
      {!analysis && !loading && <div className="pb-24" />}
    </div>
  );
}
