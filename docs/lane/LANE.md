# DoppelWriter: cloud lane

This repo is worked by a scheduled cloud session (set up by Control on 2026-12-19, after Nick chose to move
site lanes off the Mac mini). The session has no memory between runs and no access to the mini. Everything it
needs to know is in this folder. Everything it learns goes back into this folder, in the same pull request as
the work.

## Files

- `LANE.md`: this file. The rules. Changed only by Control.
- `BASELINE.md`: the five lines that define "working", each PASS or FAIL with proof. The lane's job is to turn FAIL into PASS.
- `HELD.md`: items the lane cannot do itself, one line each: what, who clears it (Nick or Control), the default taken.
- `LOG.md`: one dated line per run: what was done, the proof, the pull request number.
- `USER-TESTS.md`: the real-user test scripts. `SEO-INDEX.md`: Nick's indexing order of 2026-12-18.

## Each run, in this order

1. `git fetch --depth=50 origin main`, work from `origin/main` on a new branch `lane/<short-name>-<yyyymmdd-hhmm>`. Never commit to or push `main`.
2. Read `CLAUDE.md` at the repo root, then every file in this folder, then the open pull requests (`gh api repos/ncmills/doppelwriter/pulls?state=open`). GraphQL is not available: use the REST API through `gh api` only.
3. If one of the lane's own pull requests is red or conflicting, fix that first.
4. Otherwise take the first FAIL line in `BASELINE.md` that is not in `HELD.md` and do one concrete step of it. If every FAIL line is held, run `USER-TESTS.md` script 1 on the live site, then the measure step of `SEO-INDEX.md`, and fix what they find.
5. Before opening a pull request run what CI runs for this repo: read `.github/workflows/` and `package.json` and run the same checks (typecheck, lint, tests, and `npm run build` if dependencies install). Say in the pull request body exactly what ran and what it printed. Something that could not be run is written NOT RUN, never implied.
6. In the same pull request: update `BASELINE.md` (the line's status and its proof), append one line to `LOG.md`, and add or remove lines in `HELD.md`.
7. Merging: when every check on the pull request is green, the lane may squash-merge its own pull request with `gh api -X PUT repos/ncmills/doppelwriter/pulls/<n>/merge -f merge_method=squash`, EXCEPT the two kinds below. A push to `main` deploys the site, so after a merge fetch one changed page with WebFetch and record what it shows in the next run's `LOG.md` line.
8. One step per run. Stop when it is merged or handed off. Do not start a second step.

## Never merged by the lane

- **Law.** Any change to what the site says the law is, or the removal of a "being re-verified" notice: title starts `law:`. The body quotes the operative statute sentence word for word, with the official state legislature URL it was read from today. If the official text cannot be read, the change is not made and the item goes in `HELD.md` as UNREADABLE with the URLs tried. Control checks the quote on the official site and merges.
- **Legal text.** Terms, privacy, disclaimers: title starts `legal text:`. Control reads it.

## Hard rules

- Statute text and legal facts come from the official source read in this run, never from memory and never from a secondary site.
- No fabricated facts, quotes, reviews or testimonials. The site must keep saying it is not a law firm and not legal advice.
- No email is sent and no form on the live site is submitted with anything that writes to a real list or inbox.
- No secrets are read, printed or committed. No `.env` files. No paid API calls. No `vercel` commands: a merge to `main` is the only deploy.
- Nothing is deleted from history: no force push, no `git reset --hard` on shared branches.
- Live pages are read with WebFetch, one page at a time. The shell cannot reach the site.
- Nick does no work. A held item that only he can clear is one plain line in `HELD.md`; the lane then moves to the next item.
- Plain claims only: "merged", "live", "fixed" need the command or page that shows it. Otherwise write NOT MEASURED.

## This site

- Site: DoppelWriter, https://doppelwriter.com. Default branch: `main`. Use it wherever this file says `main` if it differs.
- `BASELINE.md` here was copied from the Mac mini lane file `baseline-doppel.md` on 2026-12-19. Where it covers several sites, only the lines for DoppelWriter are this lane's; proofs that cite paths on the mini (`~/...`) cannot be re-run here: re-measure with WebFetch on the live site or mark NOT MEASURED.

## Added by Control 2026-12-19 17:10 (Nick: "SN IS SUPPOSED TO DO ALL THE MANAGEMENT"; "are we there for any sites yet?")

- **Hold less.** A line goes in `HELD.md` only for: law text, legal text, spending money, a message to a real person, a secret, or deleting data. Everything else the lane decides itself and does. "Needs Control" is not a reason to hold any other line; take the safest reasonable choice, write it in the PR body, and ship.
- **Live pages when WebFetch is refused.** Read `docs/lane/LIVE.md`, written every morning from the Mac mini (status codes, sitemap URL counts, newest blog post, title and description per key page). Use it as the live proof and keep going. Never hold or skip a line only because WebFetch was refused.
- **Code, not notes.** A run that changes only `docs/lane/` is allowed only when every FAIL line not held is waiting on a build already open. Otherwise the run's pull request must change the site itself (pages, copy, data, SEO, tests) toward the first FAIL line.
- **Blog posts.** Posts publish without Nick's read (Nick, 2026-12-19: auto-publish). Facts in a post are checked against a source the lane opened that run; no invented numbers, quotes or testimonials.
