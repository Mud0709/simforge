Last updated: 2026-12-02, Phase 3 complete; Phase 4 phase plan written and reviewed
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Read and approve the Phase 4 plan** (`docs/plans/ROADMAP_4_PHASE_PLAN.md`), in the PR from
`feature/phase4-plan`, which also carries the 3.7 learning-log entry as a `DRAFT`. Once you approve
the step split (or change it), 4.1 (1-D collisions) gets its own plan and build. The autopilot is
still **paused** (scheduled task disabled 2026-11-29) until you resume it yourself.
Known red: none. The Next.js security notice still stops the first `next build` (a retry passes).
The flaky `multiplier.spec.ts:158` (chart data read before Plotly attaches it) is fixed in PR #41.

## Open decisions
- **Phase 4 forks, recommended options taken (blocks: 4.1 plan):**
  1. five steps in the paragraph's order (1-D collisions, 2-D discs, orbits, integrator study,
     gas);
  2. 4b (the gas) in this phase, last and gated on 4.2;
  3. collisions resolved as pairs in a stated order, touching starts refused;
  4. SI units with cited presets;
  5. bound orbits only in 4.3;
  6. 1-D and 2-D as two models on one engine.
  Reversing 1(b) (orbits first) or 2(b) (no gas) changes the roadmap, so it is your call.
- **Phase 3 cleanup PR #41** (`fix/phase3-cleanup`): transitive tie groups, the sensitivity
  golden digest re-pinned (it matched only within tolerance after the 3.7 review fix), and the
  multiplier e2e chart-data race. Left as a design note: replay recomputes the impulse-response
  and sensitivity studies for their tolerance floor (fixing it changes the shared interface).
- **Learning log:** the 3.7 entry is `DRAFT` (in this PR); the 3.6 entry went in with PR #39 as a
  `DRAFT`.
- **Older notes:** a NumPy upgrade changes the Monte Carlo draws (re-pin its golden run); the 3.5
  New Classical trough-lag replay note; golden re-pins change the `resonance_sweep` and `ad_as`
  digests on this CPU; Taylor/Okun defaults "not verified"; `flatten` has no recursion cap; the
  open Projectile Core items (best angle against drag strength, drag-law comparison); delete
  `claude/laughing-brahmagupta-50jkiy` when you like; the Next.js 16.4.1 upgrade, A2 parked and
  the ruleset without required checks are unchanged.

## Last task: Phase 4 phase plan (project thread, 2026-12-02)
- **Committed and pushed on `feature/phase4-plan`, PR #40 open (draft, not merged):**
  - the 3.7 learning-log draft and Phase 3 marked ✅;
  - the Phase 4 phase plan, reviewed by 3 reviewers (science, numerics, scope);
  - the must-fix findings applied: the Galperin setup, a gravity-free collapse reference, the
    finite-N speed law, the approximate hard-disc correction, frames as exact samples at event
    times, stale events and float drift;
  - the Phase 4 step table in `ROADMAP.md` (all ⏳).
- No code changed, so no test run was needed (docs index regenerated).

## Learning handoff
- **What it is:** a plan that splits Phase 4 into five steps, each with its independent references.
- **Key concept:** hard bodies move in straight lines between collisions, so an event-driven
  engine jumps from one collision to the next exactly, with no time step; orbits have an exact
  answer from Kepler's equation, to test integrators against.
- **Trade-off:** exact event-driven motion makes edge cases (simultaneous or grazing contacts,
  inelastic collapse) explicit, and each one needs a stated rule.
