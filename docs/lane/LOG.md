# Log: DoppelWriter cloud lane

- 2026-12-19: lane set up by Control (docs/lane only). No site change.
- 2026-12-19 14:33: lane run, PR 104 (A2 status, docs only, merged via squash after typecheck green). A2 live check NOT MEASURED: WebFetch of doppelwriter.com returned PROVENANCE_REQUIRED, permission prompt unanswered; not retried. A2 code on main via PR 96 (025282f). Proof: gh api pulls/104 check-runs typecheck success. Needs Nick: approve the doppelwriter.com fetch permission so A2 can be read live.
- 2026-12-19 15:39: lane run, A2 live check retried once via web-fetch agent (WebFetch of https://doppelwriter.com): refused again, PROVENANCE_REQUIRED (permission request not answered). Not retried. A2 stays FAIL, live NOT MEASURED. Code on main via PR 96 (025282f). Proof: gh api 'repos/ncmills/doppelwriter/pulls?state=open' returned []; no lane PR open. Needs Nick: answer the doppelwriter.com fetch permission prompt so A2 can be read live.
