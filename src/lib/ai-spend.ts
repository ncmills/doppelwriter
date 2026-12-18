/**
 * Per-site daily AI spend ceiling (2.00 USD per UTC day; ANSWERS-1218-G, UNBLOCK-ALL-1218).
 * Counts real usage from the model's token counts, priced from the measured table below.
 * Prices: https://platform.claude.com/docs/en/models/sonnet-5-5/overview (checked 2026-12-18).
 */
import { sql } from "@/lib/db";

export const SITE = "doppelwriter";
export const DAILY_CEILING_USD = 2.0;

export const CEILING_MESSAGE =
  "Free demo is paused for today. Try again tomorrow.";

/** USD per million tokens. */
const PRICE_PER_MTOK: Record<string, { in: number; out: number; cacheW: number; cacheR: number }> = {
  "claude-sonnet-5-5": { in: 2, out: 10, cacheW: 2.5, cacheR: 0.1 },
};

// Unknown models are priced at the most expensive listed rate, so a new model cannot slip under the ceiling.
const FALLBACK = { in: 10, out: 10, cacheW: 2.5, cacheR: 0.1 };

export interface TokenUsage {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}

const n = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** USD cost of one model call from its token usage. */
export function costUsd(model: string, usage: TokenUsage | null | undefined): number {
  const p = PRICE_PER_MTOK[model] ?? FALLBACK;
  const u = usage ?? {};
  const usd =
    (n(u.input_tokens) * p.in +
      n(u.output_tokens) * p.out +
      n(u.cache_creation_input_tokens) * p.cacheW +
      n(u.cache_read_input_tokens) * p.cacheR) /
    1_000_000;
  return usd;
}

/** True once spend has reached the ceiling. */
export function isOverCeiling(spentUsd: number, ceiling: number = DAILY_CEILING_USD): boolean {
  return spentUsd >= ceiling;
}

/** Spend so far today (UTC) for this site. */
export async function spentTodayUsd(): Promise<number> {
  const db = sql();
  const rows = await db`
    SELECT usd FROM ai_spend_daily
    WHERE day = (now() AT TIME ZONE 'UTC')::date AND site = ${SITE}
  `;
  return rows.length ? Number(rows[0].usd) : 0;
}

/** Add one call's cost to today's total (UTC). Never throws into the response path. */
export async function recordSpend(usd: number): Promise<void> {
  try {
    const db = sql();
    await db`
      INSERT INTO ai_spend_daily (day, site, calls, usd)
      VALUES ((now() AT TIME ZONE 'UTC')::date, ${SITE}, 1, ${usd})
      ON CONFLICT (day, site)
      DO UPDATE SET calls = ai_spend_daily.calls + 1, usd = ai_spend_daily.usd + EXCLUDED.usd
    `;
  } catch (e) {
    console.error("[ai-spend] record failed", e);
  }
}
