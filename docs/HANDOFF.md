Last updated: 2026-12-22, new page layout built on `feature/simple-simulator-layout`
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
PR #73 (16 bug fixes) is merged; PR #74 (`fix/untidy-data-files`) is next. The page layout
(`feature/simple-simulator-layout`, PR #75) stays a draft until all its UI work is done:
projectile, Solow and Monte Carlo now explain what changed and why under the run button (this
replaced the "How to use this" section); the other pages follow once those three are approved.
PR #71 (an earlier design) is closed. GitHub CI is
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

## Last task: one simulator layout on every page (2026-12-22)
- **Layout:** settings left; moving scene, one graph at a time and key numbers right; full
  results, checks and assumptions folded below (ARCHITECTURE decision 11).
- **14 new pages** for studies that sat below another page: both best angles, resonance, discs in a box, the four
  NK3 studies, cleaning, out-of-sample, and the correlation, regression, forecast and Sharpe
  interval simulations. No model, equation or API change.
- **What changed and why:** a reason for each projectile setting, the Solow story and the Monte
  Carlo band, tested against separately computed runs (Vitest 1,167 and Playwright 229 passed).
- **Scene and graphs:** the cannon keeps its angle, height and range labels; graphs mark start,
  highest point and finish with solid dots.
- **Warnings stay visible:** a failed check, an early stop or a note about an untidy file is said
  beside the key numbers.
- **Not done, noted:** Halley's path has visible corners near the Sun (samples are equally spaced
  in time, so they are sparse where the comet is fastest).

## Learning handoff
- **What it is:** a page that answers "what did my change do?" before it shows every number.
- **Key concept:** change one setting at a time. The page names a cause only when one input moved.
- **Trade-off:** folding results away makes a page calm but can hide a failed check, so warnings
  are lifted out of the fold.
