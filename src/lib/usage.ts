import { sql } from "./db";
import { PLANS, type PlanKey } from "./stripe";
import { isUnderCap } from "./free-cap";

export interface UsageInfo {
  allowed: boolean;
  throttled: boolean;
  used: number;
  limit: number;
  plan: PlanKey;
  reason?: "unverified" | "limit";
}

export async function checkUsage(userId: string): Promise<UsageInfo> {
  const db = sql();

  const [result] = await db`
    SELECT
      u.plan,
      u.email_verified,
      (SELECT COUNT(*)::int FROM usage_log WHERE user_id = ${userId} AND created_at > date_trunc('month', NOW())) as used,
      COALESCE((SELECT COUNT(*)::int FROM referrals WHERE (referrer_id = ${userId} OR referred_id = ${userId}) AND bonus_applied = TRUE), 0) as referral_count
    FROM users u
    WHERE u.id = ${userId}
  `;

  const plan = (result?.plan || "free") as PlanKey;
  const baseLimit = PLANS[plan].monthlyLimit;
  const referralBonus = (result?.referral_count || 0) * 5;
  const limit = baseLimit + referralBonus;
  const used = result?.used || 0;

  if (!result?.email_verified && plan === "free") {
    return { allowed: false, throttled: false, used, limit, plan, reason: "unverified" };
  }

  if (plan === "free") {
    return { allowed: isUnderCap(used, limit), throttled: false, used, limit, plan, reason: used < limit ? undefined : "limit" };
  }

  return {
    allowed: true,
    throttled: used >= limit,
    used,
    limit,
    plan,
  };
}

export async function verifyProfileAccess(userId: string, profileId: number): Promise<boolean> {
  const db = sql();
  const [profile] = await db`
    SELECT id FROM style_profiles
    WHERE id = ${profileId}
    AND (user_id = ${userId} OR is_curated = TRUE)
  `;
  return !!profile;
}

/** True only when the profile belongs to this user (curated profiles do not count). Used before any write to a profile. */
export async function verifyProfileOwner(userId: string, profileId: number): Promise<boolean> {
  const db = sql();
  const [profile] = await db`
    SELECT id FROM style_profiles
    WHERE id = ${profileId} AND user_id = ${userId}
  `;
  return !!profile;
}

export interface ProfileLimitInfo {
  allowed: boolean;
  current: number;
  limit: number;
  plan: PlanKey;
}

export async function checkProfileLimit(userId: string): Promise<ProfileLimitInfo> {
  const db = sql();
  const [row] = await db`
    SELECT
      u.plan,
      (SELECT COUNT(*)::int FROM style_profiles WHERE user_id = ${userId} AND (is_curated IS FALSE OR is_curated IS NULL)) as current
    FROM users u
    WHERE u.id = ${userId}
  `;
  const plan = (row?.plan || "free") as PlanKey;
  const limitRaw = PLANS[plan].personalProfiles;
  const limit = Number.isFinite(limitRaw) ? (limitRaw as number) : Number.MAX_SAFE_INTEGER;
  const current = row?.current || 0;
  return { allowed: current < limit, current, limit, plan };
}

export interface RateLimitInfo {
  allowed: boolean;
  remaining: number;
}

export async function checkRateLimit(userId: string): Promise<RateLimitInfo> {
  const db = sql();
  const [result] = await db`
    SELECT COUNT(*)::int as cnt FROM usage_log
    WHERE user_id = ${userId} AND created_at > NOW() - INTERVAL '1 minute'
  `;
  const count = result?.cnt || 0;
  const limit = 20;
  return { allowed: count < limit, remaining: Math.max(0, limit - count) };
}

export async function logUsage(userId: string, action: string): Promise<void> {
  const db = sql();
  await db`
    INSERT INTO usage_log (user_id, action)
    VALUES (${userId}, ${action})
  `;
}

export interface UsageReservation {
  allowed: boolean;
  /** Rows this month after the attempt (includes this one when allowed). */
  used: number;
  /** usage_log id of the reserved row; pass to releaseUsage if the work fails. */
  id?: number;
}

/**
 * S4: atomic check-and-record for the free monthly cap. Count-then-insert let
 * concurrent requests all read used=cap-1 and all go through. Here one
 * transaction takes a per-user advisory lock, then inserts only if this
 * month's count is still under the cap. Under READ COMMITTED each statement
 * gets a fresh snapshot, so the conditional INSERT, which runs after the lock,
 * sees rows committed by the request that held it. No schema change.
 */
export async function reserveUsage(userId: string, action: string, limit: number): Promise<UsageReservation> {
  const db = sql();
  const [, inserted, counted] = await db.transaction([
    db`SELECT pg_advisory_xact_lock(hashtext(${`dw:usage:${userId}`}))`,
    db`
      INSERT INTO usage_log (user_id, action)
      SELECT ${userId}, ${action}
      WHERE (SELECT COUNT(*) FROM usage_log WHERE user_id = ${userId} AND created_at > date_trunc('month', NOW())) < ${limit}
      RETURNING id
    `,
    db`SELECT COUNT(*)::int AS used FROM usage_log WHERE user_id = ${userId} AND created_at > date_trunc('month', NOW())`,
  ]);
  const row = (inserted as { id: number }[])[0];
  const used = (counted as { used: number }[])[0]?.used ?? 0;
  return row ? { allowed: true, used, id: row.id } : { allowed: false, used };
}

/** Give back a reserved slot when the work produced nothing (only successful work counts). */
export async function releaseUsage(id: number): Promise<void> {
  const db = sql();
  await db`DELETE FROM usage_log WHERE id = ${id}`;
}

export type UsageSlot =
  | { ok: true; commit: () => Promise<void>; release: () => Promise<void> }
  | { ok: false; used: number };

/**
 * Claim one unit of monthly usage before doing the work.
 * Free plan (hard cap): reserved atomically now; commit is a no-op, release
 * deletes the row if the work produced nothing. Other plans (soft cap,
 * throttled not blocked): nothing reserved; commit logs as before.
 */
export async function claimUsage(userId: string, action: string, usage: UsageInfo): Promise<UsageSlot> {
  if (usage.plan !== "free") {
    return { ok: true, commit: () => logUsage(userId, action), release: async () => {} };
  }
  const r = await reserveUsage(userId, action, usage.limit);
  if (!r.allowed) return { ok: false, used: r.used };
  return { ok: true, commit: async () => {}, release: () => releaseUsage(r.id!) };
}
