-- 0001_baseline rollback: drops all 18 tables, children before parents. Destroys data.

DROP TABLE IF EXISTS password_resets;
DROP TABLE IF EXISTS writer_requests;
DROP TABLE IF EXISTS stripe_events;
DROP TABLE IF EXISTS analytics_events;
DROP TABLE IF EXISTS analyzer_results;
DROP TABLE IF EXISTS email_captures;
DROP TABLE IF EXISTS email_sequence_sends;
DROP TABLE IF EXISTS referrals;
DROP TABLE IF EXISTS shared_drafts;
DROP TABLE IF EXISTS favorites;
DROP TABLE IF EXISTS usage_log;
DROP TABLE IF EXISTS drafts;
DROP TABLE IF EXISTS sample_profiles;
DROP TABLE IF EXISTS voice_corrections;
DROP TABLE IF EXISTS style_profiles;
DROP TABLE IF EXISTS writing_samples;
DROP TABLE IF EXISTS email_verifications;
DROP TABLE IF EXISTS users;
