Last updated: 2026-12-23, moving pictures and real data built on `feature/moving-pictures`
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
Merge in this order, each once its CI is green: PR #87 (hosting fix), #79 (accessibility), #83 (discs resting rule), #81
(starting runs), #84 (every IB page, holding #78, #80, #85 and #86), then #82
(`feature/moving-pictures`), which holds all of them. Before merging one whose base is another
branch, change its base to `main`.

## Open decisions
- **Learning log:** four new `DRAFT` entries (PRs #65 to #76) wait for the author to read them.
- **axe-core in CI:** the audit was run by hand; running it on every PR needs a new developer
  dependency.
- **Bug fixes (choices made, 2026-12-22):** a price that changes more than 1e12-fold in one
  period is refused by all three backtest endpoints; a drag rate above 0 but below 1e-200 1/s is
  refused with "use 0"; forward fill leaves gaps after an invalid cell missing; a robust error
  that is 0 to rounding is shown as undefined, not as p near 0.
- **Discs (decided 2026-12-23):** resting rule built as v1.1.0; stored v1.0.0 disc runs open but
  can't be rerun. Open: a heavy disc squeezing a much lighter one still reaches the event cap.
- **Older notes:** a NumPy upgrade changes seeded draws (re-pin those golden runs); the ruleset
  without required checks is unchanged; the gas page's default run takes 10 s or more on purpose.
- **Cloud Playwright:** use `http://localhost:3000` as the base URL (127.0.0.1 never hydrates); a
  production build (`next build`, `next start`) runs the suite far faster than `next dev`.

## Last task: moving pictures and real data (2026-12-23)
- **Four new pages:** pendulum at any swing, π from block collisions, a charge in a magnetic field,
  and two kinds of drag compared. All use one shared page, `SettingsLab` (ARCHITECTURE decision 39).
- **Movement:** economics lines slide to their new place, intervals land one by one, every
  integrator's planet moves with the true one, and the simple harmonic motion page draws a pendulum.
- **Real data:** CO₂ since 1959 and oil prices in Quant, four countries' income shares in Economics,
  each with its source and licence. The World Bank table could not be reopened from the build machine.
- **Checked:** `SCIENTIFIC_VALIDATION.md`, "Four pages with moving pictures".
- **Stored runs:** `orbits.integrators` is version 1.1.0; its older runs are view-only.

## Also in this branch: the rest of the IB Foundations track (2026-12-23)
- **New pages (14)** share one kit (ARCHITECTURE decision 40): five in economics, seven in physics, two in
  maths. The first IB pages gained moving pictures, more graphs and grouped data.
- Released numbers did not change, so versions stay at 1.0.0.

## Learning handoff
- **What it is:** pages where the thing in the question moves, driven by the calculated run.
- **Key concept:** a picture may only show what was worked out; where it fills a gap, it says so.
- **Trade-off:** one shared page keeps new models cheap to add, but gives them the same layout.
