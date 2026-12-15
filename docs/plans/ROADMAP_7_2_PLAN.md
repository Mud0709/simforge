# Step 7.2 plan: the textbook lab page

Decision D9 (phase plan, 2026-12-15): Track B labs read like a well-set physics textbook.
This step builds the parts every lab will reuse, proves them on the harmonic oscillator
(`/physics/oscillator`), and goes to the author as screenshots before any other lab moves.
No model, API or stored-data change. It replaces the earlier "instrument" 7.2 plan (D8).

## What a textbook lab page is
- **Prose with live numbers.** The opening paragraph states the set-up in words, and each
  input is a number inside the sentence ("Hang a **1.0 kg** mass on a spring of stiffness
  **25 N/m** …"). Blue means "you can change this", and nothing else on the page is blue
  except links and buttons. Drag a number sideways, or focus it and use the arrow keys; Enter
  (or a double-click) opens a small box to type an exact value.
- **It answers straight away.** The page runs on load and reruns when a number is released
  (pointer up, or 400 ms after the last key), always sending `save_experiment: false`
  explicitly (the contract defaults to true). On load it runs the reopened run's inputs when
  `?run=` is present (after `useReopenedRun` has applied them), otherwise the defaults, so a
  default run can never overwrite a reopened one. A reopened run is rerun unsaved and shown
  with the note "Reopened run N: recomputed, not saved again". Nothing is written to the
  experiment log until the reader presses **Keep this run**, which resends the exact request
  behind the result on screen with `save_experiment: true` and links to it in Experiments.
  It is disabled while a run is in flight, once that result is saved, and when the numbers no
  longer match the result. (Author's choice of 2026-12-15: rerun on release, unsaved.)
- **Numbered figures with captions.** "Figure 1. How far the mass is from where it rests …".
  The existing Plotly charts stay (they are tested), restyled: no card, a caption under each.
- **Sentences that read the result.** Two or three sentences under Figure 1, generated from the
  response only, with every number in a unit. `oscillatorSentence` and its 9 hand-computed
  tests (reviewed for every regime, with and without a drive) are copied from
  `feature/phase7-page-skeleton` commit 2fadc9c in slice 3; that branch is then retired.
- **Working in the margin.** Beside the prose, the formulas behind the sentences with this run's
  numbers: ω₀ = √(k/m), γ = b/2m, ζ = γ/ω₀, the regime. Each value comes from the response's
  `derived` block and is labelled "(formula)", never recomputed in the browser. On phones the margin
  folds into the text column as an indented note.
- **Then the depth, in order.** "Pushing it" (the drive, a second live-number sentence, and the
  resonance figure when driven), the animation (`OscillatorScene`) beside Figure 1 on wide
  screens and under it on phones, "Is the computer right?" (validation checks, the solver
  settings in a closed `<details>`, the numerical readouts table), "Comparing two runs" (the
  existing reference-run panel; pinning is offered only for a kept run, so the pin is written to
  the URL as `?ref=` and survives a reload), "Sweeping the drive frequency" (existing panel),
  "What the model leaves out" (assumptions). Headings are plain sentences, no labels above.
- **Reopening a saved run** still fills every number (and opens the solver details when its
  settings differ from the defaults, which closes the open item from the old 7.2 plan).

## Slices
1. **`LiveNumber`** (`src/components/LiveNumber.tsx`): an inline `role="slider"` span with
   `aria-valuemin/max/now`, `aria-valuetext` ("2.0 kilograms"), `aria-label` from the field.
   Each page gives every live number a **page range and scale** (the contract bounds, such as
   mass 1e-6 to 1e6 kg, are far too wide to drag through): for example mass 0.1-10 kg and
   spring constant 1-1000 N/m on a log scale, damping 0-20 kg/s linear, with a step in that
   scale. `aria-valuemin/max` and Home/End use the page range. Keys: arrows one step,
   Shift+arrows ten, PageUp/PageDown ten; drag maps horizontal pixels to steps (4 px a step).
   A click or tap without movement (and Enter) swaps in a text box validated by the same
   `validateField` as the forms, so any value inside the **contract** bounds can be typed and
   is kept exactly (no snapping; stored-fields round-trips depend on it). Dragging and keys
   snap to the step. Fires `onChange` while moving and `onCommit` on release. `touch-action:
   pan-y` (vertical scrolling still works); the hit area is padded to 44 px tall without
   changing the line height. Screen readers on phones get the tap-to-type path, since custom
   sliders are not adjustable there. Unit tests (Vitest + Testing Library): keyboard steps,
   page range and log scale, snapping on keys and drag, typed entry kept exactly, invalid typed
   entry, commit fires once per release.
   **Client change:** `request()` in `src/lib/api/client.ts` gains an optional `AbortSignal`;
   an aborted request rejects with a distinct `AbortedError` that pages ignore instead of
   showing "Could not reach the SimForge API". Unit test for both paths.
2. **Textbook page shell** (`TextbookPage` in `src/components/TextbookPage.tsx` + `.textbook`
   CSS): main column ≤ 640px of prose, a margin column, figures spanning both, captions, and the
   phone fold at 820px. Slots: `lede` (prose), `margin`, `figures`, `sentences`, `sections`.
   Status line ("Updating…", the API error, "Showing the default set-up") sits under the lede,
   `aria-live="polite"`.
3. **Oscillator page** on the shell: lede with mass, stiffness, starting displacement and drag
   as live numbers; drive paragraph; run-on-load and rerun-on-release (requests in flight are
   superseded: only the newest response is shown); Keep this run; figures 1-3; sentences;
   margin working; the depth sections above. Presets become a sentence of links ("Try it with
   no drag, with light drag, or driven at its natural frequency."). The page title keeps its
   wording.
4. **Tests and screenshots.** Updated to drive live numbers through one helper,
   `setLiveNumber(page, label, value)` (typed-entry path): `oscillator.spec.ts`,
   `animation.spec.ts` (clicks "Run simulation"), `resonance-sweep.spec.ts`,
   `oscillator-integrators.spec.ts` (link from this page), the oscillator cases of
   `stored-fields.spec.ts`, and `navigation.spec.ts`. An oscillator entry is **added** to
   `screenshots.spec.ts`. A keyboard-only e2e test. Screenshots at 1280px and 375px, light and
   dark, to the author with the review.
5. **The other 28 labs** (after the author approves the oscillator page): each moves onto the
   shell in batches (Physics, then Economy, then Quant), with its own live-number ranges,
   figures and result sentences, as the phase table's 7.2 row requires. This step is done only
   when every lab uses the shell (or the author changes that row).

## Acceptance
Slices 1-4 (the oscillator page):
- `npx vitest run src/components/LiveNumber.test.tsx src/components/TextbookPage.test.tsx
  src/components/OscillatorSentence.test.ts src/components/OscillatorLab.test.tsx
  src/lib/api/client.test.ts` passes.
- `CI= npx playwright test e2e/oscillator.spec.ts e2e/animation.spec.ts
  e2e/resonance-sweep.spec.ts e2e/oscillator-integrators.spec.ts e2e/stored-fields.spec.ts
  e2e/screenshots.spec.ts e2e/navigation.spec.ts` passes against a production build.
- A reopened run shows its own inputs, never the defaults (e2e).
- No unsaved run appears in Experiments; pressing Keep this run adds exactly one (e2e).
- Keyboard only (e2e): every input reachable by Tab, changeable by arrows, typed exactly via
  Enter.
- `tsc`, ESLint, Prettier clean; one fresh reviewer on slices 1-3.

## Risks
- **Request load.** Rerun on release, not on every pixel; one in-flight request at a time (a
  newer release aborts the older one through the new `signal` parameter, and the aborted
  request is never shown as an error). Oscillator runs take tens of
  milliseconds; the work limit is unchanged.
- **A live number is not a form field.** Screen readers announce it as a slider with its unit;
  exact entry stays possible; e2e uses the typed path so tests stay deterministic.
- **Sentences that overclaim.** Reuse the reviewed `oscillatorSentence`; any new wording gets
  hand-computed cases.
- **Other labs keep the old layout** until the author approves this page (slice 5 then moves
  them); the shell is opt-in until then.
