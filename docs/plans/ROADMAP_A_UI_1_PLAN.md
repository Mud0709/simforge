# Step A-UI.1 plan: the market page as a lab notebook (Track A)

Decision D9 (phase plan, 2026-12-15): IB Foundations pages look and work like a student's
practical notebook on graph paper. This step rebuilds `/foundations/economy/market` (E1:
equilibrium, shifts, shortage and surplus, PED/YED/PES) in that form. Additive: the model,
API and stored runs do not change, and the current research view stays one click away
(`?view=research`). It reuses `LiveNumber` and the save rule from step 7.2.

## The loop on the page
1. **Set up** (one paragraph with live numbers): "Demand is Qd = **1000** − **50**P and supply
   is Qs = **−200** + **100**P. Then something raises demand by **300** units at every price."
   (The shift is the model's `demand_shift`, not the income-elasticity input.)
2. **Predict.** The diagram is drawn on graph paper with the original curves only, taken from an
   unsaved run whose `demand_after` curve and equilibrium are hidden until the reader commits. The reader
   taps or clicks where they think the new equilibrium lands; a pencil cross marks it (keyboard:
   focus the plot and move the cross with arrow keys, Enter to place; or type P and Q). They
   also pick "price rises / falls / stays" and "quantity rises / falls / stays".
3. **Run.** The model runs unsaved. The new demand curve is inked over the paper, the true
   equilibrium is marked, and red-pen notes (Kalam) give the numbers in the number rule:
   "P* rises from $8.00 to $10.00, a 25% rise; Q* from 600 to 800 units" and "your cross was
   $0.40 too low and 12 units too far right". Price and quantity gaps are reported separately
   (they have different units), as a comparison with the guess, not a score.
4. **Explain.** Three check-yourself questions using IB command terms ("Explain why …",
   "Using a diagram, describe …", "Calculate the PED between …"), each with a model answer
   revealed on request. The question wording is fixed and holds for any allowed input; the
   numbers in the model answers are filled from the response (tests compare them with
   hand-computed equilibria for three new presets, below).
5. **Push.** "Now try: make demand twice as steep and shift it again." links that set new live
   numbers and return to step 2.

**Keep this run** saves exactly as in 7.2. Elasticities and surplus stay in a "The numbers"
section below, each value labelled by how it was obtained (formula or exact).

## Look
Graph paper (`--paper #eef4ea`, minor `#d2e2cb`, major `#a9c79f`) for the diagram only, not the
whole page; the model's curves in black ink (`--fg`), since blue stays reserved for what the
reader can change; a new `--mark` red (`#c21d1d`, its own token, not `--danger`) only for the
marking; pencil grey for the reader's cross. Alegreya Sans for the page text on IB pages, Kalam only for
red-pen notes, both OFL and self-hosted (`next/font/local`, subset like Source Serif 4; no npm
dependency). New tokens added to `tokens.css` with dark values and the contrast test extended.
The diagram is SVG drawn from the response's curve points (not Plotly), so it can take pointer
input and red-pen marks; it has a text alternative listing the curves and both equilibria.

## Slices
1. Fonts and notebook tokens; `GraphPaperPlot` (SVG axes, grid, curves, a placeable cross with
   pointer and keyboard, marks layer, text alternative). Unit tests for the coordinate mapping
   and the keyboard cross.
2. The market notebook page with the loop and the research-view link; red-pen notes from the
   response; three new presets ("A rise in demand", "A rise in supply", "A price held
   below equilibrium") with their check-yourself questions. A reopened market run whose
   inputs the notebook cannot show (a price gap or a supply shift outside the presets) opens
   in the research view.
3. Tests and screenshots: Vitest for the notes and the gap; e2e for predict, run, reveal, keep,
   research view; screenshots at 1280 and 375 px, light and dark. One fresh reviewer.

## Acceptance
- `npx vitest run src/components/GraphPaperPlot.test.tsx
  src/components/MarketNotebook.test.tsx` passes, including model-answer numbers checked
  against hand-computed equilibria for each preset.
- `CI= npx playwright test e2e/foundations-market.spec.ts e2e/stored-fields.spec.ts
  e2e/layout.spec.ts e2e/screenshots.spec.ts` passes against a production build.
- The loop works with keyboard only (e2e) and with touch (375px screenshot of a placed cross).
- The research view shows the current page unchanged.
- `tsc`, ESLint, Prettier clean.

## Risks
- **Drawing on a phone** is fiddly: the cross is placed with one tap and can be nudged with
  arrow buttons beside the plot; typing P and Q is always possible.
- **Questions that go stale** when the reader changes numbers: model answers quote the
  response's own values, and fixed wording only covers what holds for every allowed input
  (for example the direction of the shift), checked by tests over the presets and random inputs.
- **Track A must not gate Track B:** this step starts after 7.2's oscillator page is approved
  and does not block 7.2's later slices.
