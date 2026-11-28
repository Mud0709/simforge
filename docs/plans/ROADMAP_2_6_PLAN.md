# Roadmap 2.6 plan: Animation

Status: **plan, not yet reviewed** (2026-11-28; written without the author, who authorised
building Phase 2: every fork is a labelled decision D1-D12 the author can redirect). It does
**not** touch the scientific core: no backend change, no model, no numerics, no reference or
tolerance in `backend/`; the browser only selects and draws samples the API already returns.
So it gets **1** `reviewer` (`CLAUDE.md`, "Reviews"). One slice (S1) is marked risky anyway
because it decides what the moving picture claims ("if unsure, it is risky").

## Scope
**Row:** `ROADMAP.md:106`, "2.6 Animation." Phase 2 text (`ROADMAP.md:93-97`): "...; generic
sweeps; animation." Later users named in the roadmap: collisions "with animation"
(`ROADMAP.md:36`, `:119-121`, Phase 4) and two-body orbits (Phase 4). Track A's A2 animation
(`docs/plans/TRACK_A_A2_PLAN.md:192-196`, D11) is local, parked and "pre-empts nothing in 2.6";
this step neither uses nor waits for it.

**In:** a pure timeline module (`frontend/src/lib/animation/timeline.ts`), one player component
(controls, clock, reduced motion, keyboard), two scenes (projectile x-y, oscillator 1-D), the
player on the three existing pages (`/physics/projectile`, `/physics/projectile/quadratic-drag`,
`/physics/oscillator`), Vitest and Playwright, docs, guide Part 23, brief `docs/briefs/2.6.md`.
**Out:** see "Out of scope / Not done". Track A and `backend/physics/foundations/` untouched.

## Before deciding
1. **What a professional would do that a naive plan would not.**
   (a) **Draw only computed samples** and say what they are: the series are the solver's dense
   output resampled on `linspace(0, T, n_samples)` (`projectile/model.py:277`,
   `quadratic_model.py:508-511`, `oscillator/model.py:533`; schema docstrings
   `projectile/schemas.py:139-151`, `quadratic_schemas.py:206-219`, `oscillator/schemas.py:211-226`).
   A naive plan tweens between them and calls the result "the simulation".
   (b) **Drive the clock from an anchor, not by summing frame times**: model time
   τ = τ₀ + r·(now − wall₀), so no drift accumulates and the end is hit by clamping, exactly.
   (c) **Scrub by sample index, not by continuous time**, so every scrub position is a sample.
   (d) **Watch for strobing (aliasing)**: an oscillator run may have fewer samples per period
   than the eye needs (400 samples over up to 500 cycles, `oscillator/schemas.py:70,100-104`,
   `MAX_CYCLES`); the picture must say so, not show a slow false oscillation silently.
   (e) **Equal axis scales** on the x-y scene (a distorted aspect ratio misstates the path).
   (f) **Label the playback rate** ("real time" only at 1×, otherwise "1 s on screen = r s of
   model time") and say real time is approximate (browser frame timing).
   (g) **Respect `prefers-reduced-motion`**, never autoplay, native keyboard controls.
2. **Raw material (checked).** The three series schemas above (t plus x/y or x, and the exact or
   vacuum reference: `x_analytical`/`y_analytical` on the same grid; `vacuum_t/x/y` on its own
   grid; `x_exact`); `OscillatorDiagnostics.cycles` (`oscillator/schemas.py:205`); `n_samples`
   10-5000, default 400 (`projectile/schemas.py:82-84`, `quadratic_schemas.py:120-122`,
   `oscillator/schemas.py:131-133`), not a form field; the pages' `visualisation` slot
   (`Workspace.tsx:81`, e.g. `OscillatorLab.tsx:187-189`); reopened runs only refill the form
   (`useReopenedRun.ts:8-11`), so the player only ever sees a fresh response.
3. **Methods and tools.** `requestAnimationFrame`, SVG, `window.matchMedia`, native `<button>`
   and `<input type="range">`; Vitest + Testing Library (fake timers / injected clock), Playwright
   (`page.emulateMedia({ reducedMotion })`). No new dependency (`frontend/package.json`).
4. **What proves it right, other than Claude saying so.** Hand-built series with uneven times
   (e.g. t = [0, 0.1, 0.3, 1]) whose correct frame is known by inspection; invariants (index
   monotone in τ; frame at τ = tᵢ is sample i; τ ≥ t_end gives the last sample; anchored clock
   linear in wall time with slope r); the transform's corners mapping to the viewport's
   corners with one scale on both axes; in e2e, the readout at End equal to the "Flight time"
   the Results region shows and the drawn position equal to the series' last sample (read from
   the SVG attributes), with the expected numbers from the response, never from the player.

## Decisions
Each: options, **choice**, reason. Reversal: before the owning slice, edit the decision; after
it, edit that slice.

- **D1. What is animated.** (a) **the three existing time-series runs (linear projectile,
  quadratic projectile, oscillator)**; (b) also the integrator studies and sweeps; (c) a new
  collisions toy. (a) covers every Phase 2 model whose output is a motion in time; sweeps are
  not motions; integrator studies compare methods (Not done); (c) is Phase 4.
- **D2. Backend change.** (a) **none: reuse the series already returned**; (b) a denser
  animation series or dense-output endpoint (scientific core, stored-run and contract change,
  risky); (c) a request field for `n_samples` on the forms. (a) the 400 default samples
  already exceed the ~480 frames of an 8 s playback (D5); (c) changes stored inputs and every
  form: Not done, recorded for the author with D9's warning as the evidence.
- **D3. Frames between samples.** (a) **sample-and-hold: the frame shows sample i, the largest
  i with tᵢ ≤ τ, found by binary search, labelled "sample i of N (numerical, solver dense
  output)"**; (b) linear interpolation in the browser, labelled; (c) cubic/Hermite (needs
  velocities the projectile series lack in x/y components). (a) never draws a position the API
  did not compute, so nothing interpolated can be mistaken for exact; at the default rate the
  step between frames is at most about one sample. (b) is honest only with a label on every
  frame and adds an error no check measures.
- **D4. Shared code and the two-labs rule.** (a) **a Physics-lab component set
  (`lib/animation/timeline.ts`, `components/animation/AnimationPlayer.tsx`, two scenes) used by
  three pages of two model families**; (b) one copy per page; (c) a cross-lab "visualisation
  layer". `CLAUDE.md` asks for "real models from at least two labs" before a shared abstraction;
  as in 2.5's D1 (`numerics/sweep.py`), this plan reads lab-internal sharing as outside that
  rule, and Phase 4 collisions and orbits are the planned next users. (c) would be
  speculative. **Flag for the reviewer**, same as 2.5's; if it disagrees, a stop for the author.
- **D5. Playback rate.** (a) **a fixed list r ∈ {0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10,
  20, 50, 100}× model time per wall second; default 1× ("real time") when the run lasts 2-20 s,
  else the listed r giving the length nearest 8 s**; (b) "fit to 8 s" always; (c) real time
  only. (a) keeps the projectile's default flight in real time (a teaching point) and still
  plays a 1e-3 s or 1e4 s oscillator run; the label always states r. "Real time" is labelled
  approximate (observed: frame timing).
- **D6. Clock.** (a) **anchored: on Play store (wall₀, τ₀); each frame τ = min(τ₀ + r(now −
  wall₀), t_end); a rate change or scrub re-anchors; at t_end it stops (no loop)**; (b) summed
  per-frame Δt. (a) has no drift and hits t_end exactly. A hidden tab jumps forward on return,
  which is true model time. Play at the end restarts from 0.
- **D7. Scrubbing and keyboard.** (a) **a native range input over sample index 0..N−1 (arrows
  ±1 sample, PageUp/Down ±10%, Home/End built in) with `aria-valuetext` "t = … s, sample i of
  N", plus native Play/Pause, Step back, Step forward and a rate `<select>`**; (b) custom key
  handlers. (a) is accessible without new code; no global shortcuts (they clash with forms).
  The readout is `aria-live="polite"` only while paused (no per-frame announcements).
- **D8. Reduced motion.** (a) **under `prefers-reduced-motion: reduce`, Play is disabled with a
  visible note; slider and step buttons still move frame by frame; the full path is drawn**;
  (b) Play allowed but stepped coarsely; (c) ignore. (a) follows WCAG 2.3.3 (motion from
  interaction can be turned off) without losing the content: every sample stays reachable.
  Never autoplay for anyone. The query is read through `matchMedia` and its change event.
- **D9. Under-resolved motion.** (a) **show a warning when the oscillator series has fewer than
  8 samples per period, (N − 1)/cycles < 8, saying the picture is not resolved and how to fix it
  (shorter duration); computed from the response's `cycles`**; (b) refuse to animate; (c)
  nothing. 8 is a display choice (labelled so), not a theorem: above 2 per period avoids
  aliasing in principle, 8 keeps sample-and-hold motion readable. The projectile has no period,
  so no warning there.
- **D10. Rendering.** (a) **SVG (positions as attributes, testable in jsdom, `<title>` for
  screen readers); React state holds only the index, updated when it changes**; (b) canvas
  (faster, opaque to tests and assistive tech); (c) Plotly frames (heavy per frame, its own
  clock). A few hundred points need no canvas.
- **D11. Scenes.** Projectile: **equal scales**, ground at y = 0, the full computed path faint,
  the moving marker solid ("numerical"), a hollow ghost on the reference track (linear: "exact",
  same grid; quadratic: "vacuum, exact", its own grid, so the drag body holds at landing, labelled
  "landed", while the vacuum one flies on). Oscillator: a horizontal track, wall, a
  **schematic** spring (labelled: "spring drawn schematically; position to scale"), equilibrium
  mark at x = 0, marker at x (numerical) and ghost at x_exact; scale from max |x| of both tracks.
  The player takes **N tracks, each with its own t array** (what Phase 4's bodies need).
  Alternative: one body only (simpler; loses the exact-versus-numerical teaching point).
- **D12. Where it appears.** (a) **below the charts in the `visualisation` region, after a
  run; nothing stored, no CSV, no reference-run overlay**; (b) a separate route. (a) keeps one
  page per model; the 1.6 wiring (`frontend/CLAUDE.md`) does not apply (no new model or field).

## Seams (where tests attach; what each catches and misses)
1. **Timeline** (`lib/animation/timeline.ts`): `sampleIndexAt(t, τ)`, `clockAt(anchor, now)`,
   `defaultRate(duration)`, `samplesPerPeriod(n, cycles)`, `fitTransform(bounds, box, equal)`.
   *Catches* off-by-one, drift, endpoint, rate and aspect errors. *Misses* rendering.
2. **Player** (`AnimationPlayer`): injected clock and `matchMedia`. *Catches* control, focus,
   reduced-motion and re-anchor bugs. *Misses* real browser timing.
3. **Scenes and pages**: Vitest on drawn attributes; Playwright full stack. *Catches* wrong
   track, wrong grid, wiring. *Misses* nothing scientific (no science here; seams of 2.1-2.3).

## Slices (test-first with `tdd`)
Common commands (from the root): `scripts/run_logged.sh lint 'cd frontend && npm run lint &&
npm run format:check && npm run typecheck'`. "No backend change" means `git diff --stat HEAD --
backend frontend/src/lib/api` is empty. Known red: none (`docs/HANDOFF.md`).

### Slice 1: the timeline module (risky: decides what the picture claims; `test-writer-risky`, `builder-risky`, 1 `reviewer`)
D3, D5, D6, D9, D11's transform; pure TypeScript, no React, no DOM.
**Acceptance.**
- **Test files:** new `frontend/src/lib/animation/timeline.test.ts`.
- **Commands:** `cd frontend && npx vitest run src/lib/animation/timeline.test.ts`; the lint
  command above.
- **Checks:** (1) On t = [0, 0.1, 0.3, 1], `sampleIndexAt` returns i at τ = tᵢ, i at any τ in
  [tᵢ, tᵢ₊₁), 0 for τ < 0 and 3 for τ ≥ 1, and is non-decreasing over 1000 seeded random τ?
  (2) `clockAt` gives τ₀ + r·Δwall exactly for integer-valued inputs, equals t_end (===) past
  the end, and re-anchoring leaves τ continuous? (3) `defaultRate` gives 1 for durations 2 and
  20, and the listed rate nearest 8 s otherwise (cases 0.05 s, 100 s, 1e4 s worked by hand in
  the test)? (4) `fitTransform` maps the bounds' corners to the box's corners (within 1e-12
  relative, the double rounding of one multiply-add) and with `equal` uses one scale on both
  axes; `samplesPerPeriod(400, 100)` < 8 triggers the warning, `(400, 10)` does not?

### Slice 2: the player component (routine: `test-writer`, `builder`)
D6-D8, D10; `components/animation/AnimationPlayer.tsx` with an injected clock and media query.
**Acceptance.**
- **Test files:** new `frontend/src/components/animation/AnimationPlayer.test.tsx`.
- **Commands:** `cd frontend && npx vitest run src/components/animation/AnimationPlayer.test.tsx`;
  the lint command.
- **Checks:** (1) Play advances the shown sample with the fake clock and stops at the last
  sample with Play's label back to "Play"? (2) Arrow keys, Home and End on the slider select
  samples i ± 1, 0 and N − 1, and the readout and `aria-valuetext` name that sample's time?
  (3) Under reduced motion Play is disabled with its note, and Step forward still moves one
  sample? (4) Changing the rate mid-play keeps τ continuous and the rate label reads "real time
  (approximate)" only at 1×? (5) Nothing plays before the user presses Play?

### Slice 3: scenes and the three pages (routine: `test-writer`, `builder`)
D1, D9, D11, D12; `ProjectileScene.tsx`, `OscillatorScene.tsx`; wiring in `ProjectileLab`,
`QuadraticDragLab`, `OscillatorLab`.
**Acceptance.**
- **Test files:** new `frontend/src/components/animation/scenes.test.tsx`, new
  `frontend/e2e/animation.spec.ts`; updated `ProjectileLab.test.tsx`, `QuadraticDragLab.test.tsx`,
  `OscillatorLab.test.tsx` (the player is present after a run).
- **Commands:** `cd frontend && npx vitest run src/components/animation
  src/components/ProjectileLab.test.tsx src/components/QuadraticDragLab.test.tsx
  src/components/OscillatorLab.test.tsx`; `cd frontend && CI=1 npx playwright test
  e2e/animation.spec.ts`; "No backend change" (empty diff).
- **Checks:** (1) On each page, after Run, End on the slider shows t equal to the series' last
  time (projectiles: the Results "Flight time" to its displayed figures) and the marker at the
  last sample's coordinates from the response? (2) Quadratic page: past the drag landing the
  drag marker holds labelled "landed" while the vacuum ghost moves, each on its own grid?
  (3) The x-y scene's scale is equal on both axes, and the oscillator run with 400 samples over
  100 cycles shows the D9 warning? (4) With `reducedMotion: "reduce"` Play is disabled on all
  three pages? (5) The backend diff is empty?

### Slice 4: docs, guide, brief and close-out (routine: `builder`)
`SCIENTIFIC_VALIDATION.md` (new section "Animation (roadmap 2.6)": proved by construction that
every drawn position is a series sample, tested invariants, observed frame timing, D9 threshold a
display choice); `ARCHITECTURE.md` decision 23; `README.md` (pages gain an animation);
`ROADMAP.md` row 2.6 ✅ with this plan's path and the Phase 2 heading ✅ only if every row is ✅;
`docs/LEARNING_GUIDE.md` Part 23 (samples versus motion, sample-and-hold, the anchored clock,
aliasing and the stroboscope, equal aspect, reduced motion; about 250 lines, checkpoints and
exercises without solutions); `docs/briefs/2.6.md`; `docs/HANDOFF.md`; this plan's status.
**Acceptance.**
- **Files:** those listed, plus `docs/INDEX.md` (regenerated).
- **Commands:** `scripts/run_logged.sh s4-docs 'python3 scripts/check_excerpts.py && python3
  scripts/doc_index.py --check'`; `scripts/run_logged.sh e2e 'scripts/check.sh --e2e'`.
- **Checks:** (1) Excerpt and index checks pass? (2) SV labels each claim proved, tested or
  observed, and says no interpolated frame is drawn? (3) ROADMAP changes only row 2.6 (and the
  Phase 2 heading if complete); ARCHITECTURE decision 23 records D3, D4, D6? (4) Part 23 and
  the brief exist at about the stated length with every claim labelled? (5)
  `scripts/check.sh --e2e` passes in full?

## Risks
- **Flaky e2e on timing**: checks use End/Home and step buttons, never "wait n ms and expect
  position"; the one Play test only asserts the index increased and then stopped at N − 1 (at a
  high rate).
- **Re-render cost** at 60 fps on a slow machine: state changes only when the index changes;
  measured in slice 3 if a test is slow, not assumed.
- **Strobing** on undersampled oscillator runs is warned (D9), not fixed; the static chart has
  the same limitation today (recorded, not changed).
- **Two-labs wording** (D4): a reviewer may read it strictly.
- **Unverified:** browser frame timing, the 8-samples readability threshold (display choices).

## Out of scope / Not done
- A denser or user-set `n_samples`, any dense-output or interpolation endpoint (D2b, D2c).
- Interpolated frames (D3b), velocity or force arrows, energy bars synced to the frame, a
  cursor on the Plotly charts, the reference-run overlay in the animation, video or GIF export.
- Animating the integrator studies, sweeps, Solow or Quant runs; a cross-lab visualisation
  layer (D4c).
- Collisions and orbits scenes: Phase 4 (they reuse the N-track player); Track A's A2 strip
  stays its own (A2 D11).

## Genuine stops found
None, with one flag. Checked: no new dependency (`frontend/package.json`); no backend, schema,
stored-run or API-contract change (D2); no roadmap scope or order change; Track A untouched; no
guard-rail file touched. **Flag (D4):** the "two labs" rule versus a Physics-internal player
used by three pages; the reviewer decides whether it needs the author.
