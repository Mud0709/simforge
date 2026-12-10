# Autopilot state

Read and updated by every autopilot tick (`.claude/skills/autopilot/SKILL.md`). The author can
edit it too: set `stop:` to `none` to clear a stop, or add a line starting `Answer:` under an
item in "Open decisions" of `docs/HANDOFF.md`. On/off is not here: it is the scheduled task's
enabled flag only (skill step 6).

stop: none (the other values, set by a tick: `blocked`, `waiting-review`). The 4.3 stop cleared
  on 2026-12-05 when the author merged PR #47; a project thread drafted the 4.3 learning-log entry
  (PR #47) on this branch the same day, so the next unit is the 4.4 plan.
scheduled task: SimForge autopilot (fresh session), id trig_01LWbTdfvYfXswNkcewkKTUU (a fresh
  session per run, repository attached, auto-fix off, model per the `CLAUDE.md` table; three times a day at
  02:59, 10:59 and 18:59 UTC, `59 2,10,18 * * *`, since 2026-11-22; was twice a day from 2026-11-03). The old task
  trig_01D81BmGR4kh1SUbMrdbJi4F (bound to one session) is disabled and kept; never re-enable it.
work limit from: 47901c6
ladder rung: none (the retry ladder by model, skill step 4)
failures: none
branch: see the `Working branch:` line of `docs/HANDOFF.md` on `origin/main`.
Authorised phase: Phase 4 (Physics Lab, collisions and orbits), by the author on
2026-12-04, starting from the 4.3 build once the 4.3 plan merges (was Phase 2 from 2026-10-24). Plans: checked by fresh reviewers as `CLAUDE.md` says, must-fix findings only
(since 2026-11-07; before, the autopilot accepted its own defaults).

## Budget (the author may edit these numbers)
- unit of work: one phase of a roadmap step for all its slices: a plan-and-build tick, then a
  review-and-fix tick that collects every review (the author's rule of 2026-12-09, replacing the
  plan / build / review-and-fix ticks of 2026-11-22). Tick boundary: no new slice after 6
  subagents or 90 minutes in one tick, so a tick never uses a whole five-hour window. Caps: 4 working subagents per slice across the step and 24 per tick, 5 Haiku
  helper spawns per slice per tick, 12 commits between work-limit resets (skill steps 0b and 4).
- working runs per day: 3 (the author's rule of 2026-12-09, so every tick can work; was 2 from
  2026-11-28, 3 from 2026-11-22, 2 from 2026-11-03, 1 before). Days run 24 h from 02:00 UTC.
  Counted in git from `Autopilot-run: work` commits, because a fresh session cannot read live
  usage. With three ticks a day, the day's third tick usually skips.
- working runs per 7 days: 18 (set 2026-12-09 at the author's request for a heavy week; was 6
  from 2026-11-28). A proxy for the account's 7-day limit: one roadmap step now takes about 2-3
  working runs (plan-and-build, review-and-fix, sometimes a follow-on build tick); the
  learning-log draft rides along with the next tick.
- usage ceiling: 0.80 (7-day utilisation, as Claude's usage page shows it).
- usage reading: none (written only by the author, e.g. `0.72 on 2026-11-28`, or `hold` to stop
  all working runs until removed; a reading expires 7 days after its date. The autopilot never
  writes this line.)

## Measured tick costs, historical (7-day utilisation before → after; readings existed only in sessions that could read usage)
- 2026-10-24 12:44 UTC (test tick 2, planning 1.6): 0.73 → 0.73, under 0.01 at the 1%
  resolution of the readings (5-hour window 0.24 → 0.27). Readings are rounded to 0.01, so
  costs below that show as 0.
- 2026-10-25 04:27 UTC (planning Phase 2 and 2.1, one high-effort subagent): 0.00 → 0.02.
- 2026-10-28 07:23 UTC (planning 2.2, one high-effort subagent): 0.44 → 0.47.
- 2026-10-28 08:27 UTC (2.2 slice 1, builder + reviewer, both high): 0.47 → 0.49.
- 2026-10-28 12:42 UTC (2.2 slice 2, builder + reviewer, both high; long measurements): 0.50 → 0.57.
  Estimated tick cost is now 0.07 (largest of the last three: 0.03, 0.02, 0.07).
- 2026-10-28 16:26 UTC (2.2 slice 3, builder + security reviewer, both high): 0.57 → 0.64.
- 2026-10-28 20:27 UTC (2.2 slice 4, builder + reviewer, both medium): 0.64 → 0.68.
- 2026-10-29 00:27 UTC (2.2 slice 5, docs writer + reviewer, both medium; full e2e check): 0.69 → 0.74.
For scale: on 2026-10-24 a short reply in this session moved the 7-day window by about 0.01.

## Step costs (one line per merged roadmap step; unknown parts written "unknown")
- 2.2 (PR #14): 7-day usage 0.44 → 0.74 (about 0.30 of a week) over 6 ticks: planning plus 5
  slices, builder and reviewer per slice (high, then medium); measured from usage readings.
- 2.3 (PR #26): 10 journalled autopilot ticks 2026-11-09 to 2026-11-19 for slices 2-5 plus
  chat sessions for planning, slice 1 and the slice 2 review (not counted); subagents by agent,
  rungs and usage unknown (no usage readings in fresh sessions).
- 2.4 (PR #27): planned and built in one chat session 2026-11-19 (slices 1-5, risky slices
  reviewed, whole-step review); usage, subagents by agent and rungs unknown (no usage readings).

## Current unit
Roadmap 4.4 (long-run integrator comparison), Phase 4: complete. The review-and-fix tick was done
by hand in a project thread on 2026-12-09 19:55-21:00 UTC (not an `Autopilot-run` commit, so it
does not count toward the run caps): slice 1 reviewer and whole-step reviewer (Opus), must-fix and
worth-doing fixes applied, latest `main` merged, `scripts/check.sh --e2e` green (backend, then
frontend and Playwright after one test fix), PR opened from this branch (never merged here).
Next tick: the PR is the step's own unmerged PR (skill step 2.5). After it merges: the 4.4
learning-log `DRAFT` only. Roadmap 4.5 (4b, kinetic-theory gas) is **not the autopilot's**: its plan
was reviewed on `docs/phase4-5-plan` and the author asked (2026-12-10) for a project thread to build it
on `feature/phase4-5-kinetic-gas` with every recommended fork; the autopilot does not plan or build
4.5 and touches neither branch. After the 4.4 learning-log draft, it waits (no new step) until 4.5 merges.
Subagents for 4.4: 3 plan reviewers, 4 test writers, 1 builder, 1 security reviewer, 2 reviewers.
