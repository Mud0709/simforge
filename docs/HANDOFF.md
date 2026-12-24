Last updated: 2026-12-24, twelve new IB pages; the last four on `feature/ib-commons-phillips-chance-sampling`
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
Merge #96 (`feature/teach-suvat-page`), then #99 (`feature/ib-commons-phillips-chance-sampling`), which contains it,
each once its CI is green.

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
- **Older note:** a NumPy upgrade changes seeded draws (re-pin those golden runs).
- **Cloud Playwright:** use `http://localhost:3000` as the base URL (127.0.0.1 never hydrates); a
  production build (`next build`, `next start`) runs the suite far faster than `next dev`.

## In review: four more IB pages (2026-12-24)
- **This branch:** shared resources (Econ 2.8), the Phillips curve (3.3 HL), expected value (AA 4.7) and sampling
  (AA 4.1); the IB AD-AS page links to the Multiplier. Next: electric fields (D.2, D.3).

## Also in review: a lesson on the kinematics page (2026-12-24)
- Branch `feature/teach-suvat-page`, in review. Settings show their letter and a plain line; a
  short lesson runs on the simulator (ARCHITECTURE decision 45). Approved on
  this page; the other pages follow in their own PRs.

## Last task: moving between pages (2026-12-24)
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

## Also: saved runs, a report and changing the data in place (2026-12-24)
- **Saved runs** open on their result, worked out again and compared with the original's fingerprint, and
  can be deleted from the log (ARCHITECTURE decision 42).
- **One-page report:** any result prints on one A4 page or saves as a PDF, with no new dependency.
- **Dataset picker** on all nine Quant pages that read a table: columns are filled in when one choice is
  sensible and asked for when not; the old result stays until the next run (decision 43).

## Learning handoff
- **What it is:** four pages about what happens when many people each decide for themselves, or when chance does.
- **Key concept:** bias and scatter. More data shrinks scatter and leaves bias as it was.
- **Trade-off:** the school and the sea are made up, so the truth is known; real surveys and seas never show it.
