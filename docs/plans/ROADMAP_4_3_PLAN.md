# Roadmap 4.3 plan: two-body orbits (`physics.orbits.two_body`)

Status: **plan, reviewed** (2026-12-04; 3 reviewers, must-fix applied, see Review record). Phase plan: `docs/plans/ROADMAP_4_PHASE_PLAN.md`
(section 1(e), Q5-Q7, phase forks 4 and 5, the 4.3 row of the step table). It touches the
scientific core, inputs and limits, so it gets 3 reviewers before any build. Once merged, the
autopilot builds it (the author authorised Phase 4 from the 4.3 build on 2026-12-04).

## Scope
Two point masses moving under their mutual gravity, on a **bound** orbit (eccentricity e < 1), in
a plane. The motion is computed **exactly** at every sample time from Kepler's equation (no time
step), both bodies are drawn about their centre of mass (the barycentre), and every run reports
the energy, the angular momentum and the Laplace-Runge-Lenz (LRL) vector and checks Kepler's laws.
A new page `/physics/orbits` with a form, presets, the paths, r(t), the energy split and an
animation (`OrbitScene`). Units are SI. This is IB Physics D.1 (gravitational fields: Kepler's
third law, orbital speed and energy, escape speed) taken to elliptical orbits.
**Out:** unbound orbits (phase fork 5: the escape speed is shown as a number instead), 3-D and
inclined orbits, body radii and collisions with the surface, more than two bodies, perturbations,
the integrator comparison (4.4, which reuses this model as its exact reference).

## Decisions
- **O1. The state and the reduction.** Masses m₁, m₂ (kg), total M = m₁ + m₂, μ = GM with
  G = 6.67430 × 10⁻¹¹ m³ kg⁻¹ s⁻² (CODATA 2018). The input is the **relative state** at t = 0:
  r₀ = r₂ − r₁ (m) and v₀ = v₂ − v₁ (m/s), the position and velocity of body 2 seen from body 1
  (for the Earth and the Sun: the Earth seen from the Sun). The barycentre is at the origin and at
  rest (stated): r₁ = −(m₂/M) r, r₂ = (m₁/M) r. The relative coordinate obeys r̈ = −μ r/|r|³, a
  one-body problem (fork 1 for the input form).
- **O2. From the state to the orbit's elements** (Murray and Dermott, ch. 2; verified at build).
  With r = |r₀|, specific energy ε = ½|v₀|² − μ/r, specific angular momentum h = x v_y − y v_x
  (a signed scalar in 2-D: h > 0 is anticlockwise):
  - a = −μ/(2ε) (semi-major axis; ε < 0 for a bound orbit);
  - the eccentricity vector e⃗ = (v₀ × h)/μ − r̂₀, in 2-D e⃗ = (v_y h, −v_x h)/μ − r₀/r; e = |e⃗|;
    the argument of periapsis ω = atan2(e_y, e_x);
  - the true anomaly ν₀: rotate r₀ by −ω and mirror it by s = sign(h), so that ν₀ is the angle
    from periapsis in the direction of motion; then the starting eccentric anomaly
    **E₀ = atan2(√(1 − e²) sin ν₀, e + cos ν₀)**. E₀ is measured from the **same** ω, so the
    start is reproduced even when e is rounding noise and ω is arbitrary (science review: an
    E₀ from (r·v, 1 − r/a), computed apart from ω, put a circular start at the wrong angle,
    an error of up to 1.9 r);
  - the mean anomaly M₀ = E₀ − e sin E₀ (add 2π if negative, since atan2 returns (−π, π]), the
    mean motion n = √(μ/a³), the period T = 2π/n.
  The page shows a, e, ω, T, the periapsis and apoapsis distances a(1 ∓ e), ε, h and the escape
  speed √(2μ/r) at the start.
- **O3. Refusals** (model guards, `ModelDomainError`, each saying what to change):
  ε ≥ 0 (unbound: "the speed is at or above the escape speed √(2μ/r) = … m/s; lower it");
  e > e_max = **0.99** (fork 2: "nearly radial; give more sideways speed"); |r₀| < 1 m; a run longer
  than 1,000 periods. e_max covers every preset (Halley's comet has e ≈ 0.967) and caps the
  conditioning factor 1/(1 − e) at 100 (O5, O7). A head-on start (h = 0) has e = 1 and is refused by
  the same rule.
- **O4. Kepler's equation** M = E − e sin E for E ∈ [0, 2π), with M reduced into [0, 2π) (O6).
  **Safeguarded Newton's method:** start at E = π (Charles and Tatum 1998 prove that Newton's method
  from π converges for every e < 1 and every M; verified at build), keep a bracket [lo, hi] from the
  sign of f(E) = E − e sin E − M (f is increasing since f′ = 1 − e cos E > 0), stop when the Newton
  step is at most 4ε·max(|E|, 1) (here ε is machine epsilon, 2⁻⁵²), and replace a step that leaves
  the **closed** bracket lo ≤ E ≤ hi by bisection (numerics review: with a strict test, M = 0 at
  e ≈ 0, where Newton lands exactly on lo = 0, took 53 bisections; every preset starts at M = 0). Cap: 64 iterations (bisection alone halves a bracket of 2π to below ε·2π
  in 54). The stopping test comes **before** the bracket test: a prototype that tested the bracket
  first stalled at the last bit and took up to 58 iterations; with this order it took at most 11 over
  e ∈ {0, 0.3, 0.5, 0.9, 0.967, 0.99} and 2,001 values of M each (Observed, prototype).
  **Build change:** the stop test 4ε·max(|E|, 1) ignored that the rounding noise of f is
  amplified by 1/f′, so near periapsis at e ≥ 0.9 the iteration flipped between two neighbouring
  floats until the cap (64 iterations on a fine grid of M). The test is now
  |step| ≤ 4ε(|E| + M + 1)/(1 − e cos E), and the result is clamped into the bracket; the worst
  count on a grid of 100,000 values of M is 14 (e = 0.967).
- **O5. Positions and velocities.** In the orbit's own frame (periapsis on the +x axis):
  x′ = a(cos E − e), y′ = s·b sin E with b = a√(1 − e²) and s = sign(h) (a clockwise orbit is the
  mirror image); r = a(1 − e cos E); v′ = (√(μa)/r)(−sin E, s√(1 − e²) cos E). Then rotate by ω.
  **Cancellation-free forms** (numerics review): near periapsis cos E − e and 1 − e cos E are both
  about 1 − e, so they are computed as (1 − e) − 2 sin²(E/2) and (1 − e) + 2e sin²(E/2), and
  1 − e² as (1 − e)(1 + e), with 1 − e computed once. A prototype at e = 0.99 near periapsis gave an
  energy error of 47ε·κ with the textbook forms and 2.3ε·κ with these (Observed).
  Error: an error δM in the mean anomaly (from rounding M itself, which grows with the run, O6)
  and Newton's own rounding give |δE| ≲ c·ε·φ/(1 − e cos E), with φ = 2π(k + 1)(1 + 1.5κ) after k
  periods (O6)
  (the conditioning of Kepler's equation: a small error in M moves E most where the body is
  fastest, at periapsis); the prototype measured c ≤ 0.67 against a 50-digit reference at k = 0.
  Since |dr/dE| ≤ a, the position error is at most a·c·ε·φ/(1 − e), measured **against a** (not
  against r, which is 100 times smaller at periapsis when e = 0.99), and the velocity error is at most
  about √(μ/a)·c·ε·φ/(1 − e)². This error moves the point **along** the orbit, so it leaves the
  energy, h and e⃗ unchanged to first order: the O7 invariant checks see only the evaluation's
  rounding, while vector comparisons (R2, R7, R8) carry the φ/(1 − e) factors (a restart in R8
  recomputes n from a new state, so its phase differs by O6's error).
- **O6. Long runs.** M(t) = M₀ + n t is reduced with `math.fmod(·, 2π)`. Two errors grow with t:
  rounding n t (about ε·2πk after k periods) and the error in n itself, since a = −μ/(2ε) inherits
  the energy's κ-fold cancellation (about 1.5κε relative in n). So the phase error after k periods
  is about 2πk(1 + 1.5κ)ε: 10⁻¹² rad at 1,000 periods of a circular orbit, 2 × 10⁻⁹ rad at e = 0.99
  (numerics review; stated on the page). The 1,000-period cap is set by the sample density, not by
  this.
  `math.fmod` keeps the sign, so a negative result has 2π added before the solve.
- **O7. Per-run checks** (engineering bounds, as ratios, scaled by κ = (1 + e)/(1 − e), the
  cancellation factor of the energy at periapsis, where ½v² = κ|ε| and μ/r = (κ + 1)|ε|):
  - **KP-C1, energy:** max over samples of |½|v|² − μ/r − ε₀| / |ε₀| ≤ 16ε·κ;
  - **KP-C2, angular momentum:** max |x v_y − y v_x − h₀| / |h₀| ≤ 16ε·κ;
  - **KP-C3, LRL vector:** max |e⃗(t) − e⃗₀| ≤ 16ε·κ (absolute: e⃗ is dimensionless and ≤ 1);
  - **KP-C4, Kepler residual:** max |E − e sin E − M| ≤ 8ε·2π over every solve.
  The bounds are justified in the tests from O5's error and κ; a check that fails is a finding,
  never a loosened bound. These check the arithmetic of the exact solution, not the physics: the
  physics is checked by R1-R8 in the tests.
- **O8. Inputs** (strict schema, finite values): m₁, m₂ ∈ [1, 10³¹] kg (10³¹ kg is five solar masses;
  1 kg allows a satellite); each component of r₀ in [−10¹⁴, 10¹⁴] m (10¹⁴ m is about 670 au) with
  |r₀| ≥ 1 m; each component of v₀ in [−10⁶, 10⁶] m/s; duration in (0, 10¹⁵] s (a finite schema
  bound), with at most 1,000 periods (O3); `n_samples` ∈ [2, 2,001] on an even grid. a, T and the samples stay far inside float range
  at these bounds (largest a ≈ 10¹⁴/(1 − e_max) = 10¹⁶ m, a³ = 10⁴⁸). Presets (values cited from the
  NASA planetary fact sheets and the IAU 2015 nominal values, each **verified at build** and cited in
  the schema file; the state is built from a and e at periapsis by vis-viva, so the preset's a and e
  are its inputs):
  - **earth_sun:** M_⊙ from the IAU 2015 nominal GM_⊙ = 1.3271244 × 10²⁰ m³ s⁻² divided by G
    (about 1.98841 × 10³⁰ kg; GM is known to about 10 digits, G to about 5, so the preset keeps
    GM right), M_⊕ = 5.9722 × 10²⁴ kg, a = 1.000001 au
    (1 au = 149,597,870,700 m exactly, IAU 2012), e = 0.0167;
  - **earth_moon:** M_☾ = 7.342 × 10²² kg, a = 384,400 km, e = 0.0549;
  - **leo_satellite:** a 420,000 kg station on a circular orbit 400 km above a 6,371 km Earth,
    e = 0 (speed about 7.67 km/s, period about 92.5 min);
  - **halley:** a = 17.83 au, e = 0.967, a comet of 2.2 × 10¹⁴ kg (period about 75 years);
  - **equal_binary:** two 1-solar-mass stars, a = 1 au, e = 0.5 (both move on matching ellipses
    about the barycentre).
- **O9. Output.** The elements (O2); samples at the n even times (t, both bodies' positions, the
  relative velocity, r, the energy split ½μ_red|v|² and −Gm₁m₂/r, where μ_red = m₁m₂/M is the reduced
  mass), the times of periapsis and apoapsis passages within the run, the per-run checks, notes and
  a flag `few_samples_per_period` (fewer than 50 per period: the animation skips through the
  orbit). The stored summary: a, e, T, ε, h, the final relative state, the passage counts (ω is
  **not** stored: for a nearly circular orbit it is the angle of a rounding-noise vector). Replay
  rules, each with an absolute scale, never purely relative (`math.sin`, `math.cos` and `math.atan2`
  are not correctly rounded and can differ in the last bit between platforms, so replay is "within
  tolerance", not bitwise as in 4.1-4.2): a, T, ε and h relative 10⁻⁹; e absolute 10⁻⁹ (e of a
  circular orbit is noise near 0); final positions absolute 10⁻⁹·a, final velocities absolute
  10⁻⁹·√(μ/a) (a component can pass through 0); counts exact except that a passage within 10⁻⁹·T
  of the end may be counted or not (±1). The same rules apply in the golden test.
- **O10. Work.** Each sample costs one Kepler solve of at most 64 iterations, so the work is bounded
  by n_samples and needs no `WorkBudget` (stated; the worst request is timed and recorded). No event
  loop and no new driver: 4.4 reuses this model as its reference (phase Q5); the workbench's
  invariant-error function is 4.4's job, not this step's.
- **O11. The page** `/physics/orbits`: form with presets, results table (elements, period, periapsis,
  apoapsis, escape speed), the paths of both bodies about the barycentre (equal aspect, barycentre
  marked, periapsis and apoapsis marked), r(t), the kinetic, potential and total energy against t,
  the areal velocity against t (flat: Kepler's second law), and `OrbitScene` (SVG, equal aspect) in
  the 2.6 player. The Kepler's-third-law row shows T and 4π²a³/μ side by side with the label "this
  is how T is computed (exact by construction); the independent check is R5 in the tests", so the
  page never presents an identity as a measurement.

## Reference formulas (independent of the code; proved here or cited)
- **R1. Kepler's equation** against a 50-digit `decimal` bisection on [0, 2π] (its own Taylor-series
  sine), for e ∈ {0, 0.3, 0.5, 0.9, 0.967, 0.99} and M on a grid including M near 0 and near 2π:
  |E − E_ref| ≤ 4ε·2π/(1 − e cos E) (O5; the prototype measured at most 0.67 of that bound without
  the factor 4). The iteration count stays ≤ 16 on the same grid (≤ 11 measured).
- **R2. Periapsis, apoapsis and timing.** From a start at periapsis: r = a(1 − e) at t = 0 and
  t = T, r = a(1 + e) at t = T/2, and the relative velocity is perpendicular to r at both (r·v = 0),
  with speeds from v² = μ(1 ± e)/(a(1 ∓ e)) (vis-viva at the apsides).
- **R3. Vis-viva** v² = μ(2/r − 1/a) at every sample, for the preset orbits and random bound
  states (fixed seed).
- **R4. An independent integration.** `scipy.integrate.solve_ivp` (DOP853, already a dependency)
  on r̈ = −μr/|r|³ over one period at rtol 10⁻¹², against the exact positions: within a bound
  set from the integration's own convergence (the test halves rtol and shows the difference
  shrinks; prototype: 2.5 × 10⁻¹² of a for the Earth, 4.5 × 10⁻⁹ for Halley's comet, the hard case
  for a fixed-tolerance integrator). It shares no code with the model and checks the whole chain
  (elements, Kepler, rotation) on prograde and retrograde orbits. The bound is **Observed** (halving
  rtol shows the trend; it is not a guaranteed error bound), and the test says so.
- **R5. Kepler's third law, independently.** The integrated orbit of R4 returns to its start at
  t = T within the integration bound, for three orbits whose a differs by a factor of 10: the
  period from 2π√(a³/μ) is the time the integrator takes to close the orbit.
- **R6. Equal areas** (Kepler's second law). The area swept between samples, summed as thin
  triangles ½|r_k × r_{k+1}| on a fine grid, equals ½|h|Δt with an error that falls like (Δt)²
  (the test shows the order by halving Δt), independent of how fast the body moves.
- **R7. Limits and symmetries.** (a) The circular limit: e = 0 gives constant r and speed √(μ/r)
  to rounding, from starts at several angles θ (the start is reproduced at θ, not at angle 0);
  e = 10⁻¹² gives the same orbit within 10⁻¹¹ relative, though ω jumps (continuity where the
  elements are ill-defined). (b) Mirror symmetry: reflecting the start (y → −y, v_y →
  −v_y) reflects every sample and flips h. (c) Rotating the start by any angle rotates every
  sample. (d) The barycentre stays at the origin and the total momentum m₁v₁ + m₂v₂ is zero.
  (e) A test-mass limit: m₂ ≪ m₁ leaves body 1 essentially still (|r₁| = (m₂/M)|r|).
- **R8. The state-elements round trip.** Elements from a sample, then the state from those
  elements, returns the sample within the O5 bound; and starting a new run from any sample
  reproduces the rest of the original run (the motion does not depend on where it starts).

## Tolerances
R1 as stated (ε·2π/(1 − e cos E), with the measured constant). Invariants and scalars (R3, the
O7 checks, r at the apsides): 16ε·κ relative, valid only with O5's cancellation-free forms (a
mutant with the textbook forms must fail KP-C1 at e = 0.99). Vectors (R2's positions, R7(b)-(e), R8): positions
against a within 4ε·φ/(1 − e), velocities against √(μ/a) within 4ε·φ/(1 − e)², with φ from O5 (the science review measured 45,000ε against r, about 450ε against a, at e = 0.99 after
10 periods, inside the bound). R4-R5: the integration bound, measured by halving rtol in the test,
never by the model's own output. R6: the second-order trend, then the limit to 16ε·κ. A miss is a
finding, never a loosened tolerance.

## Slices (test-first with `tdd`)
### Slice 1: core, model, schemas, presets, checks (risky: scientific core; `test-writer` with `model: opus`, main session builds, 1 `reviewer`)
New package `backend/src/simforge/physics/orbits/`: `kepler.py` (the solver, pure), `two_body.py`
(elements and state at t, pure), `schemas.py`, `model.py` (`MODEL_INFO`, `UNITS`, `ASSUMPTIONS`,
`run()`, the checks KP-C1-C4).
**Acceptance.** `cd backend && uv run pytest tests/physics/test_orbits_kepler.py tests/physics/test_orbits_two_body.py tests/physics/test_orbits_schemas.py -q`
1. R1 holds on the stated grid, including M = 0 exactly, M = 2π − ulp, M within 10⁻¹² of 0 and
   2π, and e ∈ {0, 10⁻³⁰⁰, 0.99}; the iteration count stays ≤ 16.
2. R2-R4, R6 and R7 hold within their stated bounds on prograde and retrograde orbits.
3. R8's round trip and restart hold; KP-C1-C4 pass on every preset.
4. Refusals: an unbound state names the escape speed; e > 0.99, h = 0, |r₀| < 1 m and more than
   1,000 periods are refused with what to change.
5. Mutants fail: E₀ from (r·v, 1 − r/a) apart from ω (a circular start at θ = 1 lands at 0);
   the textbook forms of O5 (KP-C1 at e = 0.99); a strict bracket test
   (M = 0 at e = 0 exceeds 16 iterations); the start E₀ = M without the bracket (a case at e = 0.99 shown to fail first); the
   bracket test before the stopping test (the iteration bound catches it); s = sign(h) dropped (the
   retrograde case); E₀ from acos instead of atan2 (sign lost after apoapsis); b = a(1 − e²) instead of
   a√(1 − e²) (vis-viva catches it).

### Slice 2: API, registry, golden, contract (risky: inputs and limits; `test-writer`, main session builds, `/security-review`)
`backend/src/simforge/api/routes/orbits.py`: `POST /api/v1/physics/orbits/two-body/simulate`,
`GET .../two-body/info` and `GET .../two-body/presets`; a `ModelEntry` with O9's replay rules; the
registry, `outputs.py` (the model's summary fields), a golden case appended to
`tests/api/test_registry.py` and its entry in `golden_runs.json` pinned with
`uv run python -m tests.api.pin_golden_runs`.
**Acceptance.** `cd backend && uv run pytest tests/api/test_orbits_api.py tests/api/test_registry.py tests/api/test_golden_digests.py -q`, then from the root `make api-types && git diff --exit-code frontend/src/lib/api` before committing the regenerated files.
1. Refusals with a message: unknown fields, bounds and non-finite values, every O3 guard; a 413
   for an over-size body.
2. The worst valid request (2,001 samples at e = 0.99) completes; its time and response size are
   recorded in `SCIENTIFIC_VALIDATION.md`.
3. A saved run replays "within tolerance" with each summary field under exactly one rule; a
   tampered stored summary gives no 500.
4. Every other golden digest is unchanged.

### Slice 3: the page and the scene (routine; `test-writer`, main session builds)
In `frontend/`: `src/app/physics/orbits/page.tsx`, `src/components/OrbitsLab.tsx`,
`src/components/OrbitsResults.tsx`, `src/components/animation/OrbitScene.tsx`,
`src/lib/orbits/fields.ts` (built with `spec()`), and the 1.6 wiring: `src/lib/api/client.ts` (the
simulate and presets fetchers), `src/lib/api/models.ts`, `src/lib/export/tables.ts`,
`src/lib/reference/overlay.ts` (no overlay, with a comment why: the run is itself the exact
solution), `src/lib/reference/compare.ts`, `src/lib/runs/pages.ts`
(`"physics.orbits.two_body": "/physics/orbits"`), the navigation entry in `src/app/layout.tsx`, the
home card in `src/app/page.tsx`, and a case in `e2e/stored-fields.spec.ts`.
**Acceptance.** `cd frontend && npx vitest run src/components/OrbitsLab.test.tsx src/components/animation/scenes.test.tsx src/lib` and `CI=1 npx playwright test e2e/orbits.spec.ts e2e/stored-fields.spec.ts --trace off`.
1. The earth_sun preset shows a, e and T (365.25 days to 0.1 %) and an almost circular path; halley
   shows a long ellipse with the Sun near one end.
2. The equal_binary preset draws two matching ellipses about a fixed barycentre in the animation.
3. The areal-velocity chart is flat; the third-law row carries its "exact by construction" label.
4. A run reopens with its inputs; the CSV holds the samples; `few_samples_per_period` shows its
   note when it applies.

### Slice 4: docs, guide, brief (routine: main session)
`SCIENTIFIC_VALIDATION.md` (a `physics.orbits.two_body` section), `ARCHITECTURE.md` (decision 33:
exact orbits from Kepler's equation, the safeguarded solver, replay within tolerance), `ROADMAP.md`
4.3 ✅ and the Orbits capability row, `README.md`; Physics guide **Part 26** (~250 lines: the
reduction to one body, ellipses and their elements, Kepler's equation and why it has no algebraic
solution, Newton's method with a bracket, Kepler's three laws, the link to IB D.1), checkpoints and
exercises without solutions; brief `docs/briefs/4.3.md`.
**Acceptance.** `python3 scripts/doc_index.py --check`, `python3 scripts/check_excerpts.py`, then
`scripts/run_logged.sh check 'scripts/check.sh --e2e'` green once.
1. `ROADMAP.md` shows 4.3 ✅ and decision 33 is in `ARCHITECTURE.md`.
2. `SCIENTIFIC_VALIDATION.md` lists proved, cited, tested and observed items, with the worst time
   and response size.
3. Guide Part 26 and `docs/briefs/4.3.md` exist; every excerpt matches its source; the index is
   current.

## Risks
- **e → 1:** the conditioning 1/(1 − e) and the energy's cancellation κ grow; e_max = 0.99 caps them
  at 100 and 199, and every bound carries the factor.
- **Citations from memory** (Charles and Tatum's convergence result, the element formulas, the
  preset values): each is verified at build and cited where it is used; a value that cannot be
  verified is labelled so on the page.
- **Platform `libm`:** sin, cos and atan2 can differ in the last bit, so golden runs and replays use
  tolerances, not bitwise identity (O9).
- **Point masses:** a preset or a user orbit can pass through a body's real radius (a low orbit with
  a large e). The page says the bodies are points; no surface is modelled.

## Out of scope / Not done
Unbound orbits (parabolic and hyperbolic Kepler equations), 3-D, body radii, perturbations and
three bodies (Ext), the integrator comparison and the workbench's invariant-error function (4.4).

## Forks for the author (recommended option taken)
1. **Input form: the relative state vector** (r₀, v₀), with the elements as outputs, rather than
   the orbital elements (a, e, ω, M₀) as inputs. A state is what IB problems give (a radius and a
   speed), a refusal can say "too fast to stay bound", and 4.4 starts its integrators from the
   same state. Reverse: an elements form beside it (v1.1.0).
2. **e_max = 0.99** rather than 0.999: it covers Halley's comet and keeps the conditioning at 100,
   not 1,000. Reverse: raise it and widen every κ-scaled bound.
3. **Barycentre at rest at the origin**, no drift of the centre of mass (a uniform drift adds
   nothing to the physics and moves the picture off screen). Reverse: a barycentre velocity input.
4. **A new page `/physics/orbits`** and a new `OrbitScene` (phase Q7), not a view on an existing
   page.
5. **Four slices**, where the phase plan estimated 4-5: the solver and the model share slice 1.
Reverse any of these before slice 1 by editing this plan.

## Review record
Plan review (3 reviewers, 2026-12-04). The must-fix findings were applied:
- **science:** E₀ is now computed from the true anomaly measured from the same ω (the separate
  formula put a circular start at the wrong angle); vector tolerances are measured against a and
  √(μ/a) and carry the phase error, which the 16ε·κ bound did not (45,000ε against r at e = 0.99).
- **numerics:** cancellation-free forms of cos E − e, 1 − e cos E and 1 − e² (the textbook forms
  gave an energy error of 47-136ε·κ near periapsis at e = 0.99; 2.3ε·κ with these, Observed); a
  closed bracket (M = 0 at e ≈ 0 took 53 bisections); M = 0 and 2π − ulp in R1's grid.
- **scope:** the frontend file list completed (`client.ts`, `layout.tsx`, `page.tsx`, the overlay
  decision); replay rules with absolute scales, ω not stored.
Worth-doing items applied: the μ/r = (κ + 1)|ε| wording; M₀ and `fmod` sign handling; R4's bound
labelled Observed; M_⊙ from the IAU nominal GM; the phase error including n's error; a finite
duration bound; passage counts ±1 at the end; the golden re-pin command.
