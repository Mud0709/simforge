# Scientific validation

This document explains how SimForge establishes that its numbers are right, and how far that
evidence goes. It is a living document: every new model adds a section.

## Principles

1. **Independent references.** A test's expected value must come from somewhere other than the
   code under test: a textbook formula, a physical limit or invariant, a higher-precision
   evaluation, or a second, independent method.
2. **Name the approximation.** Results are labelled *exact*, *exact equation solved
   numerically to tolerance X*, or *numerical approximation*. An approximation is never
   presented as an exact solution.
3. **Tolerances are justified.** Each tolerance is derived from floating-point limits
   (`ε ≈ 2.2e-16`), the solver tolerance, or the conditioning of the problem. It is not
   chosen just because it makes the test pass.
4. **Report, don't claim.** Accuracy figures below are *observed* values from a specific
   run, with versions. They are not guarantees for other inputs.
5. **Validation is not verification of the physics (or the economics).** The tests show that
   the code solves its stated equations correctly. They cannot show that the equations
   describe reality. Model assumptions are documented separately and returned with every
   result.
6. **Proofs, tests and evidence are different things.** A *mathematical guarantee* is proved
   on paper. A *test* checks that the implementation behaves as the proof says. An
   *empirical bound* (e.g. on rounding error) held on a stated grid of inputs and is not a
   theorem. Each section says which is which.
7. **Stored runs are regression evidence only.** The run each page opens on is a stored answer from
   the same server. `tests/api/test_starting_runs.py` computes it again and compares, which shows it
   is current, not that it is right; the sections below are the evidence for that.

---

## `physics.projectile` v1.1.0: projectile motion with linear drag

**Version 1.1.0 (roadmap 2.4)** adds per-run checks, so a stored v1.0.0 record's replay is
refused (409, version changed), as for any version change; the record itself stays readable.

### Model

A point mass `m` under uniform gravity `g` with linear drag `F = −b v`. With `k = b/m`:

```
dvx/dt = −k vx          dvy/dt = −g − k vy
```

Units are SI throughout: m, s, kg, kg/s, m/s². Launch angle is in degrees at the API
boundary and in radians internally. Assumptions are listed in
`backend/src/simforge/physics/projectile/model.py` and are returned in every API response.

### Two independent solutions

| | Analytical reference | Numerical solution |
|---|---|---|
| Trajectory | Exact closed form, `x = vx0·t·ψ(kt)`, `y = h + vy0·t·ψ(kt) − g t² φ(kt)` | SciPy `solve_ivp` (RK45, DOP853 or Radau) on the ODEs |
| Landing time | Root of the exact `y(t)` by Brent's method, `rtol = 4ε`. Cross-checked against the Lambert-W closed form | Event detection on `y = 0` |
| Apex | Closed form `t = ln(1 + vy0/v_t)/k` | Event detection on `vy = 0` |
| Knows about the other? | No | Only uses `2 × T_exact` as a safety cap on integration time |

### Numerical-analysis issue handled: catastrophic cancellation

The textbook form `y = τ(vy0 + v_t)(1 − e^{−t/τ}) − v_t·t` subtracts two numbers of size
`v_t·t` (≈1e10 m when `b/m = 1e-9`) to produce a result of ≈10 m. The rounding error
(≈1e-6 m) then becomes a relative error of ≈1e-7. SimForge instead uses the
auxiliary functions

```
ψ(u) = (1 − e^{−u})/u        φ(u) = (e^{−u} − 1 + u)/u²
```

evaluated with `expm1` for `u ≥ 0.1` and a 12-term Taylor series for `u < 0.1`. This form is
accurate to within 2e-15 relative (an empirical bound: the worst error measured on dense
grids over `1e-12 ≤ u ≤ 100` was 1.6e-15), and it reduces *exactly* to the vacuum formulas
at `b = 0` (`ψ(0) = 1`, `φ(0) = ½`). That means a single code path, with no special case.
`test_stable_form_avoids_catastrophic_cancellation` demonstrates both the failure and the fix
against a 50-digit `decimal` reference.

### What is tested

All tests are in `backend/tests/physics/`.

| Check | Reference | Tolerance | Why that tolerance |
|---|---|---|---|
| `ψ`, `φ` on 2002 points from 1e-12 to 100, densely around the series switch at 0.1 | 50-digit `decimal` | rel 4e-16 (`ψ`), 2e-15 (`φ`) | Empirical: worst measured 2.2e-16 and 1.6e-15 |
| Vacuum range `v²sin2θ/g`, flight time `2v sinθ/g`, height `v²sin²θ/2g` (5 angles) | Textbook | rel 1e-13 to 1e-14 | Several ε, plus one root-find |
| Vacuum launch from height | Quadratic formula | rel 1e-14 | — |
| Complementary angles give equal range; 45° maximises range | Symmetry | rel 1e-13 | — |
| Closed form satisfies the ODEs | Central finite differences | rel 1e-8 | FD truncation (h²) and rounding (ε/h) |
| Landing time matches the Lambert-W closed form (4 cases) | Independent formula | rel 1e-12 | Lambert W is ill-conditioned near its branch point |
| Weak drag (`b = 1e-12`) → vacuum | Limit | rel 1e-10 | Physical difference is O(k·T) |
| Range decreases monotonically with `b` | Physics | strict | — |
| Long fall reaches terminal velocity `g/k` | Limit (k·T > 500) | rel 1e-12 | — |
| All 3 solvers × 3 drag values agree with the exact solution | Exact solution | position < 1e-7 m, metrics rel < 1e-9, energy < 1e-8 | Global error ≈ a modest multiple of `rtol = 1e-10` for this smooth problem |
| Error falls as `rtol` tightens (1e-4 → 1e-10) | Convergence | >1e3 × reduction | Error should track tolerance |
| Vacuum conserves mechanical energy | Invariant | 1e-12 | — |
| Drag work is non-negative and monotonic | Second law | strict | — |
| Stiff inputs sent to an explicit solver are refused | Guard | — | `k·T > 1e4` would need ≥ ~1e4 stability-limited steps |
| Shallow launches from the ground (0.001° to 1°, all 3 solvers) land at the exact time | Exact solution | rel 1e-6 | Catches a landing reported at t = 0 (a 100 % error); far above solver error |
| A vertical launch has range exactly 0 and a null relative range error | Exact (`v_x = 0`) | exact | — |

**Input limits** (`tests/api/test_physics_limits.py`): mass ≥ 1e-6 kg, initial speed
≥ 1e-3 m/s and drag rate `k = b/m ≤ 1e4 s⁻¹` (drag acting over at least 0.1 ms); integrator
steps `dt ≥ 1e-9 s`. Below these the linear-drag model is not physically meaningful and the
arithmetic could overflow or underflow (before the limits, `m = 1e-305, b = 1e6` crashed with a
division by zero). The test runs every corner of the allowed space through the API: each one
either runs (finite, and agreeing with the exact solution to rel 1e-5 wherever the motion is
much larger than the solver's 1e-10 m absolute tolerance) or is refused with a 422 that
explains why. None returns a 500. Since 2026-12-10 the simulator and the integrator study also
refuse a launch whose drag-free flight lasts under 1 µs, the quadratic-drag rule (a bug hunt
found 1e-120° from the ground giving a 500; 1e-10° from the ground, 7e-11 s, is now refused too).
Since 2026-12-22 a drag rate above 0 but below 1e-200 s⁻¹ is refused with "use 0": it changes no
digit of a result, and `g/k` overflowed for the smallest ones, so the flight time came out as 0 s
(a 500). At 1e-200 s⁻¹ the flight time equals the drag-free closed form to rel 1e-14 (tested).
The landing fit's decay mismatch `|Rᴺe^{kNh} − 1|` is computed through logarithms, because
`e^{kNh}` alone overflowed on long, heavily damped flights (10 km/s with k = 1 s⁻¹).

API tests (`backend/tests/api/`) check input validation, including `NaN` and `±Infinity`,
which Python's JSON parser accepts. They also check that errors are reported in valid JSON,
that identical inputs give bit-identical results and identical input hashes, and that saved
runs persist.

### Observed accuracy

Measured on 2026-10-14 with Python 3.12.3, NumPy 2.5.4 and SciPy 1.18.1 on linux-x86_64.
Inputs: `v0 = 20 m/s`, `θ = 45°`, `h = 3 m`, `m = 1 kg`, `g = 9.80665 m/s²`, `rtol = atol = 1e-10`.

| b (kg/s) | Method | Rel. error, flight time | Max position error (m) | Max energy residual (×E₀) | Steps |
|---|---|---|---|---|---|
| 0 | RK45 | 0 | 3.6e-15 | 1.2e-16 | 5 |
| 0 | DOP853 | 1.9e-15 | 1.1e-13 | 2.1e-15 | 4 |
| 0 | Radau | 2.9e-16 | 3.2e-14 | 1.2e-16 | 5 |
| 0.1 | RK45 | 2.2e-12 | 9.8e-11 | 2.5e-11 | 28 |
| 0.1 | DOP853 | 5.0e-13 | 2.2e-11 | 1.3e-12 | 5 |
| 0.1 | Radau | 2.0e-13 | 9.0e-12 | 2.3e-12 | 183 |
| 5 | RK45 | 2.6e-13 | 4.0e-11 | 2.2e-12 | 179 |
| 5 | DOP853 | 7.5e-14 | 3.3e-12 | 1.5e-12 | 34 |
| 5 | Radau | 3.2e-13 | 2.6e-12 | 2.8e-15 | 699 |

How to read this table:

- **Vacuum results are not a fair test of a solver.** The vacuum trajectory is a quadratic
  polynomial in `t`, and Runge-Kutta methods of order ≥ 2 integrate such solutions exactly,
  apart from rounding. The near-ε errors in the `b = 0` rows therefore say little about solver
  quality. The drag rows, whose solution contains `e^{−kt}`, are the meaningful test.
- The high-order method (DOP853) takes far fewer steps than RK45 for the same tolerance.
- Radau, an implicit method designed for stiff problems, does much more work on this
  non-stiff problem. This is expected; it is included for strongly damped cases.

To reproduce, run `cd backend && uv run pytest tests/physics -v`. Any single run's figures
also appear in its API response under `comparison`.

### Per-run checks (v1.1.0, roadmap 2.4 slice 3)

Four `numerical_diagnostic` checks, each a dimensionless error against the exact solution:
`flight_time_error` (|T_num − T|/T), `range_error` (|R_num − R|/max(R, H), since R = 0 for a
vertical launch), `max_height_error` (|H_num − H|/H) and `energy_balance` (max |KE + PE + W −
E₀|/E₀ over the step nodes). Threshold, the same for all four:
`PROJECTILE_ERROR_F × (rtol + atol / max(R, H)) + PROJECTILE_ERROR_FLOOR` with **F = 500** and
**floor = 1e-10** (`model.py`). A threshold above 1 (an allowance above 100%) gives
`passed = null` and an "uninformative" note. These are **measured** thresholds, not proved bounds.

Measured 2026-11-19 on linux-x86_64 (Intel Xeon @ 2.10 GHz), Python 3.12, NumPy 2.5.4, SciPy
1.18.1, 12 432 runs: methods RK45/DOP853/Radau × 8 (rtol, atol) pairs from (1e-13, 1e-14) to
(1e-3, 0.1) × (a) the corners of the input space (m ∈ {1e-6, 1e6} kg, v₀ ∈ {1e-3, 1e4} m/s,
k ∈ {0, 1e4} s⁻¹, g ∈ {0.01, 1000}, h ∈ {0, 1e5} m, θ ∈ {0.001°, 90°}); (b) m = 1 kg, v₀ ∈
{0.01, 1, 20, 300, 1e4}, b ∈ {0, 0.1, 10} kg/s, h ∈ {0, 10, 1e3, 1e5} m, θ ∈ {0, 15, 45, 75,
89.99, 90}°; (c) m ∈ {1e-6, 1e6} kg, v₀ ∈ {0.01, 1, 20, 300}, k ∈ {0, 0.1, 10} s⁻¹, h ∈ {0, 10,
1e3}, θ ∈ {15, 45, 90}°; (d) the API defaults and five ordinary variants. Runs refused by the
stiffness guard are excluded. Worst F needed for a 10× margin: 295 (flight time and range,
DOP853, v₀ = 1e4 m/s, b = 0.1, rtol = 1e-6, atol = 0.1); energy 220; max height 26. Scale
max(R, H) was chosen over v₀, which needed F ≈ 4e4 on the corners (tiny trajectories at atol =
1e-14). With F = 500 and floor 1e-10, 10 679 runs give a verdict, none fails, and the smallest
threshold/value is 17×. F × rtol alone covered every run. The floor 1e-10 is a chosen value,
not derived: below rtol ≈ 2e-13 (schema minimum 1e-13) it is larger than F × rtol and sets
most of the threshold, so at the tightest tolerances a regression 2-3× worse than measured
would still pass (slice 3 review; a derived floor, e.g. N·ε of the energy sums, is not done). Tests: `backend/tests/physics/test_projectile_checks.py` (corner grid, ordinary
runs, no verdict above 100%, wrong drag sign everywhere fails the energy balance, wrong drag
sign in the solver fails the three exact comparisons).

The landing and apex events and SciPy's status handling now live once, in
`physics/projectile/landing.py`, used by both the linear and quadratic solvers (plan D12). The
move was bit-identical: every golden digest was unchanged before the version bump, and 1530
runs (both solvers, 3 methods, 3 tolerance pairs, θ incl. 0°, h₀ > 0, five drag values) gave
identical arrays. Tests: `backend/tests/physics/test_landing.py` (the t = 0 guard, horizontal
launch apex, both solvers against the exact vacuum flight and `analytical.flight_time`).

### Known limitations

- **Linear drag only.** Real balls experience drag closer to `F ∝ v²`, which has no
  closed-form 2-D solution. That is a separate model, `physics.projectile.quadratic_drag`
  (below), validated against the exact vertical flight, limits, invariants and proved bounds
  instead of an exact 2-D answer.
- **Interpolation error is mixed in, not separated out.** Error metrics are evaluated at the
  solver's accepted step nodes, but the last node (the landing) and the event-located apex
  come from the dense-output interpolant, so they include interpolation error. Plotted curves
  also come from the interpolant. Interpolation error is not reported separately.
- **The integration cap depends on the exact solution.** The numerical run uses `2 × T_exact`
  as its integration cap. The answer is found independently. (The quadratic-drag model, which
  has no exact flight time, uses twice a proved upper bound instead.)
- **Bounds are pragmatic.** Input bounds keep runs fast and finite. They do not mark the
  physical validity range, which depends on the assumptions.
- **Results are bit-identical across repeated runs on the same machine** (this is tested).
  They are not guaranteed bit-identical across CPUs or library versions, which is why
  versions are recorded with every run.

---

### Steady wind (2026-12-24; this model and `physics.projectile.quadratic_drag`)
`wind_speed` w (−100 to 100 m/s, positive away from the launcher) replaces v by v − w in the drag law.
Default 0, where every number is bit-identical to the version before (the golden summaries did not
move). The wind is the same at every height and time: no gusts, no slower air near the ground.

| Claim | How it is known |
|---|---|
| Linear drag: x gains `w k t² φ(kt)` and vx gains `w k t ψ(kt)` | Proved (the x equation is linear). Tested against the textbook form in 50-digit arithmetic, and on every run against the step-by-step solution |
| Linear drag: height and flight time do not depend on w | Proved: w is not in the y equation. Tested |
| No drag: a wind changes nothing | Proved for both laws. Tested |
| Quadratic drag: seen by someone moving with the wind, the flight is one in still air | Proved (Galilean invariance). Tested, and used by the run's own checks: the conserved quantity, the speed and the flight-time bounds are evaluated with the velocity through the air |
| Quadratic drag, wind equal to vx₀: an exact vertical flight that drifts | Proved. Tested with all three methods |
| Quadratic drag in general | Numerical. Tested against a separate fixed-step RK4 written in the test |
| Energy: kinetic + potential + work against drag is constant | Proved. Checked on every run; a wind can add energy, so the residual is divided by the largest energy of the flight, and the work can be negative |

Observed (one machine, 2026-12-24): 938 random runs of both models, all three methods and winds of
up to 100 m/s either way gave no failed check; the largest value was 0.012 of its threshold. In 51 of them,
at loose tolerances, the conserved quantity gave no verdict.
Limits: the angle sweeps, the integrator study and the drag comparison are still air only.

## `physics.projectile.integrators` v1.1.0: fixed-step integrator convergence study, with event location

**Version 1.1.0 (roadmap 2.4)** adds per-run checks, so a stored v1.0.0 record's replay is
refused (409, version changed), as for any version change; the record itself stays readable.

### Purpose

The linear-drag projectile has an exact solution, so the error of any integrator applied to
it can be measured exactly. This study implements three fixed-step methods **from scratch**
(no SciPy integrators) and measures how their errors shrink as the time step `h` is reduced.

Engine code: `backend/src/simforge/numerics/fixed_step.py`, `convergence.py`, `workbench.py`
(the shared convergence driver, since v1.1.0) and `events.py` (generic), and
`backend/src/simforge/physics/projectile/integrator_study.py` (problem-specific).

### Equations

State `s = (x, y, vx, vy)`, `k = b/m`:

```
x' = vx     y' = vy     vx' = −k vx     vy' = −g − k vy
```

| Method | Update | Theoretical global order |
|---|---|---|
| Forward Euler | `s_{n+1} = s_n + h f(s_n)` | 1 |
| Classical RK4 | `s_{n+1} = s_n + h/6 (k1 + 2k2 + 2k3 + k4)` | 4 |
| Velocity Verlet, implicit drag | `r_{n+1} = r_n + h v_n + h²/2 a_n`;  `v_{n+1} = [(1 − kh/2) v_n − g h ŷ] / (1 + kh/2)` | 2 |

**Why this form of Verlet?** Standard velocity Verlet assumes the acceleration depends only on
position. Here `a = −g ŷ − k v` depends on velocity, so its velocity update
`v_{n+1} = v_n + h/2 (a_n + a_{n+1})` is implicit. Because drag is linear, that implicit
equation is solved *exactly* (formula above). The result is the trapezoidal rule for velocity,
which is second order and A-stable, plus a second-order Taylor step for position.

Verlet's usual advantages, symplecticity and good long-term energy behaviour, apply to
conservative Hamiltonian systems. This system is dissipative, so **no such claim is made**.
Verlet is included as a second-order method whose stability differs sharply from the two
explicit methods. Explicit "predicted-velocity" Verlet variants are not used, because they are
ad hoc and their order depends on the predictor.

### Linear stability

The Jacobian has eigenvalue 0 for position and `−k` for velocity. One step multiplies a
velocity perturbation by the method's stability function `R(z)` at `z = −kh`:

| Method | `R(z)` | Stable when | Behaviour beyond the limit |
|---|---|---|---|
| Euler | `1 + z` | `kh ≤ 2` | grows with alternating sign (`R < −1`) |
| RK4 | `1 + z + z²/2 + z³/6 + z⁴/24` | `kh ≤ 2.785293563…` | grows **without** alternating sign (`R > 1`) |
| Verlet (this form) | `(1 + z/2)/(1 − z/2)` | every `kh > 0` | — (but `R → −1` as `kh → ∞`: decay becomes slow and oscillatory) |

The RK4 limit is computed numerically as the nonzero real root of `R(z) = 1`, not hard-coded.
It is tested against the published value (Hairer & Wanner, *Solving ODEs II*, §IV.2).
An earlier draft of this work assumed the boundary was at `R = −1`, as it is for Euler. The
computation refused to find a root there, which is how the mistake was caught.

### Error metrics

- **Fixed horizon.** Every run integrates over `[0, T]`, where `T` is the exact flight time,
  using `N = ⌈T/dt⌉` equal steps of `h = T/N ≤ dt` (up to a relative 1e-12 that absorbs
  rounding noise in `T/dt`). Convergence is fitted against `h`, not
  the requested `dt`. The order runs do not detect landing, so no interpolation error
  (typically O(h²)) can mask RK4's fourth order; the landing time is measured separately by
  the event runs (see "Event location" below).
- **Max position error** = `max_n |r_n − r(t_n)|` (m), and **max velocity error** =
  `max_n |v_n − v(t_n)|` (m/s), over all nodes. Errors at `t = T` are also reported.
- **Reference.** The existing exact solution, evaluated in float64 with relative error about
  1e-15. That is far below every round-off floor below.

### A conserved linear invariant (and why it matters for the evidence)

Integrating `v' = −kv − gŷ` gives `I = v + k r + g t ŷ = constant` along the exact solution.
Every Runge-Kutta method, Euler and RK4 included, conserves linear invariants exactly. Their
errors therefore satisfy `δv_n = −k δr_n` at every node, so **velocity error = k × position
error** for Euler and RK4. This was first noticed as a suspicious coincidence in the data,
then explained by this theorem and tested to 1e-13. Consequently their fitted velocity orders
are *not independent evidence*. The position update of Verlet does not preserve `I`, so its
velocity order is an independent result.

### Fit-range rule (fixed before inspecting results)

A run contributes to the least-squares fit of `log10(error)` against `log10(h)` only if all
of these hold:

1. **Linearly stable:** `|R(−kh)| < 1`, and the run did not diverge.
2. **Asymptotic regime:** `kh ≤ 0.2` and `h ≤ T/20`. The leading error term dominates only
   when both expansion parameters are small. These thresholds are conventional, conservative
   choices; they were not tuned.
3. **Above round-off:** `error > 100 · N · ε · scale`, where `ε = 2.2e-16` and `scale` is the
   maximum of `|r|` (or `|v|`) over the exact solution. Accumulated rounding error grows at
   most about linearly in `N`; the factor 100 is a safety margin.

An order is reported only if **at least 3** distinct step sizes qualify. Otherwise the fit is
null and the response says why. Local orders `log(e₁/e₂)/log(h₁/h₂)` are reported for every
consecutive pair, so you can see whether the errors have actually reached the asymptotic
regime. The convergence plot draws a line of the *theoretical* slope from the finest fitted
point. It is shifted down by ×0.2 for visibility, and it is a guide, not a fit. Drawing it is
justified because the solution is infinitely differentiable, so the theoretical orders apply.

The round-off criterion is conservative. For example, RK4 at `h = 0.0031 s` (case A) has
error 8.1e-12 m against a floor of 1.9e-10 m and is excluded, even though its local order
(4.003) is still clean. A tighter floor would add points but would rest on a less defensible
bound.

### Tests

Model-independent (`backend/tests/numerics/`):

| Check | Reference |
|---|---|
| One step on `y' = λy` equals `R(λh)·y` (Euler, RK4; 5 values of z, including unstable ones) | Stability functions, rel 1e-15 |
| RK4 is exact for `y' = 4t³ − t` | Simpson's rule exactness for cubics |
| Orders 1 and 4 on `y' = −y` over 8 step sizes (errors > 1e-13 only) | `e^{−t}`, tolerance ±0.05 |
| Divergence is detected and stops early with finite values | `|R| = 9` |
| Fitting: exact power law recovered; fewer than 3 points, duplicates or zero errors refused; poor linearity shows in R² | Synthetic data |

Projectile study (`backend/tests/physics/test_projectile_integrators.py`):

| Check | Reference / tolerance |
|---|---|
| `vx_n = vx₀ R(−kh)ⁿ` for all 3 methods at kh ∈ {0.05, 0.5, 1.9, 2.5, 3, 10} | Exact discrete solution, rel 1e-12. Tests the code inside and beyond its stability limits |
| Euler at kh = 1.9 decays, at kh = 2.1 grows with alternating sign; RK4 at kh = 2.9 grows with constant sign; Verlet bounded at kh = 1000 | Stability theory |
| Stability classification at, below and above each limit | Theory |
| Fitted order within ±0.1 of theory, R² > 0.999, every in-fit local order within ±0.15, for 3 methods × 3 parameter sets | Theory, ≥ 3 points (≥ 5 in the default case) |
| Verlet's velocity order ≈ 2 (independent evidence) | ±0.1 |
| Linear invariant conserved by Euler/RK4 (1e-13); violated by Verlet | Theorem above |
| Round-off floor excludes the finest RK4 points; too few points ⇒ no order claimed | Fit rule |
| Divergent runs report null errors (strict JSON); unstable-but-finite runs are flagged and excluded | — |
| `dt > T` ⇒ one step; `⌈T/dt⌉` is robust to rounding noise; `h ≤ dt (1 + 1e-12)`; `N·h = T` | — |
| Vacuum (`b = 0`) rejected; results deterministic | — |

API tests (`backend/tests/api/test_integrators_api.py`) cover validation (zero drag, ≤ 0,
non-finite or duplicate steps, list length, unknown or duplicate methods, extra fields), the
step-count limits, persistence, and that `/simulate` is unaffected.

### Observed results

Measured on 2026-10-14 with Python 3.12.3, NumPy 2.5.4 and SciPy 1.18.1, using the step sizes
`dt = 0.2 × 2⁻ⁱ s`, i = 0…7 (0.2 s down to 0.0015625 s), and `g = 9.80665 m/s²`.

| Case | Method | Fitted order (position) | Points | Fit range h (s) | R² | Local orders inside the fit (coarse → fine) |
|---|---|---|---|---|---|---|
| A: v₀ = 20, 45°, h₀ = 0, m = 1, b = 1 (k = 1 s⁻¹, T = 2.161 s) | Euler | 1.009 | 7 | 0.00156–0.0982 | 0.999976 | 1.031 → 1.001 |
| | RK4 | 4.027 | 5 | 0.00624–0.0982 | 0.999994 | 4.059 → 4.008 |
| | Verlet | 2.000 | 7 | 0.00156–0.0982 | 1.000000 | 2.000 (all) |
| B: v₀ = 20, 30°, h₀ = 10, m = 2, b = 0.5 (k = 0.25, T = 2.752) | Euler | 1.003 | 7 | 0.00156–0.0983 | 0.999998 | 1.009 → 1.000 |
| | RK4 | 4.011 | **3** | 0.0248–0.0983 | 1.000000 | 4.015, 4.007 |
| | Verlet | 2.000 | 7 | 0.00156–0.0983 | 1.000000 | 2.000 (all) |
| C: v₀ = 15, 70°, h₀ = 2, m = 1, b = 3 (k = 3, T = 2.381) | Euler | 1.016 | 6 | 0.00156–0.0496 | 0.999943 | 1.045 → 1.003 |
| | RK4 | 4.040 | 5 | 0.00312–0.0496 | 0.999985 | 4.089 → 4.011 |
| | Verlet | 2.000 | 6 | 0.00156–0.0496 | 1.000000 | 2.000 (all) |

How to read this table:

- Fitted orders sit slightly *above* theory, and the local orders fall monotonically towards
  it. That is the signature of higher-order error terms that are still decaying at the
  coarser steps, not of a wrong method. The finest local orders are within 0.011 of theory
  in every case.
- **Case B's RK4 fit has only 3 points**, the documented minimum. With weak drag
  (k = 0.25 s⁻¹) the non-polynomial part of the solution is small, so RK4's error falls below
  the round-off floor sooner. The order is reported, but it rests on less evidence than the
  others.
- **Verlet's R² of 1.000000** reflects errors that are almost exactly proportional to h² over
  this range. That is expected for a second-order method on a smooth, linear problem.

To reproduce: `cd backend && uv run pytest tests/physics/test_projectile_integrators.py -v`,
or run the study from the UI (Physics Lab → Integrators).

### Event location (v1.1.0, roadmap 2.4 slice 4; plan D11, D13, R6)

**What is computed.** For each order run of N steps there is an event run with
`h_e = T/(N + ½)`, so the exact landing falls at s = ½ of step N + 1. The run stops at the
first downward crossing of y = 0 (`y_i > 0 ≥ y_{i+1}`, `events.first_crossing`). It takes
N + 2 steps and, if needed, N more, so at most 2N + 2. The landing is then located on
`[t_i, t_{i+1}]` by linear (secant) and cubic Hermite interpolation (values y, slopes vy).
The landing error is `|t̂ − T|`, against `analytical.flight_time` (brentq on the closed-form
y(t); validated in `test_projectile_analytical.py`).

**Theory (R6; a standard result, tested here, not proved in this repo).** The landing error
is O(h^min(p, q)): p is the method's order and q = 2 (linear) or 4 (Hermite). The
interpolation error alone (the interpolant on the exact nodal values) has leading terms
`s(1 − s) h² g″/(2|g′|)` (linear) and `s²(1 − s)² h⁴ |g⁗|/(24|g′|)` in magnitude (Hermite).
Here g = y, and `y⁗ = −k³ A < 0` (A = (vy₀ + g/k) e^{−kT} > 0), so y lies below its cubic
and **the Hermite landing is late** (t̃ − T > 0). y is concave, so the chord lands early.
Both signs and magnitudes match the response's `interpolation_error_*` within 1e-3 relative
at s = ½ for N ≥ 22 (test).

**Fit rule for the landing order** (per method and interpolant, against `h_e`; at least 3
points). The run must have crossed. It must be stable, with `kh_e ≤ 0.2` and `h_e ≤ T/20`
(the order runs' rule). It must not be **pre-asymptotic**: it is excluded when
`|R(−kh)^N e^{kNh} − 1| > 0.1` (N = n_steps, h the event step, so N h = T − h/2 is the span
R^N covers and a correct method is not penalised for the half step). Why: `kh ≤ 0.2` is not
enough when kT is large. At b = 10 kg/s, m = 1 kg (kT ≈ 15) Euler's decaying mode is off by
about e^{−kT·kh/2}, its landing-error local orders measured 0.48 → 0.93, and without this rule
the fits gave 0.838, 0.779 and 0.772 (45°, 75°, 90°): false fails. The position fit is not
affected because its maximum error sits early, at t ≈ 1/k. The rule mirrors the oscillator's
10% amplitude rule (D9). With it, those three requests give no Euler verdict (passed = null,
too few points) and no check fails. Its error must be above the **round-off floor**
`100 (i + 1) ε T`, since the located time carries rounding from i + 1 steps on a time scale T.
On the default request this removes the three finest RK4/Hermite runs (errors 9e-12, 6e-13
and 4e-14 s against floors of 1.7e-11 to 6.6e-11 s). Finally, the run must not
**cancel**: it is excluded when `|e| < 0.5 (|e_interp| + |e − e_interp|)`, where e = t̂ − T and
`e_interp` is the interpolation error alone. Why: RK4's own landing error and Hermite's are
both O(h⁴) and can have opposite signs. At (15°, b = 0.3) and (5°, b = 1) their ratio was
−1.03 and −0.92. Without the rule, 12-point fits there gave 3.67-4.12, which are false fails.
With ratio 0.5 the surviving |e| is at least half the sum of its parts, so the O(h⁵)
remainder is amplified at most 2× **relative to the no-cancellation case** (where the total error
is the integrator's alone), not in absolute terms. With too few points left the check gives no verdict
(passed = null, with a note counting the round-off, cancellation and no-crossing exclusions).

**Checks in every response** (`checks`): `order_<m>` (|position order − p| ≤ 0.1) and
`fit_points_<m>`; `event_order_<m>_<q>` (|landing order − min(p, q)| ≤ 0.1) and
`event_fit_points_<m>_<q>`; `velocity_position_identity_{euler,rk4}`, an **exact identity**
up to rounding. Every Runge-Kutta method preserves `v + k r + g t ŷ`, so δv = −k δr at
every node. The value is `max ||δv + k δr||_∞ / (N ε V)` over stable runs, with
`V = max|v| + k max|r| + g T`, and the threshold is `C = 10`. C was measured, not derived:
the worst case was 0.83 over 6 angles × 5 drags × 2 heights × 20 steps (test writer), and
0.827 over 48 accepted parameter sets on the default steps (this slice: angles {0.5, 5, 15,
45, 75, 90}°, b ∈ {1e-3, 0.1, 1, 10, 100}, h₀ ∈ {0, 100} m; 12 sets refused by the step
cap). 10 is the 1-2-5 value at least 10× the worst case. A planted non-RK stepper
(semi-implicit Euler) fails it.

**What a fit with no verdict cannot detect.** When the landing-order fit gives no verdict
(`passed = null`, because too few runs survive the exclusions), the study cannot see a stepper
fault whose landing error is of the same order as Hermite's and of opposite sign: the two
cancel, which is exactly the situation the cancellation rule excludes. The fixed-node
`order_<m>` check (position error over all nodes, no interpolation) would still see such a
fault.

**Measured on the default request** (v₀ = 20 m/s, 45°, h₀ = 0, b = 1, m = 1, the 8 default
steps; 2026-11-19, same machine as below). Landing-time orders, linear / Hermite (points):
Euler 0.997 (6) / 0.998 (6) (the coarsest eligible run, N = 22, is pre-asymptotic); RK4 2.000 (7) / 4.039 (4); Verlet 2.000 (7) / 2.000 (7). Every
check passed. Tests: `backend/tests/physics/test_projectile_event_location.py` (orders, mid-step
placement, R6 leading terms and signs, both traps, no-crossing exclusion, the identity, a
planted wrong Hermite slope giving order ≈ 2).

### Known limitations

- **One problem only.** Convergence is demonstrated on a single, linear ODE system (plus the
  scalar test equation). Nonlinear problems, such as quadratic drag, can behave differently.
- **Landing time only, not range.** The event runs measure the landing-time error; the range
  error at the located landing is not reported.
- **Velocity orders for Euler/RK4 are not independent**, because of the linear invariant.
- **The thresholds are heuristics.** `kh ≤ 0.2`, `h ≤ T/20` and the ×100 round-off margin are
  conventional choices, stated in advance. Different reasonable thresholds would include
  different points.
- **Performance.** The integrators are plain Python loops (about 17 µs per RK4 step). Requests
  are therefore capped at 50,000 steps per run and 150,000 per study. Since v1.1.0 each run
  also has an event run (about N + 2 steps) and the Euler and RK4 runs are integrated once
  more for the identity check. Measured worst case at the caps (2026-11-19, x86_64 Intel
  Xeon 2.10 GHz, Python 3.12.3, NumPy 2.5.4, SciPy 1.18.1; best/worst of 3): RK4 with
  3 × 50,000 steps took 6.7-7.4 s; Euler + RK4 with 50,000 + 25,000 steps took 4.9-5.0 s; all
  three methods with 2 × 25,000 steps took 4.1-4.2 s. The time before v1.1.0 was not
  re-measured.
- **Not a proof.** The fits are empirical evidence consistent with theory on the cases tested.
  They are not a proof of order and say nothing about other problems.

### numerics/ (roadmap 2.4, slice 1; used by the oscillator and projectile integrator studies)

Formulas R1-R8 are in `docs/plans/ROADMAP_2_4_PLAN.md`, derived by hand. Tests:
`backend/tests/numerics/test_symplectic.py`, `test_events.py`, `test_workbench.py`.

- **Steppers** (`fixed_step.py`): `symplectic_euler` (kick then drift) and `velocity_verlet`,
  for an acceleration a(t, q) that does not depend on velocity.
- **Proved, and checked exactly** (exact `fractions` iteration, 40 steps, θ = 1/5 and 3/2):
  on q'' = −ω²q the modified energy H̃ (R3, R4) stays exactly constant, and Euler's and RK4's
  E_{n+1}/E_n equals R1 and R2 exactly. `harmonic_energy_factor` and `modified_energy`
  match these to 4-8 ε.
- **Proved bound, tested in floats**: R5 (|E_n − E₀|/E₀ ≤ θ/(1 − θ/2) or
  (θ²/4)/(1 − θ²/4) for θ < 2) holds on 40 random cases (θ ∈ (0, 1.9), 2000 steps) with
  the rounding allowance C_ENERGY_BOUND·N·ε. R7 is tested: trace 2 − θ², det 1, and
  phase 2 asin(θ/2). Verlet diverges at θ = 2.01 and stays bounded at 1.99.
- **Rounding allowances, measured** (2026-11-19, x86_64, Python 3.12.3). Over 10⁵ steps the
  float H̃ drifts by at most 0.781·(n + 1)·ε (worst case), so C_MODIFIED_ENERGY = 10. On the
  R5 grid no float run exceeded the bound (max|ΔE|/E₀ − R5 < 0 in every case), though the
  worst came within 0.14% of R5 (Verlet) and 1.25% (symplectic Euler): close, not tight to
  rounding. The allowance was set from the rounding that enters ΔE, max|H̃_n − H̃₀|/(E₀(n +
  1)ε), worst 4.02, so C_ENERGY_BOUND = 50. **Caveat (slice 1 review):** through R5's proof that
  drift is divided by (1 − θ/2) (symplectic Euler) or β = 1 − θ²/4 (Verlet), up to about 20×
  and 10× at θ = 1.9, so 50 is not 10× the worst need near θ = 2; the test passes because R5's
  slack there dwarfs N·ε. C_MODIFIED_ENERGY is a 1-2-5 value 10× its measured worst case.
- **Event location** (`events.py`, tested): on e^t − 2 at s = ½, linear and cubic Hermite
  location give fitted orders 2 ± 0.02 and 4 ± 0.02 (R6). At the finest h they match the
  leading terms h²/8 and h⁴/384 within 1%. Hermite is exact to 8 ε on a cubic and on
  vacuum-parabola nodes, against a landing time computed in 50-digit `decimal`.
- **Driver** (`workbench.py`, tested): on a synthetic problem whose error is c·T·h^p by
  construction, it recovers p within 1e-4 and applies the exclusion order (diverged, the
  model's rule, the round-off floor). An error group may weight its components before the
  norm (slice 2: the oscillator's scaled phase-space error). A two-component group's norm is
  `np.hypot` (slice 4), which cannot overflow or underflow in the squares and kept the
  projectile study's v1.0.0 golden digest bit-identical when it moved onto the driver. The
  oscillator's scaled group uses the same norm, and its golden digest also stayed unchanged;
  last-bit differences on other inputs are possible and were not bumped as a version change
  (not tested beyond the golden cases). `energy_envelope` keeps each bin's minimum and maximum,
  checked by brute force.
- **Sweep driver** (`sweep.py`, roadmap 2.5 slice 1, plan D3; used since slice 2 by both
  angle sweeps, whose golden digests and tests are unchanged;
  `backend/tests/numerics/test_sweep.py`). **Tested** on closed-form parabolas with an
  off-grid maximum x*: `refine_maximum` returns x* within `xatol` (a property of scipy's
  bounded Brent, whose stopping rule guarantees it for |x| ≤ 1; we rely on scipy for this, it
  is not proved here), keeps the grid point exactly when a stand-in minimiser does worse, and
  stays inside the edge interval when the maximum is off the grid. **Proved** (Taylor series
  of a quadratic stops at f''), **tested in floats** to 1e-12 relative: the centred second
  difference K = −(f₊ − 2f₀ + f₋)/h² equals |f''| on a parabola. `curvature` is `None` at an
  edge or when the curve is not bent down; `interior_peaks` counts strict interior maxima only
  (hand-made sequences); `WorkBudget` raises its own `WorkBudgetExceededError` on the first charge
  that takes the total above the limit (tested, not before it). K is an estimate of |f''| on
  other curves (error O(h²)), not a bound.

---

## `physics.projectile.angle_sweep` v1.1.0: range against launch angle

**Version 1.1.0 (roadmap 2.4)** adds per-run checks, so a stored v1.0.0 record's replay is
refused (409, version changed), as for any version change; the record itself stays readable.

### What it computes
For fixed speed, height, mass, drag and gravity, the exact linear-drag range `R(θ)` is computed
at evenly spaced angles from 0° to 90°. The angle that maximises the range is then found by
refining the best grid point with a bounded Brent search (`xatol = 1e-7°`) on the
neighbouring grid interval. SciPy's bounded Brent stops within `√ε·|θ| + xatol/3`, about
7e-7° near 45°, so the angle is known to roughly 1e-6° (measured: up to 6.9e-7° from 45° on
grids that do not contain 45°). Engine: `backend/src/simforge/physics/projectile/angle_sweep.py`.

The vacuum optimum has a closed form, reported alongside the drag result for comparison:
`tan θ* = v₀ / √(v₀² + 2gh)` and `R* = (v₀/g)·√(v₀² + 2gh)`, which gives 45° and `v₀²/g`
when `h = 0`.

### Precision
The range curve is flat at its peak: `R(θ* + δ) ≈ R* − ½|R''|δ²`. The maximum range is
therefore known to near machine precision, while the best angle is only well-defined to
about `√ε` in relative terms. Tests check the range to `1e-12` relative and the angle to
`1e-5°` against the closed form.

### Tests (`backend/tests/physics/test_angle_sweep.py`, `tests/api/test_angle_sweep_api.py`)
| Check | Reference |
|---|---|
| Vacuum from the ground: best angle 45° (to 1e-6°, on a grid that does not contain 45°), `R* = v²/g` | Textbook |
| Vacuum from h = 5, 10, 50, 200 m: angle and range | Closed form above |
| Complementary angles give equal vacuum range | Symmetry |
| With drag: best angle < 45° and decreasing as b rises (b = 0.01…3 kg/s) | Physical property |
| `b = 1e-6` gives 45° to within 1e-3° | Limit |
| Exactly one peak on a 0.25° grid, for 5 drag values | Assumption behind the refinement |
| A dense scan (1e-6° steps, ±1e-4°) finds no longer range than the reported one, beyond 8 ulps; mutation-checked to catch a reported angle 1e-5° off | Independent search method |
| Vacuum flight time and maximum height at 3 angles and heights | Textbook formulas |
| The 90° point has range exactly 0 | Exact |
| Drag never increases the maximum range | Physics |
| API: 45° and `v²/g` end to end; launch angle ignored in results and hash (including 0° from the ground); validation | Contract |

### Observed (2026-10-15)
With `v₀ = 20 m/s`, `h = 0` and `m = 1 kg`, the best angle was 44.73°, 42.48°, 35.46°,
30.08° and 20.07° for `b = 0.01, 0.1, 0.5, 1, 3 kg/s`.

### Per-run checks (v1.1.0, roadmap 2.4 slice 3)

- `interior_peaks` (numerical diagnostic): grid points, not the first or last, whose range
  is strictly above both neighbours'; threshold 1 (one peak is what the refinement assumes).
  Measured: at most 1 on every sweep of the grid below.
- `drag_never_lengthens_range` (**proved inequality**, R8, kind `exact_identity`): the largest
  (R − V)/V over grid angles and the refined best angle (V = vacuum range from the closed form
  vx₀(vy₀ + √(vy₀² + 2gh))/g, where V > 0) and (R* − V*)/V* for the best ranges. Proved ≤ 0
  for linear drag; the allowance `R8_ALLOWANCE_C × ε` with **C = 50** covers rounding only.
  Measured 2026-11-19 (same machine as the projectile checks) on 432 sweeps: m = 1 kg, v₀ ∈
  {0.01, 1, 20, 300, 1e4} m/s, b ∈ {0, 1e-12, 1e-6, 0.1, 10, 1e4} kg/s, h ∈ {0, 10, 1e3, 1e5}
  m, plus the input corners, each at 10, 91 and 361 angles: worst value 2.16 ε (b = 0, where R
  and V are the same quantity computed two ways), so 10× needs 21.6 and C = 50.
  Tests: `backend/tests/physics/test_projectile_checks.py` (every angle with ground and cliff
  launches; a forward "drag" fails R8).

### Limitations
- Linear drag only. Quadratic drag has its own sweep model, `physics.projectile.quadratic_angle_sweep` (roadmap 2.2, below); the two sweeps are not compared beyond their shared vacuum limit.
- The single-peak property is checked on the tested cases, not proven in general. If a curve
  ever had two peaks, the refinement could miss the global maximum by up to one grid step.
- Only the launch angle is swept. Other parameters are fixed.

---

## `physics.projectile.quadratic_drag` v1.0.1: projectile motion with quadratic drag

Roadmap 2.1. The plan, with the decisions that changed while building, is
`docs/plans/ROADMAP_2_1_PLAN.md` ("Amendments after building"). Learning guide: Part 18.

### Model
A point mass `m` under uniform gravity `g` with quadratic drag `F = −c|v|v`, `c` in kg/m
(API field `drag_constant`; not the linear model's `b` in kg/s, and not the dimensionless
`C_d` in `c = ½ρC_dA`). With `κ = c/m` (1/m):

```
dvx/dt = −κ |v| vx          dvy/dt = −g − κ |v| vy          |v| = √(vx² + vy²)
```

State `[x, y, vx, vy, W]`, where `W` is the work done against drag, integrated from
`dW/dt = c|v|³` (coded from that formula, **not** from the force function, so that the energy
balance can catch a wrong force law). Derived quantities: terminal speed `v_t = √(mg/c)`
(m/s), time scale `τ = v_t/g` (s). `c = 0` means vacuum. SI units throughout; launch angle in
degrees at the API boundary; an exactly vertical launch (90°) has `vx₀ = 0` exactly (not
`cos(π/2) ≈ 6e-17`). Engine files in `backend/src/simforge/physics/projectile/`:
`quadratic_reference.py` (closed forms, invariant, bounds), `quadratic_numerical.py` (the ODE
solve), `quadratic_model.py` (guard, references, diagnostics, checks, assumptions),
`quadratic_schemas.py` (the API contract and input rules).

### No exact 2-D solution: what replaces it
The speed `|v|` couples the two components, so the 2-D motion has no general closed form and
is solved numerically: SciPy `solve_ivp` (RK45, DOP853 (default) or Radau; default
`rtol = atol = 1e-10`), a terminal landing event with `direction = −1` and the linear model's
"launch instant counts as above ground" guard, an apex event on `vy`, dense output. In place of
an exact answer it is checked against:

| | Reference | What it constrains | Genuinely 2-D? |
|---|---|---|---|
| R1-R3 | Exact vertical solution (`tan` rise, `tanh` fall, full flight) | Solver accuracy and events, at θ = 90° only | No (`vx = 0`) |
| R4 | Terminal speed `√(mg/c)` | Long-time behaviour | No (the velocity tends to `(0, −v_t)`) |
| `c → 0` | Textbook vacuum formulas, written in the tests | The drag-free limit | Yes, but drag-free |
| R5 | Energy balance `KE + PE + W = E₀` | Consistency of motion and dissipation | Yes |
| R6 | Hodograph invariant | The coupling of x and y | Yes |
| R7 | Two bounds (speed, flight time), plus the drag-time bound | Integration cap and stiffness guard; must hold on every step node | Yes |

**No comparison with linear drag beyond the shared vacuum limit**: no value of `b` makes `bv`
equal `cv²` except at one speed, so a "low-speed agreement" test would need an arbitrary
matching speed and an underived tolerance.

### Mathematical guarantees (proved on paper; the tests check the implementation obeys them)
Derived in the plan ("Reference formulas") and, for the drag-time bound, in the docstring of
`quadratic_model.drag_time_bound`. **Not checked against any literature source.**

1. **R1, rise** (`v > 0`): `v(t) = v_t tan(φ₀ − t/τ)`, `φ₀ = arctan(v₀/v_t)`; apex time
   `t_a = τφ₀`; `y(t) = h + (v_t²/g) ln(cos s + (v₀/v_t) sin s)`, `s = t/τ`; apex height
   above launch `H = (v_t²/2g) ln(1 + v₀²/v_t²)`.
2. **R2, fall from rest** through a drop `Y`: `w(s) = v_t tanh(s/τ)`, drop
   `(v_t²/g) ln cosh(s/τ)`; with `X = gY/v_t²`, fall time `τ arcosh(eˣ)` and impact speed
   `v_t √(1 − e^(−2X))`.
3. **R3, vertical launch**: `Y = h + H`, `T = t_a + s_L`. From the ground the impact speed is
   `v₀v_t/√(v₀² + v_t²) < v₀`, and the fall takes longer than the rise. As `c → 0`:
   `t_a → v₀/g`, `H → v₀²/2g`, impact speed `→ v₀`.
4. **R4, terminal speed**: `v_t = √(mg/c)`; from R2, `v_t − w ≈ 2v_t e^(−2s/τ)`.
5. **R5, energy balance**: `d/dt(½mv² + mgy) = −c|v|³`, so `KE + PE + W = E₀`.
6. **R6, hodograph invariant** (`vx₀ > 0`):
   `I = 1/vx² + (κ/g)·[v·vy/vx² + asinh(vy/vx)]` is constant (s²/m²). `vx` never changes
   sign, so `I` is defined for the whole flight; it is undefined for a vertical launch.
7. **R7, bounds**: (i) speed `≤ max(v₀, v_t)` throughout; (ii) flight time
   `≤ T_bound = vy₀/g + T_fall`, with `T_fall` the exact linear-drag time to fall from rest
   through `h + vy₀²/2g` with `k = κ·max(v₀, v_t)`. Exact in vacuum, loose with drag.
8. **Drag-time bound**: `S = ∫κ|v| dt ≤ ln(1 + κ·vx₀·T_bound) + ln(1 + vy₀²/v_t²) + κh`
   (from `|v| ≤ |vx| + |vy|`, `vx ≤ vx₀/(1 + κvx₀t)` and the R1 climb bound). Exact for a
   vertical flight; since `S ≥ κh`, it exceeds `S` by at most the two logarithms.

**Smoothness caveat (proved):** `|v|v` is once but not twice differentiable at `v = 0`, which
only a vertical launch reaches. The vertical tests allow 100 × rtol and state this reason.

### Numerical-analysis issues handled
Every closed form is written as *the vacuum value times a correction factor* that tends to 1
as `v_t → ∞` (for example `t_a = (v₀/g)·atan(r)/r`, `r = v₀/v_t`), so vacuum is the same code
path (no special case, no `0·∞`), weak drag does not cancel, and nothing overflows:
- `H` and `y(t)` use `log1p` (`ln(1 + r²)` would round `1 + r²` first);
  `test_naive_apex_height_loses_digits_for_weak_drag` shows the naive form losing digits.
- `ln cosh u` is evaluated as `log1p(2 sinh²(u/2))` for `u ≤ 1` and `u − ln 2 + log1p(e^(−2u))`
  above, with the series `1 − u²/6` below `u = 1e-4`.
- **The fall time is not computed in the plan's form** `τ asinh(√expm1(2X))`, which overflows
  once `2X > 709.8` (strong drag, long drops): it uses `arcosh(eˣ) = X + log1p(√(1 − e^(−2X)))`,
  positive terms only (`test_plan_form_of_the_fall_time_overflows_for_strong_drag`).
- `v_t` stays finite when `mg/c` overflows (tiny or subnormal `c`): square roots first.
- The invariant uses `asinh(vy/vx)` instead of `ln((v + vy)/vx)`, which cancels when
  `vy ≈ −v`; its residual is normalised by `max(1/vx²)` (below).

### What is tested
Every expected value comes from an independent source: the equations of motion written out
in the test, hand-derived Taylor limits, separately derived closed forms, 50-digit stdlib
`decimal` evaluations, or a test-local SciPy integration with its own right-hand side.

**Reference formulas** (`backend/tests/physics/test_quadratic_reference.py`):

| Check | Reference | Tolerance (each justified in the test) |
|---|---|---|
| `c v_t² = mg`; `v_t` finite when `mg/c` overflows | Force balance; 50-digit `decimal` | rel 1e-15 |
| Rise and fall curves satisfy their ODEs | Central differences, truncation and rounding worked out per case | rel 1e-8 (+ abs 1e-7 where the rate passes 0) |
| Fall time and impact speed consistent with the fall curve | Different formulas for the same numbers | rel 1e-14 |
| Impact speed from the ground `= v₀v_t/√(v₀² + v_t²)`; fall longer than rise | Algebra; `asinh r − atan r > 0` | rel 4e-15; strict |
| Weak drag: `r²` Taylor corrections to `t_a`, `H`, impact speed | Hand-derived series | rel 2e-15 (the correction itself ≥ 1e6× larger) |
| `c = 0`, `1e-25`, `1e-320` → textbook vacuum flight | Textbook formulas | rel 4e-15 |
| Apex time and height, rise curve, fall time, impact speed, fall distance | 50-digit `decimal` of the plain formulas (weak drag down to `X ≈ 1e-12`, strong to `X ≈ 1e9`) | rel 2e-15 to 6e-15 |
| `I` is constant along `−κ|v|v`; the wrong coupling drifts it | Rate of change from the equations of motion, with a rounding budget | budget < 1e-6 of the scale; mutant ≥ 1e-2 |
| Speed bound on exact vertical speeds; on 2-D flights | R3; test-local DOP853 at 1e-12 | rel 2ε; rel 1e-9 |
| Flight-time bound: exact in vacuum; equals the proved formula; holds for exact vertical and 2-D flights | Textbook; a 50-digit bisection of the linear-drag fall; R3; test-local DOP853 | rel 1e-14; rel 1e-14; strict |
| Non-finite and out-of-domain inputs rejected | Contract | — |

**Integrator** (`backend/tests/physics/test_quadratic_numerical.py`; all three methods
unless noted, default `rtol = atol = 1e-10`):

| Check | Reference | Tolerance |
|---|---|---|
| Vertical launches (3 cases): flight time, apex time, apex height, impact speed; `x` and `vx` exactly 0 | R1-R3 | rel 1e-8 (100 × rtol, widened for the apex) |
| The vertical path follows the rise and fall curves at every step node | R1, R2 | 3e-7 m (100 × (rtol·|y| + atol)) |
| `c = 0` (3 angle/height cases): time, range, height, impact speed; `W` exactly 0 | Textbook vacuum formulas in the test | rel 1e-12 |
| Range deviation from vacuum is first order in `c` (`c = 1e-4, 1e-6, 1e-8`; DOP853 at 1e-13) | Limit | ratio 100 within 2% |
| Long fall (90° and 30°, ~200 τ) ends at `(0, −v_t)` | R4 | rel 1e-8 |
| Energy balance closes (5 2-D cases) | R5 | 1e-8 of `E₀` |
| Invariant conserved (4 cases); normalised by `I₀` it is meaningless in a long fall (> 1e-3) while the chosen residual is < 1e-8 | R6 | 1e-8 |
| Speed and flight-time bounds on every step node (5 cases) | R7 | rel 1e-8; strict |
| Shallow launches (0.001° to 1°) land at the real time, not t = 0 | Test-local DOP853 at 1e-12 | rel 1e-6 |
| Horizontal launch starts at its apex | Exact | exact |
| Error falls as rtol tightens (1e-4 → 1e-10; RK45): vertical flight time and 2-D energy residual | R3; R5 | > 1e3 × reduction |
| `drag_acceleration(3, 4, 0.1) = (−1.5, −2)` | Hand-worked | rel 1e-15 |
| **Wrong-coupling mutant** (`−κ|vx|vx`, `−κ|vy|vy`; DOP853): passes the vertical, vacuum, long-fall and (here) R7 checks; caught by R5 and R6 (> 1e-3, measured 0.16-0.34 and 0.16-0.24); breaks the speed bound in a horizontal launch below `v_t` (> 1%, measured 1.85%) | Mutation | — |

**Model run** (`backend/tests/physics/test_quadratic_model.py`): the guard refuses a 100 km
fall at `v_t = 3 m/s` for RK45 and DOP853 with a message naming the method, the 1e4 limit and
Radau, and Radau runs it with no check failing; the guard accepts the case the plan's rule
refused (`v₀ = 1000 m/s`, 60°, `v_t = 30 m/s`: plan rule 6.2e5, true `S` = 6.7) in under 1000
RK45 steps; the drag-time bound holds against a test-local integration of `S` (4 cases, slack
< 30) and is exact for vertical flights (rel 1e-10); vacuum runs have no terminal speed, no
NaN or infinity anywhere, and no speed-bound check; the vacuum comparison matches the linear
model's closed form with `b = 0` (a different code path); `vertical_reference` only at exactly
90°; the invariant is `null` with a reason for a vertical launch and for a hand-made solution
whose `vx` is ≤ 0 or makes `1/vx²` or `v·vy/vx²` overflow; in a ~200 s fall the invariant check
is either informational or passes, never fails; checks are present, labelled and pass by
default; the invariant check does not fail accurate nearly vertical runs or a long fall at
`atol = 0.1`; the checks **fail** (energy and invariant) with the wrong-coupling mutant while
the loose flight-time bound still passes; series end at landing and the vacuum series has its
own grid.

**API** (`backend/tests/api/test_quadratic_drag_api.py`, `test_quadratic_drag_limits.py`):
a complete labelled default response; strict JSON in vacuum and vertical runs; terminal speed
through `c v_t² = mg`; the vacuum run against the textbook; drag shortens the flight; the
vertical comparison (3 solver/height cases); `NaN`, `±Infinity`, out-of-bound and unknown
inputs rejected; a flat launch from the ground refused; a stiff explicit run gets an
explanatory 422; identical inputs give identical hashes and results, and the hash ignores
`save_experiment`; the stored summary has the same shape for every run; one tolerance rule per
stored field for a 2-D, a vertical and a vacuum run, each replaying `identical`; the value
rules survive emulated last-bit differences at `rtol = 1e-13` (5 seeds). Each input rule is
tested at its boundary with values worked by hand, and the suggested `atol` in the refusal is
itself accepted. **Corners:** every corner of (mass, speed, `c` = 0 or largest allowed, `g`,
height, angle 0/1e-3/90) with every method at the tightest (`1e-13, 1e-14`) and loosest
allowed tolerances either runs (finite, positive flight time; vacuum flight time to rel 1e-6)
or gets a 422 with a reason; never a 500, and no request over 10 s. Tight-tolerance Radau
skips 26 corners that repeat another corner's computation, with a check that the rest still
cover every value of every axis.

**Registry and reproducibility:** a case appended to `tests/api/test_registry.py` (2-D,
`c = 0.02 kg/m`, 30°), so the registry, replay (`test_replay.py`), recompute
(`test_run_outputs.py`) and golden-digest (`test_golden_digests.py`) tests pick it up; one
golden entry appended to `tests/api/golden_runs.json`, the six existing entries unchanged.

### Per-run checks shown in the app
Every response carries a `checks` list (decision 12): **energy balance**
(`max |KE + PE + W − E₀| / E₀` over the step nodes); **hodograph invariant**
(`max |I − I₀| / max(1/vx²)`, or an informational row giving the smallest `vx` when `I` is
undefined); **speed bound** (largest speed / `max(v₀, v_t)`, only with drag); **flight-time
bound** (flight time / `T_bound`); for an exactly vertical launch, **flight time against R3**;
and an informational **drag time** row (the bound on `S`). Thresholds:

```
threshold = 1e4 × accuracy + 1e-9        (bounds: 1 + that)
accuracy  = rtol + atol/v₀               (energy, bounds, vertical comparison)
accuracy  = rtol + atol/min(vx₀, v_t)    (invariant)
```

The factor 1e4 is **empirical**, not a theorem: an adaptive solver's global error is not
bounded by rtol. On 2728 runs the worst residual / accuracy was 490 (energy), 8.5e3
(invariant), 45 (speed bound), 61 (vertical flight time). The invariant uses its own scale
because the slice 2 review found that with `atol/v₀` RK45 failed *correct* nearly vertical
runs at default settings (`v₀ = 1 m/s`, 89.99°: `vx` off by 3.5e-6 relative, confirmed with
DOP853 at 1e-13). Re-measured on 10 080 runs (5 speeds, 8 angles up to 89.999° and 90°,
3 heights, `v_t` ∈ {1, 20, 1e3, ∞} m/s, 3 methods, 7 (rtol, atol) pairs from (1e-13, 1e-14)
to (1e-6, 0.1)): no check failed; the largest value / threshold was 0.081 (invariant), 0.012
(energy), 0.006 (speed bound) and 0.18 (vertical flight time). One machine, recorded in the
comment above `GLOBAL_ERROR_FACTOR` in `quadratic_model.py`.

**A check that cannot fail gives no verdict (v1.0.1, review 2026-11-10).** `rtol` may be as
large as 1e-3, and then `1e4 × accuracy` is 10 or more: a residual of 100% of `E₀`, or a
speed 11 times the *proved* bound, would still be under the threshold. v1.0.0 reported such
checks as passed. From v1.0.1, when the allowance (the threshold for a residual, the
threshold − 1 for a bound) exceeds 1, the check keeps its value and threshold but has
`passed = null` (shown as "Info") and its note says it is uninformative at these tolerances.
With `atol` negligible this starts just above `rtol = 1e-4`; the measured grids above reach
`rtol = 1e-6` only (plus 1e-4 in the first 2728 runs), so nothing is claimed about how large
the residuals are at looser settings. Tested: three informative settings still give verdicts,
three uninformative ones give none, and the invariant alone can be uninformative (89°,
`atol = 1e-4`: its allowance is 2.9, the energy's 0.05). The numbers of a run do not change;
only `passed` and the note do, and only at those tolerances. The version was bumped because
a stored v1.0.0 response can differ from a v1.0.1 one; a v1.0.0 record's replay is refused
(409, version changed), as for any version change.

`terminal_speed` (exact; `null` in vacuum) and `vacuum` (the same launch with no drag, exact)
are labelled "exact"; `vertical_reference` (only at exactly 90°) gives the exact R3 values and
the numerical errors against them; every numerical value is labelled with its solver and
tolerances.

### Input limits, the integration cap and the stiffness guard
Single fields, as the linear model: speed 1e-3 to 1e4 m/s, angle 0 to 90°, height 0 to
1e5 m, mass 1e-6 to 1e6 kg, `g` 0.01 to 1000 m/s²; `c` from 0 (vacuum) to 1e6 kg/m. Combined
rules (`quadratic_schemas.py`), each tested at its boundary:

| Rule | Why | Evidence |
|---|---|---|
| `κ·max(v₀, v_t) ≤ 1e4 s⁻¹`, computed as `max(κv₀, √(κg))` | The largest drag rate in the flight (R7 i), the same meaning as the linear `k ≤ 1e4 s⁻¹`; no `0·∞` in vacuum | Proved bound plus the linear model's limit |
| `atol ≤ 0.01·min(v₀, v_t)` | Far above the smallest velocity scale the solver does not control the velocity | Measured (slice 3, corners grid): ≤ 0.2 s up to 1× the scale, 0.53 s at 5×, up to 10 s at 10×, 20 s timeouts and overflow at 100-1000× (mostly Radau); at 10% one RK45 run missed the exact vertical flight time by 1.1%; 1% is the largest fraction at which every grid run passed its own checks |
| Drag-free flight ≥ 1 µs; no flight at 0° from 0 m | SciPy locates the landing only to about 1e-15 s; shorter flights crashed the run (a zero cap, or the bound's root search failing). With drag rates ≤ 1e4 s⁻¹, drag changes so short a flight by under 1% | Found by the corners test (angles 1e-100° and 1e-320° gave 500s before the rule) |

**Integration cap:** `2 × T_bound` (exact in vacuum; twice it, so the landing is never at the
very end of the interval, where rounding can hide the sign change). **Stiffness guard:**
explicit methods (RK45, DOP853) are refused with a 422 when the drag-time bound exceeds 1e4;
Radau has no drag-time limit (it is L-stable). The plan's rule, `κ·max(v₀, v_t)·T_bound`
against 1e4 and 1e7, was replaced because it multiplies two loose bounds. Observed in slice 2
(one machine; `quadratic_model.py` docstring) on a 1007-point grid within the limits: the
plan's rule refused 323 explicit runs, **193 of which finish** in at most 38 000 evaluations;
the drag-time rule refused 130, none of which finished within 250 000 evaluations; every run
the plan's Radau limit would have refused finished in under 0.5 s. For DOP853 above `S = 100`
the cost was 2.5 to 16 evaluations per unit of `S`.

### Observed accuracy
Measured on 2026-10-27 with Python 3.12.3, NumPy 2.5.4 and SciPy 1.18.1 on linux-x86_64
(Intel Xeon @ 2.10 GHz), with scratch scripts, not repository tests. Errors are against an
independent integration with its own right-hand side (DOP853 at `rtol = atol = 1e-13`;
DOP853 and Radau at that setting agreed to 4e-13 relative or better). Observed, one machine;
not guarantees for other inputs.

`v₀ = 20 m/s`, `θ = 45°`, `h = 3 m`, `m = 1 kg`, `g = 9.80665 m/s²`, `rtol = atol = 1e-10`:

| c (kg/m) | v_t (m/s) | Method | Rel. error, flight time | Rel. error, range | Max energy residual (×E₀) | Max invariant residual | Steps |
|---|---|---|---|---|---|---|---|
| 0 | ∞ | RK45 | 1.4e-16 | 3.3e-16 | 1.2e-16 | 0 | 5 |
| 0 | ∞ | DOP853 | 1.7e-15 | 3.9e-15 | 2.1e-15 | 0 | 4 |
| 0 | ∞ | Radau | 1.4e-16 | 6.5e-16 | 6.2e-16 | 0 | 5 |
| 0.01 | 31.3 | RK45 | 2.8e-13 | 2.4e-12 | 1.3e-11 | 9.6e-12 | 42 |
| 0.01 | 31.3 | DOP853 | 9.2e-12 | 8.5e-12 | 1.9e-12 | 3.3e-12 | 11 |
| 0.01 | 31.3 | Radau | 3.2e-13 | 4.8e-13 | 3.6e-13 | 2.4e-12 | 282 |
| 0.1 | 9.90 | RK45 | 8.1e-12 | 2.2e-12 | 3.0e-12 | 3.5e-11 | 84 |
| 0.1 | 9.90 | DOP853 | 1.1e-11 | 3.9e-12 | 2.9e-12 | 6.8e-11 | 21 |
| 0.1 | 9.90 | Radau | 1.4e-12 | 4.6e-13 | 2.3e-12 | 5.7e-12 | 513 |

(As for the linear model, the vacuum rows say little: the vacuum path is a quadratic in `t`,
which these methods integrate exactly apart from rounding.)

Worst over 54 2-D cases (`v₀` ∈ {20, 100, 1000} m/s, θ ∈ {15, 45, 75}°, `h` ∈ {0, 10} m,
`v_t` ∈ {5, 20, 100} m/s, default tolerances):

| Method | Flight time | Range | Energy residual | Invariant residual (none null) | Steps (median, max) |
|---|---|---|---|---|---|
| RK45 | 1.8e-11 | 2.7e-11 | 8.5e-11 | 7.7e-11 | 144, 360 |
| DOP853 | 3.0e-11 | 2.7e-11 | 1.6e-11 | 5.8e-10 | 36, 89 |
| Radau | 2.5e-12 | 2.7e-12 | 5.7e-12 | 2.1e-11 | 758, 1763 |

Vertical launches against the exact R3 values, worst relative error over 18 cases (`v₀` ∈
{5, 30, 300} m/s, `h` ∈ {0, 40} m, `v_t` ∈ {3, 20, 100} m/s, default tolerances):

| Method | Flight time | Apex time | Max height | Impact speed |
|---|---|---|---|---|
| RK45 | 1.2e-10 | 1.6e-9 | 2.7e-11 | 2.2e-10 |
| DOP853 | 1.2e-9 | 4.4e-10 | 2.3e-11 | 2.7e-9 |
| Radau | 6.4e-12 | 5.4e-12 | 3.5e-13 | 8.1e-12 |

The vertical errors of the explicit methods (up to ~10-30 × rtol) are larger than their 2-D
errors; this is consistent with the smoothness caveat at the vertical apex, but the cause was
not separated. Any single run's own residuals appear in its response under `diagnostics`.

**Earlier observations, kept for the record.** During planning, a scratch DOP853 integration
at 1e-12 agreed with R1-R3 to 5e-11 relative on four cases, and a learning-guide scratch RK4
(step 1e-4 s, tennis-ball values) closed the energy balance to 5e-15 of `E₀` with the correct
law and 0.15 with the wrong one. These checked the derivations, not SimForge's code.

### Replay tolerances
Declared in `_quadratic_tolerances` (`api/routes/physics.py`), one rule per stored field
(tested). Wherever a rule uses rtol, it uses **max(rtol, 1e-10)**: below 1e-10 rounding, not
the solver's error control, sets the accuracy. Measured in the slice 3 review by emulating
another CPU (each drag evaluation multiplied by 1 ± 1 or 2 ulp; 1728 reruns over speeds,
angles up to 90°, heights, drag, all methods, rtol 1e-13 to 1e-3): at rtol = 1e-13 results
moved by up to 1e-10 relative (a nearly vertical flight's range, DOP853) and one Radau energy
residual from 1.2e-13 to 6.5e-10, up to 650 times the unfloored rule. At rtol ≥ 1e-10 (the
default and the golden run) the floor changes nothing.

| Field | Rule | Reason (short) |
|---|---|---|
| `numerical.*` values | `10·(rtol·|x| + atol)` | an adaptive solver's step decisions can flip on another machine (the linear model's rule) |
| `numerical.n_steps`, `n_rhs_evaluations`, method, rtol, atol | exact | counts and copies of inputs |
| `terminal_speed`, `vacuum.*` | 1e-12 relative | closed forms; `null` must stay `null` |
| `diagnostics.max_energy_balance_residual` | absolute `10·(rtol + atol/v₀)` | the check's own accuracy scale |
| `diagnostics.max_invariant_residual` | absolute `10·(rtol + atol/min(vx₀, v_t))`; exact (`null`) for a vertical launch | the check's own accuracy scale |
| `diagnostics.drag_time_bound`, `flight_time_bound` | 1e-12 relative | closed forms and a Brent root converged to ~1e-15 |

### Known limitations
- Constant `C_d` (so constant `c`): no variation of drag with speed, no spin or lift,
  no buoyancy; the wind, if any, is steady and level. Validation shows the equations are solved, not that they describe a real ball.
- **No exact 2-D reference.** The 2-D evidence is consistency (R5, R6, R7, `c → 0`) and
  agreement with an independent integration, not a comparison with a true answer.
- **The per-run thresholds are empirical** (1e4 × the requested accuracy), measured on one
  machine on the grids above; not a theorem.
- **Exact step counts may differ on another CPU.** The counts are replayed exactly by design
  (a different step sequence is a different computation), so a replay on another machine can
  report `differs` on `n_steps` or `n_rhs_evaluations` alone; the emulation above deliberately
  leaves them out. On CI's runner the golden test (pinned digest, or every summary value within
  its declared rule, counts included) has passed for both quadratic cases on every run since
  PRs #13 and #14 (latest: PR #18, 2026-11-10); which of the two ways it passed is not recorded.
- **The invariant can switch between a number and `null` at extreme settings.** In a very long
  fall the true `vx` decays far below atol (to ~1e-85 m/s in a ~200 s fall), where the solver
  does not control its sign: on the pinning machine DOP853 dips to −9e-14 m/s (so `null`),
  another CPU may keep it positive. Both are correct, but a replay then compares a number with
  `null`, which no tolerance absorbs (`differs`).
- **The atol rule is conservative for slow launches.** It ties atol to `min(v₀, v_t)`, so a
  slow launch must use a small atol even where a larger one would have been fast and accurate;
  it was set on a grid of corners, not derived.
- **T_bound is loose**: up to ~7e5 times the flight time within the input limits (slice 2
  measurement; the planning estimate of ~100× was far too low). It is used only as the cap and
  inside the logarithm of the drag-time bound, and its looseness made the plan's guard refuse
  feasible runs. The drag-time bound's slack is at most a few tens (measured ≤ 27 on the
  1007-point grid), so the guard can still refuse a run whose true `S` is a little under 1e4.
- **The invariant residual dilutes early errors**: dividing by the largest `1/vx²` makes
  errors early in the flight, where `1/vx²` is small, count less.
- **Reopening a run does not restore `n_samples`** on either projectile page: the pages have
  no such field and send none, so the default 400 applies. A run saved through the API with another `n_samples`
  reopens with 400, which is a different question (different input hash); replay and
  recompute use the stored value.
- The hodograph-method literature was not checked.

---

## `physics.projectile.quadratic_angle_sweep` v1.0.1: range against launch angle with quadratic drag

Roadmap 2.2. The plan, with the decisions that changed while building, is
`docs/plans/ROADMAP_2_2_PLAN.md` ("Amendments after building", B1-B10). Learning guide:
Part 19. Engine: `backend/src/simforge/physics/projectile/quadratic_angle_sweep.py` (pure);
request and response at the end of `quadratic_schemas.py`; route and registry entry at the
end of `api/routes/physics.py`; endpoint `POST /api/v1/physics/projectile/quadratic-drag/angle-sweep`.

### What it computes
For fixed speed, height, mass, drag constant `c`, gravity and solver settings, the range is
computed at `n_angles` evenly spaced angles from 0° to 90° (10 to 361, default 91). There is
no formula for a quadratic-drag range, so **every point is one full 2.1 run**
(`quadratic_model.run`, the `physics.projectile.quadratic_drag` model above), with the setup
built exactly as the 2.1 route builds it. 0° from the ground is not run (no flight: range,
time and height exactly 0); 90° is exactly vertical (range exactly 0). The best grid point is
then refined by SciPy's bounded Brent search (`xatol = 1e-7°`) on its neighbouring interval,
and the grid point is kept if it beats the refinement. Reported alongside, all **exact**: the
drag-free range at every grid angle, the drag-free optimum `tan θ* = v₀/√(v₀² + 2gh)`,
`R* = (v₀/g)√(v₀² + 2gh)`, and the terminal speed `√(mg/c)` (`null` in vacuum).

Labels in the response: `ranges`, `flight_times`, `max_heights`, `best_angle_deg` and
`best_range` are **numerical**; `vacuum_*` and `terminal_speed` are **exact**;
`best_angle_uncertainty_deg` is an **estimate, not a bound** (below).

Symbols: `κ = c/m` (1/m), `v_t = √(mg/c)` (m/s), and the dimensionless drag strength
**`ε = κv₀²/g = (v₀/v_t)²`** (0 in vacuum; 0.41 at the 2.1 defaults `v₀ = 20 m/s`,
`c = 0.01 kg/m`, `m = 1 kg`).

### Mathematical results (proved on paper)
1. **RS1, vacuum.** `R(θ) = v₀cos θ·(v₀ sin θ + √(v₀² sin²θ + 2gh))/g`, maximal at the
   closed-form optimum above (45° and `v₀²/g` from the ground). Textbook.
2. **RS2, consistency.** Each sweep point *is* a single 2.1 run at that angle: true by
   construction (the sweep calls the 2.1 model), so it holds bit for bit on one machine.
3. **RS3, weak drag from the ground, first order in ε.**
   `R(θ) = (v₀²/g)·[sin 2θ − ε F(θ)] + O(ε²)` with
   `F(θ) = c s² + c³ s A + c(1 + s²)/4 − c⁵A/(4s)` (`c = cos θ`, `s = sin θ`,
   `A = asinh(tan θ)`), so
   `θ* = 45° − 6.0183°·ε + O(ε²)` and `R*/(v₀²/g) = 1 − 0.783976·ε + O(ε²)`, with
   `F(π/4) = 7/(8√2) + (3/16) ln(1 + √2)` and `F'(π/4) = (3√2 − ln(1 + √2))/8 = 0.420158`.
   **Provenance:** derived by hand for the 2.2 plan (regular perturbation of the vacuum path
   about its apex); independently re-derived by the slice 1 reviewer by a different
   perturbation route (agreement in `F(θ)` to 4.4e-16); **not checked against any literature
   source**. The `O(ε²)` remainder is **not bounded**, so how small ε must be for "weak" is not
   quantified.
4. **"The best angle is below 45° and falls as drag grows."** Since `F'(π/4) > 0`, the best
   angle from the ground is below 45° **to first order in ε** (proved for weak drag only). For
   stronger drag, from a height, and for "keeps falling as drag grows", the evidence is
   **observed** on measured grids (below), not proved.
5. **RS4, flatness.** Near the top `R(θ) ≈ R* − ½K(θ − θ*)²`, `K = |R''(θ*)|` (m/rad²). If the
   computed curve is within `ε_R` of the true one near the top, its maximiser lies within
   `2√(ε_R/K)` rad of `θ*`, *to the quadratic approximation*. This is the basis of `u` below;
   the step from it to `u` uses an unproved error scale, so `u` is not a proved bound.

### The accuracy estimate u (an estimate, not a bound)
`u = 2√(ε_R/K)` in degrees, with `ε_R = 10·(rtol·R̂ + atol)` (the project's solver-error
scale, **not** a proved bound on the solver's global error) and `K` from the grid's second
difference at the best grid point. `null`, with the reason in `best_angle_note`, when the best
grid point is at an edge (no centred difference) or the grid curve is not bent downwards
there. **Observed to be pessimistic** by orders of magnitude (below): the solver's
error is smooth in the angle, so it shifts the peak far less than `ε_R` allows. The app shows
the best angle as "42.98° ± 0.002° (estimate)".

### What is tested
Every expected value comes from an independent source: closed forms written out in the tests,
the linear model's exact solution at `b = 0` (a different code path), 50-digit `decimal`
evaluations, `scipy.integrate.quad`, or a test-local DOP853 integration with its own
right-hand side and landing event (`rtol = atol = 1e-13`). Files:
`backend/tests/physics/weak_drag_reference.py` (the RS3 helper, test-side only) and
`test_weak_drag_reference.py`; `backend/tests/physics/test_quadratic_angle_sweep.py`;
`backend/tests/api/test_quadratic_angle_sweep_api.py` and
`test_quadratic_angle_sweep_limits.py`.

| Ref. | Check | Reference | Tolerance (justified in the test) | File |
|---|---|---|---|---|
| RS1 | Vacuum range at one angle: `v₀² sin 2θ/g`, a hand-worked case from 15 m, horizontal launch `v₀√(2h/g)`, exactly 0 at 90° and at 0° from the ground; matches the linear model at `b = 0` | Textbook; hand-worked; independent code path | rel 1e-14 / 1e-15; exact | `test_quadratic_angle_sweep.py` |
| RS1 | Vacuum optimum: 45° and `v₀²/g`; a hand-worked case from 15 m; lower from greater heights; slope 0 and curve bending down there (central differences); matches the linear sweep's refined optimum at `b = 0` | Closed form; independent search | rel 2ε to 1e-12; 1e-5° | `test_quadratic_angle_sweep.py` |
| RS1 | Vacuum sweeps (h = 0 with all three methods on 91 angles; h = 1, 10, 100, 1000 m with DOP853 on 31): every point to rel 1e-13, best angle to 1e-5°, best range to rel 1e-13 | Closed form | measured ≤ 5.8e-15 rel per point; best angle ≤ 1.85e-6° | `test_quadratic_angle_sweep.py` |
| RS1 | `u` in vacuum equals `2√(ε_R/4R*)` | `K = 4R*` from `sin 2θ` | rel 1e-3 | `test_quadratic_angle_sweep.py` |
| RS2 | Every grid point and every refinement run is bit-identical to an independent single 2.1 run; the sweep's evaluation count is their sum (DOP853, RK45) | The 2.1 model | exact | `test_quadratic_angle_sweep.py` |
| RS2 | Over HTTP: every point equals a separate 2.1 request at that angle | The 2.1 endpoint | exact | `test_quadratic_angle_sweep_api.py` |
| RS3 | `F(π/4)` and `F'(π/4)` follow from `F`'s definition; the float coefficients match 50-digit closed forms; `F` matches a 50-digit evaluation and quadrature of the J integrals | 50-digit `decimal`; `quad` | ≤ a few ε | `test_weak_drag_reference.py` |
| RS3 | First-order range, best angle and best range leave an `ε²` residual against the independent integration | Independent DOP853 at 1e-13 | fitted slope 2 | `test_weak_drag_reference.py` |
| RS3 | **Order test on the sweep** (ε = 5e-3, 1e-2, 2e-2, 4e-2): residuals from the first-order angle and range shrink like ε² | `weak_drag_reference.py` | slope 2 ± 0.3 (angle), 2 ± 0.1 (range); measured 1.986 and 1.983 on the 11 angles the test uses (1.983 and 1.983 on 91) | `test_quadratic_angle_sweep.py` |
| RS3 | **Wrong-coupling mutant** (`−κ|vx|vx`, `−κ|vy|vy`) fails the order test | Mutation | slopes < 1.5; measured 1.010 and 1.047 | `test_quadratic_angle_sweep.py` |
| RS4 | Best angle and range at stronger drag (c = 0.01 kg/m with DOP853 and RK45 on 91 angles; c = 0.1, 1 kg/m and from 5 m on 31; Radau on 10) against the independent integration, its optimum polished by a least-squares cubic through 21 ranges | Independent DOP853 at 1e-13 | error ≤ u **and** ≤ 2e-5°; range rel `10·(rtol + atol/R)` | `test_quadratic_angle_sweep.py` |
| RS5 | 0° from the ground is "no flight" (no solve, all exactly 0); 0° from a height is a real flight; 90° lands at exactly 0 and is checked against the exact vertical flight by its 2.1 run | Exact | exact | `test_quadratic_angle_sweep.py` |
| RS5 | Best angle falls as drag grows, from the ground, at 8 drag values from 0 to 1 kg/m (**observed**, labelled so) | Physical property | strict ordering | `test_quadratic_angle_sweep.py` |
| RS6 | Every 2.1 check passes in every run of the RS1 sweeps from the ground and the RS4 sweeps (10 sweeps, all methods) | The 2.1 per-run checks | as 2.1 | `test_quadratic_angle_sweep.py` |
| — | Aggregated checks report the worst run and its angle (recomputed from single runs); a planted failing run fails its aggregate; the mutant fails energy and invariant | Independent single runs; mutation | exact | `test_quadratic_angle_sweep.py` |
| — | Edge: best grid point at 0° (v₀ = 10 m/s from 1e5 m) gives `u = null` with the reason, 0 interior peaks, and Brent still finds the closed-form optimum | Closed form | 1e-5°; rel 1e-13 | `test_quadratic_angle_sweep.py` (the null `u` and its reason also over HTTP, in `test_quadratic_angle_sweep_api.py`) |
| — | Peak count 1 on a real curve; a planted two-peak force is flagged (not passed); the grid point is kept when it beats the refinement (Brent replaced by a stand-in) | Construction | exact | `test_quadratic_angle_sweep.py` |
| — | The stiffness guard refuses an explicit method **before any solve** and names the worst angle; the budget refuses between runs, deterministically, with the same message twice; the default sweep fits the budget with both explicit methods | Construction; independent single-run counts | exact | `test_quadratic_angle_sweep.py` |
| API | Complete labelled response; drag lowers the best angle and range; `c v_t² = mg`; vacuum from the ground and from a height; launch angle ignored in results and hash; NaN/±Infinity and invalid inputs rejected; identical inputs give identical hashes; one tolerance rule per stored field, each replaying `identical`; the best-angle rule is `max(1e-5°, u)`; the value rules survive emulated last-bit differences (4 cases) | Closed forms; contract | as stated | `test_quadratic_angle_sweep_api.py` |
| Limits | The 2.1 rules checked at the smallest flown angle (prefix "at the sweep's smallest angle …°"), worked by hand at their boundaries; **corners** of (mass, speed, `c` = 0 or largest, `g`, height) × three methods × tightest and loosest tolerances on 10 angles: a result or an explained 422, never a 500, each under 25 s, the budget refusal exercised | Contract | as stated | `test_quadratic_angle_sweep_limits.py` |

**Registry and reproducibility:** a case appended to `tests/api/test_registry.py` (RK45,
`c = 0.02 kg/m`, h = 2 m, 31 angles), so the registry, replay, recompute and golden-digest
tests pick it up; one golden entry appended to `tests/api/golden_runs.json`, the existing
entries unchanged; two headline cases in `test_experiment_log.py`. Frontend: Vitest for the
panel, export, compare and overlay, and Playwright (`e2e/quadratic.spec.ts`, two cases in
`e2e/stored-fields.spec.ts`).

### Per-run checks shown in the app
One row per 2.1 check id, **aggregated over every run of the sweep**: failed if any run
failed; otherwise **no verdict** (`null`) if any run's threshold was uninformative (v1.0.1,
see the 2.1 section; the note counts those runs); otherwise passed. Value and threshold from the run with the largest value/threshold (thresholds
differ per angle), and the note names that angle, the number of runs and those where the check
was unavailable (for example the invariant at 90°). Two of the sweep's own: **interior peaks
on the grid** (expected 1, observed in every case measured; more than 1 is shown as not passed,
because Brent searches only next to the best grid point and may have found a local maximum),
and **runs and solver evaluations** against the budget (informational).

### Observed accuracy and cost (one machine)
Intel Xeon @ 2.10 GHz, linux-x86_64, Python 3.12.3, NumPy 2.5.4, SciPy 1.18.1. Observed, not
guaranteed for other inputs or machines.

- **Best angle against the independent reference** (default tolerances `rtol = atol = 1e-10`,
  v₀ = 20 m/s): 1.2e-7° to 3.4e-6° on the six cases measured in slice 2 (all on 91 angles; the
  largest RK45 at c = 0.1 kg/m), 2.0e-8° to 8.5e-7° on the seven cases now in the tests; the
  best range within 1.5e-11 relative. `u` in the seven tested cases was 2.0e-3° to 3.0e-3°
  (recomputed 2026-10-29), so at least ~2300 times the observed error in each of those seven.
- **Vacuum:** every point within 5.8e-15 relative of the closed form; the best angle within
  1.85e-6° (Brent's stall on a flat top; the plan estimated 7e-7°).
- **Weak drag:** the sweep's residuals from the first-order formula shrink like ε² (fitted
  slopes 1.983 and 1.983); at the 2.1 defaults (ε = 0.41) the first-order angle is 42.55°
  against 42.98° computed: 0.43° off, so ε = 0.41 is not "weak".
- **Best angle against drag** (planning scratch with the independent integration, v₀ = 20 m/s,
  0.5° grid then Brent, 10 values of ε from 1e-3 to 1e3): one interior peak in all 30 cases;
  from the ground 44.994° → 40.98° → 20.34° at ε = 1e-3 → 1 → 1e3, falling throughout; from
  h = 5v₀²/g nearly flat between ε = 1 and 3 (12.549° → 12.527°).
- **Default sweeps, 91 angles, measured 2026-10-29** (a scratch script calling
  `run_angle_sweep`; v₀ = 20 m/s, m = 1 kg, h = 0, default tolerances):

| c (kg/m) | Method | Best angle | Best range (m) | u (estimate) | Runs | RHS evaluations | Wall time |
|---|---|---|---|---|---|---|---|
| 0 | DOP853 | 45.000001° | 40.788649 | 1.83e-3° | 109 | 6 518 | 0.19 s |
| 0 | RK45 | 45.000000° | 40.788649 | 1.83e-3° | 96 | 2 790 | 0.14 s |
| 0 | Radau | 45.000000° | 40.788649 | 1.83e-3° | 96 | 3 503 | 0.45 s |
| 0.01 | DOP853 | 42.975833° | 31.399867 | 1.96e-3° | 98 | 16 675 | 0.29 s |
| 0.01 | RK45 | 42.975832° | 31.399867 | 1.96e-3° | 98 | 22 876 | 0.45 s |
| 0.01 | Radau | 42.975834° | 31.399867 | 1.96e-3° | 100 | 189 011 | 5.63 s |

  (Wall time includes a single process's warm-up; one run each.)

### Input limits and the work budget
- **Inputs:** the 2.1 parameters and solver settings with the 2.1 field bounds; `n_angles`
  10 to 361. The request is valid if and only if a 2.1 request with the same parameters and
  solver is valid **at the sweep's smallest flown angle** (0° from a height, else the first
  grid step 90°/(n − 1)); refusals say where they were checked. Why that suffices: the
  drag-rate and atol rules do not depend on the angle, and the drag-free flight time grows
  with it. From the ground, Brent can fly angles below the first grid step (seen at
  v₀/v_t = 1e5 on 10 angles: a refinement run at 4.7°); there the 1 µs rule still holds,
  because a sub-microsecond flight at θ ≥ 1° forces ε ≤ 0.29 by the drag-rate rule, i.e. weak
  drag with its best angle near 45° (that last step **observed**: the lowest best angle from
  the ground at the strongest drag allowed was 9.6°). The request's own launch angle is
  ignored (and not hashed).
- **Stiffness guard:** before any solve, the 2.1 drag-time bound is computed at every grid
  angle, and an explicit method is refused (422) if any exceeds 1e4, naming the worst angle;
  refinement angles are guarded again inside each run.
- **Work budget: 3e5 right-hand-side evaluations** over the whole sweep, a server constant
  (not a request field), checked after each run, so at most one run in progress overshoots.
  Counted in evaluations, not seconds, because a count is reproducible on one machine and a
  timeout depends on load. **Justification (measured, 540 sweeps of 91 angles; grid in the
  comment at `MAX_SWEEP_RHS_EVALUATIONS`):** the browser reaches the API through the Next.js
  proxy, which gives up after 30 s by default; at 3e5 the slowest refusals took 11.4 s (Radau,
  rtol = 1e-13), so a machine about 2× slower still answers in time, while 5e5 took 19.4 s.
  3e5 admits every sweep at the 2.1 defaults with every method.

### Replay tolerances
Declared in `_quadratic_sweep_tolerances` (`api/routes/physics.py`), one rule per stored field
(tested), with `rtol' = max(rtol, 1e-10)` as in 2.1. Derived or checked by last-bit
emulation (each drag evaluation × (1 ± 1 or 2 ulp); 892 reruns of 223 sweeps, v₀ ∈ {1, 10,
20, 300} m/s, c from 0 to 1 kg/m, h from 0 to 1e5 m, all methods, rtol 1e-13 to 1e-6, 10 to
361 angles).

| Field | Rule | Reason | Largest fraction used in the emulation |
|---|---|---|---|
| `best_range` | `10·(rtol'·|x| + atol)` | the 2.1 solver rule; an angle error of 1e-5° changes a flat-top range only by ~1e-14 relative | 0.0023 |
| `best_angle_deg` | absolute `max(1e-5°, u)` (1e-5° when `u` is null) | the run's own estimate, floored by the linear sweep's rule for Brent's stall | 0.08 |
| `best_angle_uncertainty_deg` | relative `(rtol'·R + atol)·u²/(2(rtol·R + atol)Δ²)` (u, Δ in rad); `null` must stay `null` | `u` comes from a second difference `d₂`; each range moving by `dR` moves `d₂` by ≤ 4dR and `u` by ≤ 2dR/|d₂| relative, with |d₂| recovered from `u` | 0.0025 (3.4e-6 relative); the best grid point never moved |
| `vacuum_best_*`, `terminal_speed` | 1e-12 relative; `null` stays `null` | closed forms | — |
| `n_rhs_evaluations` | exact | a count: a different step sequence is a different computation | changed in 479 of 892 reruns (see limitations) |

### Known limitations
- **Every limitation of the 2.1 model applies at every angle** (constant `C_d`, no spin, lift,
  wind or buoyancy; no exact 2-D reference; empirical per-run thresholds).
- **Exact evaluation counts across CPUs.** `n_rhs_evaluations` is replayed exactly and sums
  ~100 runs: in the emulation it changed in **479 of 892** reruns, so a replay on another CPU
  will often report `differs` on that count alone. For the same reason, a sweep very near the
  budget could be admitted on one machine and refused on another.
- **No rate limit or concurrency cap** (slice 3 security review). One sweep can hold a worker
  for ~11 s, so a burst of requests would slow every request. Not changed (no authentication or
  new services in scope); a deployment decision for the author.
- **Radau at 91 angles is often refused.** In the budget measurement Radau completed 30 of 60
  cases at the default tolerances and 12 of 60 at (1e-13, 1e-14); at the 2.1 defaults it is
  admitted (1.9e5 evaluations, ~6 s). Use fewer angles, a looser tolerance, or an explicit
  method where the guard allows.
- **`u` is an estimate, not a bound,** and pessimistic by orders of magnitude; the error scale
  `10·(rtol·R + atol)` is a convention, not a proved bound.
- **Local maxima.** Brent searches only next to the best grid point; one interior peak was
  observed in every case measured, which is evidence, not a proof. The peak-count check makes
  a second peak visible; it does not fix it.
- **Peak count with exact ties.** A peak is a grid point *strictly* above both neighbours, so
  a flat top made of two exactly equal grid ranges counts 0 peaks, and the check's note then
  suggests the best point is at an edge, although the curve has one interior peak.
- **"Falls as drag grows" is observed only** (from the ground on measured grids; nearly flat
  between ε = 1 and 3 at large heights), and "below 45°" is proved only to first order in ε.
- **The RS3 formula is not checked against the literature,** and its `O(ε²)` remainder is not
  bounded.
- **UI:** "Maximum range" has no "(numerical)" tag in the shared sweep panel (on either page);
  the sweep's notes appear twice under Validation. A sweep shows "Sweeping…" with no progress.

---

## `physics.oscillator` (roadmap 2.3, done): exact solution (slice 1), numerical solve and checks (slice 2), API (slice 3), page (slice 4)

Plan and decisions: `docs/plans/ROADMAP_2_3_PLAN.md` (D1-D17, grilling record G1-G4 and the
slice-1 amendments). The model is `m ẍ + b ẋ + k x = F₀ cos ωt`. Slice 1 is the **exact
solution** (`backend/src/simforge/physics/oscillator/analytical.py`, pure); slice 2 the
**numerical solve** checked against it (`numerical.py`, `model.py`, `schemas.py`; see the
slice 2 section below); slice 3 the endpoint `POST /api/v1/physics/oscillator/simulate`;
slice 4 the page `/physics/oscillator`.

### What is exact, and how it is evaluated
- **Proved (closed forms):** the steady state A, δ; the transient in one unified form for
  under-, critically and over-damped motion; the undamped driven "beat" form (exact at ω = ω₀,
  where the motion grows linearly); the amplitude peak ω_r and A_max (only when ζ < 1/√2); the
  half-power width 2γ of the power resonance curve (so Q = ω₀/Δω exactly); the free-decay ratio
  e^{−γT_d} per period. The IB's Q ≈ 2π × energy stored / energy lost per cycle is approximate
  and is labelled so wherever it appears.
- **Evaluated in floating point, with three traps avoided:** (i) the textbook 0/0 at critical
  damping (a sinc keeps one formula continuous through ζ = 1); (ii) overflow of e^{−γt}cosh βt
  for heavy damping (a two-exponential form with the slow rate written ω₀²/(γ + β), not γ − β);
  (iii) the near-cancellation of two huge terms when undamped driving is close to resonance (the
  beat form). The regime label is exact: q = ω₀² − γ², the detuning and ζ come from exact
  rational arithmetic on the float inputs, so "critically damped" means exactly b² = 4mk.
- **The scale X** (author's decision, 2026-11-03): X = √(x₀² + (v₀/ω₀)²) + D is a **proved
  upper bound** on |x(t)| over the run, from the inputs only: the free part never gains energy,
  and D is the smallest of six proved caps on the motion driven from rest (f·T²/2; a damped
  Duhamel cap; f/ω₀² and a creep cap when q ≤ 0; f/ω₀²·coth(πγ/2ω_d) when q > 0; the undamped
  beat or linear-growth cap; A plus a transient bound). Scan of 6000 adversarial cases (review):
  no violation; the motion reaches 0.58-1.0 of X in the tests.

### Limits introduced by this slice (measured, not assumed)
- **Q ≤ 1e4 when b > 0** (author's decision A, reversing G3). Near resonance the exact formula
  subtracts two terms of size A, so its rounding error relative to the motion actually reached
  grows like ε·Q. Measured against a 90-digit reference: 4.6e-12 at Q = 1e4 (1000 cycles), while
  extreme light damping gave nonsense (b = 1e-300: 1.6e290 m instead of 2.4e6 m). b = 0 is
  allowed: its beat form does not subtract.
- **Minimum duration max(ω₀, ω, γ)·T ≥ 1** (to be enforced at the API in slice 3). Below it the
  same subtraction meets a tiny motion (≈ f·t²/2): measured 1.4e-8 of X at 1e-3 of the edge,
  ≤ 1.5e-14 of X at the edge except Q = 1e4 at resonance (5.8e-12, the Q term).
- **Error model** (measured, 90-digit reference): error ≈ c·ε·(Q + ω₀T + A/X + 1)·X with
  c ≤ 1.5; tests assert c = 4. Worst state error with Q ≤ 100: 8.95e-15 of X.

### What is tested (`backend/tests/physics/test_oscillator_analytical.py`; 317 tests)
- **Independent references:** a 90-digit `decimal` evaluation of the textbook branch formulas
  (`tests/physics/oscillator_reference.py`, own series for sin, cos and π, no shared code), a
  tight DOP853 integration with its own right-hand side, Gauss-Legendre quadrature of the energy
  balance, and hand-derived closed values.
- **Identities:** the ODE residual and initial conditions; successive maxima T_d apart with
  ratio e^{−γT_d}; half-power width 2γ; the steady-state power identity ½F₀ωA sin δ = ½bω²A²;
  energy conservation when b = F₀ = 0; continuity across ζ = 1, as b → 0 and through ω = ω₀
  with b = 0; each of traps (i)-(iii); every cap of X and |x| ≤ X.
- **Mutation testing** (scratch, not in the repository): 22 planted bugs, all caught, including
  γ − β for the slow rate, float arithmetic for q, a halved cap and a missing finiteness check.

### Slice 2: the numerical solve and its per-run checks
- **What is solved (numerical):** SciPy `solve_ivp` (RK45, DOP853 or Radau) on the
  dimensionless equation, τ = ω₀t, ξ = x/X, η = v/(ω₀X) (velocity scale V = ω₀X, the author's
  decision of 2026-11-09), with the damping work integrated from b·v² and the drive work from
  F₀cos(ωt)·v, never from the force. So `atol` is a fraction of X (and of V, and of kX² for the
  works) at every scale. Maxima of x come from an event on v = 0 (the start is never one).
- **Per-run checks** (each a measured threshold, below): displacement error max|x − x_exact|/X
  and velocity error max|v − v_exact|/(ω₀X) at the step nodes against the exact solution;
  the energy balance KE + PE + W_damp − W_drive = E₀ (exact for the true motion) /kX²; for a
  free underdamped run, the time between the first two maxima against T_d and their ratio
  against e^{−γT_d} (both exact identities, OR4); informational: the transient left at the end
  as a fraction of A (exact, evaluated as the free motion it is, not as x − x_p), and the cost.
  A threshold above 1 cannot fail within the scale: the check then has no verdict
  (`passed = null`) and is labelled uninformative, as in the quadratic-drag model. A free
  underdamped run whose first two maxima cannot be used says so in an informational row
  (`free_decay_not_checked`), decided from the computed maxima.
- **A drive that is off limits nothing** (review 2026-11-10). With F₀ = 0 the drive frequency
  multiplies a force of exactly 0, so the cycle count T·max(ω₀, ω)/2π, the minimum duration
  and the ω ≤ 100 ω₀ rule use ω₀ alone. Before, an inert ω could refuse a free run (above 500
  cycles), loosen every threshold (they grow with the cycles) or admit a too-short run.
  Tested: a free run is identical, number for number, for ω = 0 and ω = 100 ω₀.
- **Stiffness guard:** RK45 and DOP853 are refused before any solve when the fastest
  eigenvalue times the duration, (γ + β)T overdamped and ω₀T otherwise, exceeds 1e4.
- **Thresholds, measured** (one x86_64 VM, Python 3.12.3, NumPy 2.5.4, SciPy 1.18.1; 1608 runs
  inside the limits: the 113-case corner grid of 3 methods × 4 tolerance pairs × 4 regimes ×
  free/driven plus the Risks corners, 55 runs of 100 cycles, 840 free decays with ζ from 0.01
  to 0.99, 600 seeded random runs with ζ 0 to 1e3 and ω/ω₀ 0 to 100). Form:
  `F (rtol + atol)(1 + cycles) + floor`, F the smallest 1-2-5 value at least 10× the worst
  need. F = 50 (displacement), 500 (velocity), 2e4 (energy); worst value / threshold 0.10,
  0.064 and 0.067 on the 1608 measured runs. The floor is 1e-9 (≥ 100× the exact solution's
  own worst error, 5.8e-12 of X), except **5e-9 for the displacement** (below). The cycles
  term is measured, not assumed: displacement error/(rtol + atol), undamped, default pair,
  was 75 at 100 cycles and 747 at 1000 (DOP853), 182 and 1820 (RK45).
- **The displacement floor, measured at the corner the 1608 runs missed** (review
  2026-11-10; same machine): undamped, from rest, ω = 100 ω₀, 500 cycles, tightest pair.
  DOP853 7.33e-10 of X (5.4e5 evaluations), RK45 3.0e-11, Radau 1.1e-10; at ω/ω₀ = 99, 50
  and 10, DOP853 gave 3.3e-10, 5.8e-10 and 3.7e-11. RK45 and Radau show the exact solution is
  good to ≤ 3e-11 there, so the 7.3e-10 is DOP853's own accumulated rounding at rtol = 1e-13,
  which no (rtol + atol) term covers. With a floor of 1e-9 the value / threshold was 0.195
  (margin 5.1×); 5e-9 is the smallest 1-2-5 floor that restores 10× (0.094). 16 runs, one
  machine; not a bound.
- **The free-decay checks count cycles to the second maximum only** (review 2026-11-10): the
  two maxima lie within 2T_d, i.e. 2ω₀/ω_d natural cycles, so their thresholds use
  min(cycles, 2ω₀/ω_d) and no longer loosen with the length of the run. Re-measured for that
  form on 1680 free decays (ζ 0.01 to 0.99, five starts, three methods, four pairs, runs of 3
  and 40 damped periods; 630 had no resolvable second maximum): worst need 274 (period) and
  2.04 (ratio), so F = 5e3 (period) and 50 (ratio).
- **Radau's cost at that corner** (input for slice 3's evaluation budget): 792 s and 2.4e7
  evaluations at the tightest pair, 133 s and 4.4e6 at the default pair; DOP853 2 to 4 s,
  RK45 3.6 to 15.5 s.
- **The energy factor is set by fast drives.** At ω = 100ω₀ the speed reaches 50 V, so the
  energy in motion is ~1250 kX² and a relative error of ~1e-9 is ~1e-6 kX² (the grid's RK45
  corner was 0.994 of the provisional threshold). F = 2e4 covers it, but is ~800× loose for
  runs whose speed stays below V. Normalising by the energy in motion instead is an open
  question for the author.
- **Free-decay checks need a resolvable second maximum** (x₂ ≥ 1e-3 X): near critical
  damping the motion has decayed to nothing by then, and the located time is set by the
  tolerance (a correct solve gave 1e9 × (rtol + atol) at ζ = 0.9 without this rule).
- **N_max = 500 cycles** (D6 said 1000, provisional): at the default settings (DOP853,
  rtol = atol = 1e-10) 500 cycles took 0.8-1.4 s and 1000 cycles 1.7-2.5 s (D6: ≤ 2 s).
  Other settings are slower at 500 cycles: DOP853 at the tightest pair 2.4-3.4 s, RK45 2.4-4.5
  s, Radau 4.9-8.2 s (middle pair) and 36-78 s (default pair, above the 30 s proxy limit). A
  cycle limit alone cannot bound Radau's time; that rule is an open decision for slice 3.
- **Tested** (`backend/tests/physics/test_oscillator_numerical.py`, 84 tests;
  `test_oscillator_model.py`, 166 tests; constants in `oscillator_thresholds.py`): agreement
  with the exact solution in every regime at the tightest pair; the error falls as the
  tolerance tightens; scaled and SI states agree to 4ε; unit invariance (m, k, b, F₀ × 1024);
  dense output at the nodes; works exactly 0 when F₀ = 0 or b = 0; a wrong damping law
  (−b·v·|v|/V) fails the energy balance and the displacement check while the true one passes;
  maxima against OR4; the corner grid; the diagnostics recomputed independently from the
  nodes; nulls when undriven, undamped or overdamped; the guard refusing before any solve and
  naming its number; the steady state and resonance curve against their formulas.
  `test_oscillator_free_runs.py` (22 tests, review 2026-11-10): the free-run rules above at
  hand-worked boundaries; the resonance curve contains its peak (A_max = f/(2γω_d) at
  ω_r, to rel 1e-12) with points within γ on both sides for Q = 5, 100, 1e4 and ω up to
  100 ω₀; the free-decay thresholds do not change when the run is 40 times longer; the
  `free_decay_not_checked` row.
- **The resonance curve contains its peak.** The 241 evenly spaced frequencies have a spacing
  of at least ω₀/80, while the peak is 2γ = ω₀/Q wide, so for light damping or a fast drive
  the even grid stepped over it. The curve now adds ω_r and points at ω_r ± γ·{¼, ½, 1, 2, 4,
  8, 16, 32}; every point is still the exact formula.

### Slice 3: the API, its limits and the run-cost rule
- **Run-cost rule (measured, one machine: x86_64, Python 3.12.3, NumPy 2.5.4, SciPy 1.18.1).**
  `model.MAX_RUN_RHS_EVALUATIONS = 400 000` right-hand-side calls per run, counted inside the
  right-hand side (Radau's finite-difference Jacobian columns included), so a solve over it
  stops at the budget and is refused (422) naming the budget, a looser tolerance, fewer
  cycles and another method. Evaluations at 500 cycles, m = k = 1 (the corners test's cost
  corners), default pair (1e-10, 1e-10) / tightest pair (1e-13, 1e-14):

  | Corner | DOP853 | RK45 (default) | Radau (default) | Radau (loosest) |
  |---|---|---|---|---|
  | free, undamped | 126 617 / 328 667 | 409 820 | 1 531 002 | 650 |
  | free, Q = 1e4 | 125 927 / 328 202 | 405 116 | 1 531 002 | 643 |
  | ω = 100ω₀, ζ = 0.05 | 186 548 / 401 231 | 257 564 | 2 499 081 | 68 727 |
  | ω = 100ω₀, undamped | 252 728 / 537 827 | 317 786 | > 2.5e6 | 95 039 |
  | ω = ω₀, Q = 1e4 | 116 777 / 318 257 | 353 570 | 1 252 577 | 83 |
  | ω = ω₀/100, Q = 1e4 | 119 717 / 329 882 | 361 730 | 1 643 922 | 669 |
  | γ = 1e4 (stiff) | refused by the guard | refused | 472 | 104 |

  Cost per call: DOP853 7-10 µs, RK45 10-14 µs, Radau 28-31 µs, so Radau sets the wall time
  at the budget: a run reaching it (Radau, tightest pair, ω = 100ω₀; 792 s unbounded) is
  refused after 11.4-11.7 s, inside the 30 s proxy limit with room for a machine ~2× slower
  (2.2's sweep budget was chosen the same way). **Admitted:** DOP853 at the default pair
  everywhere and at the tightest pair where ω₀ is the fastest motion; RK45 at the default pair
  with a drive; every method at the loosest pair; Radau on stiff runs. **Refused:** RK45 free
  runs at the default pair, DOP853 at the tightest pair with ω = 100ω₀, Radau at the default
  or tightest pair on 500 cycles. The corners test (`test_oscillator_limits.py`) ran 116
  requests and refused 7 (3 over budget); slowest request 11.74 s (the Radau refusal above),
  under its 25 s ceiling. Not a timed assertion beyond that ceiling.
- **Radau's Jacobian overflow (found by the corners test).** SciPy's finite-difference
  Jacobian multiplies the step factor of a column the right-hand side does not depend on (the
  two works) by 10 at every recomputation; a run that recomputes it a few hundred times
  overflows (m = 1e-6 kg, k = 100 N/m, ζ ≈ 1, ω ≈ 1e4 rad/s, 500 cycles, Radau at rtol = 1e-3,
  atol = 0.1). The solve runs under `np.errstate(over="raise")` and such a run is refused
  (422) naming a smaller atol or another method; both were checked on that motion (atol =
  1e-3: 23 567 evaluations; DOP853 at the loosest pair: 13 193)
  (`tests/physics/test_oscillator_overflow.py`). An analytic Jacobian would remove the cause;
  not done, as it changes Radau's numerics that slice 2's thresholds were measured with.
- **Smallest motion (2026-12-10).** The checks divide by the scale X, by k X² and by the
  steady amplitude A; below ~1e-154 m their squares underflow to 0 and a run gave a 500 (found
  by a fuzz test, e.g. x₀ = 1e-170 m). The request now refuses X < 1e-50 m, and A < 1e-50 m when
  there is a steady state, the floor the 2.4 methods study already used (shared constant
  `schemas.MIN_AMPLITUDE`). Tested in `test_oscillator_limits.py` with the failing inputs and
  x₀ = 1e-49 m accepted with every check passing.
- **Tested** (`tests/api/test_oscillator_api.py`, `test_oscillator_limits.py`,
  `tests/physics/test_oscillator_run_cost.py`, the appended registry case and golden run):
  the response against textbook formulas for the three presets, overdamped and critical
  runs; nulls as strict JSON; the D12 summary and replay tolerances; NaN/±Infinity and every
  single-field bound and combined rule refused with its number and nothing stored; the
  budget's counter stopping the solve at the budget. **Observed (reported, not asserted):** at
  the unit corner m = k = 1e-6, γ just under 1e4, F₀ = 1e6 N, ω = 0, shortest duration,
  Radau at the default pair the displacement check fails, and (the test writer's observation, not re-run by the tick) with DOP853 the energy-balance check fails.

### Slice 4: the page (`/physics/oscillator`)
No new physics: the page shows the backend's numbers and does not compute any of them. All
items below are **tested** (Vitest and Playwright, 2026-11-17 journal); none is proved.
- **Tested (Vitest, `OscillatorLab.test.tsx`, `lib/oscillator/fields.test.ts`):** the form's
  eight fields come from the OpenAPI schema with the backend's defaults and single-field
  limits, and every default passes its own validation; the three presets (Simple, Damped,
  Driven) only fill fields and send nothing until Run; invalid input is blocked without a
  request; every number in Results is labelled numerical, exact or formula; the derived
  quantities carry units; the nulls of D12 (undriven: no steady state; b = 0: no Q and no
  steady state; overdamped: beta but no damped frequency or period) are shown as absent, never
  as 0; the checks appear under Validation; results are marked out of date when an input
  changes; the server's 422 reason is shown; displacement (numerical solid, exact dashed,
  envelope dotted) and energy charts are drawn, no envelope when the backend sends none; the
  resonance chart appears only when F0 > 0 with this run marked, otherwise an explanation.
  The full Vitest run was 270 passed.
- **Tested (Playwright, `e2e/oscillator.spec.ts`, 5 tests; 7 passed with the 2 stored-fields
  cases):** the page is reached from the nav link and the home-page card; the Simple preset
  shows w0 = sqrt(k/m) with no Q and no steady state; the Damped preset shows gamma, zeta, Q
  and the damped period from their formulas; the Driven preset at resonance shows A = F0/(b w0)
  and a phase lag of pi/2; a pinned reference run appears on the displacement and energy
  charts. These assertions compare the page with textbook formulas, not with the code's own
  output.
- **Not shown by these runs:** the "red before" Playwright run (red was shown under Vitest
  only), and any visual judgement of the charts beyond what the tests assert. The first
  `npm run build` of the tick failed with a Next.js security notice and passed on retry.
- **Decision (reversible):** the Driven preset is b = 0.5, F0 = 1, omega = 5 (= sqrt(k/m)),
  chosen so the steady state is at resonance.

### Limitations
- Measurements are from one machine (Python 3.12, NumPy 2.5.4, SciPy 1.18.1); run times vary
  by up to ~1.5× on it.
- Inside the limits, the exact solution's worst error is at Q = 1e4 near resonance (≈ 6e-12
  of X); the checks' floor (1e-9) allows for it.
- The checks' thresholds come from 1608 runs, not a proof: the global error of an adaptive
  solver is not bounded by its tolerances.
- The energy check is loose for slow motions (see above), and the free-decay checks are absent
  when the second maximum is below 1e-3 X (the run then says so).
- X is a bound, not the size of the motion: for a heavily damped run started with a velocity
  the motion stays below X by a factor of about ζ (X uses √(x₀² + (v₀/ω₀)²), which ignores
  the damping), so errors relative to X look smaller than errors relative to the motion.
- The decay envelope is a correct bound but uninformative near critical damping; the page
  draws it only when the backend sends one (only for underdamped runs: none undamped, critically damped or overdamped).

## `physics.oscillator.integrators` v1.0.0: oscillator methods study (roadmap 2.4, slice 2)

Euler, RK4, symplectic Euler (kick then drift) and velocity Verlet on x'' = −ω²x (undamped,
undriven), `POST /api/v1/physics/oscillator/integrators`. Code:
`backend/src/simforge/physics/oscillator/integrator_{study,schemas,model}.py`, built on the
slice-1 `numerics/` (above). Formulas R1-R7: `docs/plans/ROADMAP_2_4_PLAN.md`.

### What it computes
- **Orders** (measured): each method at each dt over **one period** T = 2π/ω, N = ⌈T/dt⌉,
  h = T/N. The fitted error is the scaled phase-space error
  e(h) = max_n √((x_n − x(t_n))² + ((v_n − v(t_n))/ω)²)/X over **all** nodes (decision of
  2026-11-19, plan D9); max|x − x_exact| (m) and max|v − v_exact| (m/s) are reported beside
  it. Fit rule D9: excluded if diverged, θ = ωh > 0.2, closed-form amplitude change
  |ρᴺ − 1| > 0.1, or e(h) below 100·N·ε (X cancels).
- **Energy** (one long run per method at `energy_dt` over `periods`): (E_n − E₀)/E₀ with
  E ∝ x² + (v/ω)², as a min/max envelope in ≤ 200 bins; E_N/E₀; for the symplectic methods
  max|H̃_n − H̃₀|/|H̃₀| (R3, R4) and the bound R5.

### Proved, tested, observed
- **Proved** (plan R1-R5, checked exactly in slice 1): E_N/E₀ = (1 + θ²)ᴺ (Euler) and
  (1 − θ⁶/72 + θ⁸/576)ᴺ (RK4) exactly; H̃ exactly constant (symplectic); |ΔE|/E₀ ≤ R5 for
  θ < 2. Per-run checks: `energy_identity_<m>` (exact identity, threshold C·N·ε) and
  `modified_energy_<m>` (exact identity, threshold C·N·ε·κ(θ), κ = 1/(1 − θ/2) for symplectic
  Euler and 1/(1 − θ²/4) for Verlet: H̃ ≥ E/κ, so rounding relative to |H̃₀| is magnified by
  up to κ; no verdict when C·N·ε·κ > 1), `energy_bound_<m>` (proved bound + C·N·ε; no verdict for θ ≥ 2),
  `order_<m>` (measured, within 0.1 of theory), `fit_points_<m>` (info). A diverged run (a
  state component past 1e100) gives no verdict on its energy rows; so does an energy that
  falls below the normal float range (E_N < tiny/ε m²), and the H̃ row at θ ≥ 2 (H̃ is not
  positive definite there, so |H̃₀| is no scale).
- **Tested** (`backend/tests/physics/test_oscillator_integrators.py`,
  `tests/api/test_oscillator_integrators_api.py`): the coarsest run's errors against each
  method's exact discrete solution in closed form (1e-8 relative); the fit rule against its
  closed-form criteria; E_N/E₀ against R1/R2 in 50-digit `decimal`; H̃ and R5 on the default
  request and a corner grid (ω = 1e-3 and 1e4 rad/s; x₀ only, v₀ only, both; 1 and 1000
  periods); Euler's divergence step bracketed by ρⁿ; no R5 verdict at θ ≥ 2; a planted
  mutant (Verlet's second half-kick at the old position) fails the H̃ check; 422s for
  non-finite values, x₀ = v₀ = 0, duplicates, bounds and both step caps (naming N).
- **The superconvergence trap** (why the error is measured over all nodes). At t = T alone,
  symplectic Euler's error is O(h²) for every start: its step map is conjugate to Verlet's
  by an O(h) half-kick, and that O(h) part cancels when the exact flow returns to its start
  after a full period. An endpoint fit would report order 2 for a first-order method.
  **Tested** from the closed-form discrete map alone
  (`test_symplectic_euler_endpoint_error_is_superconvergent`: endpoint slope 2 ± 0.05, slope of
  the max over nodes 1 ± 0.05). A per-component max is also misleading: with x₀ = 0 the
  position error alone is O(h²), and with v₀ = 0 the velocity error alone is (observed: fitted
  2.001 in both cases). Kick-drift positions obey the second-order Störmer recurrence,
  so the O(h) error enters only through the start value q₁ (off by −θ²x₀/2), and likewise
  for v (off by an amount proportional to v₀). The scaled phase-space error combines both,
  so it is first order whenever x₀ or v₀ is nonzero.
- **Observed** (2026-11-19, fitted to e(h)): default request Euler 1.013, RK4 4.000,
  symplectic Euler 1.014, Verlet 2.000; over the default starts and the corner grid (ω = 5,
  1e-3, 1e4; three starts): Euler 1.013, RK4 4.000, symplectic Euler 0.996-1.014, Verlet
  2.000-2.001.

### Rounding constants (measured 2026-11-19, x86_64, Python 3.12.3, NumPy 2.5.4)
- `ENERGY_IDENTITY_C` = **500**: worst |(E_N/E₀)/Fᴺ − 1|/(N·ε) as the model computes it
  (Fᴺ in logs), over θ from 1e-3 to 1e8 (1601 log-spaced values and 181 in [1.5, 6]; ω ∈
  {1e-3, 5, 1e4}; 1-5 periods) and the corner grid: **21.3** (RK4, θ = 56, N = 3; cancellation
  between RK4's stage terms at large θ). The corner grid alone: 0.275. The test's own
  `C_ENERGY_IDENTITY` = 2 (worst 0.154 against the 50-digit reference on the corner grid).
- `MODIFIED_ENERGY_C` = **20**: worst max|H̃_n − H̃₀|/(|H̃₀|·N·ε·κ(θ)) over 24 182 runs
  (θ: 60 log-spaced values in [1e-3, 1.9], 200 values 2 − 10⁻¹…2 − 10⁻⁹, 200 random in
  (1.9, 2); ω ∈ {1e-3, 1, 1e4}; random starts; 1/10/113 periods; plus the review repro):
  **1.014** (Verlet, θ = π/2, N = 4). **Review fix (2026-11-19):** the first version used
  C·N·ε without κ, from a grid whose worst was 3.46 (θ = 1.999), and it failed valid runs
  near θ = 2: symplectic Euler at k = m = 1, `energy_dt` = 2, 113 periods (θ = 1.99999983)
  gave 1.2e-10 to 1.3e-9 against 3.9e-12, and a scan found 4.35 at θ = 1.9947. The same C is
  the R5 row's rounding allowance: the worst excess of max|ΔE|/E₀ over R5 on the earlier grid
  is **0.0114**·N·ε (Verlet, θ ≈ 0.003, where R5 itself is ≈ 2e-6).

### Caps and timings (same machine)
- `MAX_STEPS_PER_RUN` = 50 000, `MAX_TOTAL_STEPS` = 150 000 (the plan's starting values,
  kept): worst measured study at the caps **2.16 s** (RK4 alone, three runs of ~50 000 steps;
  worst of 3), 1.38-1.54 s for four methods at the total cap, 0.61 s for the default request;
  all below the plan's 5 s.
- Input limits: the oscillator's field bounds; ω₀ from 1e-3 to 1e4 rad/s; dt and `energy_dt`
  in (0, 1e4] s; 2-12 distinct dt values; 1-4 distinct methods; 1-1000 periods; x₀ = v₀ = 0
  refused; **amplitude X ≥ 1e-50 m** (a diverged state reaches E ≈ 1e206 m², so E/E₀ stays
  ≤ 1e306, finite).

### Limitations
- Timings and rounding constants are from one machine. The constants come from grids, not
  proofs.
- Near θ = 2, H̃ is ill-conditioned for both symplectic methods (κ → ∞; symplectic Euler is
  the one that failed the first threshold, since its κ = 1/(1 − θ/2) is about twice
  Verlet's there). The check scales with κ and gives no verdict once C·N·ε·κ > 1, so close to
  θ = 2 it can only detect large violations.
- Replay tolerances (`routes/oscillator.py`) near θ = 2: probed only by a 1-ulp change of x₀
  (a proxy for another machine's last-bit differences, not a proof). The largest change of
  `max_relative_energy_error` was 2.1e-5 of its tolerance (θ = 1.99999983, four starts, both
  methods), so the margins held there.

## `physics.oscillator.resonance_sweep` v1.0.0: simulated resonance curve (roadmap 2.5; model, API and page)

Code: `backend/src/simforge/physics/oscillator/resonance_sweep.py` (R3-R5 derived in its
docstring), on `model.run_with_solution` (the 2.3 run, returning its solve; the
`physics.oscillator` golden digest unchanged) and the 2.5 driver `numerics/sweep.py`.
Decisions D6-D10 and formulas R1-R5: `docs/plans/ROADMAP_2_5_PLAN.md`. Learning guide: Part 22.
Endpoint `POST /api/v1/physics/oscillator/resonance-sweep`; page: the "Simulated resonance
curve" page `/physics/oscillator/resonance` (`ResonanceSweepPanel.tsx`, slice 5).

**Label key for this section.** *Proved*: derived on paper (R1-R5 and the bounds C1-C4 given
the measured e_x), with the tests checking that the code obeys the derivation. *Tested*: a test
against an independent reference. *Observed*: measured on one machine, no proof (C5, u, the
rounding measurement, the budget and the timings).

**Two deviations from the plan, recorded here.** (1) **r_A (slice 3).** Plan D10 gave the
rounding allowance as c·M·N_W·ε·A. The built form is r_A = `ROUNDING_FACTOR` (16) ·
(max(ω₀, ω)·t_end + Q + 20)·ε·max|x_num|: it grows with the phase ω·t_end (the plan's did
not) and uses max|x_num| rather than A. Its justification is the term-by-term comment at
`ROUNDING_FACTOR`; its size is checked by the measurement below, not proved. (2) **The frontend
(slice 5, plan D13).** D13 planned to generalise `SweepPanel`/`SweepAdapter` from angles to any
swept variable. That was not done: `AngleSweepPanel.tsx` is unchanged in slice 5, and the
resonance panel is a separate component (`ResonanceSweepPanel.tsx`) with its own form and run
button. The two angle panels' behaviour is unchanged (only their test file gained assertions).

### What it computes
At each of `n_frequencies` evenly spaced drive frequencies ω, one 2.3 run from rest, DOP853 or
RK45 only, underdamped only (ζ < 1). The run waits t_s, the smallest whole number of drive
periods with 2R e^{−γt_s} ≤ ε_s·A (R5, ε_s = `settle_tolerance`), then N_W = 2 more periods;
a lock-in on M = 64 samples per period over those two periods (from the solver's dense
output) gives A_sim and δ_sim (reported in [−π/2, 3π/2); every phase comparison uses the
difference wrapped into (−π, π]). The best grid point is refined by Brent (xatol = 1e-7·ω₀),
each evaluation one more run. Every grid point's cycles are checked against 2.3's 500-cycle cap
before any solve.

### Proved (on paper, in the module docstring; the tests check the code obeys them)
- **R3**: the lock-in returns A cos δ and A sin δ exactly for a sinusoid sampled over whole
  periods, for any M ≥ 3 (discrete orthogonality).
- **R4**: in steady state sin δ = bωA/F₀ (mean drive power = mean damping power), independent
  of the formula for A.
- **R5**: a signal error e_j moves A by at most 2 max|e_j|; the transient left after t_s moves
  it by at most ε_s·A.
- **Bounds given the measured e_x** = max|x_num − x_exact| over the window:
  B1 = 2e_x + ε_s·A + r_A; C1 |A_sim − A| ≤ B1; C2 |wrap(δ_sim − δ)| ≤ arcsin(B1/A) (no
  verdict when B1 ≥ A); C3 |A_ext − A| ≤ ε_s·A + r_A (lock-in of the exact x(t) at the same
  times); C4 |sin δ_sim − bωA_sim/F₀| ≤ arcsin(B1/A) + bωB1/F₀. e_x is measured against the
  exact solution, so these are proved *given* that measurement, not a priori.
- **r_A**, the rounding allowance, = 16 (max(ω₀, ω)·t_end + Q + 20)·ε·max|x_num|: a derived
  form (phase rounding grows with ωt_end; the plan's c·M·N_W·ε·A did not), justified term by
  term in the code comment of `ROUNDING_FACTOR`; its size is checked by measurement (below).

### Estimate, not a bound
- **C5**: u = 2√(B1/K), K the grid's second-difference curvature at the best grid point
  (2.2's argument); |ω_peak − ω_r| ≤ max(u, xatol) is observed evidence. No verdict without
  an interior peak (ζ ≥ 1/√2) or with the grid maximum at an edge.

### Tested (`backend/tests/physics/test_resonance_sweep.py`; 118 tests)
R3 on synthetic sinusoids (M ∈ {3, 4, 64}, eight phases); R5 on a known decaying term and
reached within a factor 2; the settle count is the smallest satisfying R5; R1 and R2 at the
default (m = 1 kg, k = 25 N/m, b = 1 kg/s, 0.5-15 rad/s, 21 points) and on corners ζ = 0.9,
0.5 (0.05-20 ω₀), 0.1 (0.05-10 ω₀), 0.01 (0.05-1.5 ω₀), each grid's cycles computed and
asserted ≤ 500 first; R4 at every point; R1's low- and high-frequency limits; the wrapped phase
near π and near 0 (a planted s < 0 passes wrapped, fails raw); two mutants (1/NM factor, sine
projection sign) fail C1 or C4; Radau, non-underdamped and over-cap inputs refused before any
solve. All references are independent of the code (closed forms written out in the test,
detuning in `fractions`).

### Observed (2026-11-22, one machine, x86_64, Python 3.12.3, NumPy 2.5.4, SciPy 1.18.1; DOP853, ε_s = 1e-6)
| Grid | runs | max \|A_ext − A\|/A | max \|A_sim − A\|/A | worst C1 / C2 / C3 / C4 (value/bound) | C5 (value/bound) |
|---|---|---|---|---|---|
| default, tol 1e-10 | 31 | 1.99e-7 | 1.99e-7 | 0.198 / 0.218 / 0.199 / 0.109 | 9.0e-4 |
| ζ = 0.9, tol 1e-9 | 43 | 8.39e-9 | 8.59e-9 | 0.0085 / 0.037 / 0.0084 / 0.024 | none |
| ζ = 0.5, tol 1e-9 | 19 | 2.94e-8 | 2.95e-8 | 0.029 / 0.062 / 0.029 / 0.056 | none |
| ζ = 0.1, tol 1e-9 | 21 | 2.34e-7 | 2.35e-7 | 0.232 / 0.236 / 0.234 / 0.146 | 6.3e-5 |
| ζ = 0.01, tol 1e-9 | 18 | 4.66e-7 | 4.70e-7 | 0.45 / 0.458 / 0.466 / 0.352 | 3.7e-6 |

- The extraction error (the transient left, ≤ ε_s·A by R5) dominates: A_sim and A_ext agree to
  a few 1e-9 of A, so the solver adds little at these tolerances.
- **Rounding** (432 points, ζ 0.005-0.9, ω/ω₀ 0.05-20, ε_s ∈ {1e-12, 1e-6, 1e-2}): the float
  lock-in of the exact x(t) differs from a long-double one at the same times by at most
  0.0063·r_A. Not measured by this: the defect of the orthogonality sum from the float t_j not
  being exactly evenly spaced (the long-double sum shares it); it is covered by the derivation
  (≤ 2ε ωt_end A, inside r_A's 16 ωt_end ε term).
- Run times: 0.8-6.8 s per sweep (ζ = 0.01 slowest: 786 261 evaluations).

### Input limits and the work budget (slice 4; `resonance_sweep_schemas.py`, `routes/oscillator.py`)
`POST /api/v1/physics/oscillator/resonance-sweep`. Every refusal is a 422 saying what to change.
**Schema** (before any solve): finite SI inputs; b > 0, F₀ > 0; 0 < ω_min < ω_max ≤ 1e4 rad/s;
ε_s in [1e-12, 1e-2]; 3 ≤ `n_frequencies` ≤ 201; 2.3's ω₀, γ and ω ≤ 100ω₀ rules; **Q ≤ 300**
(exact, in rationals; D6: above it no sweep fits the 500-cycle limit at any allowed ε_s); no
initial state, duration, series or budget field. **Model, before any solve:** Radau (naming
DOP853 and RK45), ζ ≥ 1, and a grid point over 500 cycles (naming the worst ω). **After each
run:** the budget, naming the evaluations and "fewer frequencies". **Amplitude floor
(2026-12-10):** A ≥ 1e-50 m at both ends of the range (A(ω) has at most one peak, so its
minimum is at an end); a tiny F₀ had given a 500 in the settle time. Tested in
`tests/api/test_resonance_sweep_limits.py` (each refusal worked by hand, with a fixture failing
any solve before a pre-solve refusal) and `tests/api/test_resonance_sweep_api.py` (contract,
R1/R2 written out, saved run replays "identical", stored inputs rebuild the request).

**Early refusal (2026-12-23).** The cycles of every run are known before any solve, so after each run
the rest of the grid is projected at the fewest evaluations per cycle seen so far. A sweep whose
projection exceeds 3 times the budget is refused there. **Observed:** over 93 random sweeps (Q 0.6
to 250, both methods, rtol 1e-12 to 1e-6) the projection was at most 1.9 times the true total. That is
evidence, not a proof, for the margin of 3. **Tested:** a hopeless sweep is refused after far less
work than the budget; admitted sweeps keep their golden digest, because nothing in them changed.

**Budget measurement (observed, 2026-11-22; one machine: Intel Xeon @ 2.10 GHz, 4 cores,
linux-x86_64, Python 3.12.3, NumPy 2.5.4, SciPy 1.18.1; full HTTP requests through the test
client, scratch scripts not kept).** 36 sweeps at 1e6 (DOP853 and RK45 × tightest, default
and loosest pairs × ζ = 0.0075 below ω₀, Q = 250 at ε_s = 1e-2, ζ = 0.1 up to 13ω₀, ω₀ = 1e4
at ε_s = 1e-12, the defaults, 201 points), then 38 more searching for the worst overshoot.
The budget is charged after each run, so a refusal can overshoot by one run, and one run may
use up to 2.3's per-run cap of 4e5: the total is bounded by B + 4e5 = 1.4e6 evaluations
(about 12.6 s at RK45's ~9 µs each, an estimate from the cost below, not a measured run).
- **Slowest refusal: 12.3 s** (RK45, rtol 6.9e-11, ζ = 0.0075, ω 0.97-0.99 rad/s: 1 298 192
  evaluations, a constructed near-worst overshoot, below the 1.4e6 bound); before that search, 11.2 s (RK45
  tightest pair, ζ = 0.1 up to 13 rad/s). Under 15 s, half the 30 s proxy limit, so a machine
  2x slower still answers. Cost per evaluation in a full request: DOP853 ~8 µs, RK45 ~9 µs.
- **Slowest admitted: 8.7 s** (DOP853 loosest pair, Q = 250 at ε_s = 1e-2: 982 893).
- **What 1e6 admits:** the defaults with DOP853 at every pair (92 750 to 717 062) and RK45 at the
  default and loosest pairs (698 780, 116 324); the sweeps above at the loosest DOP853 pair.
  Refused: the four heavy configurations with DOP853 at the tightest and default pairs, and
  with RK45 except ζ = 0.1 and ω₀ = 1e4 at the loosest pair (at RK45's tightest pair three of
  them by 2.3's per-run cap of 4e5 first).
- **`n_frequencies` cap 201:** each run costs ~3 ms besides its evaluations (not counted by
  the budget); 1001 points of the cheapest runs took 9.0 s and 11.6 s, 201 points 2.2-3.0 s.
  201 keeps that overhead near 0.6 s.

### The page (slice 5; `ResonanceSweepPanel.tsx`, tests `ResonanceSweepPanel.test.tsx`, `OscillatorLab.test.tsx`, `e2e/resonance-sweep.spec.ts`, `e2e/stored-fields.spec.ts`)
**Tested (component tests with a mocked fetch: 52 passed across `ResonanceSweepPanel.test.tsx`,
`AngleSweepPanel.test.tsx` and `OscillatorLab.test.tsx`, run 2026-11-22; the page computes no
physics):** the form carries the contract's defaults and sends what was typed;
only DOP853 and RK45 are offered; the button reads "Sweeping…" while the server works; a 422 is
shown with its reason and no result; the chart has the dashed exact curve (formula), the
simulated points (numerical, naming the solver), the refined peak and, when ω_r exists, the exact
peak; the peak shows "± u (estimate)" only when u exists and the reason otherwise; ω_r and A_max
show as absent (never 0) when ζ ≥ 1/√2; the shared ChecksTable, assumptions, CSV download and run
record appear; a saved sweep reopens (component tests with a mocked fetch).
No cross-model overlay (decision 17). **Playwright only** (the specs
`frontend/e2e/resonance-sweep.spec.ts` and `frontend/e2e/stored-fields.spec.ts`, which drive the
real server): that a saved sweep is found in the run log and that the stored fields appear in the
stored-fields case. Not run in the 52-test component run above; the only recorded run is the
build tick's own hand run (Playwright 42 passed; journal
`docs/journal/2026-11-22-2041-2-5-build.md`), and the full `scripts/check.sh --e2e` has not been
recorded as passed. **Not shown by these tests:** how the page looks at unusual inputs; there
is no pixel check.

### Replay rules (summary: refined ω and A, u and B1 at the peak, worst C1 ratio)
Same machine: bit-identical (tested). Across machines (D12, not tested on a second machine):
peak ω within max(1e-7ω₀, u); peak A within 4B1 (each machine within its own B1 of the curve's
maximum, C1; another machine's B1 taken as at most 3B1, a margin); B1 within a factor 3; u
within the factor √3(1 + 4u²/h²) (first order in the second difference: an estimate); the
worst C1 ratio within 1 (both lie in [0, 1] where C1 passes).

### Limitations (slice 4)
- The budget and the cap were measured on one machine; a 2x slower one is the assumed margin.
- One budget-refusal timing test (`test_resonance_sweep_limits.py::
  test_the_work_budget_refuses_naming_the_evaluations_in_time`) failed once under full-suite load
  and passed alone and on one re-run (reported in the autopilot state): treat it as
  flaky-suspect until reviewed.
- The cross-machine replay rules are derived, with a stated margin on B1, and not exercised on
  a second machine.
- B1 is proved only given the measured e_x, which compares against the exact solution; it is
  not a bound on the solver's error.
- **Not proved, only observed:** C5 and u (an estimate from the grid's curvature, 2.2's
  argument); the size of r_A (a measured margin: 0.0063·r_A over 432 points); every timing and
  evaluation count; the cap values (Q ≤ 300, 201 frequencies, 1e6 evaluations) as safe margins.
- **Not covered:** frequencies where the grid step exceeds γ. The default sweep is such a case
  (Δω/γ = 1.45); C5 was observed at value/limit 9.0e-4 there, but the effect of a coarse grid on
  C5 was not tested beyond that. The response reports Δω/γ and the page shows the number (row
  "Grid step ÷ damping rate γ (formula)"). ζ ≥ 1 and Radau (refused); a non-zero start (every
  run starts from rest).
- **Deviation from plan D9:** the plan asked for "a note when Δω > γ" (peak under-resolved).
  That note was **not built**: the response and page carry the number Δω/γ only, with no warning
  text, even for the default grid where Δω > γ.

## Animation (roadmap 2.6): playing back computed samples

Code: `frontend/src/lib/animation/timeline.ts` (pure functions), `components/animation/`
(`AnimationPlayer.tsx`, `ProjectileScene.tsx`, `OscillatorScene.tsx`), wired into
`/physics/projectile`, `/physics/projectile/quadratic-drag` and `/physics/oscillator`. Decisions
D1-D12: `docs/plans/ROADMAP_2_6_PLAN.md`. Learning guide: Part 23. There is **no backend change**:
no model, no numerics, no tolerance and no stored data are new. The browser selects and draws
samples the API already returned (the solver's dense output resampled on `linspace(0, T, n)`).

**Label key.** *Proved*: follows from the code's construction or a short argument, with a test
that the code obeys it. *Tested*: a Vitest or Playwright check against a hand-built or
independent reference. *Observed*: measured or assumed, not guaranteed. This section has no
scientific claim about a model (those are in the sections above); it is about what the moving
picture is allowed to claim.

**No interpolated frame is drawn.** A frame at model time τ shows sample *i*, the largest *i* with
tᵢ ≤ τ (sample-and-hold). Between two samples the picture holds the earlier one; it never draws a
position the API did not compute, so nothing in the animation is a browser estimate that could be
mistaken for the solver's answer. Frames may **skip** samples when the model time per frame
exceeds the sample spacing (each shown frame is still a sample); skipping hides detail, it never
misstates a position.

| Claim | Basis | Label |
|---|---|---|
| Every drawn marker position is a sample of its own track's series (no interpolation) | `sampleIndexAt` returns an index into the series and the scenes read `x[i]`, `y[i]` only; markers carry `data-x`, `data-y`, `data-sample` and tests compare them with `===` against the response's last or chosen sample | Proved (by construction), Tested |
| `sampleIndexAt` returns the largest *i* with tᵢ ≤ τ, clamped to [0, N − 1], non-decreasing in τ | hand-built grid t = [0, 0.1, 0.3, 1] at τ = tᵢ and inside each interval; 1000 seeded random τ; agreement with a linear scan on a long uneven grid | Tested (binary-search argument: Proved) |
| The anchored clock τ = min(τ₀ + r(now − wall₀), t_end) has no drift and ends exactly at t_end | exact for integer-valued inputs; `=== t_end` past the end; monotone; a rate change re-anchors with τ continuous | Proved (it is computed from the anchor, not summed), Tested |
| While a run plays, its caption and clock describe one computed sample, at most about 0.25 s of playback behind the picture; paused, stepped or ended they describe the sample drawn | a hand-driven clock at 20 samples a second: the words hold for 0.1 s, change after 0.26 s, and match the picture on Pause and on a step | Tested |
| The default rate: 1× for 2-20 s runs, else the listed 1-2-5 rate log-nearest to duration/8 s | worked by hand: 0.05 s → 0.005×, 100 s → 10×, 1e4 s → 1000×, 1e6 s → 1e5×, 1e-3 s → 1e-4×; the end of the list is labelled "fastest/slowest available rate: plays in … s" | Tested |
| A new run keeps the page's playback speed, unless it would play in under 1 s or over 30 s (**display choices**); a picked speed stays while it is within about 100 times of the run's default | hand-worked cases at 0.8, 1.5, 10, 25 and 1e6 s; the player across runs; Playwright on the projectile page, which also checks that the settings stay | Tested |
| After a reload, the last saved run on a page, its settings and the speed are back; going to another page forgets them | Playwright on the projectile and kinematics pages; the run is recomputed from its stored inputs, as when it is opened from Experiments | Tested |
| The master track is the longest (tie: first); a shorter track holds its last sample and is flagged landed/ended | tracks t = [0, 1, 2] and [0, 0.5, …, 3] at τ = 3; each track placed by its own grid | Tested |
| The x-y scene uses one scale on both axes | `fitTransform` maps corners to corners within 1e-12 relative; with `equal` both scales are the smaller; the scene test compares metres per drawn pixel on both axes (1e-9 relative) | Tested |
| At End the readout equals the last time of the longest track and the markers are on the last samples | Vitest on the scenes and Playwright on the three pages, expected numbers read from the response and the Results table, never from the player | Tested |
| Under `prefers-reduced-motion: reduce` Play is disabled; slider and step buttons still reach every sample and the finished run is shown; otherwise a run plays once after Run | component tests with an injected `matchMedia`; Playwright with `reducedMotion: "reduce"` on all three pages | Tested |
| The under-resolved-motion warning: S = min((N − 1)/cycles, f_frame·T/r) < 8 | 19.95 at r = 1 and 0.6 at r = 100 (N = 400, 20 cycles, T = 1 s, f = 60 Hz); 3.99 for 100 cycles, T = 0.2 s; exactly 8 does not warn. The arithmetic is tested | Tested (arithmetic) |
| 8 samples per period is enough to read the motion; 60 Hz is the screen's frame rate | **display assumptions**, not facts: above 2 per period avoids aliasing in principle, 8 is a readability choice; 60 Hz is a nominal rate, and the label says "an assumed nominal frame rate" | Observed (assumed) |
| "Real time" playback is real time | the label reads "real time (approximate)"; browser frame timing is not measured here and a hidden tab jumps forward on return (true model time) | Observed (not measured) |

**Counts** (this slice's close; run with `npx vitest run`): 138 tests passed in 6 files (the
timeline module, the player, the scenes, and the three Lab page files, which also check that the
player is present after a run). The Playwright file `e2e/animation.spec.ts` is run by the full
check and its result is not recorded here.

**Not covered / limits.**
- Browser frame timing, real-time accuracy and the Play test's timing are not measured; the
  Playwright checks use End, Home and step buttons, never "wait n ms and expect a position".
- The warning's threshold (8) and frame rate (60 Hz) are display choices (above). An
  overdamped or critically damped run does not repeat, and the projectile has no period, so no
  warning is shown for them.
- A strobing (aliased) oscillator run is **warned, not fixed**: `n_samples` is 400 by default and
  the forms cannot change it (plan D2c, an open note for the author); the static chart has the
  same limit.
- The ghost is "exact position at the numerical grid's times" (linear drag: `x_analytical`,
  `y_analytical`), "vacuum, exact" on its own grid (quadratic drag) or `x_exact` (oscillator).
  At the last numerical sample the linear ghost need not be at y = 0, because the numerical flight
  time differs slightly from the exact one.
- The oscillator spring is drawn schematically (the coils are a drawing); the marker positions are
  to scale.
- Nothing is stored, exported or compared: the animation is a view of a fresh response only.

## `physics.collisions.line` v1.0.0: collisions on a line, event-driven (roadmap 4.1)

Up to four blocks on a line, optional walls, restitution e between blocks and e_w at the walls,
`POST /api/v1/physics/collisions/line/simulate`, page `/physics/collisions`. Code:
`backend/src/simforge/physics/collisions/{engine,model,schemas}.py`, route
`api/routes/collisions.py`. Plan, decisions D1-D9 and references R1-R6:
`docs/plans/ROADMAP_4_1_PLAN.md`.

### What it computes, and how each number is obtained
- **Exact motion, in floating point.** No forces act between collisions, so each block moves in
  a straight line; the engine jumps from one collision to the next (time = gap / closing speed),
  recomputing every candidate (adjacent pairs and the outer blocks with their walls) after each
  event. Positions are anchors x(t) = x_k + v(t − t_k), never stepped. The samples are this exact
  motion evaluated at the sample times, labelled "exact samples" (ARCHITECTURE decision 31): not a
  solver's output, but still rounded.
- **Collision rule:** J = (1 + e)μc, vᵢ −= J/mᵢ, v_{i+1} += J/m_{i+1}; walls v′ = −e_w v with a
  signed impulse. **Modelling rules** (stated as assumptions, not physics): simultaneous
  collisions are resolved one pair at a time from left to right; with e = 0 the touching cluster
  still closing takes one common velocity in one event (the limit of the sticking cascade), and a
  stuck group driven into a wall comes to rest in one event when that cascade's ratio
  r = (M − (1 + e_w)m_wall)/M is ≥ 0 (otherwise it bounces); touching starts are refused.
- **Per-run checks** (engineering bounds, 8ε × (events + 1) × the quantity's scale; a ratio,
  pass at or below 1): CL-C1 P_end − P₀ = Σ wall impulses; CL-C2 KE_end − KE₀ = Σ ΔKE, where each
  event's ΔKE comes from its **formula** (−½μ(1 − e²)c², ½m(e_w² − 1)v², −½Σm(v − V)² when blocks
  stick), so the check compares two independent routes; CL-C3 the deepest overlap after any
  event, or the furthest contact snapping moved a block, against δ_g = 8ε(|x| + w + |v|t); CL-C4
  momentum unchanged at each block-block event.
- **Inelastic-collapse label:** a **heuristic** (plan D4, with its build change): in a
  dissipative run, 10 consecutive events at one instant, or 10 consecutive intervals and closing
  speeds each shrinking by a factor below 0.9. It latches. It is not a proof of collapse.

### Proved, cited, tested
- **Proved** (algebra in the plan): R1, the pair outcome conserves momentum, reverses the
  closing speed with factor e and has ΔKE = −½μ(1 − e²)c²; R4, the alternating three-body map
  M = [[k² − e, k], [−ek, −e]] (k = (1 + e)/2) has real eigenvalues iff e ≤ 7 − 4√3 ≈ 0.0718;
  R5, with no walls the centre of mass moves uniformly.
- **Cited:** Galperin (2003), the π-billiard count ⌈π/θ⌉ − 1, θ = arctan√(m₁/m₂); McNamara and
  Young (1992), collapse below the threshold. Not re-proved here.
- **Tested, engine and model** (`backend/tests/physics/test_collisions_line.py`, 58 tests;
  `test_collisions_line_schemas.py`, 58): R1 and R2 in exact `Fraction` arithmetic on unequal
  masses and widths, e and e_w ∈ {0, 0.3, 1}, with and without walls; Galperin's counts 3, 31,
  314 and 3,141 (1 : 1 to 1 : 10⁶) **exactly**, against a 60-digit `decimal` reference (Machin's
  π, a halved-argument arctan series, truncation bound stated); the engine's (u, w) after one
  (1,2), (2,3) round equals M·(u, w), and the eigenvalues are real at e = 0.0717 and complex at
  0.0718; the collapse label at e = 0.05 and a finite 5-event run at e = 0.1 (count from an exact
  replay); R5 through `positions(t)`; R6, a separate exact-rational replay of 9 cases (≤ 40
  events, next event always > 1 ms away so the order is unambiguous) within the event-scaled
  bound; simultaneous events resolved left to right and counted; a touching e = 0 chain (masses
  10⁻² to 10⁶, one-ulp gaps) ends in at most N² events with every velocity P/M; the budget
  refuses before the engine is called. Every bound and non-finite value at the schema, with the
  neighbouring float on both sides.
- **Mutants that fail** (run against the real code loaded from a scratch copy): (1 + e) → (1 + e²)
  (9 tests), mᵢ and m_{i+1} swapped in the impulse (19), the right-wall impulse sign dropped (11),
  a wall impulse dropped from the bookkeeping (2), contact snapping off (caught by the exact
  contact identity x_{i+1} = xᵢ + wᵢ bit for bit; the error it leaves is within δ_g by design, so
  CL-C3 alone cannot see it).
- **Tested, API** (`tests/api/test_collisions_api.py`, 53 tests; `test_collisions_line_limits.py`,
  131): the default run against its hand-derived outcome (collision at t = 1 s, v = (−2, 0) m/s);
  R1 values and signed impulses through the API; wall impulses ±(1 + e_w)m|v|; Galperin's counts
  through the API; every event time is a sample up to 2,000 events, the grid only above
  (`frames_skip_collisions`); every preset runs with all checks passing; a saved run replays
  "identical", every summary field has exactly one tolerance rule, a 1e-12 change gives
  "within tolerance" and 14 out-of-rule changes give "differs" without a 500; 422 with a message
  for non-finite values, bounds, N = 0 or 5, unknown fields, touching or overlapping starts and
  walls not around the blocks; 413 for an over-size body; the budget at the API with an injected
  limit of 100 (exactly 100 accepted, 102 refused before the engine runs); the largest valid
  request (4 blocks, 50,000 events, 2,001 samples) completes with every check passing.
  Golden run appended to `tests/api/test_registry.py`.
- **Review regressions** (`tests/physics/test_collisions_line_review.py`, 8 tests, hand-derived;
  6 of them fail on the code before the fixes): a stuck e = 0 pair driven into a wall (e_w ∈ {0,
  0.5, 1}) rests after 2 events instead of using up the event cap at one instant; a heavy block at
  the wall bounces the stuck pair off at +0.25 m/s; a slow pair on the left no longer jumps ahead
  of the first collision (it had been chosen at t = 11 s, past the duration, while two other
  blocks passed through each other); a slow pair is not ignored because another block is fast
  (the closing-speed floor is now 4ε × the pair's own speeds); the largest request reaches the
  cap with grid samples; a tampered stop reason in a stored summary does not crash the log.
- **Mutants that fail, API:** `work_cost` without × N (4 tests), `FRAME_EVENTS` = 10 (2),
  `EVENT_ROWS` = 10 (4), `CHECK_FACTOR` = 0 (6).

### Observed (2026-12-03, x86_64, Python 3.13, this cloud machine)
- Presets (after the review fixes): largest check values over all eight are CL-C1 0.005, CL-C2
  0.028, CL-C3 0.045 and CL-C4 0.16 of their bounds (the π billiards and the cradle; the rest are
  0 or near it); `three_body_collapse` stops with "no more events" after 39 events, flagged; run
  times 1-45 ms (3,141 events: about 0.05 s).
- The worst valid request (4 blocks, 50,000 events, 2,001 samples) took **0.96 s** in the model
  (5.9 s before the event history's times were kept as one list for bisection; the security
  review measured 6.25 s end to end before and 0.74 s after); peak traced memory 47 MB, largest
  response 0.72 MB.

### Limitations
- Near-simultaneous events can reorder under a last-bit change; the replay then honestly says the
  counts differ. The left-to-right rule is a modelling choice, not physics.
- Galperin's count is tested only up to 1 : 10⁶; mass ratios up to 10⁸ are allowed but untested.
- The collapse label is a heuristic; a float run can only suggest collapse. At e = 0.05 the
  closing speeds fall below the rounding floor c_min after about 40 events, so the run stops
  with "no more events" rather than reaching the cap.
- The check allowances are engineering constants, not derived bounds.

## `physics.collisions.discs` v1.1.0: discs in a box, event-driven (roadmap 4.2)

Up to eight smooth discs in a rectangular box, restitution e ∈ [0.01, 1] between discs and
e_w ∈ [0, 1] at the walls, `POST /api/v1/physics/collisions/discs/simulate`, the "Discs in a
box" view of `/physics/collisions`. Code: `backend/src/simforge/physics/collisions/`
`{engine_discs,resting_contact,discs_model,discs_schemas}.py`, route `api/routes/collisions.py`. Plan, decisions
D1-D11 and references R1-R8: `docs/plans/ROADMAP_4_2_PLAN.md`.

### What it computes, and how each number is obtained
- **Exact motion, in floating point.** Each disc moves in a straight line between collisions; the
  engine recomputes every candidate (all pairs, and each disc against the wall it is heading for
  in x and in y) after each event. A pair's contact time is the earlier root of
  at² + 2bt + c = 0, computed as c / (−b + √d) with d = aσ² − (Δr × Δv)²; a root counts only for
  an approaching pair (b below −4ε|Δr|(|vᵢ|₁ + |v_j|₁), with |v|₁ = |vₓ| + |v_y|). The samples are
  "exact samples" (ARCHITECTURE decision 31).
- **Collision rule:** J = (1 + e)μu along n̂ (the line of centres), tangential components
  unchanged; walls reverse the normal component with factor e_w and a signed impulse vector.
  **Modelling rules** (assumptions, not physics): same-instant collisions are resolved one at a
  time (pairs by index, then walls by disc, x before y); touching starts are refused (with the
  engine's own |Δr|² − σ² ≤ 0 test); no position correction (ARCHITECTURE decision 32).
- **Per-run checks** (engineering bounds, 8ε × (events + 1) × scale; a ratio, pass at or below
  1): CD-C1 P_end − P₀ = Σ wall impulses, per component; CD-C2 KE_end − KE₀ = Σ formula ΔKE;
  CD-C3 the deepest pair or wall overlap after any event against δ_g = 8ε(L + R_max + V t),
  V = √(2KE₀/m_min); CD-C4 momentum and angular momentum about the box's centre unchanged at each
  disc-disc event.
- **Collapse label:** 4.1's heuristic, copied. It also fires for a **jam**: a disc pressed into a
  wall or a corner by another cascades at one instant when e_w is small (with e_w = 0 the speed
  shrinks by about (1 − e)/2 per round; e_w = 0.1 with e = 0.9 ends in a few events; the plan's
  D4 claim that
  e ≥ 0.01 ends a cascade in a few events holds only between free discs; corrected in the plan).
  With `jam_rule="none"` such a jam can use up the event cap; the page says so.
- **Resting-contact rule (v1.1.0, default; a modelling rule).** When e or e_w is below 1, a
  wall has been hit in the cascade, its last 10 closing speeds are all below 10⁻³ of its largest, and
  the group of touching discs touches a wall, one set of pushes λ ≥ 0 along the contacts gives the
  velocities of least kinetic energy (Moreau's perfectly inelastic impact), by an active-set method in
  exact fractions, rounded once. Contacts are gaps of at most 64ε(L + R_max + v t) per
  disc (v its speed when the cascade began), and never more than 10⁻³ of its radius. If one of them still
  closes faster than that 10⁻³, there is no jam yet: the rest of the cascade takes the fastest contact
  first, because "pairs first" can keep it waiting. A contact starts to push only if it approaches faster
  than f = 8ε × (contacts) × (fastest disc before; the check uses the fastest before or after). **CD-C5**: no
  pull, no approach above f, no pushing contact opening faster than f. CD-C1, C2 and C4 count the walls'
  share of the pushes, the formula −½ Σ|Jᵀλ|²/m and the walls' torque.

### Proved, cited, tested
- **Proved** (algebra in the plan): R1, the pair rule conserves momentum and angular momentum,
  keeps tangential components and has ΔKE = −½μ(1 − e²)u²; R2, the 90° rule for equal elastic
  discs with the target at rest; c / (−b + √d) = (−b − √d)/a and aσ² − (Δr × Δv)² = b² − ac.
- **Proved for the resting-contact rule** (plan J1-J2): the least-energy velocities exist and are
  unique (a strictly convex function on a closed convex cone), no contact approaches, energy does not grow,
  pairs exchange equal and opposite pushes along the line of centres. The active-set method ends after
  finitely many steps in exact arithmetic (Lawson and Hanson). **Not proved:** that the result is the
  limit of the pairwise cascade.
- **Cited:** the centre-of-mass deflection θ = π − 2 arcsin(β/σ) for hard spheres (Goldstein);
  Rapaport's approach test for event-driven discs. Not re-proved here.
- **Tested, engine and model** (`backend/tests/physics/test_collisions_discs.py`, 67 tests;
  `test_collisions_discs_schemas.py`, 77; written independently of the engine): R1 on unequal
  masses and radii for e ∈ {0.01, 0.3, 1}; R2 at β/σ ∈ {0.2, 0.5, 0.9}; R3 with masses 1 : 4;
  R5 wall times as a geometric series in 50-digit `decimal` for e_w ∈ {0, 0.3, 1}; corner hits in
  either order; the stated simultaneous order and count; R6 (a) dyadic roots within 4ε of a
  50-digit root, and a case where (−b − √d)/a is off by about 10⁶ε, (b) near-contacts within the
  conditioning ε(|Δr|² + σ²)/|c|, (c) a graze where b² − ac loses about 10⁶ times more of d;
  R4 against `Fraction` closed forms and against 4.1's engine with the mapped blocks; R7 a
  separate 50-digit `decimal` engine over 12 events; R8 (a) a Galilean boost and (b) elastic
  time reversal within the stated **estimate**; every preset passes CD-C1 to CD-C4; a fast pair
  moving together at 10⁴ m/s with e = 0.01 never repeats at t + 0; the budget refuses before
  the engine runs; every bound and non-finite value at the schema.
- **Mutants that fail** (run against the real engine): (1 + e) → (1 + e²) (21 tests), a changed
  tangential component (42), the approach test removed (28), the approach floor built from |Δv|
  (5), a wall impulse's sign dropped (23), the naive root (1), the b² − ac discriminant (1), a
  wrong ΔKE formula (15), the speed floor from √(vₓ² + v_y²) again (2).
- **Tested, API** (`tests/api/test_collisions_discs_api.py`, 80 tests;
  `test_collisions_discs_limits.py`, 171): closed-form starts and the 90° preset through the API;
  every preset runs with all checks passing; a saved run replays "identical"; every summary field
  has exactly one tolerance rule; 24 tampered summaries (including integers beyond float range)
  give "differs" and no 500 from the headline or the log; 422 with a message for non-finite
  values, bounds, N = 0 or 9, e < 0.01, unknown fields, discs outside the box or touching, a box
  smaller than a disc; 413 for an over-size body; the budget at the API with injected limits.
  Golden run appended to `tests/api/test_registry.py`; every other golden digest unchanged.
- **Review regressions** (`tests/physics/test_collisions_discs_review.py`, 6 tests; 3 fail on
  the code before the fixes): corner jams keep shrinking the speeds instead of cycling at t + 0
  (|v|² had underflowed and removed the floors), a wall jam comes to rest, a subnormal speed at a
  near-contact no longer divides by zero, the schema refuses a start the engine calls touching.
- **Tested, page** (`DiscsLab.test.tsx` and others, 58 tests; `e2e/collisions.spec.ts`, 7 new;
  `e2e/stored-fields.spec.ts`, 1 case):
  the 90° preset reads 90° and v₁ · v₂ ≈ 0 on the page; the head-on preset's table matches the line
  view's mapped blocks; a saved discs run reopens into the discs view and a line run into the line
  view; the CSV holds the events and samples.

- **Tested, resting-contact rule** (`tests/physics/test_collisions_discs_jam.py`): closed forms (corner,
  wall, a push at an angle by hand); SciPy's `nnls` on 120 random packs of 2 to 8 discs, mass ratios to 10⁸,
  within a bound that grows with the ratio; the least-energy conditions at masses 0.01 to 10⁶ kg; the
  cascade itself on 45 two-disc jams (five angles to 25°, e to 0.3, three masses) within 16ε per event;
  4.1's stuck blocks; every other preset bit for bit the same with the rule on or off; no jam in an
  eight-disc cradle away from walls, nor in rows of 4 to 8 elastic discs or of six bouncy ones (e ≥ 0.8,
  e_w ≥ 0.5) struck against a wall, whose events stay the same bit for bit; a disc 3 mm clear of a jam in
  a box of 10⁶ m is left out of it; 40 crowded boxes with more than 50 jams, all checks passing; a rule that forgets
  to push fails CD-C5. The tests were written after the code.

### Observed (2026-12-04, x86_64, Python 3.13, this cloud machine)
- Resting-contact rule (2026-12-23, Python 3.12, cloud machine): 200 random boxes of 2 to 8 equal-mass
  discs (e 0.01 to 0.5, e_w 0 to 0.3, 30 s, cap 4,000): 31 used up the event cap without the rule, 4 with
  it. With masses from 0.01 to 10⁶ kg, 26 of 50 still did, against 30 (see Limitations).
- The rule on cascades that would have ended by themselves: 1,000 packs of discs 10⁻¹⁵ m apart at a wall,
  struck at 2 m/s. It acted in 248, never with elastic discs. In the 144 of those that end without it, the
  velocities just after differ by about 10⁻⁹ m/s in the median and 0.005 m/s at worst. Slowest solve
  35 ms (8 discs, 18 contacts, speeds to 10⁴ m/s).
- Presets: largest check values CD-C1 0.005, CD-C2 0.049, CD-C3 0.021 and CD-C4 0.035 of their
  bounds; run times 1-7 ms.
- The worst valid request (8 discs at 10⁴ m/s, 20,000 events, 2,001 samples): **1.2-1.5 s**
  through the API (0.9-1.1 s in the model; a corner jam at e = 0.01 about the same), response
  **2.3 MB**. The largest response is at 2,000 events, where every event time joins the samples:
  **3.5 MB** in 0.3 s. The work limit 880,000 admits every valid request.

### Limitations
- Long runs with many discs are chaotic: the computed path leaves the true path after some tens
  of collisions, so long runs are checked only by the conservation laws. A replay "differs" after
  a code change is expected.
- No finite check can tell a jam from a cascade that is about to end by itself, so the rule can act on one
  (measured above: a small change).
- A heavy disc squeezing a much lighter one shrinks the speeds too slowly for the resting-contact rule to
  recognise, and discs that crowd together away from any wall are left alone. Both can still use up
  the event cap (labelled). A run stops after 100 jams.
- Grazing contacts are ill-conditioned (a tiny change of β flips hit and miss).
- The check allowances are engineering constants, not derived bounds; R8 (b) is an estimate.

## `physics.orbits.two_body` v1.0.0: two-body orbits from Kepler's equation (roadmap 4.3)

Two point masses on a bound orbit (e ≤ 0.99) in a plane, `POST
/api/v1/physics/orbits/two-body/simulate`, the page `/physics/orbits`. Code:
`backend/src/simforge/physics/orbits/{kepler,two_body,schemas,model}.py`, route
`api/routes/orbits.py`. Plan, decisions O1-O11 and references R1-R8:
`docs/plans/ROADMAP_4_3_PLAN.md`.

### What it computes, and how each number is obtained
- **Exact motion, in floating point.** The relative state at t = 0 gives the elements (a from the
  energy, the eccentricity vector, ω, M₀ from the true anomaly measured from the same ω); the state
  at any t comes from M = M₀ + n t reduced into [0, 2π) and Kepler's equation M = E − e sin E. Both
  bodies are placed about the barycentre, at rest at the origin. No time step.
- **Kepler solver:** Newton from E = π inside a closed bracket, bisection when a step leaves it,
  stop when the step is below 4ε(|E| + M + 1)/(1 − e cos E) (the residual's rounding noise over the
  slope; the plan's 4ε·max(|E|, 1) looped near periapsis at e ≥ 0.9, a build change), cap 64.
- **Cancellation-free forms:** cos E − e = (1 − e) − 2 sin²(E/2), 1 − e cos E =
  (1 − e) + 2e sin²(E/2), 1 − e² = (1 − e)(1 + e), with 1 − e computed once.
- **Per-run checks** (engineering bounds, a ratio, pass at or below 1): KP-C1 energy, KP-C2
  angular momentum, both relative 16ε·κ with κ = (1 + e)/(1 − e); KP-C3 the eccentricity vector,
  absolute 16ε·κ; KP-C4 the Kepler residual against 8ε·2π. They check the arithmetic of the exact
  formula, not the physics.
- **The period** is computed from T = 2π√(a³/μ), so on the page Kepler's third law is exact by
  construction (labelled so); the independent check is R5 below.

### Proved, cited, tested
- **Proved / cited:** the reduction to one body and the barycentre (Newton's third law); the
  element formulas (Murray and Dermott, *Solar System Dynamics*, ch. 2, **cited**); convergence of
  Newton from E = π for every e < 1 (Charles and Tatum 1998, **cited**; the bracket makes the
  solver safe regardless).
- **Tested** (`backend/tests/physics/test_orbits_{kepler,two_body,schemas}.py`, 231 tests, written
  apart from the code):
  - R1, Kepler's equation against a 50-digit `decimal` bisection for e ∈ {0, 10⁻³⁰⁰, 0.3, 0.5,
    0.9, 0.967, 0.99}, including M = 0 and 2π − ulp: within 4ε·2π/(1 − e cos E), at most 16
    iterations;
  - R2 periapsis and apoapsis a(1 ∓ e) at t = 0, T/2 and T with r·v = 0; R3 vis-viva at every
    sample; R6 equal areas by thin triangles, second order under halving Δt; R7 the circular limit
    from starts at several angles, mirror and rotation symmetry, barycentre fixed; R8 the
    state-elements round trip and restart; scalars within 16ε·κ, vectors within 4εφ/(1 − e) of a
    with the phase factor φ = 2π(k + 1)(1 + 1.5κ);
  - R4 and R5, an independent SciPy DOP853 integration (rtol 10⁻¹²) on prograde and retrograde
    orbits, and the integrated orbit closing at T: the integration bound is **observed** (halving
    rtol shrinks the difference), not guaranteed;
  - mutants caught: the textbook forms of x′ and r, a strict bracket, s = sign(h) dropped,
    b = a(1 − e²), E₀ from (r·v, 1 − r/a) apart from ω, and the plan's original stop test.
- **API** (`backend/tests/api/test_orbits_api.py`, 296 tests): every refusal with its message
  (the escape speed in the unbound one), 413 for an over-size body, the five presets, replay and
  a tampered stored summary (no 500), barycentre invariants on the response.
- **Frontend:** 20 unit tests (`OrbitsLab.test.tsx`), 7 scene tests, 7 end-to-end tests
  (`e2e/orbits.spec.ts`) and a stored-fields case.
- **Observed** (cloud machine, 2026-12-05): the worst valid request (2,001 samples, e ≈ 0.99,
  1,000 periods) takes **0.03 s** through the API, response **0.57 MB**, at most 11 Kepler
  iterations. The presets' checks pass with ratios at most 0.3.

### Limitations
- Bound orbits only, e ≤ 0.99; no 3-D, no body radii (an orbit may pass through a real body), no
  third body, no relativity.
- The phase error grows with time, about 2πk(1 + 1.5κ)ε rad after k periods (printed per run).
- Replay is within tolerance, not bitwise: sin, cos and atan2 can differ in the last bit between
  machines. ω is not stored (meaningless for a circular orbit).
- The check allowances are engineering constants, not derived bounds.

## `physics.orbits.integrators` v1.2.0: long-run integrator comparison (roadmap 4.4)

Euler, RK4, symplectic Euler and velocity Verlet on the relative Kepler problem over up to 200
orbits at fixed steps per orbit, against the exact orbit of 4.3, `POST
/api/v1/physics/orbits/integrators/simulate`, the page `/physics/orbits/integrators`. Plan and
decisions D1-D11: `docs/plans/ROADMAP_4_4_PLAN.md`. Code: `physics/orbits/integrator_{study,
schemas,model}.py`, `numerics/workbench.py` (`invariant_error`), route `api/routes/orbit_integrators.py`.

### What is proved, cited, tested and observed
- **Proved (derivation in the plan, R1):** angular momentum L = x v_y − y v_x is conserved exactly in
  real arithmetic by symplectic Euler and velocity Verlet (q × a = 0 for a central force); in
  floating point only rounding moves it. Check IC2 allows 10²·ε·√n_steps (an empirical rounding
  allowance, not a bound), and only while a run has not stopped.
- **Tested against closed forms (R2):** Euler's per-step ΔL = h²(v × a) and its first-step
  identity on a circular orbit (|q|², |v|² grow by 1 + θ²), to 10⁻¹² (the per-run check IC3
  applies for e ≤ 10⁻¹³, so a typed circular state whose e rounds to a few ε is checked; e adds
  only about e·θ² to the residual); exact state at t = 0 (IC1,
  10⁻¹⁰); the exact reference one period later (IC5, a self-consistency check, not independent).
- **Cited, not proved (R4):** a symplectic method's energy stays bounded for very long times
  (Hairer, Lubich, Wanner, *Geometric Numerical Integration*, ch. IX); the page says "stays
  bounded in these runs".
- **Tested, observed:** fitted convergence orders about {1, 4, 1, 2} within ±0.25 over per-method
  step windows (measured 0.98 and 4.15 for Euler and RK4); at the period end symplectic Euler is
  superconvergent, so the fit uses the maximum over all nodes. End-to-end (Playwright,
  `e2e/orbit-integrators.spec.ts`): on `earth_sun`, Euler's energy error grows past 0.1 within 20
  orbits; Verlet's stays under (2π/N)² at N = 100 and 1000 (measured 7e-5 and 7e-7); symplectic
  Euler under 2π/N. These are observations at those values, not bounds.
- **Observed (fitted):** the growth slopes of position, energy, L and the eccentricity vector per
  run (plan D6), fitted on **each orbit's largest error** (a review fix: fitted on orbit-end
  values, Verlet's energy at N = 100 on `earth_sun` read as t^2.0, because its band swings within
  each orbit and is near its smallest at the end). Tested (`test_energy_growth_is_fitted_on_each_
  orbits_largest_error`): over 40 orbits of `earth_sun` at N = 100 both symplectic methods' energy
  slopes are within ±0.3 of 0 (measured 0.0) and RK4's is above 0.7 (measured 1.0), as the cited
  theory predicts. The page labels each "observed (fitted)" and shows no slope for fewer than 3
  points. The energy chart draws the energy envelope (largest |ΔE/E₀| per stretch of steps, at
  most 200 stretches) for the same reason.
- **Stops (D7):** `escape` (integrated E ≥ 0), `close_encounter` (r < 10⁻³ r_p) and `diverged`
  (1e100). With `eccentric_0_7` at 40 steps per orbit all four methods stop by escape (three
  before orbit 1, RK4 after orbit 4, observed). No real request was found that stops by close
  encounter; that branch is tested with a planted stepper.
- **Not covered:** orbits with e > 0.9 (capped), adaptive steps, perturbations; a stored 4.4 run
  replays within tolerance only.

### API limits (slice 2, measured)
- **Worst valid request** (plan D8: 799,800 steps, all four methods, the `earth_sun` preset, 50
  orbits at 2000, 1000, 500 and 499 steps per orbit): 200 in 12.7 s wall time through the app,
  response 544 KB (observed once on the 4-CPU cloud container, 2026-12-09; not a bound). The
  limits test asserts under 25 s and under 2 MB.
- **Refusals** (`tests/api/test_orbit_integrators_limits.py`): unknown fields, wrong types,
  every bound, non-finite values, e > 0.9, unbound orbits, the per-run cap (100,000 steps) and the
  total cap (800,000 steps) give a 422 naming what to change; a body over the size limit gives 413;
  never a 500. A tampered stored summary gives no 500 in the log or replay.
- **Replay:** within tolerance, not bitwise (as 4.3: the exact reference uses sin, cos and atan2);
  counts and stop reasons exact, errors relative 1e-9 with absolute floors (route `_tolerances`).

## `physics.kinetic.gas` v1.1.0: a kinetic-theory gas of hard discs (roadmap 4.5, 4b)

Up to 200 smooth, perfectly elastic discs of one radius (one or two species) in a rectangular
box, `POST /api/v1/physics/kinetic/gas/simulate`, the page `/physics/gas`. Code:
`backend/src/simforge/physics/kinetic/{engine_gas,speed_law,gas_schemas,gas_model}.py`, route
`api/routes/kinetic.py`. Plan, decisions D1-D8 and references R1-R4:
`docs/plans/ROADMAP_4_5_PLAN.md`. SI units throughout (kg, m, s, K); k_B = 1.380649 × 10⁻²³ J/K
(exact, SI 2019).

### What it computes, and how each number is obtained
- **Exact motion between events, in floating point.** A second event-driven engine beside 4.2's
  (plan D1): each disc keeps an anchor x(t) = x_k + v(t − t_k), a binary heap holds candidate
  events, and per-disc collision counters mark entries made stale by a later collision. Contact
  times use 4.2's pair formula `_pair` (contact time and closing speed), written out in the engine's loop
  for speed and **tested** equal to 4.2's function to the last bit after each of 600 events, dilute and
  dense; the elastic impulse, wall rule and overlap measure are
  re-implemented (about 30 lines), so 4.2's engine and stored runs are untouched. Events within
  the window τ = 4ε·max(t, t_s) + 8ε·(L + R)/c of each other are resolved one at a time in 4.2's
  fixed order (a modelling rule); τ is scale-free (t_s = L/V), so argon-sized runs behave like
  metre-sized ones.
- **Starting state, seeded:** centres on a lattice filling the box; species shuffled onto sites;
  speeds either all equal (random directions) or drawn from 2-D Maxwell-Boltzmann, then rescaled
  so KE₀ = N k_B T₀. PCG64 from the user's seed (the 3.6 rule).
- **Measurements, after equilibration** (every disc has had at least 10 collisions with other
  discs; otherwise "not equilibrated", neither a pass nor a fail):
  - T = KE/(N k_B) (2-D: two degrees of freedom), and Tₛ per species as time averages;
  - Z = P A′/(N k_B T) with P the wall impulses per unit time per unit reachable perimeter, in
    the reachable-area convention A′ = (L_x − 2R)(L_y − 2R), η′ = NπR²/A′ (so a gas of discs
    that never meet has Z = 1 exactly, R1);
  - error bars from 20 equal time blocks, s/√20;
  - the speed test: one seeded disc per snapshot, snapshots at least 5f pair collisions per disc
    apart and equilibration after 10f per disc, with f = (m₁ + m₂)²/(4m₁m₂) for the lightest and
    heaviest species (f = 1 for one species; a heuristic, v1.1.0, below), 200 ≤ K ≤ 2,000 samples
    per species, Kolmogorov-Smirnov against the exact finite-N law.
- **Per-run checks:** G1 energy within 8ε(events + 1)KE₀; G2 deepest overlap against 4.2's δ_g;
  G3 pair momentum and angular momentum (4.2's CD-C4); G4 pressure, **observed, never pass or
  fail**, shown beside the virial series Z_v = 1 + 2η′ + 3.128η′² and Henderson's
  Z_H = (1 + η′²/8)/(1 − η′)²; G5 KS at α = 0.001 (α/2 per species for two, Bonferroni);
  G6 equipartition, T₁ − T₂ against 3 standard errors of the per-block difference (0.74 %
  two-sided false alarm with 19 degrees of freedom).

### Proved, cited, tested, statistical
- **Proved / cited:** B₂ = πσ²/2 for hard discs (exact); B₃ and Henderson's equation (Mol. Phys.
  30, 971, 1975), **cited, approximate**; the finite-N microcanonical speed law
  f_N(v) ∝ v(1 − mv²/2E)^(N−2) and its two-species form in mass-weighted coordinates, derived in
  the plan and **assuming ergodicity** (not proved for hard discs in a box); its N → ∞ limit,
  2-D Maxwell-Boltzmann; equipartition as a consequence.
- **Tested** (written apart from the code): `tests/physics/test_gas_engine.py` (29):
  the next event agrees with 4.2's engine over 1,000 random states, the sequence agrees for at
  least 40 events (chaos ends agreement after that; measured), R1 for one and two discs per wall,
  G1 and G3 over 100,000 events at N = 100, the same kinds and pairs when lengths are scaled by
  10⁻⁸ and speeds by 10³; heap compaction leaves the event sequence bitwise unchanged; mutants
  caught: τ with 4.2's 1 s floor, no counter check, a dropped partner or wall entry.
  `test_gas_speed_law.py` (94): the CDF against numerical integration to 10⁻¹² and its
  Maxwell-Boltzmann limit. `test_gas_schemas.py` (75): every refusal names what to change.
  `test_gas_model.py` (26): dilute Z within 3 s.e. plus a derived wall-layer allowance (doubled)
  of Z_v, since the measured Z sits about 7 s.e. below Z_v (the derived wall shift is about
  −0.0006 of the observed −0.0010); the
  finite-box trend's direction; a planted wrong law (Maxwell-Boltzmann at N = 2) rejected;
  "not equilibrated" is not a failure.
- **API** (`tests/api/test_gas_api.py` 117, `test_gas_limits.py` 114): every bound, unknown fields,
  non-finite values, 413, the work budget refusing before the engine runs, replay identical, a
  tampered stored summary (no 500), the presets, one golden run.
- **Statistical (fixed seeds, never re-seeded to pass):** G5 is asserted at the seeds of
  `argon_dilute` and `same_speed`, and G6 for `he_ar_mixture`; `dense_fluid`'s G5 pass (p = 0.61) is
  observed, not asserted. A forced p = 0 is shown as a Fail with a finite value (never a crash).
- **Frontend:** 24 unit tests (`GasLab.test.tsx`), table, comparison and reopen cases, 8
  end-to-end tests (`e2e/gas.spec.ts`) and a stored-fields case.

### Observed (2026-12-10, x86_64, Python 3.12, this cloud machine)
| Preset | N | η′ | Z ± s.e. | Z_v | Z_H | KS p | Time |
|---|---|---|---|---|---|---|---|
| argon_dilute | 40 | 0.01 | 1.01936 ± 0.00013 | 1.02031 | 1.02032 | 0.80 | 9.2 s |
| dense_fluid | 80 | 0.30 | 1.8832 ± 0.0034 | 1.8815 | 2.0638 | 0.61 | 10.3 s |
| he_ar_mixture (v1.1.0: 10 + 10 discs, 200,000 events) | 20 | 0.05 | 1.0953 ± 0.0004 | 1.1078 | 1.1084 | 0.63, 0.56 | about 8 s |
| same_speed | 40 | 0.05 | 1.0996 ± 0.0005 | 1.1078 | 1.1084 | 0.16 | 9.6 s |

- **G4 finite-box trend** at η′ = 0.3 (dense preset's seed): Z − Z_H = −0.276 ± 0.004 at
  L/σ = 10 (N = 31), −0.178 ± 0.009 at L/σ = 15 (N = 75), −0.134 ± 0.026 at L/σ = 24 (N = 200).
  The offset shrinks as the box grows, as the wall layer predicts (∝ σ/L); with N ≤ 200 the
  plan's L/σ = 40 is out of reach at η′ = 0.3. So in these small boxes the measured Z is **below**
  Henderson's bulk value by 7-13 %: a finite-size effect of the walls, not an error in either.
  The dense preset's closeness to Z_v is a coincidence of the two errors.
- **A small, very unequal mixture fails the speed test** (found in review): one disc of
  10⁻²⁷ kg and one of 10⁻²⁵ kg (mass ratio 100), 200,000 events, gives p ≈ 10⁻¹⁹ (G5 Fail);
  10 of each passes (p = 0.40, 0.15). Likely cause, not verified: one collision moves only about
  4 % of the energy between such masses, so samples 5 collisions apart are not independent.
  **v1.1.0 (decided 2026-12-10):** spacing and equilibration are multiplied by f = (m₁ + m₂)²/(4m₁m₂),
  the inverse of the largest share of energy one head-on collision can pass. A heuristic, measured
  at the largest accepted event count, not derived: 3 + 3 discs at mass ratio 50 went from a Fail
  (p = 3.5 × 10⁻⁵) to a pass (asserted in the tests); 2 + 2 at ratio 30 improved (p from 2 × 10⁻⁶
  to 4 × 10⁻⁴) but still fails; 1 + 1 at ratio 99 now collects too few samples for a test
  ("not enough samples") instead of failing. With f ≈ 3 the 20 + 20 mixture preset no longer
  reached 200 samples per species (163 and 146), so the preset became 10 + 10 discs and 200,000
  events (349 and 353 samples), cheaper than before.
- The mixture's temperatures (v1.1.0 preset), 302.4 K and 297.6 K, agree within G6's 3 standard
  errors (ratio 0.85).
- **Work model (2026-12-10).** The first limit charged max_events × N (6,000,000), which ignored
  a fixed cost per event and the extra rescheduling after pair collisions: the presets took
  12-14 s and N = 200 at η′ = 0.4 with mass ratio 100 about 14 s, against the 11.1 s first
  recorded. Ten timed runs (N = 40 to 200, η′ = 0.001 to 0.4, 4-core cloud x86_64, CPython 3.12)
  fit `time ≈ max_events × (20 + N (1 + q)) µs` within about 15 %, where q, the share of pair
  events, was 0.37 at η′ = 0.0011 and 0.89 at 0.4 (N = 200). Before a run q is estimated as
  r/(1 + r), r = 1.3 √(N η′) (pair rate over wall rate grows with the discs across the box;
  measured r/√(Nη′) was 0.9-1.25 in square boxes, so the estimate errs towards cost; an
  elongated box, with more wall hits, is expected to be over-charged too, not measured). `WORK_LIMIT_GAS` = 12,900,000 is the costliest
  preset (he_ar_mixture in v1.0.0 and same_speed, both 12,886,191; in v1.1.0 he_ar_mixture costs 9,915,841) rounded up, so no request costs more than a preset; the
  presets and their results are unchanged. Observed: the worst valid request (N = 200,
  η′ = 0.4, 31,915 events) took 14.8 s through the API with a 0.88 MB response, above the
  plan's 10 s target; the target was set aside so that the presets keep their length (a
  decision of 2026-12-10). `tests/physics/test_gas_model.py` and `tests/api/test_gas_limits.py`
  check the formula transcribed independently, the one-event-over refusal and its message,
  and that every preset fits with the costliest within 1 % of the limit; that the formula
  predicts time is checked only by the worst-request timing test. Requests the old limit
  admitted are now refused where the model predicts more time than a preset: N = 5-12 at
  500,000 events, and the default 40 discs at 150,000 events above η′ ≈ 0.1.
- "Not equilibrated" is reachable over HTTP with a thin box (200 discs in 6.5 µm × 3.76 nm,
  10,000 events: about 2 pair collisions per disc); a square box at η′ = 0.001 still equilibrates.

### Limitations
- The speed test's sample spacing (5f collisions per disc) is a heuristic; a very unequal mixture
  of a few discs can still fail it or collect too few samples (above).
- One radius for all discs; at most two species, mass ratio ≤ 100; N ≤ 200 (no cell lists);
  η′ ≤ 0.4 (fluid only); elastic walls at rest (no work, no compression); 2-D only.
- Equilibrium statistics assume ergodicity. A statistical test fails about once in 1,000 runs even
  when the law holds, and a pass cannot tell the finite-N law from Maxwell-Boltzmann for N ≥ 50.
- The animation shows 100 frames; the collisions between them are not drawn.
- Z is measured at the walls of a small box; it is not the bulk equation of state.

## Four pages with moving pictures: pendulum, charged particle, π collisions and two kinds of drag

`physics.pendulum`, `physics.charged_particle`, `physics.collisions.pi` and
`physics.projectile.drag_comparison`, all v1.0.0 (2026-12-23). The first two complete the roadmap's
nonlinear pendulum and cyclotron-motion extensions; the last completes "drag-law comparison".

### What is proved, tested or only observed

| Claim | How it is known |
|---|---|
| **Pendulum:** T = 4K(sin²(θ₀/2))/ω₀, and θ(t) from Jacobi's elliptic functions | Proved (Landau and Lifshitz, *Mechanics*, §11). Tested against the lemniscate constant at 90° (1e-14), the small-swing series T/T₀ = 1 + θ₀²/16 + 11θ₀⁴/3072 + … and the motion's Fourier series, 1° to 179° |
| T/T₀ depends on θ₀ alone, so not on l, g or m | Proved; tested across lengths and gravities |
| The step-by-step solution agrees, keeps its energy and returns after three periods | Tested on every run. The allowances (1e-8 and 2e-10, times 1/cos(θ₀/2)) are engineering choices, about ten times the worst error measured over every half degree |
| **Charged particle:** r = mv/(\|q\|B), T = 2πm/(\|q\|B), the speed never changes | Proved without relativity. Tested against published constants, the scaling laws, the right-hand rule and a separate numerical solution on every run |
| Leaving out relativity costs γ − 1 of the mass, at most 0.5 % at the page's speed limit | Formula, shown with each run |
| **π collisions:** the count is ⌈π/arctan√(m/M)⌉ − 1 | Proved for elastic blocks (G. Galperin, *Playing pool with π*, 2003). Tested by counting: exact fractions for 1 to 3 digits, and every mass offered |
| The count spells the digits of π | Tested for the five masses offered. For every power of 100 it is believed, not proved, and the page says so |
| **Drag comparison:** no air and linear drag are exact; squared drag is numerical | The flights reuse `physics.projectile` and its quadratic model, and both ranges are tested against a separate RK4 written in the test (2e-6) |
| From the ground, the squared kind takes less off the throw | Observed on the tested cases. A slow throw from high up turns it round, and the page's answer follows the run |

### What a picture may show
Every moving picture is drawn from the run's own arrays, one stored sample per frame. The two that
cannot play in real time say so ("Normal speed"): the charged particle's circle takes nanoseconds,
and the π page gives half its frames to equal steps of time and half to equal numbers of collisions.
The economics graphs that slide compare two equilibria: the start and end lines are computed, the
places between are a drawing, and the graph's note says so.

### Changed models
`physics.orbits.integrators` v1.1.0 adds each run's planet at 48 moments per orbit (cubic Hermite
between computed steps, using the method's own velocities) beside the exact one; its errors are
computed as before. The four coverage simulations are v1.1.0: they also return their first
intervals, so they can be shown landing one by one. Neither change moves an earlier number.

`physics.orbits.integrators` v1.2.0 (2026-12-27) changes one output, `phase_error`: whole turns are
counted instead of folding at half a turn, and positive means ahead along the orbit whichever way
the planet goes round. Runs that stay within half a turn on an anticlockwise orbit keep their
numbers. **Tested** against runs that lap the exact planet and against the mirrored orbit.

## `physics.three_body.figure_eight` v1.0.0: three stars on one path

Three point masses under Newton's gravitation in a plane, started on the figure eight of C. Moore (1993)
and A. Chenciner and R. Montgomery (*Annals of Mathematics* 152, 2000, 881-901). Star 1 can be moved
outwards (−20 to 20 %) or given another mass (0.5 to 2 times). Solved in scaled units (G = m = size = 1)
with DOP853 at 1e-13, then scaled to au, years and km/s.

| Claim | How it is known |
|---|---|
| A figure-eight orbit of three equal masses exists | Proved (Chenciner and Montgomery). The run is a numerical solution of it, not the proof |
| The starting numbers | The first eight figures are the published ones (C. Simó). The rest were found here by making the orbit close; tested by closure to 1e-11, also with a separate RK4 that shares no code |
| Each star is a third of a loop behind the next | Proved for the true orbit. Checked on every perfect run |
| T² grows as size³ / mass; T = 1.00682 years at 1 au and one solar mass | Proved by scaling. Tested against the Gaussian year, by hand |
| Energy, momentum and angular momentum are constant | Proved. Checked on every run (1e-6, 1e-11 and 1e-6: engineering choices) |
| The solver is right for other motions | Tested on Lagrange's exact rotating triangle and, with unequal masses, against the separate RK4 |
| 1 % out: still an eight after 15 loops, turned by 71°. 5 % out: seven loops, and after 18 a star is five sizes from the middle (not a test of escape: with twice the mass that star is still bound). Twice the mass: not one loop | Observed in the runs, not proved |

**When a run stops.** Every run is solved a second time at 1e-11. It is cut where the two differ by more
than 0.1 % of the size ("unpredictable"). Two solutions agreeing is evidence that errors have not grown,
not a bound on them. A run also stops when a star is five sizes from the middle, or when two stars come
within 1e-4 of the size (or the step count reaches its cap). Closer than that, near-collisions made the
energy check fail in 8 of 223 runs, with the other checks passing;
with the limit the worst energy drift over 115 settings was 1.8e-8.

**"On the eight".** For each loop the perfect eight is turned to fit the 90 positions best; the stars are on
it while none is further away than a quarter of the size. The quarter is a choice; the distance is
plotted for every loop.

Observed (2026-12-24): over 20 perfect loops the energy drifted by 1.1e-11 and the stars returned to within
1.2e-9 of the size. Limits: no real stars are known to move like this; no collisions, sizes, third
dimension or relativity.

### Real data
Bundled in `backend/src/simforge/quant/profiling/samples/` (sources and licences in its README):
monthly CO₂ at Mauna Loa (NOAA) and the monthly Brent oil price (US EIA). The Lorenz curve page can
load four countries' income shares (World Bank, CC BY 4.0). They are examples, not evidence for a
model. **Tested:** yearly means of both series against the yearly figures NOAA and the EIA publish,
and each country's five-group Gini just below the World Bank's own, which uses every household.

---

## `physics.foundations.collisions` v1.0.0: IB Foundations P3, momentum and collisions (Track A2)

Two bodies collide or push apart (IB Physics A.2, 1-D SL, 2-D HL), `POST
/api/v1/foundations/physics/collisions/simulate`, the page `/foundations/physics/collisions`. Code:
`backend/src/simforge/foundations/physics/collisions/{core,schemas,model}.py`, route
`api/routes/foundations_physics.py`. Plan and decisions D4-D16: `docs/plans/TRACK_A_A2_PLAN.md`.
These are **model identities**, not claims about real collisions (`IB_FOUNDATIONS.md`).

### What it computes, and how each number is obtained
- **1-D collision:** v₁ = V − e·m₂(u₁ − u₂)/(m₁ + m₂), v₂ = V + e·m₁(u₁ − u₂)/(m₁ + m₂) with
  V the centre-of-mass velocity (e = 0, perfectly inelastic, is momentum alone, syllabus; general
  e is an **extension**). Kinetic energy lost from the closed form ½μ(1 − e²)(u₁ − u₂)², with no
  cancellation near e = 1. u₁ > u₂ is required (the bodies must meet).
- **1-D explosion:** two parts at a common u, v₁ given (v₁ ≤ u), v₂ from momentum; the energy
  released is ½m₁(v₁ − u)² + ½m₂(v₂ − u)², a sum of squares, so never negative (proved, D8).
- **2-D (HL):** u₁, u₂ and v₁ given, v₂ from momentum in each component; the kinetic-energy change
  (by difference) classifies the collision: elastic within the rounding allowance, inelastic,
  perfectly inelastic (v₁ = v₂), or "energy gained" (flagged: needs a stored energy source).
- **Force-time graph:** a half-sine pulse of area J over the contact time Δt, beside the average
  force J/Δt; the peak is π/2 times the average. The **shape is a modelling choice**; only the area
  and the average come from the syllabus.
- **Per-run checks** (a ratio of the measured error to C·ε·scale, C = 16, an engineering bound,
  pass at or below 1): FC-MOMENTUM (each component, scale Σm(|u| + |v|)); FC-THIRD-LAW (J₁ + J₂ = 0);
  FC-RESTITUTION (1-D collision, scale max|v|); FC-ENERGY (closed form against the difference of
  the totals, scale KE before + after); FC-ENGINE (1-D collision: the roadmap 4.1 event-driven
  engine, a separate code path, gives the same v₁ and v₂); FC-PULSE (the trapezoid sum of the
  pulse equals J·(h/2)cot(h/2), h = π/200, exactly in real arithmetic, since
  Σₖ sin(kh) = cot(h/2)); FC-ENERGY-2D (informational).
- **Output cap** (D15, chosen, not physics): any final velocity component above 1000 m/s is refused
  with a 422 naming it. A 1-D collision never reaches it: |v| ≤ 3·max|u| ≤ 300 m/s (proved: the
  coefficients of u₁ and u₂ in each formula sum in absolute value to at most 3).

### Proved, tested, observed
- **Proved:** the identities below follow from the definitions (momentum conservation and
  Newton's restitution law); the explosion energy is a sum of squares; the pulse's trapezoid sum.
- **Tested exactly** (`tests/foundations/physics/test_collisions_core.py`, 364 tests): every core function runs on `fractions.Fraction`, so on a grid of masses, velocities and
  e ∈ {0, ¼, ½, 1} these hold **with no tolerance**: momentum conserved; v₂ − v₁ = e(u₁ − u₂); the
  loss equals ½μ(1 − e²)(u₁ − u₂)² worked out independently; impulses equal and opposite; the
  textbook form [(m₁ − e·m₂)u₁ + (1 + e)m₂u₂]/(m₁ + m₂); frame independence (adding w to every
  velocity adds w to the outcome and leaves the loss unchanged); explosion momentum and energy
  (two closed forms); 2-D momentum per component and rotation by a right angle. Hand-worked
  examples: (1, 1), e = 1, (2, 0) → (0, 2); (1, 3), e = 1, (4, 0) → (−2, 2) with impulses −6 and +6
  N s; (2, 3), e = 0, (5, 0) → (2, 2); explosion (1, 3) from rest, v₁ = −3 → v₂ = 1, 6 J; 2-D equal
  masses (4, 0) → (2, 2) and (2, −2), 8 J before and after, at 90°.
- **Tested in floats** (`test_collisions_model.py`, 305 tests): on a corner grid (masses 0.01, 1 and 1000 kg,
  so mass ratios up to 10⁵ both ways; velocities ±100 m/s; e = 0, 0.3, 1) every check passes, the
  outcome is within 16ε·max|u| of the exact Fraction answer, and |v| ≤ 3·max|u|; explosions from
  rest and moving (refused above the cap); 2-D classification; a planted mutant (u₁ and u₂ swapped
  in v₂'s formula) fails a check; the pulse's Simpson area equals J within 10⁻⁸; the 1-D frames
  meet at x = 0 at t = 0 and never cross. API (`tests/api/test_foundations_collisions_api.py`, 18 tests):
  422s for NaN, ±Infinity, each bound, bodies that never meet, v₁ > u, an unknown kind or field, and
  an output above the cap; the hand-worked examples over HTTP; a saved run replays identically.
- **Observed** (2026-12-05, this cloud CPU, the 1-D corner grid): the largest check ratios are
  FC-MOMENTUM 0.03, FC-THIRD-LAW 0.03, FC-RESTITUTION 0.05, FC-ENERGY 0.07, FC-PULSE 0.10 and
  FC-ENGINE 0.10, so C = 16 has a margin of about 10. The test holds them at or below 0.5.

### Limitations
- The 2-D case takes v₁ as an input (the IB HL question shape, D9); smooth discs with a contact
  angle are the Phase 4 model (`physics.collisions.discs`), not this one.
- The pulse shape is illustrative; real contact forces depend on the materials.
- In 2-D nothing checks that the bodies actually meet (v₁ is an input); equal velocities, even
  zero, are classified "perfectly inelastic". A change of kinetic energy below 0.1% gets a note
  that rounded inputs may hide an elastic collision.
- The syllabus lines relied on (A.2: momentum, impulse J = FΔt, elastic and inelastic collisions,
  explosions and their energy; 1-D quantitative for SL and 2-D for HL; simultaneous momentum and
  energy equations not required) were re-checked on 2026-12-05 against the author's copy of the
  Physics guide (first assessment 2025).

## `physics.foundations.gravity` v1.0.0: IB Foundations P9, gravitational fields and circular orbits

A small body on a circular orbit round a planet or star, or the field and potential on the line
joining two bodies (IB Physics D.1), `POST /api/v1/foundations/physics/gravity/simulate`, the page
`/foundations/physics/gravity`. Code: `backend/src/simforge/foundations/physics/gravity/
{core,schemas,model}.py`, route `api/routes/foundations_physics.py`. G = 6.67430e-11 m³ kg⁻¹ s⁻²
(CODATA 2018), shared with the 4.3 engine. These are **model identities** for point masses, not
claims about real orbits (`IB_FOUNDATIONS.md`).

### What it computes, and how each number is obtained
- **Circular orbit** (every value a closed form): g = GM/R² at the surface and GM/r² at the orbit,
  F = GMm/r², v = √(GM/r), T = 2π√(r³/GM), T²/r³ beside 4π²/(GM) (SL); V = −GM/r, the kinetic,
  potential and total energies (GMm/(2r), −GMm/r, −GMm/(2r)), the escape speed √(2GM/r) from the
  orbit and the surface, the energy to reach the orbit from rest on a non-rotating surface and the
  energy to move to a second radius (HL). Refused: r or r_new not above the body's radius R, or
  m > M. A note warns when the surface escape speed exceeds 0.1c (Newtonian gravity no longer a
  good model); the bounds allow such inputs (M up to 10³² kg inside R = 1 m).
- **Field on a line** (the resultant g is SL, the potential HL; one axis, + towards body 2): the resultant g and
  V between the surfaces, the null point x₀ = d/(1 + √(M₂/M₁)) and the potential there. Refused:
  bodies that overlap. A note says when x₀ lies inside a body.
- **The IB treatment ignores the central body's motion.** The 4.3 two-body engine
  (`physics.orbits.two_body`), a separate code path, is started at v = √(GM/r) with μ = G(M + m);
  vis-viva then gives exactly e = m/(M + m) and a = r(M + m)/(M + 2m), so the engine's period is a
  little shorter than the IB one. A note appears when m/(M + m) > 10⁻³.
- **Per-run checks** (a ratio of the error to C·ε·scale, C = 16, an engineering bound, pass at or
  below 1): GF-THIRD-LAW (T²/r³ against 4π²/(GM)); GF-ENERGY (Ek + ½Ep = 0 and Ek + Ep − E = 0);
  GF-ESCAPE (v_esc = √2·v). These three rearrange the same closed forms, so they only catch
  transcription errors. GF-GRADIENT (g against the exact difference quotient −ΔV/Δr =
  GM/(r² − h²), h = 10⁻⁴r, scale |V|/h); GF-ENGINE (engine e and period against the vis-viva
  closed forms, a separate code path); on a line GF-NULL (the two pulls cancel at x₀, scaled by
  κ = 1 + x₀/(d − x₀), since d − x₀ inherits an absolute rounding of about ε·d) and GF-GRADIENT
  (scale |V| plus d times the field terms, since the positions xc ± h and d − x are rounded by
  about ε·d; without that term very unequal radii failed the check).

### Proved, tested, observed
- **Proved:** the closed forms above follow from Newton's law of gravitation for point masses on
  circular orbits; the difference quotient of −GM/r is GM/(r² − h²) exactly in real arithmetic;
  the vis-viva result for the engine's start.
- **Tested** (`tests/foundations/physics/test_gravity.py`, 49 tests): every formula against the same
  formula in 50-digit `decimal` on a grid of masses 10¹⁵ to 10³² kg and radii 10³ to 10¹³ m (within
  10⁻¹⁴ relative, about 45ε); hand-worked values (Earth's surface g ≈ 9.82 N/kg, escape speed ≈ 11.19
  km/s, geostationary period one sidereal day 86 164.1 s to 0.01%, Earth-Moon null point 3.46023 ×
  10⁸ m); the null point cancels in `decimal`; the engine against the vis-viva forms for
  m/M from 10⁻²¹ to 1; orbit energies and changes; every preset passes every check; the
  relativistic note; refusals.
  API (`tests/api/test_foundations_gravity_api.py`, 9 tests): hand values over HTTP, 422s, and a
  saved run of each case replays identically.
- **Observed** (2026-12-05, this cloud CPU, on the test grid: masses 10¹⁵ to 10³² kg, radii to
  10¹³ m, m/M up to 1; on a line every mass pair with equal, very unequal (10¹⁰ m and 1 m) radii
  and gaps from 10⁻⁶ of the radii up): the largest check ratios are GF-THIRD-LAW 0.103, GF-ESCAPE
  0.057, GF-GRADIENT 0.026, GF-ENGINE 0.065, and on a line GF-NULL 0.145 and GF-GRADIENT 0.024, a
  margin of about 7. Other inputs within the bounds may give other ratios. The test holds them
  at or below 0.5.

### Limitations
- Point masses (or spheres, outside them), circular orbits, no other bodies, no drag (its effect is
  only described, as in the guide), a non-rotating surface for the launch energy.
- Fields only along the line joining two bodies (the guide's scope); no field maps.
- The syllabus lines relied on (D.1 SL: Kepler's laws, Newton's law, g, field lines; HL: Ep, V,
  g = −ΔV/Δr, W = mΔV, equipotentials, escape and orbital speed, drag qualitatively; orbits
  circular, fields along the line joining two bodies) were checked on 2026-12-05 against the
  author's copy of the Physics guide (first assessment 2025).

## `physics.foundations.shm` v1.0.0: IB Foundations P5, simple harmonic motion

A mass on a spring, or a simple pendulum at small angles (IB Physics C.1), `POST
/api/v1/foundations/physics/shm/simulate`, the page `/foundations/physics/shm`. Code:
`backend/src/simforge/foundations/physics/shm/{core,schemas,model}.py`, route
`api/routes/foundations_physics.py`. These are **model identities** for ideal, undamped SHM, not
claims about real springs or pendulums (`IB_FOUNDATIONS.md`).

### What it computes, and how each number is obtained
- **SHM, both cases** (closed forms, the guide's convention x = x₀ sin(ωt + φ)): ω = √(k/m) or
  √(g/l), T = 2π/ω, f = 1/T, ω²x₀ (SL); ωx₀, E = ½mω²x₀², and the start x₀ sin φ, ωx₀ cos φ (HL).
  Curves over two periods (161 times): x, v, a = −ω²x, ½mv² and ½mω²x².
- **Pendulum** (x is the arc lθ, θ₀ entered in degrees, from 0.01° to 90°): the SHM numbers above, then
  (beyond IB) the exact period for release from rest at θ₀, 2π√(l/g)/AGM(1, cos(θ₀/2)) (the
  complete elliptic integral by the arithmetic-geometric mean), how much shorter the SHM period
  is, and the real energy mgl(1 − cos θ₀). A note gives the shortfall every run, and a second
  note says the motion is not SHM when it exceeds 1%.
- **Per-run checks** (pass at or below 1): SHM-ENERGY (Ek + Ep against E at every time, C·ε·E);
  SHM-SPEED (v² against ω²(x₀ − x)(x₀ + x), C·ε·(ωx₀)²); SHM-PERIOD (x(t + T) against x(t), scale
  x₀ times the phase size); these three are engineering bounds with C = 16 (not proved) and
  rearrange the same closed forms, so they only catch transcription errors. SHM-ENGINE: the
  roadmap 2.3 oscillator engine (`physics.oscillator.numerical.integrate`, DOP853 at rtol = atol
  = 10⁻¹⁰, a separate code path) at its step times against x₀ sin(ωt + φ), within the 2.3
  model's own measured displacement threshold for two cycles. SHM-PENDULUM-EXACT: θ'' =
  −(g/l) sin θ integrated without the small-angle step (time to the bottom, times 4, rtol 10⁻¹²)
  against the AGM period, within 10⁻⁸ relative (a stated choice).

### Proved, tested, observed
- **Proved:** the closed forms follow from a = −ω²x; the AGM formula for the complete elliptic
  integral; E = ½mω²x₀² is constant because sin² + cos² = 1.
- **Tested** (`tests/foundations/physics/test_shm.py`, 57 tests): x, v and a against 50-digit
  `decimal` with sin and cos from their Taylor series, over x₀ from 1 mm to 2 m, ω from 0.03 to
  1000 rad/s and φ from −π; hand values (ω = √40 = 6.32456 rad/s and T = 0.993459 s for the
  default spring, T = 2.00607 s for a 1 m pendulum, the seconds pendulum); the exact period against
  SciPy's `ellipk` (a different algorithm) from 1° to 90° within 10⁻¹⁴; the tabulated factors
  1.0019 (10°), 1.0732 (60°) and 1.18034 (90°) and the series 1 + θ₀²/16; period independent of
  amplitude and halved by 4k; the phase sets the start; every preset passes every check; the
  large-angle note; refusals (NaN, infinities, each bound). API
  (`tests/api/test_foundations_shm_api.py`, 10 tests): hand values over HTTP, 422s, and a saved
  run of each case replays identically.
- **Observed** (2026-12-05, this cloud CPU, on the test's corner grid: m, k, x₀ and φ at their
  extremes, pendulums from 0.05 to 50 m, g 1 to 30 N/kg, θ₀ 0.5° to 90°): the largest ratios are
  SHM-ENERGY 0.19, SHM-SPEED 0.17, SHM-PERIOD 0.063, SHM-ENGINE 0.008 and SHM-PENDULUM-EXACT
  0.00006. The test holds them at or below 0.5. Other inputs within the bounds may differ.

### Limitations
- No damping or driving (the main lab's oscillator, roadmap 2.3-2.6, has both).
- The pendulum's x is the arc length; its SHM curves use sin θ ≈ θ even at large θ₀, where only
  the exact period and energy (beyond IB) describe the real motion.
- The syllabus lines relied on (C.1 SL: a = −ω²x, T = 1/f = 2π/ω, T = 2π√(m/k), T = 2π√(l/g),
  energy changes qualitatively; HL: phase angle, x = x₀ sin(ωt + φ), v = ωx₀ cos(ωt + φ),
  v = ±ω√(x₀² − x²), E = ½mω²x₀², Ep = ½mω²x², radians) were checked on 2026-12-05 against the
  author's copy of the Physics guide (first assessment 2025).

## `physics.foundations.kinematics` v1.0.0: IB Foundations P1, kinematics and motion graphs

Motion on a line with constant acceleration, or a projectile without fluid resistance (IB
Physics A.1), `POST /api/v1/foundations/physics/kinematics/simulate`, the page
`/foundations/physics/kinematics`. Code: `backend/src/simforge/foundations/physics/kinematics/
{core,schemas,model}.py`, route `api/routes/foundations_physics.py`. These are **model
identities** for constant acceleration, not claims about real motion (`IB_FOUNDATIONS.md`).

### What it computes, and how each number is obtained
- **Line** (closed forms): v = u + at and s = ut + ½at² at 201 times over [0, T]; the final v and
  s, the average velocity s/T, the turnaround time −u/a when it falls inside the run, and the
  distance travelled (|s| on each side of the turn). Read-outs: the area under the v-t graph by
  the trapezoid rule (exact for a straight line, so only rounding remains) and the gradient of
  the s-t graph at T/2 by a central difference with step T/100 (exact for a parabola).
- **Projectile** (closed forms, g down, no fluid resistance): components u cos θ and u sin θ
  (exactly 0 across at 90°), the time of flight from h + u_y t − ½gt² = 0 written without
  cancellation, the range, the highest point, the landing speed and angle. Refused: a horizontal
  launch from the ground. **Drag comparison** (beyond IB; the guide treats fluid resistance
  qualitatively): when b > 0, a second path from the main lab's exact linear-drag solution
  (`physics.projectile.analytical`), with its range and time of flight (the main lab's
  root-finder, near machine precision) and its highest point (at the apex time, not the largest
  sample).
- **Per-run checks** (a ratio of the error to C·ε·scale, C = 16, an engineering bound, pass at or
  below 1): KIN-SUVAT (v² against u² + 2as at every time, scale (|u| + |a|T)²); KIN-AREA (the
  trapezoid area against s(T), scale 201·(|u| + |a|T)·T, loose); KIN-GRADIENT (the central
  difference against v(T/2), scale the rounding of s divided by the step); PROJ-ENGINE (x, y, vx,
  vy from the main lab's solution at b = 0, a separate code path, at 121 times); PROJ-LANDING (the
  time of flight against the main lab's root-finder, and y there against 0); PROJ-SUVAT (v_y²
  against u_y² − 2g(y − h)). KIN-SUVAT and PROJ-SUVAT rearrange the same formulas, so they only
  catch transcription errors.

### Proved, tested, observed
- **Proved:** v² = u² + 2as follows from the other two; the trapezoid rule is exact for a linear
  integrand and the central difference for a quadratic; a projectile's motions are independent
  because gravity has no horizontal component.
- **Tested** (`tests/foundations/physics/test_kinematics.py`, 113 tests): v and s against exact
  `Fraction` suvat on a grid of u, a and T (the identity v² = u² + 2as holds exactly there); the time
  of flight against the quadratic formula in 50-digit `decimal` for upward, downward and level
  launches; hand values (the default line ends at v = −6 m/s, s = −5 m after 13 m; a ball thrown up
  at 15 m/s; 20 m/s at 45° flies 2.88321 s over 40.7747 m and 10.1937 m high; a horizontal launch
  from 45 m lands after 3.02891 s); complementary angles give equal ranges and 45° beats 44° and
  46°; a horizontal launch's time does not depend on the speed; drag shortens and lowers the path,
  and its highest point matches the closed form at the apex when no sample lands near it;
  every preset passes every check; refusals. API (`tests/api/test_foundations_kinematics_api.py`,
  11 tests): hand values over HTTP, 422s, and saved runs (one ending at s = 0, one with drag)
  replay identically.
- **Observed** (2026-12-05, this cloud CPU, on the test's corner grid: u, a and T at their
  extremes; speeds 0.1 to 200 m/s, angles 0° to 90°, heights 0 and 1000 m, g 1 and 30): the largest
  ratios are KIN-SUVAT 0.097, KIN-AREA 0.0002, KIN-GRADIENT 0.011, PROJ-ENGINE 0.19, PROJ-LANDING
  0.015 and PROJ-SUVAT 0.068. The test holds them at or below 0.5. Off the grid, a review's sweep
  of 20 000 random setups reached PROJ-ENGINE 0.35 (90°, tiny heights), still passing.
- **Subnormal inputs refused (2026-12-10),** in every Foundations physics request: a fuzz
  test found u = 5e-324 m/s failing KIN-AREA and KIN-GRADIENT, 5e-324° a 500, and the same for
  the collisions checks FC-MOMENTUM, FC-THIRD-LAW, FC-ENGINE and FC-PULSE (relative scales
  underflowed to 0). A float with 0 < |x| < 2.2e-308 is now a 422 naming the field; 0 and 1e-300
  still run with every check passing (`tests/api/test_foundations_physics_subnormals.py`, which
  covers kinematics and collisions; gravity and SHM bounds already excluded such values). A
  projectile launched at 0 < θ < 0.001° is refused too: 1e-120° to 1e-138° from the ground
  failed the checks or gave a 500 (a flight shorter than the arithmetic can resolve).

### Limitations
- Constant acceleration only; the drag path is linear drag (the main lab's Stokes model), drawn
  to show the effect qualitatively, not quadratic air resistance.
- The syllabus lines relied on (A.1, SL and HL alike: the equations of motion for uniform
  acceleration, motion graphs, projectiles without fluid resistance quantitatively, fluid
  resistance qualitatively) were checked on 2026-12-05 against the author's copy of the Physics
  guide (first assessment 2025).

## `physics.foundations.decay` v1.0.0: IB Foundations P10, radioactive decay as a random process

N₀ identical nuclei, each decaying at random with half-life T½ (IB Physics E.3), stepped in
Δt = T½/s for H half-lives, R seeded runs; `POST /api/v1/foundations/physics/decay/simulate`,
page `/foundations/physics/decay`. Code: `backend/src/simforge/foundations/physics/decay/
{core,schemas,model}.py`, route `api/routes/foundations_physics.py`; plan
`docs/plans/TRACK_A_P10_PLAN.md`. Tests: `backend/tests/foundations/physics/test_decay_model.py`
and `backend/tests/api/test_foundations_decay_api.py` (an independent test writer), and the decay
cases of `test_registry.py`, `test_replay.py` and `test_golden_digests.py`. These are **model
identities** for independent, memoryless nuclei, not claims about real samples (no background,
detector, daughters or chains).

### What it computes, and how each number is obtained
- **Random runs:** each nucleus survives a step with probability p = 2^(−1/s), so
  N_{k+1} ~ Binomial(N_k, p), drawn with NumPy's binomial sampler from one PCG64 stream per run
  (`SeedSequence(seed).spawn(R)`, so run 1 does not depend on R).
- **Formulas:** λ = ln 2/T½, the expected curve N₀·2^(−t/T½), the expected step activity
  N₀·q_k(1 − p)/Δt and its ratio to λN at the start of the step, (1 − p)/(λΔt) (0.966 at s = 10,
  0.72 at s = 1). The band is the exact pointwise 2.5 % and 97.5 % quantiles of
  Binomial(N₀, 2^(−t/T½)) (SciPy `binom.ppf`), so at least 95 % of runs lie inside **at each time
  separately**.
- **Estimates from the random data:** run 1's first crossing of N₀/2, linearly interpolated (the
  SL graph method; resolution Δt; random error of either sign, and joining grid points with straight
  lines on a curving graph tends to read it a little late, most with few steps per half-life); the same on the mean of runs;
  and (AHL) weighted least squares of ln(mean N) on t at the times where R·N₀·q ≥ 100 (fixed by the
  inputs), weights R·N₀·q. Each is labelled an estimate with its error sources.
- **Display:** at most 201 display times and the first 20 runs; checks and estimates use the full
  grid.

### Proved (plan, "Proofs the tests rely on")
- **Thinning:** a binomial thinned by an independent binomial is binomial, so
  N(t_k) ~ Binomial(N₀, 2^(−k/s)) **exactly**: the step size causes no error at grid times, and the
  joint law at grid times is that of continuous exponential lifetimes.
- Mean N₀q, variance N₀q(1 − q) (largest, N₀/4, at one half-life; the relative spread keeps
  growing as N falls); totals of independent runs are Binomial(R·N₀, q).

### Tested
- **Exact laws:** N at a grid time over 400 fixed seeds against the exact Binomial law (integer
  arithmetic, not the code) by a chi-square goodness of fit at p = 10⁻⁶, for s = 1, 10, 50 and at
  two half-lives with s = 3; a single nucleus survives one half-life in a count inside the exact
  Binomial(400, ½) interval; totals over 200 runs at each whole half-life inside the exact
  intervals at 10⁻⁶/6 each (Bonferroni over 6 times).
- **Band:** equal to the exact quantiles (CDF(lo − 1) < 0.025 ≤ CDF(lo), and at the top) for
  several N₀ and q, in exact arithmetic.
- **Fit:** on N₀ = 10⁶, H = 6, λ̂ within 6 standard errors from the delta method with the full
  covariance of the cumulative path; an exact exponential returns its half-life within 1e-11; the
  weights checked against an exact `Fraction` solution.
- **Edges and refusals:** N₀ = 1, R = 1, H = 1, T½ at 10⁻⁶ and 10¹² (finite activities), exactly
  100,000 draws accepted, over the limit refused with what to change; non-finite, subnormal,
  booleans and floats where integers are expected refused; each check fails on a corrupted input.
- **Streams and replay:** the same seed reproduces every run; run 1 unchanged when R changes; the
  rows match an independent construction of the spawned streams.

### Per-run checks
`decays_add_up` (exact identity; bookkeeping, true by construction); `survivors_at_half_life` and
`survivors_at_end` (statistical tests: the total over all runs inside the exact central
1 − 10⁻⁶ interval of Binomial(R·N₀, q); informational when that interval is the whole range;
the end check is omitted when H = 1); `spread_at_half_life` (statistical, approximate:
Σ(Nᵢ − N₀/2)²/(N₀/4) against the χ²_R quantiles at 5e-7 and 1 − 5e-7, run when R ≥ 10 and
N₀/4 ≥ 10, a heuristic; near that edge the exact lower tail reaches about 8e-7, at R = 10,
N₀ = 41). A correct model
fails some statistical check in at most about 3 runs in a million.

### Replay tolerances
Counts exact; floats (λ, means, estimates) 1e-12 relative for libm's log and exp. NumPy does not
promise the same binomial stream across versions or platforms, so another NumPy may need the
golden run re-pinned (as the other seeded models).

### Observed (2026-12-14, cloud container, 4-core Xeon 2.1 GHz)
The default request computes in about 3 ms; the costliest accepted (10⁶ nuclei, 25 runs × 20
half-lives × 200 steps) in about 0.1 s.

### Known limitations
Independent nuclei with one constant decay probability; no background count, detector efficiency
or count rate, no daughters or decay chains; activity is the mean over a step, not λN at an
instant; the half-life estimates use only the first halving.

## `physics.foundations.uncertainty` v1.0.0 and `physics.foundations.graphing` v1.0.0: IB Foundations P11, uncertainties and graphing

Propagating the uncertainties of two measurements, and graphs with error bars (IB Physics Tool
3), `POST /api/v1/foundations/physics/uncertainty/simulate` and `.../graphing/simulate`, pages
`/foundations/physics/uncertainty` and `/foundations/physics/graphing`. Code:
`backend/src/simforge/foundations/physics/{uncertainty,graphing}/{core,schemas,model}.py`, routes
`api/routes/foundations_physics.py`; plan `docs/plans/TRACK_A_P11_PLAN.md`. These are **model
identities** for idealised measurements, not claims about any real experiment.

### What it computes, and how each number is obtained
- **IB rule** (formula, plan D4): absolute uncertainties add for a sum or difference, fractional
  ones for a product or quotient, |n| times the fractional one for a power. A first-order
  estimate of the worst case.
- **True worst case** (exact, D5): f at the corners of the box a ± Δa, b ± Δb. Exact because on
  the allowed inputs (a, b > 0 and fractional uncertainty ≤ 0.5 for ×, ÷ and powers) f is
  monotonic in each variable.
- **Quadrature spread** (first-order approximation, D6) with σ = Δ/√3 (uniform) or Δ (normal),
  labelled beyond the syllabus.
- **Mean, variance and fourth central moment of f** (Gauss quadrature of the centred integrand,
  64 × 64 Legendre nodes for uniform errors, 40 × 40 Hermite nodes for normal). Raw-moment
  formulas were rejected in review: they cancel catastrophically ((1000 ± 0.001) + (1000 ±
  0.001) gave a variance of 1e-4 instead of 6.7e-7).
- **Monte Carlo sample** (random, seeded: one PCG64 stream, all a-draws then all b-draws): mean,
  standard deviation, extremes and a 40-bin histogram.
- **Graphing** (D10-D11): ordinary least squares with standard errors (an extension); the exact
  maximum- and minimum-gradient lines through every bar, by enumerating the lines through one end of
  bar i and one end of bar j (every vertex of the feasible polygon in the (m, c) plane is such a
  line); Δm = (m_max − m_min)/2, the largest-gap convention, Δc = |c_max − c_min|/2; when no line
  fits, a labelled by-eye fallback through opposite ends of the first and last bars.
- **Per-run checks:** inside_worst_case (exact identity, uniform errors only: every sample lies
  in the corner range, allowance 8 ulp of the larger of |a| + |b| + Δa + Δb and the corner values); ib_rule_exact_for_sums (numerical
  diagnostic for + and −, informational gap otherwise); sample_mean and sample_variance
  (statistical tests, |z| ≤ 5 against the quadrature moments; normal approximation, nominal
  rate about 6e-7 each, higher for skewed results at small M: approximate);
  least_squares_residuals (Σr = 0 and Σ(x − x̄)r = 0 to 64n ulp); extreme_lines_fit (exact
  identity, allowance 1e-9 of the size of the numbers compared); least_squares_between
  (numerical diagnostic when the least-squares line fits every bar).

### Proved, tested, observed
- **Proved:** the rule is exact for sums; for a product the worst case is the rule plus ΔaΔb; for
  a quotient the rule × b/(b − Δb); the extreme gradients of the feasible polygon are at vertices
  of the form above, and with two distinct x values the polygon is bounded.
- **Tested** (`tests/foundations/physics/test_uncertainty_model.py`, 156 tests;
  `test_graphing_model.py`, 82; API `tests/api/test_foundations_uncertainty_api.py`, 22, and
  `test_foundations_graphing_api.py`, 10; written apart from the build): the rule by hand for
  every operation and preset; the worst case against a 201 × 201 grid and the closed forms; the
  quadrature moments against closed forms and SciPy `quad`/`dblquad`; the catalogue example
  ((x ± 1) + (y ± 1): σ ≈ 1.41 normal, 0.82 uniform); the 10⁶-sample worst case for
  (10 ± 0.1)(5 ± 0.2) lies in (2.48, 2.52]; least squares against `numpy.polyfit`; the extreme
  lines against SciPy `linprog` on 20 random feasible data sets; infeasible sets and the
  fallback; refusals (booleans, subnormals inside graph points, limits); extreme allowed corners
  pass every check; checks fail on corrupted inputs. Regressions from the whole-step review:
  data far from x = 0 (years; x near 9e11) no longer gives false check results (x is centred),
  and a vanishing x spread or power is refused instead of a 500.
- **Observed** (2026-12-15, this cloud CPU): 10⁶ samples take about 0.03 s; 50 points about
  0.01 s. The default page gives IB 2.5, worst case 2.52 and sample sd 1.19018 (exact 1.19026).

### Limitations
- y error bars only; two quantities and one operation; no linearising transforms in the app;
  rounding to 1-2 significant figures is a labelled common convention, not an IB rule.
- The error shape needed for the sample is an assumption the IB does not make; normal errors are
  refused for ÷, negative or fractional powers (no mean exists) and above 20 % for × and powers
  (the variance test is unreliable there: P(z > 5) ≈ 1e-3 simulated for x⁴ at σ = 0.5a, M = 1000,
  in the plan review; at the minimum M = 10⁴ and the 20 % cap the whole-step review saw |z| at
  most 4.2 over 3,000 seeds).

## `economy.solow` v1.0.0: Solow growth model in discrete time

Engine: `backend/src/simforge/economy/solow/simulation.py` (pure). Orchestration and per-run
checks: `model.py`. Tests: `backend/tests/economy/test_solow.py`,
`backend/tests/api/test_solow_api.py`.

### Model
Production `Y_t = K_t^α (A_t L_t)^(1−α)`, with `L_{t+1} = (1+n)L_t` and `A_{t+1} = (1+g)A_t`.
A share `s_t` of year-t output is saved and becomes capital at the start of year t+1;
depreciation applies to `K_t`: `K_{t+1} = s_t Y_t + (1−δ)K_t`. Dividing by
`A_{t+1}L_{t+1} = D·A_tL_t`, with `D = (1+n)(1+g)`, gives the recurrence for capital per
effective worker `k = K/(AL)`:

`k_{t+1} = f(k_t) = [s_t k_t^α + (1−δ)k_t] / D`

Output per effective worker is `y = k^α`, consumption `c = (1−s)y`, investment `i = sy`.
Output per actual worker is `Y/L = A_t·y_t`, reported as an index with year 0 = 100.

**Policy experiment.** `s_t = s₀` for `t < T_c` and `s₁` for `t ≥ T_c`, with
`0 ≤ T_c < H`. Because `s_t` is applied to year-t output, the first capital stock affected
is `k_{T_c+1}`; consumption changes already at `t = T_c`.

**Accepted inputs.** `α ∈ [0.05, 0.95]`, `s ∈ [0.01, 0.99]`, `δ ∈ [0, 1]`,
`n ∈ [−0.05, 0.10]`, `g ∈ [0, 0.10]`, `k₀/k*(s₀) ∈ [0.01, 10]`, `H ∈ [1, 500]` years, and
`λ = n + g + ng + δ ≥ 10⁻³` (with a 10⁻¹² relative allowance so inputs whose exact sum equals
the bound are not rejected by rounding). Under these bounds `k*` lies between about `10⁻⁴²` and
`10⁶⁰`, so nothing can overflow or underflow; the model still checks every path is finite.

### Mathematical guarantees (proved; the tests check the implementation obeys them)
Let `λ = D − (1−δ) = n + g + ng + δ > 0` and `φ(k) = f(k)/k = [s k^(α−1) + 1 − δ]/D`.

1. **f is strictly increasing on k > 0**: `f′(k) = [αs k^(α−1) + 1 − δ]/D > 0`.
2. **Unique positive steady state.** φ is continuous and strictly decreasing (α − 1 < 0),
   tends to ∞ as k → 0 and to `(1−δ)/D < 1` as k → ∞ (equivalent to λ > 0). So φ = 1 at
   exactly one point, `k* = (s/λ)^(1/(1−α))`, with `f(k) > k` below it and `f(k) < k` above.
3. **Side-preserving monotone convergence.** If `0 < k < k*`, then `k < f(k) < f(k*) = k*`
   (by 2 and 1). The path rises strictly and is bounded by k*, so it converges; by continuity
   the limit is a positive fixed point, which by 2 is k*. Symmetrically from above.
4. **Monotone growth of output per worker.**
   `G_t = (Y/L)_{t+1}/(Y/L)_t − 1 = (1+g)·φ(k_t)^α − 1`. Below k*, `k_t` rises (3) and φ falls
   (2), so `G_t` falls strictly, stays above g (since φ > 1), and tends to g. Above k*, it
   rises strictly towards g from below.
5. **Policy stretches.** 3 and 4 apply separately to each constant-savings stretch,
   `t = 0…T_c` with `k*(s₀)` and `t = T_c…H` with `k*(s₁)`. The side of `k*(s₁)` on which the
   second stretch starts depends on `k_{T_c}`, **not** on whether s rose or fell: both
   sides occur for both directions. The first stretch is finite, so only "moves strictly
   towards k*(s₀)" is claimed there, not convergence.
6. **Convergence factor.** `ρ = f′(k*) = (αλ + 1 − δ)/D ∈ (0, 1)`, and
   `1 − ρ = (1−α)λ/D`. ρ does not depend on s.
7. **Golden rule.** Steady-state consumption per effective worker is
   `c*(s) = (1−s)k*(s)^α = k*^α − λk*` (using `s k*^α = λ k*`). This is strictly concave in
   k* with maximum at `k_gold = (α/λ)^(1/(1−α))`, and `k*(s)` is strictly increasing, so the
   unique maximising savings rate is **`s_gold = α`**, for every n, g, δ. Since `A_t` does not
   depend on s, the same s maximises steady-state consumption per actual worker.
8. **Continuous-time link.** Scaling all four rates by ε (one model year represents a period
   ε) gives `k*_ε = (ŝ/(λ̂ + ε n̂ĝ))^(1/(1−α))`, which tends to the continuous-time
   `(ŝ/λ̂)^(1/(1−α))` with first-order error; the two agree exactly when `n̂ĝ = 0`. In
   continuous time `z = k^(1−α)` obeys `dz/dτ = (1−α)(ŝ − λ̂z)`, so
   `z(τ) = z* + (z₀ − z*)e^(−βτ)` with `z* = ŝ/λ̂` (the capital-output ratio, in years) and
   `β = (1−α)λ̂` (per year), and `(1−ρ)/ε → β`.

**Approximation, labelled as such:** the half-life `ln 0.5 / ln ρ` comes from linearising f
at k*, so it describes small deviations only.

### Numerical-analysis issue handled: cancellation in λ
`λ = (1+n)(1+g) − (1−δ)` subtracts two numbers close to 1 when the rates are small. On the
grid below this lost up to about 900 units of `u·(1/(1−α)+2)` in `k*` (516 u in λ itself for
`n = 0, g = 0.001, δ = 0.0011`). SimForge computes `λ = n + g + ng + δ` directly (worst error
on the grid: 1.39 u) and `1 − ρ = (1−α)λ/D` directly; the half-life uses
`log1p(−(1−ρ))`. A test documents the cancellation so the direct form is not "simplified"
back.

### Empirical evidence (held on the grid; not theorems)
Grid: every combination of `α ∈ {0.05, 0.3, 0.6, 0.9, 0.95}`, `s ∈ {0.01, 0.2, 0.5, 0.99}`,
`δ ∈ {0, 0.0011, 0.05, 1}`, `n ∈ {−0.05, 0, 0.1}`, `g ∈ {0, 0.001, 0.05, 0.1}` with
`λ ≥ 10⁻³`: 780 cases, 195 distinct economies. `u = 2⁻⁵³ ≈ 1.1e-16`.

| Quantity | Bound tested | Worst observed |
|---|---|---|
| λ relative error vs exact rational | 4 u | 1.39 u |
| `k*` relative error vs 60-digit `Decimal` | 8 u·(1/(1−α)+2) | 3.21 u·(1/(1−α)+2) |
| Steady-state residual `|f(k*)−k*|/k*` | 1e-13 | 5.0 u (5.6e-16) |
| `max_t |k_t/k* − 1|` starting at k*, 500 years | 64 u/(1−ρ) | 4.75 u/(1−ρ) |

The `64 u/(1−ρ)` form comes from a heuristic: rounding of a few u per step, damped by a
factor ρ per step, accumulates to at most about `u/(1−ρ)`. It is **a hypothesis that held
with a wide margin on this grid**, not a proven bound. In one slow case
(`1/(1−ρ) ≈ 9 100`), a path run for 545 455 years ended within 1.1e-12 of k*, inside the bound.

Policy-change evidence: 13 248 two-stretch paths (4 α × 3 δ × 3 n × 3 g × 12 ordered
(s₀, s₁) pairs × 4 starting ratios × 3 policy years) obeyed guarantees 3-5 in both stretches,
with every (direction, side) combination occurring. The test suite runs a smaller version of
this (3 economies) that also asserts all combinations occur.

### What is tested
| Check | Kind |
|---|---|
| `k*` matches the formula and is a fixed point; ρ equals a finite-difference `f′(k*)`; `ρ^half-life = 0.5` | Exact reference |
| λ accurate to 4 u; subtraction form demonstrably worse | Exact reference / regression guard |
| Strictly monotone, side-preserving paths and strictly monotone `G_t` (195 economies × 3 s × 4 starts) | Guarantees 3-4 |
| Paths reach k* (e^−60 of the gap removed) for fast, slow and extreme cases | Guarantee 3 |
| Two-stretch policy paths, side read from data, all combinations present | Guarantee 5 |
| `(k_{t+1}−k*)/(k_t−k*) → ρ` with error proportional to the deviation | Guarantee 6 / Taylor |
| Golden rule: `k*` by **Brent root-finding** (not the closed form), then a bounded maximiser gives `|s_opt − α| ≤ 1e-6` (5 economies); `c*(α)` beats a 197-point grid of s; α wins in long simulations | Guarantee 7, independently |
| At k*: y constant, `G_t = g`, total output grows at `n + g + ng`, index `= 100(1+g)^t` | Effective vs actual worker |
| Continuous limit: steady-state and path errors first order (fitted 0.95-1.05), exact when n̂ = 0, `(1−ρ)/ε → β`; closed-form z solution satisfies the ODE | Guarantee 8 |
| Baseline and scenario bit-identical (`tobytes`) for `k, y` at `t ≤ T_c` and `c, i` at `t < T_c`; differ at `c_{T_c}` and `k_{T_c+1}`; `s₁ = s₀` reproduces the baseline | Policy timing |
| API: shapes, formulas, timing, logging and hash; corners of the input box stay finite; 23 invalid payloads (bounds, λ = 0 and λ = 5·10⁻⁴, policy year ≥ horizon, unknown fields, NaN/±Infinity) give 422 | Contract |
| Per-run checks (`test_solow_checks.py`): the identity check counts a 1-ulp change in any of k, y, c, i before the change; its note is well formed for `T_c = 0`; the convergence note states the true reason (default run: 80 years = 6.5 half-lives, about 12.7 more needed), and simulating the predicted extra 157 years lands within a factor 2 of 1e-6; `|G − g|` is ~0 at the steady state and uses the final year; non-finite paths or half-life give a 422 domain error, not a 500. Mutation-checked: weakening the λ rule, dropping y from the identity, reading `G_0` and swapping the notes each fail a test | Per-run checks |

### Per-run checks shown in the app
Steady-state residuals for s₀ and s₁ (numerical diagnostic, limit 1e-13), baseline =
scenario before the change (exact identity over k and y for `t ≤ T_c` and c and i for
`t < T_c`, must be 0 mismatches), distance from `k*(s₁)` in the final year and `|G − g|` in
the final year (information only). When the distance is above 1e-6, the note says how many
half-lives have passed and estimates, from the linearisation, how many more are needed. These
describe one run; the guarantees above are what make them meaningful. The form also applies
the λ ≥ 10⁻³ rule before sending; the bound is read from the API contract
(`x-min-effective-depreciation`), and the server stays the authority.

### Observed (2026-10-15, default inputs)
`α = 0.3, s₀ = 0.2, s₁ = 0.3, δ = 0.05, n = 0.01, g = 0.02`: `k*(0.2) = 3.68924`,
`k*(0.3) = 6.58409` (= golden rule, since s₁ = α), `ρ = 0.945506`, half-life 12.37 years,
residuals 1.1e-16.

### Limitations
- A teaching model. Constant exogenous rates, one good, a closed economy, full employment,
  no government or money. Its numbers are illustrative model output, not forecasts.
- Discrete annual timing is a modelling choice; the continuous-time version differs by the
  `ng` term in the steady state and by first-order terms along the path.
- Only one permanent change of the savings rate. Other shocks belong to later Economy Lab
  phases.
- The rounding bounds are empirical (see above).
- Numeric strings such as `"100"` are coerced to numbers by the API, as everywhere in
  SimForge; this is deterministic and does not affect hashes.


## `economy.multiplier` v1.0.0: Keynesian dynamic multiplier (expenditure lag)

Engine: `backend/src/simforge/economy/multiplier/simulation.py` (pure), shock paths
`economy/shocks.py`. Schemas: `schemas.py`; orchestration, equations and per-run checks:
`model.py`; replay tolerances: `api/routes/economy.py` (`_multiplier_tolerances`). Plan:
`docs/plans/ROADMAP_3_1_PLAN.md` (decisions D1-D10, formulas R1-R7, tolerances). Tests:
`backend/tests/economy/{test_shocks,test_multiplier,test_multiplier_checks,test_multiplier_schemas}.py`,
`backend/tests/api/{test_multiplier_api,test_multiplier_limits}.py`, and the multiplier cases of
`test_registry.py` and `test_golden_digests.py`. Evidence kinds are kept apart below: **proved** is
a derivation on paper (checked by the plan's three reviewers), **tested** is code against exact
rational arithmetic or against an independent float implementation, **observed** is a measured
size on one machine, not a guarantee.

### Model
Period 0 is the baseline steady state. For t ≥ 1: `Y_t = C_t + I_t + G_t + X − M_t`,
`C_t = C̄ + c[(1−τ)Y_{t−1} − T_{t−1}]`, `M_t = m·Y_{t−1}`. So `Y_t = A_t + b·Y_{t−1}` with
`A_t = C̄ + I_t + G_t + X̄ − c·T_{t−1}` and `b = c(1−τ) − m`. Withdrawal rate
`w = 1 − b = (1−c)(1−τ) + τ + m`, computed as that sum of non-negative terms (no cancellation).
A shock `a·ρ^(t−s)` from period `s ≥ 1` enters A at t for spending and private demand, and as
`−c·ΔT_{t−1}` for a lump-sum tax change (one period later). Timing is an **assumption**, shown in
the UI. Accepted inputs: c ∈ [0, 0.95], τ ∈ [0, 0.6], m ∈ [0, 0.6]; C̄, Ī, Ḡ ∈ [0, 1e4];
X̄, T̄ ∈ [−1e4, 1e4]; horizon 1..400; at most 4 shocks of |size| ≤ 1e4, ρ ∈ [0, 1], start < horizon.
Refused: `b < 0` (m above c(1−τ)), baseline `Y* ≤ 0`, non-finite values. A scenario with `Y_t ≤ 0`
is a domain error (422) naming the period. Since c ≤ 0.95, `w ≥ 0.05` and `k = 1/w ≤ 20`.

### Mathematical guarantees (proved on paper; the tests check the implementation obeys them)
With `n = t − s` and a shock `ΔA_t = a·ρ^n` (for a tax change, `a = −c·size` and `s` is one later):
1. **R1.** `Y* = A/w` is the unique fixed point of `Y = A + bY` for 0 ≤ b < 1, and
   `|Y_t − Y*| = b^t |Y_0 − Y*|`.
2. **R2.** `MPS + MPT + MPM + b = 1` exactly, with `MPS = (1−c)(1−τ)`, `MPT = τ`, `MPM = m`,
   so `k = 1/w = 1/(MPS + MPT + MPM)`. (MPS, MPT, MPM and b are shares of *national income*; c is a
   share of *disposable income*.)
3. **R3.** `ΔY_t = a·Σ_{j=0..n} b^j ρ^(n−j) = a(b^(n+1) − ρ^(n+1))/(b − ρ)` for ρ ≠ b, and
   `a(n+1)b^n` for ρ = b; special cases ρ = 0: `a·b^n`; ρ = 1: `a(1 − b^(n+1))/w`.
4. **R4.** A permanent spending or demand change has `ΔY* = a/w`, a permanent tax change
   `−c·ΔT/w`. At a finite horizon the exact value is the R3 path: `ΔY_H = a(1 − b^(H−s+1))/w`.
   The truncation `a·b^(H−s+1)/w` (up to 1.2e-9·a/w at b = 0.95, H = 400) is not a rounding error.
5. **R5.** Balanced budget (ΔG = ΔT = a, permanent): `ΔY* = (1−c)a/w`, which equals `a` when
   τ = m = 0 (and when c = 0), so the Haavelmo (1945) result holds only without the other leakages.
6. **R6.** Permanent ΔG = a: long-run budget `Δbalance* = τa/w − a`; the spending pays for itself
   by the share `τ/w < 1` whenever `(1−c)(1−τ) + m > 0`.
7. **R7.** Superposition: the response to several shocks is the sum of the single responses
   (the model is linear in the shocks).

### Numerical-analysis issue handled
`w` and `ΔY` avoid cancellation: `w` by the direct sum above (never `1 − b`, which loses digits as
b → 1), and the response `ΔY_t = ΔA_t + bΔY_{t−1}` from 0 by its own recurrence, never as the
difference of two level paths (cancellation when ΔY ≪ Y). The level difference is kept as check C3.

### What is tested
Reference arithmetic is `fractions.Fraction` of the exact float inputs, so only the code's own
rounding is measured. Bounds are the plan's first-order forms (Higham 2002, §3.1; `u = 2⁻⁵³`,
`γ_k = ku/(1−ku)`), used at **twice** their value (second-order margin, `nHu ≪ 1` for H ≤ 400).

| What | Test file | Kind |
|---|---|---|
| Shock path equals the exact rational path; 0 before the start, size at the start; one-off lasts one period, permanent stays; general ρ within the repeated-multiplication bound; domain refusals; profile immutable | `test_shocks.py` (26 cases) | Exact reference |
| R1 steady state; R2 as an exact identity on the grid; coefficients `b̂`, `ŵ` within γ_3, γ_5 bounds | `test_multiplier.py` | Exact reference |
| R3 closed forms equal exact rational iteration (two independent computations) for ρ = 0, ρ = b, ρ = 1, general ρ, spending and tax shocks | `test_multiplier.py` | Two independent methods |
| Engine deviation and levels within the derived bounds of the exact rational path, on 44 cases (8 parameter sets, including b = 0 three ways, b = 0.95, τ = 0.6 and m = 0.6c(1−τ), times 5 shock sets, including a cancelling pair and a 4-shock mix, at H = 40, plus 4 cases at H = 400) | `test_multiplier.py` | Exact reference |
| R4 finite-horizon and cumulative forms; R5 balanced budget; R6 long-run budget; R7 superposition | `test_multiplier.py` | Closed forms in `Fraction` |
| The reference helper accepts a correct independent float implementation and **rejects three planted mutants** (b without m, tax change unlagged, shock one period late) | `test_multiplier.py` | Mutation check |
| C1-C5 on hand-made perturbations (1-ulp changes before the first effect, a wrong Y*, an off-by-a-millionth ΔY, a broken identity), the tax lag, the raw start for revenue and balance, a run with one tiny output period; each threshold is a named constant with its derivation comment above it | `test_multiplier_checks.py` | Check logic |
| Domain error naming the first period with `Y_t ≤ 0`; rounds start at the first shock's effective period | `test_multiplier_checks.py` | Check logic |
| Refusals name the bound or both numbers (b < 0, Y* ≤ 0, start ≥ horizon, five shocks, size, ρ, non-finite, unknown fields); values at the bounds accepted | `test_multiplier_schemas.py`, `test_multiplier_limits.py` (HTTP 422) | Contract |
| Default run complete and equal to the closed forms; period 0 is the steady state; saved with inputs, rebuilds and replays identically; every summary field has one finite replay rule; headline; info endpoint | `test_multiplier_api.py` | Contract |
| Golden digest of one run (pinned per version) | `test_golden_digests.py` with `golden_runs.json` | Regression |

On 2026-11-28 the focused run (`tests/economy`, the two multiplier API files, the registry and golden
digests) gave 1212 passed, 0 failed; the multiplier files hold 549 collected cases (26 + 278 + 84 +
80 shocks, engine, checks, schemas, and 12 + 69 API and limits).

### Per-run checks shown in the app
Five checks come with every run. Thresholds are constants in `model.py`, each with its derivation
beside it (twice the first-order bound).

| Id | Kind | Value | Threshold, derivation |
|---|---|---|---|
| C1 `identical_before_first_effect` | exact identity | number of differing entries | 0. Y, C, I, G and X − M compared for `t < e_min` (e = s for spending and demand, s + 1 for a tax change); tax revenue and budget balance for `t < s_min` (a tax change moves revenue at s itself). Same code and inputs, so bit-identical |
| C2 `steady_state_residual` | numerical diagnostic | `\|A + bY* − Y*\|/Y*` | 26u ≈ 2.9e-15: hand count of the roundings (`b̂`, `ŵ`, the division, the evaluation) gives at most 12.7u·Y, first order 13u, doubled (comment above the constant in `model.py`) |
| C3 `deviation_consistency` | numerical diagnostic | `max_t \|(Y^scen − Y^base) − ΔY\| / F_t` | 2: `F_t = E^L,base_t + E^L,scen_t + E^Δ_t + u\|Y^scen_t − Y^base_t\|` (level bounds with the initial term `b^t E_0`, the deviation bound `E^Δ_t`; plan "Tolerances"), so a correct run reads at most 2 |
| C4 `expenditure_identity` | numerical diagnostic | `max_t \|Y − (C+I+G+X−M)\|/\|Y\|` times `min(1, 4/κ_t)` | `2·36·4·u ≈ 3.2e-14`: each side takes at most 35 roundings; the residual is ≤ 36u·σ_t, `σ_t` bounding every partial sum, `κ_t = σ_t/\|Y_t\|`; without cancelling signs `κ < 4`. A period whose inputs cancel (κ_t > 4) has its value scaled by 4/κ_t, **per period**, so one ill-conditioned period cannot loosen the check at the others |
| C5 `distance_to_long_run` | informational | `\|ΔY_H − ΔY*\|/\|ΔY*\|` (or `\|ΔY_H\|` with no permanent shock) | none, `passed = null`; the note gives how many more periods (`b^n`) would bring the gap under 1e-6 |

C2-C4 are checks of the code against its own rounding model, not of the economics; the economics
is what R1-R7 and their tests cover.

### Replay tolerances (`_multiplier_tolerances`)
A replay on another CPU can differ by the bound on each side, hence twice. A null summary value
(no permanent shock, or not a spending-only run) is compared exactly.

| Summary field | Rule | Reason |
|---|---|---|
| `multiplier`, `tax_multiplier` | 1e-12 relative | closed forms of the inputs: `ŵ`'s γ_5, one product, one division; 1e-12 is a margin over a few roundings (plan D9) |
| `long_run_deviation` | absolute 2·γ_8·Σ\|a/w\| (or \|cΔT/w\|) over the permanent shocks | `ŵ`'s γ_5, one product, one division, the sum (plan D9) |
| `impact_multiplier` | 2·γ_8 relative | **Not in plan D9 as written; added in slice 5.** The first shock's ΔY at its effective period is a single component (E^Δ at n = 0 is γ_7 of it) and the division by the size is one more rounding, so γ_8; doubled |
| `final_deviation` | absolute 2·E^Δ_H | the bound C3 uses; exact (0) when there is no shock |
| `cumulative_multiplier` | relative 2(γ_(H+5)·Σ\|dG\|/\|ΣdG\| + u), absolute 2(Σ_t E^Δ_t + γ_(H+1)Σ\|ΔY\|)/\|ΣdG\| | the sum's own rounding, the sum of the deviation bounds, and the division |

### Observed (2026-11-28, one machine)
- Default inputs (`c = 0.8, τ = 0.2, m = 0.1`, C̄ = 50, Ī = 150, Ḡ = 200, +10 permanent spending at
  period 5, H = 40): `b = 0.54`, `w = 0.46`, `k = 2.17391`, `Y* = 869.565`, `ΔY` = 10, 15.4, 18.316,
  19.8906 in periods 5-8 and 21.7391 at t = 40 (`ΔY* = 21.7391`, remaining share 2.3e-10 = `b^36`
  as C5 says), impact multiplier 1, cumulative multiplier 2.103, tax multiplier −1.739. Checks:
  C1 0, C2 1.3e-16 (limit 2.9e-15), C3 0.0226 (limit 2), C4 2.6e-16 (limit 3.2e-14).
- Worst check values over the 44 cases of the slice-1 grid (`test_multiplier.py::CASES`): C2 0,
  C3 0.0438 (2.2% of its threshold 2), C4 4.6e-16 (1.4% of 3.2e-14). Large margins show the
  bounds are conservative on this grid; they are not a proof for other inputs.
- Balanced budget at the defaults (ΔG = ΔT = 10 from period 5, H = 400): `ΔY_H = 4.3478 =
  (1−c)a/w` (not 10: τ and m are positive); long-run budget change 0.8696 = τ(1−c)a/w.

### Limitations
- A teaching model with **illustrative** output in model units, not a forecast or a calibration:
  demand-determined output with spare capacity, fixed prices and interest rates, no crowding
  out, inflation, supply limit, expectations or government debt dynamics.
- Timing is an assumption (spending and imports follow last period's income; a tax change acts
  one period later). A different timing gives a different build-up, the same long-run k.
- "ΔG = ΔT" is **ex ante balanced**: the planned spending and tax changes are equal, but the
  budget moves at once (at period s output rises by a, so revenue rises by a(1 + τ) and the
  balance by +τa), and the long-run budget moves by `τ(1−c)a/w` (surplus) because the extra income is taxed at τ.
- `rounds` (the one-off rounds of spending) and `impact_multiplier` use **the first shock only**;
  with several shocks the other shocks are in `deviation` but not in `rounds`.
- `b ≥ 0` only (no oscillating rounds); period 0 is always the steady state; no check that
  consumption or disposable income stays non-negative for a large lump-sum tax.
- C5 is informational: near b = 0.95 the gap at H = 400 is still about 1.2e-9 of ΔY* (`b^n`), so a short horizon with a large b has not reached its long-run value.
- The rounding bounds are first order with a factor 2; a correct run that exceeded one would be
  a finding to debug, not a threshold to loosen. Not checked on any other machine or compiler.

---

## `economy.ad_as` v1.0.0: AD-AS, short and long run (naive price expectations)

Engine: `backend/src/simforge/economy/ad_as/simulation.py` (pure), shock paths
`economy/shocks.py` (shared with 3.1). Schemas: `schemas.py`; orchestration, equations, assumptions
and per-run checks: `model.py`; replay tolerances: `api/routes/economy.py` (`_ad_as_tolerances`).
Plan: `docs/plans/ROADMAP_3_2_PLAN.md` (decisions D1-D12, formulas R1-R8, tolerances). Tests:
`backend/tests/economy/{test_ad_as,test_ad_as_checks,test_ad_as_schemas}.py`,
`backend/tests/api/{test_ad_as_api,test_ad_as_limits}.py`, and the AD-AS cases of `test_registry.py`
and `test_golden_digests.py`; frontend `AdAsLab.test.tsx`, `ShockListEditor.test.tsx`,
`e2e/ad-as.spec.ts`. Evidence kinds are kept apart below: **proved** is a derivation on paper
(checked by the plan's three reviewers), **tested** is code against exact rational arithmetic (or
`decimal` at 50 digits) or an independent float implementation, **observed** is a measured size on
one machine, not a guarantee. **Assumptions** are listed apart: they are modelling choices, never
proved.

### Model
Gap form in **log points from the starting steady state** (period 0: `x = p = 0`, no level inputs).
`x_t` is the output gap, `p_t` the price level, `d_t` demand plus fiscal shifts, `m_t` money,
`s_t` cost-push. For `t ≥ 1`, both holding together within period `t`:
- AD (E1): `x_t = d_t + η(m_t − p_t)`; SRAS (E2): `p_t = pᵉ_t + κx_t + s_t`; LRAS (E4): `x = 0`;
- expectations (E3): `pᵉ_t = p_{t−1}` (**assumption**, see below);
- reduced form (E5): `p_t = φp_{t−1} + (1 − φ)(m_t + d_t/η) + φs_t`, `φ = 1/(1 + ηκ)`; long run
  (E6): `p* = m + d/η`; shock path (E7): `e_t = a·ρ^(t−s)` for `t ≥ s`, 0 before.

Demand and fiscal shocks both add to `d_t` one for one (the label records the cause; no
multiplier and no crowding out), monetary to `m_t`, cost-push to `s_t`. Accepted inputs: η ∈
[0.1, 5], κ ∈ [0.01, 5] (so ηκ ∈ [0.001, 25] and φ ∈ [1/26, 0.999]); horizon 1..400; at most 4
shocks of |size| ≤ 100 log points, start ∈ [1, H − 1], ρ ∈ [0, 1], and **cost-push ρ ≤ 0.9**.
Refused (422, naming the value): non-finite numbers, unknown fields, a bound broken, a fifth shock,
cost-push persistence above 0.9. Defaults: η = 1, κ = 0.5 (illustrative, φ = 2/3), H = 40, one
permanent +5 monetary shock at period 5. The engine computes two contracting recurrences from exact
zeros, `p_t = φ(p_{t−1} + κd_t + κηm_t + s_t)` and `x_t = φ(x_{t−1} + Δd_t + ηΔm_t − ηs_t)`, where
`Δe_t = e_s` at the start and `(ρ − 1)e_{t−1}` after it.

### Assumptions (modelling choices, labelled so on the page; **not proved, not tested as true**)
- **Naive expectations** `pᵉ_t = p_{t−1}`. With forward-looking expectations prices would adjust
  faster; the "self-correcting" behaviour below is a result **of this assumption**, not a claim
  about real economies.
- **Timing**: AD and SRAS hold together in the same period, the expectation was formed at the end
  of the period before, and a shock acts from its start period.
- **Fixed potential output** (LRAS at `x = 0`): shocks never change capacity.
- **Fiscal equals demand here**: both enter `d_t` one for one; the size is the AD shift itself.
- **Cost-push is an inflation shock**, capped at ρ ≤ 0.9: `s_t` adds to this period's inflation
  (not a one-off level shift of SRAS), so a persistent one is an impulse every period it lasts; at
  ρ = 1 output would never return to potential, so it is refused, not modelled.
- **Log points are an approximation of percent**: the model is exactly linear in log points; reading
  them as percentage changes of levels is good for small changes only (100 log points is a factor
  e, about +172%, not +100%).

### Mathematical guarantees (proved on paper; the tests check the implementation obeys them)
With `φ = 1/(1 + ηκ) ∈ (0, 1)`, `n = t − s`, a shock of size `a` and persistence `ρ`:
1. **R1.** Substituting AD into SRAS gives the two recurrences above, equal in exact arithmetic to
   solving AD and SRAS together in each period, from `x_0 = p_0 = 0`.
2. **R2.** Homogeneous parts decay as `φ^n`, monotonically (no oscillation for η, κ > 0).
3. **R3.** With AD shift `D` (demand, fiscal: `D = a`; monetary: `D = ηa`), `p_t = κφD·Σ_{j=0..n}
   φ^j ρ^(n−j) = κφD(φ^(n+1) − ρ^(n+1))/(φ − ρ)` for ρ ≠ φ, `κφD(n + 1)φ^n` for ρ = φ; `x_t` from AD;
   permanent: `p_t = (D/η)(1 − φ^(n+1))`, `x_t = Dφ^(n+1)`. Cost-push: `p_t = φa(φ^(n+1) − ρ^(n+1))/(φ − ρ)`,
   `x_t = −ηp_t`.
4. **R4.** Impact split (`n = 0`): demand and fiscal `x_s = φa`, `p_s = κφa`; monetary `x_s = ηφa`,
   `p_s = κηφa`; cost-push `p_s = φa`, `x_s = −ηφa` (prices up, output down: stagflation).
5. **R5.** Long run: a permanent `Δm` gives `Δp* = Δm`, `Δx* = 0` (**money is neutral in this model**);
   a permanent `Δd` gives `Δp* = Δd/η`; any shock with ρ < 1 leaves `p, x → 0`. At a finite horizon,
   compare with R3's finite forms, never `p_H` with `Δp*` (the path reaches it only as `t → ∞`).
6. **R6.** Cumulative gap: permanent `Δm`: `Σx → Δm/κ`; permanent `Δd`: `Δd/(ηκ)`; one-off cost-push
   `a`: `−a/κ`; cost-push with ρ < 1: `−a/(κ(1 − ρ))`.
7. **R7.** Limits: as κ → 0 (φ → 1) `p_s/D → 0`, `x_s/D → 1` (flat SRAS, Keynesian); as κ → ∞
   (φ → 0) `x_s → 0`, `p_s → D/η` (vertical SRAS, classical).
8. **R8.** Superposition (the model is linear in the shocks). The number of periods for the
   mechanism's gap to halve, `φ^n = ½`, is `ln 2/ln(1 + ηκ)` (the "adjustment half-life").

The convergence factor and half-life are properties of **the adjustment mechanism** (how fast
expectations catch up), not of a run's response, which decays at the slower of φ and the shock's ρ.

### Numerical-analysis issue handled
`x_t` is **not** read off AD as `d + η(m − p)` (that cancels as `p → p*`); it has its own
contracting recurrence, and AD and SRAS become per-run residual checks. `Δe_t` uses `(ρ − 1)e_{t−1}`,
never the difference of two nearly equal path values. The monetary price impact is `fl(κη)φa`,
never `(1 − φ)a` (cancels when ηκ is small). Inflation is one subtraction of consecutive prices.

### What is tested
Reference arithmetic is `fractions.Fraction` of the exact float inputs, so only the code's own
rounding is measured. Bounds are the plan's first-order forms (Higham 2002, §3.1; `u = 2⁻⁵³`,
`γ_k = ku/(1−ku)`), used at **twice** their value (`nHu ≪ 1` for H ≤ 400).

| What | Test file | Kind |
|---|---|---|
| Reduced recurrences equal the per-period exact solve of AD and SRAS in `Fraction` (R1) on the 61-case grid (6 (η, κ) pairs including φ near 1 and 1/26 × 8 shock sets at H = 40, 9 more at H = 400, 4 underflow runs); `x_0 = p_0 = 0` bit for bit | `test_ad_as.py` | Two independent methods |
| R2 monotone decay; R3 and R4 closed forms equal exact iteration for every kind and ρ ∈ {0, ½, φ, 1}; R4 signs and values | `test_ad_as.py` | Closed forms in `Fraction` |
| Float paths within twice the per-component bounds `E^x_t`, `E^p_t` on the grid (cancelling pair, ρ = 0.999999, H = 400, and the underflow case η = κ = 5, one-off size 5 at period 1) | `test_ad_as.py` | Exact reference |
| `φ̂` within twice γ_3; half-life against `decimal` (50 digits) within 1e-13 relative | `test_ad_as.py` | High-precision reference |
| R5 neutrality (the fixed point and the exact approach `φ^t`), temporary shocks return to the start, `Δp*` closed form (0 when all temporary); R6 finite forms and limits; R7 at the input bounds (η = 5, κ = 0.01 and 5, "at the bounds", plus exact monotone limits along κ = 10^±k); R8 superposition | `test_ad_as.py` | Closed forms in `Fraction` |
| The reference helper accepts a correct independent float implementation and **rejects four planted mutants** (η dropped from φ, no expectation inertia, shock one period late, `+ηs_t` in the gap recurrence) | `test_ad_as.py` | Mutation check |
| E1-E7 present; E3 and the timing are among the assumptions; the log-point approximation is labelled; no user-facing text calls a float result "exact"; every input and path has a unit | `test_ad_as_checks.py` | Contract |
| C1 counts a 1-ulp change at any `t <` first start; C2 and C3 flag a residual planted at 4× a late period's own bound, pass 1×, fail a nonzero residual where the bound is 0, pass the underflow case; C4's note names the slower of φ and ρ | `test_ad_as_checks.py` | Check logic |
| Refusals name the bound or value (NaN, ±∞, unknown fields, η or κ out of range, size above 100, start 0 or at the horizon, five shocks, cost-push ρ above 0.9); values at the bounds accepted | `test_ad_as_schemas.py`, `test_ad_as_limits.py` (HTTP 422, body cap) | Contract |
| Default run; saved with inputs, rebuilds and replays "identical" and recomputes bit-identical; every summary field has one replay rule; headline; info endpoint | `test_ad_as_api.py`, `test_registry.py` | Contract |
| Golden digest of one run (pinned per version) | `test_golden_digests.py` with `golden_runs.json` | Regression |
| The page: both paths against the zero baseline, dashed `Δp*`, inflation, the AD-AS plane, summary under the illustrative note, E1-E7, the checks table; the shared editor offers four kinds, refuses a fifth shock and a size of 101; the multiplier tests pass unchanged with the extracted editor | `AdAsLab.test.tsx`, `ShockListEditor.test.tsx`, `MultiplierLab.test.tsx` (unchanged) | Component tests with a mocked server |

On 2026-11-28 the focused backend run (`tests/economy`, the two AD-AS API files, the registry,
golden digests and replay) gave 1893 passed, 0 failed (the AD-AS files hold 718 collected cases:
377 + 157 + 107 engine, checks, schemas, and 19 + 58 API and limits); four frontend files
(`AdAsLab`, `ShockListEditor`, `MultiplierLab`, `tables`) gave 102 passed, 0 failed. The Playwright
spec `ad-as.spec.ts` passed on its own (5 passed, 2026-11-28) and in the full check below.

### Per-run checks shown in the app
Four checks come with every run. Thresholds are constants in `model.py`, each with its derivation
beside it (twice the first-order bound). `v = max(1, η, κ, ηκ)`, `μ = 2⁻¹⁰⁷⁴` (the absolute error of
one operation under gradual underflow, Higham 2002 §2.1), `n = t − s_min`, `s_min` the earliest
start.

| Id | Kind | Value | Threshold, derivation |
|---|---|---|---|
| C1 `identical_before_first_effect` | exact identity | number of nonzero entries of `x, p, π` for `t < s_min` | 0. Every value there is computed from exact zeros, so it is 0 bit for bit |
| C2 `ad_residual` | numerical diagnostic | `max_t \|x_t − (d_t + η(m_t − p_t))\| / B^AD_t`, **each period against its own bound** | 2. `B^AD_t = E^x_t + ηE^p_t + γ_{n+3}(K^d_t + ηK^m_t) + γ_4σ_t + 4vμ`, `σ_t = \|d\| + η\|m\| + η\|p\| + \|x\|`; the path bounds `E` carry the underflow term `v(c_0 + 4n)μ·Σφ^j` (`c_0` = 21 for x, 13 for p), so `B_t > 0` for every `t ≥ s_min` |
| C3 `sras_residual` | numerical diagnostic | `max_t \|p_t − p_{t−1} − κx_t − s_t\| / B^S_t`, periods 1..H | 2. `B^S_t = E^p_t + E^p_{t−1} + κE^x_t + γ_nK^s_t + γ_4(\|p_t\| + \|p_{t−1}\| + κ\|x_t\| + \|s_t\|) + 5vμ` |
| C4 `distance_to_long_run` | informational | `max(\|x_H\|, \|p_H − Δp*\|)` | none, `passed = null`; the note estimates the periods until `λ^n < 1e-6` with `λ = max(φ, the largest ρ < 1)`: an estimate of the decay, not a bound |

Only periods `t < s_min` have `B_t = 0`; there the residual must be 0 exactly, or the check fails
(the note says how many periods are not). Judging each period against its own bound is the 3.1
lesson: a single global scale would hide a fault at a late, tiny period. C2 and C3 are checks of
the code against its own rounding model, not of the economics; the economics is what R1-R8 cover.

### Replay tolerances (`_ad_as_tolerances`)
A replay on another CPU can differ by the bound on each side, hence twice. Every rule is derived
from the validated stored inputs, never the stored summary.

| Summary field | Rule | Reason |
|---|---|---|
| `convergence_factor`, `adjustment_half_life` | 1e-12 relative | closed forms of η and κ: a few roundings, and `log`/`log1p` within a few ulp, which is an **assumption about the platform's libm**; 1e-12 is a margin |
| `long_run_price_change` | absolute 2·γ_4·Σ\|Δm or Δd/η\| over the permanent shocks | one division, up to 3 additions; 0 (compared exactly) when every shock is temporary |
| `impact_output_gap`, `impact_price_change` | 2·γ_6 relative; exact 0 without a shock | `φ̂`'s γ_3, the coefficient's 1-2 roundings, one product |
| `final_output_gap`, `final_price_change` | absolute 2·`E^x_H`, 2·`E^p_H` | the bound C2 and C3 use; exact (0) without a shock |

No work budget: the cost is O(4H) arithmetic with H at most 400.

### Observed (2026-11-28, one machine)
- Default inputs (η = 1, κ = 0.5, one permanent +5 monetary shock at period 5, H = 40): φ = 2/3,
  half-life 1.7095 periods, `Δp* = 5`. Output gap 3.3333, 2.2222, 1.4815, 0.9877, 0.6584 and price
  1.6667, 2.7778, 3.5185, 4.0123, 4.3416 in periods 5-9 (impact `x = φηa`, `p = κφηa`, matching R4);
  at t = 40 `x = 2.29e-6`, `p = 4.9999977`. Checks: C1 0, C2 0.0613, C3 0.0206 (limit 2 each), C4 2.29e-6
  (the note: λ = 0.6667, 35 periods from the first shock to λ^n < 1e-6, so none more after H = 40).
- Worst C2 and C3 over the 61-case grid of `test_ad_as.py::CASES`: C2 0.187, C3 0.111 (each under
  10% of the threshold 2). Large margins show the bounds are conservative on this grid; they are
  not a proof for other inputs.
- Stagflation, default economy, a one-off cost-push of +5 at period 5: impact `x = −3.3333`, `p =
  +3.3333` (R4), `Δp* = 0`; `p, x` back within 2.3e-6 of 0 at t = 40.
- Neutrality, default economy, permanent +5 money, H = 400: `x_H = 9.3e-70`, `p_H = 4.999999999999998`
  (`Δp* = Δm`).

### Limitations
- A teaching model with **illustrative** output in log points, not a forecast or a calibration:
  no interest rate or crowding out (3.3), no real-balance effects beyond `η`, no potential-output
  (LRAS) shift, no policy rule, no forward-looking expectations. "Self-correcting" and "neutral" are
  results **under the stated assumptions** (naive expectations, fixed potential), not claims about
  real economies.
- Naive expectations and the same-period timing are **assumptions**; other timing or expectations
  give other adjustment paths.
- Cost-push is an inflation shock, capped at ρ ≤ 0.9; a persistent cost-push gives a long
  stagflation (cumulative gap `−a/(κ(1 − ρ))`), and a permanent one is refused.
- A fiscal shift is a demand shift of the stated size: the 3.1 multiplier is not composed in.
- `impact_*` use **the first-listed shock only**; with several shocks the others are in the paths
  but not in the impact. `long_run_price_change` is always a number (0 if all temporary).
- The adjustment half-life and φ describe the mechanism; with ρ near 1 a run's response lasts far
  longer than the half-life (ρ = 0.999: half-life 1.7 periods, response for hundreds).
- With φ near 1 (ηκ = 0.001), `φ^400 ≈ 0.67`: a 400-period run is still far from the long run; C4
  reports the distance as information.
- The rounding bounds are first order with a factor 2; a correct run that exceeded one would be a
  finding to debug, not a threshold to loosen. Not checked on any other machine or compiler.

---

## `economy.nk3` v1.0.0: backward-looking three-equation New Keynesian model with Okun's law

Engine: `backend/src/simforge/economy/nk3/simulation.py` (pure), shock paths `economy/shocks.py`
(shared with 3.1 and 3.2). Schemas: `schemas.py`; orchestration, equations, assumptions, the
stability refusal and per-run checks: `model.py`; replay tolerances: `api/routes/economy.py`
(`_nk3_tolerances`) and `api/replay.py` (`flatten`). Plan: `docs/plans/ROADMAP_3_3_PLAN.md`
(decisions D1-D12, formulas R1-R8, tolerances). Tests: `backend/tests/economy/test_nk3.py`,
`test_nk3_checks.py`, `test_nk3_schemas.py`, `test_nk3_review_fixes.py`;
`backend/tests/api/test_nk3_api.py`, `test_nk3_limits.py`; the NK3 cases of `test_registry.py` and
`test_golden_digests.py`; frontend `Nk3Lab.test.tsx`, `ShockListEditor.test.tsx`, `e2e/nk3.spec.ts`.
Evidence kinds are kept apart below: **proved** is a derivation on paper (checked by the plan's
three reviewers), **tested** is code against exact rational arithmetic (or `decimal` at 50 digits)
or an independent float implementation, **observed** is a measured size on one machine, not a
guarantee. **Assumptions** are listed apart: they are modelling choices, never proved.

### Model
Deviation form: every variable is the departure from its steady state, `x_t` the output gap (log
points, about percent), `π̃_t = π_t − π^T` the inflation gap and `r̃_t = r_t − r*` the real-rate gap
(percentage points per period), `ũ_t = u_t − u*` the unemployment gap (percentage points). Period 0
is the steady state (all zero). For `t ≥ 1`, in the order IS, Phillips curve, rule, Okun:
- IS (E1): `x_t = −a·r̃_{t−1} + d_t` (demand answers last period's rate: a one-period policy lag);
- Phillips curve (E2) with `π̃ᵉ_t = π̃_{t−1}` (E3, **assumption**): `π̃_t = π̃_{t−1} + κx_t + s_t`;
- Taylor rule (E4): `r̃_t = φ_π·π̃_t + φ_x·x_t + m_t`, **`r` is the real rate**; Okun (E5): `ũ_t = −x_t/β`;
- stability (E6): `0 < κaφ_π < 2(1 − aφ_x)`; steady state (E7); shock path (E8): `e_t = size·ρ^(t−s)`.

Demand and fiscal shocks both add to `d_t` one for one, monetary shocks to `m_t` (hit output one
period later), cost-push to `s_t`. Accepted inputs: `a, κ, φ_π ∈ [0.01, 5]`, `φ_x ∈ [0, 5]`,
`β ∈ [0.5, 10]`, horizon 1..400, at most 4 shocks of |size| ≤ 100, start ∈ [1, H − 1],
ρ ∈ [0, 1], **cost-push ρ ≤ 0.9**. Refused (422, naming the value or bound): non-finite numbers,
unknown fields, a bound broken, `φ_π ≤ 0` ("φ_π must be positive: at 0 inflation never returns to
target (a unit root)"), a fifth shock, cost-push persistence above 0.9, **and any parameter set
outside E6** (`ModelDomainError` before any computation, decided in `Fraction` of the float inputs,
so there is no rounding at the boundary; the message gives both sides and says what to lower).
Defaults: `a = 1`, `κ = 0.5` (**arbitrary round numbers, not estimates**), `φ_π = 0.5`, `φ_x = 0.5`,
`β = 2`, H = 40, one demand +1 shock at period 5 with ρ = 0.8. The engine computes two contracting
recurrences from exact zeros with `T = 1 − κaφ_π − aφ_x`, `D = −aφ_x`, `q = 1 − κaφ_π`:
`x_t = T x_{t−1} − D x_{t−2} + Δd_t − aΔm_{t−1} − aφ_π s_{t−1}` and
`π̃_t = q π̃_{t−1} − κaφ_x x_{t−1} + κ(d_t − a m_{t−1}) + s_t`, where `Δe_t = e_s` at the start and
`(ρ − 1)e_{t−1}` after it; `r̃_t` and `ũ_t` follow by the rule and Okun (one evaluation each).

### Assumptions (modelling choices, labelled so on the page; **not proved, not tested as true**)
- **Backward-looking expectations** `π̃ᵉ_t = π̃_{t−1}` (E3). With rational expectations the economy
  would respond differently; every result below holds **under this assumption**.
- **Timing**: demand responds to last period's rate (a one-period lag); the central bank sets this
  period's rate after seeing this period's inflation and output gap.
- **`r` is the real rate** (as in the Carlin-Soskice three-equation model, **from standard textbook
  accounts, not verified against the original in this session**). The nominal rate is
  `i = r + π` under E3, so `φ_π > 0` here is the Taylor principle: the nominal rate rises by
  `1 + φ_π` per point of inflation. This is a reading of the rule, not an output series.
- **The neutral real rate `r*` is fixed.** A permanent demand shift is therefore not absorbed by
  `r*`, and inflation settles off target (`π̃* = D_p/(aφ_π)`): the **steady-state inflation gap
  from a fixed `r*`**, not the Barro-Gordon inflation bias (that comes from a different mechanism,
  discretion with an output target above potential).
- **Linear deviation form**: linear in the model; its link to real economies is an approximation.
- **Fiscal equals demand; cost-push is an inflation impulse each period it lasts**, capped at
  ρ ≤ 0.9 (a permanent cost-push leaves `x* = −s/κ` forever).
- **No lower bound on the rate**, abstract periods, and no forward-looking behaviour anywhere.
- **Default coefficients are borrowed, not calibrated**: `φ_π = 0.5`, `φ_x = 0.5` are the real-rate
  form of Taylor's (1993) 1.5 on inflation (minus the 1 that `i = r + π` already contains) and 0.5 on
  the gap; `β = 2` is the later rule of thumb for Okun's law (the original coefficient was about
  3). **These figures are from standard textbook accounts, not verified against the original papers
  in this session** (no source could be opened). Taylor used quarterly data with annualised
  rates; this model uses abstract periods, so the numbers are not comparable.

### Mathematical guarantees (proved on paper; the tests check the implementation obeys them)
With `n = t − s`, a shock of size `A` and persistence `ρ` from `s`:
1. **R1.** The two recurrences equal the structural equations iterated in order, in exact arithmetic.
2. **R2.** Stability: the state `(x_{t−1}, π̃_{t−1})` has matrix with trace `T` and determinant
   `D = −aφ_x ≤ 0`, so `T² − 4D ≥ 0` and **both eigenvalues are real** (no complex cycles; a negative
   eigenvalue gives sign alternation). Jury's conditions for a 2×2 matrix (`|D| < 1`, `1 − T + D > 0`,
   `1 + T + D > 0`) together are `0 < κaφ_π < 2(1 − aφ_x)` (the stability "triangle" in the
   `(aφ_x, κaφ_π)` plane); at equality an eigenvalue is −1. For `φ_x = 0` the eigenvalues are 0 and
   `q`.
3. **R3.** For `φ_x = 0` the closed forms: permanent demand `D_p`: `x_{s+n} = D_p qⁿ`,
   `π̃_{s+n} = D_p(1 − q^{n+1})/(aφ_π)`; one-off demand `A`: `x_s = A`, `x_{s+n} = −aφ_πκA q^{n−1}`,
   `π̃_{s+n} = κA qⁿ`; persistent demand: `π̃_{s+n} = κA(q^{n+1} − ρ^{n+1})/(q − ρ)` (`κA(n + 1)qⁿ`
   for `ρ = q`); monetary one-off: `x_s = 0`, `x_{s+1} = −aA`; cost-push one-off: `π̃_s = A`,
   `x_{s+1} = −aφ_πA`.
4. **R4.** Steady state (stable, permanent shocks `D_p`, `M_p`, no permanent cost-push):
   `x* = ũ* = 0`, `r̃* = D_p/a`, `π̃* = (D_p/a − M_p)/φ_π`; temporary shocks leave every gap at 0.
5. **R5.** Cayley-Hamilton: once the drive has ended, `x_t = T x_{t−1} − D x_{t−2}` (checked on the
   structural reference).
6. **R6.** Boundedness: the gap's impulse response obeys `|h_j| ≤ (j + 1)ρ(A)^j ≤ j + 1`, so every
   output is finite for H ≤ 400 and |size| ≤ 100 (no overflow path; a non-finite result would still
   raise `ModelDomainError` as a guard).
7. **R7.** Signs: demand up raises `x, π̃, r̃` and lowers `ũ` on impact; a positive monetary shock lowers
   `x` at `s + 1` and `π̃` after; cost-push raises `π̃` then lowers `x` (stagflation).
8. **R8.** Superposition (the model is linear in the shocks).

### Numerical-analysis issues handled
The gap is **not** read off IS as `−a r̃_{t−1} + d_t` (that cancels as the economy settles); it has its
own contracting recurrence, and IS and the Phillips curve become per-run residual checks. `Δe_t` uses
`(ρ − 1)e_{t−1}`, never a difference of path values. Stability is decided in rationals, so a set one
ulp inside the boundary is accepted and the boundary itself is refused. `alternating_mode` is decided
in rationals too (a float `q` can round to 0 when `κaφ_π` is within an ulp of 1; found in the slice
1-2 review, `test_nk3_review_fixes.py`). That `x` keeps relative accuracy is **observed, backed by the
rounding-bound test, not proved**.

### What is tested
Reference arithmetic is `fractions.Fraction` of the exact float inputs. Bounds are the plan's
first-order forms (Higham 2002, §3.1; `u = 2⁻⁵³`, `γ_k = ku/(1−ku)`), used at **twice** their value
(`nHu ≪ 1` for H ≤ 400); every rounding count is derived in `model.py` and rechecked in the tests.

| What | Test file | Kind |
|---|---|---|
| Recurrences equal the structural iteration in `Fraction` (R1) on the 71-case grid (parameter sets including cancellation of `T`, all four kinds, ρ values, H = 40 and 400, underflow runs), and equal an independent float implementation | `test_nk3.py` | Two independent methods |
| Float paths within twice the per-component bounds `E^x_t`, `E^π_t` on the grid (cancelling pair, ρ near 1, H = 400, underflow); coefficients within their **absolute** bounds; the impulse kernel against exact | `test_nk3.py` | Exact reference |
| The reference helper accepts a correct float implementation and **rejects four planted mutants** (IS on this period's rate, i.e. no policy lag; the Phillips curve without `π̃_{t−1}`; the monetary shock one period early; the wrong sign on the cost-push term of the gap recurrence) | `test_nk3.py` | Mutation check |
| Eigenvalues against `decimal` (50 digits) within `2γ_10(\|T\| + √(T² + 4aφ_x)) + 2δ_T` absolute; `T = 0` gives ±√(aφ_x); `T = D = 0` gives two zeros; `φ_x = 0` gives 0 and `q` | `test_nk3.py` | High-precision reference |
| Stability decided exactly: false at the boundary, true one ulp below, false above; grid points stable by `decimal` and Jury | `test_nk3.py`, `test_nk3_checks.py`, `test_nk3_limits.py` | Exact reference, boundary cases |
| R3 closed forms (`φ_x = 0`) equal exact iteration for every kind and several ρ (the six cost-push ρ = 1 cases are skipped, since ρ = 1 is refused); R4 steady state is a fixed point and the long run reaches it; R5 on the reference; R6 kernel bound; R7 signs; R8 superposition; rate and unemployment against the exact rule and Okun | `test_nk3.py` | Closed forms in `Fraction` |
| Four monetary or four cost-push shocks (the maximum, cancelling in pairs): the rate within the plan's bound and the checks pass (per-kind rounding counts `n + k − 1`) | `test_nk3_review_fixes.py` | Review fix |
| E1-E8 present each with a meaning; E3, the timing, the real-rate reading and the fixed `r*` are among the assumptions; temporary shocks label the zero steady state; every input and series has a unit; no user-facing text calls a float result "exact" | `test_nk3_checks.py` | Contract |
| C1 counts a 1-ulp change at any `t <` first start; C2 and C3 flag a residual planted at 4× a late period's own bound (a period whose bound is far below the run's largest), pass 1×, fail a nonzero residual where the bound is 0, pass the underflow cases; C4's note names the spectral radius | `test_nk3_checks.py` | Check logic |
| Refusals name the bound or value (NaN, ±∞, unknown fields and kinds, each parameter's range, `φ_π ≤ 0` as a unit root, size above 100, persistence outside [0, 1], cost-push above 0.9, start 0 or at the horizon, five shocks, an unstable set naming both sides); values at the bounds accepted | `test_nk3_schemas.py`, `test_nk3_limits.py` (HTTP 422, body cap) | Contract |
| Default run saved with its inputs, rebuilds and replays "identical"; every summary field has one replay rule (the eigenvalue list element by element); a one-ulp change in an eigenvalue is "within tolerance"; a bad stored summary is a verdict, never a 500; headline; info endpoint | `test_nk3_api.py`, `test_registry.py` | Contract |
| Golden digest of one run (pinned per version) | `test_golden_digests.py` with `golden_runs.json` | Regression |
| The page: four gaps against zero with dashed `π̃*` and `r̃*`, the stability condition with each side's value, the stability triangle with the current point, summary under the illustrative note, E1-E8 and assumptions, the checks table, the server's 422 for `φ_π = 2` and for a permanent cost-push shown beside the form, stored run reopened from `?run=` | `Nk3Lab.test.tsx`, `ShockListEditor.test.tsx` (unchanged) | Component tests with a mocked server |

On 2026-11-29 the focused backend run (`tests/economy`, the two NK3 API files, the registry, golden
digests and replay) gave 2648 passed, 6 skipped, 0 failed (the NK3 files collect 835 cases: 480 +
107 + 3 + 130 engine, checks, review fixes and schemas, and 22 + 93 API and limits; the 6 skips are
the cost-push ρ = 1 closed-form cases above). Four frontend files (`Nk3Lab`, `ShockListEditor` and
two export test files) gave 111 passed, 0 failed. The Playwright spec `e2e/nk3.spec.ts` (5 tests) was
**not run** in the unit that wrote this section; it is part of `scripts/check.sh --e2e`.

### Per-run checks shown in the app
Four checks come with every run. Thresholds are constants in `model.py`, each with its derivation
beside it (twice the first-order bound). `v = max(1, a, κ, κa, aφ_π, κaφ_x)`, `μ = 2⁻¹⁰⁷⁴`
(Higham 2002 §2.1), `n = t − s_min`.

| Id | Kind | Value | Threshold, derivation |
|---|---|---|---|
| C1 `identical_before_first_effect` | exact identity | number of nonzero entries of `x, π̃, r̃, ũ` for `t < s_min` | 0. Every value there is computed from exact zeros |
| C2 `is_residual` | numerical diagnostic | `max_t \|x_t − fl(−a r̃_{t−1} + d_t)\| / B^IS_t`, **each period against its own bound** | 2. `B^IS_t = E^x_t + aE^r_{t−1} + γ_{n+3}K^d_t + γ_3(…) + 4vμ`; `E^r` carries the rule's evaluation with `γ_{n+k_m−1}K^m_t` for `k_m` monetary paths |
| C3 `pc_residual` | numerical diagnostic | `max_t \|π̃_t − π̃_{t−1} − κx_t − s_t\| / B^PC_t` | 2. `B^PC_t = E^π_t + E^π_{t−1} + κE^x_t + γ_{n+k_s−1}K^s_t + γ_4(…) + 5vμ` |
| C4 `steady_state` | informational | `max(\|x_H\|, \|π̃_H − π̃*\|, \|r̃_H − r̃*\|)` | none, `passed = null`; the note estimates the periods until `Rⁿ·n` (R the spectral radius) and the slowest ρ < 1 fall below 1e-6: an estimate of the decay, not a bound |

The rule and Okun lines are definitions (one evaluation each), so they get no check (a check that
cannot fail gives no verdict). Only periods `t < s_min` have `B_t = 0`; there the residual must be 0.
C2 and C3 check the code against its own rounding model, not the economics (R1-R8 cover that).
**Per-kind rounding counts** (slice 1-2 review): summing `k` paths of one kind adds `k − 1` roundings
bounded only by `K` (the final `|m|` or `|s|` can cancel), so the count is `n + k − 1`, not `n`.

### Replay tolerances (`_nk3_tolerances`)
Twice the first-order bound (two CPUs can each be off by it). Every rule is derived from the validated
stored inputs, never the stored summary; an unstable stored run is refused (422) before the rules.
The replay comparison (`api/replay.py::flatten`) now descends into **list elements**, numbering them
(`eigenvalues.0`, `eigenvalues.1`), so each gets its numeric tolerance; before 3.3 a list field was
compared whole.

| Summary field | Rule | Reason |
|---|---|---|
| `eigenvalues*`, `spectral_radius` | absolute `2γ_10(\|T\| + √(T² + 4aφ_x)) + 2δ_T` | the quadratic formula's roundings and `T`'s absolute error (holds when `T` cancels) |
| `stability_margin` | absolute `2γ_3(2 + 2aφ_x + κaφ_π)` | at most 3 roundings on each term |
| `alternating_mode` | exact | a yes/no fact of the inputs, decided in rationals |
| `steady_state_rate_gap` | absolute `2γ_4·Σ\|D_p\|/a` | 0 (exact) when no demand or fiscal shock is permanent |
| `steady_state_inflation_gap` | absolute `2γ_6(Σ\|D_p\|/a + Σ\|M_p\|)/φ_π` | 0 (exact) when every shock is temporary |
| `final_*` (four) | absolute twice `E^x_H`, `E^π_H`, `E^r_H`, `E^u_H` | the bounds the checks use; exact (0) without a shock |

No work budget: the bounds cost O(H²) ≤ 1.6·10⁵ with H at most 400.

### Observed (2026-11-29, one machine)
- Default inputs (`a = 1`, `κ = 0.5`, `φ_π = 0.5`, `φ_x = 0.5`, `β = 2`, one demand +1 shock at period 5
  with ρ = 0.8, H = 40): eigenvalues 0.84307, −0.59307 (spectral radius 0.84307), margin 0.75,
  alternating mode yes, `π̃* = r̃* = 0` (the shock is temporary). Period 5: `x` = 1, `π̃` = 0.5, `r̃` = 0.75,
  `ũ` = −0.5 (matching `π̃ = κx`, `r̃ = φ_π π̃ + φ_x x`, Okun); period 6: `x` = 0.05, `π̃` = 0.525 (the one-period
  lag and the overshoot); period 7: `x` = 0.3525. At t = 40: `x` = −0.00436, `π̃` = 0.01244, `r̃` = 0.00404,
  `ũ` = 0.00218. Checks: C1 0, C2 0.0290, C3 0.0257 (limit 2 each), C4 0.01244.
- Worst C2 and C3 over the 71-case grid of `test_nk3.py::CASES`: C2 0.067, C3 0.056 (each under 4% of
  the threshold 2). Large margins show the bounds are conservative on this grid; they are not a
  proof for other inputs.

### Limitations
- A teaching model with **illustrative** output, not a forecast or a calibration; `a = 1` and
  `κ = 0.5` are arbitrary round numbers, and the Taylor and Okun defaults are borrowed (see
  Assumptions), not estimated.
- **Fixed `r*`**: a permanent demand shift leaves inflation permanently off target. A central bank
  that moved `r*` would not show this; the model has no such mechanism.
- **No lower bound** on the rate (the real rate can go as negative as the rule asks), **backward-looking
  expectations** and **abstract periods** (not quarters or years).
- Unstable sets are **refused, not shown**: the page cannot display an exploding oscillation (a
  possible lesson for 3.5). Near the boundary the oscillation decays very slowly (C4 reports it).
- Eigenvalues are real, so the model shows **no cycles of its own**; the alternation comes from the
  negative eigenvalue (overshooting policy), not from a complex pair.
- `φ_π > 0` is the Taylor principle **in this real-rate form**; in a nominal-rate form the threshold
  would be `φ_π > 1`. The two are different parameterisations, not different economics.
- The rounding bounds are first order with a factor 2; a correct run that exceeded one would be a
  finding to debug, not a threshold to loosen. Not checked on any other machine or compiler.
- Citations (Taylor 1993 coefficients 1.5 and 0.5; Okun's coefficient about 3, rule of thumb 2;
  Carlin-Soskice's real-rate form) are **from standard textbook accounts, not verified against the
  original papers in this session**.

---

## `economy.nk3.impulse_responses` v1.0.0: shock library and impulse responses of the NK model

Plan: `docs/plans/ROADMAP_3_4_PLAN.md` (D1-D7, I1-I7); package `economy/nk3_irf/`; panel
"Impulse responses" on `/economy/nk3`; `POST /api/v1/economy/nk3/impulse-responses/simulate`,
`GET .../library`, `GET .../info`. A study built from **one `economy.nk3` run** (unchanged, same
engine, same C1-C4 checks) with a single **unit shock**: size +1 of its kind, starting at period
1 from the steady state. Responses are reported at lags `j = 0..H−1` (`H ∈ [2, 400]`, default 40).

### Model
- **Library** (11 presets, served as data): `demand`, `fiscal`, `monetary`, `cost_push` ×
  `one_off` (ρ = 0), `persistent` (ρ = 0.5 by default, user-set in [0, 0.95]; [0, 0.9] for
  cost-push) and `permanent` (ρ = 1), without `cost_push.permanent` (3.3 refuses it).
- **Metrics** per series `y ∈ {x, π̃, r̃, ũ}`, with `y_∞` the 3.3 steady state:
  - M1 peak: the earliest lag of the largest `|y_j − y_∞|`, reported signed;
  - M2 half-life within the horizon: lags after the peak until `|y_k − y_∞| ≤ ½` of the peak
    deviation for every later `k < H`; `null` with a reason when the horizon ends first or the
    peak deviation is 0. Beside it, the **asymptotic half-life** `ln 2 / (−ln r)`,
    `r = max(ρ(A), ρ_shock)` (`r = ρ(A)` for a permanent preset), `null` when `r = 0` or when the
    float `r` rounds to 1;
  - M3 cumulative response `Σ_j y_j` within the horizon;
  - M4 sacrifice ratio `SR = (−Σ_{t∈(p,q]} x_t) / (π̃_p − π̃_q)`, `p` the earliest maximum of `π̃`,
    `q > p` the earliest minimum after it; `null` with a reason unless the numerator and the
    denominator each exceed twice their rounding bounds.

### Assumptions (modelling choices; **not proved, not tested as true**)
Everything in `economy.nk3`'s list, plus: the shock is a **unit** shock (results scale linearly,
I7), and the sacrifice ratio's **peak-to-trough window** after a temporary shock is this plan's
adaptation of the standard definition (output lost per point of permanent disinflation, Ball 1994,
**from memory, not verified in this session**). SR units: log points of output gap × periods per
percentage point of inflation.

### Mathematical guarantees (proved on paper; the tests check the implementation obeys them)
- **I1** The IRF is exactly the `economy.nk3` paths of the unit preset shock (lags = periods 1..H).
- **I2** After a one-off drive ends, `x_j = c₁λ₁^j + c₂λ₂^j` with the two real eigenvalues; since
  `det A ≤ 0` the only repeated root is `λ = 0`, where the response is 0 after two lags.
- **I3** A persistent demand IRF is the one-off IRF convolved with `ρ^j`.
- **I4 / D5** Telescoping the Phillips curve over `(p, q]`: `π̃_q − π̃_p = κΣx_t + Σs_t`. With no
  cost-push term after `p`, **`SR = 1/κ` exactly wherever SR is defined, whatever the policy rule**
  (every demand, fiscal and monetary preset, and one-off cost-push). Persistent cost-push differs by
  `Σ_{(p,q]} s_t`, so no closed form is claimed for it.
- **I5** `ũ_j = −x_j/β`: the peaks of `ũ` and `x` share a lag and their cumulatives differ by `−1/β`.
- **I6** Steady states as 3.3's R4 (permanent demand/fiscal `π̃_∞ = 1/(aφ_π)`, `r̃_∞ = 1/a`; permanent
  monetary `π̃_∞ = −1/φ_π`).
- **I7** A size-A shock gives A times the unit IRF; responses to two presets add.

### Numerical-analysis issues handled
- Peak lag, half-life and the SR lags are integers chosen by comparisons, so they can **flip at a
  tie**. The tests compare them exactly with the `Fraction` reference only on cases whose margin to
  the tie exceeds the bounds, and assert that margin; replay compares them exactly (D7), so a flip is
  "differs" and is documented as such.
- SR is a quotient of two sums that can be tiny on a plateau; requiring each above twice its own
  rounding bound (which includes the summing roundings `γ_{q−p}Σ|x|` and `u|π̃_p − π̃_q|`) stops a
  noise SR.
- Next to the stability boundary the float `r` can round to 1, where `ln r = 0`; the asymptotic
  half-life is then `null` rather than a division by zero (found by the slice 1 tests).

### What is tested
Bounds are 3.3's per-period `E^x`, `E^π`, `E^r` used at twice, plus `E^u_t = E^x_t/β + γ_1|ũ_t|`;
cumulative sums add `γ_H Σ|y_j|`; SR uses the first-order quotient bound (Higham 2002, §3.1).

| What | Test file | Kind |
|---|---|---|
| The library: 11 presets, no `cost_push.permanent`, unit size at period 1, the profile's ρ or the user's, refusals | `test_nk3_irf.py` | Contract |
| I1 against the structural equations iterated in `Fraction` within twice the bounds; closed forms on impact; bit-for-bit equal to lags 1..H of the `economy.nk3` engine; assembly mutants rejected | `test_nk3_irf.py` | Exact reference, mutation check |
| I2 against `decimal` (50 digits), with the `λ = 0` repeated root; I3 convolution; I5 Okun (with a non-dyadic β); I6 steady states; I7 homogeneity and superposition, on the defaults, `φ_x = 0`, `T = 0`, an alternating case and the repeated root | `test_nk3_irf.py` | Closed forms, independent methods |
| Peak, half-life, cumulative and SR on **hand-made sequences** (ties, never-crossing, zero peak, permanent level) with values written by hand; planted metric mutants (peak off by one, a half-life that ignores "stays below", an SR window to the horizon) fail | `test_nk3_irf.py` | Hand references, mutation check |
| I4 on every window; D5: SR = 1/κ in `Fraction` where defined at the defaults, the float SR within its bound, `null` with a reason for permanent demand and fiscal; asymptotic half-life formula, `null` at `r = 0` and when `r` rounds to 1 | `test_nk3_irf.py` | Proved identity, boundary cases |
| Schema: defaults, the 11 ids equal the library's, non-finite and unknown values refused and named, persistence only with persistent presets and under its cap (0.95, cost-push 0.9), whole horizon in [2, 400], strict types | `test_nk3_irf_schemas.py` | Contract |
| HTTP 422 for every refusal above and unstable sets (3.3's message); one ulp inside the boundary accepted; body cap | `test_nk3_irf_limits.py` | Contract |
| The response at the defaults matches the references; saved run rebuilds and replays "identical"; the response echoes `persistence` as sent (null when omitted); every summary field has one finite rule, lags exact; a changed lag is "differs"; a bad stored summary is a verdict; `economy.nk3` unchanged; info and library endpoints | `test_nk3_irf_api.py`, `test_registry.py` | Contract |
| Golden digest of one run (pinned per version) | `test_golden_digests.py` with `golden_runs.json` | Regression |
| The panel: presets from the library grouped by kind, persistence only for persistent presets, client-side bounds, the request body, the 422 alert, four charts against the zero baseline, the metrics table, the asymptotic label, SR "1/κ = …, proved for this preset" only where D5 applies, the fiscal note, checks, equations, CSV; a stored IRF run reopened from `?run=` into the form and the panel; a result marked "for earlier inputs" once the preset, persistence, horizon or the NK form's parameters change (2026-12-10) | `Nk3ImpulsePanel.test.tsx`, `Nk3Lab.test.tsx`, `tables.test.ts` | Component tests with a mocked server |
| In the browser against the real API: the picker, SR = 2 for two monetary presets (one-off and persistent), the lag-0 and lag-1 values, a `null` SR for permanent demand, the CSV; stored fields equal the comparison's | `e2e/nk3-irf.spec.ts`, `e2e/stored-fields.spec.ts` | End to end |

On 2026-11-29 the focused backend run gave `test_nk3_irf.py` 642, `test_nk3_irf_schemas.py` 91,
`test_nk3_irf_api.py` 59 and `test_nk3_irf_limits.py` 124 passed, 0 failed. `Nk3ImpulsePanel.test.tsx`
gave 26 passed; Playwright `nk3-irf.spec.ts`, `stored-fields.spec.ts` and `nk3.spec.ts` gave 30 passed.

### Per-run checks shown in the app
The underlying `economy.nk3` run's C1-C4, unchanged (see that section).

### Replay tolerances (`_irf_tolerances`)
Per summary field, from the stored inputs: peak lags, half-lives, their reasons and the SR lags and
reason **exact**; `x` and `ũ` steady states exact, `π̃` and `r̃` as 3.3's; `peak_value` twice the
series' largest bound; `cumulative` `2(ΣE_j + γ_H Σ|y_j|)`; `asymptotic_half_life` and
`sacrifice_ratio` first-order quotient bounds.

### Observed (2026-11-29, one machine, defaults `a = 1`, `κ = 0.5`, `φ_π = φ_x = 0.5`, `β = 2`, H = 40)
- SR is defined for **9** presets and equals `1/κ = 2` (within its rounding bound; the furthest, `monetary.permanent`, is 3 ulps below 2) for **8**: one-off and
  persistent demand and fiscal, all three monetary, one-off cost-push. Persistent cost-push gives
  about 2.38; permanent demand and fiscal give `null` ("inflation is still rising at the horizon:
  no trough"), their `π̃_∞ = 2`, `r̃_∞ = 1`.
- `demand.one_off`: `x` = 1, −0.75, 0.3125, −0.29688 at lags 0-3; `π̃` = 0.5, 0.125, 0.28125;
  output half-life 2 lags; asymptotic half-life 4.0605 lags for every preset (`ρ(A) = 0.84307`).

### Limitations
- Everything in `economy.nk3`'s limitations applies (illustrative, fixed `r*`, backward
  expectations, abstract periods).
- **SR = 1/κ is a property of this accelerationist Phillips curve**: policy changes how fast the
  disinflation is paid for, not how much. It is not a claim about real economies.
- Half-life and peak are measured within the horizon and can flip at ties; the asymptotic
  half-life is a formula of the parameters, not a measurement.
- Only one shock per study; user-defined libraries, Monte Carlo and sensitivity are later steps.

---

## `economy.nk3.schools` v1.0.0: schools of thought as assumption sets of the NK model

Plan: `docs/plans/ROADMAP_3_5_PLAN.md` (D1-D8, S1-S5); package `economy/nk3_schools/`; panel
"Schools of thought" on `/economy/nk3`; `POST /api/v1/economy/nk3/schools/simulate`,
`GET .../schools/sets`, `GET .../schools/info`. A study of studies: **one 3.4 impulse-response run
per fixed set**, with the same unit library shock, preset, persistence and horizon (3.4's request
without parameters; `H ∈ [2, 400]`, default 40).

### Model
- **Three fixed sets** (data in `sets.py`), all with the same rule `φ_π = 0.5`, `φ_x = 0` and
  `β = 2`, differing only in `a` and `κ`: Keynesian `a = 0.5, κ = 0.2`; Monetarist `a = 1.5,
  κ = 0.5`; New Classical `a = 1, κ = 1.5`. With `φ_x = 0` each has one real decay rate
  `λ = 1 − κaφ_π` = 0.95, 0.625, 0.25 (nominal: 0.2 is not a binary number).
- Each set carries what it **assumes** and its school's **policy views**, marked "not modelled".
- The response carries a fixed **framing note**: assumption sets, "what follows if you assume
  this", one stylised set each inside a New Keynesian model, no verdict on which school is right.

### Assumptions (modelling choices; **not proved, not tested as true**)
Everything in `economy.nk3.impulse_responses`, plus: the set values are **stylised** to display each
assumption, not estimated; the characterisations follow standard textbook accounts (Snowdon and
Vane, *Modern Macroeconomics*, 2005), **from memory, not verified in this session**; one common rule
(so no school-specific policy, no money-growth rule, fiscal policy only as a demand shift); all sets
share the accelerationist Phillips curve and **backward-looking expectations**, so the New Classical
set says nothing about policy ineffectiveness or credible disinflation, which need rational
expectations.

### Mathematical guarantees (proved on paper; the tests check the implementation obeys them)
- **S1** Each set's result is a separate 3.4 run with its parameters, itself a 3.3 run of the unit
  shock (an orchestration identity, not a scientific claim).
- **S2** With `c = κaφ_π`, `λ = 1 − c`: a one-off unit demand or fiscal shock gives `x_0 = 1`,
  `π̃_0 = κ`, and `x_j = −aφ_πκλ^{j−1}`, `π̃_j = κλ^j` for `j ≥ 1`.
- **S3** `SR = 1/κ` (5, 2, 2/3) wherever 3.4 defines it with no cost-push after the peak (3.4 I4/D5).
- **S4** (a) a one-off monetary shock gives `x_1 = −a` for any `κ`; (b) for demand, fiscal and
  monetary presets `|π̃_j| ≤ κ Σ_{k≤j}|x_k|`, a **bound, not a lag-by-lag ordering** in `κ` (at later
  lags a larger `κ` can show less inflation), false for cost-push, and the permanent-demand
  `π̃_∞ = 1/(aφ_π)` does not depend on `κ`; (c) the tail decays as `λ^j`, and
  `Σ_{j≥1}|x_j| = 1` for every `c ∈ (0, 1]` (a geometric series), not for `c` outside it.
- **S5** The page claims an ordering between sets only from S3 and S4; every other comparison is
  "measured in this run" and attributed to `a` and `κ`, never to a school.

### Numerical-analysis issues handled
No new numerics. The 3.4 tie issue carries over: the integer metrics are compared exactly on
replay, and for some cases the SR trough lag sits where neighbouring lags differ only by rounding
(New Classical, `monetary.permanent`, H = 40: trough lag 27). The SR is still `1/κ` within its
bound there, but the trough lag may differ on another CPU, and replay then says "differs" (3.4 D7).

### What is tested
| What | Test file | Kind |
|---|---|---|
| The sets: plan values in historical order, frozen data, the common rule, unknown ids refused, exact stability margins positive with one real decay rate; the texts (assumes, policy views "not modelled", New Classical "backward-looking" and rational expectations absent, the framing note) | `test_nk3_schools.py` | Contract |
| S1 for all 11 presets and each set, against a separate 3.4 run and a separate `economy.nk3` run | `test_nk3_schools.py` | Orchestration identity |
| S2 in `Fraction` against the structural iteration, and each set's float IRF within twice 3.3's bounds; S3 per set, `null` for permanent demand; metrics against 3.4's references; the asymptotic half-life `ln 2/(−ln λ)` | `test_nk3_schools.py` | Closed forms, exact references |
| S4 (a)-(c) on the sets and on `κ` sweeps inside the stability region, including where each claim stops holding (cost-push, `c` outside `(0, 1]`, the lag-by-lag counterexample) | `test_nk3_schools.py` | Proved bounds and limits |
| Schema and HTTP: strict types, unknown fields and presets, non-finite and out-of-range persistence and horizon, the per-preset caps, persistence on a non-persistent preset (422), an over-size body (413), values at the bounds accepted | `test_nk3_schools_schemas.py`, `test_nk3_schools_limits.py` | Contract |
| The response: framing note and texts, sets endpoint, a saved run rebuilds and replays "identical", every flattened summary field matches exactly one prefixed rule | `test_nk3_schools_api.py`, `test_registry.py` | Contract |
| Golden digest (and `economy.nk3`, `impulse_responses` digests unchanged) | `test_golden_digests.py` | Regression |
| The panel: framing note first, three equal-weight lines per chart, the sets and metrics tables with "(proved)"/"(measured)" SR labels, reopening, CSV with all three sets; stored fields equal the comparison's; a result marked "for earlier inputs" once the preset, persistence or horizon change (2026-12-10) | `Nk3SchoolsPanel.test.tsx`, `Nk3Lab.test.tsx`, `tables.test.ts`, `e2e/nk3-schools.spec.ts`, `e2e/stored-fields.spec.ts` | Component and end to end |

On 2026-12-02 the focused backend run gave `test_nk3_schools.py` 174, `test_nk3_schools_schemas.py`
117, `test_nk3_schools_api.py` 38 and `test_nk3_schools_limits.py` 85 passed, 0 failed. A planted
change (Keynesian `κ = 0.25`) made 42 of the 174 fail.

### Per-run checks shown in the app
Each set's underlying `economy.nk3` run's C1-C4, unchanged, one table per set.

### Replay tolerances (`_schools_tolerances`)
3.4's `_irf_tolerances` for each set's own study, rebuilt from the stored inputs and prefixed with
the set id (`keynesian.*.peak_lag`, ...). No new bounds.

### Observed (2026-12-02, one machine, H = 40)
- `demand.one_off`: SR 4.999999999999999, 2.0 and 0.6666666666666666 (the first one ulp below 5,
  since 0.2 is not binary); inflation half-life measured 14, 2 and 1 lags; asymptotic 13.513, 1.4748
  and 0.5 lags.
- `monetary.one_off`: `x` at lag 1 is −0.5, −1.5 and −1 (S4a).
- `cost_push.persistent` (ρ = 0.5): SR about 5.45, 2.89 and 1.33 (measured; no closed form claimed).

### Limitations
- One stylised set per school, one common rule, backward-looking expectations for all; the
  characterisations are unverified textbook summaries. **Nothing here says which school is right.**
- The sets are not stored inputs: changing a value needs a version bump.
- Everything in `economy.nk3.impulse_responses`'s limitations applies.

---

## `economy.nk3.monte_carlo` v1.0.0: random shocks with recorded seeds and fan charts

Plan: `docs/plans/ROADMAP_3_6_PLAN.md` (D1-D9, R1-R5); package `economy/nk3_mc/`; panel
"Monte Carlo" on `/economy/nk3`; `POST /api/v1/economy/nk3/monte-carlo/simulate`,
`GET .../monte-carlo/info`. The `economy.nk3` equations driven by 1-4 random AR(1) shocks over N
paths, with the seed recorded, and the exact variance beside the sample estimates.

### Model
- **Shocks** (D2): each `e_t = ρe_{t−1} + ση_t`, `η_t` i.i.d. standard normal, `e_0 = 0`, acting
  from period 1; kinds demand, fiscal, monetary, cost-push (each at most once), `ρ ∈ [0, 0.95]`
  (cost-push ≤ 0.9), `σ ∈ [10⁻⁶, 10]`. Paths start at the steady state; no deterministic shocks, so
  the exact mean path is 0.
- **Randomness** (D3): `Generator(PCG64(SeedSequence(seed)))`, `seed` in `[0, 2⁵³ − 1]`, default
  12345, never chosen by the server; one draw `standard_normal((K, H, N))` (shock, period, path).
  The response states the generator, the draw order and the NumPy version.
- **Simulation** (D4): the 3.3 equations, period by period, on arrays of N paths, with elementwise
  IEEE operations only. An unstable parameter set is refused (3.3's refusal, reused).
- **Exact moments** (D5): with `z_t = (π̃_t, r̃_t, e^1_t, …, e^K_t)`, `z_t = Mz_{t−1} + Bη_t` and
  `Σ_t = MΣ_{t−1}Mᵀ + BBᵀ`, `Σ_0 = 0`, in Python floats with `math.fsum`. Because the IS curve uses
  `r̃_{t−1}`, `x_t = c·z_{t−1} + b·η_t`, so `Var x_t = cΣ_{t−1}cᵀ + |b|²`; `Var ũ_t = Var x_t/β²`.
  M, B, c, b are read off the one-period step with unit inputs.
- **Estimates** (D6): per period the sample mean, sd (N − 1), the 5, 25, 50, 75, 95 % quantiles
  (NumPy's default linear rule), five sample paths, the exact 90 % band `±1.6448536269514722·sd`,
  and **pointwise** coverage (share of paths inside the exact band, `null` where the exact sd is 0).

### Assumptions (modelling choices; **not proved, not tested as true**)
Everything in `economy.nk3`, plus: Gaussian, independent shocks (no fat tails, no correlation
between kinds); AR(1) persistence; parameters known and fixed (only the shocks are random).

### Mathematical guarantees (proved on paper; the tests check the implementation obeys them)
- **Exact mean 0** (R3): a linear model driven by zero-mean shocks from the steady state.
- **Exact variance** (D5): the recursion for `Σ_t` is exact algebra; it is **evaluated in floating
  point**, so the stored `exact_sd` is exact up to rounding, checked against R2 (the variance as a
  sum of squared impulse responses, computed in `Fraction` from the structural equations).
- **AR(1)** (R1): `Var e_t = σ²(1 − ρ^{2t})/(1 − ρ²)`.
- **Statistical checks** (D9) are exact in distribution for i.i.d. Gaussian paths: each has
  false-alarm probability at most 10⁻⁶ (the Binomial check is discrete and the z threshold is rounded up, so 10⁻⁶ is a bound), together at most 3·10⁻⁶ per run (union bound).

### Numerical-analysis issues handled
- **Cross-machine replay.** Paths use elementwise operations only, so the same draws give the same
  paths on any machine; the stored mean and sd use `math.fsum` (correctly rounded, order-free);
  `exact_sd` uses no BLAS. NumPy's normal sampler calls the C library's `exp`/`log` in rare
  branches, so a draw could in principle differ in its last bit on another C library.
- **Degenerate periods.** Where the exact sd is 0 (x at period 1 under monetary or cost-push shocks
  only), coverage is `null`, not a division by zero.
- **Memory.** `H·N ≤ 10⁶` keeps the draws under 32 MB.

### What is tested
| What | Test file | Kind |
|---|---|---|
| R5: the draws are `PCG64(SeedSequence(seed))` in the stated order; the same seed is bit-identical, another seed differs | `test_nk3_mc.py` | Reproducibility |
| The paths against the structural equations iterated in `Fraction`, with planted mutants rejected; paths odd in the draws (R3), bit for bit | `test_nk3_mc.py` | Exact references |
| R2: `exact_sd` against the impulse-response sum in `Fraction`, within a rounding bound built from entrywise absolute values (and shown tight enough to reject "σ as the variance"); closed forms at period 1; demand and fiscal identical | `test_nk3_mc.py` | Closed forms, exact references |
| R1 and R4 at fixed seeds, σ = 2 and small t: drawn shock variance (χ²), sample mean (z), sample variance (χ²), independence of paths (lag-1 cross-path correlation), pointwise coverage (Binomial), each with the mutant it must catch | `test_nk3_mc.py` | Statistical tests (false-alarm 10⁻⁶ each) |
| The z, χ² and Binomial thresholds against independent inverses; the summary equals the final-period statistics of the paths; D9 checks pass on the defaults and fail on planted mutant draws; an unstable set refused | `test_nk3_mc.py` | Contract |
| Schema and HTTP: strict types, distinct kinds, the ρ caps, σ, horizon, `n_paths`, seed and `H·N` limits, non-finite values, unknown fields, an over-size body (413), values at the bounds accepted | `test_nk3_mc_schemas.py`, `test_nk3_mc_limits.py` | Contract |
| The response: generator, draw order, NumPy version, bands, coverage `null` where the exact sd is 0; a saved run rebuilds and replays "identical"; every flattened summary field matches exactly one rule | `test_nk3_mc_api.py`, `test_registry.py` | Contract |
| Golden digest (falls back to the declared tolerances when the digest differs across CPUs) | `test_golden_digests.py` | Regression |
| The panel: shock rows, validation, seed and "New seed", a note when the shown result no longer matches the inputs, fan charts with the exact band, final-period table, checks, CSV, reopening; stored fields equal the comparison's; e2e against independent exact sds and 6-standard-error bounds | `Nk3MonteCarloPanel.test.tsx`, `Nk3Lab.test.tsx`, `tables.test.ts`, `e2e/nk3-mc.spec.ts`, `e2e/stored-fields.spec.ts` | Component and end to end |

On 2026-12-02 the focused backend run gave `test_nk3_mc.py` 92, `test_nk3_mc_schemas.py` 63,
`test_nk3_mc_api.py` 29 and `test_nk3_mc_limits.py` 85 passed, 0 failed. Planted mutants in the
engine: σ² in place of σ made 43 of 121 (engine and API files) fail; `Σ_t` in place of `Σ_{t−1}`
for x, 27; the same draws for every path, 50.

### Per-run checks shown in the app
Kind "statistical test", each two-sided at false-alarm 10⁻⁶ on the final period of x: **S-C1**
|sample mean| ≤ 4.8917·exact sd/√N (Φ⁻¹(1 − 5·10⁻⁷) = 4.891638, rounded up); **S-C2** the sample
variance within the χ²_{N−1} quantiles at 5·10⁻⁷ and 1 − 5·10⁻⁷; **S-C3** the 90 % coverage count
within the Binomial(N, 0.9) quantiles likewise. Quantiles from SciPy (`chi2.ppf`, `binom.ppf`,
numerical inverses). The app says a correct model fails one at most about 3 times in a million runs.

### Replay tolerances (`_mc_tolerances`)
Exact for `n_paths`, every `exact_sd` and every `coverage_90_count`. The drawn statistics
(`mc_mean`, `mc_sd`, `mc_q05`, `mc_q50`, `mc_q95`) get an **engineering tolerance**, absolute
`10⁻⁹ · exact_sd`, **not a proved bound**: a last-bit change in a few draws moves them by about
10⁻¹⁶ of the sd, while different draws move them by about sd/√N ≥ 7·10⁻³ of the sd. A count can
still flip if a path sits within one ulp of a band edge. **A NumPy upgrade changes the draws: re-pin
this model's golden run then**; replay on another NumPy may say "differs".

### Observed (2026-12-02, one machine, defaults: one demand shock ρ = 0.8, σ = 1, H = 40, N = 2000, seed 12345)
- Final period x: sample sd 1.1196 against exact 1.1111; mean 0.0195 (S-C1 statistic 0.79);
  1782 of 2000 paths inside the exact 90 % band.
- Pointwise coverage of x over periods 1-40 between 0.887 and 0.9095; **whole-path** coverage (a
  path inside the band at every period) 2.5 %: a pointwise band is not a band for whole paths.
- About 20 ms for the run.

### Limitations
- Gaussian, independent shocks only; no deterministic scenario under the fan; no random
  parameters; pointwise bands only (no simultaneous bands).
- Replay depends on the NumPy version (stated in each response).
- Everything in `economy.nk3`'s limitations applies.

---

## `economy.nk3.sensitivity` v1.0.0: one-at-a-time tornado and one-parameter sweeps

Plan: `docs/plans/ROADMAP_3_7_PLAN.md` (D1-D9, R1-R6); package `economy/nk3_sens/`; panel
"Sensitivity" on `/economy/nk3`; `POST /api/v1/economy/nk3/sensitivity/simulate`,
`GET .../sensitivity/info`. Each point is one 3.4 run (or, for ρ(A), the model's eigenvalues)
after 3.3's exact stability test.

### Model
- **Outcomes** (D2): `spectral_radius`, `asymptotic_half_life`, `sacrifice_ratio`,
  `cumulative_output`, `cumulative_unemployment`, `inflation_long_run` (permanent shocks only),
  for one unit 3.4 library shock.
- **Tornado** (D4): each parameter at `(1 ± δ)` times the base (clamped to its bounds), the others
  at the base; swing `|high − low|`; rows with a `null` side first, then by swing, ties (10⁻¹²
  relative with a floor of 10⁻¹² times the base value) kept in the fixed order and marked.
- **Sweep** (D5): an even grid of one parameter; unstable or undefined points are `null` with their
  reason; the lowest and highest defined values refined with `numerics/sweep.py`
  `refine_maximum` (Brent, at most 100 iterations) only when interior with defined neighbours.
- **Budget** (D6): `WorkBudget`, charged before any work; at most 165,200 periods from valid
  inputs against a limit of 2·10⁵ (defence in depth).

### Assumptions (modelling choices; **not proved, not tested as true**)
Everything in `economy.nk3.impulse_responses`, plus: one-at-a-time changes (interactions are
invisible); relative ±δ changes (a base value of 0 does not move); the grid can miss features
between points.

### Mathematical guarantees (proved in the plan; the tests check the implementation obeys them)
- **R1** `ρ(A) = |T|/2 + √(T²/4 + aφ_x)`, `T = 1 − a(κφ_π + φ_x)`; minimum over κ at
  `κ* = (1 − aφ_x)/(aφ_π)`, where `ρ = √(aφ_x)`.
- **R2** `SR = 1/κ` wherever 3.4 proves it, so only κ has a swing there.
- **R3** `π̃_∞ = 1/(aφ_π)` (permanent demand or fiscal), `−1/φ_π` (permanent monetary).
- **R4** `Σũ = −Σx/β`.
- **R5** half-life `ln 2/(−ln r)`, `r = max(ρ(A), ρ_shock)`: flat in the model parameters when the
  shock's persistence dominates.
- **R6** with no cost-push, `Σ_{j<H} x_j = π̃_{H−1}/κ` (the Phillips curve telescoped).
- **Ties**: for demand, fiscal and monetary shocks x and ρ(A) depend on κ and φ_π only through
  `c = κaφ_π`, so their bars tie for ρ(A), the half-life and the cumulative outcomes.
- The sacrifice ratio's continuity is proved where R2 applies and only **observed** for
  persistent cost-push.

### Numerical-analysis issues handled
- **Gaps inside refinement**: the objective returns −∞ at an undefined point, so the grid point is
  kept; refinement never crosses a gap.
- **Half-life near the boundary**: `1 − r < 10⁻⁸` gives `null` (rounding in r is amplified by
  `1/(1 − r)`).
- **Kink**: ρ(A) has a corner at κ*; Brent's bounded method still converges because ρ is unimodal.
- **Ties and zero swings**: compared with a floor of 10⁻¹² times the base value, so rounding-level
  swings (R2's zeros) tie rather than reorder. Ties are grouped by chaining neighbours in sorted
  order (the transitive closure), so three swings each within 10⁻¹² of the next form one group and
  the display order never depends on the input order.

### What is tested
| File | Tests | What it checks (independent reference) |
|---|---|---|
| `backend/tests/economy/test_nk3_sens.py` | 71 | R1 against the eigenvalue route and κ* on paper; R2-R6 at every point of seeded runs (written from the equations, not the code); the κ/φ_π tie; gaps keep the grid extreme; clamping, zero-base and turning-point notes; the budget refuses before any work (injected limit); SN-C1 mutants on T and on ũ fail; SN-C2 and SN-C3 flag a planted fault; near-equal swings rank the same in every input order; the R2 closed form beside the sacrifice ratio |
| `backend/tests/economy/test_nk3_sens_schemas.py` | 78 | every bound, non-finite and wrong-type input refused; the sweep range inside the parameter's own bounds; `inflation_long_run` only with a permanent shock |
| `backend/tests/api/test_nk3_sens_api.py` | 37 | the endpoints against the same independent references; stored inputs rebuild the request; every summary field has exactly one replay rule; changes outside the rules are "differs", never a 500 |
| `backend/tests/api/test_nk3_sens_limits.py` | 93 | non-finite, unknown, wrong-type and out-of-range inputs refused with the bound named; a whole-range sweep and bounds-edge bases accepted; an oversized body refused before it is read |
| `backend/tests/numerics/test_sweep.py` (added) | 4 | `refine_maximum`'s new `maxiter` stops Brent and leaves the default unchanged |
| `backend/tests/api/test_registry.py` (one case) | 1 | a stored non-default study rebuilds the same computation (golden run) |
| `frontend/src/components/Nk3SensitivityPanel.test.tsx` | 74 | the form, tornado order and "tied" marks, gaps in the sweep, extremes, stale note, checks |
| `frontend/src/lib/export/tables.test.ts` (added) | 4 | the CSV tables |
| `frontend/e2e/nk3-sens.spec.ts` | 4 | in a browser: the default run (tie, minimum 2 near κ = 1, gaps), the sacrifice-ratio tornado, the CSV, reopening from `?run=` |

### Per-run checks shown in the app
**SN-C1** closed form against computed at every defined point, with **engineering** bounds
(generous constants, not derived): ρ(A) against R1 within `16u(1 + |T| + aφ_x)` (for ρ(A) and the
half-life); R6 within `8Hu(Σ|x| + |π̃_{H−1}|/κ)` (divided by β for ũ) for the cumulative outcomes
with no cost-push; informational otherwise. **SN-C2** each refined extreme lies in its neighbour
interval and is no worse than its grid point (a guard against regressions: `refine_maximum` cannot return such a point today, so the tests plant one). **SN-C3** the base value equals a separate run
(exact).

### Replay tolerances (`_sens_tolerances`)
`undefined_points`, `interior_peaks` exact; `minimum.at`, `maximum.at` absolute
`2(10⁻⁶(upper − lower) + √ε·max(|lower|, |upper|))` (SciPy's Brent stopping rule); every outcome
value relative 10⁻⁹ with an absolute floor of 10⁻⁹ times the largest outcome in the recomputed run.
Both are **engineering tolerances, not proved bounds**.

### Observed (2026-12-02, one machine, defaults: half-life, demand one-off, δ = 0.1, κ over [0.01, 5], 41 points)
- Base half-life 4.0605; swings κ and φ_π 0.83655 (tied), a 0.52541, φ_x 0.30835, β 0.
- Refined minimum at κ = 0.9999995, half-life 2.000001 (R1: κ* = 1, 2); 25 of 41 points unstable
  (κ > 2).
- About 35 ms per default run; 250 ms at H = 400 and 201 points.

### Limitations
- One-at-a-time, local changes: no interactions, no global (variance-based) sensitivity.
- Everything in `economy.nk3.impulse_responses`'s limitations applies.

---

## `economy.foundations.market` v1.0.0: market equilibrium and elasticity (IB Foundations, Track A A1)

Core: `backend/src/simforge/foundations/economy/market/core.py` (pure, stdlib, + − × ÷, min and
max only). Schemas, refusals: `schemas.py`; orchestration, per-run checks: `model.py`; replay
tolerances: `api/routes/foundations_economy.py`. Plan: `docs/plans/TRACK_A_A1_PLAN.md`. Tests:
`backend/tests/foundations/economy/{test_market_core,test_market_model}.py`,
`backend/tests/api/test_foundations_market_api.py`, and the market cases of `test_registry.py`,
`test_replay.py` and `test_golden_digests.py`. **Proved** = a derivation in the plan, **tested**
= code against exact rationals or an independent method, **observed** = one machine's run.

### Model
`Qd = a − bP`, `Qs = c + dP` (b, d > 0), shifts move a or c; quantities are clamped at 0 (the
curves end at the axes). These are **model identities**: they show the code follows the model,
not that real markets behave this way (`docs/IB_FOUNDATIONS.md`, "Model identities").

### Proved (plan, "Proofs the tests rely on")
- `P* = (a − c)/(b + d)`, `Q* = (ad + bc)/(b + d)`; the market clears exactly.
- From P₀, the IB PED `%ΔQd/%ΔP` equals the point form `−bP₀/Q₀` for any size of change; in
  reverse it equals `−bP₁/Q₁` (the IB formula depends on direction). Same for PES with `dP₀/Q₀`.
- `TR₁ − TR₀ = (P₁ − P₀)(a − b(P₀ + P₁))`, so revenue moves with the price exactly when the
  midpoint |PED| < 1; TR is largest at `a/(2b)` (|PED| = 1), value `a²/(4b)`.
- With a linear income effect, YED from Y equals `hY/Q`.

### Tested
- **Exact rationals** (`test_market_core.py`): the core run on `fractions.Fraction` (asserted to
  stay Fraction) over 2000 random markets: clearing, both PED identities, the reverse form, the
  revenue factorisation and the midpoint rule, PES, and CS and PS against the integrals of the
  lines by their antiderivatives (independent of the triangle and trapezium formulas); the TR peak
  and `TR(peak) − TR(peak + h) = bh²`; comparative-statics signs (demand up raises P* and Q*,
  supply up lowers P* and raises Q*, both up by k leave P* and raise Q* by exactly k).
- **Hand-worked examples**: Qd = 1000 − 50P, Qs = −200 + 100P gives P* 8, Q* 600; demand +300
  gives 10 and 800, CS 6400, PS 3200, PED −0.625 (inelastic, revenue +250), YED 0.375, PES 1.25.
- **Floats against exact closed forms** (`test_market_model.py`, 300 random runs): P* within
  16u times its condition number `(|a| + |c|)/|a − c|`, Q* likewise; every per-run check passes.
- **Independent methods**: SciPy's bounded Brent maximiser finds the revenue peak within 1e-7
  relative (near a maximum TR changes with the square of the price error, so rounding hides
  price errors of order √u); SciPy `quad` gives CS and PS within 1e-9 relative (c > 0 case).
- **Refusals**: zero or tiny percentage changes (< 0.1 %), slopes below 0.001, an income below 1
  or a demand intercept below 0.001 (both keep every price and income a normal float, so a
  percentage change never rounds to nothing; found by the step review as a 500 on subnormal
  inputs), non-finite numbers, no positive equilibrium before or after the shifts, an examined
  price ≤ 0 or above the choke price (the examined price P* + gap; until 2026-12-10 the gap
  alone was compared with the choke price, so a gap of 19 at the defaults, P = 29 > 26, ran).
  Undefined elasticities (a price at or beyond the choke price, or below supply's start) are
  returned as null with a reason, not refused.

### Per-run checks
C1 market clears (|Qd − Qs| at P* within twice the first-order bound `8u(b + d)P* + 4uQ*`,
u = 2⁻⁵³); C2 the IB PED (and PES) from P₀ equals the slope form, within twice a first-order
bound that grows as 1/|ΔP| (which is why changes below 0.1 % are refused); C3 the sign of ΔTR
matches the midpoint rule, informational when ΔTR is within rounding of 0.

### Replay tolerances
Exact (plan D7): only + − × ÷, min and max on Python floats, in a fixed order, each correctly
rounded by IEEE 754, so a replay on any CPU gives the same bits.

### Known limitations
Straight lines only; one good, comparative statics, no adjustment path; surplus as welfare with
equal weights; with c > 0 the first c units are treated as costless to supply; the off-equilibrium
quantity traded is the short side.

## `economy.foundations.intervention` v1.0.0: taxes, subsidies and price controls (IB Foundations, Track A A3)

Schemas, refusals: `backend/src/simforge/foundations/economy/intervention/schemas.py`;
computation and per-run checks: `model.py` (on the A1 core `foundations/economy/market/core.py`,
unchanged); replay tolerances: `api/routes/foundations_economy.py`. Plan:
`docs/plans/TRACK_A_A3_PLAN.md`. Tests: `backend/tests/foundations/economy/test_intervention_model.py`
and `test_intervention_checks_can_fail.py`, `backend/tests/api/test_foundations_intervention_api.py`,
and the intervention cases of `test_registry.py`, `test_replay.py` and `test_golden_digests.py`.
**Proved** = a derivation in the plan, **tested** = code against exact rationals or an independent
method, **observed** = one machine's run.

### Model
A1's straight lines `Qd = a − bP`, `Qs = c + dP` and one intervention: a specific tax or subsidy
per unit (levied on sellers or buyers), a maximum price, or a minimum price at which the
government buys the surplus (the bought units give no value). Ceilings ration efficiently: the
units go to the buyers who value them most, so the loss shown is the smallest a ceiling can cause.
Welfare is CS + PS + the government balance, with equal weights. These are **model
identities**: they show the code follows the model, not that real markets or governments behave
this way (`docs/IB_FOUNDATIONS.md`, "Model identities").

### Proved (plan, "Proofs the tests rely on")
- Tax t: `Pc = P* + td/(b + d)`, `Pp = Pc − t`, `Qt = Q* − tbd/(b + d)`, whichever side is
  taxed; `DWL = t(Q* − Qt)/2 = t²bd/(2(b + d))`. Subsidy s: the same with the signs reversed,
  `DWL = s(Qs − Q*)/2`.
- Incidence: the consumers' share `(Pc − P*)/t = d/(b + d) = PES/(PES + |PED|)` with point
  elasticities at the free equilibrium (an identity of straight lines).
- Ceiling: traded `Qs = c + dPmax`, `DWL = (Q* − Qs)(D⁻¹(Qs) − Pmax)/2`. Floor: the loss is the
  surplus lost on units no longer consumed plus the cost of units produced and not consumed.
- Every DWL also equals value minus cost, `[V(Q*) − V(Qc)] − [C(Q*) − C(Qp)]`, with
  `V(q) = (aq − q²/2)/b` and `C(q)` the area under supply (kinked at q = c when c > 0).

### Tested
- **Hand-worked table** (plan; defaults P* 8, Q* 600, W* 5400): tax 3 gives Pc 10, Pp 7, Q 500,
  CS 2500, PS 1250, revenue 1500, DWL 150; subsidy 3 gives 6, 9, 700, 4900, 2450, spending 2100,
  DWL 150; ceiling 6 gives 400 traded, shortage 300, CS 4000, PS 800, DWL 600; floor 10 gives
  Qd 500, Qs 800, purchase 3000, CS 2500, PS 3200, DWL 2700 = 150 + 2550. Consumers bear 2/3.
- **Exact rationals** (300 random markets per kind): the tests' own closed forms in
  `fractions.Fraction`, built on value minus cost rather than the code's price-axis areas;
  every float within 64u of its price, quantity or money scale (absolute scales, because P* and
  the DWL are differences that can cancel; u = 2⁻⁵³). Levying on the other side agrees within
  128u (100 random markets per kind).
- **Independent method**: SciPy `quad` on the tests' own inverse curves (split at the kink)
  gives every DWL within 1e-12 relative plus 64u of W*.
- **Limits and edges**: a tiny tax approaches the free market; a control at a representable P*,
  on the wrong side of P*, or within a few ulps of an unrepresentable P* (1000/3) does not bind;
  the domain edges (sellers just above where supply starts, also with c > 0; buyers' price just
  above 0; a floor with Qd below, at and above c) run and match the closed forms; inputs at the
  schema maxima run.
- **Refusals** (422 with what to change): a tax that leaves sellers at or below where supply
  starts, a subsidy that takes the buyers' price to 0, a ceiling at or below where supply starts,
  a floor at or above the choke price, an amount below 1e-6·P*, amounts above 1e6, non-finite
  numbers and A1's market refusals.
- **Each check can fail**: a corrupted DWL, levy-side outcome, share or traded quantity makes
  C1-C4 fail (`test_intervention_checks_can_fail.py`; written by the builder, not the
  independent test writer). It found that C4 reported an infinite value when the traded
  quantity was not the short side, which the check schema refused; fixed 2026-12-14.

### Per-run checks
C1 DWL two ways (accounting against value minus cost, and against `t(Q* − Qt)/2` for a tax or
subsidy), bound `64u × price scale × quantity scale`, informational when both forms are within that
bound of 0; C2 (tax, subsidy) the other side, solved separately, gives the same Pc, Pp and Q,
bound `32u(price scale + quantity scale/(b + d))`; C3 (tax, subsidy) the consumers' share equals
`d/(b + d)`, bound `32u × price scale/amount + 4u`, informational when that bound reaches 0.25;
C4 (controls) `Qd − Qs = (b + d)(P* − P)` and the traded quantity is the short side, bound
`32u × quantity scale`, informational when the control does not bind. Bounds are engineering
rounding bounds (first-order, with a safety factor), not proofs.

### Replay tolerances
Exact (plan D8): only + − × ÷, min and max on Python floats in a fixed order, as A1.

### Known limitations
Specific taxes only (no ad valorem); a floor always has its surplus bought (no unsold surplus or
minimum-wage unemployment); no parallel markets or non-price rationing under a ceiling; no
administration, storage or enforcement costs; one good, comparative statics; surplus as welfare
with equal weights; with c > 0 the first c units are treated as costless, as in A1.

## `economy.foundations.inequality` v1.0.0: Lorenz curve and Gini coefficient (IB Foundations E8)

Core: `backend/src/simforge/foundations/economy/inequality/core.py` (pure, stdlib, + − × ÷ and
abs only, after sorting). Schemas, refusals: `schemas.py`; orchestration, per-run checks:
`model.py`; replay tolerances: `api/routes/foundations_economy.py` (INEQUALITY). Plan:
`docs/plans/TRACK_A_E8_PLAN.md`. Tests: `backend/tests/foundations/economy/test_inequality_model.py`
(253), `backend/tests/api/test_foundations_inequality_api.py` (12), the E8 case of
`test_registry.py`, `test_replay.py` and `test_golden_digests.py`. **Proved** = a derivation in
the plan, **tested** = code against exact rationals or an independent form, **observed** = one
machine's run.

### Model
n equal-sized groups with incomes y₁ ≤ … ≤ yₙ (sorted if given otherwise). Lorenz points
`X_k = k/n`, `Y_k = (y₁ + … + y_k)/Σy`; grouped Gini by the trapezium rule
`G = 1 − Σ (X_k − X_{k−1})(Y_k + Y_{k−1})`. Policy: a proportional tax t and an equal lump-sum
transfer `T = s·t·Σy/n`, so `y′ = (1 − t)y + T`. Pre-tax incomes do not respond to the policy.
These are **model identities**: they show the code follows the model, not how real economies
behave (`docs/IB_FOUNDATIONS.md`, "Model identities").

### Proved (plan, "Proofs the tests rely on")
- With equal widths 1/n the trapezium Gini equals the mean-absolute-difference form
  `Σᵢ Σⱼ |yᵢ − yⱼ| / (2n²ȳ)`; `G = A/(A + B) = 2A`.
- G is scale-invariant, and adding c to every income gives `G·μ/(μ + c)`, so
  `G′ = G(1 − t)/(1 − t + s·t)`; s = 0 gives `G′ = G` (a proportional tax alone does not
  redistribute). The denominator is at least 0.05 on the allowed inputs.
- All income in the top group gives `G = 1 − 1/n`, the largest grouped value.
- The grouped G is exact for the piecewise-linear curve through the points and a **lower bound**
  on the population Gini (the true Lorenz curve is convex, so the chords lie on or above it).

### Tested
- **Hand-worked example**: shares 6, 11, 16, 22, 45 give G = 0.356; t = 0.2, s = 1 gives
  G′ = 0.2848 and a bottom-group net rate of −46.7 %.
- **Exact rationals**: on 200 seeded random integer share lists (n = 2..20) both the trapezium
  and the mean-difference Gini, computed with `fractions.Fraction`, are equal to each other and
  match the model within 64 ulp of 1 (absolute; G ≤ 1); the closed form for G′ likewise on
  random t and s.
- **Limits and invariants**: equal shares G = 0; all-in-top `1 − 1/n` for n = 2..20; s = 0 and
  t = 0 leave G unchanged; scaling all incomes by 1e6 leaves G unchanged; income conservation
  `Σy′ = Σy(1 − t + s·t)`; Lorenz points run from (0, 0) to (1, 1) and never fall.
- **Lower bound on nested groupings**: 100 synthetic people grouped into 5, 10 and 20 equal
  groups give G₅ ≤ G₁₀ ≤ G₂₀ ≤ G₁₀₀. (For groupings that do not nest, such as 3 against 5, no
  order is guaranteed, so none is tested.)
- **Refusals**: fewer than 2 or more than 20 groups, a negative income, all zero, an income above
  1e12, a nonzero income below 1e-100 or below 1e-9 of the total (which would make the net rate
  overflow: `[5e-324, 1e12, …]` gave −inf in the plan review), t outside [0, 0.95], s outside
  [0, 1], booleans anywhere (strict floats, list items included), non-finite numbers. A group
  with zero income gets null average and net rates with a note, never NaN or inf.
- **Rounding at G = 0** (whole-step review): equal incomes not exact in binary, such as ten
  groups of 0.1, gave G = −2.2e-16. Equal incomes now give exactly 0 by definition, and G is
  never below 0; whether the policy changes the shares (and so whether a second curve is drawn)
  is decided from the inputs (t > 0, s > 0, unequal incomes), not by comparing two rounded Ginis.

### Per-run checks
| Id | What | Threshold |
|---|---|---|
| `gini_mean_difference` | C1: trapezium G = mean-difference G | 64 ulp of 1 (≈ 1.4e-14), absolute |
| `gini_after_closed_form` | C2: G′ = G(1 − t)/(1 − t + s·t) | 64 ulp of 1, absolute |
| `income_conserved` | C3: Σy′ = Σy(1 − t + s·t) | 64 ulp, relative |

Observed (plan review, one machine): over 20,000 random cases the worst C1 gap was 1.0 ulp and
the worst C2 gap 1.75 ulp, so the threshold has a margin of over 30.

### Replay
Exact (`Tolerance.exact`): only + − × ÷, abs and sorting in a fixed order, each correctly
rounded by IEEE 754, so a replay on any CPU gives the same bits.

### Known limitations
Equal-sized groups only; one proportional tax and one equal cash transfer (no tax bands,
indirect taxes or in-kind benefits); no behavioural response; presets are made-up, not any
country's data.

## IB Foundations economics, second set: externalities, AD-AS, exchange rate, trade, GDP (E4-E7, E9)

Models `economy.foundations.{externalities,ad_as,exchange_rate,trade,gdp}` v1.0.0. Code:
`backend/src/simforge/foundations/economy/<module>/model.py`, shared line arithmetic in `lines.py`,
shared response in `foundations/kit.py`. Plan and derivations: `docs/plans/TRACK_A_REMAINING_PLAN.md`.
Tests: `backend/tests/foundations/economy/test_kit_economy.py`, the five cases in `test_registry.py`
and `test_golden_digests.py`; page text in `frontend/src/lib/foundations/kit/kit.test.ts`.

**Status of the claims.** Everything here is a **model identity**: closed forms for straight lines
(and two definitions for GDP). Tests show that the code follows the model. Nothing is estimated from
data, and the curves are made up.

### Model and formulas
| Module | Formulas |
|---|---|
| Externalities | `k = bd/(b + d)`; best quantity `Q* ± e·k`; loss `(Q − Q_best)²/(2k)`; permit price `(Q* − cap)/k` |
| AD-AS | AD `Y = AD₁₀₀ − α(P − 100)`; Keynesian supply flat at 80, rising 20 points over the last 100 of output, then upright; neoclassical `Y = Yp + β(P − 100 − shock)`; long run `Y = Yp` |
| Exchange rate | `Δrate = (ΔD − ΔS)/(b + d)`; fixed: the bank buys supply − demand; change in reserves = −bank purchases × rate |
| Trade | price `min(world + tariff, home)`; quota price from `Qd − Qs = quota`, with the branch where home firms make nothing; losses `½b(Δp)²` and `½d(Δp)²` |
| GDP | real = nominal/deflator × 100; GNI = GDP + net income from abroad; index = 100 + Σ weight × rise |

### Tested
- **Hand-worked defaults**: externalities 600 → 500, loss 150, tax 3 collects 1500; AD-AS 830 → 880
  at 80, neoclassical 820 → 853.3 and long-run price level 56; rate 1.25 → 1.35; trade gain 675,
  tariff loss 75, quota rent 300, subsidy loss 50; GDP +6%, real +1.92%, per person −1.05%,
  inflation 3.95%.
- **Independent references**: welfare loss against a sum of thin slices; the best quantity and every
  AD-AS crossing against a bisection along the curves; GDP and the index against exact fractions.
- **Random cases**: hundreds of seeded markets per module, every per-run check passing and every part
  of the Keynesian curve visited.
- **Regimes**: over-correction, a policy in the wrong direction, limits that do not bind, no home
  supply, prohibitive tariff, quota of 0, exporters (a subsidy reaches them; a tariff on imports does
  not), a subsidy that turns imports into exports, full employment.
- **Refusals** say what to change: a best quantity at or below 0, a price below 0, a world price
  nobody would pay, a price level at or below 0, no pounds traded.

### Per-run checks
| Module | Checks (threshold 64 ε, about 1.4e-14, of the size of the terms) |
|---|---|
| Externalities | `optimum_on_curves` (bisection), `loss_is_missing_welfare` (area under both curves) |
| AD-AS | `crossing_before`, `crossing_after` (search along supply), `on_ad` |
| Exchange rate | `market_clears`, `round_trip` |
| Trade | `welfare_adds_up`, `gain_triangle` |
| GDP | `growth_multiplies`, `basket_cost` |

Replay is exact: only + − × ÷, comparisons and a fixed order.

### Known limitations
Straight lines; a constant external effect whose size is known; no multiplier and no time path in
AD-AS; two currencies and full pass-through; a small country with no retaliation, jobs or infant
industries; averages that say nothing about who gets the income.

## IB Foundations physics, second set: slope, energy, waves, heating, gases, circuits (P2, P4, P6-P8)

Models `physics.foundations.{slope,energy,standing_waves,doppler,heating,gas_laws,circuits}` v1.0.0.
Code: `backend/src/simforge/foundations/physics/<module>/`. Plan and derivations:
`docs/plans/TRACK_A_REMAINING_PLAN.md`. Tests: `backend/tests/foundations/physics/test_kit_physics.py`,
the seven cases in `test_registry.py` and `test_golden_digests.py`; page text in
`frontend/src/lib/foundations/kit/kit.test.ts`, pictures in `src/components/foundations/scenes.test.tsx`.

**Status of the claims.** Closed forms of ideal school models, except the ride down a curved track,
whose length and stopping point are **numerical approximations**. Nothing is compared with a real
experiment.

### Model and formulas
| Module | Formulas |
|---|---|
| Slope | `N = mg cos θ − F sin φ`; rests if `\|F cos φ − mg sin θ\| ≤ μs N`; then friction is the difference, otherwise `μd N` against the motion |
| Energy, track | `Ek(s) = Ek₀ + mg(h₀ − h) − R s`, s along the track; 400 cells of 5-point Gauss-Legendre; the stopping point by bisection |
| Energy, motor | useful `mgh`, in `Pt`; efficiency their ratio; `P = mg·h/t` |
| Standing waves | string and open pipe `λ = 2L/n`; closed pipe `λ = 4L/n`, n odd; `f = v/λ` |
| Doppler | source `f v/(v ∓ us)`; listener `f(v ± uo)/v`; light `f√((1 + β)/(1 − β))`, with the IB's `Δλ/λ ≈ v/c` beside it |
| Heating | `Q = mcΔT` and `Q = mL`, stage by stage |
| Gas laws | `pV/T` constant; `n = pV/(RT)`; `Ek = (3/2)kT`, with the exact SI values of k and Nₐ |
| Circuits | series and parallel sums; `I = ε/(R + r)` |

### Tested
- **Hand-worked defaults**: slides at 2.36 m/s², limit 16.99 N, slips above 21.8°; 98.1 J and
  9.90 m/s without resistance; 220 and 440 Hz; 548, 459 and 544 Hz; stages at 21, 188, 398 and
  1528 s; 200 kPa; 1.5, 1 and 0.5 A.
- **Independent references**: track length and stopping point against `scipy.integrate.quad` and
  `brentq` (1e-8 relative or better); the heating curve against 20,000 small portions of energy;
  circuits against Kirchhoff's equations solved by `numpy.linalg.solve`; the two special pushes on a
  slope against where the motion really changes; `R` against `k·Nₐ`.
- **Random cases**: 400 seeded settings tried per module, every accepted one passing its per-run
  checks. The SciPy comparison covers 60 rides on each curved track; the small steps of energy, 30
  heating runs.
- **Refusals** say what to change: a track steeper than 100 to 1, a push that lifts the block, dynamic friction above static, more
  work out of a motor than goes in, an even harmonic of a closed pipe, a source at or above the speed
  of sound, a boiling point below the melting point.

### Per-run checks
| Module | Checks |
|---|---|
| Slope | `horizontal`, `vertical`: ΣF = ma in the ground's directions, not the slope's |
| Energy | `work_energy`, `energy_adds_up`; `power_two_ways` |
| Standing waves | `two_waves` (sum of two travelling waves), `right_end` |
| Doppler | `crests` (two crests timed one by one), `wave_equation` |
| Heating | `energy_adds_up` |
| Gas laws | `gas_law`, `counting_particles` |
| Circuits | `junction`, `loop`, `power` |

### The pictures
Positions, forces, shares and speeds in the moving pictures come from the run. The block's path is
`½at²` and the heated sample's stages are read from the run and tested against hand values. The
rest is illustration, and the line under the picture says so: the size of a wave's swing, the number
of gas particles, the speed of the charge (comparable only within one circuit) and, on narrow
screens or tall tracks, a height scale that differs from the length scale.

### Known limitations
A block that never tips; one resistive force for the whole track, and a ball that does not spin; no
end correction in pipes; motion along the line of sight only; no heat lost; an ideal gas; resistors
that keep their resistance when hot.

## IB Foundations maths, second set: regression, binomial and normal (Q2, Q3)

Models `quant.foundations.{regression,distributions}` v1.0.0. Code:
`backend/src/simforge/foundations/quant/<module>/`. Tests:
`backend/tests/foundations/quant/test_kit_quant.py`, the two cases in `test_registry.py` and
`test_golden_digests.py`; page text in `frontend/src/lib/foundations/kit/kit.test.ts`, pictures in
`src/components/foundations/scenes.test.tsx`.

**Status of the claims.** Regression: closed forms in exact fractions, each value rounded once.
Probabilities: closed forms to rounding. Tries: **random**, from NumPy's PCG64 with a stored seed.

### Formulas
| Module | Formulas |
|---|---|
| Regression | `r = Sxy/√(Sxx Syy)`; `y = ax + b` with `a = Sxy/Sxx`; `x = cy + d` with `c = Sxy/Syy`; r² = ac |
| Binomial | `P(X = k) = C(n, k) pᵏ (1 − p)ⁿ⁻ᵏ`; mean np, variance np(1 − p) |
| Normal | `z = (x − μ)/σ`; the chance of a range as a difference of tails on the side where it lies |
| Band | central 95% of Binomial(tries, P)/tries, for each number of tries **separately**: a whole run can leave it now and then |

### Tested
- **Hand-worked**: r = 151/√(42 × 830) and both lines; (210 + 252 + 210)/1024.
- **Published**: Anscombe's four sets (y = 3.00 + 0.500x, r = 0.816); 68.27, 95.45 and 99.73%; z of 90%
  and 97.5%; P(Z > 10) = 7.62 × 10⁻²⁴.
- **Independent methods**: 300 random data sets against `numpy.linalg.lstsq` and Python's `statistics`;
  500 other lines, none better; binomial chances against exact fractions from `math.comb` (n up to 1000,
  1e-11 relative, SciPy's own error there); normal chances against `scipy.integrate.quad`.
- **Empirical**: over 1000 seeds the 95% band holds at least 92.7% of the time (0.95 less 3.3 standard
  errors); the band halves when the tries are multiplied by four, to 5%.
- **The checks can fail**: a sampler with p + 0.03, or a normal shifted by 0.05 and stretched by 5%, is caught.
- **Refusals** say what to change: lists of different length, every x the same, predicting x from a level
  y, more successes than trials, a range that runs backwards.

### Per-run checks
| Module | Checks |
|---|---|
| Regression | `misses_cancel`, `misses_unrelated` (true only for the best line); `r_from_floats` |
| Distributions | `two_ways`; `mean_np` or `inverse`; **statistical**, each with a false-alarm rate of about 10⁻⁶: `all_successes`, or `average` and `squares`; `hits` |

`two_ways` compares to 10⁻¹² of 1, so it says nothing about the digits of a far tail; the tests cover those.

### What the pages say in words
"Well", "roughly", "loosely" and "hardly" are a rule of thumb for |r| (0.9, 0.6, 0.3), and the page says
so. "Luck starts to even out" means ten hits and ten misses expected, also a rule of thumb. "Four times
as many tries" for half the gap is the large-number limit, and is said only from that point on.

### Known limitations
Straight lines only; no test of whether r could be chance (the Quant Lab's correlation page has one); a
fixed chance p and independent trials; a real quantity such as height is only roughly normal. The syllabus
references come from secondary sources, not the official guide.

## IB Foundations, third set: travelling waves, interference, monetary policy, conditional probability

Models `physics.foundations.{waves,interference}`, `economy.foundations.monetary_policy` and
`quant.foundations.probability`, all v1.0.0. Code: `backend/src/simforge/foundations/<lab>/<module>/`.
Tests: `backend/tests/foundations/physics/test_waves_interference.py`, `economy/test_monetary_policy.py`,
`quant/test_probability.py`, the cases in `test_registry.py` and `test_golden_digests.py`; page text in
`frontend/src/lib/foundations/kit/kit.test.ts`.

**Status of the claims.** Closed forms of ideal school models, right to rounding. `s = λD/d` is a
**small-angle approximation** and is labelled so beside the exact places. The curves and reactions in
monetary policy are made up: they show directions, not any real economy.

### Formulas
| Module | Formulas |
|---|---|
| Waves | `v = fλ`; `y = A sin 2π(t/T − x/λ)`; phase difference `360° × x/λ`, folded into 0 to 180° |
| Interference | `Δ = 2xd/(r₁ + r₂)`, which is `r₂ − r₁` without its cancellation; places of a chosen Δ from the hyperbola `x²/a² − D²/((d/2)² − a²) = 1`, `a = Δ/2`; intensity `cos²(πΔ/λ) × (sin β/β)²`, `β = πb sin θ/λ`, relative to the middle |
| Monetary policy | `i = i₀ − ΔM/m`, not below 0; `ΔC + ΔI = (i₀ − i)(c + k) × confidence`; then the AD-AS engine; real rate `i − expected inflation` |
| Probability | `P(A∣B) = P(A ∩ B)/P(B)` in exact fractions of the typed decimals, rounded once |

### Tested
- **Hand-worked defaults**: λ = 0.5 m and 1.5 wavelengths; fringes 5.064 mm apart; speakers quiet at
  0.547 m; output 935 to 960, price level 87 to 92, gap closed at 2.4%; 0.009/0.0981 = 9.17%.
- **Independent references**: strong and weak places against SciPy root finding on the two distances;
  the path difference against 50-digit arithmetic; wide slits against adding up many small sources;
  conditional chances against counting every outcome of two dice, and against a simulation (statistical).
- **Random cases** for each module, every accepted one passing its per-run checks. In random economies a
  cut never lowers output, and the rate said to close the gap does close it.
- **Limits of the formula**: `s = λD/d` is right to 1 part in 100,000 for the laser's first bright fringe,
  while the speakers' third loud place lies more than 50% further out than it says; a test holds both.
- **Refusals** say what to change: a point too far away to draw, slits wider than their gap, more money
  removed than there is, shares above 1, a clue that can never happen.

### Per-run checks
| Module | Checks |
|---|---|
| Waves | `copy` (the point repeats the source later), `moves_on` (by speed × time) |
| Interference | `paths`, `arrows` (two waves added as arrows), `fringe_…` (each place put back into the path lengths) |
| Monetary policy | the AD-AS checks; `closes_gap`; `money_market` when the bank changes the supply of money |
| Probability | `all_branches`, `after_clue`, `odds` (Bayes by odds) |

### Known limitations
A sine wave that never fades; two equal, coherent sources; the one-slit factor is the far-field
(Fraunhofer) formula, so it needs a screen far away compared with `b²/λ`; no exchange-rate channel and no
delay in monetary policy; chances taken as exactly known. The syllabus references come from secondary
sources, not the official guides.

## IB Foundations: additions to the first pages (P1, P3, P9, E1-E3, E8, Q1)

No number that a released model gave before has changed, so the versions stay at 1.0.0 and older saved runs
can still be run again. The responses of E3, E8 and Q1 gained fields and edited text, so an older run of
those replays as "within tolerance", not "identical", and their golden digests were pinned again.

### New calculations
| Model | Added | Formulas |
|---|---|---|
| `economy.foundations.intervention` | `percentage_tax` | `Pp = (a − c)/(b(1 + r) + d)`, `Pc = (1 + r)Pp`, `t = rPp` |
| | `minimum_wage` | hired `Qd(W)`; without a job `Qs(W) − Qd(W)`; nobody buys the surplus |
| `economy.foundations.inequality` | `bands` | 0 up to A, t up to B, t₂ above; average = tax/income, marginal = the band's rate |
| `quant.foundations.descriptive` | `grouped` | `Σ f·m/n`; quartiles read from the straight-line cumulative graph |

### Tested
- **Hand-worked**: a 100% tax (6, 12, 400 sold, loss 600); a wage of 10 (500 hired of 800, loss 150); bands
  giving 11 of 45 and G = 0.2592; the ten test scores in classes of 5.
- **Independent methods**: 300 random runs of each policy against closed forms in exact fractions, with
  welfare as value minus cost; the loss against `scipy.integrate.quad`; 150 random band systems against
  fractions, with the Gini by mean differences; 200 data sets against `numpy.histogram` and `numpy.interp`.
- **Refusals**: a tax that leaves sellers at or below the price where supply starts; a wage nobody would pay;
  a higher rate below the main one; a class width needing more than 100 classes.

### Per-run checks
`same_as_fixed_tax`: a fixed tax of the same amount per unit, solved separately, gives the same prices.
`gini_after_mean_difference` and `income_conserved` for bands, which have no closed form for the Gini.
`grouped_mean`: the mean from the table is within half a class width of the mean (a theorem).

### Pictures
Drawn in the browser from the run's own numbers; nothing in them is stored.
- **Trolley**: the s, v and a of the graphs.
- **Collision in a plane**: straight lines at u and v. The discs' size is chosen for the drawing. The direction
  of contact is the direction of the impulse, which assumes smooth round bodies; tested never to overlap when
  the numbers allow it, and the page says so when they do not.
- **Field lines and equipotentials**: found numerically (midpoint steps; linear interpolation on a grid), so
  **approximate**. Tested against finite differences of V, for right angles between the two, and against the
  hand position where masses 4 and 1 cancel.

### Known limitations
One minimum wage in one competitive job market (no monopsony), jobs going to the workers who ask least; three
tax bands; classes of equal width only. The Maths syllabus references come from secondary sources.

## `quant.dataset_profile` v1.0.0: CSV import and descriptive profile

### What it computes, and what it does not
A description of the rows in one file: shape, column types, missing and invalid values,
exact duplicate rows, and descriptive statistics. **No statistic is an estimate for a wider
population, a test or a prediction**; the page and the assumptions say so. Counts are exact.
Means, standard deviations and quartiles are computed in double precision and are correct to
rounding, not exact.

### Definitions
| Quantity | Definition |
|---|---|
| Missing cell | Empty after trimming spaces, or exactly (case-sensitive) one of the markers; default `N/A, NA, NaN, None, null` |
| Number | `[+-]?(digits[.[digits]]|.digits)([eE][+-]?digits)?` with ASCII digits, finite in double precision. Not `1,000`, `inf`, `nan`, `1_000`, `1e999` |
| Leading-zero number (`007`) | Not numeric unless the user overrides the column |
| Date | ISO 8601 `YYYY-MM-DD[(T| )HH:MM[:SS[.ffffff]]]` that exists on the calendar; `01/02/2024` is flagged ambiguous and stays text |
| Column type | `empty` (all missing), `numeric`/`date` (every non-missing value is one), otherwise `categorical` with counts of each kind; **mixed** if its values come from at least two of: number-like, date, other text |
| Invalid | A non-missing value that does not fit an *overridden* type; excluded from statistics, never converted |
| Duplicate row | Identical, character for character, to an earlier row; counted, not removed |
| Date summary | Earliest and latest shown as written in the file; "distinct" counts moments in time (`2024-01-01` and `2024-01-01 00:00` count once) |
| Mean, SD | `(1/n) Σx`; `sqrt(Σ(x − mean)² / (n − 1))`, defined for n ≥ 2; exactly 0 when all values are identical (computing it would leave a rounding residue such as 1.7e-17 for three `0.1`s) |
| Quartiles | Hyndman-Fan type 7 (linear interpolation; NumPy default, R default, `QUARTILE.INC`) |
| Histogram | `min(50, ⌈log₂ n⌉ + 1)` equal-width bins (Sturges); last bin includes the maximum |
| Percentages | Of all rows |

### Numerical-analysis issues handled
- **Overflow in sums and squares.** Values are scaled by `2^−e` with `2^e ≥ max|x|` before
  summing. Multiplying by a power of two is exact in binary floating point, so the scaling adds
  no rounding (apart from values more than ~1e300 times smaller than the largest, which become
  subnormal). The first version divided by `max|x|` instead and turned an exact mean of 37125
  into 37124.99999999999; a test now guards this.
- **Results that are not representable.** The true SD of `[−1.7e308, 1.7e308]` is ≈ 2.4e308,
  beyond double precision. It is reported as `null` with a note, never as infinity.
- **Interpolation between extremes.** `a + g(b − a)` overflows for `a = −max, b = max`; the
  quantile uses `(1 − g)a + gb` and clamps to `[a, b]`, which only removes a rounding step,
  because the exact value lies in that interval. The mean is clamped to `[min, max]` likewise.
- **A range of a few rounding steps** (2026-12-10). For values such as 1 and 1.0000000000000002
  (one step of 2⁻⁵² apart), Sturges' k equal-width edges cannot all be distinct doubles: NumPy
  refused, which gave a 500. The histogram now uses the largest k′ ≤ k whose edges are strictly
  increasing (k′ = 1 always works when min < max) and adds a note. Tested on one, four and
  subnormal steps (`test_statistics.py`) and through HTTP (`test_quant_api.py`).

### What is tested (`backend/tests/quant/`, `tests/api/test_quant_api.py`; 226 tests)
| Check | Kind |
|---|---|
| Mean and SD against `statistics.fmean` / `statistics.stdev` (exact rational arithmetic), quartiles against `statistics.quantiles(method="inclusive")` (type 7), on 20 seeded random samples over 12 orders of magnitude; quantiles against `numpy.quantile(method="linear")` for n = 1-11 | Independent reference |
| Hand-worked examples: `2,4,4,4,5,5,7,9`; `1..7` shows type 7 (Q1 = 2.5) differs from the "median of each half" rule (Q1 = 2); histogram edges and counts for 0..10 | Hand-derived |
| Both bundled samples, every count and statistic derived by hand from the CSV text | Hand-derived (known answers) |
| An upload with a bundled sample's exact bytes is reported as that sample and replays "identical" without the file; a sample run replayed with its file supplied is "identical" (2026-12-10) | Replay contract |
| Extremes: `[1e308]*3`, `[max, max]`, `[−1.7e308, 1.7e308]` (SD `null`), subnormal values, all zeros, one value, constant columns of non-binary values (SD exactly 0) | Overflow and edge cases |
| 39 cell classifications (numbers, leading zeros, non-finite, ISO and impossible dates, ambiguous dates, Arabic-Indic digits, `1_000`, `inf`, case-sensitive markers) and 9 column inferences | Type rules |
| Overrides: numeric on a mixed column (invalid counted with row numbers), date on a numeric column (no statistics), categorical (all valid); missing + invalid + valid = rows | Override rules |
| Parsing: empty, whitespace-only, header-only, UTF-16, invalid UTF-8, NUL bytes, BOM, duplicate or blank names, inconsistent rows with row and line numbers, unclosed quotes, stray quotes inside unquoted fields (which Python's `csv` module would accept), overlong cells, quoted newlines, blank lines, CRLF, three delimiters, the row, column and size limits at and just over each | Malformed input |
| API: the identity (`input_hash`) changes with any byte or any option and not with equivalent options; a sample and an identical upload share it; 13 malformed requests give 422 (bad base64, path-like sample ids, unknown fields, a file name, out-of-range or duplicate overrides, marker limits); a 2 MiB request is accepted, 2 MiB + 1 byte is rejected even though its base64 fits the schema | Contract |
| Body limit: exactly at the limit the body is read and one byte over gives 413, for declared and chunked bodies alike; the 413 carries CORS headers; a small chunked body and the Solow, projectile and health endpoints still work | Contract |
| A numeric sentinel (`-999`) as a marker is missing, not averaged; a one-column file with blank lines carries a warning note | Missing values |
| Privacy: a rejected upload is never echoed back in a 422 error, however small (file content and long strings in the echoed input or field location are replaced by a note); nothing is logged unless asked; a saved record contains the hash, size, options and counts, and no column name, cell value or encoded content (the options do hold any markers the user typed) | Data handling |

### Per-run checks shown in the app
Exact identities, each a count that must be 0: columns where missing + invalid + valid ≠ rows,
numeric columns whose histogram does not hold every valid value, categorical columns whose
listed counts plus "other" do not add up, and distinct + duplicate ≠ rows. Information only:
the number of mixed columns and of invalid values. They check the bookkeeping of one profile,
not whether the data are correct.

### Observed (2026-10-16; Python 3.12.3, NumPy 2.5.4)
A 2.04 MB upload with 40,000 rows and 5 columns (200,000 cells) was profiled in about 0.4 s
through the API in-process, with a response of about 9 KB. The end-to-end test uploads 1.9 MiB
(38,000 rows) through the Next.js proxy successfully.

### Limitations
- UTF-8 only, one header row, a delimiter chosen by the user (not guessed), at most 2 MiB,
  50,000 rows and 100 columns.
- Dates: ISO 8601 only, without time zones; dd/mm vs mm/dd cannot be resolved from a file and
  stays text. There is no date-format override yet.
- Numbers with thousands separators or decimal commas stay text; no locale handling. The column
  gets a note that says so and how to write them (`test_inference.py`); nothing is converted.
- Values are stored as doubles: integers above 2^53 ≈ 9.0e15 are rounded (9007199254740993
  becomes 9007199254740992), and magnitudes below ~5e-324 become 0. Long identifiers should
  stay categorical (they do when they have leading zeros; otherwise override them).
- In a one-column file a blank line is indistinguishable from an empty value. Blank lines are
  skipped and counted, and the column gets a note saying they may be missing values.
- Missing-value markers are a global list, not per column; marker matching is exact.
- No cleaning: nothing is changed or removed. Replayable cleaning recipes are Phase 5.
- The SHA-256 identifies bytes; it says nothing about how the data were collected or whether
  they are accurate.
- Multi-user isolation is not claimed: there is no authentication, and the experiment log
  (when used) is visible to everyone on the deployment. The server stores no dataset.

## `quant.data.clean` v1.0.0: cleaning recipes (roadmap 5.1)

### What it computes, and what it does not
Applies an ordered recipe of named steps (keep, drop or rename columns; set a type; drop or
fill missing values; carry the last value forward; keep rows in a range or by category; drop
duplicates; sort) to the 1.3 text table of the original file, logs rows before and after and
cells changed for every step, and profiles the cleaned table with `quant.dataset_profile`'s own
description (`describe_table`). **Every count is exact.** Nothing is estimated: the statistics
of the cleaned table are those of 1.3, with the same labels. Cells keep their exact text; what
a cell is follows 1.3's rules, never pandas' type guessing (pandas holds `object` columns of
Python `str`, asserted after every step).

### Definitions that matter for later steps
| Rule | Definition |
|---|---|
| Fill | Missing cells (not invalid ones) get the value, which must be valid for the column's type |
| Forward fill | Only while an ascending sort by a date column is in force; rows without a valid date are never filled; an invalid cell is never copied, and the gaps straight after one stay missing (its true value is unknown); carried values add zero changes (lower volatility, higher autocorrelation) |
| Range | Inclusive; numbers as doubles; dates as whole microseconds from 1.3's parser; a date-only maximum covers that whole day (9999-12-31 included); bounds must be 1.3 dates (time zones refused) |
| Sort | Stable in both directions; missing and invalid last, in their previous order |
| Types | Set by `set_type` (or 1.3 overrides) or re-inferred on the remaining rows, with the change logged |

### What is tested (`backend/tests/quant/data/`, `tests/api/test_quant_clean_api.py`)
| Check | Kind |
|---|---|
| Every operation on a hand-built table of 3-8 rows, the expected table written out by hand, plus a refusal per operation (unknown column, wrong-type fill, forward fill without a date sort, min > max, a time-zone bound) | Hand-derived |
| The cleaned profile equals `quant.dataset_profile` on the hand-cleaned CSV bytes (with `set_type` passed as overrides); an empty recipe gives the profile exactly | Independent path (1.3 parser) |
| Ties keep order ascending and descending; `2024-01-01` and `2024-01-01T00:00` tie; a date-only maximum keeps 15:00 that day; the last calendar day | Hand-derived |
| Every cell is a `str` after every step; unfilled markers keep their text | Invariant |
| Replay gives an identical output digest; dropping duplicates or missing rows twice changes nothing | Determinism only |
| 422 naming the step for a missing column, an unknown op, a non-finite bound, 31 steps; a recipe over 32 KiB is a 422 naming the limit, and a 2 MiB file with a maximal escaped recipe is never a 413 | Contract |
| A saved run's database row holds the recipe's SHA-256 and length and no column name or value; replay needs the recipe, refuses a different one (SHA-256) and is identical with the same one | Data handling |
| A recipe that keeps no rows is profiled (0 %), not a 500 (review fix, 2026-12-10) | Edge case |

### Per-run checks
Rows in minus each step's drops equals rows out; no duplicate left when duplicates were
dropped and later steps only filter, sort, rename or retype; nothing missing where
`drop_missing` dropped it and later steps only filter or sort; then 1.3's checks on the
cleaned table. All exact identities.

### Measured cost (2026-12-10, cloud CPU)
The worst accepted requests (a 2 MiB file of 49,000 × 20 or 10,000 × 100 cells with 30 sorts,
fills and filters) took 1.2-1.9 s: each distinct cell text is classified once and kinds are
permuted with the rows. The file limit bounds the work, so no separate work budget is charged.
Observed, not a guarantee for other machines.

## `quant.data.explore` v1.0.0: exploration (roadmap 5.2)

### What it computes, and what it does not
For up to 8 numeric columns of the 5.1 cleaned table: 1.3's numeric summary (the same code),
the lag-1 autocorrelation r₁ = Σ(xₜ − m)(xₜ₊₁ − m) / Σ(xₜ − m)² (NIST StRD's definition, the
biased estimator), a scatter-matrix subset and, with a date column, time plots with gaps. It
estimates nothing and tests nothing. Conventions, all stated on the page:
| Rule | Definition |
|---|---|
| Order for r₁ | Time order (stable sort by the date column; rows without a valid date left out, so r₁'s mean can differ from the summary's) when a date column is chosen, else table order |
| Missing values in r₁ | Numerator: adjacent pairs where both are valid; denominator: all valid values; null with < 3 valid values, no pair, or zero variance |
| Centring | m from 1.3's `numeric_stats`, then corrected by the mean of the deviations (corrected two-pass); sums by `math.fsum`; inputs scaled by a power of two against overflow |
| Drawn subset | n complete rows (every chosen column valid): every k-th, k = ⌈n / 5,000⌉ (time plots: all dated rows, 10,000); no random draw; statistics use every row |
| Gap | An interval > 1.5 × the median interval between consecutive distinct timestamps (a heuristic); repeated timestamps counted; at most 100 listed |

### What is tested (`backend/tests/quant/data/test_explore.py`, `tests/api/test_quant_explore_api.py`)
| Check | Kind |
|---|---|
| NIST StRD univariate (PiDigits, Lottery, Lew, Mavro, Michelso, NumAcc1-4), certified values read from the files: for mean, s and r₁ the code's LRE ≥ min(13, C − 0.5), C the LRE of exact `Fraction` arithmetic on the same doubles (the ceiling set by reading decimals as doubles); and ≥ 13 digits against that exact computation | Independent reference |
| r₁ of 1, 2, 3, 4 = 0.25 and of 1, −1, 1, −1 = −0.75; with a missing value; null cases; a permutation keeps m and s and changes r₁ (1, 3, 2, 4 → −0.35); time order with a tie and a missing date | Hand-derived |
| The subset at 5,001 and 5,000 complete rows with incomplete rows interleaved, and at 10,002 rows through the model | Hand-derived |
| Gaps on a daily series with a missing week; capped list with the full count (149); one timestamp gives no gap | Hand-derived |
| A five-row file through the API, every number by hand (both orders, the gap, the left-out row) | Hand-derived |
| 422 for a non-numeric column, a non-date time column, a repeated column, 9 columns, an unknown name, a table with no numeric column | Contract |
| A saved run's database row holds no column name; replay with the file and recipe is identical; a sample replays without anything | Data handling, determinism |

Measured LRE (code / exact on the same doubles), 2026-12-10:
| File | n | mean | s | r₁ |
|---|---|---|---|---|
| PiDigits | 5,000 | 16.0 / 16.0 | 15.2 / 15.2 | 14.9 / 15.3 |
| Lottery | 218 | 15.2 / 15.2 | 15.9 / 15.5 | 15.0 / 15.0 |
| Lew | 200 | 16.0 / 16.0 | 15.4 / 15.4 | 14.8 / 14.8 |
| Mavro | 50 | 16.0 / 16.0 | 13.1 / 13.1 | 13.9 / 13.9 |
| Michelso | 100 | 16.0 / 16.0 | 13.8 / 13.8 | 13.4 / 13.4 |
| NumAcc1 | 3 | 16.0 / 16.0 | 16.0 / 16.0 | 16.0 / 16.0 |
| NumAcc2 | 1,001 | 16.0 / 16.0 | 15.7 / 15.7 | 16.0 / 16.0 |
| NumAcc3 | 1,001 | 16.0 / 16.0 | 9.5 / 9.5 | 12.2 / 12.2 |
| NumAcc4 | 1,001 | 16.0 / 16.0 | 8.3 / 8.3 | 11.0 / 11.0 |

NumAcc3-4's s and r₁ are limited by the input, not the method: their decimals (values near 1e6
and 1e7 apart by 0.1) are not exact doubles, and exact arithmetic on those doubles reaches the
same LRE. Without the corrected centring r₁ on NumAcc4 agreed with the exact value to only 11
digits (found while building; fixed, not loosened).

### Per-run checks
The drawn rows equal the every-k-th rule (exact); each pair's complete count ≤ either column's
valid count; with a date column, dated rows + left-out rows = rows. All exact identities.

### Measured cost (2026-12-10, cloud CPU)
A 2 MiB file of 27,292 rows × 8 numeric columns and a date column took 0.97 s and returned
1.09 MB (time plots thinned to every 3rd row). The largest response found is just under the
10,000-row time-plot cap, where every row is drawn: 10,000 rows × 8 columns of full-precision
doubles (about 23 characters each in JSON) returned 2.92 MB in 0.60 s. Observed, not a
guarantee for other machines; the response is bounded by the caps (5,000 scatter and 10,000
time points per column, 100 gaps), not by the file size.

## `quant.stats.correlation` v1.0.0: correlation with p-values and intervals (roadmap 5.3)

### What it computes, and what it does not
For 2-8 numeric columns of the 5.1 cleaned table (empty = the first 8 numeric), every pair
a < b: Pearson's r and Spearman's r_s over the pair's complete rows (pairwise deletion, n per
pair), a two-sided p-value for "no correlation" and an interval at 90, 95 or 99 %. It does not
correct for many tests (the number of pairs and the expected false positives are stated), does
not check normality or independence, and says nothing about causation.
| Quantity | Definition | Label |
|---|---|---|
| r | Sxy / (√Sxx · √Syy); per pair, inputs scaled by a power of two, centred twice (corrected two-pass), sums by `math.fsum`; any \|r\| within 4ε of 1 (either side) is reported as ±1 and counted as clipped, so a perfect line that rounds 1 ulp short gets the perfect-fit rules; an excess over 4ε is also set to ±1 and fails a check | Computed |
| r_s | r of average ranks (`scipy.stats.rankdata`) | Computed |
| p (Pearson) | t = r√((n − 2)/((1 − r)(1 + r))) on n − 2 df, two-sided | Exact if the pair is bivariate normal (not checked) |
| p (Spearman) | n ≤ 9 without ties: share of the n! orderings with \|r_s\| at least the observed (cached Σd² distribution); otherwise the t formula | Exact (permutation) / approximate |
| Interval | tanh(atanh r ± z·√(v/(n − 3))), v = 1 (Fisher) for r, v = 1 + r_s²/2 (Bonett and Wright, 2000) for r_s | Approximate |
| Edge cases | n < 3: no p; n < 4: no interval; \|r\| = 1: interval [r, r], no p; a constant pair: r null; p below 1e-300 shown as a bound (`p_below`) | Stated rules |

### What is tested (`backend/tests/quant/stats/test_correlation.py`, `tests/api/test_quant_correlation_api.py`)
| Check | Kind |
|---|---|
| NIST StRD Norris (a straight-line fit with an intercept, so r² = R² exactly): r² against the certified R² by LRE ≥ min(13, C − 0.5), and 1 − r² against 1 − R² by LRE ≥ min(9, C₁ − 1), C and C₁ the LREs of exact `Fraction` arithmetic on the same doubles; r² against that exact computation to 13 digits for Norris and Pontius | Independent reference |
| Offset data near 10⁷ apart by 0.1 to 13 digits against exact arithmetic; subnormal and near-overflow inputs keep r exactly | Independent reference |
| Perfect lines → ±1, including a line whose rounded y values give r one rounding short of 1 (reported as 1, clipped, no t p-value); the rounding check fails at 5ε and passes at 4ε; y = x² on x = −2..2 → 0 exactly; a constant column → null; r(ax + b, cy + d) = sign(ac)·r; r_s unchanged under y → eʸ | Hand-derived, identity |
| Average ranks and r_s with ties by hand; all-tied → null | Hand-derived |
| Spearman's exact p against an independent `itertools` enumeration (n = 5, all 120 orderings); the t approximation within 0.03 of the exact null at n = 7 (largest gap 0.0273) | Independent enumeration |
| Pearson's p against the exact null density of r, (1 − r²)^((n−4)/2)/B(½, (n−2)/2), integrated numerically (n = 4, 10), and against the closed-form t CDF for 2 df | Independent reference |
| Fisher interval at r = 0.5, n = 28: [0.156028, 0.735818] | Hand-derived |
| A five-row file through the API, every number by hand (r = 0.9, r_s = 0.8, n = 4, the Fisher bounds) | Hand-derived |
| 422 for 1 or 9 columns, a repeated, unknown or non-numeric column, confidence 0.9500001 | Contract |
| A saved run's database row holds no column name; replay and recompute with the file and recipe are identical | Data handling, determinism |

Measured (2026-12-10): Norris r² LRE 15.1 against the certified value (ceiling 15.5) and 15.3
against exact arithmetic; 1 − r² LRE 9.9 (ceiling 10.4: R² = 0.99999 hides digits in 1 − R²).

### Per-run checks
`coefficients_within_rounding`: no |r| or |r_s| beyond 1 + 4ε before clipping (clip count shown);
`intervals_contain_estimates`: every interval contains its estimate and lies in [−1, 1]. Exact
identities, with the 4ε allowance justified by the four roundings in Sxy/(√Sxx·√Syy).

### Measured cost (2026-12-10, cloud CPU)
The worst request (50,000 rows, 8 columns, 28 pairs) took 1.62 s (plan limit 2 s). Observed,
not a guarantee for other machines.

## `quant.stats.correlation.coverage` v1.1.0: interval coverage by simulation (roadmap 5.3)

### What it computes, and what it does not
Seeded (PCG64) simulation: `replications` samples of n pairs with true correlation ρ, either
bivariate normal or bivariate t with 3 df (one shared χ²₃ draw per observation); for each sample
the 5.3 intervals; the share that contain the target. Targets: ρ for Pearson,
(6/π) asin(ρ/2) for Spearman under normality (no closed form under t₃, so Spearman is not
counted there). Draws are made in chunks of at most 10⁶ values; work is capped at 20,000,000
units (`WorkBudget`). Two yardsticks: the **exact coverage** of Fisher's interval for normal
data, by integrating Hotelling's (1953) density of r in log space (`gammaln`, `hyp2f1`); and the
**99.9 % band** of a binomial count for a method with exactly that coverage (`binom.ppf` at
0.0005 and 0.9995). Samples with r_s = ±1 have a one-point interval and count as misses (shown).

### What is tested (`backend/tests/quant/stats/test_coverage.py`, `tests/api/test_quant_correlation_api.py`)
| Check | Kind |
|---|---|
| Hotelling's density integrates to 1 (to 1e-9; n = 4, 10, 50, 300; ρ = 0, 0.5, 0.9, −0.7); at ρ = 0 it equals the closed form r² ~ Beta(½, (n − 2)/2); its mean matches a 200,000-draw simulation at (n, ρ) = (4, 0.5), (10, 0.9), (50, −0.5) | Independent reference |
| Exact coverage at ρ = 0 equals the Beta CDF of r² at tanh²(z/√(n − 3)) (n = 4, 10, 50; 90, 95, 99 %), to 1e-9 | Independent reference (closed form) |
| Exact 95 % coverage at n = 10: 0.94892, 0.94961, 0.95146 at ρ = 0, 0.5, 0.9 (computed at planning time by a script outside the repository; the ρ = 0 value is confirmed by the Beta law above); finite at large n | Planning-time values |
| The binomial band by hand | Hand-derived |
| Simulated Pearson coverage (normal, 20,000 replications, fixed seeds) inside the 99.9 % band of the exact coverage | Statistical (seeded) |
| Spearman's sample mean against Moran's (1948) E[r_s] = 6/(π(n + 1))·[asin ρ + (n − 2) asin(ρ/2)] at n = 50, within 4 standard errors | Statistical (seeded) |
| Under t₃ the shared-χ² construction keeps the correlation ρ: the mean r of 200 samples of n = 1,000 within 4 s.e. of ρ (the plan's single 10⁶-draw check was replaced by this) | Statistical (seeded) |
| The same seed gives the same answer; 422s for \|ρ\| > 0.99, non-finite ρ, n < 4 or > 1,000, replications or seed out of range, a non-integer n, an unknown scenario; a coverage run replays without any file | Contract, determinism |

Observed (2026-12-10, labelled, not derived): under t₃ the Pearson coverage falls as n grows
(0.510 at n = 1,000 with ρ = 0.5, seed 12345 and 20,000 replications: 10,202 hits, 95 % nominal), because heavy tails inflate the spread of r while the
interval narrows.

### Per-run checks
`counts_bounded`: hits ≤ replications (exact). `pearson_matches_exact` (normal data only): the
Pearson count inside the 99.9 % band of the exact coverage. A statistical test, informational
(`passed` is null): by design it misses about 1 run in 1,000 when everything is right.

### Measured cost (2026-12-10, cloud CPU)
The worst request (n = 1,000, 20,000 replications) took 4.41 s with normal data and 1.44 s
under t₃ (no Spearman), peak memory about 194 MB. Observed, not a guarantee for other machines.

## `quant.stats.ols` v1.0.0: linear regression with classical and robust errors (roadmap 5.4)

### What it computes, and what it does not
Least squares of one numeric response on 1-10 numeric predictors of the 5.1 cleaned table, with
an intercept unless switched off, over the rows complete in all of them (listwise; the number
left out is shown). Per coefficient: estimate, classical SE, t, two-sided p and interval at 90,
95 or 99 %, and the chosen HC SEs (default HC3) with their t, p and interval. Fit: n used, df,
R² (centred, or uncentred without an intercept, labelled), adjusted R², F with its p, s, the
condition number κ of the column-scaled design. Diagnostics: residuals against fitted values and
a normal Q-Q plot (every k-th row by fitted value when n > 5,000, the last row always kept),
the 10 largest Cook's distances with their file rows, the count of leverages above 2p/n,
Breusch-Pagan, Jarque-Bera, and Durbin-Watson when a date column is named. It does not check
linearity, independence or normality itself, does not correct for many tests, and says nothing
about causation or about x values outside the data.

| Quantity | Definition | Label |
|---|---|---|
| β̂ | Each column of X and y scaled by an exact power of two; pivoted Householder QR (`scipy.linalg.qr`, LAPACK `dgeqp3`); one refinement step on an exactly computed residual (Dekker two-product with Veltkamp splitting, `math.fsum` per row) | Computed |
| Rank | A pivoted \|R_kk\| ≤ max(n, p)·ε·\|R_11\| refuses the request (422) naming the predictor; a constant predictor with an intercept has its own message | Stated rule |
| Classical SE, t, p, interval | s² = RSS/(n − p), diag of (XᵀX)⁻¹ = row sums of squares of M = R⁻¹Qᵀ; Student's t on n − p df | Exact if the classical assumptions hold (not checked) |
| HC0-HC3 | diag of M·diag(ω)·Mᵀ with ω = e², e²/(1 − h), e²/(1 − h)²; HC1 = HC0·√(n/(n − p)); t on n − p df | Asymptotic |
| Robust variance 0 to rounding | When every row that decides a coefficient is fitted exactly (a group of equal responses), its HC variance is 0 and only noise is left. SE, t, p and interval are null (noted) where SE_j ≤ √(Σᵢ m²ⱼᵢuᵢ²/(1 − hᵢ)^k + (8ε)²‖mⱼ‖²Σω), with uᵢ = 8ε(\|yᵢ\| + \|xᵢ\|·\|β̂\|) and k = 0, 1, 2 for HC0, HC2, HC3. An SE inside a band wider by the condition number κ is recomputed from projection rows refined on an exactly computed I − MX, and judged with those. Observed: every exact-zero case caught in 1,500 random group designs and in 1,050 designs with a year, its square or near-collinear predictors (κ up to about 10⁸), with no other coefficient, no real scatter of 10⁻⁹ and none of 800 random designs flagged; above that κ nothing was measured | Stated rule, measured margin |
| Leverage h | row sums of squares of Q; h ≥ 1 − 10⁻⁸ counts as 1, and HC2/HC3 are then null (noted) | Computed |
| R² | 1 − RSS/TSS with an intercept (TSS centred twice, `fsum`); 1 − RSS/Σy² without (uncentred, labelled) | Computed |
| Perfect fit | RSS ≤ (8ε)²·Σy² (uncentred): RSS set to 0; t, p, F, BP, JB null with a note ("exact to rounding"); SEs 0. Decimal inputs on an exact line measured at most 2.2·ε²·Σy² (3,000 random lines, n up to 20,000); a test shows 45 ulps of scatter around 1e8 is reported as data | Stated rule, measured margin |
| Constant response | TSS ≤ (8ε)²·Σy²: R² and adjusted R² null | Stated rule |
| Cook's distance, standardised residuals | rᵢ = eᵢ/(s√(1 − hᵢ)); Dᵢ = rᵢ² hᵢ/(p(1 − hᵢ)) | Computed |
| Breusch-Pagan | Koenker (1981): n·R² of e² on the same predictors with an intercept, χ² on p − 1 df; null without an intercept, at a perfect fit, or when e² has no spread | Asymptotic |
| Jarque-Bera | n/6·(S² + (K − 3)²/4) from biased moments centred on the residual mean, χ² on 2 df; null when m₂ ≤ (8ε)²·mean(e²) | Asymptotic |
| Durbin-Watson | Σ(eₜ − eₜ₋₁)²/Σeₜ² in stable date order; rows without a valid date left out (counted); no p-value | Computed |
| Q-Q positions | Blom: Φ⁻¹((i − 3/8)/(m + 1/4)); rows with leverage 1 left out (counted) | Computed |

### What is tested (`backend/tests/quant/stats/test_ols.py`, `test_ols_diagnostics.py`, `test_ols_model.py`, `tests/api/test_quant_ols_api.py`)
| Check | Kind |
|---|---|
| All 11 NIST StRD linear regression files (Norris, Pontius, NoInt1-2, Filip, Longley, Wampler1-5): coefficients, SEs, s and R² against the certified values by LRE; floors set at planning time from measurement (measured − 1.0, capped by C − 0.5; the 1.0 allows for CPU-dependent LAPACK code paths, which moved Wampler3-5 by 0.6 between machines), a **regression guard**, labelled so | Independent reference |
| The same files against exact least squares in `Fraction` arithmetic on the same doubles (the solver's own error, separated from the input's) | Independent reference |
| The normal equations hold at the solution on every NIST file: max \|Xⱼᵀe\|/(‖Xⱼ‖‖y‖) ≤ 10·ε·κ | Identity |
| x = 1..5, y = 2, 4, 5, 4, 5 by hand: slope 0.6, intercept 2.2, R² 0.6, s, SE(slope), HC0 and HC1 SE(slope); HC2 and HC3 with the same design's hand leverages; t p-value and interval by hand | Hand-derived |
| HC0-HC3 SEs and p, classical SE, F and its p, R², adjusted R², Breusch-Pagan, Jarque-Bera, Durbin-Watson, Cook's distance and standardised residuals against `statsmodels` 0.15 (development-only dependency) | Independent implementation |
| Cook's distance equal to refitting with each row left out | Independent method |
| A group of four equal responses beside one of six: the exact group's HC0-HC3 are null at scales 1, 0.1 and 10^±8, the other group's equal the fractions Σe²/36, ×10/8, ×6/5 and ×36/25; scatter of 2⁻³¹ in the exact group gives its true SE again; the same beside a year column and its square | Hand-derived |
| Edge cases: exact line (perfect, nulls, no errors); constant response; no intercept (uncentred, no F, constant predictor noted); leverage 1 (HC2/HC3 null only); 1 degree of freedom; inputs near 10³⁰⁰ and 10⁻³⁰⁰; a slope beyond the range of a double (x of order 2⁻¹⁰⁷⁰) is null, with no overflow warning; rank refusals naming the predictor | Hand-derived, stated rules |
| Durbin-Watson by hand; Blom positions and the plot subset (count and last row) by hand | Hand-derived |
| Listwise rows and the date order through the model; Wampler1 as a perfect fit with nulls | Hand-derived |
| 422s: unknown, repeated or non-numeric column, the response among the predictors, 11 predictors, a repeated HC type, too few rows, a non-date date column, confidence 0.9500001 | Contract |
| A saved run's database row holds column positions, never names; replay and recompute with the file and recipe are identical | Data handling, determinism |

Measured (2026-12-10), coefficient and SE LRE against the certified values:

| File | κ (scaled X) | Coefficients | SEs | Exact least squares (C) |
|---|---|---|---|---|
| Norris | 2.8 | 14.1 | 13.9 | 14.1 |
| Pontius | 18 | 13.5 | 13.8 | 13.5 |
| NoInt1 | 1 | 14.7 | 15.2 | 14.7 |
| NoInt2 | 1 | 15.3 | 14.8 | 15.4 |
| Filip | 5.2e9 | 7.4 | 7.9 | 7.6 |
| Longley | 4.3e4 | 11.2 | 12.6 | 14.6 |
| Wampler1-2 | 2.2e3 | exact fit (s = 0) | | 16.0 / 13.2 |
| Wampler3 | 2.2e3 | 11.2 | | 16.0 |
| Wampler4 | 2.2e3 | 9.2 | | 16.0 |
| Wampler5 | 2.2e3 | 7.2 | | 16.0 |

Wampler3-5 have large residuals by design; a least-squares solution's sensitivity grows with κ²
times the residual size, so those digits are lost by the problem, not the method. Filip's
inputs, read as doubles, allow only 7.6 digits, and the code reaches 7.4 (7.8 against the exact
solution on the same doubles). Planning-time measurements of QR alone and of QR with refinement
are in `docs/plans/ROADMAP_5_4_PLAN.md`.

### Per-run checks
`normal_equations`: max |Xⱼᵀe|/(‖Xⱼ‖‖y‖) divided by ε·κ, at most 10 (numerical diagnostic,
normalised by ‖y‖ because ‖e‖ can be 0). `leverages_consistent`: leverages in [0, 1] and their
sum within 10⁻⁸ (relative) of p, an identity in real arithmetic.

### Measured cost (2026-12-10, cloud CPU)
The worst request (50,000 rows, 10 predictors, every HC type) took 1.54 s (plan limit 2 s).
Observed, not a guarantee for other machines.

## `quant.stats.ols.coverage` v1.1.0: coverage of regression intervals by simulation (roadmap 5.4)

### What it computes, and what it does not
Seeded (PCG64) simulation: one design of n values x drawn log-normal(0, 0.5) and sorted, then
`replications` samples of y = 1 + 2x + σ(x)·z with z standard normal and σ = 1 ("equal") or
σ = x ("unequal"). For each sample, the slope's classical and HC0-HC3 intervals, and whether each
contains 2. Shown: the hits and coverage per method, the 99.9 % binomial band for a method with
exactly the nominal coverage (as in 5.3), the design's range and largest leverage, and the
slopes' mean and SD. Draws in chunks of at most 10⁶ values; work capped at 20,000,000 units
(`WorkBudget`). One drawn design per seed: other seeds give other designs and counts.

### What is tested (`backend/tests/quant/stats/test_ols_coverage.py`, `tests/api/test_quant_ols_api.py`)
| Check | Kind |
|---|---|
| Every method's hits recounted with `statsmodels` on the same draws (n = 12, 300 samples, both scenarios) | Independent implementation |
| Equal spread: the classical coverage inside the 99.9 % band at n = 6, 30, 300 (20,000 samples, fixed seeds) | Statistical (seeded) |
| Unequal spread at n = 30: the classical coverage below the band | Observed (seeded) |
| HC0 ≤ HC1 and HC0 ≤ HC2 ≤ HC3 hits on 6 seeds | Proved (each weight is at least the one before), tested |
| Same seed, same answer; 422s for n outside 6-1,000, a non-integer n, replications or seed out of range, an unknown scenario; replay without a file | Contract, determinism |

Observed (2026-12-10, seed 12345, 20,000 samples, 95 %, unequal): classical 0.704 and HC3 0.896
at n = 30; classical 0.731 and HC3 0.940 at n = 300. With seed 1 at n = 1,000: classical 0.595,
HC3 0.943.

### Per-run checks
`counts_bounded`: hits ≤ replications (exact). `nested_counts`: HC0 ≤ HC1, HC0 ≤ HC2 ≤ HC3
(exact, by the weights). `classical_matches_nominal` (equal spread only): the classical count
inside the 99.9 % band; informational (`passed` null), since it misses about 1 run in 1,000 by
design.

### Measured cost (2026-12-10, cloud CPU)
The worst request (n = 1,000, 20,000 samples) took 0.74 s (equal) and 0.71 s (unequal), peak
memory about 143 MB. Observed, not a guarantee for other machines.

## `quant.series.analyse` v1.0.0: time-series analysis (roadmap 5.5)

### What it computes, and what it does not
One numeric column of the 5.1 cleaned table in date order (stable sort on a date column) or in
the file's order. A missing value, a row without a valid date or a repeated date is refused
(422 with the count and the first data row); a gap is never bridged, and uneven spacing between
dates is not detected (stated). Then one transform, and on the transformed series (n ≥ 20) the
rolling SD, ACF, PACF, Ljung-Box, ADF and KPSS (n ≥ 50) and, with a period, STL. Plots show every
k-th value (cap 5,000); every statistic uses all of them. It does not choose a period, a model or
a transform for you, and it does not forecast (roadmap 5.6).

| Quantity | Definition | Label |
|---|---|---|
| Transforms | log; xₜ − xₜ₋₁; (xₜ − xₜ₋₁)/xₜ₋₁; log1p of that ratio. log and returns need every x > 0; a non-finite result is a 422 | Computed |
| Constant series | SD (corrected two-pass, power-of-two scaled) ≤ 8ε × the rounding inherited from the levels: max\|x\| (none, difference), max\|x\|/min\|xₜ₋₁\| (returns), max(1, max\|ln x\|) (log). A 422 | Stated rule |
| Rolling SD | Trailing window w (default min(20, n)), divisor w − 1, each window centred on its own mean in two passes; null for the first w − 1; annualised × √a (a ∈ {4, 12, 52, 252}, returns only) | Computed; annualising a stated convention |
| ACF | rₖ = Σ(xₜ − x̄)(xₜ₊ₖ − x̄)/Σ(xₜ − x̄)², the biased form; BLAS dots on scaled, centred values. K = min(⌊10 log₁₀ n⌋, ⌊n/2⌋ − 1) unless chosen (≤ 200) | Computed |
| Bands | ±1.96/√n (white noise); Bartlett 1.96·√((1 + 2Σ_{j<k} rⱼ²)/n) | Approximate |
| PACF | Durbin-Levinson on r; stops (null) where the denominator is ≤ 0 | Computed |
| Ljung-Box | Q = n(n + 2)Σ_{k≤h} rₖ²/(n − k), χ² on h df; h = 10, or 2m with period m, capped at ⌊n/5⌋ and 200 | Asymptotic |
| ADF | statsmodels `adfuller`, AIC lag search up to min(⌈12(n/100)^¼⌉, 24, ⌊n/2⌋ − 1 − n_trend); MacKinnon p-value, shown as "< 0.001" or "> 0.99" where the approximation returns exactly 0 or 1 (a statistic beyond its table) | Asymptotic |
| KPSS | statsmodels `kpss`, automatic bandwidth; p interpolated in the 0.01-0.10 table, outside it a bound | Asymptotic |
| Joint reading | At 5 % from the two p-values (or KPSS's bound): stationary, unit root, conflicting, inconclusive | Stated rule |
| STL | statsmodels `STL`, additive, seasonal window 7, statsmodels' trend and low-pass windows, smoothers evaluated every ⌈window/10⌉ points; period 2 to min(1,000, ⌊n/2⌋) | Computed |

The series is multiplied by an exact power of two before the ACF, rolling SD, ADF, KPSS and STL
(every one is scale-free); the STL parts and the rolling SD are multiplied back. statsmodels'
warnings are recorded under a lock: an interpolation warning is expected, a singular-matrix
warning makes the test "not available" (noted), any other warning is raised again. statsmodels'
and pandas' versions are in the response; statsmodels' is in a saved run's summary.

### What is tested (`backend/tests/quant/series/`, `tests/api/test_quant_series_api.py`)
| Check | Kind |
|---|---|
| r₁ of the 9 NIST StRD univariate files against the certified values (LRE ≥ min(13, the exact value's own LRE − 0.5)) and against exact fractions (LRE ≥ 12.5); within 10⁻¹² of 5.2's r₁ | Independent reference |
| x = 1, 3, 2, 5, 4, 6 by hand in fractions: r₁ = 0.1, r₂ = 12/35, φ₂₂, Q and its χ²(2) p | Hand-derived |
| ACF, PACF (`ldb`) and Ljung-Box against statsmodels (abs 10⁻¹² on r and φ; rel 10⁻⁹ on Q and p), also with an offset of 10³ | Independent implementation |
| AR(1), φ = 0.7, n = 20,000: r₁..r₁₀ within 4 asymptotic SEs of φᵏ; φₖₖ (k ≥ 2) within 4/√n of 0 | Statistical (seeded) |
| Returns of size 10⁻⁶ against exact fractions (simple: ≤ ε relative) and 60-digit logarithms (log: ≤ 4ε) | Independent reference |
| Rolling SD against `statistics.stdev` per window (rel 10⁻¹³) with offsets 0, 10⁶, 10¹²; extremes near 10³⁰⁰ | Independent reference |
| Constant to rounding: an exact line's differences and a geometric series' returns refused; log returns of size 10⁻⁶ and a 2⁻⁴⁰ wobble around 1 are not | Stated rule |
| ADF's statistic at lag 0 equals the slope's t in 5.4's OLS of Δxₜ on xₜ₋₁ (with `c` and `ct`) | Independent method |
| Size (n = 200, 2,000 replications): ADF at lag 0 on random walks, KPSS (`c` on white noise, `ct` on a trend plus noise), Ljung-Box on white noise inside the binomial 99.9 % band around 5 % (3.45-6.65 %) | Statistical (seeded) |
| Power (n = 2,000, 200 replications): ADF ≥ 95 % and KPSS ≤ 12 % on an AR(1) with φ = 0.5; the reverse on a random walk | Statistical (seeded) |
| KPSS bounds outside its table; the four joint-reading cells; a line, an exponential and values near 10¹⁶⁰, 10⁻¹⁶⁰ and subnormal never crash ("not available" with a note where statsmodels cannot run); n = 50-53 both settings | Stated rules |
| Scaling: the same answers for a series times 10¹⁶⁰, 10⁻¹⁶⁰ and 5·10⁻³²⁰ (rel 10⁻⁴: subnormal inputs keep fewer digits) | Invariant |
| STL: a line plus a centred 12-month season recovered within 10⁻¹¹; the parts add up | Independent reference |
| Through the model: date order, the transform's alignment (first time point dropped), defaults, every D1 422 including overflow of the rolling SD and the STL parts, an empty cleaned table; ADF through the model against a direct statsmodels call | Hand-derived, contract |
| A saved run holds column positions and the settings as sent, never names or values; replay with the file and recipe, and of a sample, identical | Data handling, determinism |

Measured (2026-12-10, seeds as in the tests):

| Test | Setting | Rejects at 5 % |
|---|---|---|
| ADF, lag 0 fixed | random walk, n = 200 | 5.25 % |
| KPSS `c` | white noise, n = 200 | 4.7 % |
| KPSS `ct` | trend plus white noise, n = 200 | 4.6 % |
| Ljung-Box, h = 10 | white noise, n = 200 | 6.0 % |
| ADF with AIC lags (the page's ADF) | random walk, n = 50 / 100 / 200, `c` | 8.3 % / 6.6 % / 6.5 % |
| ADF with AIC lags | random walk, n = 50 / 100 / 200, `ct` | 13.2 % / 6.4 % / 4.8 % |
| ADF / KPSS | AR(1) φ = 0.5, n = 2,000 | 100 % / 5.5 % |
| ADF / KPSS | random walk, n = 2,000 | 4 % / 97 % |

At n = 20 the AIC-selected ADF rejected 23.9 % and at n = 30 11.9 % (`c`, measured at plan
review, `docs/plans/ROADMAP_5_5_PLAN.md`). The AIC rows are observed (1,000 replications), not tested; they are why the tests need 50
values and why a note gives the size from 50 to 99.

### Per-run checks
`acf_bounded`: max |rₖ| ≤ 1 + 4ε (Cauchy-Schwarz). `pacf_bounded`: max defined |φₖₖ| ≤ 1 + 4ε.
`rolling_sd_matches`: the last window recomputed with `math.fsum` in two passes, relative
difference ≤ 10⁻¹². `stl_adds_up` (with a period): max |T + S + R − x|/max |x| ≤ 64ε, on the
scaled values. All numerical diagnostics.

### Measured cost (2026-12-10, cloud CPU)
The worst request (50,000 values, period 1,000 with robust STL, window 1,000, 200 lags, `ct`)
took 3.0 s (STL 1.8 s, ADF 0.7 s; plan target 4 s). Observed, not a guarantee for other machines.

## `quant.series.forecast` v1.0.0: forecasting against baselines (roadmap 5.6)

### What it computes, and what it does not
One column of the 5.1 cleaned table, read by 5.5's loader (date order; gaps refused, never
bridged), optionally on the log scale, forecast h steps ahead by up to five methods, each with
80 % and 95 % intervals; then a rolling-origin evaluation that refits every method at up to 200
past origins and scores it against the naive (or seasonal naive) benchmark. It does not choose a
period or a transform, it fits no ARIMA, ETS or GARCH, and a good score is evidence about this
series and period only. No statsmodels at run time: every method is SimForge's own code.

| Quantity | Definition | Label |
|---|---|---|
| Mean | ŷ = ȳ; σ̂² = Σ(y − ȳ)²/(T − 1); SD of the error σ̂√(1 + 1/T) | Approximate (exact with σ known for i.i.d. normal data) |
| Naive | ŷ = y_T; σ̂² = Σ(yₜ − yₜ₋₁)²/(T − 1); SD σ̂√h | Approximate (exact with σ known for a random walk) |
| Seasonal naive | ŷ_{T+j} = y_{T+j−m(k+1)}, k = ⌊(j − 1)/m⌋; σ̂² over the T − m seasonal changes; SD σ̂√(k + 1) | Approximate |
| Drift | ŷ = y_T + j(y_T − y₁)/(T − 1); σ̂² = Σ(dₜ − d̄)²/(T − 2) over the increments; SD σ̂√(j(1 + j/(T − 1))) (FPP3 prints T; T − 1 is the exact variance) | Approximate (variance exact for a random walk with drift) |
| AR(p) | Conditional least squares on rows p+1..T by one unpivoted QR of [1, lags, y]; σ̂² = RSS/(n_eff − p − 1); RSS ≤ (8ε)²Σy² is an exact fit (σ̂ = 0); points by recursion; SD σ̂√(Σ_{j<h} ψⱼ²) (plug-in) | Approximate (estimates taken as known) |
| AR order | AIC = n ln(RSS/n) + 2(k + 1) for k = 1..min(12, ⌊T/10⌋), every order on the same rows from one QR; rank-deficient orders skipped; ties to the smaller order. The reported AICs are of the series divided by a power of two: only differences between orders mean anything | Stated rule |
| AR SEs | 5.4's classical SEs of the same regression | Conditional, asymptotic |
| AR roots | `numpy.roots`; largest \|root\| ≥ 1 − 10⁻⁸ is "not stationary" (a note: intervals grow without bound) | Stated rule |
| Ljung-Box on AR residuals | 5.5's Q with h = 10 (or 2m), capped at ⌊n_eff/5⌋; χ² on h − p df, null if ≤ 0 or σ̂ = 0 | Asymptotic |
| Intervals | point ± z·SD, z = 1.2816 (80 %), 1.9600 (95 %) | Approximate (Student-t would be exact for the baselines with σ̂) |
| Log | every method on ln y; exp of the point (the median of y) and of both ends | Exact mapping of the interval; the point is a median |
| Rolling origin | origins tᵢ = T₀ + ⌊i(T − h − T₀)/(K − 1)⌋, repeats removed; each fit sees y[:t] only | Stated rule |
| MAE, RMSE | over every origin and step, on the original scale | Observed |
| MASE | mean of \|error\|/Q_t, Q_t = the in-sample one-step MAE of naive (seasonal naive with a period) on that training window (Hyndman and Koehler 2006); a window with Q_t ≤ 8ε × its rounding floor is left out (counted) | Observed |
| Worse than benchmark | MASE above the benchmark's, on the same origins; null if either failed anywhere | Observed |

Defaults: horizon min(10, ⌈T/2⌉ − 1); initial window max(⌈T/2⌉, m + 1, 3P₀ + 3). Refused (422)
before any fit: fewer than 20 values, a constant series, log with a value ≤ 0, seasonal naive
without a period, period > ⌊T/2⌋, horizon ≥ T/2, a given AR order with T − p ≤ 2(p + 1) or
collinear lags, an initial window below max(10, m + 1, 3p + 3) or with initial + h > T, and work
above the limit. Every method works on the series scaled by an exact power of two; a value that
overflows (an explosive AR, exp of a huge log) is null with a note, never inf.

### Coverage simulation: `quant.series.forecast.coverage` v1.1.0
Seeded (PCG64). Random walk (σ = 1, y₁ = e₁) or AR(1) (φ = 0.7, c = 0, σ = 1, 100 burn-in);
n 20-1,000, h 1-20, replications 100-20,000, level 0.8 or 0.95; work replications × (n + h + 100)
≤ 20,000,000. Each row counts how often y_{n+h} lands inside the interval.

| Row | Coverage | Label |
|---|---|---|
| Naive, true σ (random walk) | the nominal level | Exact |
| Naive, σ̂ (random walk) | 2F_{t,n−1}(z) − 1: (y_{n+h} − y_n)/(σ̂√h) is Student-t on n − 1 df | Exact |
| Drift, σ̂ (random walk, true drift 0) | 2F_{t,n−2}(z) − 1 | Exact |
| AR(1), true parameters | the nominal level | Exact |
| AR(1), fitted plug-in | none derived | Observed |

Measured (2026-12-11, 20,000 replications, seed 101 (the tests use other seeds), 95 % level, in
%, cut to two decimals; exact value after the slash):

| n, h | naive true σ | naive σ̂ | drift σ̂ | AR(1) true | AR(1) fitted |
|---|---|---|---|---|---|
| 20, 1 | 95.14 / 95.00 | 93.82 / 93.52 | 93.56 / 93.43 | 94.86 / 95.00 | 91.39 (observed) |
| 30, 1 | 94.94 / 95.00 | 93.99 / 94.03 | 93.70 / 94.00 | 94.87 / 95.00 | 92.93 (observed) |
| 30, 5 | 95.00 / 95.00 | 93.77 / 94.03 | 94.11 / 94.00 | 94.90 / 95.00 | 88.92 (observed) |
| 300, 5 | 95.25 / 95.00 | 95.08 / 94.91 | 94.98 / 94.91 | 94.88 / 95.00 | 94.25 (observed) |

The fitted AR(1) interval under-covers most with a short history and a long horizon: it treats
φ̂ as known, and an error in φ̂ grows with h.

### What is tested (`backend/tests/quant/series/test_forecast*.py`, `test_evaluate.py`, `tests/api/test_quant_forecast_api.py`)
| Check | Kind |
|---|---|
| y = 3, 5, 4, 6, 8, m = 2: every baseline's points, σ̂ and SDs in fractions (rel 10⁻¹⁵), seasonal naive beyond two seasons | Hand-derived |
| Drift variance h(1 + h/(T − 1)) by simulation at T = 6 (200,000 replications, 4 SEs) | Statistical (seeded) |
| AR coefficients, forecasts and SEs against statsmodels `AutoReg` (rel 10⁻¹⁰, SEs rescaled by √(n_eff/(n_eff − p − 1))); orders against `ar_select_order` on three seeded series | Independent implementation |
| AR(1): ψ-sum equals σ²(1 − φ²ʰ)/(1 − φ²); ψ-weights equal the impulse response of the recursion | Closed form |
| Ljung-Box on AR residuals against `acorr_ljungbox(model_df=p)` (statistic rel 10⁻⁸, p rel 10⁻⁷) | Independent implementation |
| Origins by hand (7 cases); MASE on y = 1, 3, 2, 4, 3, 5, 4, 6, 5, 7, 6, 8 with three origins = (5/8 + 7/11 + 9/14)/3 | Hand-derived |
| No look-ahead: changing every value from an origin on leaves every forecast made there unchanged, for all five methods, with and without log, AR given and by AIC | Invariant |
| Coverage: true-σ and true-parameter rows inside the 99.9 % binomial band around the nominal level; naive and drift inside the band around their exact values (n = 30, 300; 20,000 replications); the vectorised simulation formulas equal the model's methods (rel 10⁻¹²) | Statistical (seeded), cross-check |
| A straight line (an exact AR(1) fit: σ̂ = 0, width-0 intervals, unit-root note), a flat training window (MASE left out), values near 10³⁰⁰ and 10⁻³⁰⁰ (scale invariance, rel 10⁻⁹), an explosive AR at 10³⁰⁶, a MASE too large to represent, n = 20 | Stated rules |
| Every 422 above; schema bounds; a saved run holds positions and settings as sent, never names or values; replay identical for an upload and the three samples | Contract, data handling |

### Per-run checks
`intervals_nested` (80 % inside 95 %, exact identity), `variance_monotone` (naive, drift and AR
SDs never fall with h, exact identity), `ar_psi_matches` (ψ against the impulse response, relative
≤ 10⁻¹², floor 10⁻³⁰⁰; steps where both overflow are skipped), `evaluation_no_future` (each
origin's training length equals the origin, exact identity).

### Measured cost (2026-12-11, cloud CPU)
Work units Σ n_eff·(columns + 4) over every fit, charged before running from T and the settings
only; limit 150,000,000. About 14-18 ns per unit at T = 50,000. The costliest accepted requests
(50,000 values: 200 origins with AR(1); 70 origins with AIC; AR(24), log, h = 100, period 1,000,
80 origins) took 2.3-2.8 s (target 4 s). Observed, not a guarantee for other machines.

## `quant.backtest.run` v1.0.0: the backtest engine (roadmap 6.1)

### What it computes, and what it does not
One price column of the 5.1 cleaned table, read by 5.5's loader (date order; gaps refused, never
bridged; every price > 0), one rule from a fixed menu, and buy-and-hold over the same span. It
fits nothing and chooses no parameter: the rule's settings are given. It models no market
impact, borrowing fee, cash interest or financing; the risk-free rate is 0. Every metric is a
point estimate from one path (intervals: `quant.backtest.walk_forward`, 6.2).

| Quantity | Definition | Label |
|---|---|---|
| Signals | buy-and-hold +1; MA crossover sign(MA_fast − MA_slow) with a tie band 4·slow·ε·max(P in the slow window); momentum sign(Pₜ − Pₜ₋L) by exact comparison; mean reversion −1 if z ≥ k, +1 if z ≤ −k, z over the window ending at t (SD with n − 1; SD ≤ 8ε·max gives 0); long only maps −1 to 0 | Stated rules |
| Window statistics | each window reduced on its own (blocks of 4,096), on P × 2^k (exact rescaling) | Bit-exact under truncation (tested) |
| Positions | w₀ = 0, wₜ = sₜ₋₁: decided at close t, traded at close t + 1 | Stated rule |
| Span | t = f + 2 .. n − 1, m = n − f − 2 ≥ 30 periods; E = 1 at the close of f + 1 | Stated rule |
| Equity | 1 + Rₜ = (1 − c·τₜ)(1 + gₜ), gₜ = wₜ₋₁(Pₜ/Pₜ₋₁ − 1), τₜ = \|wₜ₋₁ − wₜ₋₂\|; a long factor is the ratio itself | Exact up to rounding |
| Benchmark | buy-and-hold from the close of f + 1: (1 − c)P_{n−1}/P_{f+1} | Closed form |
| Metrics | total E − 1; annual E^{q/m} − 1; volatility SD(R)·√q; Sharpe mean/SD·√q (null if the returns are constant to rounding, SD ≤ 8ε·max\|R\|); drawdown max(1 − E/running peak) from E = 1; turnover Στ·q/m; exposure; hit rate | Point estimates; √q assumes uncorrelated returns (Lo 2002) |
| Break-even cost | c* = Σg/Στ(1 + g), so mean(R) = 0 exactly at c*; statuses no trades, loses before costs, above 500 bps, ruined | Exact identity |
| Periods per year | given, or from the median date gap: 0.5-1.5 days gives 252 if ≥ 95 % weekdays else 365; otherwise round(365.25/median days) | Stated rule (heuristic) |
| Ruin | 1 + gₜ ≤ 0 (a short through a doubling): equity 0 from t, metrics stop at t | Stated rule |

Refused (422): a price ≤ 0 (count and first row), fewer than 30 evaluable periods, no periods per
year without a date column, fast ≥ slow, any bound of the schema (fast 2-999 below slow 3-1,000, lookback 1-1,000, mean-reversion window 5-1,000, k 0.25-5,
costs 0-500 bps, strict numbers), a price that changes more than 10¹²-fold in one period (stated
rule, for all three backtest endpoints: the variance, the kurtosis and the compounded returns
overflow one after another beyond it), and a compounded equity outside the range of a double. A
fuzz of several thousand series with spikes, drops, steps and wild prices gave no 500 and no
failed check (observed, 2026-12-22). A bootstrap resample can overflow where the series does not;
its drawdown is then compounded as logarithms (tested on a path of 10⁴⁴⁰).

### What is tested (`backend/tests/quant/backtest/test_engine.py`, `tests/api/test_quant_backtest_api.py`, `tests/api/test_backtest_limits.py`, `tests/quant/test_samples.py`)
| Check | Kind |
|---|---|
| P = 10, 11, 12, 11, 10, 11, 12, momentum L = 1, long and short, c = 1 %: positions, τ, gross, net and equity 1323/2000 in fractions; trading at the close seen gives 64827/68750 instead | Hand-derived |
| P = 100 … 105 (8 prices), momentum L = 1, long only: c* = 10661/1649545 in fractions, mean(R) = 0 exactly at c*; in floats \|mean(R)\| ≤ 4ε·max(1 + \|g\|) | Hand-derived, rounding bound |
| Benchmark against (1 − c)P_end/P_start within γ(4m + 3) (3 seeds × 4 values of f × 3 costs) | Closed form |
| Truncation: for every t, signals on P[:t + 1] equal the full run's prefix, bit-exact, on 3 random series and the price samples, every rule and direction; a centred moving average fails | Invariant (with a power check) |
| Constant prices (123.456, 0.1, 1/3, 1.7 × 10³⁰⁸): at most one trade; series scaled by 2⁶⁶⁴ and 2⁻⁵⁶⁵: identical signals and returns | Invariant |
| Drawdown against the O(m²) definition (exact); momentum on 1/P is the negation (where 1/P keeps the order); q = 1 equals per period, Sharpe × √q | Brute force, invariants |
| Ruin: a short through an exact doubling ends at the right period with equity 0; long only never ruins | Hand-derived |
| Every 422 above; periods per year 252, 365, 52, 12 and 8,766 (hourly); a saved run holds positions and settings as sent, never names or values; replay identical; per-run checks pass for 3 samples × 4 rules × 2 directions | Contract, data handling |
| Samples: business days; the momentum sample's r₁ + … + r₂₀ above 4 × √(20/n) (noise would not reach it); the mean-reverting log price's AR coefficient 0.97 within 4 standard errors | Fixed files |

### Per-run checks
`no_look_ahead` (5 cuts spread over the span, bit-exact, exact identity), `cost_identity`
(1 + R = (1 − cτ)(1 + g) per period within 4ε(1 + |g|): a consistency check of the bookkeeping,
not independent evidence), `benchmark_closed_form` (relative error ≤ γ(4m + 3)).

### Measured cost (2026-12-11, cloud CPU)
Work units n × (largest window + 1) × 6, limit 300,300,000 = the largest request the schema and
data limits allow (50,000 prices, window 1,000), so the limit documents the worst case rather
than refusing. That request (mean reversion, long and short) took 1.5 s including the upload
(target 4 s); window statistics in blocks keep memory near 32 MB instead of 373 MB. Observed,
not a guarantee for other machines.

## `quant.backtest.walk_forward` v1.0.0: out-of-sample validation and Sharpe intervals (roadmap 6.2)

### What it computes, and what it does not
One rule from 6.1's menu (not buy-and-hold), a grid of its settings (1-20 values per parameter,
sorted and de-duplicated; MA crossover keeps fast < slow pairs; at most 400 settings), and a
split. Each fold ranks every setting by its in-sample Sharpe ratio on the train periods only and
uses the winner on the test periods after them; the test windows join into one out-of-sample
path beside buy-and-hold over the same periods. Plan: `docs/plans/ROADMAP_6_2_PLAN.md`.

| Quantity | Definition | Label |
|---|---|---|
| Common span | S = max first signal + 2 over the grid, the same for every setting | Stated rule |
| Holdout | train the first ⌊ρM⌋ periods (ρ 0.5-0.9), test the rest; both ≥ 20 | Stated rule |
| Walk-forward | test windows of L_test stepping by L_test (the last cut at the end), train the last L_train periods (rolling) or all since S (anchored); windows ≥ 20; ≤ 100 folds | Stated rule |
| Selection | per-period mean/SD of net returns (not cut at an earlier ruin) over the train periods; undefined if constant to rounding or a ruin inside; best wins, ties to the first in lexicographic grid order; all undefined → the first | Stated rule |
| Joined path | w[t − 1] = the winner's w[t − 1] for every test period t; flat before; evaluated by 6.1's engine from f = T₁ − 2, so it starts flat and pays to enter, and a switch at a boundary is a trade | Exact (engine's arithmetic) |
| Lo SE | √((1 + SR²/2)/m) per period, × √q | Asymptotic, i.i.d. returns |
| Mertens SE | √((1 + SR²/2 − γ₃SR + (γ₄ − 3)SR²/4)/m), population skew and raw kurtosis, × √q | Asymptotic, i.i.d. returns |
| Intervals | SR ± 1.959964·SE | Asymptotic |
| Stationary bootstrap | block starts uniform, a new block with probability 1/b at each position (b = 1: i.i.d.), wrap-round; b = smallest integer with b³ ≥ m, capped at m/4; B 200-5,000; one seeded PCG64 stream (starts, then flags, in chunks of 10⁶ values); percentile 2.5 %/97.5 % (linear); resamples constant to rounding left out, no interval above 1 % | Approximate (Sharpe, mean × q); drawdown illustrative, no coverage evidence |
| Ruin of the joined path | metrics stop there; no SE or interval | Stated rule |

Refused (422): every schema bound (strict integers and numbers, list lengths), a split that
leaves fewer than 20 train or test periods or more than 100 folds, a block above m/4, the 6.1
data refusals, and the three work limits below.

### What is tested (`tests/quant/backtest/test_uncertainty.py`, `test_walk_forward.py`, `tests/api/test_quant_backtest_wf_api.py`, `tests/api/test_backtest_limits.py`)
| Check | Kind |
|---|---|
| Lo's SE against the exact SD of the Sharpe estimate under i.i.d. normal returns, from the noncentral t (√n·SR̂ ~ t′ₙ₋₁(√n·SR₀), scipy), relative 3/n at n = 50, 250, 1,000, SR₀ = 0, 0.1; the closed form √((n − 1)/((n − 3)n)) at SR₀ = 0 | Independent reference |
| Mertens' SE equals Lo's at γ₃ = 0, γ₄ = 3 (4 ulps); against 100,000-series Monte Carlos at n = 500, SR₀ = 0.5, for Laplace (γ₄ = 6) and standardised χ²(5) (γ₃ = √1.6) returns within 4/√(2R) + 3/n, where Lo's SE is outside that band | Monte Carlo, with a power check |
| Bootstrap indices: b = 1 equals the uniform draws exactly; chi-square on index counts (α = 0.001); completed block lengths average b within 4 SE; wrap-round; seed reproduces; chunked equals one draw | Invariants of the code path |
| Folds by hand (holdout, rolling, anchored, cut last window, every refusal); selection on a hand grid with a known winner, ties, all undefined; joined positions and boundary costs in fractions | Hand-derived |
| No future: cutting at a train end leaves the choice and the train Sharpe column identical; independently, random factors on later prices; a peeking grid is caught | Invariant (with a power check) |
| One walk-forward fold with the holdout's train length equals the holdout (positions and metrics) | Invariant |
| API: every 422 above, stored inputs hold positions and settings only, replay identical, ruined paths answer 200 without intervals | Contract, data handling |

### Per-run checks
`selection_no_future` (the series cut at the train end of the first, middle and last fold, every
setting recomputed, that fold's choice and in-sample Sharpe ratios compared exactly),
`oos_positions_match` (each test window holds the winner's positions exactly: checks the joining,
not the choice), `bootstrap_seeded` (informational).

### Measured cost (2026-12-11, cloud CPU)
Three limits, each charged before any work: signals n × Σ over distinct windows (w + 1) × 4 ≤
300,300,000; ranking settings × (n + Σ train lengths) ≤ 200,000,000 (the leak check's reruns,
at most 3 × settings × n more, are not charged but are inside the timed cases); bootstrap B × m ≤
10,000,000. The worst accepted requests (50,000 prices, 400 settings: anchored folds near the
ranking limit; 20 mean-reversion windows near the signal limit; 100 rolling folds; B = 200)
took 2.9-3.2 s with the upload (target 4 s). Observed, not a guarantee for other machines.

### Observed, not derived
On *Prices with momentum*, lookbacks 1, 5, 10, 20, 40, rolling 250/125, long and short, 5 bps:
an out-of-sample Sharpe ratio of about 2.4 against 1.2 for buy-and-hold; one fold scored 4.7
in-sample and −1.8 out-of-sample.

## `quant.backtest.walk_forward.coverage` v1.1.0: coverage of Sharpe-ratio intervals (roadmap 6.2)

Simulates series of n returns with SD 1 and mean SR₀ (so the true per-period Sharpe ratio is
SR₀) and counts how often each 95 % interval contains SR₀. Scenarios: i.i.d. normal; i.i.d.
Student-t, 5 df, scaled to SD 1 (kurtosis 9); AR(1) with φ = 0.3 started from its stationary
distribution (by a linear filter). SR₀ −0.2 to 0.5, n 50-2,000, 100-5,000 series, bootstrap
optional (100-1,000 resamples, b = ⌈n^{1/3}⌉ capped at n/4, each series from its own seed drawn
after all the returns; returns scaled to SD 0.001 so all are above −1, which leaves the Sharpe
ratio unchanged). Limits: series × n ≤ 2 × 10⁷ (not reachable within the schema), series × B ×
n ≤ 5 × 10⁷.

| Row | Large-n limit | Label |
|---|---|---|
| Lo | 95 % for i.i.d. normal; t₅: 2Φ(1.96√((1 + SR₀²/2)/(1 + 2SR₀²))) − 1, 95 % only at SR₀ = 0 (94.8 % at 0.1); AR(1): 2Φ(1.96√((1 + SR₀²/2)/v)) − 1 with v = (1 + φ)/(1 − φ) + SR₀²(1 + φ²)/(2(1 − φ²)), 85.0 % at SR₀ = 0 | Asymptotic (delta method) |
| Mertens | 95 % for any i.i.d. returns with a finite fourth moment (t₅: reached slowly); AR(1): as Lo (normal returns) | Asymptotic (delta method) |
| Bootstrap | about 95 % only as b grows with n | Approximate |

Measured coverage is labelled observed; the 99.9 % binomial band around 95 % is shown only where
95 % is the limit, as an informational check. **Tested:** Lo's coverage at n = 2,000, 5,000
normal series, SR₀ = 0 and 0.2 (fixed seed), inside the 99.9 % binomial band of 95 % widened by
0.5 % for the finite-n gap (also Mertens); AR(1) Lo coverage near 85 % (± 4 %); the AR(1)
recursion against a loop on the same draws; moments against scipy; Lo and Mertens hit counts
against a brute-force loop. **Observed** (seed 1, n = 250, 1,000 series, SR₀ = 0.1): normal Lo
94.5 %, Mertens 94.5 %, bootstrap 92.5 %; AR(1) Lo 83.8 %, Mertens 83.9 %, bootstrap 90.9 %.
**Finding:** on t₅ returns, Mertens' SE converges slowly (Monte Carlo SD / SE 0.964 at n = 500,
0.985 at 2,000, 1.003 at 8,000; the 8th moment is infinite), so the unit tests use Laplace and
χ²(5) returns instead.

## `quant.backtest.overfit` v1.0.0: overfitting dashboard and the deflated Sharpe ratio (roadmaps 6.3-6.4)

### What it computes, and what it does not
One rule, a grid of its settings (as 6.2: 1-20 values per parameter, at most 400 settings), one
holdout split (train share 0.5-0.9). Every setting's in-sample and out-of-sample Sharpe ratio,
the in-sample best's decay, a shuffle null of the best in-sample Sharpe ratio, and the best's
PSR and DSR. Plan: `docs/plans/ROADMAP_6_3_PLAN.md`. Not computed: walk-forward heatmaps, the
probability of backtest overfitting (CSCV), an effective-N estimate, block or sign-flip nulls.

| Quantity | Definition | Label |
|---|---|---|
| In-sample Sharpe | 6.2's train score over periods S..T−1 (net, per period, × √q; None if constant to rounding or a ruin inside) | Point estimate |
| Out-of-sample Sharpe | the setting alone over T..n−1, flat at T − 2 so it pays to enter | Point estimate |
| Ranks; best | 1 + number of defined values strictly above; best = 6.2's `select` (ties to the first) | Stated rule |
| Rank correlation | Spearman (average ranks) over settings with both values defined, ≥ 3 pairs | Observed (no p-value: settings are dependent) |
| E[max of N] | ∫ x N φ(x) Φ(x)^{N−1} dx on [−12, 12], quadrature error < 1e-10 | Numerical |
| Paper's approximation | (1 − γ)Φ⁻¹(1 − 1/N) + γΦ⁻¹(1 − 1/(Ne)); None at N = 1 | Approximate |
| Best expected on noise | E[max of N]/√(T − S) × √q | Asymptotic; an upper guide (independent settings, true Sharpe 0) |
| Shuffle null | returns g₁..g_{T−1} permuted (one PCG64 stream, one permutation per shuffle), prices rebuilt from P₀, the whole search rerun; observed = the search on the same rebuild in the original order | Monte Carlo |
| p-value | (1 + #null ≥ observed)/(B + 1); all-undefined shuffles count below | Monte Carlo p; the test is valid (P(p ≤ α) ≤ α) when returns are exchangeable |
| PSR(0) | Φ(SR̂√(n − 1)/√(1 − γ₃SR̂ + (γ₄ − 1)SR̂²/4)), biased sample moments of the best's train returns; None if the bracket is 0 to rounding | Asymptotic, i.i.d. returns |
| DSR | PSR(SR₀), SR₀ = √V·E[max of N], V = sample variance (ddof 1) of the defined in-sample Sharpe ratios, N = all settings; N = 1 gives PSR(0) | Asymptotic; conservative for correlated settings |

Refused (422): every schema bound, a split leaving fewer than 20 train or test periods, the 6.1
data refusals, a rebuilt shuffle that overflows, and the work limits below.

### What is tested (`tests/quant/backtest/test_overfit.py`, `tests/api/test_quant_backtest_overfit_api.py`, `tests/api/test_backtest_limits.py`)
| Check | Kind |
|---|---|
| E[max of N]: closed forms N = 1, 2, 3 (1e-12); Harter (1961) N = 4, 5, 10, 100 to 6 decimals; 200,000-replication Monte Carlo at N = 20 | Independent reference |
| Mean best Sharpe of N independent normal series (n = 250; N = 10, 50; R = 20,000) = E[max]/√n within 4 MC SE + 3/n relative (the estimate's SD exceeds 1/√n by about 1/n) | Monte Carlo |
| Spearman by hand (ties, ±1, constant, < 3 pairs) and against `scipy.stats.spearmanr` | Hand-derived; independent implementation |
| Shuffle p size: 400 random-walk series (n = 300, 2 × 2 MA grid, B = 99; 3 × 3 was too slow for CI): share with p ≤ 0.05 ≤ binom.ppf(0.999, 400, 0.05)/400 (measured 0.0525); a tied-settings case | Simulation |
| DSR published example (Bailey and López de Prado 2014: q = 250, n = 1,250, N = 100, V = 0.5/q, γ₃ = −3, γ₄ = 10, their approximation): 0.9004 (q = 252 gives 0.8997) | Published example |
| PSR calibration: true SR 0.1, n = 500, R = 20,000: share PSR(0.1) > 0.95 in the 99.9 % band of 5 % ± 0.5 % | Simulation |
| DSR false alarms with V known: N = 1 at 5 % (band ± 0.5 %); N = 10 at 1 − Φ(E[max] + z₀.₉₅)^N = 0.0072 within its band (measured 0.0071). With V estimated from the trials the rate is far lower (about 0.0004 at N = 10, reviewer's simulation): DSR is conservative, and the phase plan's "about α" was corrected | Simulation; derived |
| Out-of-sample column against a plain NumPy momentum backtest (1e-9 relative) | Independent reference |
| No future: two series equal up to the train end give identical in-sample values, best, null and PSR/DSR | Invariant |
| API: every 422, stored inputs hold positions and settings only, replay identical, all-undefined and ruin paths give None | Contract, data handling |

### Per-run checks
`selection_in_sample_only` (series cut at the train end: same best and in-sample Sharpe column,
exact), `null_in_sample_only` (the observed value and first 10 shuffles rerun on the cut series,
exact; the null cuts the series itself, so this guards that cut), `null_seeded`
(informational).

### Measured cost (2026-12-11, cloud CPU)
Signals n × Σ(w + 1) × 2 ≤ 300,300,000. The null is charged (B + 10) × [T × Σ over distinct
windows (a(w + 1) + b) + settings × (35T + 50,000)] ≤ 3,000,000,000, with (a, b) = (2, 20) for MA
crossover, (0, 0) for momentum and (5, 110) for mean reversion, fitted from timed runs (about
0.5-0.9 ns per unit). Five worst accepted requests, one per cost shape (400 settings on 300
prices; 20 mean-reversion windows; a 10 × 10 grid; long MA windows; 50,000 prices), took
1.7-3.0 s (target 4 s). A 400-setting grid fits only at B = 100 on a short series. Observed,
not a guarantee for other machines.

### Observed, not derived
Momentum lookbacks 1, 5, 10, 20, 40, 60, 120, long only, 10 bps, B = 200, seed 12345: *Prices with
momentum* p ≈ 0.005, PSR(0) ≈ 0.9996, DSR ≈ 0.88; *Random-walk prices* p ≈ 0.83, DSR ≈ 0.41. The
momentum sample gives p ≤ 0.05 for seeds 1-5 at B = 100 (a regression guard, not a reference).

## `quant.foundations.descriptive` v1.0.0: describing data the IB way (IB Foundations Q1)

Track A module (Maths AA 4.2-4.3, conventions from secondary sources, see
`docs/IB_FOUNDATIONS.md` Q1), `POST /api/v1/foundations/quant/descriptive/run`, the page
`/foundations/quant/descriptive`. Code: `backend/src/simforge/foundations/quant/descriptive/
{statistics,schemas,model}.py`, route `api/routes/foundations_quant.py`.

### What it computes, and how each number is obtained
- **Exact, then rounded once.** Each value is read as the shortest decimal naming its double
  (`Fraction(repr(x))`, so 0.1 is one tenth, as typed); the mean, median, modes, both quartile
  rules, IQRs, σ², s², fences, outliers and whiskers are exact rationals, each rounded once
  (within u = 2⁻⁵³ relative). σ and s are `sqrt` of the rounded variance: within 1.5u
  (first order). The outlier decision is an exact comparison, so a value on a fence in decimal
  arithmetic is not an outlier (a binary reading would flag `0.6` in `0.1 0.1 0.1 0.3 0.3 0.3
  0.6`).
- **Conventions:** IB quartiles are medians of the halves, the median excluded for odd n; σ
  divides by n. The interpolated (type 7) quartiles and s (n − 1) are shown beside them.
- **Transformation** `y = a x + b` is applied exactly; the statistics of y are recomputed from
  the new data and also predicted by the rules from the old ones.
- **Per-run checks** (ids `mean_fsum`, `sigma_two_pass`, `interpolated_quartiles_numpy`,
  `five_number_order`, `transform_location`, `transform_spread`): QD-C1 an independent `math.fsum` mean, within 6u|x̄| + 2u·mean|x|; QD-C2
  an independent two-pass float σ, within 10uσ + 4u|x̄| + 2u·max|x|; QD-C3 NumPy's
  `percentile(method="linear")` against the type 7 quartiles, within 16u·max|x|. Each bound is
  twice a first-order rounding bound derived in `model.py` (the u terms in |x| cover the gap
  between a double and the decimal it stands for). QD-C4 min ≤ Q1 ≤ median ≤ Q3 ≤ max for both
  rules, and QD-C5, QD-C6 the transformation rules (location: a·stat + b, with Q1 and Q3 swapped
  for a < 0; spread: σ² × a², IQR × |a|) hold **exactly** in rational arithmetic. QD-C4 to C6
  check the code; the rules themselves are theorems.

### Proved, tested
- **Proved:** the transformation rules (linearity of the mean; order statistics of a monotone
  map; σ² scales by a²); exactness of rational arithmetic; one rounding by `int / int` division
  and `sqrt` (IEEE 754, correctly rounded).
- **Tested** (`backend/tests/foundations/test_quant_descriptive.py`, 69 tests, written against
  independent references): sets worked by hand (even and odd n, n = 2 and 3, ties, all equal);
  closed forms for 1..n (mean (n + 1)/2, σ² = (n² − 1)/12, s² = n(n + 1)/12, IB quartiles
  k + 1/2 and 3k + 1/2 for n = 4k) up to n = 1000; fences on and one ulp beyond; Python's
  `statistics` module on exact fractions (median, mean, `pvariance`, `variance`, `quantiles`
  inclusive, medians of halves) for 28 random sets including ties, a tiny spread around 10¹² and
  magnitudes 10⁻¹⁰⁰ to 10¹², with σ and s against a 60-digit `decimal` square root of the exact
  variance (within 2u); the smallest allowed magnitudes (10⁻¹⁰⁰) pass every check; the transformation for five (a, b) pairs against the `statistics`
  module; a corrupted mean is caught by QD-C1 and QD-C5; every boundary refused (n < 2, n > 1000,
  |x| > 10¹², nonzero |x|, |a| or |b| below 10⁻¹⁰⁰, |a| > 1000, |b| > 10¹², NaN, ∞); the largest allowed inputs pass every check.
- **API:** a recorded run and a 422 in the same file; the registry and golden-digest case.
- **Frontend:** 10 unit tests (`DescriptiveLab.test.tsx`), 2 end-to-end tests
  (`e2e/foundations-quant.spec.ts`) and a stored-fields case. Commas always separate values,
  so "1,5 2,5" is four values; since 2026-12-10 the page warns when a comma sits between digits
  while spaces or semicolons also separate values (decimal commas, likely meant as 1.5 and 2.5).
- **Observed** (cloud machine, 2026-12-05): 1,000 values spanning 10⁻¹⁰⁰ to 10¹² take about 0.05 s
  (exact fractions with large denominators); 1,000 two-decimal values take 0.02 s.

### Limitations
- Raw values only: no grouped data, frequency tables or cumulative frequency.
- A nonzero value, a or b below 10⁻¹⁰⁰ in size is refused: subnormal variances would lose
  the rounding bounds above (and the float cross-checks would underflow with them).
- Up to 15 significant digits are kept as typed; a value with more digits is read as the
  shortest decimal naming its double.
- The IB conventions are taken from secondary revision notes, not the official AA guide.

## Worked formulas, practice questions and units on the pages (2026-12-24)

These add no model. They restate a run's numbers, so what is checked is that they agree with it.

| Claim | How it is checked | Kind |
|---|---|---|
| A printed formula line gives the answer beside it | The page evaluates the line as printed and compares it with the run's value at the figures shown; a line that disagrees is not shown. `worked.test.ts` does this for every IB model's starting run | tested, and checked on every run |
| A practice question's answer is right | `test_practice_questions.py` runs the model on each question's own numbers and compares | tested for the 58 questions |
| A unit changes only what is shown | `units.test.ts` against the IAU and CODATA constants; form tests that the request is still in SI | tested |
| The multiplier picture's two parts add up to the run's ΔY | ΔA(t) is computed as ΔY(t) − b·ΔY(t − 1), so the sum holds by construction; the split is tested against a hand-worked k = 2 economy | proved, and tested |
| The Solow picture's line is the break-even line | n + g + ng + δ, tested by hand; a hand-worked economy (α = 0.5, δ = 0.1, s = 0.2, k* = 4) is steady on it | tested |

Marking accepts an answer within 1%. That is a choice about rounding, not a scientific tolerance.

## Targets and simulated readings (2026-12-27)

These add no model. A target compares a run with a goal; a reading is a run's value plus a made-up error.

| Claim | How it is checked | Kind |
|---|---|---|
| Every target can be reached | `test_targets.py` runs each target's listed solution through its model | tested for the 15 targets |
| No target is reached before anything is changed | the same test runs the page's starting settings | tested |
| The table's points give the constant they should | `measure.test.ts`: readings with no error give a gradient of 4π²/g for the pendulum and 1/k for the spring | tested |
| The uncertainty is half the range of the five readings | hand-worked rows in `measure.test.ts` | tested |

- **The readings are simulated, not measured.** Each is the model's value plus an independent normal error with a
  standard deviation of 0.1 s (10 swings) or 1 mm (a ruler). Both sizes are assumptions chosen to look like
  classroom work, and the page states them.
- The uncertainty in T² is carried over as 2T·ΔT, which is an approximation for small ΔT.
- The pendulum formula T = 2π√(L/g) holds for small swings. The readings use the run's own period, so a wide swing
  gives a g that is too small.
- How close a target must be reached is a choice about difficulty, not a scientific tolerance.

## Reproducibility and replay (run record v2, roadmap 1.4)

`POST /api/v1/experiments/{run_id}/replay` reruns a stored run with its stored inputs and the
same model version, and returns a verdict. Two hashes answer two questions:

| Hash | Question | Definition |
|---|---|---|
| `input_hash` | Same question? | SHA-256 of the canonical JSON of the inputs that affect the numbers |
| `output_digest` | Same answer? | SHA-256 of the canonical JSON of the full response without its run metadata (and, for the angle sweep, without the echoed launch angle, which a sweep does not use) |

Canonical JSON writes every float in its shortest exact form, so **equal digests mean every
output value is bit-identical**. A rebuilt request must reproduce the stored input hash, or
the replay is refused (409) before anything is recorded.

| Verdict | Basis | Meaning |
|---|---|---|
| `identical` | `output_digest` | The digests match: every output value is bit-identical |
| `identical` | `summary_only` | A v1 record (no digest): every stored summary value is identical; other outputs could not be compared |
| `within_tolerance` | `summary` or `summary_only` | Every summary value agrees within its declared tolerance; the field furthest from agreement is reported. Outputs outside the summary (time series) are **not** compared |
| `differs` | either | A summary value is outside its tolerance, or the summaries have different fields |

Every verdict also lists any environment differences (library versions, platform, CPU model,
git commit, Python implementation). Refusals, each with its own test: unknown run (404), unknown
model (422), model version changed since the run (409; a rerun would be a different model, so
it would not be a reproduction), stored inputs no longer valid (422), inputs no longer hashing
the same (409), uploaded dataset not re-supplied (422), re-supplied file with a different
SHA-256 or size (422, refused **before** it is read), a file for a model that takes none
(422), a domain error (422), a body over the size limit (413).

### Declared tolerances (used only when the digests are unavailable or differ)
Each model declares, in advance and with a reason, how far each stored summary value may move
between environments. A test checks that every stored field matches exactly one rule.

| Model | Fields | Rule | Reason (short) |
|---|---|---|---|
| projectile | `analytical.*` | 1e-12 relative | closed forms; a few rounding errors of ~1e-16 |
| projectile | `numerical.*` values | `10·(rtol·|x| + atol)` | an adaptive solver's step decisions can flip, moving results by up to its error control |
| projectile | step and evaluation counts, solver settings | exact | counts and copies of inputs |
| projectile | `comparison.*` (error estimates) | absolute, `10·(rtol·|x| + atol)` or `10·(rtol + atol/|x|)` | error estimates are rounding-sized, so only an absolute tolerance makes sense |
| quadratic drag | `numerical.*` values; counts and settings; `terminal_speed`, `vacuum.*`, bounds; energy residual; invariant residual | `10·(rtol·|x| + atol)`; exact; 1e-12 rel; abs `10·(rtol + atol/v₀)`; abs `10·(rtol + atol/min(vx₀, v_t))` (rtol floored at 1e-10 throughout) | as the projectile; the residuals use the per-run checks' own scales; below rtol = 1e-10 rounding sets the accuracy (details in the quadratic-drag section) |
| quadratic angle sweep | best range; best angle; `u`; vacuum values, terminal speed; `n_rhs_evaluations` | `10·(rtol'·|x| + atol)`; abs `max(1e-5°, u)`; relative, derived from how `u` is computed (`null` stays `null`); 1e-12 rel; exact | the solver rule; the run's own estimate floored by Brent's stall; checked by last-bit emulation (892 reruns; details in the quadratic angle-sweep section) |
| integrators | horizon; orders; fit points; theoretical order | 1e-12 rel; 1e-6 rel; exact; exact | fits use only points far above rounding |
| integrators | finest max position error | 1e-9 m absolute | rounding-dominated at the finest RK4 step; ≲5e-10 m over 5e4 steps |
| angle sweep | best angle; best range; vacuum values | 1e-5° abs; 1e-10 rel; 1e-12 rel | Brent's ~1e-6° tolerance at a flat maximum |
| Solow | k\*(s₀), k\*(s₁) | `2 × 8u·(1/(1−α)+2)` relative | twice the empirical k\* bound above |
| Solow | final capital | `2 × 64u/(1−ρ)` relative | twice the empirical path bound above |
| Solow | golden-rule rate; half-life | exact; 1e-12 rel | a copy of α; a closed form |
| dataset profile | every field | exact | counts and labels |

**What is and is not established.** Measured: on one machine, every model's runs replay
**bit-identically** (a test runs every registry case: all eight cases of the seven
models, locally and in CI since PRs #13 and #14 merged). **Across machines they do
not**: with the same code and the same locked libraries, GitHub's CI runners gave different
output digests for the four floating-point models (the dataset profile, all counts, matched).
Locally, forcing OpenBLAS (NumPy's linear-algebra library) onto other CPU-specific routines
changed the projectile and integrator digests the same way, because those routines add
numbers in a different order; the largest summary change was about 1e-15 relative
(`max_height` 4.250749496135367 → …371), far inside the declared tolerance (5e-9 m). The
sweep and Solow digests also differ in CI for a CPU-specific reason not pinned down here. On
CI's AMD EPYC 7763 (pinned on an Intel Xeon), the projectile summary agreed within its
declared tolerances; its largest change was `analytical.range` 24.751641053406477 →
…466, about 4e-16 relative.
So the tolerances are reasoned from each method's error control and the empirical rounding
bounds above; they are now checked against real cross-machine differences on every CI run
(the golden test below), but that is one other machine type, not a proof. Every run records
its CPU model so a replay can say when the processor changed.

**Observed (2026-10-22), on a real migrated log.** The end-to-end test database had been
written by earlier sessions under schema v1 (41 runs). Starting the app migrated it (backup
kept; all 41 rows preserved as v1). Replaying every run in a copy: all 39 physics and economy
runs came back `identical`: 33 v1 runs compared on their summaries, 6 v2 runs on their output
digests. The 10 dataset profiles were all of uploaded files, and each replay was refused with
a request to supply the same file again.

### Tests
`tests/test_migration.py` (a real v1 log: backup, exact preservation of old rows, idempotent,
newer schema refused untouched, a failed migration rolls back completely: without a real
transaction it does not, which the test caught), `tests/api/test_registry.py` (one entry per
model; stored inputs rebuild the same input hash), `tests/api/test_run_record_v2.py` (the
digest is recomputable from the response alone; it ignores run metadata),
`tests/api/test_golden_digests.py` (fixed inputs per model version: the pinned digest must
match, or, on a different machine, every summary value must lie within its declared tolerance,
with a warning saying only that was checked; a regression guard, not evidence of correctness) and `tests/api/test_replay.py` (every verdict, every refusal, saving and linking). Mutation
checks: ignoring the digest, a tolerance made 10¹² times looser, and dropping the replay link
each fail a test.

### Known limitations
- Replays of v1 records (before 1.4) compare only the stored summary.
- `within_tolerance` covers the summary only; time series are not stored, so not compared.
- Model versions were not bumped when PRs #8 and #9 changed some outputs (the t = 0 landing
  fix, check notes). A v1 record affected by those fixes replays as `differs`, which is true.
- A deleted run can't be brought back or replayed. With no accounts, anyone who can use a shared
  server can delete any run on it; the public site stores no runs, so this can't happen there.

## Comparison and export (roadmap 1.6)

Roadmap 1.6 adds three things that move numbers out of a run: recomputed outputs for a stored
run (`POST /api/v1/experiments/{run_id}/outputs`), CSV downloads made in the browser, and a
versioned JSON export of a run record (`GET /api/v1/experiments/{run_id}/export`). It also
adds a comparison of two runs of the same model. None of them computes anything new about
the science; what has to be established is that the numbers they show or write are the
model's numbers, unchanged.

### Recomputed series: the digest says whether they are exact
The log stores no series (ARCHITECTURE decision 5), so a stored run's curves are obtained by
computing it again from its stored inputs, with the same refusals as replay (one shared
helper). The response carries `digest_match`: **true** if the recomputation's output digest
equals the one stored with the original run, which means every output value is
bit-identical (see "Reproducibility and replay" above for why equal digests imply that);
**false** if both digests exist and differ; **null** for a v1 record with no digest. The page
shows these as "recomputed, bit-identical", "recomputed, not bit-identical (cause not checked;
usually another CPU or library version)" and "recomputed; cannot be checked". The false label
names the usual cause but does not claim it: nothing compares the environments at this
point (a replay does).

**Tested** (`backend/tests/api/test_run_outputs.py`):
- All seven models (eight cases: the dataset profile both as a bundled sample and as an upload
  sent again) recompute with `digest_match` true. The expected digest is the one stored with
  the original run, recorded before the recomputation. As an independent check, the test also
  hashes the response it received with a canonical-JSON function written in the test from the
  definition (sorted keys, no spaces, finite floats), not imported from the code, and gets the
  stored digest.
- A stored digest that differs is reported as false, not hidden; a v1 record gives null.
- Recomputing saves nothing (the log has the same number of runs before and after), and a
  request to save is refused by the schema.
- Every refusal: unknown run 404, unknown model 422, changed model version 409, stored inputs
  no longer valid 422, an upload without its file 422, a different file 422 (refused before it
  is read), a file for a model that takes none 422, a domain error 422, a body that is not
  base64 422, an oversized body 413. A further test sends the same bad requests to replay and
  to recompute and requires the same status and message from both.

**Observed (2026-10-24, one machine).** Recomputing the slowest model, the integrator study at
its total-step cap (150,000 steps, summed over the three methods and all step sizes), took a
median of about **1.47 s** over 5 repeats, on an Intel Xeon 2.10 GHz cloud container. It was
timed in-process through FastAPI's test client, so it includes the HTTP layer but no network
or browser time. This is one measurement on one machine, not a bound: a slower computer, or a
busy one, will take longer. The page shows "Recomputing reference run …" while it waits.

### A saved run opened on its page
The page shows the recomputed response above, never a stored curve, and says so: "worked out again and is
identical to the saved one" needs `digest_match` true; false and null have sentences of their own, and
such a result doesn't carry the saved run's id.

**Tested** (`frontend/e2e/saved-runs.spec.ts`): for the default run of every page that saves runs, the
result appears with nothing pressed, the page calls it identical, and the form matches it (no
"previous settings" mark). The same test prints the report and counts one A4 page. Deleting is tested over
HTTP for a readable run, an unreadable one and a missing one (`backend/tests/api/test_run_delete.py`), and
in the browser. **Not tested:** the report's length for settings other than the defaults, where a
long answer could reach a second page.

### Columns filled in for a new dataset
Which column is the price is a guess, not a fact about the file, so the rule fills one in only when a
single column qualifies, and the page names it. **Tested** (`frontend/src/lib/quant/guess.test.ts`,
`frontend/e2e/dataset-picker.spec.ts`): one, several and no candidates, a column with values at or below
0 never offered as prices, and a file with `Close` and `Adj Close` left for the reader to decide. **Limit:**
a file whose only column of numbers isn't a price is still filled in, and named.

### CSV: what is written is the number that was computed
**Guaranteed by the language specification, and tested.** Each number is written with
JavaScript's `String(x)`, which the ECMAScript specification defines as the shortest decimal
string that converts back to exactly the same double. So `0.1 + 0.2` is written
`0.30000000000000004`, not `0.3` (which would be a different double). The tests
(`frontend/src/lib/export/csv.test.ts`) check that exact output and that each of `1e-300`,
`5e-324` (the smallest positive double), `1/3`, `0.1 + 0.2`, the largest double and
`2^53 + 2` round-trips exactly through `Number(cell)` (compared with `Object.is`, which also
tells `0` from `-0`). `-0` is written `-0`, because `String(-0)` gives `"0"` and would lose the
sign. A non-finite number makes the export fail instead of writing `NaN` or `Infinity` (the
models never return one; the schemas reject them).

Also tested there: RFC 4180 quoting (a field with a comma, quote, CR or LF is quoted, quotes
doubled; CRLF line endings), `name [unit]` headers (quoted when a unit contains a comma),
`null` and the end of a shorter column as empty cells, and the formula guard below.
`frontend/src/lib/export/tables.test.ts` checks, for each model, which columns are exported,
with which units, and specific rows against the fixture's values; the dataset profile
exports per-column statistics only, never rows. `e2e/reference.spec.ts` downloads a real
Solow CSV and checks its filename and header line.

What is **not** claimed: a spreadsheet program may still display or re-save a number with
fewer digits; the guarantee is about the file as written.

**The formula guard (a safety rule, tested).** Text starting with `=`, `+`, `-`, `@`, a tab or
a carriage return gets a leading `'`, so a spreadsheet treats it as text rather than a
formula. It applies to headers too, because Quant column names come from the user's file.
Numbers are never prefixed: a negative number starts with `-`, and prefixing it would turn a
number into text. A test checks that `-3.2` stays `-3.2`.

### JSON export
`RunExport` is `{export_version: 1, exported_at, record}`. **Tested**
(`backend/tests/api/test_run_export.py`): `record` equals `GET /experiments/{run_id}`
unchanged; `exported_at` is a UTC time between the request's start and end; an unknown run is
404; the download filename contains the model id and run id only, never a run's name or note
(the record inside the file does include them, as `GET` shows them). It holds the record, not
series: a full run is reproduced by recomputing it, as above.

### The comparison: differences, not verdicts
For each stored summary value of two runs of the same model, the table shows the reference
value `a`, the new value `b`, the change `b − a`, and the **relative change**
`(b − a) / |a|`. The absolute value in the denominator keeps the sign meaning "went up" or
"went down" even when `a` is negative. When `a = 0` the relative change is **undefined** and
shown as "—": any change from 0 is infinitely large relative to 0, and `0 → 0` would be
`0/0`. It is never shown as `Infinity`. A change too large to represent (a ratio to a tiny
reference that overflows) is also shown as "—". Values are rounded to 6 significant figures
for display only; the changes are worked out from the full values. Non-numeric values (text,
booleans, null, a field present in one run only) are shown as "equal" or "changed", with no
arithmetic; `null` against a number is "changed", never treated as 0.

**Tested** (`frontend/src/lib/reference/compare.test.ts`, `components/ComparisonTable.test.tsx`):
the two formulas on hand-worked values, the reference-0 case, overflow, non-numeric rows, only
the differing inputs listed, nothing shown for two different models or a run compared with
itself. **Drift check (end-to-end):** the browser rebuilds the inputs and summary a run record
stores. `e2e/stored-fields.spec.ts` saves one real run per model (two for the dataset profile)
through the real API and requires the browser's fields to equal the stored record's exactly.
Both sides come from the same run on the same machine, so exact equality is the right test.

**Why there is no significance verdict.** The table never says that a change is "significant"
or "within tolerance". Two reasons:
- The replay tolerances (above) answer a different question: did a *recomputation of the same
  run* reproduce it, allowing for rounding on another machine? Applied to two *different*
  scenarios, "within tolerance" would only say the difference is about as small as rounding
  noise, and would read as "no real difference", which is not what was tested.
- Statistical significance needs a model of random variation (sampling, measurement noise,
  random shocks). Today's models are deterministic: the same inputs give the same numbers, so
  a difference between two runs is exactly the model's response to the changed inputs.
  Whether that response *matters* is a scientific judgement about the question being asked,
  which the table cannot make. When models with random shocks arrive (Phase 3 Monte Carlo
  runs, Phase 5-6 statistics), their uncertainty will be reported by those models, with
  their own validation.

### Limitations
- A reference with a different time grid (a projectile with a different flight time) is
  overlaid, but curves are not subtracted point by point.
- Overlays are same-model only; a reference from another model is kept but not drawn.
- Across machines, `digest_match` false is expected (see the CI findings above); the
  recomputed curves are then the current machine's, not the original's.
- A profile of an uploaded file can only be a reference in the tab that holds the file; it is
  lost on reload, because the server never stores the file.
- Assumed, not tested: Plotly's built-in PNG download is enough for chart images, and large
  responses pass the frontend proxy.

## IB Foundations, fourth set: springs, fluids, resistance, background and decay chains

Models `physics.foundations.{springs,fluid,resistance,background}`, all v1.0.0. Code:
`backend/src/simforge/foundations/physics/<module>/`. Tests:
`backend/tests/foundations/physics/test_springs_fluids_resistance_decay.py`, the cases in `test_registry.py` and
`test_golden_digests.py`; page text in `frontend/src/lib/foundations/kit/kit.test.ts`.

**Status of the claims.** Closed forms of ideal school models, right to rounding. **Not exact physics:** Stokes'
law is the limit of very slow flow; the page flags a Reynolds number of 1 or more, and just below 1 the speed is still
about 10% too high (estimated from the Schiller-Naumann drag fit). Leaving out the fluid that is set moving makes
the time to the terminal speed too short, about 2 times for wood in glycerol; the answer says so. The thermistor and light-sensor curves are typical fits with typical starting numbers.

### Formulas
| Module | Formulas |
|---|---|
| Springs | `F = kx`; `E = ½kx²`; `x = mg/k`; launch `v = x√(k/m)` after `(π/2)√(m/k)` |
| Fluid | `Fb = ρVg`; `v = 2r²gΔρ/(9η)`; `v(t) = v(1 − e^(−t/τ))`, `τ = m/(6πηr)`; Reynolds number `2rρv/η` |
| Resistance | `R = ρL/A`; `R = R₂₅e^(B(1/T − 1/298.15))`; `R = R₁₀(10/lux)^γ`; `V₁ = V R₁/(R₁ + R₂)` |
| Background | measured = source + background; daughters `N₀λ₁(e^(−λ₁t) − e^(−λ₂t))/(λ₂ − λ₁)`, written so that equal half-lives work |

### Tested
- **Hand-worked cases** for each module: 9.81 cm and 0.241 J; 0.25 J and 1 m/s; 1.018 cm/s; 8.754 Ω; a
  thermistor at 25 °C sharing the voltage equally; 140 counts and an apparent half-life of 5.76 min; 500 daughters
  at 10 min.
- **Independent references**: the launch, the fall and the decay chain against a numerical solution of their
  differential equations; the moment with most daughters against a search.
- **Random cases** for each module, every accepted one passing its per-run checks.

### Per-run checks
| Module | Checks |
|---|---|
| Springs | `area` (1000 strips under the force line); `balanced` when it hangs; `energy_kept` during the launch |
| Fluid | `balance` (the textbook formula against the force balance), `small_steps` (Newton's second law in 2000 steps) |
| Resistance | `end_to_end` and `side_by_side` (a hundred pieces, a hundred strands); `loop` and `reading` with a sensor |
| Background | `one_half_life`, `looks_halved`; `peak` and `two_halves` for a chain |

Most of these are consistency checks: the same quantity by a second route, which catches a coding or rounding error
but not a wrong assumption. The equation solvers in the tests are the independent evidence.

### Known limitations
A spring without mass or friction that obeys Hooke's law at any stretch; a smooth ball far from walls, without
the extra fluid it has to set in motion; a wire at one temperature, ideal meter and supply; averages without the
scatter of real counts, and a detector that catches the same share throughout. The syllabus references come from secondary sources.

## IB Foundations, fifth set: shared resources, the Phillips curve, expected value and sampling

Models `economy.foundations.{commons,phillips}` and `quant.foundations.{expected_value,sampling}`, all v1.0.0. Code:
`backend/src/simforge/foundations/{economy,quant}/<module>/`. Tests: `test_commons.py`, `test_phillips.py`,
`test_expected_value.py` and `test_sampling.py` under `backend/tests/foundations/`, the cases in `test_registry.py`
and `test_golden_digests.py`; page text in `frontend/src/lib/foundations/kit/kit.test.ts`.

**Status of the claims.** Where the fishery settles, both Phillips curves and `E(X)` are closed forms, right to
rounding. The fishery's road there is a numerical solution. The played games and the surveys are **simulated**, so
their averages are estimates. **None of the numbers is data:** the sea, the economy, the wheel and the school are
made up. The Phillips curve is a straight line by assumption, not an estimate.

### Formulas
| Module | Formulas |
|---|---|
| Shared resources | `dS/dt = gS(1 − S/K) − qES`; free entry `S = c/(pq)`, `E = (g/q)(1 − S/K)`; best `E` is half of that; best tax `(pqK − c)/2` |
| Phillips curve | `π = πe − b(u − uₙ) + cost push`; long run `u = uₙ` |
| Expected value | `E(X) = Σ x P(X = x)`; `Var(X) = E(X²) − [E(X)]²`; fair when `E(X)` equals the price |
| Sampling | bias = average of the sample means − true mean; scatter = their standard deviation |

### Tested
- **Hand-worked cases** for each module: 24 boats and 400 t against 12 boats, 700 t and $72,000; 3% and 4% in the
  short run, 5% and 4% in the long run; $2.35 and a variance of 19.4275; a school mean of 8 hours, and biases of
  0.5 and 1.5 hours when students of one year don't differ.
- **Independent references:** the best number of boats searched in exact fractions over 60 seas; the road against
  Euler's method in 60,000 steps (within 0.5%); `E(X)` and the variance of 100 wheels in exact fractions; the scatter
  of random and stratified samples against the formulas without replacement, and of systematic samples against
  all 25 possible ones (within five standard errors of 2000 repeats).
- **Luck:** Pearson's statistic of the wheel over 40 seeds, and each student's number of picks over 4000 samples.
- **Extreme inputs:** 80 random seas across the full input range finish in under 5 seconds with every check passed.

### Per-run checks
| Module | Checks |
|---|---|
| Shared resources | `replaced` (growth equals catch), `no_better` (101 other numbers of boats), `road` (a rougher solution, a diagnostic) |
| Phillips curve | `on_curve`; `year_by_year` when spending changes |
| Expected value | `count_back` (game by game against by prize), `variance_two_ways` |
| Sampling | `nobody_twice`, `true_mean` (by year against student by student) |

### Known limitations
The speed at which boats join (30% a year at most) is chosen, and so are the shape and length of the road. A rule
is obeyed at no cost. Slow
or very profitable seas have not settled after the 60 years drawn; the page then says so. Expectations follow
after one step. A survey's students always answer, and honestly. Quota
and convenience samples take the same students every time, so their scatter is 0 by construction; real ones would
also scatter. Samples come in tens, so that a stratified one copies the four years exactly. The syllabus references come from secondary sources.

## IB Foundations, sixth set: two charges, and a charge between two plates

Models `physics.foundations.{charges,deflection}`, both v1.0.0. Code: `backend/src/simforge/foundations/physics/<module>/`.
Tests: `test_charges_deflection.py` under `backend/tests/foundations/physics/`, the cases in `test_registry.py` and
`test_golden_digests.py`; page text in `frontend/src/lib/foundations/kit/kit.test.ts`.

**Status of the claims.** Everything is a closed form for an idealised situation, right to rounding. Only the moment
at which the particle hits a plate or leaves is found by a search along that closed form, to about 12 figures. The
field lines and equipotentials in the picture are drawn by small steps and are illustrations.

### Formulas
| Module | Formulas |
|---|---|
| Two charges | `F = k q₁q₂/r²`; `E = kq/r²`, added as vectors; `V = kq₁/r₁ + kq₂/r₂`; no field at `d√q₁/(√q₁ ± √q₂)` from charge 1 (sizes; + for equal signs) |
| Between plates | `E = V/d`; `x″ = ωy′`, `y″ = a − ωx′` with `a = qE/m`, `ω = qB/m`, solved exactly; straight when `v = E/B` |

### Tested
- **Hand-worked cases:** 4 nC and 1 nC 6 cm apart (9.99 µN, no field at 4 cm), opposite charges (12 cm, or nowhere),
  a point in a 3-4-5 triangle; an electron at 2 × 10⁷ m/s and 200 V (0.791 cm, 14.8°, 3 ns), 400 V (hits), a proton,
  0.5 mT for a straight path with every particle, and a half circle of radius `mv/(eB)`.
- **Independent references:** `k` worked out from ε₀ (CODATA 2022), within 1e-9; two charges from far away as one
  (within 0.5%); 60 random flights against Newton's second law with `F = q(E + v × B)` in three dimensions, solved
  with DOP853 (within 1e-6 of the plates' size), which also shows that the particle did not leave earlier.
- **Symmetry:** 200 random pairs of charges seen from the other side.
- **Extreme inputs:** 600 random settings across the input range finish within a second each, with every check passed.

### Per-run checks
| Module | Checks |
|---|---|
| Two charges | `force_from_field` (the field of one at the other), `slope` (the field against the slope of the potential, a diagnostic), `cancels` where the field is zero |
| Between plates | `energy` (energy gained against the work of the electric force), `parabola` without a magnetic field |

### Known limitations
Point charges that stay where they are, in empty space. The plates' field stops sharply at their ends. Relativity is
left out, which is why a particle enters at 30 million m/s at most; a note says so if the plates make it faster. A run
with more than 100 visible turns between the plates is refused (tested against the motion itself). The
syllabus references come from secondary sources.

## IB Foundations, seventh set: fiscal policy, market power, the inverse normal and refraction

Models `economy.foundations.{fiscal_policy,market_power}`, `quant.foundations.inverse_normal` and
`physics.foundations.refraction`, all v1.0.0. Code: `backend/src/simforge/foundations/<lab>/<module>/`. Tests:
`test_fiscal_policy.py`, `test_market_power.py`, `test_inverse_normal.py` and `test_refraction.py` under
`backend/tests/foundations/`, the cases in `test_registry.py` and `test_golden_digests.py`; page text in
`frontend/src/lib/foundations/kit/kit.test.ts`.

**Status of the claims.** Everything is a closed form, right to rounding; the inverse normal uses SciPy's `ndtri`. The
two economies are made up: straight demand and supply lines, and costs of the form `F + cQ + dQ²`. The IB guide
only draws these curves.

### Formulas
| Module | Formulas |
|---|---|
| Fiscal policy | first round `ΔG − ΔT·(1 − MPS − MPT − MPM)/(1 − MPT) + ΔI`, with `ΔI = −crowding out × (ΔG − ΔT)`; `k = 1/(MPS + MPT + MPM)`; `ΔAD = k × first round`; budget `T − G` |
| Market power | `P = a − bQ`, `MR = a − 2bQ`, `MC = c + 2dQ`, `AC = F/Q + c + dQ`; `MR = MC`; long run: demand shifted in parallel until it touches `AC`; perfect competition `P = MC`, long run `P = c + 2√(Fd)` |
| Inverse normal | `x = μ + zσ` with `Φ(z) = p`; two equations for an unknown `μ` and `σ` |
| Refraction | `n₁ sin θ₁ = n₂ sin θ₂`, `v = c/n`, `λ = λ₀/n`, `sin θc = n₂/n₁`; share reflected by Fresnel's formulas, unpolarised |

### Tested
- **Hand-worked cases:** 40 more spending from 935 to 955 and a deficit of 45, the multiplier 2, a tax cut, crowding
  out; a monopoly at 50 units and $14, limits of $11 and $9, a farm at $12, both long runs; `z` for five
  probabilities as printed in tables; 40° into glass and 41.8° as its critical angle.
- **Independent references:** 200 random policies followed round by round, with the first round in exact fractions; 150
  random firms against a search over 300,001 outputs (within 1e-8 of revenue plus cost) and the welfare lost added up in
  slices; 150 random normal curves integrated numerically (within 1e-7); 40 random rays against the path of least time;
  the share reflected at Brewster's angle.
- **Refused:** more leaks than income, a cut larger than the budget, a product nobody would buy, and probabilities that
  no normal curve can have.

### Per-run checks
| Module | Checks |
|---|---|
| Fiscal policy | the AD-AS engine's own; `leaks` (saving, tax and imports of all rounds add up to the first round); `closes_gap` (the economy solved again) |
| Market power | `best_output` (profit at 100 other outputs), `mr_mc`, `p_mc`, `normal_profit` in the long run |
| Inverse normal | `back`, `back_1`: the probability again, by another function |
| Refraction | `wave_speed`, `crests` (crests per length of boundary are equal on both sides) |

### Known limitations
Fiscal policy compares two equilibria: no time, no interest on the debt, and crowding out is a chosen share. The
multiplier moves the demand curve at unchanged prices. Long-run monopolistic competition assumes that a new rival
shifts a firm's demand without changing its slope. Oligopoly is left out. Refraction has flat boundaries,
one colour at a time and materials that absorb nothing. The Economics and Physics references were checked against the
official guides; the Maths ones come from secondary sources.

## IB Foundations, eighth set: climate, the atom and stars

Models `physics.foundations.{greenhouse,levels,gold_foil,fission,stars}`, all v1.0.0. Code:
`backend/src/simforge/foundations/physics/<module>/`. Tests: `test_climate_and_stars.py` and `test_nuclear.py` under
`backend/tests/foundations/physics/`, the cases in `test_registry.py` and `test_golden_digests.py`; page text in
`frontend/src/lib/foundations/kit/kit.test.ts`.

**Status of the claims.** Greenhouse, energy levels, gold foil and stars are closed forms of their models, right to
rounding; two of them (the warming curve and the particle's position in time) need one equation solved for its root.
Fission's averages are exact and its single reaction is drawn by chance. The greenhouse absorption (78%), the shares
of neutrons and the regions of the Hertzsprung-Russell diagram are illustrations, not measurements.

### Formulas
| Module | Formulas |
|---|---|
| Greenhouse | absorbed `(1 − a)S/4`; ground `σT⁴ = (1 − a)S/4 ÷ (1 − e/2)`; sent back `eσT⁴/2`; `C dT/dt = (1 − a)S/4 − (1 − e/2)σT⁴` with `C` of a layer of sea water |
| Energy levels | `E = −13.606/n²` eV, `λ = hc/ΔE`, `r = n²a₀`, `mvr = nh/2π`; the nucleus stays still |
| Gold foil | `tan(θ/2) = d/2b`, `d = 2Zke²/E`; closest `d/2 + √(d²/4 + b²)`; `R = 1.2 A^⅓` fm |
| Fission | `k` = neutrons × product of the shares; steady rods `1 − 1/k₀`; `E = Δm × 931.494` MeV from atomic masses |
| Stars | `L = 4πR²σT⁴`, `d = 1/p`, `λ = b/T`, `L = c²·dm/dt`; on the main sequence `L = M^3.5` and a life of `10 M/L` billion years |

### Tested
- **Hand-worked cases:** Earth at 254.6 K and 288.1 K, one black layer warming by `2^¼`; Bohr's ground state; a head-on
  alpha at 45.5 fm and a right angle at half that offset; `k = 1.2`; 173.3 and 184.7 MeV; the Sun's 4.26 million tonnes a second.
- **Measured values:** five hydrogen lines within 3 parts in 100,000 once the moving nucleus is allowed for (the page
  leaves it out, so its wavelengths are 0.05% short); Earth's 288 K; the kind and the radius of eight known stars, the
  radii within 12%.
- **Independent references:** 25 random planets against LSODA (within 1e-7); 30 random alpha paths against DOP853 on
  Newton's law (within 1e-4 of the path's size); 400 seeded reactions, whose mean lies within four standard errors.
- **Refused:** a jump to the same level, and a nucleus with fewer nucleons than protons.

### Per-run checks
| Module | Checks |
|---|---|
| Greenhouse | `to_space`, `ground` and `layer` (in = out), `stored` (heat gained along a piece of the curve) |
| Energy levels | `motion` (kinetic plus potential energy), `pull` (Coulomb's force is the centripetal force) |
| Gold foil | `closest` (the drawn path), `angular_momentum` |
| Fission | `neutrons` (all accounted for), `fuel`, `steady` |
| Stars | `ratio` (the radius from the Sun's), `light` (brightness over a sphere) |

### Known limitations
The greenhouse model has one layer at one temperature, no clouds, winds, seasons or feedback such as melting ice. Bohr's
circles are a picture; only their energies are right for hydrogen, and nothing here works for other atoms. The gold
nucleus stays still, and only the electric force acts, so runs that touch the nucleus carry a warning. A red giant, for the page, has at least
10 times the Sun's light. Fission treats all
neutrons alike and a generation as one instant, calls a reaction steady when `k` is within 0.01 of 1, and leaves out some 20 MeV released later by decay. A star is a
black body, and the mass and life of a main sequence star are rough scaling rules.

## IB Foundations, ninth set: the HL-only physics topics

Models `physics.foundations.{rotation,relativity,thermodynamics,induction,quantum}`, all v1.0.0. Code:
`backend/src/simforge/foundations/physics/<module>/`. Tests:
`backend/tests/foundations/physics/test_physics_hl.py`, the cases in `test_registry.py` and `test_golden_digests.py`; page
text in `frontend/src/lib/foundations/kit/kit.test.ts`.

**Status of the claims.** All five are closed forms of their models, right to rounding; nothing is stepped in time. The
pictures of photons, electrons and molecules are illustrations: only their positions in time, angles and lengths that
the page names as to scale come from the run.

### Formulas
| Module | Formulas |
|---|---|
| Rotation | `a = g sin θ/(1 + β)` with `I = βmr²`, if `μ ≥ β tan θ/(1 + β)`, otherwise it slips; `τ = Fr sin θ = Iα`, `ΔL = τΔt`, `Iω` kept |
| Relativity | `γ = 1/√((1 − v)(1 + v))`, `Δt = γΔt₀`, `L = L₀/γ`, `u = (u′ + v)/(1 + u′v)`, `(cΔt)² − Δx²` |
| Thermodynamics | `Q = ΔU + W`, `ΔU = 3/2 nRΔT`, `PV^(5/3)` constant without heat, `ΔS = Δ(k ln Ω)`, `η = 1 − T_cold/T_hot` |
| Induction | `ε = −NΔΦ/Δt`: rod `BvL`, coil `NBAω sin ωt`, changing field `NAΔB/Δt`; force on the rod `BIL` |
| Quantum physics | `E = hf − Φ`; `Δλ = h/mc × (1 − cos θ)`; `λ = h/√(2meV)` and `d sin θ = λ` |

### Tested
- **Hand-worked cases** for every mode, such as a ball on a 30° slope, a ship at 0.8c, 1000 J of work at constant
  pressure, a rod at 0.6 V and photons of 3.10 eV.
- **Independent references:** the four moments of inertia by integrating `r²` over the mass; 12 random slopes against a
  simulated friction force that is not told whether to roll (within 0.002 m/s, the creep of the smoothed force); 100 random
  journeys against a boost matrix built from the rapidity (1e-9); `γ` at 0.999999c in 40 digits; 30 random changes of a gas
  against integrated work and `∫dQ/T` (1e-8); 20 random coils against the flux's slope from a complex step (1e-11 of the
  peak); 60 random Compton collisions against a root of the energy and momentum balances (1e-6).
- **Measured values:** the muon's mean life of 2.197 µs; Davisson and Germer's peak at 50° for 54 V (the page gives 50.9°).
- **Refused:** a Carnot engine whose cold reservoir isn't colder, engines and free expansions that don't expand.

### Per-run checks
| Module | Checks |
|---|---|
| Rotation | slope: `energy`, `along`, `no_slip`; axle: `impulse`, `work`, `conserved` |
| Relativity | `interval`, `arrival`, `far_clock`, and `probe` for a ship |
| Thermodynamics | `ideal_gas`, `area` (Simpson's rule under the drawn curve, within 1 part in 10,000; its own error stays below 1 in 50,000), `carnot`, `reservoirs` |
| Induction | `faraday` (the emf against the slope of the flux), `power`, `heat` |
| Quantum physics | `threshold`, `power`; `momentum`, `energy`; `energy`, `wave` |

### Known limitations
Bodies are rigid and even, static and dynamic friction are equal, and the clay lands without any sideways speed. The ship
never speeds up or slows down, and the muons lose no speed, although real ones lose some 2 GeV in the air. The gas is
monatomic and every change but the free expansion is infinitely slow. Self-induction is left out. The Compton electron is
free and at rest; the diffracted electrons are treated without relativity, which moves their wavelength by at most
0.05%; and refraction at the crystal's surface is left out.
