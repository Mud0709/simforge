Last updated: 2026-12-24, the top of the site redrawn on `feature/site-header`
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
Merge the pull request of `fix/steady-scene-captions` into `main`, then the one of
`feature/site-header`, which contains it, each once its CI is green. PR #88, PR #82 (which
held #79, #81, #83 and #84) and PR #87 are merged. After that, choose which new features and IB
topics from the second review to build.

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

## Last task: the top of the site (2026-12-24)
- **Menus:** each opens as one panel as wide as the screen, with a drawing per topic and the question
  of the page being pointed at. On a phone the menus have a row of their own.
- **Home page:** the launcher is a full-width scene with the heading in its sky, opens on a landed
  throw, and turns to night in a dark theme.
- A new topic in `lib/nav/menus.ts` needs a drawing in `LabFigure.tsx`. No model or number changed.

## Also built: readable words during playback (2026-12-24)
- Captions, labels and the clock change at most four times a second while a run plays, and nothing
  beside them moves (ARCHITECTURE decision 39). Kept at full speed: the big counter on the π page.

## Before that: faults found by the second whole-site review (2026-12-24)
- **Run button:** pages whose picture stands still (slope, Doppler, gravity, energy) lost it after a
  run; the workspace now adds one whenever the picture brings none.
- **Wrong or clashing words:** AD-AS says whether wages rise or fall in the long run, and calls the gap
  at full employment unmet demand; Kinematics reports the range with drag when drag is on.
- **Refused choices:** a closed pipe and a cost-push shock now start from values the models accept;
  server limits are said in plain words.
- **Smaller:** a level temperature is drawn level, wrong addresses get a page, each lab has an index
  page, captions sit under their own graph, and a comma between digits in a CSV is explained.
- No model's numbers changed, only words, so versions stay the same.

## Earlier: moving pictures, real data and the rest of the IB track (2026-12-23)
- Pendulum, π collisions, charged particle and drag comparison pages (ARCHITECTURE decision 39); 14
  IB pages on one kit (decision 40); real CO₂, oil price and income data with sources.
- `orbits.integrators` is version 1.1.0; its older runs are view-only.

## Learning handoff
- **What it is:** one place that guarantees the run button, instead of trusting every picture to.
- **Key concept:** a rule that each new part must remember will be forgotten; a rule the frame checks
  can't be.
- **Trade-off:** the frame has to count the bars after drawing, which is a little more machinery.
