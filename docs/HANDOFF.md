Last updated: 2026-12-15, IB Foundations P10 (radioactive decay) with main merged in (A3 merged); PR open
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
A3 (taxes, subsidies and price controls) and the student-walkthrough bug fixes are merged, and
`main` is merged into this branch. Review P10 radioactive decay
(`feature/ib-p10-radioactive-decay`). The Phase 7 rollout is chosen (design system first; plan in
`docs/plans/ROADMAP_7_PHASE_PLAN.md` on its own branch). GitHub CI is the full check (decision
2026-12-10). Known red: none. The Next.js security notice still stops the first
`next dev`/`next build` (a retry passes).

## Open decisions
- **Phase 7 rollout:** recommended B (tokens and a shared page skeleton, then an IB page on the
  A1 market, then IB views on Track B pages); A IB-first, C a separate IB shell, or wait.
- **P10 scope (recommended options, 2026-12-14):** activity shown as the mean over a step (not a
  count rate; detectors and background out); a pointwise band; three half-life estimates; no
  shared random engine until Q3 needs one.
- **A3 scope (merged):** specific taxes only (ad valorem later); a floor's surplus always bought;
  efficient rationing; a before/after table until the Phase 7 design is chosen.
- **Disc jams:** the resting-contact rule (plan PR #46) is still unbuilt; build only on your go.
- **Learning log:** a 6.3-6.4 `DRAFT` is still owed; earlier drafts await you.
- **Older notes:** a NumPy upgrade changes seeded draws (re-pin those golden runs, now including
  P10); a stored summary holding `Infinity`, or a non-object `inputs`, gives a 500 in the shared
  replay layer; Taylor/Okun defaults "not verified"; `flatten` has no recursion cap; the Next.js
  upgrade and the ruleset without required checks are unchanged.
- **Cloud Playwright:** baseURL `http://localhost:3000` (127.0.0.1 pages do not hydrate in dev)
  and the `chromium_headless_shell-1243` executable.

## Last task: P10 (project thread, 2026-12-14)
- **Committed and pushed on `feature/ib-p10-radioactive-decay`, draft PR open, not merged:**
  plan `docs/plans/TRACK_A_P10_PLAN.md` (three reviewers); model `physics.foundations.decay`
  (`POST /api/v1/foundations/physics/decay/simulate`, presets); page
  `/foundations/physics/decay`; guide Part F5; validation section; brief A-P10; ROADMAP P10 ✅;
  IB_FOUNDATIONS P10 status.
- **Found while building:** check values must be finite (two checks first reported infinity);
  the stored-fields end-to-end test caught a summary block placed in the wrong function.
- **Checks run locally:** decay model and API tests (independent writer), registry, golden,
  replay, physics foundations (1146); ruff, mypy; Vitest (decay, 8); tsc, prettier, eslint;
  Playwright foundations-decay (3) and stored-fields (55). The full suite runs in CI.

## Learning handoff
- **What it is:** many random runs of the same radioactive sample beside the exponential.
- **Key concept:** each nucleus is a weighted coin; counting survivors is binomial, so the step
  size adds no error, and half-lives read from one noisy run are estimates.
- **Trade-off:** seeded randomness makes every run replayable, but the statistical checks can
  fail by chance about once in a million runs, which is why they are labelled.
