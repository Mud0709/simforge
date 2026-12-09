Last updated: 2026-12-05, IB Foundations P9 (gravitational fields and orbits) built; PR open (stacked on P3)
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Review and merge the IB Foundations PRs in order:** P3 (momentum and collisions, branch
`feature/ib-foundations-physics`), then P9 (gravitational fields and circular orbits, branch
`feature/ib-foundations-gravity`, which is built on P3's branch, so its PR shows both until P3
merges). Track B is unchanged: the autopilot's next units on `autopilot/working` are still the 4.3
learning-log `DRAFT` and the 4.4 plan. Economics and Quant Foundations modules are on their own
branches; whichever PR merges second merges `main` and resolves the shared-file conflicts.
Known red: none. The Next.js security notice still stops the first `next build` (a retry passes).

## Open decisions
- **Next IB Physics modules (chosen 2026-12-05):** SHM (P5, on the oscillator), then motion
  graphs (P1, on the projectile engine), one PR each.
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

## Last task: IB Foundations P9 (project thread, 2026-12-05)
- **Pushed on `feature/ib-foundations-gravity` (from P3's branch), PR #51 open as draft, not merged:**
  - Backend `foundations/physics/gravity/` (`core.py`, `schemas.py`, `model.py`), two kinds
    (`circular_orbit`, `field_on_line`), six presets, checks GF-THIRD-LAW, GF-ENERGY, GF-ESCAPE,
    GF-GRADIENT, GF-ENGINE (the 4.3 two-body engine against vis-viva) and GF-NULL; route, registry,
    outputs union, one golden run appended.
  - Frontend `/foundations/physics/gravity` (g against r, T² against r³, V against r, the 4.3
    `OrbitScene`, line charts, SL/HL badges), 1.6 wiring, Vitest and Playwright specs, two
    stored-fields cases; the Physics page lists both modules.
  - Tests: 49 model tests (50-digit `decimal` references, hand values, vis-viva), 9 API tests.
  - Docs: SV section, learning guide Part F2, brief `A-P9`, ARCHITECTURE (decision 34 and
    endpoints), README, ROADMAP row P9 ✅ (Track A table only), `IB_FOUNDATIONS.md` P9 status.

## Learning handoff
- **What it is:** a circular orbit is gravity supplying the centripetal force, so v = √(GM/r) and
  T² ∝ r³; the potential is negative and the total orbital energy is −Ek.
- **Key concept:** g = −ΔV/Δr, checked each run with an exact difference quotient.
- **Trade-off:** the IB picture holds the planet still; the 4.3 engine shows the small correction.
