Last updated: 2026-12-09, autopilot plan-and-build tick for 4.4: plan reviewed, slice 1 built (not pushed as a PR)
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
Autopilot, roadmap 4.4 (long-run integrator comparison) on `autopilot/working`: the plan
(`docs/plans/ROADMAP_4_4_PLAN.md`) is reviewed by 3 reviewers and slice 1 (core, schemas, model,
checks IC1-IC5, `invariant_error`) is built and green (116 tests), marked review pending. The
next tick is a build tick: slices 2 (API), 3 (page), 4 (docs, guide Part 27, brief), then the
review-and-fix tick. No PR yet; nothing in this branch is merged to `main` beyond PRs #48-#50.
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

## Last task: autopilot tick 2026-12-09 (plan-and-build, 4.4)
- **Committed and pushed on `autopilot/working`:** the merge of `origin/main` (PRs #48-#50), the
  learning-log `DRAFT` for those three PRs, the 4.4 plan (reviewed).
- **Built, committed locally then pushed with this handoff:** slice 1: `physics/orbits/integrator_*.py`,
  `invariant_error` in `numerics/workbench.py`, 116 tests (the 3 new files plus the workbench file).
- **Plan changes found by measurement:** the Euler slope window moved to N_o 1024-16384; RK4 to
  128-1024; the claim "Verlet 10^2 better than RK4's final energy" was false and removed; escape
  (E >= 0) is a stop; the stop wrapper returns a NaN state so the shared driver keeps earlier nodes.
- **Not built yet:** the growth-slope fit (D6), response schema and decimation (D8), calling
  `run_orders` from the model: slice 2.
- **Checks:** Acceptance 116 passed; full backend suite 9,420 passed, 0 failed (builder's run).

## Learning handoff
- **What it is:** two bodies collide or push apart; momentum is always kept, kinetic energy only
  in elastic collisions; the impulse is the area under the force-time graph.
- **Key concept:** formulas that use only + − × ÷ can be run on exact fractions, so conservation
  laws are tested with no tolerance at all.
- **Trade-off:** the IB guide stops at momentum; e and the pulse shape go beyond it, so the page
  badges each result as syllabus, extension or modelling choice.
