Last updated: 2026-12-05, IB Foundations P1 (kinematics and motion graphs) built; PR open (stacked on P5)
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Review and merge the IB Foundations Physics PRs in order:** P3 (momentum and collisions, branch
`feature/ib-foundations-physics`), P9 (orbits, `feature/ib-foundations-gravity`), P5 (SHM,
`feature/ib-foundations-shm`), then P1 (kinematics, `feature/ib-foundations-kinematics`). Each is
built on the one before, so its PR shows the earlier ones until they merge. Track B is unchanged:
the autopilot's next units on `autopilot/working` are still the 4.3 learning-log `DRAFT` and the
4.4 plan. Economics and Quant Foundations modules are on their own branches; whichever PR merges
second merges `main` and resolves the shared-file conflicts.
Known red: none. The Next.js security notice still stops the first `next build` (a retry passes).

## Open decisions
- **IB Physics modules chosen on 2026-12-05 are all built** (P3, P9, P5, P1). The others (P2,
  P4, P6-P8, P10, P11) need new engines; which next, if any, is the author's call.
- **Resting-contact rule for disc jams:** plan merged (PR #46), not built. Building it means stored
  4.2 discs runs can no longer be rerun (they stay viewable). Build only on the author's go.
- **Learning log:** entries 3.3-3.7 and 4.1 are `DRAFT`, awaiting you; 4.3's is not written yet.
- **Older notes:** a NumPy upgrade changes the Monte Carlo draws (re-pin its golden run); several
  golden runs match only within tolerance on this cloud CPU (only new runs were appended); a stored
  summary holding `Infinity`, or a non-object `inputs`, gives a 500 in the shared replay layer;
  Taylor/Okun defaults "not verified"; `flatten` has no recursion cap; the Next.js 16.4.1 upgrade
  and the ruleset without required checks are unchanged.
- **Cloud Playwright:** the installed browser is build 1243, Playwright asks for 1194; a session
  links the 1243 headless shell under the 1194 path before running end-to-end tests.

## Last task: IB Foundations P1 (project thread, 2026-12-05)
- **Pushed on `feature/ib-foundations-kinematics` (from P5's branch), PR open as draft, not merged:**
  - Backend `foundations/physics/kinematics/` (`core.py`, `schemas.py`, `model.py`), two kinds
    (`line`, `projectile`), seven presets, checks KIN-SUVAT, KIN-AREA, KIN-GRADIENT, PROJ-ENGINE
    (the main lab's projectile solution at b = 0), PROJ-LANDING, PROJ-SUVAT; an optional
    linear-drag path; route, registry, outputs union, one golden run appended.
  - Frontend `/foundations/physics/kinematics` (stacked s-t, v-t, a-t; path and velocity
    components; the `ProjectileScene`), 1.6 wiring, Vitest and Playwright specs, two
    stored-fields cases; the Physics page lists four modules.
  - Tests: 113 model tests (exact fractions, 50-digit `decimal`, hand values), 11 API tests.
  - Docs: SV section, learning guide Part F4, brief `A-P1`, ARCHITECTURE (decision 34 and
    endpoints), README, ROADMAP row A4 (Track A table only), `IB_FOUNDATIONS.md` P1 status.
- **Earlier today:** P3 (PR #48), P9 (PR #51), P5 (PR #52), all open as drafts.

## Learning handoff
- **What it is:** the gradient of each motion graph is the next one down, the area under each is
  the change in the one above; a projectile is two independent motions.
- **Key concept:** the trapezoid rule and the central difference are exact for these straight
  lines and parabolas, so the read-outs differ from the formulas only by rounding.
- **Trade-off:** fluid resistance is drawn (beyond IB) but never computed into the IB numbers.
