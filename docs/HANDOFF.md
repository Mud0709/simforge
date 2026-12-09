Last updated: 2026-12-09, 4.4 slice 2 (API) built in a project thread after the autopilot's plan-and-build tick
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
Autopilot, roadmap 4.4 (long-run integrator comparison) on `autopilot/working`: plan reviewed,
slice 1 (core) and slice 2 (API, registry, golden run, contract) built and green. The next tick is
a build tick: slice 3 (page) and slice 4 (docs, guide Part 27, brief), then the review-and-fix
tick (slice 1 reviewer, whole-step review, full check, PR). No PR yet.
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

## Last task: 4.4 slice 2 by hand (project thread, 2026-12-09 13:10-13:40 UTC)
- **Committed and pushed on `autopilot/working`:** `api/routes/orbit_integrators.py` (simulate,
  info, presets; registry entry, tolerances, headline), the response schema (orbit-end series, a
  200-bin energy envelope, the last orbit's path, growth fits labelled observed), `growth_fit`
  (D6) in the study, `run_out`/`summary` in the model, registry, outputs union, router, one golden
  run appended (others untouched), OpenAPI and TypeScript types regenerated, an SV stub with the
  measured worst request (12.7 s, 544 KB).
- **Decision taken:** the API does not call `run_orders` (convergence orders stay a slice-1 test;
  the page's slope table shows the D6 growth fits). Reverse: add an orders block to the response.
- **Checks run:** slice 2 Acceptance 368 passed; full backend 9,694 passed, 6 skipped; ruff, mypy,
  tsc, Vitest `src/lib` 221 passed; `/security-review`: no findings.
- **Earlier today (autopilot tick):** merge of `origin/main`, learning-log draft for PRs #48-#50,
  the 4.4 plan (3 reviewers), slice 1 (116 tests).

## Learning handoff
- **What it is:** two bodies collide or push apart; momentum is always kept, kinetic energy only
  in elastic collisions; the impulse is the area under the force-time graph.
- **Key concept:** formulas that use only + − × ÷ can be run on exact fractions, so conservation
  laws are tested with no tolerance at all.
- **Trade-off:** the IB guide stops at momentum; e and the pulse shape go beyond it, so the page
  badges each result as syllabus, extension or modelling choice.
