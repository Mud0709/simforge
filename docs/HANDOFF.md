Last updated: 2026-12-02, roadmap 3.7 built (sensitivity analysis)
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Review and merge the 3.7 PR (sensitivity analysis) from `feature/phase3-3-7-sensitivity`.** It
also carries the 3.6 learning-log entry as a `DRAFT` for you to approve. After it, Phase 3 moves
to 3.8. The autopilot is still **paused** (scheduled task disabled 2026-11-29) until you resume it.
Known red: none. The Next.js security notice still stops the first `next build` (a retry passes).

## Open decisions
- **3.7 forks, taken on the plan's recommended options (not blocking):** one-at-a-time ±δ tornado
  and a one-parameter sweep (no global or interaction study yet); extremes refined with the shared
  `numerics/sweep.py`; replay of extreme locations uses an engineering tolerance (Brent's stopping
  rule, not a proved bound).
- **3.7 review nits left as they are:** the tie comparator (10⁻¹² relative) is not transitive at
  rounding level, so the order of three nearly equal swings can depend on input order; a replay
  recomputes the study once more to get the tolerance floor (up to 165,200 extra periods).
- **3.6 notes:** a NumPy upgrade changes the draws (re-pin the Monte Carlo golden run then); σ has
  a floor of 10⁻⁶.
- **Learning log:** the 3.6 entry is `DRAFT` (in the 3.7 PR); 3.3-3.5 drafts went in with PR #38.
- **Older notes:** the 3.5 New Classical trough-lag replay note; golden re-pins change the
  `resonance_sweep` and `ad_as` digests on this CPU; Taylor/Okun defaults "not verified";
  `flatten` has no recursion cap; delete `claude/laughing-brahmagupta-50jkiy` when you like;
  Next.js 16.4.1 upgrade, A2 parked, ruleset without required checks: unchanged.

## Last task: roadmap 3.7 (project thread, 2026-12-02)
- **Committed and pushed on `feature/phase3-3-7-sensitivity`, PR open (not merged):** 3.6 log
  draft, plan (reviewed), backend, panel, docs, backend slice review and whole-step review (no
  blockers; fixes: tie limited to non-cost-push shocks, no SR closed form after a persistent
  cost-push, R2 closed-form and SN-C2 planted-fault tests, tornado bars side by side).
- Focused runs: sensitivity backend files 65 + 78 + 37 + 93 passed; planted mutants on the SR closed
  form caught; panel 74 passed. Full check and Playwright results: in the PR description.

## Learning handoff
- **What it does:** shows which NK parameter an outcome leans on: a tornado (each parameter ±δ)
  and a sweep (one parameter across its range, with gaps where the model is unstable).
- **Key concept:** one-at-a-time sensitivity hides interactions (κ and φ_π tie because the model
  only sees c = κaφ_π); the fastest decay is at κ* = (1 − aφ_x)/(aφ_π), not at the largest κ.
- **Trade-off:** local and one-at-a-time is cheap and readable, but says nothing about global
  uncertainty or joint changes.
