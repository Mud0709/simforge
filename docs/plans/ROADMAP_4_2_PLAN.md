# Roadmap 4.2 plan: discs in a box (`physics.collisions.discs`)

Status: **plan, reviewed** (2026-12-03; 3 reviewers, must-fix applied, see Review record). Phase
plan: `docs/plans/ROADMAP_4_PHASE_PLAN.md` (Q1-Q4 and Q7 apply; the 4.2 row of the step table). It
builds on 4.1 (`docs/plans/ROADMAP_4_1_PLAN.md`, `physics.collisions.line`), whose rules for
events, simultaneity, budgets and bookkeeping are reused where stated. It touches the scientific
core, inputs and limits, so it got 3 reviewers before any build. **No build until the author says
go.**

## Scope
Up to 8 smooth discs (no friction, no spin) in a rectangular box with four reflecting walls, a
restitution e between discs and e_w at the walls. An event-driven engine gives the exact motion.
The page shows an event table, momentum and energy bookkeeping, the paths of the discs and an
animation, as a second view on `/physics/collisions`. Units are SI. Positions are **centres** (in
4.1 they were left edges).
**Out:** rotation and friction (phase plan, Out of scope), gravity, an open box, a simultaneous
impulse solver (phase fork 3), cell lists and event queues (4b), the gas statistics (4b), per-pair
e (fork 5).

## Decisions
- **D1. The state and the candidates.** Disc i has a mass mᵢ (kg), a radius Rᵢ (m), a centre
  rᵢ = (xᵢ, yᵢ) (m) and a velocity vᵢ (m/s). The box is [0, L_x] × [0, L_y]. Every pair can touch,
  so the candidates are the N(N − 1)/2 pairs and, for each disc, the wall it is heading for in x
  and the one in y (at most 2N). With N ≤ 8 that is at most 44 candidates, so, as in 4.1, **all are
  recomputed after every event** and no event queue is kept (no stale events; the phase plan's
  per-body counters are for 4b's larger N).
- **D2. Contact times.** For a pair, Δr = r_j − r_i, Δv = v_j − v_i, σ = Rᵢ + R_j, b = Δr·Δv,
  a = |Δv|², c = |Δr|² − σ². The centres are σ apart when a t² + 2b t + c = 0.
  - **Approaching:** b < −b_min with b_min = 4ε|Δr|(|vᵢ| + |v_j|): the rounding in Δv comes from
    the discs' own speeds, not from |Δv| (numerics review: after an off-centre hit between fast
    discs a |Δv| floor let the pair collide again at t + 0 until the cap).
  - **Already touching** (c ≤ 0, rounding left the pair a hair inside contact) and approaching:
    the time is 0, set explicitly (the root formula would give a negative time).
  - **Otherwise** the discriminant is computed without cancellation as
    d = aσ² − (Δr × Δv)² (equal to b² − ac; Δr × Δv = ΔxΔv_y − ΔyΔvₓ), which keeps its digits at a
    graze (17 ε against 2.6·10³ ε for b² − ac in a prototype). If d < 0 there is no contact. The
    earlier root is computed as **t = c / (−b + √d)**, never (−b − √d)/a, which cancels when √d is
    close to −b.
  - **Conditioning, stated:** c itself cancels when the pair nearly touches, so the contact time
    has a relative error of about ε(|Δr|² + σ²)/|c| whatever the root formula; that is the
    tolerance R5 uses, not "a few ε".
  - **Walls:** a disc is a wall candidate in x only if |vₓ| > 4ε|vᵢ| (as 4.1's floor); moving left
    it meets x = 0 at t = max(xᵢ − Rᵢ, 0)/(−vₓ), moving right it meets x = L_x at
    t = max(L_x − Rᵢ − xᵢ, 0)/vₓ, and vₓ = 0 gives no x event; likewise in y.
- **D3. The collision rule.** At contact, n̂ = Δr/|Δr| (from i to j) and the normal closing speed
  is u = −Δv·n̂ > 0. With μ = mᵢm_j/(mᵢ + m_j), J = (1 + e)μu, vᵢ′ = vᵢ − (J/mᵢ)n̂,
  v_j′ = v_j + (J/m_j)n̂. Tangential components do not change (smooth discs). ΔKE = −½μ(1 − e²)u².
  Walls reverse the normal component (vₓ′ = −e_w vₓ at the side walls, v_y′ = −e_w v_y at the floor
  and ceiling), with a signed impulse **vector** on the disc and ΔKE = −½mᵢ(1 − e_w²)v_n². Each
  event's ΔKE is recorded from its formula (4.1's CL-C2 lesson). A corner (an x and a y wall at
  the same instant) is two events in the stated order; their outcome does not depend on the order
  (the two components are independent), which a test checks.
- **D4. e ≥ 0.01, not 0** (fork 6). With e = 0 a head-on pair moves on touching, and at a wall it
  starts 4.1's endless bounce-and-stick cascade (about 1,000 same-instant events before the speeds
  underflow, numerics review). 4.1 resolves that with its stuck-group rules; their 2-D version
  (contacts at any angle to the wall) is a model of its own. With e ≥ 0.01 the closing speed
  shrinks by e each round, so a cascade ends in a few events. e = 0 stays in 4.1.
  **Build change (slice-1 review):** the last claim holds between two free discs, not against a
  wall. A disc pressed into a wall or a corner by another, with a small wall restitution, never
  separates: with e_w = 0 each round multiplies the shared speed by about (1 − e)/2 (whole-step
  review), so the cascade runs at one instant until the speeds underflow (about 2,000 events at
  a wall with e = e_w = 0.01, more than 20,000 in a corner). With e_w = 0.1 and e = 0.9 it ends
  in a few events. The run then ends at rest
  ("no more events") or at the event cap, with the collapse label and a note that there is no
  resting-contact rule; a 2-D resting-contact rule is a model decision left to the author. The
  rounding floors now use |vₓ| + |v_y| (|v|² underflowed below about 10⁻¹⁵⁴ m/s and removed
  the floors), a closing speed that underflows to 0 is no approach, and the schema refuses
  touching starts with the engine's own |Δr|² − σ² ≤ 0 test (security review).
- **D5. Float drift: no position correction** (fork 2). Positions are anchors
  x(t) = x_k + v(t − t_k), as in 4.1. Unlike 4.1, a pair is **not** moved into contact after a
  collision: in 2-D a correction must choose a direction and moves the centre of mass. Instead
  (Rapaport's rule) a root is accepted only for an approaching pair (D2), so a pair left a hair
  inside contact is separating and cannot collide again at t + 0. The depth of every pair or wall
  overlap after every event is **measured** against δ_g = 8ε(L + R_max + V·t), with
  L = max(L_x, L_y) and V = √(2KE₀/m_min), a bound on every speed of the run (KE never grows), not
  the current maximum, which shrinks in a dissipative run. A pair drifting together faster than the
  floor gets an event at t = 0; slower drift stays within 8ε·V·t. CD-C3 reports it.
- **D6. Simultaneous events.** As 4.1: candidates within τ of the earliest are resolved one at a
  time at the earliest time, in a stated order (pairs by (i, j), then walls by disc and side, x
  before y). τ = 4ε·max(t, 1 s) + 8ε(L + R_max)/c_eff, where c_eff is the earliest candidate's
  contact normal speed √d/σ (not −b/|Δr|, which overstates it at a graze) floored by b_min/|Δr|.
  The events are counted and the page says the order is a modelling rule. Starts where two discs
  touch or overlap (|Δr| ≤ σ) or a disc touches a wall are refused.
- **D7. Stopping and budget.** Duration, event cap, or "no more events" (only when every disc is
  at rest). The 4.1 collapse heuristic is reused (dissipative runs only). The work is
  `max_events × (N(N − 1)/2 + 2N)`, charged through `WorkBudget` before the run, with
  `max_events` ∈ [1, 20,000]. The limit, `WORK_LIMIT_DISCS`, is set from the worst valid
  request's measured time (target under 2 s on the CI machine; a bare prototype loop took 0.4 s for
  20,000 events, so the real engine is expected near 1-2 s) and sits in a
  `BUILDER MAY SET` block in `discs_model.py`.
- **D8. Inputs** (strict schema, finite values): 1 ≤ N ≤ 8; mᵢ ∈ [10⁻², 10⁶] kg;
  Rᵢ ∈ [10⁻³, 10³] m; L_x, L_y ∈ (0, 10⁶] m, each larger than every disc's diameter; every centre
  more than Rᵢ inside each wall; velocity components |v| ≤ 10⁴ m/s; e ∈ [0.01, 1]; e_w ∈ [0, 1];
  T ∈ (0, 10⁶] s; `n_samples` ∈ [2, 2,001]. Presets served as data:
  - **ninety_degrees**: equal masses, elastic, a target at rest hit with impact parameter β = σ/2
    (β is the perpendicular distance from the target's centre to the incoming line); the paths
    leave at 30° and 60° to the incoming line;
  - **head_on**: two discs on one horizontal line, e = 0.8, for the comparison with 4.1;
  - **wall_bounce**: one disc moving at 30° to the wall's normal, elastic;
  - **inelastic_pair**: e = 0.5, off-centre;
  - **break**: a cue disc into a triangle of 6 discs with small gaps (touching starts are refused,
    and the note says why);
  - **box_of_eight**: 8 equal discs with set velocities, elastic, labelled as a preview with no
    statistics claimed.
- **D9. Output.** As 4.1: samples on an even grid plus every event time while events ≤ 2,000
  (exact samples, decision 31); the first 2,000 event rows (t, kind ∈ {pair, left, right, bottom,
  top}, i, j or null, the impulse vector on i, ΔKE, the velocities after, the momentum vector after,
  simultaneous); `events_total`. The stored summary: the counts, `stopped_reason`, `t_end`, the
  final velocities, P_end (vector), KE_end, the wall impulse sum (vector), ΔKE_total and the
  collapse flag. Replay rules as 4.1 (counts, reason and flag exact; values relative 10⁻⁹ with
  absolute floors from the validated inputs). The engine uses only +, −, ×, /, √ (correctly
  rounded in IEEE 754) and `math.fsum`, so a replay on another machine is bitwise identical; a
  "differs" signals a code change, which in a chaotic system can change the whole event sequence.
  The measured response size of the worst request is recorded (estimate about 1 MB).
- **D10. Per-run checks** (engineering bounds, 8ε × (events + 1) × scale, as a ratio):
  - **CD-C1, momentum (vector):** P_end − P₀ = Σ wall impulses, each component;
  - **CD-C2, energy:** KE_end − KE₀ = Σ formula ΔKE (pairs and walls);
  - **CD-C3, no overlap:** the deepest pair or wall overlap after any event against δ_g;
  - **CD-C4, pair events:** the momentum vector, and the angular momentum Σ mᵢ rᵢ × vᵢ about the
    box's centre, are unchanged at every disc-disc event (the impulse acts along the line through
    both centres, so it exerts no torque about any point).
- **D11. The page.** `/physics/collisions` gains a switch, "On a line" | "Discs in a box", each
  with its own form, results and scene; a reopened run picks the view from its model id.
  Visualisation: the paths of the centres (x against y, equal aspect, through the exact samples),
  momentum components and KE against time; a new `DiscScene` (SVG discs in the box, equal aspect)
  in the 2.6 player, its caption counting collisions as in 4.1 (fork 4).

## Reference formulas (independent of the code; proved here or cited)
- **R1. The pair rule** (D3) conserves momentum and angular momentum, reverses the normal closing
  speed with factor e, keeps the tangential components, and ΔKE = −½μ(1 − e²)u². Algebra: as 4.1
  R1 along n̂; the impulse is along the line of centres, so r × J sums to zero.
- **R2. The 90° rule.** Equal masses, e = 1, target at rest, incoming speed v, impact parameter
  β ∈ (0, σ) (at β = 0 the projectile stops and the product is trivially 0). With sin φ = β/σ, the
  target leaves along n̂ at angle φ to the incoming line with speed v cos φ, the projectile at 90°
  to it with speed v sin φ, so v₁′·v₂′ = 0. Proof: J = m(v·n̂), so v₂′ = (v·n̂)n̂ and
  v₁′ = v − (v·n̂)n̂.
- **R3. Unequal masses: the centre-of-mass deflection.** For an elastic hit, the relative velocity
  turns by θ = π − 2 arcsin(β/σ) in the centre-of-mass frame, for any masses (Goldstein, hard-sphere
  scattering). This tests the geometry with m₁ ≠ m₂.
- **R4. Head-on reduces to 1-D** (e > 0). With every velocity and Δr along x, the outcome equals
  4.1's R1 closed form. As a consistency check (labelled so), a run on one horizontal line matches
  `physics.collisions.line` with left_wall = 0, right_wall = L_x, the same e and e_w, widths 2Rᵢ and
  left edges xᵢ − Rᵢ, within an event-scaled tolerance: 4.1 snaps contacts and computes gaps as
  x_j − x_i − w_i, while 4.2 does not snap and uses √c, so times can differ in the last bits.
- **R5. Reflection and wall times.** With e_w = 1 the angle of incidence equals the angle of
  reflection; with e_w < 1 only the normal component shrinks. A single disc has closed-form wall
  times: the first x hit as in D2, then gaps (L_x − 2R)/|vₓ| for e_w = 1, and for e_w < 1 the
  k-th later gap is (L_x − 2R)/(|vₓ| e_wᵏ), a geometric series; the same in y.
- **R6. The contact time.** (a) The root formula alone, on oblique cases with dyadic coordinates so
  that b, c and d are exact or nearly so, against a 50-digit `decimal` root: within a few ε. A
  case where the naive form (−b − √d)/a fails that bound is shown in the test before the mutant is
  written into the Acceptance (head-on cases are useless here: d = v²σ² exactly). (b) Nearly
  touching pairs (c ≈ 10⁻¹² σ²): within the stated conditioning ε(|Δr|² + σ²)/|c|. (c) Grazes: the
  cross-product discriminant against `decimal`, and the b² − ac form shown to lose digits there.
- **R7. A `decimal` replay.** The same algorithm written separately in the test with 50-digit
  `decimal` (it has `sqrt`), on ≤ 15 events with well separated event times; the float run stays
  within an event-scaled bound. It checks rounding, not the logic.
- **R8. Galilean invariance and time reversal** (phase plan 1(c)). (a) Adding U to every velocity,
  in a box large enough that no wall is hit within T (the box breaks the symmetry), gives the same
  event times and velocities minus U, within a tolerance (Δv is not bitwise the same), for e = 1
  and e < 1. (b) Elastic runs only, no simultaneous events (the order rule is not reversible for
  three-body contacts): reversing every velocity at T and running for T returns to the start
  within an **estimate** built from the run's own events, the product over collisions of
  (1 + 2ℓ_k/(σ cos φ_k)) (ℓ_k the flight before collision k, φ_k its impact angle; walls contribute
  1), times 8ε. Test runs keep cos φ_k ≥ 0.3 and ≤ 10 events. It is labelled an estimate: near a
  graze the factor has no bound.

## Tolerances
Against R1-R3 and R5: relative 8ε per event, chained over the event count, justified in each test.
R6 as stated there (few ε for exact-input roots; the conditioning bound otherwise). R4, R7 and R8:
event-scaled bounds as stated. A miss is a finding, never a loosened tolerance.

## Slices (test-first with `tdd`)
### Slice 1: engine, model, schemas, presets, checks (risky: scientific core; `test-writer` with `model: opus`, main session builds, 1 `reviewer`)
New files in `backend/src/simforge/physics/collisions/`: `engine_discs.py`, `discs_schemas.py`,
`discs_model.py`. 4.1's `engine.py`, `model.py` and `schemas.py` are **not changed**: the disc
model imports 4.1's `_ratio_check` and keeps its own copy of the short collapse heuristic (inline
in 4.1's loop; extracting it would rewrite 4.1's validated engine). A shared module is extracted
only when 4b brings a third user.
**Acceptance.** `cd backend && uv run pytest tests/physics/test_collisions_discs.py tests/physics/test_collisions_discs_schemas.py tests/physics/test_collisions_line.py tests/physics/test_collisions_line_review.py -q`
1. R1-R3 and R5 hold on unequal masses and radii, e ∈ {0.01, 0.3, 1}, e_w ∈ {0, 0.3, 1}; the 90°
   rule on three impact parameters; angular momentum unchanged at pair events; a corner hit gives
   the same outcome in either order; the wall impulses are signed vectors and CD-C1 passes on every
   preset.
2. R6 (a)-(c) as stated, and the naive-root and b² − ac mutants each fail a case shown to separate
   them.
3. R4, R7 and R8 hold within their stated bounds.
4. Simultaneous events resolve in the stated order and are counted; touching starts are refused;
   e < 0.01 is refused; no overlap beyond δ_g after any event.
5. Mutants fail: (1 + e) → (1 + e²); the tangential component changed (CD-C4's angular momentum
   catches it); the approach test removed (a zero-time repeat); the approach floor built from |Δv|
   (an off-centre hit between two discs moving together at 10⁴ m/s, e = 0.01, repeats at t + 0); a
   wall impulse's sign dropped; ΔKE taken as a KE difference after a wrong rule (CD-C2 sees it).
   The budget refuses before any work with an injected limit.

### Slice 2: API, registry, golden, contract (risky: inputs and limits; `test-writer`, main session builds, `/security-review`)
`POST /api/v1/physics/collisions/discs/simulate`, `GET .../discs/info` and `GET .../discs/presets`;
a `ModelEntry` with D9's rules; the registry, `outputs.py`, a golden case appended.
**Acceptance.** `cd backend && uv run pytest tests/api/test_collisions_discs_api.py tests/api/test_collisions_discs_limits.py tests/api/test_collisions_api.py tests/api/test_registry.py tests/api/test_golden_digests.py -q`, then from the root `make api-types && git diff --exit-code frontend/src/lib/api` before committing the regenerated files.
1. Refusals with a message: unknown fields, N = 0 or 9, bounds and non-finite values, e < 0.01, a
   disc not inside the box, touching or overlapping starts, a box smaller than a disc; 413 for an
   over-size body; the budget refuses at the API with an injected smaller limit, before the engine
   runs.
2. The worst valid request completes within the measured limit; its time and response size are
   recorded in `SCIENTIFIC_VALIDATION.md`.
3. A saved run replays "identical"; every summary field has exactly one rule; a tampered stored
   summary gives no 500 from this model's headline.
4. Every other golden digest, 4.1's included, is unchanged (identical, not only within tolerance).

### Slice 3: the view and the scene (routine; `test-writer`, main session builds)
Files: `CollisionsLab.tsx` (the switch; `PAGE_MODELS` grows to both ids and branches on
`run.model_id`, as `OscillatorLab.tsx` does), a new `DiscsLab.tsx` and `DiscsResults.tsx`,
`animation/DiscScene.tsx`, `lib/collisions/discs_fields.ts` (built with `spec()` from
`lib/fields.ts`), and the 1.6 wiring: `lib/api/models.ts`, `lib/export/tables.ts`,
`lib/reference/overlay.ts` (no overlay, with a comment why), `lib/reference/compare.ts`,
`lib/runs/pages.ts` (`"physics.collisions.discs": "/physics/collisions"`), and a case in
`e2e/stored-fields.spec.ts`.
**Acceptance.** `cd frontend && npx vitest run src/components/DiscsLab.test.tsx src/components/CollisionsLab.test.tsx src/components/animation/scenes.test.tsx src/lib` and `CI=1 npx playwright test e2e/collisions.spec.ts e2e/stored-fields.spec.ts --trace off`.
1. The 90° preset shows paths at a right angle (the page's numbers: v₁′·v₂′ = 0 to rounding).
2. The head-on preset's table matches the line view's for the mapped blocks (R4, within its
   tolerance).
3. A discs run reopens into the discs view and a line run into the line view, each with its
   inputs; the CSV holds the events and samples.
4. The collapse label, the simultaneous-events note and "frames may skip collisions" each appear
   in the discs view when they apply; the line view's tests pass unchanged.

### Slice 4: docs, guide, brief (routine: main session)
`SCIENTIFIC_VALIDATION.md`, `ARCHITECTURE.md` (decision 32: 2-D events, no position correction,
the stable root and its conditioning), `ROADMAP.md` 4.2 ✅, `README.md`; Physics guide Part 25
(~250 lines, vectors at IB level: the line of centres, the 90° rule, the stable quadratic, why 2-D
is chaotic), checkpoints and exercises without solutions; brief `docs/briefs/4.2.md`.
**Acceptance.** `python3 scripts/doc_index.py --check`, `python3 scripts/check_excerpts.py`, then
`scripts/run_logged.sh check 'scripts/check.sh --e2e'` green once.
1. `ROADMAP.md` shows 4.2 ✅ and decision 32 is in `ARCHITECTURE.md`.
2. `SCIENTIFIC_VALIDATION.md` has a `physics.collisions.discs` section with proved, cited, tested
   and observed items, the measured worst time and response size.
3. Guide Part 25 and `docs/briefs/4.2.md` exist; every excerpt matches its source and the index is
   current.

## Risks
- **Chaos.** Long 2-D runs depend on every bit; tests use short runs; replay "differs" after a
  code change is expected and the page says so.
- **A jam against a wall or in a corner** with a small e_w cascades at one instant (D4's build
  change): it can use up the event cap, which stops it with the collapse label and a note.
- **Grazing contacts** are ill-conditioned (a tiny change of β flips hit and miss); R6 tests the
  root and the discriminant, not the physics of a graze.
- **No position correction**: a measured overlap is bounded by D5's argument and reported by
  CD-C3; the run is accepted only while it passes.

## Out of scope / Not done
Rotation, friction and spin; per-pair e; e = 0 for discs (fork 6); open walls; cell lists and event
queues (4b); 3-D.

## Forks for the author (recommended option taken)
1. **A separate 2-D engine module** (`engine_discs.py`) beside 4.1's, instead of generalising
   4.1's engine. This partly reverses phase Q1 ("one engine"): 4.1's validated engine, tests and
   golden run stay untouched, at the cost of two engines with the same structure, so Q1's
   shared-abstraction reason no longer holds and Q8 means 4b builds on `engine_discs.py`.
   Reverse: generalise `engine.py` and re-validate 4.1.
2. **No position correction in 2-D** (D5): the approach test and a measured overlap, instead of
   pushing a pair apart along n̂ after each collision. Reverse: a push-apart rule split by mass.
3. **At most 8 discs** and `max_events` ≤ 20,000, so that all-pairs recomputation stays cheap.
   Reverse: raise them with a queue (4b's job).
4. **One page with a switch** (D11) and a **new `DiscScene`**, rather than a new page
   `/physics/discs` or extending `CollisionScene` (phase Q7 said "extended in 4.2"): the 2-D scene
   shares only the player with the 1-D one, and keeping them apart leaves 4.1's scene tests alone.
   Reverse: a separate page, or one scene with a dimension branch.
5. **One e for every disc pair** (phase Q1(a) allows one per pair); per-pair e is a matrix input,
   possible later as v1.1.0.
6. **e ≥ 0.01 for discs** (D4); e = 0 stays in 4.1, where its stuck-group rules exist. Reverse: a
   2-D stuck-group rule, which is a model decision of its own.
7. **Four slices**, where the phase plan estimated 5, as in 4.1: the engine and the model share
   slice 1.
Reverse any of these before slice 1 by editing this plan.

## Review record
Plan review (3 reviewers, 2026-12-03). The must-fix findings were applied:
- **science:** the contact-time accuracy is set by the conditioning of c, not the root formula, so
  R6 now tests the root on exact inputs and states the bound otherwise; e = 0 in 2-D does need a
  rule (a touching pair reaching a wall cascades), so discs take e ≥ 0.01 (fork 6); the 4.1
  comparison states its mapping and an event-scaled tolerance.
- **numerics:** the approach floor uses the discs' speeds (a prototype showed 49 repeats at t + 0
  with the |Δv| floor); the discriminant uses the cross-product form; the stable root has an
  explicit t = 0 branch for c ≤ 0.
- **scope:** Q7's new scene is a named fork; 4.1's files are not changed (no helper move) and its
  tests and golden digest are in the Acceptance; slice 3 lists its files and keeps the line view's
  tests; slice count, per-pair e, a `BUILDER MAY SET` block, the API budget check and slice 4's
  yes/no checks added.
Worth-doing items applied: angular momentum in CD-C4 and R1; the centre-of-mass deflection (R3);
e_w < 1 wall times; the corner order test; both first-wall cases; the wall ΔKE formula; τ from
the contact normal speed; a wall speed floor; δ_g from a bound on every speed; the time-reversal
estimate per event; bitwise replay across machines; the preset wording.
