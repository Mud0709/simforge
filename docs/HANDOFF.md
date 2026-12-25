Last updated: 2026-12-24, a dropped connection on `feature/retry-dropped-connection`
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
Merge the open pull requests in this order, each once its CI is green and its base is `main`: #103, #100,
#101, #102, #104, #106. Then time a first run on the live site after a quiet spell.

## Open decisions
- **Learning log:** the `DRAFT` entries wait for the author to read them.
- **axe-core in CI:** the audit was run by hand; running it on every PR needs a new developer
  dependency.
- **Bug fixes (choices made, 2026-12-22):** a price that changes more than 1e12-fold in one
  period is refused by all three backtest endpoints; a drag rate above 0 but below 1e-200 1/s is
  refused with "use 0"; forward fill leaves gaps after an invalid cell missing; a robust error
  that is 0 to rounding is shown as undefined, not as p near 0.
- **Discs (decided 2026-12-23):** resting rule built as v1.1.0; stored v1.0.0 disc runs open but
  can't be rerun. Open: a heavy disc squeezing a much lighter one still reaches the event cap.
- **Older notes:** a NumPy upgrade changes seeded draws (re-pin those golden runs); the ruleset
  without required checks is unchanged; the gas page's default run takes about
  7 s on a cloud machine (it was 13 s) and longer on the public site.
- **Cloud Playwright:** use `http://localhost:3000` as the base URL (127.0.0.1 never hydrates); a
  production build (`next build`, `next start`) runs the suite far faster than `next dev`.

## In review: a visual polish (2026-12-24)
- `feature/site-look`: the home page's sky on the lists and cards, a drawing for each IB simulation, one
  slider style, larger key numbers, a tinted answer (ARCHITECTURE decision 46). For the author to look at
  before it is merged. The guide's screenshots (`public/guide/`) still show the older look.

## In review: lessons and plain settings on every page (2026-12-24)
- #100 (IB pages, with the six newest), then #101 (Physics lab), #102 (Economy lab) and #104 (Quant lab), each on
  top of the one before (ARCHITECTURE decision 45). Lessons quote numbers of the default runs.

## Also in review: six more IB pages (2026-12-24)
- **#105:** the electric field of two charges (D.2) and a charge between two plates (D.3).
- **#99:** shared resources (Econ 2.8), the Phillips curve (3.3 HL), expected value (AA 4.7) and sampling (AA 4.1).

## Also in review: speed and settings stay (2026-12-24)
- #103: a new run keeps the page's speed, and a reload brings the last saved run, its settings and the speed back
  (ARCHITECTURE decisions 23, 42). Not for changes that were never run, lesson runs, or the Quant Lab pages.
- Open: a report that picking a speed put the settings back to their defaults. Not reproduced in Chromium or
  WebKitGTK; a reload would have looked the same.

## Also in review: a dropped connection (2026-12-24)
- #106: the public site sends a run once more when the connection drops, and says so (ARCHITECTURE decision 37).

## Before that: a faster public site (2026-12-24)
- A page with models wakes the server when it opens; a run shows a moving line and the reason for a wait; pages
  load a 1.4 MB build of Plotly instead of 4.6 MB (ARCHITECTURE decisions 7, 37).

## Before that: moving between pages (2026-12-24)
- Pages fade and rise into each other in about 0.3 s, and a chosen question travels to the next page's
  title (ARCHITECTURE decision 44). Results do not wait for it, and reduced motion turns it off.
- A page that isn't a `ModelPage` or `LabIndex` needs its own `PageTransition`; a browser test checks.
- Lab pages now show the menus' drawings.

## Before that: eight IB pages (2026-12-24)
- **#95:** springs (A.2, A.3), a ball in a fluid (A.2), resistance of wires and sensors (B.5), background count
  and decay chains (E.3), a Sankey diagram on the energy page, and four learning log drafts. Reviewed.
- **#91:** travelling waves (C.2), two-source interference (C.3), monetary policy (Econ 3.5), conditional
  probability (AA 4.6, 4.11, 4.13), each with a picture, a worked formula, practice questions and a guide chapter.

## Before that: wind on the projectiles and the figure-eight orbit (2026-12-24)
- **Wind:** a steady, level wind on both projectile pages. With none, every number is as before, so versions
  stay. The best-angle, integrator and drag-comparison pages are still air only.
- **Three stars, one path** (`/physics/three-body`): three equal stars on one figure eight; move one or
  change its mass and see how long the eight lasts. Runs stop where two accuracies no longer agree.

## Learning handoff
- **What it is:** two pages about electric fields: where two of them cancel, and what one does to a flying charge.
- **Key concept:** fields add as arrows and potentials add as numbers, so zero field and zero potential are different places.
- **Trade-off:** the plates' field stops sharply at their ends, so the path is an exact formula; a real field bulges out.
