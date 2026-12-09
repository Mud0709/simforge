# Roadmap 4.4 plan: long-run integrator comparison (`physics.orbits.integrators`)

Status: **plan, awaiting review** (2026-12-09). Phase plan: `docs/plans/ROADMAP_4_PHASE_PLAN.md`; the exact reference is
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
  conserved by Euler (ΔL = h² v×a per step); (3) the circular-orbit case where Euler's energy
  growth per step is exactly (1 + θ²) with θ = h·n (closed form R2); (4) convergence slopes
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

**D7. Divergence and singularity.** `integrate_fixed` stops a run at |y| > 10¹⁰⁰; add a local
guard: stop when r < 10⁻³·r_periapsis_exact (a close encounter) and report
`stopped: "close_encounter"` with the last good orbit. A run that stops is shown, not hidden.

**D8. Caps.** Steps per (method, N_o) ≤ 100,000 (orbits × N_o); total ≤ 800,000 steps per request
(4 methods × 4 values); node-level series are decimated to the orbit ends plus ≤ 400 envelope
points (`energy_envelope`). A request over a cap is refused with what to change. Alternative:
silent truncation, rejected (never present partial work as complete).

**D9. Per-run checks (model.py), each labelled proved / tested / observed.** IC1: reference
self-check, the exact state at t = 0 equals the input and its energy matches (exact reference
sanity, tolerance 10⁻¹⁰ relative). IC2: L drift of symplectic Euler and velocity Verlet ≤ 10⁴·ε
per step accumulated (the proof R1; roundoff scale, justified below). IC3: Euler's measured
energy gain per step equals (R2) on e = 0 (only reported if e = 0). IC4: every node's reported
error is ≥ 0 and finite. IC5: the reference nodes agree with two independent evaluations
(state at t, and t + T gives the same state within 10⁻⁹·|r|·max(1, orbits)).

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
**R2. Euler:** L₁ = (q + h v)×(v + h a) = L₀ + h² v×a; E on the circular orbit (|q| = a₀, v ⊥ q,
|v| = n a₀, a = −n² q): E₁ − … = the squared-speed gain: |v₁|² = |v|²(1 + h² n²) and
|q₁|² = |q|²(1 + h² n²), so after one step E (θ = n h) satisfies
E₁ = ½|v|²(1+θ²) − μ/(|q|√(1+θ²)). Tests compare the per-step gain with this form to 10⁻¹².
**R3. Exact reference:** Kepler's equation (4.3), tolerance 10⁻¹² relative for the position at the
orbit counts allowed (its own validation), no use of the integrators.
**R4. Cited, not proved (labelled):** a symplectic method of order p is the exact flow of a
modified Hamiltonian H̃ = H + h^p H_p + …, so E oscillates within O(h^p) for exponentially long
(Hairer, Lubich, Wanner, *Geometric Numerical Integration*, ch. IX); RK4 has secular energy drift
growing like t; Euler's energy and radius grow like t on the circular orbit.

## Tolerances
Reference vs the independent fraction check: 10⁻¹² relative (4.3). L drift: ≤ 10²·ε·√(N) per
step accumulated (rounding grows like a random walk; ε = 2.2×10⁻¹⁶). Slope fit: expected-order
tolerance ±0.25 on the log-log slope of the short convergence test (observed; justified by the
fit's finite range, 5 values of h over a factor of 16); long-run slopes are reported, not
asserted. Replay tolerances as 4.3 (relative 10⁻⁹).

## Slices (test-first with `tdd`)
### Slice 1: core, model, schemas, presets, checks (risky: scientific core; `test-writer` with `model: opus`, `builder` with `model: opus`, 1 `reviewer` later)
New files in `backend/src/simforge/physics/orbits/`: `integrator_study.py` (pure: run one
(method, N_o) over n orbits, returns node series and invariant errors), `integrator_schemas.py`,
`integrator_model.py` (`MODEL_INFO`, `UNITS`, `ASSUMPTIONS`, `run()`, checks IC1-IC5); the
`invariant_error` function and its tests in `numerics/workbench.py`.
**Acceptance.** `cd backend && uv run pytest tests/physics/test_orbits_integrator_study.py tests/physics/test_orbits_integrator_schemas.py tests/numerics/test_invariant_error.py -q`
1. R1 holds: for e ∈ {0, 0.5, 0.9} and 20 orbits, symplectic Euler and Verlet keep L within the
   rounding bound; Euler's ΔL per step equals h²(v×a) to 10⁻¹².
2. R2: on e = 0, Euler's energy after one step equals the closed form to 10⁻¹².
3. At 50 steps per orbit, over 100 orbits (e = 0.5), the measured energy-error range of velocity
   Verlet is smaller than Euler's by a factor ≥ 10³ and RK4's final energy error is smaller than
   Verlet's at 200 steps per orbit but its growth slope (fitted) is positive (> 0.5).
4. Short-orbit convergence (one orbit, e = 0.3, N_o ∈ {64…1024}): fitted position-error slopes
   within 0.25 of {1, 4, 1, 2} for Euler, RK4, symplectic Euler, Verlet.
5. Refusals: e > 0.9, unbound, steps_per_orbit < 8 or > 20,000, orbits > 200, over the step cap,
   non-finite; each names what to change.
6. Mutants fail: Verlet with a₁ evaluated at the old q; symplectic Euler drift-then-kick; the L
   expression with the wrong sign; the along-track direction taken from the integrated (not the
   exact) velocity; fit on natural log without conversion.

### Slice 2: API, registry, golden, contract (risky: inputs and limits; `test-writer`, main session builds, `/security-review`)
`api/routes/orbit_integrators.py`: `POST /api/v1/physics/orbits/integrators/simulate`, `GET .../info`,
`GET .../presets`; `ModelEntry`, registry, `outputs.py`, a golden case appended and pinned
(`uv run python -m tests.api.pin_golden_runs`).
**Acceptance.** `cd backend && uv run pytest tests/api/test_orbit_integrators_api.py tests/api/test_registry.py tests/api/test_golden_digests.py -q`, then `make api-types && git diff --exit-code frontend/src/lib/api` (commit regenerated files first).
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
(to be filled after the reviewers)
