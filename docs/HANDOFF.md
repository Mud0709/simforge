Last updated: 2026-12-03, 4.1 merged; 4.2 (discs in a box) planned and reviewed
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Read the 4.2 plan** (`docs/plans/ROADMAP_4_2_PLAN.md`) in the PR from `docs/phase4-2-plan`,
which also carries the 4.1 learning-log entry as a `DRAFT`. Say go (or change a fork) and 4.2 is
built from it. The autopilot is still **paused** (scheduled task disabled 2026-11-29) until you
resume it yourself.
Known red: none. The Next.js security notice still stops the first `next build` (a retry passes).

## Open decisions
- **4.2 forks, recommended options taken (blocks: 4.2 build):**
  1. a separate 2-D engine module beside 4.1's (partly reverses phase Q1 "one engine"; 4.1 stays
     untouched);
  2. no position correction in 2-D (an approach test and a measured overlap);
  3. at most 8 discs and 20,000 events;
  4. one page with a "line | discs" switch and a new `DiscScene` (phase Q7 said extend
     `CollisionScene`);
  5. one e for all disc pairs;
  6. e ≥ 0.01 for discs (e = 0 stays in 4.1, where its stuck-group rules exist);
  7. four slices instead of five.
- **4.1 build changes** (taken, in its plan): the collapse label's rule; the e = 0 group rules,
  including rest at a wall; the scene's caption counting collisions between frames.
- **Learning log:** entries 3.3-3.7 and 4.1 are `DRAFT`, awaiting you.
- **Older notes:** a NumPy upgrade changes the Monte Carlo draws (re-pin its golden run); the
  `resonance_sweep`, `ad_as` and Monte Carlo golden runs match only within tolerance on this
  cloud CPU; replay recomputes the impulse-response and sensitivity studies for their tolerance
  floor; a stored summary holding `Infinity`, or a non-object `inputs`, gives a 500 in the shared
  replay layer; Taylor/Okun defaults "not verified"; `flatten` has no recursion cap; the Next.js
  16.4.1 upgrade, A2 parked and the ruleset without required checks are unchanged.

## Last task: 4.2 plan (project thread, 2026-12-03)
- **Merged before it:** PR #42 (4.1, collisions on a line).
- **Committed and pushed on `docs/phase4-2-plan`, PR open (not merged):** the 4.2 plan, reviewed
  by 3 reviewers (science, numerics, scope) with every must-fix applied; the 4.1 learning-log
  `DRAFT`; the roadmap's plan link; this handoff. No code changed (docs index regenerated).

## Learning handoff
- **What it is:** a plan for discs colliding in a box, the 2-D version of 4.1.
- **Key concept:** in 2-D the impulse acts along the line joining the centres, so only the normal
  part of the relative velocity changes; equal elastic discs then leave at 90°.
- **Trade-off:** 2-D hard discs are chaotic, so long runs can only be checked by conservation
  laws and short runs by exact references; contact times near a graze are ill-conditioned.
