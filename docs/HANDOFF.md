Last updated: 2026-12-22, second review's fixes built on `fix/second-review-findings`
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
Merge in this order: the 16 bug fixes (`fix/bug-hunt-phases-0-6`, PR #73), then the second
review's fixes (`fix/second-review-findings`, which contains #73), then the new page layout
(`feature/simple-simulator-layout`), which merges `main` and resolves the overlap. GitHub CI is
the full check (decision 2026-12-10). Known red: none.

## Open decisions
- **Next.js upgrade:** 16.4.1 has published moderate security advisories (`npm audit`); 16.5.3
  is the fixed version. Its notice also stops the first `next dev`/`next build` (a retry
  passes). Recommended: upgrade in its own PR.
- **Bug fixes (choices made, 2026-12-22):** a price that changes more than 1e12-fold in one
  period is refused by all three backtest endpoints; a drag rate above 0 but below 1e-200 1/s is
  refused with "use 0"; forward fill leaves gaps after an invalid cell missing; a robust error
  that is 0 to rounding is shown as undefined, not as p near 0.
- **E8 (recommended options, 2026-12-15):** merged with the recommended options; see
  `docs/plans/TRACK_A_E8_PLAN.md`.
- **Older notes:** the older Foundations models still accept `true` as 1.0 (E8, P11 are
  strict); a NumPy upgrade changes seeded draws (re-pin those golden runs); a stored summary
  holding `Infinity`, or a non-object `inputs`, gives a 500 in the shared replay layer;
  `flatten` has no recursion cap; the ruleset without required checks is unchanged.
- **Cloud Playwright:** use `http://localhost:3000` as the base URL (127.0.0.1 never hydrates).

## Last task: second review, independent of the first (2026-12-22)
- **Charts that misled:** a text column such as "$1,100.13" was drawn on a number line and lost
  its "(all other values)" bar; the correlation matrix drew columns named 2019, 2020, 2030 with
  false sizes. Both axes are now categories.
- **Crash:** out-of-sample and overfitting answered 500 on a file with one dated row.
- **Clearer refusals:** an empty file; a wrong delimiter (names the likely one); a cleaning step
  left blank (names the step and box); a series shorter than the longest window (no negative
  period counts).
- **Small:** no overflow warning for an unrepresentable OLS slope; the AIC level is documented
  as relative.
- **Not done, noted:** display findings on the new layout go to that branch; a run cannot be
  cancelled; the discs view has no error when a reopened run is missing; late refusal in the
  resonance sweep; the gas default takes about 13 s; choosing the same file twice does nothing.

## Learning handoff
- **What it is:** fixes for charts and messages that were wrong for ordinary, untidy files.
- **Key concept:** "2019" can be a number or a name. A chart library guesses which; the program
  knows, so it must say.
- **Trade-off:** a guess is convenient until it is wrong silently; stating the type costs one line.
