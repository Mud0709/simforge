# Roadmap 4.4 plan: long-run integrator comparison (`physics.orbits.integrators`)

Status: **plan, reviewed** (2026-12-09; 3 reviewers, must-fix applied, see Review record). Phase plan: `docs/plans/ROADMAP_4_PHASE_PLAN.md`; the exact reference is
4.3 (`docs/plans/ROADMAP_4_3_PLAN.md`); the driver is 2.4 (`docs/plans/ROADMAP_2_4_PLAN.md`). It touches the
scientific core and inputs and limits, so it gets 3 reviewers before any slice is built.

## Scope
Euler, RK4, symplectic Euler and velocity Verlet, on the Kepler problem r'' = −μ r/|r|³ (relative
motion, SI), run for many orbits with the 2.4 fixed-step driver and compared with the **exact**
orbit of 4.3 at every node. Per run: position error split into along-track (phase) and radial
parts, energy error, angular-momentum error and the eccentricity-vector (LRL) error with the
apsidal precession it shows, each against orbit count, plus fitted growth rates. A new page
`/physics/orbits/integrators`. IB Physics link: why a satellite simulation that "looks right" for
one orbit can be wrong after a thousand.
**Out:** adaptive steppers (RK45, DOP853), regularisation (Kustaanheimo-Stiefel), higher-order
symplectic methods (Yoshida), unbound orbits, e > 0.9, more than two bodies, relativity, and any
change to the 2.4 oscillator and projectile studies.

## Before deciding
- **A professional** (computational physicist) would not judge a long orbit run by the end-point
  error alone. They watch the conserved quantities (E, L, the LRL vector) and split the position
  error into phase and shape errors; they know symplectic methods keep E bounded but still lose
  phase linearly, and that on an eccentric orbit a fixed step is the real weakness (adaptive or
  regularised steps are the answer, out of scope here and named on the page).
- **Raw material:** the exact orbit from 4.3 (`orbits.two_body.state_at`, Kepler's equation) is the
  reference at every node; the 2.4 steppers (`numerics/fixed_step.py`, `symplectic_euler`,
  `velocity_verlet` take an acceleration q'' = a(t, q)); the 4.3 element and preset code.
- **Methods:** `integrate_fixed` with each stepper and steps-per-orbit N_o ∈ user list, h = T/N_o;
  the 4.3 reference sampled at node times t_n = n h (no interpolation).
- **What proves it right, other than Claude saying so:** (1) exact reference from Kepler's
  equation, never the integrators' own output; (2) two proved identities, L is conserved **exactly
  by algebra** in symplectic Euler and velocity Verlet (derivations in R1), and is **not**
  conserved by Euler (ΔL = h² v×a per step); (3) the circular-orbit case where Euler's first step multiplies |q|² and |v|² by exactly
  (1 + θ²), θ = h·n (closed form R2); (4) convergence slopes
  measured against the theoretical orders 1, 4, 1, 2 on a short, mild orbit (observed, fitted);
  (5) long-run behaviour stated as **observed** (bounded versus secular), not proved: backward
  error analysis (Hairer, Lubich and Wanner) is cited, not re-proved.

## Decisions
**D1. Equations and state.** Relative motion: y = (x, y, vx, vy), a(q) = −μ q/|q|³, μ = G(m₁+m₂)
from 4.3's `elements`. Euler and RK4 use the RHS f(t, y) = (v, a(q)); the two symplectic methods
use `symplectic_euler(accel)` / `velocity_verlet(accel)` from 2.4. Alternative: integrate both
bodies. Rejected: the relative problem is the same physics with half the unknowns and matches the
4.3 reference. Reverse: add the pair later behind the same driver.

**D2. Inputs.** Same orbit fields as 4.3 (m₁, m₂, x₀, y₀, vx₀, vy₀), plus `orbits` (1-200),
`steps_per_orbit` list (each 8-20,000, up to 4 values), `methods` (subset of four, default all).
Alternative: a time step in seconds. Rejected: steps per orbit is dimensionless and comparable
across presets; the step used is h = T/N_o (reported). Reverse: accept dt behind a flag.

**D3. Eccentricity cap e ≤ 0.9.** Fixed steps cannot resolve periapsis at e = 0.99 (4.3's cap) with
the allowed counts. Alternative: keep 0.99 and let Euler diverge. Rejected: runs would say little,
and r → 0 invites the singularity. Reverse: raise `MAX_E` once adaptive steps exist. Unbound states
refused with the 4.3 message.

**D4. Reference at nodes.** Error at node n is |r_n − r_exact(t_n)|, resolved along the exact
velocity direction (along-track, signed) and perpendicular (radial-ish, signed). Alternative:
polar angle and radius. Rejected: more branches near r small. Also reported: phase error as
angle `atan2(cross, dot)` between the integrated and exact position vectors (rad), an
independent view of the same error.

**D5. Invariants.** E = ½|v|² − μ/r, L = x vy − y vx, LRL e⃗ = (v×L)/μ − r̂ (z-component form in
2-D), each as relative drift against its t = 0 value (E and L scaled by |E₀|, |L₀|; e⃗ by 1, as an
absolute vector difference, since e may be 0). Series come from a new **workbench function**
`invariant_error(t, values, scale)` returning the relative series (4.3's plan named it as 4.4's):
generic, used by this model only now; promoted only if a second lab uses it (CLAUDE.md rule).

**D6. Growth classification, labelled observed.** For each method and N_o, over the nodes at orbit
ends, fit log₁₀ error against log₁₀ orbit count by least squares (slope s, R²). The page shows "grows
like t^s" with the slope and the label **observed (fitted)**; it never says "bounded" as a theorem.
The energy statement for symplectic methods says "stays bounded in these runs", citing HLW.

**D7. Early stop: escape, close encounter, divergence.** `integrate_fixed` has no stop hook and the
shared driver is not changed. The study wraps each stepper (a thin closure) that raises a private
`_Stop(reason)` caught by the study, which keeps the nodes so far. Stops: **escape** when the
integrated E ≥ 0 (the orbit is no longer bound: the dominant failure at large steps, e.g. e = 0.9
with ≤ 50 steps per orbit); **close_encounter** when r < 10⁻³·r_p (exact periapsis distance),
checked at every step by the wrapper (not only at nodes); **diverged** from the driver's 10¹⁰⁰
threshold. A stopped run is shown with `stopped` and the last full orbit reached; the L/E checks
apply only up to the stop. Reverse: drop the wrapper and let runs go on.

**D8. Caps.** Steps per (method, N_o) ≤ 100,000 (orbits × N_o); total ≤ 800,000 steps per request
(summed over the chosen methods and N_o values; at most 16 runs, so the cap binds before the
per-run one; measured 6-21 µs per step, so the worst request is about 10 s: recorded, and refused
above the API's time budget if slice 2 measures worse); node-level series are decimated to the orbit ends plus ≤ 400 envelope
points (`energy_envelope`). A request over a cap is refused with what to change. Alternative:
silent truncation, rejected (never present partial work as complete).

**D9. Per-run checks (model.py), five, each labelled proved / tested / observed.** IC1: exact state
at t = 0 equals the input, energy within 10⁻¹⁰ relative (tested). IC2: L drift of symplectic Euler
and velocity Verlet ≤ 10²·ε·√n_steps·κ with κ = 1 (R1, proved; rounding as a random walk) evaluated
only while the run has not stopped, and only reported as a pass/fail, never hidden when it fails
(a failure on a stopped-by-escape run is expected and flagged). IC3: Euler's first-step growth of
|q|² equals 1 + θ² to 10⁻¹² (R2; only when e = 0). IC4: every reported error is finite and ≥ 0.
IC5 (a self-consistency check of the reference, not an independent one): the exact reference one period later equals the state now within 10⁻⁹·|r|·orbits (the mean
anomaly is reduced carefully; 4.3's `reduce_mean_anomaly` handles large M, and a test at 200
orbits checks it against the same state computed from M mod 2π with `Fraction`-reduced time).

**D10. Registry, replay.** New `ModelEntry` `physics.orbits.integrators` with replay "within
tolerance" for floating fields (sin, cos, atan2 not correctly rounded, as 4.3 O9), exact for
integer counts and flags. A stored summary tampered → no 500.

**D11. Page.** `/physics/orbits/integrators`: preset picker (earth_sun, equal_binary, plus a new
`eccentric_0_7`), controls, charts: energy error vs orbit, L error vs orbit, phase error vs orbit
(log-log), a path overlay of the last orbit per method against the exact ellipse, fitted slopes
table, an "orbit gallery" animation reuses `OrbitScene` for the exact orbit only. No new scene.
Alternative: a bespoke scene. Rejected: complexity with no extra science.

## Reference formulas (independent of the code)
**R1. L is exactly conserved by symplectic Euler and velocity Verlet** (2-D, a ∥ q so q×a = 0).
Symplectic Euler: v₁ = v + h a(q), q₁ = q + h v₁; L₁ = q₁×v₁ = q×v₁ + h v₁×v₁ = q×(v + h a) = q×v = L₀.
Velocity Verlet: q₁ = q + h v + (h²/2) a₀, v₁ = v + (h/2)(a₀ + a₁); q₁×a₁ = 0, so
L₁ = q₁×v + (h/2) q₁×a₀ = q×v + (h²/2) a₀×v + (h/2)(h v×a₀) = q×v = L₀. Both exact in real
arithmetic; in floating point the error is rounding only.
**R2. Euler:** L₁ = (q + h v)×(v + h a) = L₀ + h² v×a. On the circular orbit (|q| = a₀, v ⊥ q,
|v| = n a₀, a = −n² q), **the first step only**: |v₁|² = |v|²(1 + θ²) and |q₁|² = |q|²(1 + θ²)
(θ = n h), so E₁ = ½|v|²(1+θ²) − μ/(|q|√(1+θ²)). After step 1 the orbit is no longer circular, so
this is a first-step identity, not a per-step law. Tests compare it to 10⁻¹².
**R3. Exact reference:** Kepler's equation (4.3), no use of the integrators. Its error grows with
time because M₀ + n t is rounded: about 10⁻¹² relative after one orbit and about 6×10⁻¹² at e = 0.9
over 200 orbits (measured by a reviewer), still far below any integrator error here; the page and
IC5 state the reference's allowance as 10⁻¹¹·(1 + orbits/10) relative.
**R4. Cited, not proved (labelled):** a symplectic method of order p is the exact flow of a
modified Hamiltonian H̃ = H + h^p H_p + …, so E oscillates within O(h^p) for exponentially long
(Hairer, Lubich, Wanner, *Geometric Numerical Integration*, ch. IX); RK4 has secular energy drift
growing like t; Euler's energy and radius grow like t on the circular orbit for as long as the drift is small (short-time; at fixed h the orbit then escapes, hence D7).

## Tolerances
Reference: 10⁻¹² relative (4.3's own validation) for one orbit; for 200 orbits the reduced-M
reference is checked at 10⁻⁹ (IC5). L drift, scaled by |L₀| (E gains scaled by |E₀|, so cancellation of nearby numbers does not
spoil the 10⁻¹² claims of R2 at large N_o): ≤ 10²·ε·√n_steps (one rule, used in IC2 and Slice 1;
an empirical rounding allowance, not a bound: random walk; ε = 2.2×10⁻¹⁶); reviewers measured 27-79 ε at N_o = 1000, and thousands of ε
at N_o = 8, which is why escape stops the check. Slope fit: through the workbench
`run_convergence`/`fit_order` (with its round-off floors), per-method windows: Euler N_o ∈
{1024…16384} (measured slope 0.98; at 64-1024 it is 0.67, pre-asymptotic), RK4 {128…1024} (measured 4.15; at 32-256 it is 4.43, not yet asymptotic), symplectic
Euler and Verlet {64…1024}; tolerance ±0.25 (observed). The fitted error is the maximum over all
nodes of the orbit, never the end node alone: at the exact period end symplectic Euler is
superconvergent (measured slope 2.0, not 1), as the 2.4 study already found. Long-run slopes are reported, not asserted. Replay tolerances as 4.3 (relative 10⁻⁹).

## Slices (test-first with `tdd`)
### Slice 1: core, model, schemas, presets, checks (risky: scientific core; `test-writer` with `model: opus`, `builder` with `model: opus`, 1 `reviewer` later)
New files in `backend/src/simforge/physics/orbits/`: `integrator_study.py` (pure: runs each
(method, N_o) on the 2.4 driver (`integrate_fixed` for the long run; a `Problem` for `run_convergence`
in the orders part), returns node series and invariant errors), `integrator_schemas.py`,
`integrator_model.py` (`MODEL_INFO`, `UNITS`, `ASSUMPTIONS`, `run()`, checks IC1-IC5); the
`invariant_error` function in `numerics/workbench.py`, tested in the existing
`tests/numerics/test_workbench.py`.
**Acceptance.** `cd backend && uv run pytest tests/physics/test_orbits_integrator_study.py tests/physics/test_orbits_integrator_model.py tests/physics/test_orbits_integrator_schemas.py tests/numerics/test_workbench.py -q`
1. R1: at N_o = 1000, for e ∈ {0, 0.5}, 20 orbits, symplectic Euler and Verlet keep L within
   10²·ε·√n; Euler's per-step ΔL equals h²(v×a) to 10⁻¹²; R2's first-step identity holds to 10⁻¹².
2. Long run (e = 0.5, 200 steps per orbit, 100 orbits): Verlet's max |ΔE/E₀| is at least 10²
   times smaller than Euler's last kept |ΔE/E₀| (Euler escapes near orbit 77; RK4's final error, 9×10⁻⁵,
   is smaller than Verlet's bounded 2.7×10⁻³ here, so no such claim is made for RK4); the RK4 error at its last 10 orbits
   exceeds that at its first 10 (secular growth), while Verlet's last-10 maximum is no more than
   twice its first-10 maximum (bounded; observed, tested at these values only).
3. Convergence through `run_convergence` (one orbit, e = 0.3) with the per-method windows of
   Tolerances: fitted slopes within 0.25 of {1, 4, 1, 2}.
4. Stops: e = 0.9 with 20 steps per orbit stops both symplectic methods with `escape`; a run
   started at e = 0.5, 8 steps per orbit is stopped with its reason; the model tests cover
   IC1-IC5 and the `close_encounter` wrapper (a planted orbit through r < 10⁻³ r_p).
5. Refusals: e > 0.9, unbound, steps_per_orbit < 8 or > 20,000, orbits > 200, over the step cap,
   non-finite; each names what to change.
Mutants that must fail the tests: Verlet with a₁ at the old q; symplectic Euler drift-then-kick (this
keeps L exactly, so it is caught by a one-step test against a hand-computed state, not by IC2);
L with the wrong sign; along-track direction from the integrated velocity; the escape stop removed.

### Slice 2: API, registry, golden, contract (risky: inputs and limits; `test-writer`, main session builds, `/security-review`)
`api/routes/orbit_integrators.py` (own file, since the study is a separate model; the phase plan
said a panel on `/physics/orbits`, here a page of its own; both recorded as decisions): `POST /api/v1/physics/orbits/integrators/simulate`, `GET .../info`,
`GET .../presets`; `ModelEntry`, registry, `outputs.py`, a golden case appended and pinned
(`uv run python -m tests.api.pin_golden_runs`).
**Acceptance.** `cd backend && uv run pytest tests/api/test_orbit_integrators_api.py tests/api/test_orbit_integrators_limits.py tests/api/test_replay.py tests/api/test_registry.py tests/api/test_golden_digests.py -q`, then `make api-types && git diff --exit-code frontend/src/lib/api` (commit regenerated files first).
1. Refusals with messages: unknown fields, bounds, non-finite, every cap in D8; 413 for an
   over-size body.
2. The worst valid request (the 800,000 step cap) completes; its time and size are recorded in
   `SCIENTIFIC_VALIDATION.md`.
3. A saved run replays within tolerance; a tampered stored summary gives no 500.
4. Every other golden digest is unchanged.

### Slice 3: the page (routine; `test-writer`, main session builds)
`frontend/src/app/physics/orbits/integrators/page.tsx`, `IntegratorOrbitsLab.tsx`,
`IntegratorOrbitsResults.tsx`, `src/lib/orbits/integratorFields.ts`, the 1.6 wiring (client,
models, tables, compare, pages, nav link from the orbits page, a stored-fields case).
**Acceptance.** `cd frontend && npx vitest run src/components/IntegratorOrbitsLab.test.tsx src/lib` and `CI=1 npx playwright test e2e/orbit-integrators.spec.ts e2e/stored-fields.spec.ts --trace off`.
1. The default preset shows four methods' energy-error curves on a log scale: Euler visibly grows;
   Verlet's stays flat.
2. The fitted-slope table labels each entry "observed (fitted)".
3. A stopped run (close encounter) shows its reason and the orbit reached.
4. A run reopens with its inputs; the CSV holds the node summaries.

### Slice 4: docs, guide, brief (routine: main session)
`SCIENTIFIC_VALIDATION.md`, `ARCHITECTURE.md` (decision: relative-motion study reusing the 2.4 driver
and the 4.3 exact reference; `invariant_error` in the workbench), `ROADMAP.md` 4.4 ✅, `README.md`,
Physics guide **Part 27** (~200 lines: why steps matter, symplectic methods, L and E, backward error,
what a fixed step cannot do), brief `docs/briefs/4.4.md`.
**Acceptance.** `python3 scripts/doc_index.py --check`, `python3 scripts/check_excerpts.py`, then
`scripts/run_logged.sh check 'scripts/check.sh --e2e'` green once.
1. ROADMAP shows 4.4 ✅; the validation file lists proved, cited, tested and observed items.
2. Guide Part 27 and the brief exist; excerpts match; the index is current.

## Risks
- Orbits near periapsis at e = 0.9 with 8 steps per orbit give nonsense or close encounters; the
  guard (D7) stops them and says so.
- The slope fits for long runs may be noisy (Euler's phase error is not a clean power law); they
  are labelled observed and no test asserts them beyond the stated windows.
- Replay across CPUs: tolerance, not bitwise (as 4.3).

## Not done
Adaptive and regularised steppers, higher-order symplectic methods, unbound orbits, e > 0.9, three
bodies, a second lab using `invariant_error`.

## Review record
Three reviewers, 2026-12-09. Must-fix applied: (b) the Euler slope window (measured 0.67 over
64-1024, 0.98 over 1024-16384), Acceptance 3's 10³ factor (measured about 31) replaced by
tests that hold, escape handling (D7), the L tolerance stated once (a-b-c); (c) use of
`run_convergence`, the careful mean-anomaly reduction (IC5), model and limits test files, the
wrapper for the stop hook, the 800,000 cap arithmetic, slice 1 trimmed to five checks.
Worth doing, applied: R2 is a first-step identity; the page and route differ from the phase plan
and say so. Overthinking, not done: the 10¹⁰⁰ threshold, test-file placement.
Angle (a) must-fix, applied: symplectic Euler's superconvergent period-end slope (max over all
nodes), the drift-then-kick mutant needs a one-step test, tolerances scaled by |E₀|, |L₀|, the
reference's time-growing error (R3), R4 labelled short-time, IC5 labelled self-consistency.
Build review (2026-12-09, two reviewers: slice 1 and the whole step). Must-fix, applied: growth
fits (D6) and the energy chart used orbit-end values only, which hid the symplectic band (Verlet's
energy read as t^2.0); fits now use each orbit's largest error and the chart draws the energy
envelope; the step brief's figure and guide 27.4 corrected to match. Worth doing, applied: IC3
applies up to e = 10⁻¹³ (a typed circular state rounds to e of a few ε); the D11 orbit animation
(`OrbitScene`, exact orbit only) added; guide 27.7 labels the 10⁻¹¹ reference accuracy observed;
stale test comments. Recorded, not changed: L and phase charts use linear axes (the errors are
signed, so a log axis would hide sign changes); a near-radial start gets 4.3's eccentricity
refusal (limit 0.99) before 4.4's (0.9); the CSV exports per-run maxima, not the orbit-end series.
