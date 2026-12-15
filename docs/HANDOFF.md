Last updated: 2026-12-14, Track A step A3 (taxes, subsidies and price controls) built in a project thread; draft PR open
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
Review A3 (`feature/ib-e3-government-intervention`); the student-walkthrough bug fixes are
merged and `main` is merged into this branch. The Phase 7 rollout is chosen (design system
first; plan in `docs/plans/ROADMAP_7_PHASE_PLAN.md` on its own branch). GitHub CI is the full check (decision 2026-12-10).
Known red: none. The Next.js security notice still stops the first `next dev`/`next build`
(a retry passes).

## Open decisions
- **Phase 7 rollout:** recommended B (tokens and a shared page skeleton, then an IB page on the
  A1 market, then IB views on Track B pages); A IB-first, C a separate IB shell, or wait.
- **A3 scope (recommended options, 2026-12-14):** specific taxes only (ad valorem later); a floor
  always has its surplus bought by the government; ceilings ration efficiently; a before/after
  table instead of the catalogue's bar chart until the Phase 7 design is chosen.
- **Disc jams:** the resting-contact rule (plan PR #46) is still unbuilt; build only on your go.
- **Learning log:** a 6.3-6.4 `DRAFT` is still owed; earlier drafts await you.
- **Older notes:** a NumPy upgrade changes seeded draws (re-pin those golden runs); a stored
  summary holding `Infinity`, or a non-object `inputs`, gives a 500 in the shared replay layer;
  Taylor/Okun defaults "not verified"; `flatten` has no recursion cap; the Next.js upgrade and the
  ruleset without required checks are unchanged.
- **Cloud Playwright:** use baseURL `http://localhost:3000` (127.0.0.1 pages do not hydrate in
  dev) and the `chromium_headless_shell-1243` executable.

## Last task: A3 (project thread, 2026-12-14)
- **Committed and pushed on `feature/ib-e3-government-intervention`, draft PR open, not
  merged:** plan `docs/plans/TRACK_A_A3_PLAN.md` (three reviewers); model
  `economy.foundations.intervention` (`POST /api/v1/foundations/economy/intervention/simulate`);
  page `/foundations/economy/intervention` with the shaded diagram, a free-market vs policy
  table, incidence and a one-sentence reading; guide Part 19; validation section; brief A3;
  ROADMAP A3 ✅; IB_FOUNDATIONS E3 status.
- **Found while building:** check C4 returned an infinite value when it should fail (the schema
  refuses it); fixed, and each check now has a test showing it can fail.
- **Checks run locally:** foundations economy, intervention API, golden and replay (268); ruff,
  mypy; Vitest (new files, 12); tsc, prettier, eslint; Playwright foundations-intervention (5),
  stored-fields and foundations-market. The full suite runs in CI.

## Learning handoff
- **What it is:** a tax or a price control on a straight-line market, with every area exact.
- **Key concept:** incidence depends on elasticities, not on who the law makes pay; the loss
  grows with the square of the tax.
- **Trade-off:** straight lines make every number exact and checkable, but real curves bend and
  real controls have enforcement costs and black markets that the model leaves out.
