Last updated: 2026-12-10, autopilot drafted the learning-log entry for PRs #51-#55; Phase 4 complete
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Phase 4 is complete** (4.4 and 4.5 merged, PRs #54 and #55). The autopilot has no step to start:
Phase 5 needs your authorisation (STATE "Authorised phase"). Read the learning-log `DRAFT` and
decide the open points below. Known red: none.
CI: not run (no PR open). Open PR: none.

## Open decisions
- **4.5 speed-test spacing:** a 1 + 1 mixture with mass ratio 100 fails G5 (p ≈ 1e-19) while 10 + 10
  passes: samples 5 collisions per disc apart are likely correlated when a collision moves only
  ~4 % of the energy. Options: (a) scale the spacing by (m₁ + m₂)²/(4m₁m₂) (recommended), (b) a
  larger minimum N for mixtures, (c) leave it as an honest Fail, documented.
- **4.5 timing:** the worst valid request takes ~11 s, just over the plan's 10 s target; the
  presets sit at the same work limit (6,000,000), so lowering it would shorten them. Kept for now.
- **4.5 plan wording:** Slice 2 asked "T₁, T₂ start apart" in the equal-speed start, which D4's
  equal speeds per disc cannot give (equal KE per disc means T₁ = T₂ at t = 0). Amend the plan, or
  give mixtures one common speed.
- **Disc jams:** the resting-contact rule (plan PR #46) is still unbuilt; 4.5 does not need it
  (e = 1). Build only on the author's go (stored 4.2 runs could no longer be rerun).
- **Learning log:** entries 3.3-3.7, 4.1, 4.3, the IB Foundations entry (PRs #48-#50) and the new 4.4/4.5/P9/P5/P1
  entry (PRs #51-#55) are `DRAFT`, awaiting you: read, edit or approve (remove the DRAFT tag).
- **Older notes:** a NumPy upgrade changes the Monte Carlo draws (re-pin its golden run); several
  golden runs match only within tolerance on this cloud CPU; a stored summary holding `Infinity`,
  or a non-object `inputs`, gives a 500 in the shared replay layer; Taylor/Okun defaults "not
  verified"; `flatten` has no recursion cap; the Next.js upgrade and the ruleset without required
  checks are unchanged.
- **Cloud Playwright:** the installed browser is build 1243, Playwright asks for 1194; a session
  links `/opt/pw-browsers/chromium_headless_shell-1243` as `...-1194` before end-to-end tests.

## Last task: autopilot tick 2026-12-10 (learning-log draft)
- **Done locally, to be committed and pushed on `autopilot/working`:** merge of `main`, the draft
  entry for PRs #51-#55 at the top of `docs/LEARNING_LOG.md`. No code, no subagents.

## Learning handoff
- **What it is:** up to 200 elastic discs; pressure from wall hits, temperature from kinetic
  energy, the spread of speeds tested against the exact law for N discs.
- **Key concept:** a statistical test can only fail to find a difference, and fails 1 time in
  1,000 by design; a small box reads a lower pressure than the bulk law because of wall layers.
- **Trade-off:** an event queue is far faster than re-checking every pair, but needs stale-event
  bookkeeping, cross-checked against the simpler 4.2 engine.
