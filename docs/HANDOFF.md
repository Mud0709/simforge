Last updated: 2026-12-23, resting rule for jammed discs built on `feature/discs-resting-contact`
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
Merge in this order, each once its CI is green: PR #75 (`feature/simple-simulator-layout`, the new
interface), PR #77 (hosting setup), PR #79 (`feature/accessibility-and-leftovers`), then
`feature/discs-resting-contact` (this work, built on #79). GitHub CI is the full check (decision
2026-12-10).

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

## Last task: jammed discs come to rest (2026-12-23)
- One push on every touching contact replaces endless collisions at a wall
  (`resting_contact.py`, ARCHITECTURE decision 32); a tick box on the page switches it off; a new
  "Wall jam" preset. Discs model 1.1.0, golden run re-pinned.

## The task before: accessibility and leftovers (PR #79)
- **Cancel:** a run stops on Cancel or on leaving the page, on the server too, and is not saved
  (ARCHITECTURE decision 37).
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
- **What it is:** discs squeezed against a wall now stop there, as real ones do.
- **Key concept:** an endless process can have a finite result; the rule computes the result.
- **Trade-off:** the rule is a modelling choice that matches the endless collisions in the cases tried, not
  a proved equal, so the page says when it was used.
