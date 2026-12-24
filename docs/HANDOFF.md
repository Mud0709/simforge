Last updated: 2026-12-24, saved runs, report and dataset picker on `feature/saved-runs-and-dataset-picker`
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
Merge #92 (`feature/pages-explain-themselves`), then #94 (`feature/saved-runs-and-dataset-picker`),
which contains it, each once its CI is green. #88, #89 and #90 are merged.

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

## Last task: moving between pages (2026-12-24)
- Pages fade and rise into each other in about 0.3 s, and a chosen question travels to the next page's
  title (ARCHITECTURE decision 44). It adds no waiting, and reduced motion turns it off.
- A page that isn't a `ModelPage` or `LabIndex` needs its own `PageTransition`; a browser test checks.
- Lab pages now show the menus' drawings.

## Before that: saved runs, a report and changing the data in place (2026-12-24)
- **Saved runs** open on their result, worked out again and compared with the original's fingerprint, and
  can be deleted from the log (ARCHITECTURE decision 42).
- **One-page report:** any result prints on one A4 page or saves as a PDF, with no new dependency.
- **Dataset picker** on all nine Quant pages that read a table: columns are filled in when one choice is
  sensible and asked for when not; the old result stays until the next run (decision 43).
- Not built: grouping saved runs.

## Before that (2026-12-24)
- **Pages that explain themselves (#92):** each IB page shows its formula with the run's numbers and a
  practice question checked against the model; a new IB page needs both (decision 41). Orbits and gas
  take everyday units, and the New Keynesian page opens on two plain settings.
- **The top of the site (#90):** menus open as panels with a drawing per topic, and the home page opens on
  a full-width scene. A new topic in `lib/nav/menus.ts` needs a drawing in `LabFigure.tsx`.
- Faults of the second whole-site review fixed (#88); captions stay readable during playback (#89).
- No model's numbers changed in any of these, so versions stay the same.

## Learning handoff
- **What it is:** a page that reads your file has to decide which column is which.
- **Key concept:** a program may guess when it says so, and must ask when a wrong guess would change the
  answer without anyone noticing.
- **Trade-off:** asking costs a click on files with several price columns; guessing would cost trust.
