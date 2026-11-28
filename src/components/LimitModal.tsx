"use client";

import { limitMessage } from "@/lib/free-cap";

interface LimitModalProps {
  used: number;
  limit: number;
  onClose: () => void;
}

// NO-PAID-TIERS-2: plain monthly-cap notice. No price, no paid plan.
export default function LimitModal({ used, limit, onClose }: LimitModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-fg)]/40 backdrop-blur-sm">
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] max-w-md w-full mx-4 p-8 text-center">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold mb-3 text-[var(--color-fg)]">
          Monthly limit reached
        </h2>
        <p className="text-[var(--color-fg-muted)] text-sm mb-6">{limitMessage(used, limit)}</p>
        <button
          onClick={onClose}
          className="w-full py-3 bg-[var(--color-fg)] text-[var(--color-surface)] hover:bg-[var(--color-brand)] uppercase tracking-[0.15em] text-sm font-medium transition-colors"
        >
          OK
        </button>
      </div>
    </div>
  );
}
