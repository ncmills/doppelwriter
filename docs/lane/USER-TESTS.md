# Real-user test scripts (weekly, per site)

Written by CONTROL 2026-12-18. These replace the three Duet jobs that did not finish.
Run as a first-time visitor: no sign-in unless the step says so, no knowledge of the code.
One row per finding. A cap or limit reached is a finding, not a reason to stop.

Output: `~/ops/ctl-out/user-tests-<date>/<site>.csv`
Columns: `site,device,area,page_url,what_you_did,what_happened,what_should_have_happened,severity,screenshot,date_checked`
Severity: `broken` (task cannot be finished) / `wrong or misleading` / `cosmetic`.
Devices: phone width 390 px and desktop 1280 px. Screenshot every `broken` and `wrong or misleading` row.
Limits: at most one helper, one site at a time, no more than one request a second, no real person's
email address, no payment step past the test card screen.

## Script 1: real-user stress test (every site)

1. First screen, 1 second after load and again at 5 seconds: is there a headline, does it say what the site does, is there one obvious next step.
2. The main task end to end, timed in seconds: the thing the site exists for (plan a trip, write a letter, make a will, check a claim, read an entry). Paste or attach what the task produced.
3. Read the output as the visitor would. Any sentence that is broken, any raw answer pasted in, any date or number the visitor never gave, any bracketed blank that should have been filled.
4. Break-it inputs: empty submit, 2,000 characters, emoji, a name with an apostrophe, a past date, a huge number, the back button mid-flow, a page refresh mid-flow, a double tap on submit.
5. Every header and footer link: status code and whether the page is the one the label promised.
6. Claims that contradict each other across pages (counts, prices, "free", limits, dates).
7. Legal pages present and consistent: privacy, terms, contact. Entity name the same everywhere.
8. Share tags: title, description and image are the page's own, not the homepage's.
9. Accessibility tree: one H1 with whole words, labels on inputs, buttons with names.
10. Phone layout: nothing under the status bar, no sticky header covering text, no sideways scroll, tap targets at least 44 px.

## Script 2: UX and UI review (every site)

1. Five-second test: after five seconds, write down what the site does and who it is for. If you cannot, that is a finding.
2. Visual hierarchy: one primary action per screen; secondary actions visibly secondary.
3. Consistency: same button style, spacing, type scale and brand mark on every page checked.
4. Forms: number of fields, which could be dropped, error messages in plain words next to the field.
5. Waiting: every wait over 2 seconds shows progress and says what is happening.
6. Empty and error states: what a visitor sees with no data, a failed call, a limit reached.
7. Trust: who runs it, how to reach them, what happens to what the visitor types.

## Script 3: planning engines and conversion friction (planner sites; friction list for all)

1. Five different inputs per engine: change one thing each time (city, budget, group size, dates, vibe). Record which inputs visibly changed the plan and which did not.
2. Check three named items in each plan against the site's own data: real venue, right city, a price or source shown.
3. Time from landing to a finished plan, in seconds and in taps.
4. Where a first-time visitor would leave: sign-up walls before value, unclear price, dead ends, a plan that cannot be saved or shared.
5. Conversion-friction list, worst first: the step, why it loses people, the smallest change that removes it.

## After the run

Fix by class, with a guard test so the class cannot return. Post one claims row per site with the counts by severity.
