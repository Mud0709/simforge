Last updated: 2026-12-22, 16 bug fixes across Phases 0-6 built on `fix/bug-hunt-phases-0-6`
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
Review and merge the bug-fix PR from `fix/bug-hunt-phases-0-6`. It goes in before the new page
layout (`feature/simple-simulator-layout`), which then merges `main` and resolves the overlap.
GitHub CI is the full check (decision 2026-12-10). Known red: none. The Next.js security notice
still stops the first `next dev`/`next build` (a retry passes).

## Open decisions
- **Bug fixes (choices made, 2026-12-22):** a price that changes more than 1e12-fold in one
  period is refused by all three backtest endpoints; a drag rate above 0 but below 1e-200 1/s is
  refused with "use 0"; forward fill leaves gaps after an invalid cell missing; a robust error
  that is 0 to rounding is shown as undefined, not as p near 0.
- **E8 (recommended options, 2026-12-15):** merged with the recommended options; see
  `docs/plans/TRACK_A_E8_PLAN.md`.
- **Older notes:** the older Foundations models still accept `true` as 1.0 (E8, P11 are
  strict); a NumPy upgrade changes seeded draws (re-pin those golden runs); a stored summary
  holding `Infinity`, or a non-object `inputs`, gives a 500 in the shared replay layer;
  `flatten` has no recursion cap; the Next.js upgrade and the ruleset without required checks
  are unchanged.
- **Cloud Playwright:** use `http://localhost:3000` as the base URL (127.0.0.1 never hydrates).

## Last task: 16 bug fixes (2026-12-22)
- **Science:** OLS robust errors of an exactly fitted group are null with a note (they were
  noise, or a 500); extreme price jumps, vanishing drag and long damped flights are refused or
  computed instead of failing; forward fill never copies an invalid cell; the uncertainty
  sentence calls the IB rule exact for a power of 1.
- **API:** text holding half a character and an offset above 1e9 get a 422.
- **Pages:** black chart data follows the theme; all nine Quant models with settings reopen and
  keep them across a visit to the dataset page; results go stale by file hash, not name; column
  names with commas; recipe JSON with padded or wrongly typed names; a file changed on disk is
  named as the cause; no repeated run in the log; the inequality tables scroll on a phone.
- **Not done, noted:** a run cannot be cancelled; the discs view has no error when a reopened
  run is missing; late refusal in the resonance sweep; the gas default takes about 13 s;
  choosing the same file twice does nothing.

## Learning handoff
- **What it is:** fixes for places where a page or a result misled without saying so.
- **Key concept:** a computed 1e-16 often means 0. Dividing by it turns rounding noise into
  "overwhelming evidence", so code must know how large pure rounding can be.
- **Trade-off:** refusing absurd inputs with a reason is simpler and safer than making every
  formula survive them, as long as the limit sits far outside real data.
