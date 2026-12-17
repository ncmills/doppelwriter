import { sql } from "./db";

export async function trackServerEvent(
  event: string,
  properties: Record<string, unknown> = {},
  userId?: string,
  page?: string,
) {
  try {
    const db = sql();
    await db`
      INSERT INTO analytics_events (event, user_id, properties, page)
      VALUES (${event}, ${userId || null}, ${JSON.stringify(properties)}, ${page || null})
    `;
  } catch {
    // Non-blocking — never fail a request because of analytics
  }
}

// Once per user: first successful generation, with seconds since signup read from users.created_at.
// One INSERT ... SELECT: no extra read round-trip, and no write beyond the event row itself.
export async function trackFirstGenerationOnce(userId: string) {
  try {
    const db = sql();
    await db`
      INSERT INTO analytics_events (event, user_id, properties, page)
      SELECT 'first_generation_completed', u.id,
             jsonb_build_object('seconds_since_signup', GREATEST(0, EXTRACT(EPOCH FROM (NOW() - u.created_at))::int)),
             NULL
      FROM users u
      WHERE u.id = ${userId}
        AND NOT EXISTS (
          SELECT 1 FROM analytics_events e
          WHERE e.event = 'first_generation_completed' AND e.user_id = ${userId}
        )
    `;
  } catch {
    // Non-blocking — never fail a request because of analytics
  }
}
