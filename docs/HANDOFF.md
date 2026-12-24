Last updated: 2026-12-24, four more IB Physics pages built on `feature/ib-springs-fluids-resistance-decay`
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
Merge in this order once CI is green: #90 (`feature/site-header`), #92
(`feature/pages-explain-themselves`), #94 (`feature/saved-runs-and-dataset-picker`), #93
(`feature/projectile-wind-and-figure-eight`), then #91
(`feature/ib-interference-monetary-probability`), then the pull request of
`feature/ib-springs-fluids-resistance-decay`, which contains #91.

## Open decisions
- **Learning log:** the `DRAFT` entries wait for the author to read them.
- **Next IB topics:** common pool resources, Phillips curve, expected value, sampling and electric fields wait
  for the author's go.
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

## Last task: eight IB pages (2026-12-24)
- **#91:** travelling waves (C.2), two-source interference (C.3), monetary policy (Econ 3.5), conditional
  probability (AA 4.6, 4.11, 4.13).
- **This branch:** springs (A.2, A.3), a ball in a fluid (A.2), resistance of wires and sensors (B.5), background
  count and decay chains (E.3), and a Sankey diagram on the energy page. An independent review of these four
  ran, and its findings are fixed.
- Each page has a moving picture or diagram, a worked formula, practice questions and a guide chapter.

## Also built: pages that explain themselves (2026-12-24)
- **IB pages:** the formula with this run's numbers, and a practice question with working (58 questions,
  each checked against the model). A new IB page needs both (ARCHITECTURE decision 41).
- **Units:** orbits and gas can be typed in Sun masses, AU, km/s, days and u; requests stay SI. The playback
  clock counts a long run in days or years.
- **New Keynesian:** opens on one event and one "how tough is the bank" slider; the rest is folded. The
  zigzag and every symbol are explained.

## Before that (2026-12-24)
- Faults of the second whole-site review fixed (#88); captions stay readable during playback (#89).
- **Top of the site (#90):** full-width menus with a drawing per topic, and the launcher as the home
  page's opening scene. A new topic in `lib/nav/menus.ts` needs a drawing in `LabFigure.tsx`.

## Learning handoff
- **What it is:** four pages where a simple formula has a limit, and the page says where.
- **Key concept:** Stokes' law gives a number for any ball, also where it does not apply. A formula never
  warns you; the Reynolds number does.
- **Trade-off:** the sensors use typical curves, which show the right shape but not your own component.
