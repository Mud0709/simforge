Last updated: 2026-12-11, Phase 5 steps 5.5-5.6 built and reviewed in a project thread; PR open (Phase 5 complete once merged)
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Review and merge the three Phase 5 PRs in order:** data (`feature/phase5-data`), statistics
(`feature/phase5-statistics`, contains the data commits), time series (`feature/phase5-time-series`:
5.5 analysis and 5.6 forecasting; contains both). After each merge, main is merged into the next
one. GitHub CI is the full check (decision 2026-12-10). Phase 6 (backtesting) needs your go.
Known red: none. The Next.js security notice still stops the first `next build` (a retry passes).

## Open decisions
- **Phase 5 decisions taken (2026-12-10, recommended options):** pandas and statsmodels as
  dependencies; statsmodels is a runtime dependency from 5.5 (ADF, KPSS, STL only); correlation,
  OLS, the forecasting baselines and the AR are own code, tested against NIST or statsmodels.
- **5.3-5.4 (recommended options):** as listed in the statistics PR (pairwise rows, exact
  Spearman p up to 9 rows, HC3 beside classical, QR with refinement, Durbin-Watson as a statistic).
- **5.5 (recommended options):** gaps, undated rows and repeated dates refused, never bridged;
  ADF and KPSS only from 50 values with one deterministic setting for both; STL period up to
  1,000; library versions in the response and summary, not in the run environment.
- **5.6 (recommended options, 2026-12-11):** AR(p) by SimForge's own least squares (statsmodels
  only in tests), AIC on a common sample; intervals with z, labelled approximate (Student-t
  would be exact for the baselines); rolling origin up to 200 origins; MASE against naive
  (seasonal naive with a period); worse-than-benchmark by MASE; log forecasts shown as medians;
  work limit 150,000,000 units (worst measured request 2.3-2.8 s).
- **Disc jams:** the resting-contact rule (plan PR #46) is still unbuilt; build only on your go.
- **Learning log:** earlier entries are `DRAFT`, awaiting you; Phase 5 entries come after merge.
- **Older notes:** a NumPy upgrade changes the Monte Carlo draws (re-pin its golden run); a
  stored summary holding `Infinity`, or a non-object `inputs`, gives a 500 in the shared replay
  layer; Taylor/Okun defaults "not verified"; `flatten` has no recursion cap; the Next.js upgrade
  and the ruleset without required checks are unchanged.
- **Cloud Playwright:** link `/opt/pw-browsers/chromium_headless_shell-1243` as `...-1194`
  before end-to-end tests.

## Last task: Phase 5 time-series PR (project thread, 2026-12-11)
- **Committed and pushed on `feature/phase5-time-series`, PR open, not merged:** plans 5.5 and
  5.6; 5.5 (`quant.series.analyse`, `/quant/series`, three seeded samples); 5.6
  (`quant.series.forecast`, `quant.series.forecast.coverage`, `/quant/forecast`); guide Parts
  14-15, validation sections, briefs 5.5 and 5.6; ROADMAP Phase 5 ✅.
- **Reviews:** 5.5 and 5.6 plans (3 each); 5.5 slices and whole step; 5.6 slices 1-2 (numerics),
  slice 3 (inputs: overflow in the AR recursion, ψ-weights and MASE fixed), whole step (page
  state, tests, docs wording).
- **Checks run locally:** series tests (175), API subset (412), ruff, mypy, Vitest 1,034,
  Playwright on the Quant and stored-fields specs. The full suite runs in CI.

## Learning handoff
- **What it is:** reading a series in time order, then forecasting it and scoring the forecasts
  on data the model never saw.
- **Key concept:** a forecast is only worth something against a baseline; rolling-origin
  evaluation refits at each past point with only earlier data.
- **Trade-off:** z intervals are simple but slightly too narrow with an estimated σ; the
  coverage simulation measures by how much.
