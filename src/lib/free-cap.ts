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
