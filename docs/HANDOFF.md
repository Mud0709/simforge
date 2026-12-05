Last updated: 2026-12-05, IB Foundations P5 (simple harmonic motion) built; PR open (stacked on P9)
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Review and merge the IB Foundations PRs in order:** P3 (momentum and collisions, branch
`feature/ib-foundations-physics`), P9 (gravitational fields and circular orbits,
`feature/ib-foundations-gravity`), then P5 (simple harmonic motion, `feature/ib-foundations-shm`).
Each is built on the one before, so its PR shows the earlier ones until they merge. Track B is
unchanged: the autopilot's next units on `autopilot/working` are still the 4.3 learning-log
`DRAFT` and the 4.4 plan. Economics and Quant Foundations modules are on their own branches;
whichever PR merges second merges `main` and resolves the shared-file conflicts.
Known red: none. The Next.js security notice still stops the first `next build` (a retry passes).

## Open decisions
- **Next IB Physics module (chosen 2026-12-05):** motion graphs (P1, on the projectile engine).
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

## Last task: IB Foundations P5 (project thread, 2026-12-05)
- **Pushed on `feature/ib-foundations-shm` (from P9's branch), PR open as draft, not merged:**
  - Backend `foundations/physics/shm/` (`core.py`, `schemas.py`, `model.py`), two kinds
    (`spring`, `pendulum`), six presets, checks SHM-ENERGY, SHM-SPEED, SHM-PERIOD, SHM-ENGINE
    (the 2.3 oscillator engine) and SHM-PENDULUM-EXACT (a direct nonlinear integration); route,
    registry, outputs union, one golden run appended.
  - Frontend `/foundations/physics/shm` (x, v, a against t; a against x; v against x; energies;
    the 2.3 `OscillatorScene`), SL/HL/beyond-IB badges, 1.6 wiring, Vitest and Playwright specs,
    two stored-fields cases; the Physics page lists three modules.
  - Tests: 57 model tests (50-digit `decimal`, SciPy `ellipk`, tabulated factors), 10 API tests.
  - Docs: SV section, learning guide Part F3, brief `A-P5`, ARCHITECTURE (decision 34 and
    endpoints), README, ROADMAP row P5 ✅ (Track A table only), `IB_FOUNDATIONS.md` P5 status.
- **Earlier today:** P3 (PR #48) and P9 (PR #51), both open as drafts, CI green.

## Learning handoff
- **What it is:** SHM is a = −ω²x; the period 2π/ω does not depend on the amplitude, and
  Ek + Ep stays ½mω²x₀².
- **Key concept:** the pendulum is SHM only through sin θ ≈ θ; the exact period shows the cost.
- **Trade-off:** the guide's sine form with a phase angle, so φ = 0 starts at the middle.
