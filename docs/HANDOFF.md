Last updated: 2026-11-29, main merged into PR #31 (Phase 2 complete on merge)
Working branch: claude/laughing-brahmagupta-50jkiy
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Review and merge PR #31 (roadmap 2.6, Animation): Phase 2 is then complete.** It was built in a chat session on its own branch (`claude/project-thread-onns1h`) on 2026-11-28, with the autopilot paused until it merges. After the merge, re-enable the autopilot; its first tick writes the learning-log draft for PR #28-#31. Phase 3's plan and step 3.1, the Keynesian multiplier, are already on `main` (PR #30, another thread); the autopilot is not authorised for Phase 3 until you say so.
Known red: none (the Next.js security notice still stops the first `next build`; a retry passes).

## Open decisions
- **Agent-setup revision (PR from `feature/agent-setup-revision`, open, not merged):** 8 agents cut to 3 (`reviewer`, `test-writer`, `builder`); the main session plans and builds; deny rules for pushes to `main`, force-pushes, branch deletion and merges; branch-naming rule. Review and merge. The autopilot branch's STATE caps line may conflict when it merges `main`.
- **2.6, taken on the recommended option (not blocking):** D4 one Physics-internal player shared by three pages (the "two labs" reading of 2.5); `n_samples` not exposed on the forms (would change stored inputs; long oscillator runs can have few samples per period, and the on-screen D9 warning says so); D7 deviation, a keydown handler on the slider (real-browser e2e confirms no double step).
- **Autopilot:** paused 2026-11-28 until PR #31 merges; re-enable it then. Its branch holds fa06475 (daily cap 2, weekly cap 6, your usage-reading gate), not yet on `main`.
- **2.5 review leftovers (not blocking):** D9 note (Δω > γ) not built; D13 SweepPanel not generalised (schedule or accept); two wall-clock budget tests fail under load (make deterministic?); clamp per-run evaluations to the remaining budget.
- **2.5 plan, your call (not blocking):** D1/D5 treat `numerics/` and `physics/sweep_checks.py` as exempt from the "two labs" rule.
- **A2 parked (2026-11-23):** resume by saying so (`git revert 60f4b1d` on its own branch). Not blocking.
- **Learning-log drafts for PR #20, #23, #26 and #27:** read, edit or approve (remove the DRAFT tag). Not blocking.
- **Next.js 16.4.1 security notice:** upgrade in its own PR (recommended). Not blocking.
- **Further time-stepping models on the workbench:** oscillator and quadratic-drag fixed-step studies (recommended: Phase 4). Not blocking.
- Roadmap: "best angle against drag strength" and "drag-law comparison" are in the capability map but in no step (recommend: schedule them).
- Ruleset on `main` has no required checks; stale branches (`backup/*`, `claude/epic-sagan-30vpv3`). Your clicks.
- Not blocking: `StrictModel` accepts `true` and `"2"` as numbers; sweep rate limit; replay "differs" for step counts; 2.1 and 2.4 clean-up lists.

## Last task: roadmap 2.6 (chat session, 2026-11-28)
- **Pushed, PR #31 open, ready for review (not merged); main merged in 2026-11-29:** plan (1 review, 2 must-fix fixed), slices 1-4, slice 1 review (3 fixes), whole-step review (4 fixes). `scripts/check.sh --e2e`: 3621 passed up to the build, which stopped on the Next.js notice; build retry and full Playwright (50) passed.

## Learning handoff
- **What it does:** a player replays a run's computed samples on the three physics pages; each frame shows the latest sample at or before the playback clock (sample-and-hold), never an invented in-between point.
- **Key concept:** aliasing. If too few samples (or frames, at high playback rates) fall in each period, the eye sees a false slow motion, like a wagon wheel in a film; the page warns below 8 displayed samples per period.
- **Trade-off:** sample-and-hold is honest but can look jerky; interpolation would look smoother but draw positions the model never computed.
