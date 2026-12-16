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

## 10. One theme, a different demonstration per page
The paper theme of the oscillator page is the shared base for every lab page with a playground
(D10, 2026-12-16). The pages keep the same type, colours, dark simulation panel, sentence and
buttons, but no longer repeat one template below the panel: each shows its simulator through a
view that suits its own idea, and the four real-world starting points become one line of links.

| Page | Its own demonstration |
|---|---|
| Oscillator | real-world presets and the energy share over time (the reference page) |
| Projectile | a strobe photograph as the lab screen (see section 11) |
| Orbits | equal-area wedges on the orbit (Kepler's second law); the same start at four speeds as small multiples |
| Collisions | four collisions as a before-and-after table; position against time for the current run |
| Gas | the reader records readings onto pressure against area, with the ideal-gas curve (Boyle's law) |
| Solow | long-run consumption at each saving rate as bars, the golden rule the tallest |
| Multiplier | four economies as strips of re-spending rounds, each strip as long as its total |
| AD-AS | the four shocks side by side as output and price paths |

Shared styles are at the end of `frontend/src/app/globals.css`; each view is a small component
inside its playground file, drawn as SVG from the same closed forms the page animates.

## 11. Simulator pages are tools, not articles (projectile first)
A lab page is a working instrument (D11, 2026-12-16): the visitor came to run something, so the
page reads as a product of that kind before it shows any style. The layout is the instrument's
own: the simulation as the main screen, a rail of standard controls beside it (native sliders,
buttons, a checkbox), the readings for the current run with how each was obtained, a table of
every run kept this visit, then how the numbers are found (exact solution, the server's
independent check and how far apart they are) and the assumptions. Article furniture (bylines,
contents lists, numbered sections, link lists) stays off lab pages.

Each page spends its character in one place, its signature view. On the projectile page that is
the strobe photograph: a dark plate with a metre grid, a thrower, one ball per flash, earlier
throws left faint, and red-pencil notes for the first and last gap, the top and the landing. The
photograph is drawn from the exact linear-drag solution; each throw is also solved on the server
with DOP853 (unsaved) and the agreement is shown. "Open this throw in the full lab" copies the
settings, including the release height, into the lab below and runs it there.

Code: `frontend/src/components/StrobeLab.tsx` (rail, readings, runs, checks) and
`frontend/src/components/strobe/plate.ts` (the photograph and its numbers); styles under
"Projectile page" at the end of `globals.css`.
