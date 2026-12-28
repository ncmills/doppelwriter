# DW01FIX2: analyzer results stay private

**Verdict:** Done on branch `dw01fix2`, not pushed. No Voice Analyzer result can be made public now. Tests, type check and the site build all pass.

## What changed
- `src/app/api/analyze/route.ts`: a new result is saved with an empty preview (no pasted text). The response no longer carries `shareUrl` or a result address. The test-only stub no longer carries `shareUrl`.
- `src/app/analyze/[slug]/page.tsx`: rewritten. Unknown address → 404. Any existing result → "This result is private" page. Metadata is `noindex` for both cases. No result text is read or rendered.
- `src/app/analyze/[slug]/opengraph-image.tsx`: rewritten. No database read; always the default card.
- `src/app/analyze/page.tsx`: share card, "Copy Link" and share-URL state removed (the saved-voice handoff no longer sends `shareUrl`; nothing in signup read it).
- Tests: `src/app/api/analyze/private.test.ts` (new), `src/app/analyze/private.test.ts` (new), `route.test.ts` (stub assertion now expects no `shareUrl`).
- Commit `6ab8cd4` (demo note) cherry-picked as `ec8f335`, unchanged.
- Not brought over from b02a9f2: the publish route and its test, the "Make it public" and "Take this page down" UI, the `analyze-publish` rate-limit key, `analyzer-publish.ts`.

## Proof
- Red first: commit `ea4fb7a` adds the tests; 8 failed on the code before the fix.
- `npx vitest run src/app/analyze/private.test.ts src/app/api/analyze/private.test.ts src/app/api/analyze/route.test.ts src/app/api/demo/route.test.ts` → 4 files, 24 tests passed.
- `npx tsc --noEmit -p .` → exit 0 (after the build regenerated `.next/types`).
- `python3 ~/engine/scripts/site_build.py` (run from the worktree) → exit 0. Build output lists `/analyze/[slug]` and `/analyze/[slug]/opengraph-image` as dynamic routes.

## Not done or not verified
- Nothing hit the live site or the live database. The tests mock the database.
- `/analyze` (the landing page) is unchanged, so it is still indexable. b02a9f2 did not noindex it either.
- Old rows are not changed in the database; they are only hidden by the code.
- Vercel logs and analytics still hold addresses that were already visited.
- The build prints a CSS optimiser warning (`text-[length:var(--fs-*)]`). I did not check whether it exists on origin/main.

## Steps for the integrator
1. Review `dw01fix2`; push only on the owner's word.
2. Release `ec8f335` (demo) and the DW-01 fix commit together or separately; both are independent of the privacy drafts.
3. Nothing to run on the database; no migration.
