// S4: the free monthly cap is check-and-record in one atomic step.
// The double models READ COMMITTED: a transaction's inserts stay invisible to other
// transactions until it commits, and it yields between statements. Only
// pg_advisory_xact_lock serialises transactions (a per-key mutex held to commit), so
// dropping the lock (or a count-then-insert implementation) overruns here as it does live.
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = { id: number; user_id: string; action: string };
let rows: Row[] = [];
let nextId = 1;

type Q = { text: string; values: unknown[] };
// Pending rows of an open transaction (visible only to that transaction).
type Tx = { pending: Row[] };
function visible(tx?: Tx): Row[] { return tx ? [...rows, ...tx.pending] : rows; }
function run(q: Q, tx?: Tx): unknown[] {
  const t = q.text;
  if (/pg_advisory_xact_lock/i.test(t)) return [{}];
  if (/INSERT INTO usage_log[\s\S]*SELECT[\s\S]*WHERE \(SELECT COUNT/i.test(t)) {
    const [uid, action, uid2, limit] = q.values as [string, string, string, number];
    if (visible(tx).filter((r) => r.user_id === uid2).length >= limit) return [];
    const r = { id: nextId++, user_id: uid, action };
    (tx ? tx.pending : rows).push(r);
    return [{ id: r.id }];
  }
  if (/INSERT INTO usage_log/i.test(t)) {
    const [uid, action] = q.values as [string, string];
    rows.push({ id: nextId++, user_id: uid, action });
    return [];
  }
  if (/DELETE FROM usage_log/i.test(t)) { rows = rows.filter((r) => r.id !== q.values[0]); return []; }
  if (/SELECT COUNT/i.test(t)) {
    const n = visible(tx).filter((r) => r.user_id === q.values[0]).length;
    return [{ used: n, n, cnt: n }];
  }
  return [];
}

vi.mock("./db", () => {
  const tag = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const q: Q = { text: strings.join("?"), values };
    // A lone awaited query yields first (network round trip), then runs.
    return Object.assign(q, {
      then: (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
        new Promise((r) => setTimeout(r, 0)).then(() => run(q)).then(res, rej),
    });
  };
  // Advisory locks: key -> tail of the queue of holders. Held until commit.
  const locks = new Map<string, Promise<void>>();
  const tick = () => new Promise((r) => setTimeout(r, 0));
  tag.transaction = async (qs: Q[]) => {
    const tx: Tx = { pending: [] };
    let unlock: (() => void) | undefined;
    const out: unknown[][] = [];
    for (const q of qs) {
      await tick();
      if (/pg_advisory_xact_lock/i.test(q.text)) {
        const key = String(q.values[0]);
        const prev = locks.get(key) ?? Promise.resolve();
        const held = new Promise<void>((r) => { unlock = r; });
        locks.set(key, prev.then(() => held));
        await prev;
      }
      out.push(run(q, tx));
    }
    rows.push(...tx.pending); // commit
    unlock?.();
    return out;
  };
  return { sql: () => tag };
});

function seed(userId: string, n: number) { for (let i = 0; i < n; i++) rows.push({ id: nextId++, user_id: userId, action: "edit" }); }

beforeEach(() => { rows = []; nextId = 1; });

describe("reserveUsage: atomic monthly cap (S4)", () => {
  it("8 concurrent calls at cap-1 -> exactly one allowed, count ends at the cap", async () => {
    const { reserveUsage } = await import("./usage");
    seed("u1", 19);
    const results = await Promise.all(Array.from({ length: 8 }, () => reserveUsage("u1", "edit", 20)));
    expect(results.filter((r) => r.allowed)).toHaveLength(1);
    expect(rows.filter((r) => r.user_id === "u1")).toHaveLength(20);
    for (const r of results.filter((x) => !x.allowed)) expect(r.used).toBe(20);
  });
  it("under the cap: allowed, returns the row id; releaseUsage gives the slot back", async () => {
    const { reserveUsage, releaseUsage } = await import("./usage");
    const r = await reserveUsage("u2", "generate", 20);
    expect(r).toMatchObject({ allowed: true, used: 1 });
    await releaseUsage(r.id!);
    expect(rows).toHaveLength(0);
  });
  it("other users' rows do not count", async () => {
    const { reserveUsage } = await import("./usage");
    seed("other", 25);
    expect((await reserveUsage("u3", "edit", 20)).allowed).toBe(true);
  });
});
