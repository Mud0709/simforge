Last updated: 2026-11-29, roadmap 3.4 built (shock library and impulse responses)
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Review and merge the 3.4 PR (shock library and impulse responses) from
`feature/phase3-3-4-shock-library`.** Then 3.5 (schools of thought) waits for your go. The
autopilot is **paused** (scheduled task disabled 2026-11-29, not deleted) until you resume it
yourself; its STATE still authorises Phase 2 only.
Known red: none (the Next.js security notice still stops the first `next build`; a retry passes).

## Open decisions
- **3.4 forks, taken on the recommended option (not blocking):** D1 a new model id
  `economy.nk3.impulse_responses` (3.3 unchanged); D2 11 presets, persistent ρ user-set (0.5
  default, caps 0.95 and 0.9 for cost-push); D4 the SR window from the inflation peak to its
  trough after it; D3 unit size, start at period 1.
- **3.4 late change:** the response echoes the request's `persistence` (so stored inputs and the
  comparison agree); the new golden entry was re-pinned once for it.
- **3.4 review nits left as they are:** the panel does not call the persistent cost-push SR 1/κ
  even when ρ = 0 (conservative); for one-off cost-push the SR trough is at the horizon end.
- **3.3 notes still open:** Taylor/Okun defaults "from textbook accounts, not verified";
  `api/replay.py` `flatten` has no recursion-depth cap (low risk).
- **Learning-log drafts** for PR #20, #23, #26, #27 and later merges: read, edit or approve.
- **Agent setup (PR #34 and #35, merged):** the autopilot's branch is now `autopilot/working`; delete the old `claude/laughing-brahmagupta-50jkiy` branch when you like. Its next `git merge origin/main` may conflict on the STATE caps line.
- **2.5 and 2.6 leftovers (not blocking):** the 2.6 choices (one shared Physics player, `n_samples` not on the forms, a keydown handler on the slider); the 2.5 D9 note, D13 SweepPanel, two wall-clock budget tests, and the "two labs" exemption for `numerics/`.
- **A2 parked (2026-11-23):** resume by saying so (`git revert 60f4b1d` on its own branch).
- **Next.js 16.4.1 security notice:** upgrade in its own PR (recommended). Not blocking.
- Roadmap: "best angle against drag strength" and "drag-law comparison" are in no step.
- Ruleset on `main` has no required checks; stale branches. Your clicks.

## Last task: roadmap 3.4 (project thread, 2026-11-29)
- **Committed and pushed on `feature/phase3-3-4-shock-library`, PR open (not merged):** plan
  (3 reviewers), slices 1-4, slice 1 review, slice 2 security review, whole-step review (1
  must-fix and 2 test gaps fixed).
- Focused runs: backend IRF files 916 passed; `Nk3ImpulsePanel` 26 and `Nk3Lab` 48 passed;
  Playwright `nk3-irf`, `stored-fields`, `nk3` 30 passed. Full `scripts/check.sh --e2e`: see the PR.

## Learning handoff
- **What it does:** one unit shock from a library of 11, traced through the NK model; peak,
  half-life (measured and asymptotic), cumulative response and the sacrifice ratio.
- **Key concept:** the telescoping Phillips curve: SR = 1/κ whatever the policy rule, so policy
  sets the speed of a disinflation, not its total cost, in this backward-looking model.
- **Trade-off:** measured metrics are honest about the horizon but can flip at ties; the
  asymptotic half-life is a formula of the parameters, so both are shown and labelled.
