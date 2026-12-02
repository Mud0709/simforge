Last updated: 2026-12-02, roadmap 3.6 built (Monte Carlo)
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Review and merge the 3.6 PR (Monte Carlo) from `feature/phase3-3-6-monte-carlo`.** It also
carries the learning-log entries for 3.3, 3.4 and 3.5 as `DRAFT`s for you to approve. Then 3.7
(sensitivity analysis) waits for your go. The autopilot is still **paused** (scheduled task
disabled 2026-11-29) until you resume it yourself.
Known red: none. The Next.js security notice still stops the first `next build` (a retry passes).

## Open decisions
- **3.6 forks, taken on the recommended option (not blocking):** D1 a panel on the NK page using
  the form's parameters; D2 random shocks only (no deterministic scenario under the fan yet);
  D7 exact replay of exact sds and counts, an engineering tolerance (1e-9 of the exact sd, not a
  proved bound) for drawn statistics, and an honest "differs" after a NumPy upgrade.
- **3.6 note:** a NumPy upgrade changes the draws, so the Monte Carlo golden run must be re-pinned
  then. σ has a floor of 10⁻⁶ (below about 10⁻¹⁶⁰ the variances underflow).
- **Learning log:** entries for 3.3, 3.4 and 3.5 are `DRAFT` (in the 3.6 PR); 2.3 to 3.2 approved.
- **3.5 note:** the New Classical `monetary.permanent` trough lag at H = 40 sits where lags differ
  only by rounding; replay on another CPU could say "differs".
- **Golden pins:** re-pinning on this cloud CPU changes the `resonance_sweep` and `ad_as` digests;
  only new entries are pinned.
- **Older notes:** Taylor/Okun defaults "not verified"; `api/replay.py` `flatten` has no
  recursion-depth cap (low risk); delete `claude/laughing-brahmagupta-50jkiy` when you like;
  2.5/2.6 leftovers, A2 parked, Next.js 16.4.1 upgrade, roadmap gaps, ruleset without required
  checks: unchanged.

## Last task: roadmap 3.6 (project thread, 2026-12-02)
- **Committed and pushed on `feature/phase3-3-6-monte-carlo`, PR open (not merged):** learning-log
  drafts, plan (3 reviewers), slices 1-4, backend slice review, whole-step review, all fixes.
- Focused runs: backend Monte Carlo files 92 + 63 + 29 + 85 passed; planted engine bugs caught
  (σ² for σ: 43 failures; Σ_t for Σ_{t−1}: 27; reused draws: 50); panel 46 passed.
- Full check results: in the PR description.

## Learning handoff
- **What it does:** runs the NK model over thousands of random futures from a recorded seed and
  draws fan charts beside the exact variance.
- **Key concept:** a seed makes randomness repeatable; sampling error shrinks like 1/√N; a 90 %
  pointwise band holds about 90 % of paths at each period but only about 2.5 % of whole paths.
- **Trade-off:** exact replay is bit-for-bit only on the same NumPy; across machines the drawn
  statistics get an engineering tolerance, labelled as such.
