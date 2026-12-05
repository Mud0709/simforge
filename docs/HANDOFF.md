Last updated: 2026-12-05, 4.3 (two-body orbits) built and reviewed; PR open
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Review and merge the 4.3 PR** from `feature/phase4-3-orbits` (two-body orbits: model, API,
`/physics/orbits`, guide Part 26, brief 4.3). The autopilot is on with Phase 4 authorised; its
STATE holds `stop: waiting-review` while 4.3 is in this PR, and the merge (which changes this
file) clears it. Its next units are then the 4.3 learning-log `DRAFT` and the 4.4 plan.
Known red: none. The Next.js security notice still stops the first `next build` (a retry passes).

## Open decisions
- **4.3 forks** (recommended options taken, as planned): the relative state as input; e ≤ 0.99;
  barycentre at rest; a new page with `OrbitScene`; four slices.
- **Resting-contact rule for disc jams:** plan merged (PR #46), not built. Building it means stored
  4.2 discs runs can no longer be rerun (they stay viewable). Build only on the author's go.
- **Learning log:** entries 3.3-3.7, 4.1 and 4.3 are `DRAFT`, awaiting you. Learning-log draft for PR #47: read it, edit or approve (remove the DRAFT tag).
- **Older notes:** a NumPy upgrade changes the Monte Carlo draws (re-pin its golden run); the
  `resonance_sweep`, `ad_as`, NK, line-collisions and Monte Carlo golden runs match only within
  tolerance on this cloud CPU; a stored summary holding `Infinity`, or a non-object `inputs`, gives
  a 500 in the shared replay layer; Taylor/Okun defaults "not verified"; `flatten` has no recursion
  cap; the Next.js 16.4.1 upgrade, A2 parked and the ruleset without required checks are unchanged.
- **Cloud Playwright:** the installed browser is build 1243, Playwright asks for 1194; a session
  links the 1243 headless shell under the 1194 path before running end-to-end tests.

## Last task: 4.3 build (project thread, 2026-12-05)
- **Merged before it:** PR #45 (4.3 plan) and PR #46 (resting-contact plan).
- **Committed and pushed on `feature/phase4-3-orbits`, PR open (not merged):**
  - `physics/orbits/` (`kepler.py`, `two_body.py`, `schemas.py`, `model.py`), the route
    `api/routes/orbits.py`, registry, outputs, golden run (appended, others unchanged).
  - Frontend: `/physics/orbits`, `OrbitsLab`, `OrbitsResults` (apsides marked), `OrbitScene`, the
    1.6 wiring, nav and home card.
  - Tests: 231 core tests written independently (7 planned mutants caught), 4 review
    regressions, 296 API tests, 20 unit, 7 scene and 7 end-to-end tests, a stored-fields case.
  - Reviews: core (slice 1), security and whole step; must-fix (a tiny duration gave a 500)
    and worth-doing items applied.
  - Docs: decision 33, the validation section, README, ROADMAP 4.3 ✅, guide Part 26, brief 4.3.
- **Build changes to the plan:** the Kepler stop test now scales with 1/(1 − e cos E) (the plan's
  looped near periapsis at e ≥ 0.9); runs shorter than 10⁻⁹ of a period are refused; subnormal
  anomalies are flushed to 0; the Moon's mass is 7.346 × 10²² kg.
- **Checks:** `scripts/check.sh --e2e`: 9,355 passed, 6 skipped, 0 failed, then the build
  stopped at the known Next.js notice; the retried build passed and Playwright passed 121 of 121.

## Learning handoff
- **What it is:** two bodies under gravity, computed exactly at any time from Kepler's equation.
- **Key concept:** two bodies reduce to one around a fixed centre of mass M = m₁ + m₂; Kepler's
  equation M = E − e sin E has no formula for E, so Newton's method inside a bracket solves it.
- **Trade-off:** long ellipses lose digits near periapsis, so the code rewrites the formulas with
  sin²(E/2) and caps e at 0.99; the per-run checks test arithmetic, the tests test the physics.
