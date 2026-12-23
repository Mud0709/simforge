Last updated: 2026-12-23, accessibility and leftovers built on `feature/accessibility-and-leftovers`
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
Merge in this order, each once its CI is green: PR #75 (`feature/simple-simulator-layout`, the new
interface), PR #77 (hosting setup), then `feature/accessibility-and-leftovers` (this work, built on
#75). After it: the resting-contact rule for jammed discs (`docs/plans/DISCS_RESTING_CONTACT_PLAN.md`,
fork 1, version 1.1.0) in its own PR. GitHub CI is the full check (decision 2026-12-10).

Then PR for `feature/public-hosting` (built on #75): the Vercel setup, with saved runs kept in each
visitor's browser. PR #76 (Next.js 16.5.3), which the host needs, is merged.

## Open decisions
- **Learning log:** four new `DRAFT` entries (PRs #65 to #76) wait for the author to read them.
- **axe-core in CI:** the audit was run by hand; running it on every PR needs a new developer
  dependency.
- **Bug fixes (choices made, 2026-12-22):** a price that changes more than 1e12-fold in one
  period is refused by all three backtest endpoints; a drag rate above 0 but below 1e-200 1/s is
  refused with "use 0"; forward fill leaves gaps after an invalid cell missing; a robust error
  that is 0 to rounding is shown as undefined, not as p near 0.
- **Discs (decided 2026-12-23):** build the resting rule; stored disc runs stay view-only.
- **Older notes:** a NumPy upgrade changes seeded draws (re-pin those golden runs); the ruleset
  without required checks is unchanged; the gas page's default run takes 10 s or more on purpose.
- **Cloud Playwright:** use `http://localhost:3000` as the base URL (127.0.0.1 never hydrates); a
  production build (`next build`, `next start`) runs the suite far faster than `next dev`.

## Last task: accessibility and leftovers (2026-12-23)
- **Cancel:** a run stops on Cancel or on leaving the page, on the server too, and is not saved
  (ARCHITECTURE decision 38).
- **Accessibility:** graphs described in words, focus kept after a run or a deleted row, wide
  tables scroll by keyboard, refused fields get the focus, off-screen errors come into view, headings
  in order, every page fits 320 px. Checked by `e2e/accessibility.spec.ts` and an axe-core audit.
- **Leftovers:** hopeless resonance sweeps refused early; a boolean is refused where a number is
  expected, in every model; choosing the same file again works; edits after reopening a Quant run
  are kept, and its built-in sample loads by itself; Halley's path is drawn smoothly.
- **Slow connections:** a setting typed, or Run pressed, before the page's code arrived is no longer
  lost (`lib/early.ts`).
- **No model result changed:** versions and golden runs are untouched.
- **Learning log:** drafts for PRs #65 to #76.

## Learning handoff
- **What it is:** a site you can use without a mouse, without seeing it, or on a small phone.
- **Key concept:** a calculation can't be stopped from outside; it has to ask whether it is still
  wanted.
- **Trade-off:** the extra points on an orbit are for drawing only, so the table and the export show
  fewer points than the picture.
