Last updated: 2026-12-10, Phase 5 steps 5.1-5.2 built and reviewed in a project thread; PR open
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Review and merge the Phase 5 data PR** (`feature/phase5-data`: the Phase 5 plan, 5.1 cleaning
recipes, 5.2 exploration). GitHub CI is the full check for it (decision 2026-12-10: local full
runs are too slow in the cloud). Then 5.3-5.4 (statistics) and 5.5-5.6 (time series) follow as
one PR each; a small gas follow-up PR carries the 4.5 leftovers.
Known red: none. The Next.js security notice still stops the first `next build` (a retry passes).

## Open decisions
- **Phase 5 decisions taken (2026-12-10, recommended options):** pandas (5.1) and statsmodels
  (5.5-5.6 only, for ADF, KPSS, STL and ARIMA) as dependencies; correlation and OLS in own code,
  tested against NIST StRD. 5.2: every k-th complete row drawn (no random sample); gap = interval
  > 1.5 × the median (heuristic); saved runs store column positions, never names.
- **4.5 leftovers (decided 2026-12-10):** G5 sample spacing scaled by (m₁ + m₂)²/(4m₁m₂) for
  mixtures and the plan wording fixed, in a small follow-up PR; the 11 s timing item is closed
  (the work limit from PR #56 caps requests at the costliest preset).
- **Disc jams:** the resting-contact rule (plan PR #46) is still unbuilt; build only on the
  author's go (stored 4.2 runs could no longer be rerun).
- **Learning log:** entries 3.3-3.7, 4.1, 4.3, 4.5, the bug-hunt fixes and the IB Foundations
  entry are `DRAFT`, awaiting you.
- **Older notes:** a NumPy upgrade changes the Monte Carlo draws (re-pin its golden run); several
  golden runs match only within tolerance on this cloud CPU; a stored summary holding `Infinity`,
  or a non-object `inputs`, gives a 500 in the shared replay layer; Taylor/Okun defaults "not
  verified"; `flatten` has no recursion cap; the Next.js upgrade and the ruleset without required
  checks are unchanged. Gas work limit is 12,900,000 (the costliest preset).
- **Cloud Playwright:** the installed browser is build 1243, Playwright asks for 1194; a session
  links `/opt/pw-browsers/chromium_headless_shell-1243` as `...-1194` before end-to-end tests.

## Last task: Phase 5 data PR (project thread, 2026-12-10)
- **Committed and pushed on `feature/phase5-data`, PR open, not merged:** plans (Phase 5, 5.1,
  5.2), 5.1 (`quant.data.clean`, Clean section of `/quant/datasets`), 5.2 (`quant.data.explore`,
  `/quant/explore`), docs, learning-log drafts for 4.5 and the bug-hunt fixes.
- **Reviews:** plans (3 + 1 + 2 reviewers), 5.1 security and whole step, 5.2 whole step. Fixed:
  zero-row tables, a 9999-12-31 bound, fill on the sorted date column, subnormal values in r₁,
  an empty cleaned table, replay and recompute tests now supply the recipe.
- **Checks run locally:** focused backend tests (quant, api without gas: 2,955 passed before the
  last fixes; explore files after), ruff, mypy, Vitest (1,009), Playwright on the Quant specs
  (43). The full suite runs in GitHub CI.

## Learning handoff
- **What it is:** a replayable cleaning recipe, then a first look at the data: scatter matrix,
  time plots with gaps, lag-1 autocorrelation.
- **Key concept:** r₁ depends on row order (shuffle the rows: same mean, different r₁); the
  accuracy a test can demand is set by the inputs (NIST NumAcc4).
- **Trade-off:** charts draw a stated subset so responses stay bounded; statistics use all rows.
