Last updated: 2026-12-09, 4.4 slices 3 (page) and 4 (docs) built by the autopilot
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
Autopilot, roadmap 4.4 (long-run integrator comparison) on `autopilot/working`: all four slices are
built and pushed (no PR yet). The next tick is the review-and-fix tick: the slice 1 reviewer, the
whole-step review (also Part 27 and `docs/briefs/4.4.md`), fixes, `scripts/check.sh --e2e`, then
the PR. CI: not run (no PR).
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
- **Slow timing test (new):** `tests/api/test_orbit_integrators_limits.py::test_the_worst_valid_request_completes_within_a_generous_time_and_size` asserts under 25 s; it took 45.6 s once in the full run (machine loaded) and passed twice alone (file 40-42 s). Raise the bound or keep it: your call.
- **Cloud Playwright:** the installed browser is build 1243, Playwright asks for 1194; a session
  links the 1243 headless shell under the 1194 path before running end-to-end tests.

## Last task: 4.4 build tick (autopilot, 2026-12-09 18:59-19:45 UTC)
- **Committed and pushed:** slice 3 (page `/physics/orbits/integrators`, wiring, nav links, Vitest and
  Playwright tests) and slice 4 (`SCIENTIFIC_VALIDATION.md`, `ARCHITECTURE.md` 35, ROADMAP 4.4 done,
  README, guide Part 27, `docs/briefs/4.4.md`).
- **Checks run:** slice 3 Acceptance green (Vitest 281, Playwright 37); backend 9693 passed with one
  load-sensitive timing failure that passed on two re-runs; frontend lint, format, tsc, Vitest 938,
  build, full Playwright 140 passed; doc index and 104 excerpts match.
- **Decision taken:** dimensionless CSV columns reuse the "dimensionless" unit key; reverse in
  `orbitIntegratorTables`.

## Learning handoff
- **What it is:** four time-stepping methods run on one orbit for many orbits and are compared with
  the exact orbit; Euler's energy drifts, the symplectic methods stay in a band, a fixed step fails on
  eccentric orbits.
- **Key concept:** formulas that use only + − × ÷ can be run on exact fractions, so conservation
  laws are tested with no tolerance at all.
- **Trade-off:** the IB guide stops at momentum; e and the pulse shape go beyond it, so the page
  badges each result as syllabus, extension or modelling choice.
