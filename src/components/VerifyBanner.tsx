"use client";

import { useEffect, useState } from "react";

// Shown while the signed-in user's email is unverified (GET /api/usage -> emailVerified === false).
// `force` shows it immediately (e.g. after a 403 verify:true), with the server's message.
// Resend button POSTs /api/auth/resend-verification (authed, rate-limited).
export default function VerifyBanner({ force, message }: { force?: boolean; message?: string }) {
  const [unverified, setUnverified] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [note, setNote] = useState("");
  async function resend() {
    setState("sending");
    try {
      const res = await fetch("/api/auth/resend-verification", { method: "POST" });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.alreadyVerified) { setState("sent"); setNote("Your email is already verified. Refresh the page."); }
      else if (res.ok) { setState("sent"); setNote("Sent. Check your inbox and spam folder."); }
      else { setState("error"); setNote(d.error || "Could not send the email. Please try again later."); }
    } catch {
      setState("error"); setNote("Could not send the email. Check your connection and try again.");
    }
  }
  useEffect(() => {
    let live = true;
    fetch("/api/usage")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && d && d.emailVerified === false) setUnverified(true); })
      .catch(() => {});
    return () => { live = false; };
  }, []);
  if (!force && !unverified) return null;
  return (
    <div role="alert" className="mb-4 px-4 py-2.5 bg-[var(--color-surface-raised)] border border-[var(--color-brand)] text-sm text-[var(--color-fg)]">
      {message || "Please verify your email to continue."} Open the verification link we sent to your inbox (check spam), then come back and pick a voice.
      <button
        type="button"
        onClick={resend}
        disabled={state === "sending"}
        className="ml-3 underline text-[var(--color-brand)] hover:text-[var(--color-fg)] disabled:opacity-50"
      >
        {state === "sending" ? "Sending..." : "Resend email"}
      </button>
      {note && <span className="ml-3" aria-live="polite">{note}</span>}
    </div>
  );
}
