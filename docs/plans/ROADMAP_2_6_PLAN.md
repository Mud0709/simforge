# Roadmap 2.6 plan: Animation

Status: **slices 1-4 built (slice 4 uncommitted when written); plan amended after its review;
the whole-step review and the full check are still to run** (2026-11-28; written without the author, who authorised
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
  risky); (c) a request field for `n_samples` on the forms. (a) suffices because frames only
  ever select samples: when the model time advanced per frame (r/f_frame) exceeds the sample
  spacing, frames **skip** samples (each shown frame is still a computed sample); they never
  invent one. An 8 s playback of 400 samples has about 480 frames at a nominal 60 Hz, so it can
  show roughly every sample; a 2 s real-time flight has about 120 frames and skips about 2 of
  every 3 (observed figures, nominal frame rate). (c) changes stored inputs and every form: Not
  done, an open note for the author (see "Open notes for the author").
- **D3. Frames between samples.** (a) **sample-and-hold: the frame shows sample i, the largest
  i with tᵢ ≤ τ, found by binary search, labelled "sample i of N (numerical, solver dense
  output)"**; (b) linear interpolation in the browser, labelled; (c) cubic/Hermite (needs
  velocities the projectile series lack in x/y components). (a) never draws a position the API
  did not compute, so nothing interpolated can be mistaken for exact. Frames may skip samples
  at high rates or short runs (D2); skipping hides detail, it never misstates a position, and
  D9 warns when it hides the motion itself. (b) is honest only with a label on every frame and
  adds an error no check measures.
- **D4. Shared code and the two-labs rule.** (a) **a Physics-lab component set
  (`lib/animation/timeline.ts`, `components/animation/AnimationPlayer.tsx`, two scenes) used by
  three pages of two model families**; (b) one copy per page; (c) a cross-lab "visualisation
  layer". `CLAUDE.md` asks for "real models from at least two labs" before a shared abstraction;
  as in 2.5's D1 (`numerics/sweep.py`), this plan reads lab-internal sharing as outside that
  rule, and Phase 4 collisions and orbits are the planned next users. (c) would be
  speculative. **Flag for the reviewer**, same as 2.5's; if it disagrees, a stop for the author.
- **D5. Playback rate.** (a) **a fixed 1-2-5 list r ∈ {1e-5, 2e-5, 5e-5, ..., 1, 2, 5, ...,
  1e5}× (model seconds per wall second); default 1× ("real time") when the run lasts 2-20 s,
  else the listed r nearest in log scale to duration/8 s (minimising |log r − log(D/8)|; a tie
  takes the slower rate); when even the end of the list leaves a playback outside 4-16 s
  (D/8 beyond the list's reach), the end rate is used and the label says so ("fastest
  available rate: plays in … s" / "slowest available rate: plays in … s")**; (b) "fit to 8 s" always; (c) real time only. (a) keeps the projectile's default
  flight in real time (a teaching point) and plays every oscillator duration up to the schema's 1e6 s (`oscillator/schemas.py:70`)
  in about 5-13 s (a 1-2-5 step is at most a factor 2.5, so log-nearest is within √2.5); the label always states r. "Real time"
  is labelled approximate (observed: frame timing). Worked cases (for Slice 1): 0.05 s → 0.005×;
  100 s → 10×; 1e4 s → 1000×; 1e6 s → 1e5× (plays 10 s); 1e-3 s → 1e-4× (plays 10 s); a
  synthetic 1e9 s → 1e5×, labelled "fastest available rate: plays in 10000 s".
- **D6. Clock.** (a) **anchored: on Play store (wall₀, τ₀); each frame τ = min(τ₀ + r(now −
  wall₀), t_end); a rate change or scrub re-anchors; at t_end it stops (no loop)**; (b) summed
  per-frame Δt. (a) has no drift and hits t_end exactly. A hidden tab jumps forward on return,
  which is true model time. Play at the end restarts from 0.
- **D7. Scrubbing and keyboard.** (a) **a native range input over the master track's sample
  index 0..N_m−1 (D11's master timeline; arrows
  ±1 sample, PageUp/Down ±10%, Home/End built in) with `aria-valuetext` "t = … s, sample i of
  N", plus native Play/Pause, Step back, Step forward and a rate `<select>`**; (b) custom key
  handlers. (a) is accessible without new code; no global shortcuts (they clash with forms).
  The readout is `aria-live="polite"` only while paused (no per-frame announcements).
  *Amendment (review fix): built as a keydown handler on the range input (arrows ±1, PageUp/Down
  ±10%, Home/End) with `preventDefault`, not native keys alone, so jsdom can test them; the
  `preventDefault` stops the native range step doubling the key. Checked in Playwright
  (ArrowRight from sample 1 reads "sample 2 of N").*
- **D8. Reduced motion.** (a) **under `prefers-reduced-motion: reduce`, Play is disabled with a
  visible note; slider and step buttons still move frame by frame; the full path is drawn**;
  (b) Play allowed but stepped coarsely; (c) ignore. (a) follows WCAG 2.3.3 (motion from
  interaction can be turned off) without losing the content: every sample stays reachable.
  Never autoplay for anyone. The query is read through `matchMedia` and its change event.
- **D9. Under-resolved motion.** (a) **warn when the oscillator's displayed samples per period
  S = min((N − 1)/cycles, f_frame·T/r) < 8, with T = duration/cycles (= 2π/max(ω₀, ω), the
  response's `cycles`, `oscillator/schemas.py:205`), r the current rate and f_frame = 60 Hz,
  labelled "an assumed nominal frame rate"; recomputed on every rate change; the text says
  which limit binds and what to change (shorter duration for the series term, a slower rate
  for the frame term)**; (b) refuse to animate; (c) nothing. The first term is what the series
  holds; the second is what the screen can show at rate r (frames skip samples, D2). 8 is a
  display choice (labelled so), not a theorem: above 2 per period avoids aliasing in
  principle, 8 keeps sample-and-hold motion readable. Example: duration 20 s, ω₀ = 2π, F₀ = 0
  (20 cycles, T = 1 s): series term 399/20 ≈ 20; at 1× the frame term is 60, no warning; at
  100× it is 0.6, warning. For an overdamped run T is the 2π/ω₀ time scale, so the warning is
  conservative there (labelled). The projectile has no period, so no warning there.
- **D10. Rendering.** (a) **SVG (positions as attributes, testable in jsdom, `<title>` for
  screen readers); React state holds only the index, updated when it changes**; (b) canvas
  (faster, opaque to tests and assistive tech); (c) Plotly frames (heavy per frame, its own
  clock). A few hundred points need no canvas.
- **D11. Scenes.** Projectile: **equal scales**, ground at y = 0, the full computed path faint,
  the moving marker solid ("numerical"), a hollow ghost on the reference track (linear: "exact
  position at the numerical grid's times", from `x_analytical`/`y_analytical`, so at the last
  sample the ghost need not be at y = 0; quadratic: "vacuum, exact", on its own grid
  `vacuum_t`). Oscillator: a horizontal track, wall, a
  **schematic** spring (labelled: "spring drawn schematically; position to scale"), equilibrium
  mark at x = 0, marker at x (numerical) and ghost at x_exact; scale from max |x| of both tracks.
  The player takes **N tracks, each with its own t array** (what Phase 4's bodies need).
  **Master timeline:** (a) **the master track is the one with the largest t_end (a tie takes
  the first listed, the numerical track); the slider runs over its sample index and τ is its
  sample time; every track, the master included, is placed by its own `sampleIndexAt(tₖ, τ)`;
  a track whose t_end < τ holds its last sample, labelled "landed" (projectile) or "ended"
  (other scenes)**; (b) the union of all grids (every scrub position a sample of some track;
  more code, uneven slider steps). (a) keeps every drawn position a sample of its own track and
  the slider uniform on uniform grids. On the quadratic page the master is the vacuum track
  (it lasts longer), so End shows t = vacuum flight time with the drag body "landed".
  **Markers carry `data-x`/`data-y` (model units, m, the series number written with
  `String(value)`, which round-trips a double exactly) and `data-sample`; tests compare those
  attributes exactly, never pixels.**
  Alternative to N tracks: one body only (simpler; loses the exact-versus-numerical point).
- **D12. Where it appears.** (a) **below the charts in the `visualisation` region, after a
  run; nothing stored, no CSV, no reference-run overlay**; (b) a separate route. (a) keeps one
  page per model; the 1.6 wiring (`frontend/CLAUDE.md`) does not apply (no new model or field).

## Seams (where tests attach; what each catches and misses)
1. **Timeline** (`lib/animation/timeline.ts`): `sampleIndexAt(t, τ)`, `clockAt(anchor, now)`,
   `defaultRate(duration)`, `masterTimeline(tracks)`, `displayedSamplesPerPeriod(n, cycles, T,
   r, f_frame)`, `fitTransform(bounds, box, equal)`.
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
D3, D5, D6, D9, D11's master timeline and transform; pure TypeScript, no React, no DOM.
**Acceptance.**
- **Test files:** new `frontend/src/lib/animation/timeline.test.ts`.
- **Commands:** `cd frontend && npx vitest run src/lib/animation/timeline.test.ts`; the lint
  command above.
- **Checks:** (1) On t = [0, 0.1, 0.3, 1], `sampleIndexAt` returns i at τ = tᵢ, i at any τ in
  [tᵢ, tᵢ₊₁), 0 for τ < 0 and 3 for τ ≥ 1, and is non-decreasing over 1000 seeded random τ?
  (2) `clockAt` gives τ₀ + r·Δwall exactly for integer-valued inputs, equals t_end (===) past
  the end, and re-anchoring leaves τ continuous? (3) `defaultRate` gives 1 for durations 2 and
  20 and the D5 worked cases (0.05 s → 0.005, 100 s → 10, 1e4 s → 1000, 1e6 s → 1e5,
  1e-3 s → 1e-4, each unlabelled; 1e9 s → 1e5 with the "fastest available rate" label), all
  worked by hand in the test? (4) `masterTimeline` picks the longest track (tie: the first),
  and on tracks t = [0, 1, 2] and [0, 0.5, 1, 1.5, 2, 2.5, 3] at τ = 3 places the short one at
  its last sample flagged ended; `fitTransform` maps the bounds' corners to the box's corners
  (within 1e-12 relative, the double rounding of one multiply-add) and with `equal` uses one
  scale on both axes? (5) `displayedSamplesPerPeriod(N = 400, cycles = 20, T = 1 s, r, 60 Hz)`
  is 19.95 at r = 1 (no warning, series term binds) and 0.6 at r = 100 (warning, frame term
  binds), and (400, 100 cycles, T = 0.2 s, r = 1) warns on the series term (3.99)?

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
  sample? (4) Changing the rate mid-play keeps τ continuous, the rate label reads "real time
  (approximate)" only at 1×, and the D9 warning appears when the rate is raised from 1× to 100×
  on the D9 example (20 s, 20 cycles) and disappears when set back? (5) Nothing plays before
  the user presses Play, and the readout has `aria-live="polite"` while paused and
  `aria-live="off"` while playing?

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
- **Checks:** (1) After Run and End on the slider, the readout shows t = max t_end over the
  tracks, and each marker's `data-x`/`data-y` equal (===, as numbers) its track's last sample in
  the response: **linear page** t = `series.t[-1]`, compared with the Validation table "Analytical vs numerical", row
  "Flight time", column "Numerical" (`ProjectileResults.tsx:143-170`, to its displayed figures), markers at `x/y_numerical[-1]` and `x/y_analytical[-1]`; **quadratic page**
  t = `series.vacuum_t[-1]`, compared with the Results table "With and without drag", row
  "Flight time", column "No drag (exact)" (`QuadraticDragResults.tsx:22,208`), the drag marker
  at `series.x[-1]`, `series.y[-1]` labelled "landed" (its time `series.t[-1]` matching the
  Results row "Flight time (numerical)", `:178`; the exact-vertical "Flight time" row at `:29`
  is not used); **oscillator page** t = `series.t[-1]` equal to the typed Duration, markers at
  `x[-1]` and `x_exact[-1]`? (2) Quadratic page: at a slider position between the drag landing
  and the end, the drag marker holds its last sample while the vacuum ghost is at
  `vacuum_x/y[i]` for that position? (3) The x-y scene uses one scale on both axes? (4)
  Oscillator page, the D9 example (ω₀ = 2π, F₀ = 0, duration 20 s): no warning at 1×, the
  warning at 100×; with `reducedMotion: "reduce"` Play is disabled on all three pages? (5) The
  backend diff is empty?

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

## Open notes for the author (not blocking)
- **`n_samples` on the forms** (D2c): the series default to 400 samples and the forms cannot
  change it, so a long oscillator run (up to 500 cycles) is under-resolved in the chart and the
  animation alike; D9 warns, it does not fix. Adding the field changes stored inputs and every
  form: your call, for a later step.
- **The two-labs reading** (D4): this plan, like 2.5's D1, treats sharing inside one lab (here a
  Physics player used by three pages) as outside the "real models from at least two labs" rule.
  If you read the rule strictly, the player stays local to each page until Phase 4.

## Genuine stops found
None, with one flag. Checked: no new dependency (`frontend/package.json`); no backend, schema,
stored-run or API-contract change (D2); no roadmap scope or order change; Track A untouched; no
guard-rail file touched. **Flag (D4):** the "two labs" rule versus a Physics-internal player
used by three pages; the reviewer decides whether it needs the author.
