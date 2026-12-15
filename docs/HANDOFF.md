Last updated: 2026-12-14, student walkthrough of every page; bug fixes on `fix/student-walkthrough-bugs` (draft PR)
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Choose how Phase 7 (integration and visual polish) rolls out**, then review the walkthrough
bug-fix PR. Phases 0-6 are complete; Phase 7 has no step table or plan yet. GitHub CI is the
full check (decision 2026-12-10).
Known red: none. The Next.js security notice still stops the first `next dev`/`next build`
(a retry passes).

## Open decisions
- **Phase 7 rollout (blocks: Phase 7 plan):** A, IB-first page redesign; B, design tokens and
  one shared page skeleton first (replacing the copied Lab components), then an IB-style page
  tried on the market module, then IB views of Track B pages (recommended); C, a separate IB
  shell; or wait for the author's own UI ideas. Dependency choices that follow: a headless UI
  library (recommended: native HTML first), KaTeX for equations, the font.
- **Golden run re-pinned:** `economy.nk3.monte_carlo` output digest only (equation ids changed
  from E1-E3 to MC1-MC3, numbers unchanged, version kept at 1.0.0). Bump the version instead
  if you prefer the strict rule.
- **Disc jams:** the resting-contact rule (plan PR #46) is still unbuilt; build only on your go.
- **Learning log:** `DRAFT` entries (Phase 5, 6.1-6.4 and earlier) await you.
- **Older notes:** a NumPy upgrade changes seeded draws (re-pin those golden runs); a stored
  summary holding `Infinity`, or a non-object `inputs`, gives a 500 in the shared replay layer;
  Taylor/Okun defaults "not verified"; `flatten` has no recursion cap; the Next.js upgrade and
  the ruleset without required checks are unchanged.
- **Cloud end-to-end tests:** use a config with `baseURL` `http://localhost:3000` (the dev
  server refuses its own scripts to `127.0.0.1`, so pages never hydrate) and the
  `chromium_headless_shell-1243` executable.

## Last task: student walkthrough and bug fixes (project thread, 2026-12-14)
- **Done:** every page driven in a browser: 33 pages, about 1,000 runs with odd inputs, every
  Quant page with all 8 samples, a phone-width pass, keyboard tabbing, and open plus replay of
  50 logged runs (all bit-identical).
- **Committed and pushed on `fix/student-walkthrough-bugs`, draft PR, not merged:** NK Monte
  Carlo equation ids made unique (E1-E3 clashed); the two-column scatter matrix drew nothing
  (Plotly splom limitation; now a scatter plot); a chart Plotly rejects says "could not be
  drawn", not "check the connection"; Quant simulation forms (`.field-row`) had no styles;
  Overfitting page links to the dataset page; wide tables scroll inside `.table-scroll` on
  phones and long selects fit; the resonance sweep is marked stale when its inputs change; a
  skip link.
- **Review:** one fresh reviewer, no must-fix; its should-fixes applied (re-pin, tables wrapped
  rather than `display: block`, spec comment).
- **Checks run locally:** Vitest 1,057, lint, tsc, prettier, ruff, mypy, golden digests,
  nk3_mc tests, Playwright 30 (layout, all Quant specs, reference, experiments, market,
  resonance sweep, NK Monte Carlo). The full suite runs in CI.
- **Research (not in the repo):** anti-slop UI sources, an IB page design and an audit of
  unbuilt items, kept in the project files and the vault.

## Learning handoff
- **What it is:** testing the app the way a student uses it, not only through unit tests.
- **Key concept:** a test passes only for what it checks: the exploration test never looked at
  the chart, so a blank chart went unnoticed.
- **Trade-off:** browser walkthroughs find real problems but are slow; each bug found gets a
  small automated test so it stays fixed.
