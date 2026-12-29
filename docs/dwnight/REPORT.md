# DWNIGHT report

**Verdict: ready to land, but only after the table is created.** All three changes are on branch lane/dwnight (worktree ~/site-wt/DWNIGHT). Nothing pushed, deployed or sent to a live service.

## What changed
1. **Mail cleanup**: merge of 73e9096 (971ca4b). `src/lib/gmail-sync.ts`, `syncGmail`.
2. **Privacy page**: its own commit 25c3ade, `src/app/privacy/page.tsx`. Only the Anthropic words were added.
3. **$5 a day AI limit**: 0f5ef12.
   - `src/lib/ai-spend.ts`: `reserveAiSpend` (one conditional upsert, then settle), `withAiCeiling`, `meteredCreate`, `meteredText`, `assertAiRoom`.
   - All 18 model calls: 17 through the wrappers in generator, editor, style-analyzer, writer-builder, profile-quality, analyze, analyze-tone, merge and verify; the demo route reserves directly.
   - Routes answer a refusal with 503 and plain words. Streams check for room before taking the user's monthly slot; a refusal mid-stream writes the same words and releases the slot.
   - `syncGmail` stops before importing when there is no room, so new mail is not purged unlearned.
   - `LandingDemo.tsx` shows the refusal as a message, not as draft text.
   - Added a Haiku 5.5 price (0.10 in, 0.50 out per million).

## Release order (must be this)
1. Create the table. 2. Land and deploy.
If deployed first: the homepage demo, voice analyzer and tone checker refuse; signed-in AI keeps working with NO limit (a log line says so). That exception applies only to "table does not exist" (42P01). Any other database failure refuses everyone after 6 s of tries.

## The one step to create the table
How earlier schema reached the live database: there is no migration runner. Tables come from `initSchema()` in `src/lib/db.ts` (manual POST /api/init) and two self-running `ALTER TABLE` helpers there. The files in `migrations/` are not run by anything (docs/lane/HELD.md says by hand). 0002 was never applied (CAPREST1: live log, relation does not exist).
Do NOT use /api/init: it runs much more than this one table and does not include it.

**Step:** in the Neon console (signed in; from Vercel: project doppelwriter, Storage, open in Neon), SQL Editor, production branch, run:

    CREATE TABLE IF NOT EXISTS ai_spend_daily (day date NOT NULL, site text NOT NULL DEFAULT 'doppelwriter', calls integer NOT NULL DEFAULT 0, usd numeric(12,6) NOT NULL DEFAULT 0, PRIMARY KEY (day, site));

No key or .env file is needed. I did not check that a signed-in Neon session exists on this Mac.

## Privacy page: sentences to look at (not changed)
- Made inexact by change 1: "Imported emails are stored until your voice profile is rebuilt from them, then deleted." They are now also deleted when the rebuild fails, and rows left by a killed run stay until the next sync.
- Still untrue after change 2: "We share it only with the service providers that run the site: Resend (email), Vercel (hosting and analytics), PostHog (product analytics), and Anthropic (...)." Neon (the database, which holds the account data and profiles) is not named. The writer builder also sends a typed writer name to Tavily.

## Proof
- `npm test` through engine `sandbox_run.run_gate`: 69 files, 580 passed, 4 todo. `tsc --noEmit`: exit 0.
- eslint on the touched folders: 0 errors, 3 warnings (run before the last test edit).
- Engine site build (`site_build.py` through `gate_runner("build")`): exit 0.
- Fails without the change: with non-test sources removed, the three new or extended test files gave 16 failed, 8 passed.
- Real SQL on a throwaway local Postgres (created from 0002, then dropped): 40 reservations of $0.30 at once on a $1.50 total, exactly 11 passed, total $4.80; a $6 request on an empty day got no row; the settle update worked; a missing table reports 42P01.
- Edited existing tests only so their fake database says there is room, and so the thinking-off guard counts the new wrapper calls.

## Not done or not verified
- No real Neon driver, live database, paid call or browser check.
- The limit is an estimate then settled: about 3 characters a token, so non-English text can pass $5 slightly. SDK retries after a timeout may bill more than is counted. A database try that times out can count a reservation twice (errs toward refusing). Tavily cost is not counted.
- Visitors and signed-in users share the same $5.
- A mail sync that runs out of money halfway through the rebuild still deletes the imported mail unlearned (same as any failed rebuild). At the limit, the daily sync cron reports failures.
- A voice build refused halfway can leave an empty profile (any failure there already does).
