# DWNIGHT2 report

## Verdict
READY. The AI limit now creates `ai_spend_daily` itself on first use, with the approved statement, and refuses every AI call (signed-in and visitor) after the 6-second window if it cannot. Nothing is pushed.

## What changed
- `src/lib/ai-spend.ts`
  - `ensureAiSpendTable()` (new, exported): runs the approved `CREATE TABLE IF NOT EXISTS ai_spend_daily` as a literal statement, once per process. Callers that arrive together share one run. A failed run is forgotten, so the next caller tries again.
  - `withStoreTries()`: on error 42P01 (missing table) it calls `ensureAiSpendTable()` and retries the read or reservation at once. Any other error retries until the 6-second deadline, then throws `AiStoreError`. It no longer returns `null`.
  - `assertAiRoom()`, `reserveAiSpend()`: the "table missing, so run unlimited" branch (`tableMissing`) and `NO_HOLD` are removed. Their `visitor` option is accepted and ignored. Call sites are unchanged.
- `src/lib/ai-spend.test.ts`: the old "signed-in calls go on while the table is missing" test is replaced. New cases: missing table (creates with the approved text, then reserves), created once per process, two at once, a refused create (signed-in and visitor, and `assertAiRoom`), a refused create retried on the next call, and a same-instant create by another process (23505).
- Commit `a80ac33` on `lane/dwnight`, on top of `4951236`. Author is the repo identity, Nick Mills.

## How it is proven
- Red first: before the change, `npx vitest run src/lib/ai-spend.test.ts` gave 6 failures, all in the new missing-table cases.
- Green: `npx vitest run src/lib/ai-spend.test.ts src/lib/thinking-guard.test.ts src/app/api/demo/route.test.ts src/app/api/ai-limit-routes.test.ts` gave 37/37.
- The statement test checks the module's CREATE text against `migrations/0002_ai_spend_daily.sql`, word for word.
- Full `npm test` through the engine sandbox (`sandbox_run.run(["npm","test"], worktree, ...)`, log at `~/work/dwnight2/npm-test-sandbox.log`): 69 files, 587 passed, 4 todo, exit 0.
- Real run on a scratch local Postgres 17 (unix socket, `/tmp/dwnight2-pg`, stopped afterwards):
  - reserve before the table exists: `42P01`;
  - the migration file's statement, run twice: created, then a no-op notice;
  - four reservations of 1.50 against the 5.00 cap: 4.50 booked, the 4th returned 0 rows;
  - a role without CREATE on `public`: `42501 permission denied`, which the refusal path covers;
  - five concurrent creates on separate connections: one created the table, the others got a duplicate `pg_type` error (23505) and the table existed after. The retry loop covers this; the new test pins it.

## Not done / not verified
- Not run: `tsc` and `next build`, by rule. Vitest transpiles without type-checking, so the types of the new code are unchecked.
- The real run used `psql` directly, not the module. The app's `@neondatabase/serverless` driver speaks HTTP to Neon and cannot reach a local Postgres. The module path is covered by the vitest fake only.
- Once created, the table is trusted for the rest of the process. If it is dropped later, that process refuses until it restarts. This is safe (refusal), not a bypass.
- The lane base `4951236` is not an ancestor of `origin/main` (`2230297`). Nothing was merged or rebased.
- Not done: no other table or column; no change to `migrations/`; no change to call sites.

## Steps for the integrator
1. Land `a80ac33` (and this report commit) from `lane/dwnight`. The lane is based on `4951236`, which `origin/main` lacks: cherry-pick or merge that chain, not the single commit.
2. Deploy through the usual Vercel path (`git push origin main`). The table is created on the first reservation after deploy; no manual SQL is needed.
3. Watch the logs for `could not create ai_spend_daily` or `table unreadable, refusing` on the first AI call after deploy.
