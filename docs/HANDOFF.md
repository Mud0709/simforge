Last updated: 2026-12-04, 4.3 plan written and reviewed; PR open
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Review and merge the 4.3 plan PR** from `docs/phase4-3-plan` (two-body orbits from Kepler's
equation, reviewed; the approved 4.2 learning-log entry). The autopilot is **on** again (enabled
2026-12-04) with Phase 4 authorised from the 4.3 build: its STATE holds `stop: waiting-review`
until this PR merges, which changes this section and clears the stop, so its next tick builds 4.3.
Separately, the resting-contact plan (PR from `docs/discs-resting-contact-plan`) waits for your
choice of its forks; it is built by a thread on your go, not by the autopilot.
Known red: none. The Next.js security notice still stops the first `next build` (a retry passes).

## Open decisions
- **4.3 forks** (recommended options taken): the relative state vector as input (elements as
  output); e ≤ 0.99; barycentre at rest; a new page `/physics/orbits` with `OrbitScene`; four
  slices. Change any by editing the plan before slice 1.
- **Jams against walls (4.2):** the resting-contact plan proposes a perfectly inelastic impulse on
  the jammed contact network. Its fork 1 touches stored data: stored 4.2 discs runs could no
  longer be rerun (they stay viewable). Options: build it as planned, or keep the status quo (the
  jam is labelled, no build).
- **Learning log:** entries 3.3-3.7 and 4.1 are `DRAFT`, awaiting you (4.2 approved).
- **Older notes:** a NumPy upgrade changes the Monte Carlo draws (re-pin its golden run); the
  `resonance_sweep`, `ad_as` and Monte Carlo golden runs match only within tolerance on this
  cloud CPU; replay recomputes the impulse-response and sensitivity studies for their tolerance
  floor; a stored summary holding `Infinity`, or a non-object `inputs`, gives a 500 in the shared
  replay layer; Taylor/Okun defaults "not verified"; `flatten` has no recursion cap; the Next.js
  16.4.1 upgrade, A2 parked and the ruleset without required checks are unchanged.

## Last task: 4.3 plan and resting-contact plan (project thread, 2026-12-04)
- **Merged before it:** PR #44 (4.2 discs in a box).
- **Autopilot:** scheduled task enabled; `autopilot/working` STATE commits e2bdfc1 and its
  follow-up (Phase 4 authorised, waiting for this plan) pushed.
- **Committed and pushed on `docs/phase4-3-plan`, PR open (not merged):** the 4.2 learning-log
  entry (approved), `docs/plans/ROADMAP_4_3_PLAN.md` (3 reviews, must-fix applied), the ROADMAP
  link and 🔜 on 4.3, this handoff.
- **Committed and pushed on `docs/discs-resting-contact-plan`, PR open (not merged):**
  `docs/plans/DISCS_RESTING_CONTACT_PLAN.md` (3 reviews, must-fix applied).
- **Prototypes (observed, not committed):** the Kepler solver within 0.67ε·2π/(1 − e cos E) of a
  50-digit reference in at most 11 iterations; the resting-contact rule matched the pairwise
  cascade's final velocities to 9 digits on seven jams.

## Learning handoff
- **What it is:** two bodies under gravity, computed exactly at any time from Kepler's equation.
- **Key concept:** the two-body problem reduces to one body around a fixed centre; Kepler's
  equation M = E − e sin E has no algebraic solution, so it is solved by Newton's method with a
  bracket that guarantees it converges.
- **Trade-off:** near-radial orbits (e → 1) are ill-conditioned: errors grow like 1/(1 − e), so
  e is capped at 0.99 and every tolerance carries that factor.
