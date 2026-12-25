Last updated: 2026-12-25, a shorter first run on the public site, on `feature/first-run-wait`
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
Merge #110 (`feature/first-run-wait`) once its CI is green. The host builds only `main`, so then time a first run on the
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

## Merged: motion between and inside pages (2026-12-25)
- **#109:** what is chosen grows into its simulator and shrinks back on leaving; the page rises in piece by
  piece; drawings, graphs, menus, folds and buttons move a little (ARCHITECTURE decision 44, `app/motion.css`,
  `lib/motion/`).
- A page that isn't a `ModelPage` or `LabIndex` needs its own `PageTransition`; a browser test checks. An
  element that is replaced while it moves ends the whole animation without an error.

## Merged 2026-12-24 and 25
- **#108:** the home page's sky on the lists and cards, a drawing for each IB simulation, one slider style, larger
  key numbers, a tinted answer (decision 46). The guide's screenshots (`public/guide/`) still show the older look.
- **#100, #101, #102, #104:** lessons and plain settings on every page (decision 45); they quote numbers of the
  default runs.
- **#99, #105:** six more IB pages (Econ 2.8 and 3.3 HL, AA 4.7 and 4.1, Physics D.2 and D.3).
- **#103:** a new run keeps the page's speed, and a reload brings back the last saved run, its settings and the
  speed (decisions 23, 42); not for changes never run, lesson runs or the Quant Lab pages.
- **#106:** the public site sends a run once more when the connection drops, and says so (decision 37).

## Before that: wind on the projectiles and the figure-eight orbit (2026-12-24)
- **Wind:** a steady, level wind on both projectile pages. With none, every number is as before, so versions
  stay. The best-angle, integrator and drag-comparison pages are still air only.
- **Three stars, one path** (`/physics/three-body`): three equal stars on one figure eight; move one or
  change its mass and see how long the eight lasts. Runs stop where two accuracies no longer agree.

## Learning handoff
- **What it is:** two pages about electric fields: where two of them cancel, and what one does to a flying charge.
- **Key concept:** fields add as arrows and potentials add as numbers, so zero field and zero potential are different places.
- **Trade-off:** the plates' field stops sharply at their ends, so the path is an exact formula; a real field bulges out.
