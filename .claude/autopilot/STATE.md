# Autopilot state

Read and updated by every autopilot tick (`.claude/skills/autopilot/SKILL.md`). The author can
edit it too: set `stop:` to `none` to clear a stop, or add a line starting `Answer:` under an
item in "Open decisions" of `docs/HANDOFF.md`. On/off is not here: it is the scheduled task's
enabled flag only (skill step 6).

stop: waiting-review (the other values: `none`, `blocked`). Set by the author on 2026-12-04: a
  project thread is writing the 4.3 plan (branch `docs/phase4-3-plan`) and has written the
  approved 4.2 learning-log entry there. Until that plan's PR merges, a tick plans nothing and
  drafts no learning-log entry. The merge changes "Open decisions" in `docs/HANDOFF.md`, which
  is the answer that clears this stop (skill step 1.2); the next unit is then the 4.3 build.
scheduled task: SimForge autopilot (fresh session), id trig_01LWbTdfvYfXswNkcewkKTUU (a fresh
  session per run, repository attached, auto-fix off, model per the `CLAUDE.md` table; three times a day at
  02:59, 10:59 and 18:59 UTC, `59 2,10,18 * * *`, since 2026-11-22; was twice a day from 2026-11-03). The old task
  trig_01D81BmGR4kh1SUbMrdbJi4F (bound to one session) is disabled and kept; never re-enable it.
work limit from: be06b6f
ladder rung: none (the retry ladder by model, skill step 4)
failures: none
branch: see the `Working branch:` line of `docs/HANDOFF.md` on `origin/main`.
Authorised phase: Phase 4 (Physics Lab, collisions, orbits and many bodies), by the author on
2026-12-04, starting from the 4.3 build once the 4.3 plan merges (was Phase 2 from 2026-10-24). Plans: checked by fresh reviewers as `CLAUDE.md` says, must-fix findings only
(since 2026-11-07; before, the autopilot accepted its own defaults).

## Budget (the author may edit these numbers)
- unit of work: one phase of a roadmap step for all its slices: a plan tick, a build tick, then
  a review-and-fix tick (the author's rule of 2026-11-22, replacing plan-then-build of
  2026-11-19). Caps: 4 working subagents per slice across the step and 24 per tick, 5 Haiku
  helper spawns per slice per tick, 12 commits between work-limit resets (skill steps 0b and 4).
- working runs per day: 2 (the author's rule of 2026-11-28; was 3 from 2026-11-22, which equalled
  the three ticks a day and so never bound; 2 from 2026-11-03, 1 before). Days run 24 h from 02:00 UTC.
  Counted in git from `Autopilot-run: work` commits, because a fresh session cannot read live
  usage. With three ticks a day, the day's third tick usually skips.
- working runs per 7 days: 6 (the author's rule of 2026-11-28; a default the author may change).
  A proxy for the account's 7-day limit: one roadmap step takes about 4 working runs (plan,
  build, review-and-fix, learning-log draft), so 6 is about one and a half steps a week.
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
Roadmap 2.6 (Animation): planned, built, reviewed and fixed in one chat session on 2026-11-28
(branch claude/project-thread-onns1h, draft PR #31; the author authorised the night's work and
paused this task until #31 merges). Phase 2 is complete when #31 merges. Next tick after the
merge: merge origin/main into the working branch, then the learning-log draft for PR #28-#31
together (step 2.4b). Phase 3 is not an authorised phase for the autopilot yet (its plan
and 3.1 were merged in PR #30 by another chat thread): after the drafts, stop and ask the author.
