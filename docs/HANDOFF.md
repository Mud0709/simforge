Last updated: 2026-12-05, IB Foundations P3 (momentum and collisions) built and reviewed; PR open
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Review and merge the IB Foundations P3 PR** from `feature/ib-foundations-physics` (Track A2:
momentum, impulse and collisions in the new `/foundations` area). Track B is unchanged: the
autopilot's next units on `autopilot/working` are still the 4.3 learning-log `DRAFT` and the 4.4
plan. Parallel threads are building the Economics and Quant Foundations modules on their own
branches; whichever PR merges second merges `main` and resolves the shared-file conflicts.
Known red: none. The Next.js security notice still stops the first `next build` (a retry passes).

## Open decisions
- **Next IB Physics modules (chosen 2026-12-05):** circular orbits (P9, on 4.3), SHM (P5, on the
  oscillator), motion graphs (P1, on the projectile engine), one PR each, after P3.
- **Resting-contact rule for disc jams:** plan merged (PR #46), not built. Building it means stored
  4.2 discs runs can no longer be rerun (they stay viewable). Build only on the author's go.
- **Learning log:** entries 3.3-3.7, 4.1, 4.3 and the IB Foundations entry (PRs #48-#50) are `DRAFT`, awaiting you. Learning-log draft for PRs #48-#50: read it, edit or approve (remove the DRAFT tag).
- **Older notes:** a NumPy upgrade changes the Monte Carlo draws (re-pin its golden run); the
  `resonance_sweep`, `ad_as`, NK, line-collisions and Monte Carlo golden runs match only within
  tolerance on this cloud CPU (re-pinning them all changes 21 lines; only new runs were appended);
  a stored summary holding `Infinity`, or a non-object `inputs`, gives a 500 in the shared replay
  layer; Taylor/Okun defaults "not verified"; `flatten` has no recursion cap; the Next.js 16.4.1
  upgrade and the ruleset without required checks are unchanged.
- **Cloud Playwright:** the installed browser is build 1243, Playwright asks for 1194; a session
  links the 1243 headless shell under the 1194 path before running end-to-end tests.

## Last task: IB Foundations P3 (project thread, 2026-12-05)
- **Committed and pushed on `feature/ib-foundations-physics`, PR open (not merged):**
  - Backend `foundations/physics/collisions/` (`core.py`, `schemas.py`, `model.py`), route
    `api/routes/foundations_physics.py`, registry, outputs union, one golden run appended.
  - Frontend: `/foundations` index, `/foundations/physics`, `/foundations/physics/collisions`
    (bars, force-time graph, 4.1 `CollisionScene` for 1-D, momentum vectors for 2-D), nav link,
    home card, 1.6 wiring, Vitest and Playwright specs, a stored-fields case.
  - Tests: 364 exact-Fraction core tests, 305 model tests (corner grid, mutant, pulse, frames),
    18 API tests.
  - Review: one whole-step reviewer; must-fix items (a preset note, an exercise above the mass
    limit) and worth-doing items (badges at e = 0, a rounded-elastic note, plan wording) applied.
  - Docs: SV section, learning guide Part F1, brief A2, ARCHITECTURE decision 34 (the Foundations
    layout for all three labs), README, ROADMAP A2 ✅ (Track A rows only), the A2 plan's revision.
- **Plan changes:** D1 replaced (Claude built the core; no author sittings); paths moved to
  `/foundations`; check FC-ENGINE added (the 4.1 engine as a second code path).
- **Checks:** `scripts/check.sh --e2e`: 10,050 passed, 6 skipped, 0 failed, then the build stopped
  at the known Next.js notice; the retried build passed and Playwright passed 124 of 126; the two
  failures were in the new spec (an ambiguous button name, a chart found by text), fixed, and the
  spec plus stored-fields then passed 32 of 32.

## Learning handoff
- **What it is:** two bodies collide or push apart; momentum is always kept, kinetic energy only
  in elastic collisions; the impulse is the area under the force-time graph.
- **Key concept:** formulas that use only + − × ÷ can be run on exact fractions, so conservation
  laws are tested with no tolerance at all.
- **Trade-off:** the IB guide stops at momentum; e and the pulse shape go beyond it, so the page
  badges each result as syllabus, extension or modelling choice.
