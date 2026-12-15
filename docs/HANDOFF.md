Last updated: 2026-12-15, Track A P11 (uncertainties and graphing) built in a project thread; draft PR open
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Choose the Phase 7 rollout** (design system and IB-student page layout), then review the open
PRs one at a time: student-walkthrough bug fixes (`fix/student-walkthrough-bugs`), A3 taxes,
subsidies and price controls (`feature/ib-e3-government-intervention`), P10 radioactive decay
(`feature/ib-p10-radioactive-decay`) and P11 uncertainties and graphing
(`feature/ib-p11-uncertainty`, draft). Each rewrites this file: whichever merges later gets main
merged in. GitHub CI is the full check (decision 2026-12-10). Known red: none. The Next.js
security notice still stops the first `next dev`/`next build` (a retry passes).

## Open decisions
- **Phase 7 rollout:** recommended B (tokens and a shared page skeleton, then an IB page on the
  A1 market, then IB views on Track B pages); A IB-first, C a separate IB shell, or wait.
- **P11 scope (recommended options, 2026-12-15):** two models on two pages; y error bars only;
  the max/min gradient lines found exactly, with a labelled by-eye fallback when no line fits;
  both Δm conventions shown; the random sample needs an error shape (uniform or normal), which
  the IB does not specify, so it is labelled beyond the syllabus; rounding to 1-2 s.f. labelled
  a common convention. Later options: x error bars, linearising transforms.
- **P10 scope:** activity as the mean over a step; a pointwise band; three half-life estimates.
- **A3 scope:** specific taxes only; a floor's surplus always bought; efficient rationing.
- **Disc jams:** the resting-contact rule (plan PR #46) is still unbuilt; build only on your go.
- **Learning log:** a 6.3-6.4 `DRAFT` is still owed; earlier drafts await you.
- **Older notes:** a NumPy upgrade changes seeded draws (re-pin those golden runs, now including
  P10 and P11); a stored summary holding `Infinity`, or a non-object `inputs`, gives a 500 in the
  shared replay layer; Taylor/Okun defaults "not verified"; `flatten` has no recursion cap; the
  Next.js upgrade and the ruleset without required checks are unchanged.
- **Cloud Playwright:** baseURL `http://localhost:3000` (127.0.0.1 pages do not hydrate in dev)
  and the `chromium_headless_shell-1243` executable.

## Last task: P11 (project thread, 2026-12-15)
- **Committed and pushed on `feature/ib-p11-uncertainty`, draft PR open, not merged:** plan
  `docs/plans/TRACK_A_P11_PLAN.md` (three reviewers); models `physics.foundations.uncertainty`
  and `physics.foundations.graphing` (`POST /api/v1/foundations/physics/{uncertainty,graphing}/
  simulate`, presets); pages `/foundations/physics/uncertainty` and `/graphing`; guide Part F6;
  validation section; brief A-P11; ROADMAP A5 ✅; IB_FOUNDATIONS P11 status.
- **Found while building:** float inputs accepted `true` as 1.0 (now strict in P11's schemas;
  the older Foundations models still accept it); raw-moment formulas cancel badly, so the exact
  moments use centred Gauss quadrature.
- **Checks run locally:** P11 model and API tests (independent writers, 270), registry, golden,
  replay, subnormals (454 in all); ruff, mypy; Vitest (P11 fields, 10); tsc, prettier, eslint;
  Playwright foundations-uncertainty (6) and the stored-fields Foundations cases. The full suite
  runs in CI.

## Learning handoff
- **What it is:** the IB uncertainty rules beside the exact worst case and a random sample; and
  the steepest and shallowest lines through every error bar.
- **Key concept:** the IB rule answers "how far could it be off?" to first order; a random
  sample answers "how far is it off typically?", which is smaller.
- **Trade-off:** finding the max/min lines exactly is reproducible, but a student's by-eye lines
  can differ a little; the page says so rather than pretending one is the IB answer.
