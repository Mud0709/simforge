# Roadmap Phase 4 plan: Physics Lab, collisions and orbits (phase level)

Status: **plan, reviewed** (2026-12-02; 3 reviewers, must-fix applied: the Galperin setup, a
gravity-free collapse reference, the finite-N speed law, the hard-disc correction labelled
approximate, frames as exact samples at event times, stale events and float drift in the engine;
worth-doing items applied where they were one line, the rest under "Not done"). It was written in a session the author started.
At every fork the recommended answer was taken, and each fork is listed under "Forks for the
author". It touches the scientific core, so it needs 3 `reviewer`s (angles a, b and c of the
autopilot skill, step 3) before any build. The author approves the step split before 4.1 is
planned in detail. Each step gets its own plan, `docs/plans/ROADMAP_4_<n>_PLAN.md`, in its own plan tick.

## Scope
**Rows:** `ROADMAP.md`, the Phase 4 paragraph ("1-D and 2-D collisions with bookkeeping and
animation; two-body orbits with Kepler's equation; long-run integrator studies. **4b:**
kinetic-theory gas, only after the collision engine is validated"). Capability map, Physics Lab
rows:
- "Collisions" (Core);
- "Orbits" (Core);
- "Numerical methods workbench" (Core: "other time-stepping models on the same driver (orbits,
  later)");
- "Kinetic theory" (Ext, scheduled here as 4b because the phase paragraph names it).

**Out:** the Orbits Ext items (Hohmann transfer, the figure-eight three-body orbit), charged
particles (Ext), and Projectile Core items still open ("best angle against drag strength,
drag-law comparison"; a roadmap gap recorded in HANDOFF, not Phase 4's). Track A's A2 (momentum,
impulse and collisions, `docs/IB_FOUNDATIONS.md`) is an optional precursor only. No Track B item
is shortened because of it, and nothing here builds it or waits for it.

## Before deciding
1. **What a computational physicist would do that a naive plan would not.**
   (a) **Collisions are events, not time steps.** Hard bodies move in straight lines between
   collisions, so the exact state at any time is known once the next collision time is known.
   An **event-driven** engine finds the earliest pair (or wall) contact time, moves everyone
   exactly to it, applies the collision rule, and repeats (Alder and Wainwright's method; see
   Rapaport, *The Art of Molecular Dynamics Simulation*, ch. 14). A fixed-step engine with
   overlap correction is never used: it loses momentum and energy for reasons unrelated to the physics.
   (b) **The collision rule is a closed form.** For restitution e, the momentum along the line of
   centres is conserved, and the relative normal speed is reversed and scaled by e. In 1-D:
   v₁′ = ((m₁ − e m₂)v₁ + (1 + e)m₂v₂)/(m₁ + m₂), and symmetrically for v₂′. The kinetic energy
   lost is ½μ(1 − e²)v_rel², with μ = m₁m₂/(m₁ + m₂). With rational inputs in 1-D, every collision
   time and velocity is **rational**, so `fractions.Fraction` gives an exact replay of a short
   event sequence. That replay checks rounding, not the logic, so the logic is checked by the
   closed forms below; denominators grow with every collision, so the step plan bounds its size.
   (c) **Known exact results make strong tests.** The tests are:
   - equal-mass elastic exchange in 1-D;
   - the 90° separation of equal-mass elastic discs in 2-D (target at rest, off-centre hit);
   - Galilean invariance (the centre-of-mass frame gives the same outcome), for runs without
     walls only;
   - time reversal of elastic runs, over short runs only (2-D hard discs are chaotic, so float
     errors grow quickly; the step plan bounds the length and justifies the tolerance);
   - **Galperin's billiard**: a light block m₁ at rest between a wall and a heavy block
     m₂ = 100ᴺ·m₁ moving towards it, all collisions elastic. The total count, wall bounces
     included, is ⌈π/θ⌉ − 1 with θ = arctan√(m₁/m₂), whose digits are those of π (Galperin 2003,
     "Playing pool with π"). The closed form, computed in `decimal`, is the reference for small N.
   (d) **Pathologies are named, not hidden.** These are:
   - **inelastic collapse**: with e < 1, infinitely many collisions in finite time are
     possible. Without gravity, three bodies on a line collapse when e < 7 − 4√3 ≈ 0.072
     (McNamara and Young 1992), a proved threshold to test against (with e = 0, three blocks
     stick at once). An event budget stops the run, and the run says so.
   - **simultaneous contacts** (Newton's cradle with touching balls): the outcome depends on a
     modelling rule (pairwise in sequence or simultaneous), so that rule must be stated, and
     touching or overlapping starts must be refused or handled by that rule.
   - **grazing contacts**: the contact-time quadratic is ill-conditioned there, and it is
     solved with the numerically stable root formula.
   - **stale events and float drift**, the two classic engine failures: after a collision,
     every predicted event involving those bodies is invalidated (per-body collision counters,
     Rapaport); and after a move to a float contact time a pair can sit about ε inside contact,
     so a root is accepted only if the pair is approaching (r·v < 0), and tiny overlaps are
     clamped with a stated bound. Every event leaves bodies touching, so this is the general
     case, not a start-only refusal.
   (e) **Orbits have an exact reference: Kepler's equation.** The two-body problem reduces to
   one body of reduced mass in the relative coordinate. The position at time t comes from
   M = E − e sin E (elliptic), solved by Newton's method from a safe start, with a
   high-precision `decimal` bisection as the root-finder's reference (Murray and Dermott, *Solar
   System Dynamics*, ch. 2). The start (for example E₀ = π, which converges for all e < 1) and
   the largest allowed e are fixed in 4.3's plan, with the tolerance scaled by the conditioning
   1/(1 − e cos E). The other steps are checked independently: periapsis and apoapsis distances
   a(1 ± e), apoapsis at t = T/2, and the circular limit. The conserved quantities are the energy, the angular momentum and the
   Laplace-Runge-Lenz vector (its direction fixes the orbit's orientation). Kepler's three
   laws are tests: equal areas follow from constant L; T² = 4π²a³/(G(m₁ + m₂)) for the period,
   where a is the semi-major axis of the relative orbit.
   (f) **Long-run integrator studies have proved behaviour to test against.** These are:
   - Velocity Verlet and symplectic Euler conserve **angular momentum exactly** (in exact
     arithmetic) for central forces; in floats the test bound grows with the step count (n·ε);
   - their energy error stays **bounded** over exponentially long times, while RK4's drifts
     (Hairer, Lubich and Wanner, *Geometric Numerical Integration*, ch. IX);
   - phase (timing) error grows linearly for symplectic methods.
   The 2.4 driver (`numerics/fixed_step.py`, `numerics/workbench.py`) is reused: orbits are
   the third time-stepping model on it, as the capability map says.
   (g) **Kinetic theory is a statistics problem on top of a validated engine.** The tests are:
   - pressure from the momentum given to the walls, against the 2-D ideal gas law PA = NkT in
     the dilute limit, with the reachable area (L − 2r)², and at finite density against an
     **approximate** equation of state (Henderson's; only the second virial coefficient
     B₂ = πσ²/2 is exact), with the tolerance justified;
   - the speed distribution of an isolated N-disc box against the exact **finite-N
     (microcanonical)** law ∝ v(1 − mv²/2E)^(N−2), which tends to 2-D Maxwell-Boltzmann as N
     grows, using samples spaced to be nearly independent; a goodness-of-fit test (`scipy.stats`,
     already a dependency) at a stated false-alarm rate (the 3.6 precedent).
   This is why 4b waits for 4.2.
2. **Citations.** The sources above (Rapaport; Galperin 2003; McNamara and Young 1992; Murray
   and Dermott; Hairer, Lubich and Wanner; Goldstein, *Classical Mechanics*) are cited from
   standard references. None has been re-read in this session, so each step plan verifies the
   formula it uses before building.

## Cross-step architecture decisions
Each: options, **choice**, reason. To reverse one, edit the decision before the owning step's
plan tick; after that, edit that step's plan.

- **Q1. One event-driven collision engine, pure and dimension-aware.** (a) **`physics/collisions/`
  with a pure engine: discs of radius rᵢ and mass mᵢ in a 1-D line or a 2-D box with
  reflecting walls, the next event by exact contact times, and a per-pair restitution e**; 1-D is
  a model of its own (`physics.collisions.line`, which allows `Fraction` references and the π
  check), and 2-D is another (`physics.collisions.discs`). (b) Two separate engines. (a) is
  one engine with two real users and the gas as the third (the shared-abstraction rule is met
  inside one lab, as with `physics/sweep_checks.py`).
- **Q2. A stated simultaneous-contact rule.** (a) **Collisions resolve as instantaneous pairs in
  time order. Events within a tolerance of each other are resolved in a fixed, stated order, and
  the run reports that it happened. A start with touching or overlapping bodies is refused.**
  (b) A simultaneous impulse solver (a linear complementarity problem; too much for this phase).
  Newton's cradle is then shown with small gaps, and the page explains why.
- **Q3. Work and pathologies are budgeted.** `WorkBudget` caps events × bodies before the run;
  reaching the event cap ends the run normally with "stopped at the event cap" (a stop inside the
  engine, not `WorkBudget`'s exception, which refuses a request before it starts). If the gaps
  between events shrink by a stated test, or fall below about ε·t, the page says "looks like
  inelastic collapse": a **heuristic** label, not a proof. The cost per event is O(N²) pair checks
  without cells, which the budget counts. Body counts are bounded in each step plan (small in
  4.1-4.2, larger in 4b).
- **Q4. Bookkeeping is part of the response.** Each event records its time, the pair, the impulse,
  ΔKE (exactly zero for e = 1, ½μ(1 − e²)v_rel² otherwise) and the total momentum. Per-run checks
  compare the total momentum and energy change against the sum of the event terms, with rounding
  bounds in ε.
- **Q5. Orbits reuse the 2.4 driver.** `physics.orbits.two_body` (exact, Kepler) and an orbit
  problem on `numerics/workbench.py` for the integrator comparison
  (`physics.orbits.integrators`). L and the LRL vector are derived quantities, so the workbench
  gains an invariant-error function beside its energy envelope (its `ErrorGroup` compares state
  components only). No new driver is written. Long runs reduce the mean anomaly carefully, as 4.4's
  plan states.
- **Q6. Units.** (a) **SI inputs with named presets** (for example the Earth around the Sun, and
  a satellite in low Earth orbit), with G from CODATA 2018 and the preset values cited in the
  step plan; (b) dimensionless units (GM = 1). (a) matches IB Physics (D.1 gravitational
  fields) and the projectile pages. Internally, the tests may use scaled variables, and the
  plan states how.
- **Q7. Animation reuses the 2.6 player with new scenes.** New SVG components `CollisionScene`
  (4.1, extended in 4.2) and `OrbitScene` (4.3), beside the existing two; no new package. The
  response holds samples on a uniform grid **plus every event time**, each sample exact (motion
  is straight-line between events). The player keeps decision 23's sample-and-hold over returned
  samples, so every collision is drawn and no frame is interpolated.
- **Q8. Kinetic theory (4b) is a study on the 4.2 engine**, a model of its own
  (`physics.kinetic.gas`, P1 of Phase 3 by analogy). Random initial states use the 3.6 seed
  rule (PCG64 from a user-visible seed).

## Steps
| Step | Outcome; models, endpoints, pages | Independent references | Risk | Slices | Depends on |
|---|---|---|---|---|---|
| 4.1 | 1-D collisions `physics.collisions.line`: up to a few blocks on a line, optional walls, restitution e ∈ [0, 1], event table, momentum and energy bookkeeping, position-time diagram and animation (`CollisionScene`); `POST /api/v1/physics/collisions/line/simulate`; `/physics/collisions` | closed-form two-body outcome; equal-mass exchange; Galperin's count against ⌈π/θ⌉ − 1 in `decimal`; centre-of-mass invariance without walls; the three-body collapse threshold 7 − 4√3; a short `Fraction` replay (rounding only) | risky (core, limits) | 5 | Phase 2 (player, budget) |
| 4.2 | 2-D discs `physics.collisions.discs` in a box: contact times from the stable quadratic, impulse along the line of centres, wall reflections, bookkeeping, animation; `POST /api/v1/physics/collisions/discs/simulate`; a 2-D view on `/physics/collisions` | 90° rule (equal masses, elastic); head-on reduces to 4.1; momentum and energy to rounding bounds; time reversal and a `decimal` replay over short runs with tolerances from the error growth | risky | 5 | 4.1 |
| 4.3 | Two-body orbits `physics.orbits.two_body`: exact positions from Kepler's equation for bound orbits (e < 1), both bodies about the barycentre, energy, L and LRL shown, Kepler's laws checked per run, animation (`OrbitScene`); `POST /api/v1/physics/orbits/two-body/simulate`; `/physics/orbits` | Kepler's equation against `decimal` bisection; distances a(1 ± e) and apoapsis at T/2; vis-viva; T² ∝ a³; equal areas; circular limit e → 0 | risky (core) | 4-5 | Phase 2 (player) |
| 4.4 | Long-run integrator comparison `physics.orbits.integrators` on the 2.4 driver: Euler, RK4, symplectic Euler, velocity Verlet over many periods; energy, L and phase error against the 4.3 exact orbit; `POST /api/v1/physics/orbits/integrators`; a panel on `/physics/orbits` | exact Kepler orbit (4.3); L conserved exactly by the symplectic methods (a proved result, tested to rounding); bounded energy error against RK4's drift; convergence orders | risky (numerics) | 4 | 4.3, 2.4 |
| 4b (4.5) | Kinetic-theory gas `physics.kinetic.gas` on the 4.2 engine: N discs from a seeded state; pressure from wall impulses, temperature from KE, speed histogram; `POST /api/v1/physics/kinetic/gas/simulate`; a page `/physics/gas` (or a panel, decided in its plan) | 2-D ideal gas law in the dilute limit; an approximate hard-disc equation of state, labelled so; the finite-N speed law by a goodness-of-fit test on spaced samples; equipartition | risky (stats, limits) | 5 | 4.2 validated |

## Forks for the author
Each: the options, the **recommended choice taken**, and how to reverse it.
1. **Step split and order.** (a) **five steps as above: collisions (1-D, then 2-D), orbits, the
   integrator study, then the gas**, in the phase paragraph's order; (b) orbits first (no
   dependency forces it, but it reorders the roadmap, so it is the author's call); (c) merge 4.1
   and 4.2. Reverse: edit the step table before 4.1's plan tick.
2. **Is 4b in this phase?** (a) **yes, as the last step, gated on 4.2 being validated** (the
   phase paragraph names it); (b) leave it for after Phase 4 (it is tagged Ext in the
   capability map). Reverse: drop the row before its plan tick.
3. **Simultaneous contacts** (Q2): (a) **pairwise in a stated order, touching starts refused**;
   (b) a simultaneous impulse solver. Reverse: in 4.1's plan.
4. **Units** (Q6): (a) **SI with cited presets**; (b) dimensionless. Reverse: in 4.3's plan.
5. **Orbits beyond bound ellipses.** (a) **bound orbits (e < 1) only in 4.3, with escape speed
   shown as a number**; (b) parabolic and hyperbolic orbits too (a different Kepler equation
   each). Reverse: in 4.3's plan.
6. **1-D and 2-D as separate models** (Q1): (a) **two models on one engine**; (b) one model with
   a dimension option. Reverse: in 4.1's plan.

## Risks
- **Event-driven edge cases** (grazing, simultaneous and repeated contacts, stale events, float
  drift into contact, bodies left touching mid-run, as with e = 0): the step plans name each one
  with a test; the simultaneous-event tolerance is relative to t, with its value set in 4.1's
  plan; refusals say what to change.
- **Unbounded work**: inelastic collapse and large N. Budgets are charged before the run (Q3).
- **Kepler near e → 1**: Newton's method needs a safe start. The 4.3 plan states it and tests
  it against the `decimal` reference up to the allowed e.
- **Statistical tests** (4b) are random. Fixed seeds make them deterministic, with stated
  false-alarm rates.
- **Citations** are from memory until each step plan verifies them.

## Out of scope / Not done
- The Orbits Ext items (Hohmann transfer, the three-body figure-eight).
- Charged particles.
- Rotation and friction in collisions (smooth discs only).
- Gravity in the collision engine.
- The open Projectile Core items.
- Track A's A2.

Review items (2026-12-02, worth doing, not applied at phase level): cell lists for large N
(4b's plan decides); a minimal independent reference implementation for 1-D beside the
`Fraction` replay (4.1's plan decides); Danby's start for Kepler as an alternative to E₀ = π.

## Genuine stops found
None, provided the author approves the step split:
- no new dependency (`backend/pyproject.toml:7-13`, `frontend/package.json:22-27`: NumPy,
  SciPy and `decimal` cover the engine and the statistics; the two new scenes are SVG
  components beside the existing ones);
- no roadmap reorder (the paragraph's order is kept; 4b stays last and gated);
- Track A untouched;
- no auth, network or new kind of stored data;
- no guard-rail file touched.

Two forks would become stops if reversed: 1(b) reorders the roadmap, and 2(b) removes 4b from
this phase. Both are the author's call.
