/**
 * The daily dollar limit on AI: $5 for this site per UTC day (COST-CARD-1224, CARD-1800-1228).
 * Every model call reserves its estimated cost BEFORE the call, in one conditional upsert on
 * ai_spend_daily (so two at once cannot both take the last of the money), and settles to the real
 * cost AFTER it. No room, or the table cannot be read after 6 s of tries: no call.
 *
 * A missing table is made here, once per process, by the approved statement in
 * migrations/0002_ai_spend_daily.sql (DWNIGHT2). If that cannot be done either, every call refuses
 * after the same 6 seconds: signed-in and visitor alike. No path makes a call without a limit.
 * Prices per million tokens checked 2026-12-10 (platform.claude.com pricing).
 */
import type Anthropic from "@anthropic-ai/sdk";
import { sql } from "@/lib/db";

export const SITE = "doppelwriter";
export const DAILY_CEILING_USD = 5;

export const CEILING_MESSAGE = "We've reached today's AI limit. Please try again tomorrow.";
export const STORE_DOWN_MESSAGE = "This isn't available right now. Please try again shortly.";

/** USD per million tokens. */
const PRICE_PER_MTOK: Record<string, { in: number; out: number; cacheW: number; cacheR: number }> = {
  "claude-sonnet-5-5": { in: 2, out: 10, cacheW: 2.5, cacheR: 0.1 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5, cacheW: 0.125, cacheR: 0.01 }, // prompts up to 100K tokens
};

// A model not listed (ANTHROPIC_MODEL override) is priced high, so it cannot slip under the limit.
const FALLBACK = { in: 10, out: 10, cacheW: 2.5, cacheR: 0.1 };

export interface TokenUsage {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}

/** What the estimate is made from: the request about to be sent. */
export interface AiRequest {
  model: string;
  max_tokens: number;
  system?: unknown;
  messages: unknown;
}

/**
 * `visitor`: nobody is signed in. Kept so call sites read the same; it no longer changes the
 * outcome: the limit and the refusal are the same for everyone (DWNIGHT2).
 */
export interface AiOptions {
  visitor?: boolean;
}

/** No call was made. The message is plain words that can be shown as they are. */
export class AiRefusal extends Error {}
export class AiLimitError extends AiRefusal {
  constructor() {
    super(CEILING_MESSAGE);
  }
}
export class AiStoreError extends AiRefusal {
  constructor(cause?: unknown) {
    super(STORE_DOWN_MESSAGE, { cause });
  }
}

/** The answer to send for a refused call, or null when `err` is something else. */
export function refusalResponse(err: unknown): Response | null {
  if (!(err instanceof AiRefusal)) return null;
  return Response.json({ error: err.message }, { status: 503 });
}

const n = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const roundUp = (usd: number): number => Math.ceil(usd * 1e6) / 1e6; // the column keeps 6 places

/** USD cost of one model call from its token usage. */
export function costUsd(model: string, usage: TokenUsage | null | undefined): number {
  const p = PRICE_PER_MTOK[model] ?? FALLBACK;
  const u = usage ?? {};
  return (
    (n(u.input_tokens) * p.in +
      n(u.output_tokens) * p.out +
      n(u.cache_creation_input_tokens) * p.cacheW +
      n(u.cache_read_input_tokens) * p.cacheR) /
    1_000_000
  );
}

/** About 3 characters a token, priced as a cache write, plus the whole output allowance. */
function estimateUsd(req: AiRequest): number {
  const p = PRICE_PER_MTOK[req.model] ?? FALLBACK;
  const chars = JSON.stringify([req.system ?? "", req.messages]).length;
  return roundUp(((chars / 3) * p.cacheW + req.max_tokens * p.out) / 1_000_000);
}

/** Tries together, one try, and the pause between tries. */
const STORE_PATIENCE_MS = 6000;
const STORE_TRY_MS = 2500;
const STORE_PAUSE_MS = 250;

const isMissingTable = (e: unknown): boolean => (e as { code?: unknown } | null)?.code === "42P01";

/**
 * Runs the approved statement from migrations/0002_ai_spend_daily.sql once per process (a test
 * checks the text word for word). Callers that arrive together share one run. A failed run is
 * forgotten, so the next caller tries it again. The statement is a literal: no interpolation, so
 * the driver sends it as SQL, not as a bound parameter.
 */
let tableReady: Promise<void> | null = null;
export function ensureAiSpendTable(): Promise<void> {
  if (!tableReady) {
    tableReady = Promise.resolve(
      sql()`
        CREATE TABLE IF NOT EXISTS ai_spend_daily (
          day    date          NOT NULL,
          site   text          NOT NULL DEFAULT 'doppelwriter',
          calls  integer       NOT NULL DEFAULT 0,
          usd    numeric(12,6) NOT NULL DEFAULT 0,
          PRIMARY KEY (day, site)
        )
      `,
    ).then(
      () => undefined,
      (err) => {
        tableReady = null;
        throw err;
      },
    );
  }
  return tableReady;
}

async function within<T>(ms: number, work: PromiseLike<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("database did not answer")), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Retries `op` until it answers or 6 seconds have passed (then AiStoreError). A missing table is
 * made first (ensureAiSpendTable) and `op` runs again. A try that timed out may still land, which
 * counts that reservation twice: it errs toward refusing, never toward overspending.
 */
async function withStoreTries<T>(op: () => PromiseLike<T>): Promise<T> {
  const deadline = Date.now() + STORE_PATIENCE_MS;
  for (;;) {
    try {
      return await within(Math.min(STORE_TRY_MS, deadline - Date.now()), op());
    } catch (err) {
      if (Date.now() + STORE_PAUSE_MS >= deadline) {
        console.error("[ai-spend] table unreadable, refusing", err);
        throw new AiStoreError(err);
      }
      if (isMissingTable(err)) {
        try {
          await within(Math.min(STORE_TRY_MS, deadline - Date.now()), ensureAiSpendTable());
          continue; // made: read or reserve again at once
        } catch (createErr) {
          console.error("[ai-spend] could not create ai_spend_daily", createErr);
        }
      }
      await new Promise((r) => setTimeout(r, STORE_PAUSE_MS));
    }
  }
}

/** A look before a route does any work. It reserves nothing: the reservation is the strict gate. */
export async function assertAiRoom(_opts: AiOptions = {}): Promise<void> {
  const rows = await withStoreTries(
    () => sql()`
      SELECT usd FROM ai_spend_daily
      WHERE day = (now() AT TIME ZONE 'UTC')::date AND site = ${SITE}
    `,
  );
  if (Number((rows as { usd: unknown }[])[0]?.usd ?? 0) >= DAILY_CEILING_USD) throw new AiLimitError();
}

export interface AiHold {
  /** The call finished: replace the estimate with the real cost. No usage: the estimate stands. */
  settle(usage: TokenUsage | null | undefined): Promise<void>;
  /** The call threw. */
  failed(err: unknown): Promise<void>;
}

/** Takes the estimate from today's money, or throws an AiRefusal. */
export async function reserveAiSpend(req: AiRequest, _opts: AiOptions = {}): Promise<AiHold> {
  const estimate = estimateUsd(req);
  if (!(estimate <= DAILY_CEILING_USD)) throw new AiLimitError();

  const rows = await withStoreTries(
    () => sql()`
      INSERT INTO ai_spend_daily (day, site, calls, usd)
      SELECT (now() AT TIME ZONE 'UTC')::date, ${SITE}, 1, ${estimate}::numeric
      WHERE ${estimate}::numeric <= ${DAILY_CEILING_USD}::numeric
      ON CONFLICT (day, site)
      DO UPDATE SET calls = ai_spend_daily.calls + 1, usd = ai_spend_daily.usd + EXCLUDED.usd
      WHERE ai_spend_daily.usd + EXCLUDED.usd <= ${DAILY_CEILING_USD}::numeric
      RETURNING day::text AS day
    `,
  );
  const day = (rows as { day: string }[])[0]?.day;
  if (!day) {
    console.warn("[ai-spend] daily limit reached, call refused");
    throw new AiLimitError();
  }

  // Settle the day the money was taken from, even if midnight passed during the call.
  const adjust = async (delta: number) => {
    try {
      // One try: a second could count the difference twice.
      await within(
        STORE_TRY_MS,
        sql()`
          UPDATE ai_spend_daily SET usd = GREATEST(0, usd + ${delta}::numeric)
          WHERE day = ${day}::date AND site = ${SITE}
        `,
      );
    } catch (err) {
      console.error("[ai-spend] settle failed, the estimate stands", err);
    }
  };

  return {
    async settle(usage) {
      if (typeof usage?.input_tokens !== "number" || typeof usage.output_tokens !== "number") return;
      await adjust(roundUp(costUsd(req.model, usage)) - estimate);
    },
    async failed(err) {
      // A status code means the provider turned the request away: nothing billed. Anything else
      // (a timeout, a dropped connection) may have been billed, so the reservation stands.
      if (typeof (err as { status?: unknown } | null)?.status === "number") await adjust(-estimate);
    },
  };
}

/** Reserve, call, settle. */
export async function withAiCeiling<T extends { usage?: TokenUsage | null }>(
  req: AiRequest,
  call: () => PromiseLike<T>,
  opts: AiOptions = {},
): Promise<T> {
  const hold = await reserveAiSpend(req, opts);
  try {
    const result = await call();
    await hold.settle(result.usage);
    return result;
  } catch (err) {
    await hold.failed(err);
    throw err;
  }
}

/** `messages.create` under the limit. */
export function meteredCreate(
  client: Anthropic,
  params: Anthropic.MessageCreateParamsNonStreaming,
  opts: AiOptions = {},
): Promise<Anthropic.Message> {
  return withAiCeiling(params, () => client.messages.create(params), opts);
}

/** `messages.stream` under the limit: yields the text, returns the finished stream. */
export async function* meteredText(client: Anthropic, params: Anthropic.MessageStreamParams) {
  const hold = await reserveAiSpend(params);
  try {
    const stream = client.messages.stream(params);
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        yield event.delta.text;
      }
    }
    // A stream that cannot report its usage leaves the estimate in place.
    await hold.settle(await stream.finalMessage().then((m) => m?.usage, () => null));
    return stream;
  } catch (err) {
    await hold.failed(err);
    throw err;
  }
}
