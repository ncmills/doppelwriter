"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import dynamic from "next/dynamic";
import StreamingOutput from "./StreamingOutput";

const DiffView = dynamic(() => import("./DiffView"), { ssr: false });
const RichEditor = dynamic(() => import("./RichEditor"), { ssr: false });
import { FREE_MONTHLY_EDIT_CAP, parseMonthlyCap } from "@/lib/free-cap";
const LimitModal = dynamic(() => import("./LimitModal"), { ssr: false });
import { trackEvent, trackFirstGeneration, trackShare, trackEdit, trackGenerate, trackAcceptEdit, trackRevisionRequested, trackCopyOutput, trackDownloadOutput, trackLimitModalShown, trackResultShown } from "@/lib/analytics";
import { WORD_COUNT_MIN, WORD_COUNT_MAX } from "@/lib/generate-input";

interface DiffChunk { value: string; added?: boolean; removed?: boolean; }

export default function Workspace({ profileId, profileName, defaultMode }: { profileId: number; profileName: string; defaultMode?: "edit" | "generate" }) {
  const [mode, setMode] = useState<"edit" | "generate">(defaultMode || "edit");
  const [draft, setDraft] = useState("");
  const [brief, setBrief] = useState("");
  const [output, setOutput] = useState("");
  const [diffChunks, setDiffChunks] = useState<DiffChunk[]>([]);
  const [loading, setLoading] = useState(false);
  const [showDiff, setShowDiff] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [instructions, setInstructions] = useState("");
  const [wordCount, setWordCount] = useState("");
  const [error, setError] = useState("");
  const [learningCount, setLearningCount] = useState(0);
  const [showOptions, setShowOptions] = useState(false);
  const [emailVerified, setEmailVerified] = useState<boolean | null>(null);
  const [doneMode, setDoneMode] = useState(false);
  const [finalText, setFinalText] = useState("");
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [usageCount, setUsageCount] = useState<number | null>(null);
  const [usageLimit, setUsageLimit] = useState(FREE_MONTHLY_EDIT_CAP);
  const [usageNudge, setUsageNudge] = useState("");
  const [shareUrl, setShareUrl] = useState("");
  const [sharing, setSharing] = useState(false);
  const [referralCopied, setReferralCopied] = useState(false);
  // Track the AI's raw output so we can compare against user edits
  const aiOutputRef = useRef("");

  // Check email verification status
  useEffect(() => {
    fetch("/api/usage").then((r) => r.json()).then((data) => {
      if (data.emailVerified !== undefined) setEmailVerified(data.emailVerified);
    }).catch(() => {});
  }, []);

  const handleStream = useCallback(async (url: string, body: Record<string, unknown>): Promise<string> => {
    setLoading(true);
    setOutput("");
    setDiffChunks([]);
    setShowDiff(false);
    setError("");

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (res.status === 429) {
      // Only the monthly cap opens the limit modal; the per-minute rate limit shows its own message.
      const data = await res.json().catch(() => null);
      const cap = parseMonthlyCap(data);
      if (cap) {
        setUsageCount(cap.used);
        setUsageLimit(cap.limit);
        setShowLimitModal(true);
        trackLimitModalShown();
      } else {
        setError(data?.error || "Too many requests. Please wait a moment.");
      }
      setLoading(false);
      return "";
    }

    if (!res.ok) {
      // Any non-OK body is JSON {error}, never draft text: show it as an error, keep the draft pane clean.
      let msg = "Something went wrong. Please try again.";
      try {
        const data = await res.json();
        if (data && typeof data.error === "string" && data.error) msg = data.error;
      } catch { /* non-JSON body: keep the generic message */ }
      setError(msg);
      setLoading(false);
      return "";
    }

    const reader = res.body?.getReader();
    const decoder = new TextDecoder();
    let full = "";
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        full += decoder.decode(value, { stream: true });
        setOutput(full);
      }
    }
    setLoading(false);
    if (full) trackResultShown(url.includes("generate") ? "generate" : "edit");
    // Notify UsageBar to refresh and check for nudges
    window.dispatchEvent(new Event("dw:usage-changed"));
    fetch("/api/usage").then((r) => r.json()).then((data) => {
      if (data.plan === "free") {
        setUsageCount(data.used);
        if (typeof data.limit === "number") setUsageLimit(data.limit);
        const remaining = data.limit - data.used;
        if (remaining <= 0) { setShowLimitModal(true); trackLimitModalShown(); }
        else setUsageNudge("");
      }
      // Track first generation
      if (data.used === 1) trackFirstGeneration();
    }).catch(() => {});
    return full;
  }, []);

  const handleEdit = useCallback(async () => {
    if (!draft) return;
    trackEdit(profileName);
    const result = await handleStream("/api/editor", { draft, profileId, instructions: instructions || undefined });
    if (result) {
      aiOutputRef.current = result; // Store AI's raw output for comparison
      const diffRes = await fetch("/api/diff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ original: draft, edited: result }),
      });
      const { diff } = await diffRes.json();
      setDiffChunks(diff);
      setShowDiff(true);
    }
  }, [draft, profileId, instructions, handleStream]);

  const handleGenerate = useCallback(async () => {
    if (!brief) return;
    trackGenerate(profileName);
    await handleStream("/api/generate", {
      brief, profileId,
      wordCount: wordCount ? Number(wordCount) : undefined,
      instructions: instructions || undefined,
    });
  }, [brief, profileId, wordCount, instructions, handleStream]);

  const handleRevise = useCallback(async () => {
    if (!feedback) return;
    trackRevisionRequested();
    const prevOutput = output;

    // Record the revision feedback as a learning signal
    fetch("/api/editor/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profileId,
        aiOutput: prevOutput,
        userVersion: prevOutput, // Will be replaced by new output
        correctionType: "revision_feedback",
        revisionFeedback: feedback,
      }),
    }).then(() => setLearningCount((c) => c + 1));

    const result = await handleStream("/api/editor/revise", {
      original: draft, currentEdit: prevOutput, feedback, profileId,
    });
    if (result) {
      aiOutputRef.current = result;
      const diffRes = await fetch("/api/diff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ original: draft, edited: result }),
      });
      const { diff } = await diffRes.json();
      setDiffChunks(diff);
      setShowDiff(true);
    }
    setFeedback("");
  }, [draft, output, feedback, profileId, handleStream]);

  const handleSave = useCallback(async () => {
    const content = output || draft;
    if (!content) return;
    await fetch("/api/drafts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: (mode === "generate" ? brief : content).split("\n")[0]?.slice(0, 60) || "Untitled",
        profileId, mode, brief: mode === "generate" ? brief : undefined, content,
      }),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }, [draft, output, brief, profileId, mode]);

  const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.name.endsWith(".docx")) {
      const formData = new FormData();
      formData.append("file", file);
      // Get HTML version for rich editing
      const res = await fetch("/api/parse-docx", { method: "POST", body: formData });
      const data = await res.json();
      setDraft(data.html || data.text);
    } else {
      setDraft(await file.text());
    }
    e.target.value = "";
  }, []);

  const handleDownload = useCallback(() => {
    const content = output || draft;
    if (!content) return;
    trackDownloadOutput();
    // Export as HTML file with basic styling
    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
body { font-family: Georgia, serif; max-width: 700px; margin: 2em auto; line-height: 1.6; color: #1a1a1a; padding: 0 1em; }
h1 { font-size: 1.5em; } h2 { font-size: 1.3em; } h3 { font-size: 1.1em; }
</style></head><body>${content}</body></html>`;
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "doppelwriter-draft.html";
    a.click();
    URL.revokeObjectURL(url);
  }, [draft, output]);

  // Smart correction tracking — detects if user edited the AI output before accepting
  const handleAccept = useCallback(async () => {
    const aiRaw = aiOutputRef.current;
    const userFinal = output;

    if (aiRaw && userFinal) {
      const wasEdited = aiRaw !== userFinal;
      fetch("/api/editor/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileId,
          aiOutput: aiRaw,
          userVersion: userFinal,
          correctionType: wasEdited ? "manual_edit" : "accept",
        }),
      }).then(() => setLearningCount((c) => c + 1));
    }

    trackAcceptEdit();
    setDraft(output);
    setOutput("");
    setDiffChunks([]);
    setShowDiff(false);
    aiOutputRef.current = "";
  }, [output, profileId]);

  const handleDone = useCallback(() => {
    const text = output || draft;
    if (!text) return;

    // Record correction if there's an AI output being accepted
    const aiRaw = aiOutputRef.current;
    if (aiRaw && output) {
      const wasEdited = aiRaw !== output;
      fetch("/api/editor/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileId,
          aiOutput: aiRaw,
          userVersion: output,
          correctionType: wasEdited ? "manual_edit" : "accept",
        }),
      }).then(() => setLearningCount((c) => c + 1));
    }

    // Convert plain text to formatted HTML paragraphs
    const formatted = text
      .split(/\n\n+/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`)
      .join("");

    setFinalText(formatted);
    setDoneMode(true);
    aiOutputRef.current = "";
  }, [output, draft, profileId]);

  const handleCopy = useCallback(async () => {
    // Create a temp element to get clean text from HTML
    const el = document.createElement("div");
    el.innerHTML = finalText;
    const plainText = el.innerText;
    await navigator.clipboard.writeText(plainText);
    setCopied(true);
    trackCopyOutput();
    setTimeout(() => setCopied(false), 2000);
  }, [finalText]);

  const handleCopyFormatted = useCallback(async () => {
    // Copy as rich text (HTML) so it pastes with formatting in Google Docs, Word, etc.
    const blob = new Blob([finalText], { type: "text/html" });
    const plainBlob = new Blob([new DOMParser().parseFromString(finalText, "text/html").body.innerText], { type: "text/plain" });
    await navigator.clipboard.write([
      new ClipboardItem({ "text/html": blob, "text/plain": plainBlob }),
    ]);
    setCopied(true);
    trackCopyOutput();
    setTimeout(() => setCopied(false), 2000);
  }, [finalText]);

  const handleBackToEdit = useCallback(() => {
    setDraft(new DOMParser().parseFromString(finalText, "text/html").body.innerText);
    setOutput("");
    setDiffChunks([]);
    setShowDiff(false);
    setDoneMode(false);
    setFinalText("");
  }, [finalText]);

  const handleShare = useCallback(async () => {
    const content = finalText || output || draft;
    if (!content || sharing) return;
    setSharing(true);
    try {
      const res = await fetch("/api/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, voiceName: profileName }),
      });
      const { url } = await res.json();
      setShareUrl(url);
      await navigator.clipboard.writeText(url);
      trackShare();
    } catch { /* ignore */ }
    setSharing(false);
  }, [finalText, output, draft, profileName, sharing]);

  const copyReferralLink = useCallback(async () => {
    try {
      const res = await fetch("/api/referral");
      if (res.ok) {
        const data = await res.json();
        await navigator.clipboard.writeText(`https://doppelwriter.com?ref=${data.code}`);
      } else {
        // Fallback if no referral code exists
        await navigator.clipboard.writeText("https://doppelwriter.com");
      }
    } catch {
      // TODO: handle case where referral endpoint is unavailable
      await navigator.clipboard.writeText("https://doppelwriter.com");
    }
    setReferralCopied(true);
    setTimeout(() => setReferralCopied(false), 2000);
  }, []);

  return (
    <div>
      {/* Monthly limit notice */}
      {showLimitModal && (
        <LimitModal used={usageCount ?? usageLimit} limit={usageLimit} onClose={() => setShowLimitModal(false)} />
      )}
      {/* Share URL toast */}
      {shareUrl && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-2.5 bg-[var(--color-fg)] text-[var(--color-surface)] text-sm font-medium uppercase tracking-[0.15em] flex items-center gap-2">
          Link copied
          <button onClick={() => setShareUrl("")} className="text-[var(--color-surface-raised)] hover:text-[var(--color-surface)] ml-2">&times;</button>
        </div>
      )}
      {/* Save toast */}
      {saved && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-2.5 bg-[var(--color-fg)] text-[var(--color-surface)] text-sm font-medium uppercase tracking-[0.15em]">
          Saved to drafts
        </div>
      )}
      {/* Email verification banner */}
      {emailVerified === false && (
        <div className="mb-4 px-4 py-2.5 bg-[var(--color-surface-raised)] border border-[var(--color-brand)] flex items-center justify-between">
          <span className="text-[var(--color-fg)] text-sm">Verify your email to keep using DoppelWriter. Check your inbox for the verification link.</span>
          <button
            onClick={async () => {
              try {
                const res = await fetch("/api/auth/resend-verification", { method: "POST" });
                const d = await res.json().catch(() => ({}));
                if (res.ok) alert(d.alreadyVerified ? "Your email is already verified. Refresh the page." : "Verification email sent. Check your inbox and spam.");
                else alert(d.error || "Could not send the email. Please try again later.");
              } catch {
                alert("Could not send the email. Check your connection and try again.");
              }
            }}
            className="text-xs text-[var(--color-brand)] hover:text-[var(--color-fg)] underline shrink-0 ml-4 uppercase tracking-[0.15em]"
          >
            Resend email
          </button>
        </div>
      )}
      {/* Done mode — clean formatted final view */}
      {doneMode ? (
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-3">
            <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-[var(--color-fg)]">Final Draft</h2>
            <div className="flex flex-wrap gap-2">
              <button onClick={handleBackToEdit} className="px-3 py-2 border border-[var(--color-border)] hover:border-[var(--color-fg)] text-xs uppercase tracking-[0.15em] text-[var(--color-fg-muted)] hover:text-[var(--color-fg)] transition-colors">
                Back to Edit
              </button>
              <button onClick={handleCopy} className="px-3 py-2 border border-[var(--color-border)] hover:border-[var(--color-fg)] text-xs uppercase tracking-[0.15em] text-[var(--color-fg-muted)] hover:text-[var(--color-fg)] transition-colors">
                {copied ? "Copied" : "Copy Text"}
              </button>
              <button onClick={handleCopyFormatted} className="px-3 py-2 border border-[var(--color-border)] hover:border-[var(--color-fg)] text-xs uppercase tracking-[0.15em] text-[var(--color-fg-muted)] hover:text-[var(--color-fg)] transition-colors">
                {copied ? "Copied" : "Copy Formatted"}
              </button>
              <button onClick={handleDownload} className="px-3 py-2 border border-[var(--color-border)] hover:border-[var(--color-fg)] text-xs uppercase tracking-[0.15em] text-[var(--color-fg-muted)] hover:text-[var(--color-fg)] transition-colors">
                Download
              </button>
              <button onClick={handleShare} disabled={sharing} className="px-3 py-2 border border-[var(--color-border)] hover:border-[var(--color-fg)] text-xs uppercase tracking-[0.15em] text-[var(--color-fg-muted)] hover:text-[var(--color-fg)] transition-colors disabled:opacity-50">
                {sharing ? "Sharing..." : shareUrl ? "Shared" : "Share"}
              </button>
              <button onClick={handleSave} className="px-4 py-2 bg-[var(--color-fg)] text-[var(--color-surface)] hover:bg-[var(--color-brand)] text-xs uppercase tracking-[0.15em] font-medium transition-colors">
                Save
              </button>
            </div>
          </div>
          <hr className="rule mb-4" />
          <div
            className="max-w-none bg-[var(--color-surface)] border border-[var(--color-border)] p-4 sm:p-8 min-h-[300px] sm:min-h-[500px] leading-relaxed text-[var(--color-fg)] font-[family-name:var(--font-display)]"
            dangerouslySetInnerHTML={{ __html: finalText }}
          />
          <div className="mt-6 p-4 bg-[var(--color-surface-raised)] border border-[var(--color-border)] flex items-center justify-between">
            <div>
              <p className="text-sm text-[var(--color-fg)]">Know someone who&apos;d love this?</p>
              <p className="text-xs text-[var(--color-fg-muted)]">Share DoppelWriter &mdash; they get 5 free uses</p>
            </div>
            <button onClick={copyReferralLink} className="px-4 py-2 border border-[var(--color-border)] hover:border-[var(--color-fg)] text-xs uppercase tracking-[0.15em] text-[var(--color-fg-muted)] hover:text-[var(--color-fg)] transition-colors">
              {referralCopied ? "Copied" : "Copy Invite Link"}
            </button>
          </div>
        </div>
      ) : (
      <>
      {/* Top bar — minimal: mode toggle + actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-3">
        <div className="flex items-center gap-3">
          <div className="flex border border-[var(--color-border)] p-0.5 bg-[var(--color-surface)]">
            <button onClick={() => setMode("edit")}
              className={`px-4 py-2 text-xs uppercase tracking-[0.15em] transition-colors ${mode === "edit" ? "bg-[var(--color-fg)] text-[var(--color-surface)]" : "text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]"}`}>
              Edit
            </button>
            <button onClick={() => setMode("generate")}
              className={`px-4 py-2 text-xs uppercase tracking-[0.15em] transition-colors ${mode === "generate" ? "bg-[var(--color-fg)] text-[var(--color-surface)]" : "text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]"}`}>
              Generate
            </button>
          </div>
          <button onClick={() => setShowOptions(!showOptions)}
            className="text-xs text-[var(--color-fg-muted)] hover:text-[var(--color-fg)] uppercase tracking-[0.15em] transition-colors">
            {showOptions ? "Hide options" : "Options"}
          </button>
          {learningCount > 0 && (
            <span className="text-xs text-[var(--color-fg-muted)] hidden sm:inline">{learningCount} edit{learningCount !== 1 ? "s" : ""} learned</span>
          )}
        </div>
        <div className="flex gap-2">
          <button onClick={handleDownload} className="px-3 py-2 border border-[var(--color-border)] hover:border-[var(--color-fg)] text-xs uppercase tracking-[0.15em] transition-colors text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]">
            Download
          </button>
          {output && (
            <button onClick={handleShare} disabled={sharing} className="px-3 py-2 border border-[var(--color-border)] hover:border-[var(--color-fg)] text-xs uppercase tracking-[0.15em] transition-colors text-[var(--color-fg-muted)] hover:text-[var(--color-fg)] disabled:opacity-50">
              {sharing ? "Sharing..." : shareUrl ? "Shared" : "Share"}
            </button>
          )}
          <button onClick={handleSave} className="px-4 py-2 border border-[var(--color-fg)] bg-[var(--color-fg)] text-[var(--color-surface)] hover:bg-[var(--color-brand)] hover:border-[var(--color-brand)] text-xs uppercase tracking-[0.15em] transition-colors">
            Save
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-[var(--color-surface-raised)] border border-[var(--color-brand)] text-[var(--color-brand)] text-sm">
          {error}
        </div>
      )}


      {/* Collapsible options — progressive disclosure */}
      {showOptions && (
        <div className="mb-4 p-3 bg-[var(--color-surface-raised)] border border-[var(--color-border)] space-y-3">
          <input type="text" value={instructions} onChange={(e) => setInstructions(e.target.value)}
            placeholder={mode === "edit" ? "Instructions (e.g., 'tighten it up', 'more confident')" : "Special instructions for the draft"}
            className="w-full px-3 py-2 bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-fg)] placeholder-[var(--color-fg-muted)] focus:outline-none text-sm" />
          {mode === "generate" && (
            <input type="number" min={WORD_COUNT_MIN} max={WORD_COUNT_MAX} step={1} value={wordCount} onChange={(e) => setWordCount(e.target.value)}
              placeholder="Target word count (e.g., 500)"
              className="w-full px-3 py-2 bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-fg)] placeholder-[var(--color-fg-muted)] focus:outline-none text-sm" />
          )}
        </div>
      )}

      {mode === "edit" ? (
        <>
          {/* Edit action bar — at the top */}
          <div className="flex flex-col sm:flex-row flex-wrap gap-3 mb-4">
            <button onClick={handleEdit} disabled={!draft || loading}
              className="px-6 py-2.5 bg-[var(--color-fg)] text-[var(--color-surface)] hover:bg-[var(--color-brand)] uppercase tracking-[0.15em] text-xs font-medium transition-colors disabled:opacity-40 w-full sm:w-auto">
              {loading ? "Rewriting..." : "Edit in This Voice"}
            </button>
            {output && !loading && (
              <div className="flex flex-col sm:flex-row gap-2 flex-1">
                <input type="text" value={feedback} onChange={(e) => setFeedback(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleRevise()} placeholder="Tell it how to revise..."
                  className="flex-1 px-4 py-2.5 bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-fg)] placeholder-[var(--color-fg-muted)] focus:outline-none" />
                <div className="flex gap-2">
                  <button onClick={handleRevise} disabled={!feedback}
                    className="flex-1 sm:flex-initial px-4 py-2.5 border border-[var(--color-border)] hover:border-[var(--color-fg)] text-xs uppercase tracking-[0.15em] text-[var(--color-fg-muted)] hover:text-[var(--color-fg)] transition-colors disabled:opacity-40">Revise</button>
                  <button onClick={handleDone}
                    className="flex-1 sm:flex-initial px-5 py-2.5 bg-[var(--color-brand)] text-[var(--color-surface)] hover:bg-[var(--color-fg)] uppercase tracking-[0.15em] text-xs font-medium transition-colors">Done</button>
                </div>
              </div>
            )}
          </div>

          {/* Edit mode: two columns */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-xs font-medium text-[var(--color-fg-muted)] uppercase tracking-[0.15em]">Your Draft</h2>
                <label className="text-xs text-[var(--color-brand)] hover:text-[var(--color-fg)] uppercase tracking-[0.15em] cursor-pointer">
                  Upload file
                  <input type="file" accept=".docx,.txt,.md" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>
              <div className="flex-1 min-h-[250px] sm:min-h-[400px] bg-[var(--color-surface)] border border-[var(--color-border)] overflow-hidden">
              <RichEditor
                value={draft}
                onChange={setDraft}
                placeholder="Paste your draft here..."
              />
            </div>
            </div>
            <div className="flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-xs font-medium text-[var(--color-fg-muted)] uppercase tracking-[0.15em]">{showDiff ? "Changes" : "Output"}</h2>
                {output && (
                  <div className="flex gap-2">
                    <button onClick={() => setShowDiff(!showDiff)} className="text-xs text-[var(--color-fg-muted)] hover:text-[var(--color-fg)] uppercase tracking-[0.15em]">
                      {showDiff ? "Clean" : "Diff"}
                    </button>
                    <button onClick={handleAccept} className="text-xs text-[var(--color-brand)] hover:text-[var(--color-fg)] uppercase tracking-[0.15em]">Accept &amp; Keep Editing</button>
                  </div>
                )}
              </div>
              <div className="flex-1 min-h-[250px] sm:min-h-[400px] bg-[var(--color-surface)] border border-[var(--color-border)] overflow-auto">
                {showDiff && diffChunks.length > 0 ? (
                  <div className="p-4"><DiffView chunks={diffChunks} /></div>
                ) : loading ? (
                  <div className="p-4"><StreamingOutput text={output} loading={loading} /></div>
                ) : output ? (
                  <textarea
                    value={output}
                    onChange={(e) => setOutput(e.target.value)}
                    className="w-full h-full min-h-[250px] sm:min-h-[400px] p-4 bg-transparent text-[var(--color-fg)] resize-none focus:outline-none leading-relaxed"
                  />
                ) : (
                  <div className="p-4"><StreamingOutput text="" loading={false} /></div>
                )}
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Generate mode: brief left, output right */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 mb-4">
            <div className="space-y-4">
              <textarea value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="Describe what you want to write..."
                className="w-full min-h-[200px] sm:min-h-[300px] p-4 bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-fg)] placeholder-[var(--color-fg-muted)] resize-none focus:outline-none leading-relaxed" />
              <div>
                <label className="block text-xs font-medium text-[var(--color-fg-muted)] uppercase tracking-[0.15em] mb-2">Target word count</label>
                <input type="number" min={WORD_COUNT_MIN} max={WORD_COUNT_MAX} step={1} value={wordCount} onChange={(e) => setWordCount(e.target.value)} placeholder="e.g., 500"
                  className="w-full px-4 py-2 bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-fg)] placeholder-[var(--color-fg-muted)] focus:outline-none" />
              </div>
              <button onClick={handleGenerate} disabled={!brief || loading}
                className="w-full py-3 bg-[var(--color-fg)] text-[var(--color-surface)] hover:bg-[var(--color-brand)] uppercase tracking-[0.15em] text-xs font-medium transition-colors disabled:opacity-40">
                {loading ? "Writing..." : "Generate Draft"}
              </button>
            </div>
            <div className="flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-xs font-medium text-[var(--color-fg-muted)] uppercase tracking-[0.15em]">Output</h2>
                <div className="flex items-center gap-3">
                  {output && <span className="text-xs text-[var(--color-fg-muted)] font-mono">{output.split(/\s+/).length} words</span>}
                  {output && !loading && (
                    <button onClick={handleDone}
                      className="px-4 py-1 bg-[var(--color-brand)] text-[var(--color-surface)] hover:bg-[var(--color-fg)] text-xs uppercase tracking-[0.15em] font-medium transition-colors">Done</button>
                  )}
                </div>
              </div>
              <div className="flex-1 min-h-[250px] sm:min-h-[400px] p-4 bg-[var(--color-surface)] border border-[var(--color-border)] overflow-auto">
                <StreamingOutput text={output} loading={loading} />
              </div>
            </div>
          </div>
        </>
      )}
      </>
      )}
    </div>
  );
}
