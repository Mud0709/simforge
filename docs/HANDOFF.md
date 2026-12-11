Last updated: 2026-12-11, Phase 6 steps 6.1-6.2 built and reviewed in a project thread; PR open (first of two Phase 6 PRs)
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Merge the Phase 5 PRs in order (data, statistics, time series), then the Phase 6 PR A**
(`feature/phase6-backtesting`: phase plan, 6.1 engine, 6.2 out-of-sample validation; it contains
the Phase 5 time-series commits). After each merge, main is merged into the next PR. GitHub CI is
the full check (decision 2026-12-10). Then 6.3 (overfitting dashboard) and 6.4 (deflated Sharpe
ratio) are built as PR B.
Known red: none. The Next.js security notice still stops the first `next build` (a retry passes).

## Open decisions
- **Phase 6 shape (decided 2026-12-11):** two PRs (A = plan + 6.1 + 6.2, B = 6.3 + 6.4); the
  deflated Sharpe ratio is included as 6.4.
- **6.1 (recommended options):** a fixed strategy menu (no user code), one asset, a signal at
  close t traded at close t + 1, proportional costs from equity, buy-and-hold beside every run.
- **6.2 (recommended options):** selection by in-sample Sharpe ratio only; block length by the
  n^{1/3} rule (not Politis-White); drawdown interval illustrative with no coverage row; the leak
  check cuts the series at three train ends; limits re-timed (ranking 200,000,000, bootstrap
  B × m 10,000,000); worst accepted request 2.9-3.2 s.
- **Disc jams:** the resting-contact rule (plan PR #46) is still unbuilt; build only on your go.
- **Learning log:** earlier entries are `DRAFT`, awaiting you; Phase 5-6 entries come after merge.
- **Older notes:** a NumPy upgrade changes seeded draws (re-pin those golden runs); a stored
  summary holding `Infinity`, or a non-object `inputs`, gives a 500 in the shared replay layer;
  Taylor/Okun defaults "not verified"; `flatten` has no recursion cap; the Next.js upgrade and the
  ruleset without required checks are unchanged.
- **Cloud Playwright:** link `/opt/pw-browsers/chromium_headless_shell-1243` as `...-1194`
  before end-to-end tests.

## Last task: Phase 6 PR A (project thread, 2026-12-11)
- **Committed and pushed on `feature/phase6-backtesting`, PR open, not merged:** the phase plan
  and plans 6.1, 6.2 (each reviewed by three reviewers); 6.1 `quant.backtest.run` and the page
  `/quant/backtest`; 6.2 `quant.backtest.walk_forward` and `quant.backtest.walk_forward.coverage`
  with two sections on the same page; guide Parts 16-17, validation sections, briefs 6.1 and 6.2;
  ROADMAP 6.1 ✅, 6.2 ✅, 6.3 🔜.
- **Reviews:** 6.1 and 6.2 slices (statistics, look-ahead and indices, inputs and limits) and
  whole steps; every must-fix applied (e.g. a ruined out-of-sample path now answers without
  intervals; Lo's coverage limit on fat tails depends on the true Sharpe ratio).
- **Checks run locally:** backtest and API tests (462), golden/replay/registry (265), ruff, mypy,
  Vitest (page and library tests), Playwright on the backtest and stored-fields specs. The full
  suite runs in CI.

## Learning handoff
- **What it is:** replaying a trading rule in time order, then choosing its settings on past
  data only and grading them on the data after.
- **Key concept:** a Sharpe ratio is an estimate with a standard error; the best of many
  settings looks better in-sample than it is.
- **Trade-off:** asymptotic intervals are quick but assume independent returns; the block
  bootstrap keeps short-range dependence and is only approximate.
