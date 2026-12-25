Last updated: 2026-12-25, a shorter first run on the public site, on `feature/first-run-wait`
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
Merge `feature/first-run-wait` once its CI is green. The host builds only `main`, so then time a first run on the
live site after 10 quiet minutes, and look in the host's log: "Installing runtime dependencies" must be gone.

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

## Last task: a shorter first run on the public site (2026-12-25)
- **Cause, from the host's log:** it downloaded all libraries at every start (2.2 to 2.5 s), then imported every
  lab. A run pressed early started a second server from nothing.
- **Now:** libraries packed in, a page's models imported on demand, the start asked for by the page's text, and a
  run waits for that start (ARCHITECTURE decision 37).
- **Checked:** the host's own build tool makes the bundle here, twice in a row on a kept environment; all registered
  models give the same digests in it. Not checked: the live site. If its build fails, the host keeps the previous version online.

## Recently merged (2026-12-24 and 25)
- #108 a visual polish (decision 46); #100, #101, #102, #104 a lesson on every page (decision 45); #99, #105 six IB
  pages; #103 speed and settings stay after a reload; #106 a dropped connection is retried.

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
