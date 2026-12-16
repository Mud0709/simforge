# SimForge design system

Phase 7.1 (2026-12-15). Direction "reactive textbook" (decision D9): black ink in a serif on
white paper, like a well-set physics textbook, with one blue reserved for anything the reader can
change. IB Foundations pages later add a graph-paper "lab notebook" look on top (A-UI steps). Plan:
`docs/plans/ROADMAP_7_PHASE_PLAN.md`. Every rule here is checked by a test where it can be.

## 1. Where the values live
- **Colours, radii and type stacks:** `frontend/src/app/tokens.css`, the only file with colour
  literals (light values in `:root`, dark values under `prefers-color-scheme: dark`).
- **CSS and SVG** use `var(--token)` directly.
- **Plotly** cannot read CSS variables. Charts pass token strings (`"var(--series-1)"`, or
  `"var(--series-1)/0.15"` for a band; `alpha()` builds the second form), and `PlotlyChart` resolves them at
  draw time with `resolveTokens` (`frontend/src/lib/theme/tokens.ts`). It redraws when the colour
  scheme changes.

## 2. Colour
| Token | Use |
|---|---|
| `--bg`, `--surface` | page (white) and the few panels that need a ground (a neutral light grey; dark: two near-blacks) |
| `--fg`, `--muted` | ink and secondary text; both at least 4.5:1 on both backgrounds |
| `--border`, `--grid` | rules and chart grid lines |
| `--accent`, `--accent-fg`, `--accent-bg` | **the one accent** (blue): inputs, links, actions and the current selection; `--accent-bg` is the highlight behind a number being changed. Never decoration |
| `--danger`, `--ok`, `--warn-bg`, `--warn-edge` | status, never decoration |
| `--series-1` … `--series-7`, `--series-muted`, `--series-faded` | chart series, separate from the accent; muted = a baseline or "before", faded = a pinned reference run |
| `--on-series` | text drawn on a coloured series (labels on discs and blocks) |

Checked by `frontend/src/lib/theme/tokens.test.ts` in both schemes (WCAG 2.2 AA): text tokens
≥ 4.5:1, every series token (faded included) ≥ 3:1 against both backgrounds, and `--on-series`
≥ 4.5:1 on every series colour (labels are 14px text, so discs carrying them are drawn opaque).
Meaning never rests on colour alone: label curves in the legend or directly, and use dashes for
"before" and "reference".

## 3. Type
- **Source Serif 4** by Adobe (SIL Open Font License, `frontend/src/app/fonts/`, roman and
  italic, variable weight and optical size), loaded by `next/font/local` from the app's own
  origin: no build or page contacts a font service. Subset with fontTools to Latin, Latin
  Extended-A, Greek, combining marks, punctuation, super/subscripts, arrows and maths operators
  (γ, ω, ≈, ≤, − all included). Body 17px, line height 1.55, `lining-nums tabular-nums` so
  numbers in tables line up; italic for variables and figure captions.
- Monospace (`--mono`) only for code, identifiers and pasted CSV text; numbers in inputs, tables and readouts use the serif's tabular lining figures.
- Hierarchy by size and weight (headings 600). No all-caps labels anywhere: the "Physics Lab"
  eyebrows above page titles were removed (the menu already says where you are); IB pages keep
  a small italic back-link (`.crumb`).

## 4. Space and shape
- Corners: `--radius` and `--radius-control` 2px: square like print, but not knife-edged.
- Few cards: separate sections with space and rules; no cards inside cards; no soft shadows.
- Touch targets at least 44 × 44 px (the navigation items are 44 px tall).

## 5. Navigation
Five top-level items: **Physics, Economics, Quant, IB Foundations** (native `<details>` menus
grouped by topic) and **Experiments** (a link). Defined once in `frontend/src/lib/nav/menus.ts`.
A menu opens with Enter or Space, closes on Escape (focus returns to its button), on a click
outside, when focus tabs out of it, when another opens and when a page is chosen. Panels are
right-aligned to the nav and never wider than the screen (checked at 375px and 900px). The menu holding the current page is
underlined in the accent. Checked by `frontend/e2e/navigation.spec.ts`, including that every
page in `src/app` is reachable by links from the home page.

## 6. Focus and motion
- Every interactive element shows a 2px accent `:focus-visible` outline.
- Movement only in response to the user (a run, a slider, the animation controls); no
  fade-in sections.

## 7. Copy
- Sentence case. Buttons say what they do ("Run simulation", "Pin as reference run").
- Errors say what to change and do not apologise.
- Numbers on IB views (A-UI steps): about 2-3 significant figures, the unit in words, a
  comparison, and one sentence of meaning.

## 8. Charts
- Plot areas stay plain (transparent on the page background); grid lines use `--grid`.
- Series colours are written as `"var(--series-n)"` strings; the same colour means the same thing across a
  page (for example `--series-2` for "numerical" beside `--series-1` for "exact").
- Every chart has an accessible name (`role="img"` with its title); text summaries come in 7.3.

## 9. Screenshot checklist
`frontend/e2e/screenshots.spec.ts` captures a fixed list of pages in light and dark for review
(not a pixel-diff gate). CI uploads them as the `screenshots` artifact on every run. Look for:
blue only on things you can change, readable charts in dark mode, no colour-only meaning, nothing clipped in the
navigation menus.

## 10. One look per page
The redesigned lab pages no longer share one template. Each page's top half (the playground) has
its own look, drawn from a different kind of site, so the pages stop feeling like copies of the
oscillator. The content, the physics terms, the formulas, the Reset control and the full lab
below are unchanged.
- **Where:** one stylesheet per look in `frontend/src/app/looks/`, every rule scoped to its
  `.look-…` class (or `html:has(.look-…)` for the page tokens and the site bar), imported only by
  its page. Typefaces are in `frontend/src/app/fonts/looks.ts` (OFL files beside them); a page
  sets its face's variable with `fontVar` and only that page downloads it.
- **Canvas text** reads the page's typeface from `getComputedStyle(canvas).fontFamily`, because a
  canvas cannot read CSS variables.
- **Phones:** under 760px the site bar sits above the picture and the picture's text stacks over
  and under the canvas, never on it.

| Page | Look | After | Type |
|---|---|---|---|
| Projectile | Open sky: the title enormous over a full-screen sky, the throw crossing it, dark pill actions | aviation sites | Inter Tight |
| Orbits | Night crossing: the orbit hung in a dusk sky over open country, round gold controls, the playground stays at night | travel sites | Jost |
| Collisions | The workshop: wooden blocks on a bench lit from a high window, small-capital title, the idea as a large italic line | furniture makers | Cormorant Garamond |
| Gas | The listings: the box as the wide picture, a white search bar holding the settings, presets as listing cards with the pressure as the price | property sites | Figtree |
