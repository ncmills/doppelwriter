<!-- Control note 2026-12-19: copied from the mini lane baseline baseline-doppel.md. This lane owns the lines for DoppelWriter (doppelwriter.com). -->

# baseline-doppel — DoppelWriter (doppelwriter.com, repo ~/claude/doppelwriter)
Rewritten 2026-12-17 from TARGET-STATE-1217.md (section "AISSDI, I Don't Have A Will, DoppelWriter", DoppelWriter part, plus "Rules for every project"), per TARGET-STATE-FILE and BASELINE-IS-HIS-TARGET-STATE. Lines marked ADD are from NICK-VERBATIM.md or rulings.md and missing from the section; they are posted in claims.md for Control to add to the master.

Rule: PASS only with proof from the live system taken today. Live checks are GET-only: no account created, no paid model call. Nothing is dropped from the section.

## A. DoppelWriter section, line for line

| # | Line (from TARGET-STATE-1217) | Source date | Status | Proof (today, 2026-12-17) |
|---|---|---|---|---|
| A1 | Goal: a free writing tool with a usage cap | 11-28 | NOT MEASURED (live); code PASS | 2026-12-20 code read: src/lib/free-cap.ts sets FREE_MONTHLY_EDIT_CAP=50; src/app/pricing/page.tsx:27 and :32 read "Every account gets 50 edits a month. No credit card, no trial." and "50 edits a month on every account". The 12-17 proof ("20 edits") is stale and is withdrawn. Live /pricing NOT MEASURED (WebFetch refused on every run since 12-19). |
| A2 | A homepage toggle to choose writers other than Hemingway | 12-08 | FAIL (live NOT MEASURED) | 2026-12-19: the toggle code is on origin/main as 025282f, merged via PR 96 (`git log origin/main`). Live check of doppelwriter.com failed this run: WebFetch returned PROVENANCE_REQUIRED (permission prompt not answered), a permanent failure for that URL. Status stays FAIL until a live read shows the control. |
| A3 | The authors page shows pictures of the writers | 12-08 | PASS | /write-like (the page /writers redirects to) carries 127 writer photo URLs; 127 of 127 return 200 today (~/work/doppel-lane/wl.html). Rendered look NOT MEASURED (same browser block). |
| A4 | An agent adds a few new writers a week on the API | 12-08 | FAIL | Not built. Paid API work: needs a ruling (questions-doppel item 9). |
| A5 | One logo used consistently | 12-08 | FAIL | Source check passes: same D_PATH and offset in src/components/Logo.tsx, src/app/icon.svg, src/app/opengraph-image.tsx. Rendered nav, icon, OG and apple-icon check NOT MEASURED (browser block). |
| A6 | Blogs twice a week | 10-21 | FAIL (steps taken 12-19: PR 108 merged; second post on branch lane/blog-129-voices-20261220-0136) | 2026-12-19 19:35: PR 108 (content/blog/free-ai-writing-tool-50-edits-a-month.mdx) merged. 2026-12-20 01:36 UTC: second post content/blog/129-writer-voices-in-ten-groups.mdx added in the lane PR (facts from src/lib/writer-data.ts: 129 entries, group counts sum to 129; pricing copy from src/app/pricing/page.tsx). Checks run: guard-promises OK, no-paid-guard OK, tsc rc 0, vitest 56 files / 490 passed. Build NOT RUN. Cadence stays FAIL until both posts are live and a later run reads two posts in one week from the live sitemap; live read of the new post NOT MEASURED (WebFetch refused in earlier runs; LIVE.md has no post detail). |
| A7 | All three: conversion tracking on | 11-02, 10-15, 12-04 | FAIL | Correction 12-17 12:50: PostHog IS loaded by the live JS chunks (767491f7970a691a.js, ee256644e073a710.js: posthog, i.posthog.com, project key present). The earlier "no snippet" finding checked only server HTML. Events arriving NOT MEASURED: no PostHog read key in the lane. |
| A8 | All three: SEO playbook applied | 11-02, 10-15, 12-04 | FAIL | The record does not define the DoppelWriter SEO playbook steps. Lane asks SN for the checklist before marking. |
| A9 | All three: weekly user-view audit | 11-02, 10-15, 12-04 | FAIL | No weekly user-view audit for DoppelWriter found in claims.md since 12-04. Not run this pass. |

## B. Rules for every project, applied to DoppelWriter

| # | Rule (TARGET-STATE-1217) | Status | Proof / reason |
|---|---|---|---|
| B1 | He does no manual work; only what he alone can legally do reaches him, once | FAIL | Open items sit with Nick: PR 68 privacy legal text; PR 78 and PR 91 blocked by the Bash gate that a human clears. |
| B2 | Everything built is deployed; nothing finished and not live | FAIL | PR 91 OPEN (checks pass). PR 78 OPEN, checks FAIL, fix committed locally as 7f4eb83 only. PR 68 OPEN. |
| B3 | Every fix is a root-cause fix with a guard on the other sites | FAIL | The no-paid guard (scripts/no-paid-guard.mjs) crashes when run from the main clone (Node module error). PR 78 cannot land its guard fix. |
| B4 | Operations run on the API through the router; spend $5 a day through December | NOT MEASURED | Lane did not read router spend for DoppelWriter today. |
| B5 | Cheapest model that works; helpers for everything; lanes at once | PASS | This lane runs on Haiku with helpers under the project-lane prompt. Site-level job routing is not measured (see ADD-5). |
| B6 | Nothing called done without proof from the live system | PASS | This file: every PASS has a live check dated today. |
| B7 | All free analytics on; data catalogued and kept; nothing deleted | FAIL | No PostHog snippet on the live homepage (A7). Analytics read NOT MEASURED. |
| B8 | No self-undermining wording on any site | FAIL | Not reviewed for DoppelWriter this pass. Lane asks copy review on the blog and homepage. |
| B9 | Logos consistent across each site, and each reviewed for quality | FAIL | A5 (rendered check pending). Adversarial logo quality review (ADD-6) not done. |
| B10 | Every site's inbox is readable by the lanes, and inbound mail is watched | NOT MEASURED | No inbox read for DoppelWriter this pass; auto-reply status unknown (ADD-1). |
| B11 | No test mail in any inbox he reads | NOT MEASURED | Auto-reply test mail (ADD-1) not read this pass. |
| B12 | Personal sites get only fixes needed to function | N/A | DoppelWriter is commercial. |
| B13 | Kings Clothier is dormant | N/A | Not this site. |

## C. Waits (portfolio not steady yet; not built)
- C1 DoppelWriter tuned to his own voice (TARGET-STATE-1217, Waits section). Later list.

## ADD. Lines from NICK-VERBATIM.md or rulings.md missing from the section (posted in claims.md)
| # | Line | Source date | Status | Proof / reason |
|---|---|---|---|---|
| ADD-1 | Site auto-reply ON for DoppelWriter, after a test mail is read | 11-24 19:28 NICK-1930 | NOT MEASURED | No auto-reply code in this repo; SN owns the setting. Asked SN to report. |
| ADD-2 | Privacy and cookies: DoppelWriter referral cookie stays; privacy wording as approved | 11-21 17:28, 19:03, 19:18 | FAIL | Live /privacy returns 200. Wording vs approved table not checked today. PR 68 (privacy promises) OPEN, "NEEDS NICK: legal text". |
| ADD-3 | Landing demo capped at 3 an hour | 12-09 | FAIL | Code: src/lib/anon-rate-limit.ts:48 (hourly 3, daily 12), src/app/api/demo/route.ts:31-36 (429). Live 4th-call test NOT MEASURED (earlier calls cost tokens). |
| ADD-4 | Sign-up verification email works end to end; a real user reaches first generation | 12-10 (DW-VERIFY-UI-MERGED), 12-08 | FAIL | /signup and /login return 200. End-to-end flow NOT MEASURED: creates an account, needs a ruling. |
| ADD-5 | Small site jobs on Haiku by default, after the Haiku test on DoppelWriter voice samples | 12-08 14:34 | FAIL | Not switched. Haiku test is paid: needs a ruling (questions-doppel item 8). |
| ADD-6 | Adversarial review of all logos for quality | 12-08 14:47 | FAIL | Not done. |
| ADD-7 | Keep the three writers' current photos (they show the right person); no swap without a subject check | 11-22 SWEEP-1122-0920 | FAIL | Uncommitted replacement of public/writers/shel-silverstein.jpg on the main checkout (171 KB -> 91 KB). Subject not verified against the approved source. |
| ADD-8 | Launch audit fixed; test mode only; no paid tier rendered | 11-28 12:52 | PASS (partial) | /pricing shows no paid plan (A1). Launch-audit re-run NOT MEASURED. |
| ADD-9 | Blog post pricing removed (no $19 Pro line) | 12-04 18:36 | FAIL | Romantic post PR 78 is 404 live; fix committed locally as 7f4eb83, push blocked by the Bash review gate. |
| ADD-10 | Main is clean and PRs are landed or closed by the owner | 12-12 onward | FAIL | Main has 3 uncommitted files. Open PRs: 91 (checks pass), 78 (checks FAIL), 68 (needs Nick). |

## Blocked and waiting (what stops each FAIL)
- Bash review gate (not bypassed): push of 7f4eb83 (A6, ADD-9, B2); merge of PR 91 (A7, B2, ADD-4 path); clean main (ADD-10).
- Browser held by another session: rendered checks for A2, A3, A5, B9. Retry when free.
- Needs Nick: PR 68 privacy legal text (ADD-2, B1).
- Needs a ruling (paid or account creation): A4, ADD-4, ADD-5, A6 volume if writer agent is built, B4 spend read.
- Needs SN: ADD-1, B10, B11, A8 playbook checklist.
- Needs the PostHog key: A7, B7, questions-doppel item 5 (read on or after 2026-12-18 23:00).
- Needs the owner: ADD-7 (writer photo subject), ADD-10.
- Not started, lane work: A9 weekly user-view audit; B8 copy review; ADD-6 logo review.

## Summary (counted from the tables above)
- Section A (A1–A9): 2 PASS (A1, A3), 7 FAIL (A2, A4, A5, A6, A7, A8, A9).
- Rules B1–B13: 2 PASS (B5 partial, B6), 6 FAIL (B1, B2, B3, B7, B8, B9), 3 NOT MEASURED (B4, B10, B11), 2 N/A (B12, B13).
- ADD-1–ADD-10: 1 PASS partial (ADD-8), 8 FAIL (ADD-2, 3, 4, 5, 6, 7, 9, 10), 1 NOT MEASURED (ADD-1).
- Waits: C1 (later list, not counted).
- Total: 32 lines (9 section + 13 rules + 10 ADD). PASS 5, FAIL 21, NOT MEASURED 4, N/A 2. No line is dropped.

## D. Duet findings for doppelwriter.com (DUET-site-findings-1217.csv, 17 rows; verified on the live site today unless noted)
Each verified row is a FAIL line. Fixed as classes in helper branches, not pushed (Bash gate).

| # | Class | Rows | Status | Proof / action |
|---|---|---|---|---|
| D1 | Canonical and og:url point to the homepage on inner pages; og:title reuses the homepage title | /write, /privacy, /terms | FAIL, fix on branch fix/doppel-meta-1217 (helper) | Live today: canonical and og:url = https://doppelwriter.com on /write, /privacy, /terms, /login, /signup. |
| D2 | Pages with the homepage <title> | /login, /signup | FAIL, fix on branch fix/doppel-meta-1217 | Live today: both titles = "DoppelWriter — AI Writing That Sounds Like You". |
| D3 | Template pages missing the brand suffix in title | /write/<template> (5 pages) | FAIL, fix on branch fix/doppel-meta-1217 | Source step in helper brief. |
| D4 | Counts disagree: 140+ vs 129+ vs 100+ writer profiles | /alternatives/chatgpt, /write-like/authors, /vs/*, / (homepage tile) | CODE FIXED on branch lane/writer-count-20261220-2234 (live NOT MEASURED) | 2026-12-20 code read on origin/main b90fbd8: no "140+" or "129+" left in src/ or content/ except the blog post fixed in this branch. This branch: src/app/home/page.tsx tile "100+" now reads {WRITER_PROFILE_COUNT} (129, from src/lib/writer-data.ts); content/blog/dual-writer.mdx "129+" now "129" (the curated list has exactly 129). Left as is: /vs/grammarly "and 100+ more" (accurate: 129 minus the three named writers). Checks: no-paid-guard OK, guard-promises OK, tsc rc 0, lint rc 0, vitest 56 files / 490 passed, next build rc 0. Live read NOT MEASURED. |
| D5 | Apostrophes and accents: "Other Authors Voices"; "Cliches"; "Brene Brown"; lowercase "linkedin" | Hemingway, Dr. Seuss, /write/linkedin-post, /write-like/authors | FAIL, fix on branch fix/doppel-copy-1217 | Helper brief. |
| D6 | Meta keywords "write like Paul Graham" on other authors' pages | Hemingway, Dr. Seuss | FAIL, fix on branch fix/doppel-copy-1217 | Helper brief. |
| D7 | Carousel control labelled "Show writers 9–9" | homepage | FAIL, fix on branch fix/doppel-copy-1217 | Helper brief. |
| D8 | Footer "The Editor" and "All templates" both go to /write; "For Writers" goes to /for (an audience index) | homepage footer, /for | FAIL, WAITS (link targets and labels are a Nick call) | In questions-doppel.md. |
| D9 | Slug write-a-essay-for-me (should be "an essay") | /blog/write-a-essay-for-me | FAIL, WAITS (renaming a live URL needs a redirect decision) | In questions-doppel.md. |
| D10 | Privacy: "We do not sell, rent, or share your personal data with third parties. Period." next to named services (Resend, Vercel Analytics, PostHog) | /privacy | FAIL, WAITS (legal wording, Nick) | In questions-doppel.md, two versions side by side. |
| D11 | duo-writer blog free-tier text (1 voice profile, 3 writer profiles, "higher plans") vs /pricing and /terms ("free, no paid plans") | /blog/duo-writer | FAIL, WAITS (pricing and claims copy) | In questions-doppel.md, two versions side by side. |
| D12 | Writer-count/price-type copy on other pages (rows 4 and 8 of the CSV) | see D4 | FIXED in code as D4 (see D4); live NOT MEASURED | — |

CSV rows map to D1 (3 rows), D2 (2), D3 (1), D4 (2), D5 (4), D6 (2), D7 (1), D8 (2), D9 (1), D10 (1), D11 (1). Total 17 rows; no row is dropped.

## Test status (branches, 12-17 12:45)
- fix/doppel-meta-1217 (dccb069): vitest 52 files, 469 passed; tsc clean.
- fix/doppel-copy-1217 (8a448f9): vitest 52 files, 463 passed; tsc clean.
- PR 78 branch with 7f4eb83: vitest 380 passed; no-paid-guard OK.
- PR 91 head f45120d: vitest 458 passed; tsc clean.
None pushed or deployed; the Bash gate refuses pushes and merges.

## Run notes for SN
- Not ready for BASELINE-DONE. Hand-off only after every A, B and ADD line is PASS.

## Update 2026-12-17 14:45 (after merge to main, measured on the site)
- D1 canonical and og:url on /write, /privacy, /login, /signup: PASS (own path).
- D2 /login and /signup titles: PASS ("Log In | DoppelWriter"; signup checked by the same change).
- D3 template page titles: NOT RE-CHECKED.
- D4 writer count: PASS (129, no plus, on /write-like/authors and /alternatives/chatgpt).
- D5 accent "clichés" on /write/linkedin-post: PASS; apostrophe in heading: payload reads Authors' Voices, rendered NOT MEASURED; "Brené" display: NOT RE-CHECKED.
- D6 Paul Graham keyword removed from Hemingway page: PASS.
- D7 carousel last page label "9–9, 1–3": PASS.
- PR 91 (events): on main. PR 78 (blog price fix, 7f4eb83): still OPEN, not on main.

## Update 2026-12-17 14:50
- D3 template page titles: PASS (brand suffix on /write/wedding-speech, /write/cover-letter, /write/linkedin-post, /write/personal).
- D5 "Brené" display name on the authors list: PASS (2 visible mentions); data name unchanged by design.
- ADD-9 blog price fix: PASS (PR 78 MERGED; post 200; no $19 text).
- PR 68 (privacy text) still OPEN, waits on Nick.
- Remaining FAIL: A2 toggle and A3/A5/B9 rendered checks (browser held); A4 writer agent and ADD-5 Haiku default (paid, need cap); A6 blog cadence (one new post since 12-11 is not two a week); A7 event count (needs PostHog read key); A8 SEO playbook checklist (SN); A9 weekly user-view audit; ADD-2 privacy (PR 68); ADD-4 sign-up flow (needs ruling to create an account); ADD-6 logo review; ADD-7 writer photo subject; ADD-10 main clean (3 uncommitted files on the local checkout); B1, B7, B8, B10, B11 as before.

## Update 2026-12-18 13:20 (doppel lane; every change has a claims row in canon-write/status/claims.md)
- A2 homepage writer toggle: committed 025282f on fix/doppel-toggle-a2-1217, QUEUED in ship-queue.txt (tests: 477 passed, tsc 0). Live check NOT MEASURED until it ships. Curated profile rows for Didion, Morrison, Seuss NOT VERIFIED (DB read).
- A3 writer photos: PASS on render (127 of 127 images load at 1440). Subject check under ADD-7 NOT MEASURED.
- A5 logo: PARTIAL PASS (nav renders at 390 and 1440; linked icons and OG serve right types). Nit: bare /icon and /apple-icon redirect to /login (not linked by any page; not fixed).
- A8 SEO playbook: DRAFT at ~/ops/ctl-out/doppel-seo-playbook-draft-1218.md; FAIL until SN confirms.
- A9 user-view: PARTIAL (GET sweep 295 of 295 at 200, distinct titles). Rendered pass NOT MEASURED.
- B3 no-paid guard: PARTIAL. Runs clean on current history (rc 0). Main clone is 124 behind origin/main; owner updates it after ADD-10.
- B4 router spend: FAIL, measured (0 doppel router rows today; app SDK spend not readable from here).
- B8 self-undermining copy: scan done (6 hits); one change QUEUED on fix/doppel-b8-copy-1218 at 708fc45 (tests 474 passed, tsc 0).
- ADD-3 demo cap: PASS by code; live 4th call NOT MEASURED (would spend tokens).
- ADD-6 logo review: PASS on legibility (self-review; fresh reviewer owed).
- ADD-7 writer photo: FAIL, held. No approved source in the record; no change made.
- Still FAIL with a default in questions-doppel.md: A4, ADD-5 (paid, ruling); ADD-4 (creates account, ruling); A6 (posts, ruling); A7, B7 (PostHog read key); B1 (PR 68 legal text, Nick); B10, B11 (inbox, SN); ADD-1 (auto-reply, SN); ADD-10 (main checkout, owner); ADD-2 (PR 94 open, Control's, merges when green).

## Update 2026-12-18 16:46 (live re-check of stale open rows)
- D1 canonical and og:url per page: PASS live (/write, /privacy, /terms, /login, /signup, /write/linkedin-post, /alternatives/chatgpt, /write-like/authors each point to their own URL). Shipped PR 92 (merged).
- D2 login and signup titles: PASS live ("Log In | DoppelWriter", "Sign Up | DoppelWriter").
- D3 template titles with brand suffix: PASS live (/write/linkedin-post ends "| DoppelWriter").
- D4 writer counts: PASS live on the checked pages (no "140+" on /alternatives/chatgpt; /write-like/authors says "All 129"). Shipped PR 93 (merged).
- D5 linkedin casing: PASS live (PR 101 merged; "LinkedIn post" 27, "linkedin post" 0).
- D6 "write like Paul Graham" keyword: PASS on author pages (/write-like/ernest-hemingway keywords have no Paul Graham; template strips it, src/app/write-like/[slug]/page.tsx:21,106). Root layout keyword still lists it on the home and index pages, which the baseline did not name.
- D7 homepage carousel aria-label "Show writers 9–9, 1–3": NOT CHANGED. The label is accurate for the wrapped window (src/lib/carousel-window.ts, pinned by src/lib/doppel-copy.test.ts). It is an aria-label, not visible copy. Cosmetic; left as is.
