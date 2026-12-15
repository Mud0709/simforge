Last updated: 2026-12-15, IB Foundations E8 (Lorenz curve and Gini coefficient) built and reviewed in a project thread; draft PR open
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
The student-walkthrough bug fixes are merged and `main` is merged into this branch.
**Review the open IB Foundations PRs in order** (A3 government
intervention, P10 radioactive decay, P11 uncertainties and graphing, then E8 inequality). Each
touches the same shared files, so after each merge `main` is merged into the next one before it
is called ready. GitHub CI is the full check (decision 2026-12-10).
Known red: none. The Next.js security notice still stops the first `next dev`/`next build`
start (a retry passes).

## Open decisions
- **E8 (recommended options, 2026-12-15):** one proportional tax with part or all of the revenue
  returned as an equal lump-sum transfer (no tax bands); each nonzero group income must be at
  least 1e-9 of the total so the net rate stays finite; the per-group table shows the average
  rate (= t), the net rate after the transfer and the marginal rate, with the wording
  "proportional tax, progressive in net terms"; guide Part 20 (Part 19 is used by A3).
- **Phase 7 UI direction:** still open; E8's page uses the existing minimal lab layout.
- **Older notes:** the older Foundations models still accept `true` as 1.0 (E8, P11 are
  strict); a NumPy upgrade changes seeded draws (re-pin those golden runs); a stored summary
  holding `Infinity`, or a non-object `inputs`, gives a 500 in the shared replay layer;
  `flatten` has no recursion cap; the Next.js upgrade and the ruleset without required checks
  are unchanged.
- **Cloud Playwright:** use `http://localhost:3000` as the base URL (127.0.0.1 never hydrates)
  and the `chromium_headless_shell-1243` executable.

## Last task: IB Foundations E8 (project thread, 2026-12-15)
- **Committed and pushed on `feature/ib-e8-inequality`, draft PR open, not merged:** plan
  `docs/plans/TRACK_A_E8_PLAN.md` (three reviewers: maths, IB Economics, wiring; every must-fix
  applied); `foundations/economy/inequality/` (`economy.foundations.inequality` v1.0.0,
  `/api/v1/foundations/economy/inequality/{info,presets,simulate}`); the page
  `/foundations/economy/inequality` and its card; guide Part 20; validation section; brief
  `docs/briefs/A-E8.md`; ROADMAP E8 ✅; IB_FOUNDATIONS status.
- **Checks run locally:** E8 model (253) and API (12) tests from an independent writer,
  registry/golden/replay (153), ruff, mypy; Vitest (the lab and the export, reference and runs
  libraries), tsc, eslint, prettier; Playwright on the E8, market and stored-fields specs; doc
  index and excerpts. The full suite runs in CI.

## Learning handoff
- **What it is:** a picture (the Lorenz curve) and a number (the Gini) for how unequally income
  is shared, and what a tax with a transfer does to both.
- **Key concept:** a proportional tax alone changes no shares; the equal transfer is what makes
  the policy progressive in net terms, so G′ = G(1 − t)/(1 − t + s·t).
- **Trade-off:** grouped data is easy to read but hides inequality inside each group, so the
  grouped Gini is only a lower bound.
