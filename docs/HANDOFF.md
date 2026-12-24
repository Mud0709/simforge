Last updated: 2026-12-24, a faster public site on `feature/faster-public-site`
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
Merge `feature/faster-public-site`, then time a first run on the live site after a quiet spell. #91
and #95 are separate and merge on their own.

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
  without required checks is unchanged; the gas page's default run takes about
  7 s on a cloud machine (it was 13 s) and longer on the public site.
- **Cloud Playwright:** use `http://localhost:3000` as the base URL (127.0.0.1 never hydrates); a
  production build (`next build`, `next start`) runs the suite far faster than `next dev`.

## Last task: a faster public site (2026-12-24)
- **Cause, measured:** a run after 9 quiet minutes took 8.3 s, the next 0.2 s: the host stops the server when
  idle. Awake, the slow pages are gas (30 s), orbit integrators (4.7 s) and the resonance sweep (4.3 s).
- **Now:** a page with models wakes the server when it opens; the server loads 1,411 modules, not 2,003; a run
  shows a moving line, the seconds and the reason for a wait; the gas engine is about twice as fast with
  identical numbers; pages load a 1.4 MB build of Plotly instead of 4.6 MB (ARCHITECTURE decisions 7, 37).
- **Measured on the preview, once:** first run after a cold start 4.0 to 4.5 s, gas 5.6 s.

## Earlier: wind on the projectiles and the figure-eight orbit (2026-12-24)
- **Wind:** a steady, level wind on both projectile pages. With none, every number is as before, so versions
  stay. The best-angle, integrator and drag-comparison pages are still air only.
- **Three stars, one path** (`/physics/three-body`): three equal stars on one figure eight; move one or
  change its mass and see how long the eight lasts. Runs stop where two accuracies no longer agree.

## Before that: saved runs, a report and changing the data in place (2026-12-24)
- **Saved runs** open on their result, worked out again and compared with the original's fingerprint, and
  can be deleted from the log (ARCHITECTURE decision 42).
- **One-page report:** any result prints on one A4 page or saves as a PDF, with no new dependency.
- **Dataset picker** on all nine Quant pages that read a table: columns are filled in when one choice is
  sensible and asked for when not; the old result stays until the next run (decision 43).
- Not built: grouping saved runs.

## Earlier the same day
- **Pages that explain themselves (#92):** each IB page shows its formula with the run's numbers and a
  practice question checked against the model; a new IB page needs both (decision 41). Orbits and gas
  take everyday units, and the New Keynesian page opens on two plain settings.
- **Light and dark:** a button in the header switches the theme; dark styles hang on `:root[data-theme="dark"]`.
- **The top of the site (#90):** menus open as panels with a drawing per topic, and the home page opens on
  a full-width scene. A new topic in `lib/nav/menus.ts` needs a drawing in `LabFigure.tsx`.
- Faults of the second whole-site review fixed (#88); captions stay readable during playback (#89).
- No model's numbers changed in any of these, so versions stay the same.

## Learning handoff
- **What it is:** drag that listens to the air instead of the ground, and an orbit that is exact but fragile.
- **Key concept:** solve twice at different accuracy; where the two part, stop believing the picture.
- **Trade-off:** every three-star run costs two solutions, and wild ones stop early.
