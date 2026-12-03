Last updated: 2026-12-03, roadmap 4.1 (1-D collisions) built and reviewed
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Review and merge the 4.1 PR** from `feature/phase4-1-collisions-line` (1-D collisions:
engine, API, page `/physics/collisions`, Physics guide Part 24, brief `docs/briefs/4.1.md`).
After the merge, 4.2 (2-D discs) gets its own plan. The autopilot is still **paused**
(scheduled task disabled 2026-11-29) until you resume it yourself.
Known red: none. The Next.js security notice still stops the first `next build` (a retry passes).

## Open decisions
- **4.1 build changes, recommended options taken** (all in `docs/plans/ROADMAP_4_1_PLAN.md`):
  1. the collapse label needs dissipation and shrinking closing speeds, at 10/10 events (the
     plan's 50/20 also fired on elastic π-billiard runs);
  2. with e = 0, a touching group takes one common velocity in one event, and a stuck group
     driven into a wall rests in one event when the cascade's ratio (M − (1 + e_w)m_wall)/M
     is ≥ 0; the alternative is refusing such runs;
  3. the scene's caption counts collisions passed between frames, instead of drawing an extra
     frame (which would change the shared player).
- **Learning log:** the 4.1 entry is written as a `DRAFT` after the merge.
- **Older notes:** a NumPy upgrade changes the Monte Carlo draws (re-pin its golden run); the
  `resonance_sweep`, `ad_as` and Monte Carlo golden runs match only within tolerance on this
  cloud CPU; replay recomputes the impulse-response and sensitivity studies for their tolerance
  floor (a shared-interface change); a stored summary holding `Infinity`, or a non-object
  `inputs`, gives a 500 in the shared replay layer (found in the 4.1 security review, not caused
  by it); Taylor/Okun defaults "not verified"; `flatten` has no recursion cap; the Next.js 16.4.1
  upgrade, A2 parked and the ruleset without required checks are unchanged.

## Last task: roadmap 4.1, 1-D collisions (project thread, 2026-12-03)
- **Merged before it:** PR #40 (Phase 4 plan) and PR #41 (Phase 3 cleanup); main merged into
  this branch.
- **Committed and pushed on `feature/phase4-1-collisions-line`, PR open (not merged):**
  - `physics/collisions/` (engine, model, schemas, 8 presets), route, registry entry, golden run;
  - the page, the scene and the 1.6 wiring (CSV, stored fields, reopening; no overlay);
  - tests: engine 58, schemas 58, review regressions 8, API 53, limits 131; page and scene 26 +
    10, CSV 5, end-to-end 11 + 2 stored-fields cases;
  - reviews: plan (3), engine (1), security (1), whole step (1); every must-fix applied;
  - `SCIENTIFIC_VALIDATION.md`, `ARCHITECTURE.md` decision 31, `ROADMAP.md` 4.1 ✅, `README.md`,
    guide Part 24, brief.

## Learning handoff
- **What it is:** blocks on a line, simulated collision by collision with no time step.
- **Key concept:** between collisions the motion is a straight line, so the engine computes the
  next collision time from the gap and the closing speed and jumps to it; restitution e sets
  the energy lost, ΔKE = −½μ(1 − e²)c².
- **Trade-off:** exact motion makes the awkward cases (simultaneous contacts, e = 0 clusters,
  inelastic collapse) explicit, and each needs a stated modelling rule rather than a hidden one.
