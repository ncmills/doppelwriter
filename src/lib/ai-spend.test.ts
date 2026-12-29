import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * DWNIGHT: $5 a day. Money is reserved in one conditional upsert BEFORE the call and settled
 * AFTER it. The fake below is one row of ai_spend_daily that honours the upsert's WHERE clause in
 * one synchronous step, as Postgres does under its row lock. It opens no port.
 * DWNIGHT2: the table is made by the approved CREATE TABLE IF NOT EXISTS statement, the first time
 * a reservation finds it missing. `exists` and `createFail` model a database that lacks the table
 * and one that refuses the statement.
 */
const store = vi.hoisted(() => ({
  usd: 0,
  exists: true,
  createFail: null as null | (Error & { code?: string }),
  creates: 0,
  fail: null as null | (Error & { code?: string }),
  hang: false,
  tries: 0,
  statements: [] as string[],
}));

const missing = () => Object.assign(new Error('relation "ai_spend_daily" does not exist'), { code: "42P01" });

vi.mock("@/lib/db", () => ({
  sql: () => async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const q = strings.join("?");
    store.tries++;
    store.statements.push(q);
    if (store.hang) return new Promise(() => {});
    if (store.fail) throw store.fail;
    if (q.includes("CREATE TABLE IF NOT EXISTS ai_spend_daily")) {
      store.creates++;
      await new Promise((r) => setTimeout(r, 0)); // a real round trip: lets two callers overlap
      if (store.createFail) {
        // A duplicate pg_type error means another process made the table in the same instant.
        if (store.createFail.code === "23505") {
          store.exists = true;
          store.createFail = null;
        }
        throw store.createFail ?? Object.assign(new Error("duplicate key value violates unique constraint"), { code: "23505" });
      }
      store.exists = true;
      return [];
    }
    if (!store.exists) throw missing();
    if (q.includes("INSERT INTO ai_spend_daily")) {
      const usd = values[1] as number;
      const cap = values[values.length - 1] as number;
      if (!q.includes("ai_spend_daily.usd + EXCLUDED.usd <= ")) throw new Error("upsert is not conditional");
      if (store.usd + usd > cap + 1e-9) return [];
      store.usd += usd;
      return [{ day: "2026-12-28" }];
    }
    if (q.includes("UPDATE ai_spend_daily")) {
      store.usd = Math.max(0, store.usd + (values[0] as number));
      return [];
    }
    return [{ usd: String(store.usd) }];
  },
}));

type Ai = typeof import("./ai-spend");
let ai: Ai;

const REQ = { model: "claude-sonnet-5-5", max_tokens: 1000, messages: [{ role: "user", content: "x".repeat(3000) }] };
const usage = { input_tokens: 1000, output_tokens: 100 };
const SIGNED_IN = undefined;
const VISITOR = { visitor: true };

beforeEach(async () => {
  Object.assign(store, { usd: 0, exists: true, createFail: null, creates: 0, fail: null, hang: false, tries: 0, statements: [] });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.resetModules(); // a fresh module per test: the once-per-process memo starts empty
  ai = await import("./ai-spend");
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("costUsd", () => {
  it("prices the logged demo call: 28 in, 258 out, 1502 cache write", () => {
    const usd = ai.costUsd("claude-sonnet-5-5", { input_tokens: 28, output_tokens: 258, cache_creation_input_tokens: 1502 });
    expect(usd).toBeCloseTo(0.006391, 6);
  });
  it("prices Haiku 5.5 at its own rate", () => {
    expect(ai.costUsd("claude-haiku-5-5", { input_tokens: 1_000_000, output_tokens: 1_000_000 })).toBeCloseTo(0.6, 6);
  });
  it("prices an unknown model high", () => {
    expect(ai.costUsd("some-future-model", { output_tokens: 1_000_000 })).toBeCloseTo(10, 6);
  });
});

describe("the daily limit", () => {
  it("is 5 dollars", () => {
    expect(ai.DAILY_CEILING_USD).toBe(5);
  });

  it("reserves before the call and settles to the real cost after", async () => {
    let during = 0;
    await ai.withAiCeiling(REQ, async () => {
      during = store.usd;
      return { usage };
    });
    expect(during).toBeGreaterThan(0.01); // 1,000 output tokens at $10/M, plus input
    expect(store.usd).toBeCloseTo(0.003, 6);
  });

  it("makes no call when the estimate would pass the limit, and says so plainly", async () => {
    store.usd = 4.999;
    const call = vi.fn(async () => ({ usage }));
    const err = await ai.withAiCeiling(REQ, call).catch((e) => e);
    expect(call).not.toHaveBeenCalled();
    expect(store.usd).toBe(4.999);
    const res = ai.refusalResponse(err)!;
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe(ai.CEILING_MESSAGE);
  });

  it("two at once cannot both take the last of the money", async () => {
    store.usd = 5 - 0.02; // room for one estimate, not two
    const call = vi.fn(async () => ({ usage }));
    const out = await Promise.allSettled([ai.withAiCeiling(REQ, call), ai.withAiCeiling(REQ, call)]);
    expect(out.map((o) => o.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("gives the money back when the provider turns the call away, keeps it on a dropped connection", async () => {
    await expect(ai.withAiCeiling(REQ, async () => { throw Object.assign(new Error("429"), { status: 429 }); })).rejects.toThrow("429");
    expect(store.usd).toBeCloseTo(0, 6);
    await expect(ai.withAiCeiling(REQ, async () => { throw new Error("socket"); })).rejects.toThrow("socket");
    expect(store.usd).toBeGreaterThan(0.01);
  });

  it("settles a stream after it ends", async () => {
    const client = {
      messages: {
        stream: () => ({
          async *[Symbol.asyncIterator]() {
            yield { type: "content_block_delta", delta: { type: "text_delta", text: "hi" } };
          },
          finalMessage: async () => ({ usage }),
        }),
      },
    };
    let out = "";
    for await (const t of ai.meteredText(client as never, REQ as never)) out += t;
    expect(out).toBe("hi");
    expect(store.usd).toBeCloseTo(0.003, 6);
  });
});

describe("when the table is missing (DWNIGHT2)", () => {
  // The statement the module runs must be the approved one in the migration, word for word.
  const norm = (s: string) => s.replace(/--.*$/gm, "").replace(/\s+/g, " ").trim();
  const approved = () => {
    const sql = readFileSync(join(__dirname, "..", "..", "migrations", "0002_ai_spend_daily.sql"), "utf8");
    return norm(sql.slice(sql.indexOf("CREATE TABLE IF NOT EXISTS ai_spend_daily"), sql.indexOf(");") + 1));
  };

  it("creates the table with exactly the approved statement, then reserves", async () => {
    store.exists = false;
    const call = vi.fn(async () => ({ usage }));
    await ai.withAiCeiling(REQ, call);
    expect(call).toHaveBeenCalledTimes(1);
    expect(store.creates).toBe(1);
    const created = store.statements.find((q) => q.includes("CREATE TABLE"))!;
    expect(norm(created)).toBe(approved());
    expect(store.usd).toBeCloseTo(0.003, 6);
  });

  it("creates it once per process: later calls do not run the statement again", async () => {
    store.exists = false;
    await ai.withAiCeiling(REQ, async () => ({ usage }));
    await ai.withAiCeiling(REQ, async () => ({ usage }));
    await ai.assertAiRoom();
    expect(store.creates).toBe(1);
  });

  it("two at once: one creation, both calls reserve", async () => {
    store.exists = false;
    const call = vi.fn(async () => ({ usage }));
    const out = await Promise.allSettled([ai.withAiCeiling(REQ, call), ai.withAiCeiling(REQ, call)]);
    expect(out.map((o) => o.status)).toEqual(["fulfilled", "fulfilled"]);
    expect(store.creates).toBe(1);
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("a database that refuses the statement: signed-in calls refuse after 6 seconds, no call", async () => {
    vi.useFakeTimers();
    store.exists = false;
    store.createFail = Object.assign(new Error("permission denied for schema public"), { code: "42501" });
    const call = vi.fn(async () => ({ usage }));
    const p = ai.withAiCeiling(REQ, call, SIGNED_IN).catch((e) => e);
    await vi.advanceTimersByTimeAsync(6100);
    const err = await p;
    expect(err).toBeInstanceOf(ai.AiStoreError);
    expect(err.message).toBe(ai.STORE_DOWN_MESSAGE);
    expect(store.creates).toBeGreaterThan(1); // tried again within the 6 seconds
    expect(call).not.toHaveBeenCalled();
  });

  it("a database that refuses the statement: visitor calls refuse too, no call", async () => {
    vi.useFakeTimers();
    store.exists = false;
    store.createFail = Object.assign(new Error("permission denied"), { code: "42501" });
    const call = vi.fn(async () => ({ usage }));
    const p = ai.withAiCeiling(REQ, call, VISITOR).catch((e) => e);
    await vi.advanceTimersByTimeAsync(6100);
    expect(await p).toBeInstanceOf(ai.AiStoreError);
    expect(call).not.toHaveBeenCalled();
  });

  it("another process creates it in the same instant (duplicate pg_type): the call still reserves", async () => {
    store.exists = false;
    store.createFail = Object.assign(new Error('duplicate key value violates unique constraint "pg_type_typname_nsp_index"'), { code: "23505" });
    const call = vi.fn(async () => ({ usage }));
    await ai.withAiCeiling(REQ, call);
    expect(call).toHaveBeenCalledTimes(1);
    expect(store.exists).toBe(true);
    expect(store.usd).toBeCloseTo(0.003, 6);
  });

  it("a refused create is tried again on the next call, and then reserves", async () => {
    vi.useFakeTimers();
    store.exists = false;
    store.createFail = Object.assign(new Error("permission denied"), { code: "42501" });
    const first = ai.withAiCeiling(REQ, async () => ({ usage })).catch((e) => e);
    await vi.advanceTimersByTimeAsync(6100);
    expect(await first).toBeInstanceOf(ai.AiStoreError);
    vi.useRealTimers(); // the mock's own round trip needs a real timer
    store.createFail = null;
    const call = vi.fn(async () => ({ usage }));
    await ai.withAiCeiling(REQ, call);
    expect(call).toHaveBeenCalledTimes(1);
    expect(store.exists).toBe(true);
  });

  it("the visitor limit is refused by assertAiRoom too when the table cannot be made", async () => {
    vi.useFakeTimers();
    store.exists = false;
    store.createFail = Object.assign(new Error("permission denied"), { code: "42501" });
    const p = ai.assertAiRoom().catch((e) => e);
    await vi.advanceTimersByTimeAsync(6100);
    expect(await p).toBeInstanceOf(ai.AiStoreError);
  });
});

describe("when the table cannot be read", () => {
  it("tries again for up to 6 seconds, then refuses with no call", async () => {
    vi.useFakeTimers();
    store.hang = true;
    const call = vi.fn(async () => ({ usage }));
    const p = ai.withAiCeiling(REQ, call).catch((e) => e);
    await vi.advanceTimersByTimeAsync(6100);
    const err = await p;
    expect(err).toBeInstanceOf(ai.AiStoreError);
    expect(err.message).toBe(ai.STORE_DOWN_MESSAGE);
    expect(store.tries).toBeGreaterThan(1);
    expect(call).not.toHaveBeenCalled();
  });

  it("refuses signed-in calls too when the database errors", async () => {
    vi.useFakeTimers();
    store.fail = new Error("connection refused");
    const call = vi.fn(async () => ({ usage }));
    const p = ai.withAiCeiling(REQ, call).catch((e) => e);
    await vi.advanceTimersByTimeAsync(6100);
    expect(await p).toBeInstanceOf(ai.AiStoreError);
    expect(call).not.toHaveBeenCalled();
  });
});

describe("every model call goes through the limit", () => {
  const src = join(__dirname, "..");
  const files = (readdirSync(src, { recursive: true }) as string[]).filter(
    (f) => /\.tsx?$/.test(f) && !/\.test\./.test(f) && f !== "lib/ai-spend.ts",
  );
  const count = (re: RegExp) => files.reduce((n, f) => n + (readFileSync(join(src, f), "utf8").match(re)?.length ?? 0), 0);

  it("18 call sites, and only the demo opens the SDK itself, after reserving", () => {
    expect(count(/\b(withAiCeiling|meteredCreate|meteredText)\(/g)).toBe(17);
    expect(count(/\.messages\.(create|stream)\(/g)).toBe(1);
    const demo = readFileSync(join(src, "app/api/demo/route.ts"), "utf8");
    expect(demo.indexOf("reserveAiSpend(")).toBeGreaterThan(0);
    expect(demo.indexOf("reserveAiSpend(")).toBeLessThan(demo.indexOf(".messages.stream("));
  });
});
