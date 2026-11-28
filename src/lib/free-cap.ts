// One free plan for everyone (CONTROL NO-PAID-TIERS-2, 2026-11-28).
// 20 edits/month, NO-PAID-TIERS-2; Nick may change it.
export const FREE_MONTHLY_EDIT_CAP = 20;

/** First instant of next calendar month (UTC), when the monthly count resets. */
export function nextResetDate(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

export function isUnderCap(used: number, limit: number): boolean {
  return used < limit;
}

/** Plain limit message: how many edits are left and when the count resets. No paid wording. */
export function limitMessage(used: number, limit: number, now: Date = new Date()): string {
  const left = Math.max(0, limit - used);
  const reset = nextResetDate(now).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  return `You have ${left} of ${limit} edits left this month. Your count resets on ${reset}.`;
}

/** Body of a monthly-cap 429. `monthlyLimit: true` tells the client this is the cap, not the per-minute rate limit. */
export function monthlyCapBody(used: number, limit: number, now: Date = new Date()) {
  return { error: limitMessage(used, limit, now), monthlyLimit: true as const, used, limit };
}

/** Client side: the user's real used/limit if a 429 body is the monthly cap, else null (rate limit). */
export function parseMonthlyCap(body: unknown): { used: number; limit: number } | null {
  const b = body as { monthlyLimit?: unknown; used?: unknown; limit?: unknown } | null;
  if (!b || b.monthlyLimit !== true || typeof b.used !== "number" || typeof b.limit !== "number") return null;
  return { used: b.used, limit: b.limit };
}
