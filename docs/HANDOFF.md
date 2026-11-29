Last updated: 2026-11-29, main merged into the branch; learning-log draft for PR #28-#32 written
Working branch: claude/laughing-brahmagupta-50jkiy
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Review and merge [PR #32](https://github.com/Mud0709/simforge/pull/32) (roadmap 3.2, AD-AS).** Phase 2 is complete (PR #31 merged 2026-11-29) and 3.1 is on `main` (PR #30). The autopilot is re-enabled but authorised for Phase 2 only (STATE): its first tick writes the learning-log draft for PR #28-#31; Phase 3 work by the autopilot needs your say-so. New PR rules (CLAUDE.md "Git and GitHub"): before a PR is reported ready, `main` is merged into its branch and every conflict is resolved in git, then the checks rerun; PR text, commits and committed files carry no chat, thread or personal content.
Known red: none (the Next.js security notice still stops the first `next build`; a retry passes).

## Open decisions
- **2.6, taken on the recommended option (not blocking):** D4 one Physics-internal player shared by three pages (the "two labs" reading of 2.5); `n_samples` not exposed on the forms (would change stored inputs; long oscillator runs can have few samples per period, and the on-screen D9 warning says so); D7 deviation, a keydown handler on the slider (real-browser e2e confirms no double step).
- **Autopilot rules fa06475** (daily cap 2, weekly cap 6, your usage-reading gate) are on the working branch only; they reach `main` with the working branch's next PR.
- **History you may want cleaned (not blocking):** commit 60f4b1d's message names a personal reason for parking A2. Removing it needs a history rewrite, which only you can authorise; the recommendation is to leave it.
- **2.5 review leftovers (not blocking):** D9 note (Δω > γ) not built; D13 SweepPanel not generalised (schedule or accept); two wall-clock budget tests fail under load (make deterministic?); clamp per-run evaluations to the remaining budget.
- **2.5 plan, your call (not blocking):** D1/D5 treat `numerics/` and `physics/sweep_checks.py` as exempt from the "two labs" rule.
- **A2 parked (2026-11-23):** resume by saying so (`git revert 60f4b1d` on its own branch). Not blocking.
- **Learning-log drafts for PR #20, #23, #26, #27 and #28-#32 (the newest, "Roadmap 2.5 to 3.2"):** read, edit or approve (remove the DRAFT tag). Not blocking.
- **Next.js 16.4.1 security notice:** upgrade in its own PR (recommended). Not blocking.
- **Further time-stepping models on the workbench:** oscillator and quadratic-drag fixed-step studies (recommended: Phase 4). Not blocking.
- Roadmap: "best angle against drag strength" and "drag-law comparison" are in the capability map but in no step (recommend: schedule them).
- Ruleset on `main` has no required checks; stale branches (`backup/*`, `claude/epic-sagan-30vpv3`). Your clicks.
- Not blocking: `StrictModel` accepts `true` and `"2"` as numbers; sweep rate limit; replay "differs" for step counts; 2.1 and 2.4 clean-up lists.

## Last task: PR hygiene rules (chat session, 2026-11-29)
- **Committed and pushed to the working branch (no PR, minor docs edit):** `main` merged into the working branch (HANDOFF conflict resolved in git); both rules added to `CLAUDE.md` and the autopilot skill; personal and chat references removed from `docs/LOCAL_PAIRING.md` and `docs/AUTOPILOT_JOURNAL.md`. Past PR bodies edited on GitHub to match.

## Learning handoff
- **What it does:** a player replays a run's computed samples on the three physics pages; each frame shows the latest sample at or before the playback clock (sample-and-hold), never an invented in-between point.
- **Key concept:** aliasing. If too few samples (or frames, at high playback rates) fall in each period, the eye sees a false slow motion, like a wagon wheel in a film; the page warns below 8 displayed samples per period.
- **Trade-off:** sample-and-hold is honest but can look jerky; interpolation would look smoother but draw positions the model never computed.
