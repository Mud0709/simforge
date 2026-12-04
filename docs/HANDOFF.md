Last updated: 2026-12-04, 4.2 (discs in a box) built and reviewed; PR open
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Review and merge the 4.2 PR** from `feature/phase4-2-discs` (discs in a box: engine, API,
the "Discs in a box" view of `/physics/collisions`, guide Part 25, brief 4.2). After the merge the
4.2 learning-log entry is written as a `DRAFT`. Next on the roadmap: 4.3 (two-body orbits), plan
first. The autopilot is still **paused** (scheduled task disabled 2026-11-29) until you resume it.
Known red: none. The Next.js security notice still stops the first `next build` (a retry passes).

## Open decisions
- **Jams against walls (4.2, does not block):** a disc pressed into a wall or a corner by another,
  with a small wall restitution, cascades at one instant until the speeds underflow, because there
  is no resting-contact rule. Taken for now: the run stops (at rest, or at the event cap) with the
  collapse label and a note. Options: (a) keep this (recommended until 4b needs more), (b) add a
  2-D resting-contact rule (a model decision of its own).
- **4.2 forks** (recommended options taken, as planned): a separate 2-D engine; no position
  correction; at most 8 discs and 20,000 events; one page with a switch and a new `DiscScene`;
  one e for all pairs; e ≥ 0.01 for discs; four slices.
- **Learning log:** entries 3.3-3.7 and 4.1 are `DRAFT`, awaiting you.
- **Older notes:** a NumPy upgrade changes the Monte Carlo draws (re-pin its golden run); the
  `resonance_sweep`, `ad_as` and Monte Carlo golden runs match only within tolerance on this
  cloud CPU; replay recomputes the impulse-response and sensitivity studies for their tolerance
  floor; a stored summary holding `Infinity`, or a non-object `inputs`, gives a 500 in the shared
  replay layer (integers beyond float range no longer do); Taylor/Okun defaults "not verified";
  `flatten` has no recursion cap; the Next.js 16.4.1 upgrade, A2 parked and the ruleset without
  required checks are unchanged.

## Last task: 4.2 build (project thread, 2026-12-04)
- **Merged before it:** PR #43 (the 4.2 plan).
- **Committed and pushed on `feature/phase4-2-discs`, PR open (not merged):**
  - `engine_discs.py`, `discs_model.py`, `discs_schemas.py`; the discs route, registry entry and
    golden run; the discs view, `DiscScene` and the 1.6 wiring.
  - Tests: 144 engine and schema tests written independently, 9 review regressions, 251 API
    tests, 58 frontend unit tests, 7 end-to-end tests and 1 stored-fields case.
  - Reviews: science (slice 1), security (slice 2) and whole-step, every must-fix applied.
  - Docs: decision 32, the validation section, README, ROADMAP 4.2 ✅, guide Part 25 and brief 4.2.
- **Shared-layer fix:** the experiment log and replay treat integers beyond float range as
  non-numbers (a tampered record no longer gives a 500).

## Learning handoff
- **What it is:** up to eight smooth discs in a box, simulated event by event with no time step.
- **Key concept:** a smooth collision pushes only along the line of centres, so only that velocity
  component changes; equal elastic discs, one at rest, leave at 90°.
- **Trade-off:** the contact time is a quadratic root computed in a stable form, but near-contacts
  are ill-conditioned and long 2-D runs are chaotic, so they are checked by conservation laws.
