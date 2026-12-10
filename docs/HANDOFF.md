Last updated: 2026-12-09, 4.4 reviewed, fixed and checked in a project thread; PR open
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Review and merge PR #54, roadmap 4.4** (long-run integrator comparison, from `autopilot/working`; latest
`main` merged in, full check green). Until it merges the autopilot pings once and pauses (skill
step 2.5). After the merge the next roadmap step is **4.5 (4b, kinetic-theory gas)**, which starts
with its plan; see the open decision on disc jams below.
Known red: none. The Next.js security notice still stops the first `next build` (a retry passes).

## Open decisions
- **4.5 plan and disc jams:** 4b runs many discs on the 4.2 engine, where the resting-contact rule
  for jams (plan merged in PR #46, not built) may matter at high density. Building that rule means
  stored 4.2 discs runs can no longer be rerun (they stay viewable). Build only on the author's go.
- **Learning log:** entries 3.3-3.7, 4.1, 4.3 and the IB Foundations entry (PRs #48-#50) are
  `DRAFT`, awaiting you; 4.4's is written after its merge.
- **Older notes:** a NumPy upgrade changes the Monte Carlo draws (re-pin its golden run); several
  golden runs match only within tolerance on this cloud CPU (only new runs were appended); a stored
  summary holding `Infinity`, or a non-object `inputs`, gives a 500 in the shared replay layer;
  Taylor/Okun defaults "not verified"; `flatten` has no recursion cap; the Next.js 16.4.1 upgrade
  and the ruleset without required checks are unchanged.
- **Cloud Playwright:** the installed browser is build 1243, Playwright asks for 1194; a session
  links `/opt/pw-browsers/chromium_headless_shell-1243` as `...-1194` before end-to-end tests.

## Last task: 4.4 review-and-fix (project thread, 2026-12-09 19:55-21:30 UTC)
- **Committed and pushed on `autopilot/working`, PR open, not merged:** merge of `main` (IB
  Foundations P9, P5, P1; contract and index regenerated, three guide excerpt references moved).
- **Reviews:** slice 1 (scientific core) and the whole step, one fresh Opus reviewer each.
- **Fixes:** growth fits use each orbit's largest error and the energy chart draws the energy
  envelope (orbit-end values hid the symplectic band: Verlet's energy read as t^2.0); IC3 applies
  up to e = 1e-13; the plan's orbit animation added; guide 27.4, 27.5, 27.7, E27.2, the brief's
  figure and demo, and `SCIENTIFIC_VALIDATION.md` corrected; the plan's review record updated.
- **Timing test:** the worst-request test failed only under `pytest --cov` (28 s against 13 s);
  it now pauses coverage while timing, with the 25 s bound unchanged.
- **Checks run:** backend 9,960 passed (the timing test then fixed and passed alone with `--cov`);
  contract, frontend lint, format, types, Vitest, build and Playwright: see the PR's CI.

## Learning handoff
- **What it is:** four time-stepping methods run on one orbit for many orbits against the exact
  orbit; Euler's energy drifts, RK4's drifts slowly, the symplectic methods stay in a band.
- **Key concept:** where you sample matters. A symplectic method's energy error swings inside each
  orbit, so sampling only at orbit ends made a flat band look like growth.
- **Trade-off:** the per-orbit maximum is a fairer summary, but it is still observed, not proved.
