Last updated: 2026-12-23, new page layout and site pages built on `feature/simple-simulator-layout`
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
PR #75 (`feature/simple-simulator-layout`, the new interface) holds the latest `main` (PRs #74 and
#76 are merged) and is approved to merge once its CI is green. Then PR #77 (hosting setup).
GitHub CI is the full check (decision 2026-12-10). Known red: none.

Then PR for `feature/public-hosting` (built on #75): the Vercel setup, with saved runs kept in each
visitor's browser. PR #76 (Next.js 16.5.3), which the host needs, is merged.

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
  `flatten` has no recursion cap; the ruleset without required checks is unchanged.
- **Cloud Playwright:** use `http://localhost:3000` as the base URL (127.0.0.1 never hydrates).

## Last task: the new interface on every page (2026-12-23)
- **Layout:** settings left; moving scene, one graph at a time and key numbers right; the rest folded
  below (ARCHITECTURE decision 11). 14 new pages for studies that sat below another page.
- **Question and answer:** every page asks one question and answers it after a run; the projectile
  also gives a reason for each setting. Tested against separately computed runs.
- **Site pages:** home (small launcher and the questions), Experiments, guide, FAQ, About, footer.
- **Lettered points:** the places an answer mentions carry the same letter on the graph
  (`lib/workspace/points.ts`), on every graph of the page that shows them, bars included. A
  landing that rounding left just under the ground is drawn on it. Thicker lines, plain legends,
  axes named in words that wrap to fit a phone.
- **Runs:** named as they are saved; the log's one-line results are plain sentences
  (`core/formatting.py`). Guide, questions and About fill the page width.
- **Quant pages** with no data offer a suited sample. No model or equation change.
- **First-visitor fixes:** presets and switched cases are named; the change sentence follows the
  setting that changed; curve names sit on the AD-AS lines; multiplied data moves the shown mean;
  "Try this" fits the chosen case; every overfitting rule starts runnable; refusals use plain names.
- **Next in a follow-up:** errors shown below the screen, and reopened Quant runs asking for data.
- **Checks:** Vitest 1,389 and Playwright 254 pass;
  backend API, scripts and formatting tests pass; types, lint, format and build clean.
- **Warnings stay visible:** a failed check, an early stop or a note about an untidy file is said
  beside the key numbers.
- **Not done, noted:** Halley's path has visible corners near the Sun (samples are equally spaced
  in time, so they are sparse where the comet is fastest).

## Learning handoff
- **What it is:** a page that answers "what did my change do?" before it shows every number.
- **Key concept:** change one setting at a time. The page names a cause only when one input moved.
- **Trade-off:** folding results away makes a page calm but can hide a failed check, so warnings
  are lifted out of the fold.
