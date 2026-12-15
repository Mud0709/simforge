# Step 7.2 plan: the instrument lab skeleton

Decision D8 (phase plan): Track B lab pages use the instrument layout. This step builds it in
the shared `Workspace` so every lab can opt in, proves it on the harmonic oscillator first,
then moves the other labs over in batches. No model, API or stored-data change.

## What the layout is
- **Control rail** (left, sticky, about 280px): presets, the physical inputs, the run button.
  Solver or method settings sit in a closed `<details>` ("Solver settings") unless the page is
  about the solver (integrator pages keep them open).
- **Stage** (right): the charts first and largest; no card border around them.
- **Result sentence** at the top of the chart area, as its headline: one or two sentences in plain words with the
  key numbers and units, generated from the response (never from the client's own maths).
  Example: "Underdamped: one swing takes 1.29 s, and the swing halves every 1.73 s."
- **Readout list**: the existing results `<dl>` restyled as a compact two-column list (label,
  value with unit), keeping the "(formula)", "(numerical)", "(exact)" labels.
- **Reference run** controls move below the charts (the chart comes first).
- **Assumptions and Validation** follow as plain sections (top rule, no card), unchanged in
  content. Section headings lose the uppercase letter-spaced eyebrow style.
- Region names (`Visualisation`, `Results`, `Assumptions`, `Validation`, `Parameters`) and
  every test id stay, so existing e2e tests keep working unchanged.

## Slices
1. **Skeleton + oscillator.** `Workspace` gains `layout?: "cards" | "instrument"` (default
   `"cards"`, so no other page changes) and a `sentence` slot rendered at the top of the
   visualisation. CSS for `.workspace.instrument`. Oscillator page: shorter intro, solver
   settings folded, result sentence from `OscillatorResponse` (regime, damped period,
   half-life ln 2 / γ, steady-state amplitude when driven). Unit tests for the sentence
   (independent hand-computed cases); before/after screenshots at 1280px and 375px.
2. **Colour-matched range sliders.** `NumberField` gains an optional `range` (min, max, step,
   colour token) that renders an `<input type="range">` next to the text box, both bound to
   the same value; the text box stays the source of truth (typing exact values still works,
   validation unchanged). Used on the oscillator for k, b and m with the chart series colour.
   Keyboard and screen-reader checks in e2e.
3. **Physics labs** move to the instrument layout (projectile, quadratic drag, collisions,
   discs, gas, orbits, the integrator pages), each with its result sentence.
4. **Economy and Quant labs** move over (Solow, multiplier, AD-AS, NK3 panels, Quant pages).
5. **Default flips to instrument**; the `"cards"` layout and its CSS are removed; DESIGN.md,
   ARCHITECTURE and the guide chapter updated; full `scripts/check.sh --e2e`.

Each slice is one commit series on `feature/phase7-page-skeleton`; slices 1-2 go to the author
as screenshots before 3-5 are built. PR when the step is done (or earlier if the author asks).

## Acceptance (slice 1)
- `npx vitest run src/components/Workspace.test.tsx src/components/OscillatorSentence.test.ts`
  passes, including sentence cases for each regime and a driven run.
- `CI= npx playwright test e2e/oscillator.spec.ts e2e/screenshots.spec.ts` passes unchanged
  (apart from new screenshots) against a production build.
- No other page's screenshot changes (default layout untouched).
- `tsc`, ESLint, Prettier clean.

## Risks
- A result sentence that disagrees with the readouts: it is built from the same response
  fields, and tests compare it with hand-computed values.
- Folding solver settings hides fields: no oscillator e2e test fills them today; any spec that
  does must open the disclosure first. A solver-field error opens the disclosure by itself.
  Open item: a reopened run with non-default solver settings keeps them folded (they are
  still applied); show a note or open the disclosure in slice 2.
- Sentence wording must hold for every allowed input: critically damped and overdamped runs
  can cross equilibrium once, and driven runs never settle at it, so the sentences avoid both
  claims (tests cover each regime with and without a drive).
