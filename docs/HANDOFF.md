Last updated: 2026-12-15, Phase 7 step 7.1 (design tokens, chart colours, five-menu navigation) built in a project thread; draft PR open
Working branch: autopilot/working
<!-- Overwrite after each meaningful task (skill simforge-status). Keep these headings: the
start hook prints "Next action" and "Open decisions"; the fresh-session autopilot reads
"Working branch" from this file on main. Mark an open decision "(blocks: <unit>)" only if
it stops that unit; answer one by adding a line starting "Answer:" under it. A chat on any
other branch is warned by the start brief and shown this file from origin/<working branch>. -->

# SimForge handoff

## Next action
**Look at the 7.1 screenshots** (CI artifact `screenshots`, light and dark) and review the draft
PR for step 7.1. A second design research round and a rework of the visual direction and the
app's wording follow, so 7.1's values (colours, font) are expected to change; the structure
(one token file, chart resolver, menus) is what this step delivers.
Known red: none. The Next.js security notice still stops the first `next build` (a retry passes).

## Open decisions
- **Phase 7 (2026-12-15):** rollout B (design system first, then pages); navigation "five menus
  by lab"; direction D9 (reactive textbook for labs: Source Serif 4, white, one blue for inputs;
  lab notebook for IB pages), which replaced direction A. Recommended and taken: plain CSS tokens, no
  headless UI library, `next/font/local` with the OFL font committed, KaTeX deferred to A-UI.1.
- **Next:** re-plan 7.2 (textbook lab page on the oscillator) and A-UI.1 (notebook IB page)
  around D9; screenshots before any rollout.
- **Open IB PRs:** 66-70 (bug fixes, A3, P10, P11, E8) touch shared files; merge one at a time,
  `main` merged into the rest after each.
- **Older notes:** Foundations models before P11 accept `true` as 1.0; a NumPy upgrade changes
  seeded draws; a stored summary holding `Infinity` gives a 500 in replay; `flatten` has no
  recursion cap; the Next.js upgrade and the ruleset without required checks are unchanged.
- **Cloud Playwright:** base URL `http://localhost:3000` and the `chromium_headless_shell-1243`
  executable; the dev server is too slow for some specs (hydration races), so run e2e against
  `npm run build && npm run start`, as CI does.

## Last task: Phase 7.1 (project thread, 2026-12-15)
- **Committed and pushed on `feature/phase7-design-system`, draft PR open, not merged:** phase
  plan (1 review) and ROADMAP step table; `src/app/tokens.css` and the Source Serif 4 font (D9 restyle: serif type, no all-caps labels or
  lab eyebrows, 2px corners, no monospace for data); 119 hex and
  6 rgba literals in 34 components replaced by tokens; `src/lib/theme/tokens.ts` and the
  `PlotlyChart` resolver with scheme redraw; `SiteNav` and `src/lib/nav/menus.ts`; six e2e specs
  open the menu through `navLink`; `docs/DESIGN.md`; ARCHITECTURE decision 37; screenshot spec
  and CI artifact upload.
- **Checks run locally:** Vitest (all, plus contrast, resolver and redraw tests), tsc, eslint,
  prettier; Playwright full suite against a production build: 211 passed.

## Learning handoff
- **What it is:** one place for every colour and font, read by pages, drawings and charts.
- **Key concept:** CSS variables reach CSS and SVG directly; Plotly needs real colour values, so
  token names are swapped for values just before drawing.
- **Trade-off:** native `<details>` menus need no library and work without JavaScript, but
  closing on outside clicks and Escape needs a little code.
