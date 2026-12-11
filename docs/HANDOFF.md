Last updated: 2026-12-11, Phase 6 steps 6.3-6.4 built and reviewed in a project thread; PR B open (Phase 6 complete once merged)
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Review and merge Phase 6 PR B** (`feature/phase6-overfitting`: 6.3 overfitting dashboard and
6.4 deflated Sharpe ratio). With it Phase 6 is complete; Phase 7 (integration and polish) needs
your go. GitHub CI is the full check (decision 2026-12-10).
Known red: none. The Next.js security notice still stops the first `next build` (a retry passes).

## Open decisions
- **6.3-6.4 (recommended options, 2026-12-11):** heatmaps on a holdout split only; a permutation
  (shuffle) null rather than a block bootstrap; DSR's E[max of N] by quadrature with the paper's
  approximation shown beside it; the phase plan's DSR acceptance ("false alarms about α") was
  wrong for N > 1 and was corrected to the exact rate 1 − Φ(E[max] + z)^N.
- **Null cost:** charged per rule type from timed runs (limit 3,000,000,000 units; worst
  accepted request 3.0 s). A 400-setting grid fits only at 100 shuffles on a short series; the
  page says so. Speeding up the search (vectorising across settings) is a possible Phase 7 item.
- **Disc jams:** the resting-contact rule (plan PR #46) is still unbuilt; build only on your go.
- **Learning log:** entries for Phase 5 and 6.1-6.2 added as `DRAFT`; earlier ones still await
  you.
- **Older notes:** a NumPy upgrade changes seeded draws (re-pin those golden runs); a stored
  summary holding `Infinity`, or a non-object `inputs`, gives a 500 in the shared replay layer;
  Taylor/Okun defaults "not verified"; `flatten` has no recursion cap; the Next.js upgrade and the
  ruleset without required checks are unchanged.
- **Cloud Playwright:** link `/opt/pw-browsers/chromium_headless_shell-1243` as `...-1194`
  before end-to-end tests.

## Last task: Phase 6 PR B (project thread, 2026-12-11)
- **Merged earlier today:** PRs #60-#64 (Phase 5 and 6.1-6.2), #61 (gas spacing). A CI-only
  failure (OLS NIST floors on one runner's LAPACK) was fixed before the merge.
- **Committed and pushed on `feature/phase6-overfitting`, PR open, not merged:** plan 6.3-6.4
  (three reviewers); `quant/backtest/overfit.py` and `overfit_model.py`
  (`quant.backtest.overfit`, `POST /api/v1/quant/backtest/overfit`); the page
  `/quant/overfitting`; guide Part 18; validation section; briefs 6.3 and 6.4; ROADMAP Phase 6 ✅.
- **Reviews:** slice reviews (statistics; model, inputs and limits) and a whole-step review;
  every must-fix applied (mean-reversion cost was underestimated; documented figures now match
  the page defaults).
- **Checks run locally:** overfit statistics (38) and API tests (128), golden/replay/registry,
  timed limits, ruff, mypy, Vitest (1053), tsc, prettier, eslint, Playwright on the overfitting
  and stored-fields specs. The full suite runs in CI.

## Learning handoff
- **What it is:** trying many settings and seeing how much of the best one's score is luck.
- **Key concept:** the expected best of N useless tries grows with N; a shuffle null reruns the
  whole search, so it accounts for every try.
- **Trade-off:** DSR is one quick number but assumes independent tries (conservative); the
  shuffle test is exact for independent returns but slower and tests order, not profit.
