Last updated: 2026-12-23, new IB pages joined with starting runs on `feature/ib-starting-runs`
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
Merge in this order, each once its CI is green: PR #79 (accessibility), PR #81
(`feature/starting-picture-and-predict`, this work), PR #84 (every new IB page
joined with it; it holds all of #78, #80, #85 and `feature/ib-foundations-gaps`), then the extras (#82) and
the resting-contact rule (#83). The new interface (#75) and the hosting setup (#77) are
merged. GitHub CI is the full check (decision 2026-12-10).

## Open decisions
- **Learning log:** four new `DRAFT` entries (PRs #65 to #76) wait for the author to read them.
- **axe-core in CI:** the audit was run by hand; running it on every PR needs a new developer
  dependency.
- **Bug fixes (choices made, 2026-12-22):** a price that changes more than 1e12-fold in one
  period is refused by all three backtest endpoints; a drag rate above 0 but below 1e-200 1/s is
  refused with "use 0"; forward fill leaves gaps after an invalid cell missing; a robust error
  that is 0 to rounding is shown as undefined, not as p near 0.
- **Maths syllabus labels:** the Maths AA references (Q1-Q3) come from secondary sources, not the
  official guide. They are marked "verify" in `docs/IB_FOUNDATIONS.md`, which also lists the
  extensions not built.
- **Discs (decided 2026-12-23):** the resting rule is PR #83; stored disc runs stay view-only.
- **Older notes:** a NumPy upgrade changes seeded draws (re-pin those golden runs); the ruleset
  without required checks is unchanged; the gas page's default run takes 10 s or more on purpose.
- **Cloud Playwright:** use `http://localhost:3000` as the base URL (127.0.0.1 never hydrates); a
  production build (`next build`, `next start`) runs the suite far faster than `next dev`.

## Last task: starting runs and guess-first (2026-12-23)
- **No blank pages:** every page opens on a stored real run of its default settings
  (`public/starting/`). `tests/api/test_starting_runs.py` recomputes each one and
  `e2e/starting-runs.spec.ts` checks that the page's form still asks for it.
- **Guess first:** after a setting changes, the page asks whether its main number will go up, down or
  stay the same. It can be skipped.
- **Quant and study pages (`Bench`):** they say what the last change did, fold their tables and take
  columns from lists.
- **Smaller:** a plain line for each term, collision blocks sized by mass, and a phone layout with Run
  always in reach.
- **A new page needs:** a starting run and, inside `Bench`, setting names (ARCHITECTURE, "Adding a new
  model").
- **No model result changed:** versions and golden runs are untouched.

## Also in this branch: the rest of the IB Foundations track (2026-12-23)
- **New pages (14)** share one kit (ARCHITECTURE decision 40): five in economics, seven in physics, two in
  maths. The first IB pages gained moving pictures, more graphs and grouped data.
- Released numbers did not change, so versions stay at 1.0.0.

## Learning handoff
- **What it is:** a page that shows an answer first and asks for a prediction before the next one.
- **Key concept:** a stored answer is only honest while something checks that it is still true; here
  one test checks the model and another checks the form.
- **Trade-off:** changing a model or a default now means remaking its file.
