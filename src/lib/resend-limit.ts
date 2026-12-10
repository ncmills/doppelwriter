import { sql } from "./db";
import { RateLimitUnavailable } from "./anon-rate-limit";

/**
 * Per-USER limiter for the resend-verification email (1/minute, 5/hour).
 * Same durable store as anon-rate-limit (anon_usage), keyed by user id so it
 * survives lambda instances. INSERT first, then count. Fails CLOSED: any store
 * error throws RateLimitUnavailable and the route sends nothing.
 */
export const RESEND_ROUTE = "resend-verification";
export const RESEND_LIMITS = { perMinute: 1, perHour: 5 };

export async function allowResend(
  userId: string,
  now: Date = new Date(),
): Promise<{ allowed: boolean; reason?: "minute" | "hour" }> {
  const key = `u:${userId}`;
  try {
    const db = sql();
    await db`
      CREATE TABLE IF NOT EXISTS anon_usage (
        id SERIAL PRIMARY KEY,
        key TEXT NOT NULL,
        route TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await db`INSERT INTO anon_usage (key, route, created_at) VALUES (${key}, ${RESEND_ROUTE}, ${now.toISOString()})`;
    const [row] = await db`
      SELECT
        COUNT(*) FILTER (WHERE created_at > ${new Date(now.getTime() - 60_000).toISOString()})::int AS minute,
        COUNT(*) FILTER (WHERE created_at > ${new Date(now.getTime() - 3600_000).toISOString()})::int AS hour
      FROM anon_usage WHERE key = ${key} AND route = ${RESEND_ROUTE}
    `;
    if ((row?.minute ?? 0) > RESEND_LIMITS.perMinute) return { allowed: false, reason: "minute" };
    if ((row?.hour ?? 0) > RESEND_LIMITS.perHour) return { allowed: false, reason: "hour" };
    return { allowed: true };
  } catch (e) {
    throw new RateLimitUnavailable(e);
  }
}
