"use client";

import { useEffect, useState } from "react";

// Shown while the signed-in user's email is unverified (GET /api/usage -> emailVerified === false).
// `force` shows it immediately (e.g. after a 403 verify:true), with the server's message.
// NOTE: no resend button: there is no resend-verification endpoint yet (see handoff).
export default function VerifyBanner({ force, message }: { force?: boolean; message?: string }) {
  const [unverified, setUnverified] = useState(false);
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
    </div>
  );
}
