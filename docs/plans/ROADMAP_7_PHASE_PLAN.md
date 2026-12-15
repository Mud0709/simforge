# Phase 7 plan: integration and visual polish (design system first, then pages)

Written 2026-12-15. Inputs: ROADMAP.md "Phase 7" (design system, named studies, report export,
Docker deployment, accessibility audit; performance work and a job queue only if measurement
shows a need), the UI research report of 2026-12-14 (anti-slop rules and an IB page anatomy),
the Phase 7 deferrals in ROADMAP.md and HANDOFF.md, and docs/IB_FOUNDATIONS.md "Product
structure (proposed)". Rollout option B was chosen on 2026-12-15: design system and a shared
page skeleton first, then pages one at a time.

## Scope
**In:** all five Phase 7 items, in the roadmap's order, split into steps 7.1-7.5 below. IB page
content (predict-run-explain, check-yourself questions, the syllabus map) is **Track A work**,
interleaved as steps A-UI.1 to A-UI.3. It plugs into the Phase 7 skeleton and never replaces,
reorders or gates a Phase 7 item.
**Out:** a second app shell; new scientific models; authentication; any change to a model's
numbers, outputs or stored fields (Phase 7 changes how results are shown, not what they are).

## Steps
| Step | Track | Contents | Done when |
|---|---|---|---|
| 7.1 Design spec and tokens | B | `docs/DESIGN.md`; CSS tokens (colour, type, space, radius, motion) in one file, light and dark; one self-hosted typeface via `next/font` with tabular figures; a shared Plotly template built from the same tokens; grouped navigation (at most five top-level items, keyboard-usable); a Playwright screenshot checklist | every existing page renders with the tokens, no hard-coded colours remain in components, charts take colours from the template, the screenshot checklist and all existing tests pass |
| 7.2 Shared lab skeleton | B | one `LabPage` skeleton replacing the copied layouts of the 29 `*Lab.tsx` components: header, a Research/IB view switch written in the URL, "Show the model" disclosure, a result-sentence slot, an annotated-chart slot, accessible range sliders | every lab uses the skeleton, behaviour (reopen, reference runs, CSV, stale inputs) unchanged, all existing e2e tests pass |
| A-UI.1 E1 market in the IB anatomy | A | presets, predict-run-explain, the number rule (≈ 2-3 s.f., unit in words, a comparison, one sentence), three check-yourself questions with IB command terms, a model-answer reveal | a student can do the loop without reading a table; the research view is one click away and unchanged |
| A-UI.2 Syllabus map | A | `/foundations` becomes a map by subject and syllabus topic; the other built modules adopt the anatomy one by one | every built module is reachable from its syllabus topic |
| 7.3 Accessibility audit and deferred fixes | B | keyboard-only and screen-reader pass per module; row-remove focus, request cancellation, dark-mode chart colours, chart text summaries, resonance pre-estimate, discs reopen error | each module passes both passes; the deferral list is empty or each item says why it stays |
| 7.4 Named studies and report export | B | as in the roadmap; planned in full when 7.3 is done | per its own plan |
| 7.5 Docker deployment | B | as in the roadmap; performance work and a job queue only if measurement shows a need | per its own plan |
| A-UI.3 IB views on Track B pages | A (additive) | Solow, AD-AS, oscillators, orbits first, each research view unchanged | per its own plan |

Each step gets its own plan, review and PR. Steps 7.1 and 7.2 change shared files every lab uses,
so they are built one at a time, each merged before the next starts. Track B never waits for
Track A: 7.3 starts when 7.2 is merged, whether or not A-UI.1 or A-UI.2 is done.

## Cross-step decisions (recommended options; the author may change any)
- **D1. No CSS framework, no headless UI library.** The app already uses plain CSS with custom
  properties (`globals.css`, 46 `var(--…)` uses). Tokens extend that file's approach. Menus,
  disclosure and tabs use native HTML (`<details>`, `<button aria-expanded>`, `<input
  type="range">`). A library is proposed only if the grouped menus cannot be made keyboard-
  usable natively, and then goes to the author as a dependency decision.
- **D2. Typeface: chosen by eye.** 7.1 slice 1 renders the market and Solow pages in 2-3
  directions (candidates: IBM Plex Sans, Source Sans 3, Atkinson Hyperlegible; all open
  licence). The author picks from screenshots. Inter, Roboto and Space Grotesk are avoided.
  Loading: `next/font/local` with the font files and their OFL licence committed (recommended),
  so neither the build nor the page ever contacts a font service; `next/font/google` would
  download at build time, making CI and cloud builds depend on Google's servers.
- **D3. Maths typesetting (KaTeX) is not part of 7.1.** It is a new dependency, proposed with
  A-UI.1 where formulas first need it.
- **D4. One accent per view.** Each lab gets its own accent token (Physics, Economy, Quant); a
  page uses only its lab's accent for actions and the current selection. Chart series use a
  separate validated categorical palette (checked with the `dataviz` palette validator and a
  WCAG contrast check), the same in the page and the Plotly template.
- **D5. Dark mode stays.** Every token has a dark value; the Plotly template switches with
  `prefers-color-scheme`, which also closes the "dark-mode chart colours" deferral.
- **D6. Copy rules** (in DESIGN.md): sentence case; buttons say what they do; no all-caps
  eyebrows; errors say what to change and do not apologise; numbers on IB views follow the
  number rule.
- **D7a. Navigation** (needs the author's yes): five top-level items, in this order:
  Physics, Economics, Quant, IB Foundations, Experiments. Each lab is a native `<details>`
  menu named after the lab, grouped by topic. Six e2e specs click links in the main navigation
  (collisions, multiplier, foundations-collisions, nk3, oscillator, ad-as); they are updated to
  open the menu first, through one shared helper, so what they test does not change.
  Breadcrumbs belong to 7.2 (the skeleton), not to 7.1.
- **D7b. Colour in canvas scenes.** Ten canvas `*Scene` components cannot use `var(--x)`; a small
  `readToken(name)` helper reads the computed custom property at draw time (and on a
  colour-scheme change), so they share the same tokens.
- **D8. Page layouts (decided 2026-12-15).** Track B lab pages use the *instrument* layout:
  a narrow control rail on the left (presets, the few inputs that matter, the run button;
  solver settings folded away), the chart as the dominant element, a one-sentence result in
  plain words with numbers and units directly under the chart, then a compact readout list
  labelled by how each value was obtained. Track A pages use the *worksheet* layout: numbered
  Predict, Run, Explain and Push-it steps beside the chart, the student's prediction drawn on
  the chart, and an explain question with an IB command term. Both share the 7.1 tokens.
  Sketches: `/mnt/project-files/simforge/phase7/layouts/` (not committed). 7.2 builds the
  instrument skeleton (plan: `ROADMAP_7_2_PLAN.md`); A-UI.1 builds the worksheet on E1.
- **D7. Nothing changes a model.** No backend change in 7.1-7.3 except where a fix needs one
  (then it is its own commit with its own tests).

## Step 7.1 slices
1. **Directions** (no merge): tokens drafted in two or three typeface and colour directions,
   screenshots of the market and Solow pages in light and dark, for the author's choice (D2).
2. **Tokens and type:** the chosen direction in `globals.css` (or a `tokens.css` it imports),
   `next/font/local` in `layout.tsx`, every hard-coded colour in components replaced by a token
   (CSS via `var(--…)`, canvas and Plotly via `readToken`).
3. **Plotly template:** one template from the tokens, applied in `PlotlyChart` (which already
   merges a base layout); it re-reads the tokens when `prefers-color-scheme` changes (a
   `matchMedia` listener); per-chart colours (for example `MarketResults.tsx` constants) read the
   series tokens.
4. **Navigation:** five top-level items (IB map, Physics, Economics, Quant, Experiments), each
   lab a native disclosure menu grouped by topic, keyboard-usable, with breadcrumbs on pages.
5. **DESIGN.md and the screenshot checklist:** the rules above written down; a Playwright spec
   that screenshots a fixed page list in light and dark (`colorScheme` emulation) for review, not
   a pixel-diff gate; CI uploads the images as an artifact on every run (a new upload step).

### Acceptance blocks (7.1)
Commands for every slice: `cd frontend && npx vitest run`, `npx tsc --noEmit`, `npx eslint src
e2e`, `npx prettier --check src e2e`; Playwright on the specs named below (cloud config); GitHub CI.
- **Slice 1:** screenshots of `/foundations/economy/market` and `/economy/solow`, light and dark,
  per direction, saved under the project files (and the author's vault where reachable). Yes/no: 2-3 directions;
  each uses one accent per page; body text passes WCAG AA contrast in both modes.
- **Slice 2:** Yes/no: `grep -rnE "#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(" frontend/src` finds
  colour literals only in the token files (119 hex and 6 rgba today in 34 component files,
  including `PlotlyChart`'s fallbacks); the font loads from the app's own origin
  (no request to a font service at runtime, checked in the Playwright network log); every existing
  e2e spec passes.
- **Slice 3:** Yes/no: every chart uses the shared template (a Vitest test on `PlotlyChart`'s
  layout); a committed Vitest contrast test checks every text and series token against its
  background in light and dark (WCAG AA: 4.5:1 text, 3:1 graphics); the chart re-renders on a
  colour-scheme change (a Vitest test with a mocked `matchMedia`); the lab e2e specs pass.
- **Slice 4:** Yes/no: the header has five top-level items; every current page is reachable
  by keyboard alone (a Playwright test tabs through the menus); no existing link is lost (a test
  lists every `page.tsx` route, 33 today, and finds a link); the six specs that use the main
  navigation pass through the shared open-the-menu helper.
- **Slice 5:** Yes/no: `docs/DESIGN.md` exists and is linked from `docs/INDEX.md`/README; the
  screenshot spec runs in CI and uploads its images as an artifact.

## Risks
- Shared files: every open IB PR (66-70) touches pages and components. 7.1 starts from `main`
  and merges `main` in after each of those merges; the step PR is called ready only when clean.
- "Polishing in a vacuum": A-UI.1 follows 7.2 directly, so the tokens meet real IB content early.
- Contrast in dark mode and colour-only meaning: each palette is validated before it is used, and
  curves are labelled directly.

## Acceptance for this phase plan
The step table is added to ROADMAP.md's Phase 7 section (Track A steps marked additive), and the
author has seen the decisions D1-D7 before slice 2 of 7.1 is built.
