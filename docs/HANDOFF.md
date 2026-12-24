Last updated: 2026-12-24, pages that explain themselves on `feature/pages-explain-themselves`
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
Merge #92 (`feature/pages-explain-themselves`) once CI is green. #88, #89 and #90 are merged.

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

## In review: a lesson on the kinematics page (2026-12-24)
- Branch `feature/teach-suvat-page`, pushed, no PR. Settings show their letter and a plain line; a
  short lesson runs on the simulator (ARCHITECTURE decision 44). One page only: the author's verdict
  decides whether other pages follow.

## Last task: pages that explain themselves (2026-12-24)
- **IB pages:** the formula with this run's numbers, and a practice question with working (58 questions,
  each checked against the model). A new IB page needs both (ARCHITECTURE decision 41).
- **Units:** orbits and gas can be typed in Sun masses, AU, km/s, days and u; requests stay SI. The playback
  clock counts a long run in days or years.
- **New Keynesian:** opens on one event and one "how tough is the bank" slider; the rest is folded. The
  zigzag and every symbol are explained.
- **Playing through time:** New Keynesian, Multiplier and Solow, besides AD-AS (decision 39).
- **After a run:** settings that only changed a side number now get an answer about that number.
- No model changed, so versions and stored runs are the same.

## Before that (2026-12-24)
- Faults of the second whole-site review fixed (#88); captions stay readable during playback (#89).
- **Top of the site (#90):** full-width menus with a drawing per topic, and the launcher as the home
  page's opening scene. A new topic in `lib/nav/menus.ts` needs a drawing in `LabFigure.tsx`.

## Learning handoff
- **What it is:** explanations that are checked against the model instead of being typed beside it.
- **Key concept:** a printed sum must give the printed answer, so the page works out its own line.
- **Trade-off:** a line whose rounding can't be made to agree is left out rather than shown wrong.
