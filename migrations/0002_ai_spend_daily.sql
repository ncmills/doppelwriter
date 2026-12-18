-- 0002: per-site daily AI spend (USD), for the 2.00 USD/day ceiling (ANSWERS-1218-G, UNBLOCK-ALL-1218).
-- One row per site per UTC day. Written by src/lib/ai-spend.ts after each model call.
CREATE TABLE IF NOT EXISTS ai_spend_daily (
  day    date          NOT NULL,
  site   text          NOT NULL DEFAULT 'doppelwriter',
  calls  integer       NOT NULL DEFAULT 0,
  usd    numeric(12,6) NOT NULL DEFAULT 0,
  PRIMARY KEY (day, site)
);
