Last updated: 2026-12-10, Phase 5 steps 5.3-5.4 built and reviewed in a project thread; PR open
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Review and merge the Phase 5 data PR, then the statistics PR** (`feature/phase5-statistics`:
5.3 correlation, 5.4 regression; it contains the data PR's commits, so main is merged into it
after the data PR merges). GitHub CI is the full check (decision 2026-12-10). Then 5.5-5.6
(time series) follow as one PR.
Known red: none. The Next.js security notice still stops the first `next build` (a retry passes).

## Open decisions
- **Phase 5 decisions taken (2026-12-10, recommended options):** pandas and statsmodels as
  dependencies; statsmodels entered with 5.4 as a **development dependency only** (tests use it
  as an independent implementation; the app does not import it); 5.5-5.6 make it a runtime
  dependency for ADF, KPSS, STL and ARIMA. Correlation and OLS are own code, tested against NIST.
- **5.3 (recommended options):** pairwise rows with n per pair; exact Spearman p up to 9 rows;
  Fisher and Bonett-Wright intervals labelled approximate; no many-tests correction (stated);
  coverage as a separate seeded model with Hotelling's exact coverage beside it.
- **5.4 (recommended options):** HC3 beside classical, HC0-HC2 on request; QR with one
  refinement step on an exact residual; Filip fitted with κ and a note, not refused;
  Durbin-Watson as a statistic only, with a date column; coverage as a separate seeded model;
  diagnostics folded under a disclosure. Rounding rules (perfect fit, constant response, JB) use
  (8ε)²·Σy², with a measured margin.
- **4.5 leftovers:** in the gas follow-up PR (G5 spacing for mixtures, plan wording); the 11 s
  timing item is closed.
- **Disc jams:** the resting-contact rule (plan PR #46) is still unbuilt; build only on the
  author's go.
- **Learning log:** entries 3.3-3.7, 4.1, 4.3, 4.5, the bug-hunt fixes and the IB Foundations
  entry are `DRAFT`, awaiting you.
- **Older notes:** a NumPy upgrade changes the Monte Carlo draws (re-pin its golden run); a
  stored summary holding `Infinity`, or a non-object `inputs`, gives a 500 in the shared replay
  layer; Taylor/Okun defaults "not verified"; `flatten` has no recursion cap; the Next.js upgrade
  and the ruleset without required checks are unchanged.
- **Cloud Playwright:** link `/opt/pw-browsers/chromium_headless_shell-1243` as `...-1194`
  before end-to-end tests.

## Last task: Phase 5 statistics PR (project thread, 2026-12-10)
- **Committed and pushed on `feature/phase5-statistics`, PR open, not merged:** plans 5.3 and
  5.4; 5.3 (`quant.stats.correlation`, `.coverage`, `/quant/correlation`); 5.4
  (`quant.stats.ols`, `quant.stats.ols.coverage`, `/quant/regression`, sample "Line with unequal
  spread"); guide Parts 12-13, validation sections, briefs 5.3 and 5.4.
- **Reviews:** 5.3 plan (3) and whole step; 5.4 plan (3) and whole step. 5.4 fixes: a constant
  predictor named even when pivoting leaves the intercept last, rounding rules tightened from
  (nε)² to (8ε)², Durbin-Watson wording and rows left out, accuracy claims in the docs.
- **Checks run locally:** OLS and correlation tests, golden/registry/replay subset (754 passed),
  ruff, mypy, Vitest (1,021 + 1), Playwright on the Quant specs. The full suite runs in CI.

## Learning handoff
- **What it is:** correlation and regression with honest uncertainty, and simulations that test
  what "95 %" means.
- **Key concept:** the classical standard error assumes equal error spread; when it fails, more
  data does not help, robust (HC) errors do.
- **Trade-off:** QR with refinement costs a little time but keeps the digits the normal
  equations would lose (κ instead of κ²).
