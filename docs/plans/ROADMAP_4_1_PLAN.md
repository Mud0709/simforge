# Roadmap 4.1 plan: 1-D collisions (`physics.collisions.line`)

Status: **plan, reviewed** (2026-12-03; 3 reviewers, must-fix applied, see Review record). Phase plan: `docs/plans/ROADMAP_4_PHASE_PLAN.md`
(Q1-Q4 and Q7 apply; forks 3 and 6 taken there). It touches the scientific core, inputs and
limits, so it gets 3 reviewers before any build.

## Scope
Up to 4 blocks on a line, an optional wall at each end, and restitution between blocks and at
the walls. An event-driven engine gives the exact motion. The page shows an event table, momentum
and energy bookkeeping, a position-time diagram and an animation, at `/physics/collisions`. Units
are SI. **Out:** 2-D (4.2), gravity, friction, a simultaneous impulse solver (phase fork 3),
blocks passing through each other.

## Decisions
- **D1. The state and the events.** Block i has a mass mᵢ (kg), a width wᵢ (m), the position of
  its left edge xᵢ (m) and a velocity vᵢ (m/s), and the blocks are ordered left to right. On a line
  only **neighbours** can touch. The candidate events are therefore the adjacent pairs (i, i+1),
  with gap gᵢ = x_{i+1} − (xᵢ + wᵢ) and closing speed cᵢ = vᵢ − v_{i+1}, plus the outer blocks
  and their walls. An event exists only if c > c_min = 4ε·max|v| (approaching by more than
  rounding), and its time is t + max(g, 0)/c.
  With N ≤ 4 there are at most 5 candidates, so after every event all of them are recomputed. No
  event queue is kept, which means no event can go stale (the phase plan's stale-event failure
  cannot happen).
- **D2. The collision rule** (restitution e between blocks, e_w at the walls, both in [0, 1]):
  - **pair:** vᵢ′ = ((mᵢ − e m_{i+1})vᵢ + (1 + e)m_{i+1}v_{i+1})/(mᵢ + m_{i+1}), and symmetrically
    for v_{i+1}′. This is computed in the stable form vᵢ′ = vᵢ − (1 + e)μ c/mᵢ, with
    v_{i+1}′ = v_{i+1} + (1 + e)μ c/m_{i+1}, impulse J = (1 + e)μc and μ = mᵢm_{i+1}/(mᵢ + m_{i+1});
  - **pair with e = 0:** both blocks take the common velocity (mᵢvᵢ + m_{i+1}v_{i+1})/(mᵢ + m_{i+1}),
    computed once, so their closing speed is exactly 0 and no zero-length repeat follows;
  - **wall:** v′ = −e_w v, with a **signed** impulse J = (1 + e_w)m|v| at the left wall (pushing
    in the +x direction) and −(1 + e_w)m|v| at the right wall.
  Each event records its time, the pair or wall, the signed impulse, ΔKE, the velocities after it
  and the total momentum (phase Q4).
- **D3. Float drift and simultaneous events.** Positions are never stepped forward event by
  event. Each block keeps an anchor (x_k, t_k) from its last event, and x(t) = x_k + v(t − t_k), so
  rounding does not build up over the events. After the move to an event time, the colliding
  pair is set exactly into contact (the right block is placed at xᵢ + wᵢ), and any other gap is
  clamped at 0 if it comes out within −δ_g. Here δ_g = 8ε·(|x| + w + |v|t) is a stated rounding
  bound; anything more negative is an engine error, and CL-C3 counts it. Events within
  τ = 4ε·max(t, 1) + 8ε(|x| + w)/c of each other (the time error from rounding in the gap)
  are **simultaneous**. They are resolved **one pair at a time,
  from left to right**, and all candidates are recomputed after each one. The run counts these
  as `simultaneous_events` and the page says the order is a modelling rule (Newton's cradle with
  touching blocks depends on it). A start where any gap is ≤ 0 is refused.
- **D4. Stopping.** The run stops at whichever comes first:
  - the duration T: `stopped_reason = "duration"`;
  - `max_events`: `"event_cap"`;
  - a "no more events" state, when nothing is approaching and no wall is ahead: `"no_more_events"`,
    with the time stated.
  In a dissipative run (e < 1 or e_w < 1), if 10 or more consecutive events fall within τ of one
  instant, or 10 consecutive non-zero intervals between events **and** the closing speeds each
  shrink by a factor below 0.9 (zero intervals are counted only by the first rule), the page shows
  "looks like inelastic collapse". The flag latches once it is set. It is a **heuristic** label,
  not a proof. *Build change (2026-12-03):* the first thresholds (50 and 20, intervals only) also
  fired on elastic π-billiard runs, whose intervals shrink too; requiring dissipation and
  shrinking closing speeds removed that, and 10/10 still flags the e = 0.05 test run.
- **D5. Output size.**
  - `samples`: an even grid of `n_samples` times, plus every event time, while the number of
    events is at most 2,000. Each sample is exact, because motion is straight-line between
    events. Above 2,000 events the samples are the grid only, and the page says frames may skip
    collisions. The π-billiard preset at 1 : 10⁶ (3,141 events) is above this cap, so it always
    gets grid-only frames, and its preset text says so. Samples are produced in one merged pass
    over the grid and the events. The player keeps decision 23's sample-and-hold. These samples
    are exact rather than "numerical solver output", so decision 31 states the new label. When
    the player's rate makes it skip samples, the scene's caption still counts every collision up
    to the time shown, so a collision between two frames is not lost (*build change, 2026-12-03:*
    a count in the caption rather than an extra drawn frame, which would need the shared player
    to change).
  - `events`: the first 2,000 rows, plus `events_total`.
- **D6. Budget.** The work is `max_events × N`, at most 2·10⁵ from the schema bounds, charged
  through `WorkBudget` before the run, so a request over the budget is refused (defence in
  depth, tested with an injected smaller limit).
- **D7. Inputs** (strict schema, finite values, bounds as limits on work, not claims):
  - 1 ≤ N ≤ 4; mᵢ ∈ [10⁻², 10⁶] kg, so the mass ratio is at most 10⁸ (Galperin's count is
    tested up to 10⁶ and allowed, untested, at 10⁸); wᵢ ∈ [10⁻³, 10³] m;
    |xᵢ| ≤ 10⁶ m; |vᵢ| ≤ 10⁴ m/s;
  - walls optional, each a position (left < right, with the blocks between them);
  - e, e_w ∈ [0, 1];
  - T ∈ (0, 10⁶] s; `max_events` ∈ [1, 50,000]; `n_samples` ∈ [2, 2,001];
  - presets served as data: equal masses; Newton's cradle with gaps; the π billiard (1 : 100ᴺ,
    n = 0-3); an inelastic pair; three blocks below the collapse threshold (e = 0.05), whose
    text says a float run can only suggest collapse, not show it.
- **D8. Summary and replay.** The stored summary is:
  - `events_total`, `wall_events`, `simultaneous_events` and `stopped_reason`;
  - `t_end`, the final velocities, the total momentum P_end, the kinetic energy KE_end, the sum of
    the wall impulses, ΔKE_total and the `collapse_flag`.
  The replay rules: the counts, `stopped_reason` and the flag **exact**; the values relative
  10⁻⁹ with an absolute floor of 10⁻⁹·(a scale from the validated inputs, Σm·max|v₀| for momentum and ½Σm·max|v₀|² for
  energy: upper bounds, since e ≤ 1 never adds kinetic energy). This is an
  engineering tolerance, not a proved bound: a last-bit change could reorder a near-simultaneous
  pair, and then the replay honestly says "differs".
- **D9. Per-run checks.**
  - **CL-C1, momentum bookkeeping:** P_end − P_0 = Σ wall impulses, within
    8ε·(events + 1)·Σ mᵢ|vᵢ|max. Block-block events conserve momentum exactly in exact arithmetic.
  - **CL-C2, energy bookkeeping:** KE_end − KE_0 = Σ ΔKE_event, within the same form of bound on
    KE.
  - **CL-C3, no overlap:** every gap after every event is ≥ −δ_g (between events the motion is
    straight lines, so a gap is smallest at an event).
  - **CL-C4, centre of mass:** between wall events, the centre-of-mass velocity is constant
    within the rounding bound.
  All four bounds are **engineering** bounds (generous constants, stated), not derived.

## Reference formulas (independent of the code; proved here or cited)
- **R1** The two-body outcome in D2's first form. It conserves momentum, the relative velocity
  reverses with factor e, and ΔKE = −½μ(1 − e²)c². Algebra: substitute and expand.
- **R2** Equal masses with e = 1 exchange velocities. Newton's cradle with gaps passes the
  velocity along the line.
- **R3 Galperin's count.** A block m₁ is at rest between a wall and a heavier block m₂ = 100ⁿm₁,
  which moves towards it, with every collision elastic. The total number of collisions, wall
  bounces included, is ⌈π/θ⌉ − 1 with θ = arctan√(m₁/m₂) (Galperin 2003). Checks: equal masses
  give 3; 1 : 100 gives 31. The reference value is computed in `decimal` at 50 digits. `decimal`
  has no arctan or π, so π comes from Machin's formula, and arctan from its Taylor series for
  x = √(m₁/m₂) ≤ 1 (after halving the argument when x > 0.5). The truncation error is below the
  first omitted term, which is stated in the test.
- **R4 Three-body collapse threshold.** Take equal masses with alternating collisions (1,2), (2,3),
  and let the relative velocities be u = v₁ − v₂, w = v₂ − v₃, with k = (1 + e)/2. Then:
  - collision (1,2) maps (u, w) → (−eu, w + ku), and (2,3) maps (u, w) → (u + kw, −ew);
  - one round is M = [[k² − e, k], [−ek, −e]], with tr M = k² − 2e and det M = e²;
  - the eigenvalues are real iff k²(k² − 4e) ≥ 0, that is e² − 14e + 1 ≥ 0, that is
    **e ≤ 7 − 4√3 ≈ 0.0718**.
  McNamara and Young (1992) show that this is the condition for collapse, and this plan does not
  re-prove that step. The tests use the derived map; the collapse claim itself is labelled
  "cited". Above the threshold M rotates by φ with cos φ = (k² − 2e)/(2e) while it shrinks, so
  close to 7 − 4√3 many rounds pass before the blocks separate, and float resolution runs out.
  The tests therefore use e = 0.05 (below) and e = 0.1 (above, φ ≈ 59°). The initial conditions
  are stated in the test and give an alternating (1,2), (2,3) sequence.
- **R5 Centre of mass.** With no walls, x_cm(t) = x_cm(0) + (P/M)t exactly, for any e.
- **R6 `Fraction` replay.** The same algorithm in exact rationals: the inputs are exact binary
  fractions, and every time and velocity stays rational. This checks **rounding only**, not the
  logic. N ≤ 3 and ≤ 40 events, because the denominators grow.

## Tolerances
Float against R1, R2 and R5: relative 8ε per event chained over the event count (a bound per test,
justified in a comment). Gaps lose precision to cancellation when |x| ≫ w, so tolerances on event
times include 8ε(|x| + w)/c. Counts against R3 must match exactly for N = 0-3 (1 : 1 to 1 : 10⁶). A
miss at a larger ratio is a finding, not a loosened test. Against R6, the times and velocities stay
within the event-count-scaled bound.

## Slices (test-first with `tdd`)
### Slice 1: engine, model, presets, checks (risky: scientific core; `test-writer` with `model: opus`, main session builds, 1 `reviewer`)
Package `backend/src/simforge/physics/collisions/` (`engine.py`, `schemas.py`, `model.py`; the
presets live in `schemas.py`).
**Acceptance.** `cd backend && uv run pytest tests/physics/test_collisions_line.py -q`
1. R1-R6 hold on asymmetric masses and widths, e and e_w ∈ {0, 0.3, 1}, with and without walls;
   the wall impulses are signed and CL-C1 passes with both walls.
2. Galperin's counts equal R3 for n = 0-3. The R4 map's eigenvalues change from real to complex
   at 7 − 4√3; the engine's (u, w) after one (1,2), (2,3) round equals M·(u, w); a run at e = 0.05
   ends with the collapse label, and one at e = 0.1 ends with a finite count.
3. Simultaneous events resolve left to right and are counted. A touching start is refused. No
   sample overlaps beyond δ_g. A touching chain with e = 0 (4 blocks, masses from 10⁻² to 10⁶)
   resolves in at most N² events at that instant.
4. Mutants fail: (1 + e) replaced by (1 + e²) (tested at e = 0.3), mᵢ and m_{i+1} swapped in the
   impulse, a wall impulse dropped from the bookkeeping, a wall impulse's sign dropped, contact
   snapping removed (*build change:* caught by the exact contact identity x_{i+1} = xᵢ + wᵢ,
   since the error it leaves is within δ_g and the overlap check cannot see it).
5. The budget refuses before any work with an injected smaller limit.

### Slice 2: API, registry, golden, contract (risky: inputs and limits; `test-writer`, main session builds, `/security-review`)
`POST /api/v1/physics/collisions/line/simulate` and `GET .../line/info` (with the presets); a
`ModelEntry` with D8's rules; the registry, `outputs.py` and a golden case appended.
**Acceptance.** `cd backend && uv run pytest tests/physics/test_collisions_line_schemas.py tests/api/test_collisions_api.py tests/api/test_collisions_line_limits.py tests/api/test_registry.py tests/api/test_golden_digests.py -q`, then from the root `make api-types && git diff --exit-code frontend/src/lib/api` **before** committing the regenerated files.
1. Requests are refused with a message for: unknown fields, N = 0 or 5, bounds and non-finite
   values, walls out of order or not around the blocks, overlapping or touching starts. An
   over-size body gets 413. The budget refuses an over-limit request at the API with a smaller
   injected limit (`test_collisions_line_limits.py`).
2. A saved run replays "identical", and every summary field has exactly one rule.
3. The other golden digests are unchanged.

### Slice 3: the page and the scene (routine; `test-writer`, main session builds)
`/physics/collisions`:
- a form with a preset picker and a block table (1-4 rows), plus walls, e, e_w, T, `max_events`
  and `n_samples`;
- results: the event table (first rows and total), a position-time diagram (lines through the
  exact samples), momentum and kinetic energy against time, the checks, the stop reason with the
  collapse label, CSV;
- `CollisionScene` (SVG blocks and walls) in `AnimationPlayer`;
- the 1.6 wiring: the response union (`lib/api/models.ts`), the CSV tables
  (`lib/export/tables.ts`), **no** reference overlay (`lib/reference/overlay.ts`: a comment saying
  why), stored fields (`lib/reference/compare.ts`), reopening (`lib/runs/pages.ts`), and a case in
  `e2e/stored-fields.spec.ts`.
**Acceptance.** `cd frontend && npx vitest run src/components/CollisionsLab.test.tsx src/components/animation/scenes.test.tsx src/lib` and `CI=1 npx playwright test e2e/collisions.spec.ts e2e/stored-fields.spec.ts --trace off`.
1. The π-billiard preset at 1 : 100 shows 31 collisions, and the momentum bookkeeping balances.
2. The inelastic pair shows the ΔKE of R1 in the table.
3. A run reopens with its inputs, and the CSV holds the events and the samples.
4. The collapse label, the simultaneous-events note and the "frames may skip collisions" note
   each appear when they apply; the scene's caption counts a collision it passes over.

### Slice 4: docs, guide, brief (routine: main session)
- `SCIENTIFIC_VALIDATION.md`, `ARCHITECTURE.md` (decision 31), `ROADMAP.md` 4.1 ✅, `README.md`;
- Physics guide Part 24 (~250 lines, with checkpoints and exercises without solutions): events,
  not time steps; restitution; the bookkeeping; Galperin's π; inelastic collapse as a limit of the
  model;
- brief `docs/briefs/4.1.md`.
**Acceptance.** `python3 scripts/doc_index.py --check`, `python3 scripts/check_excerpts.py`, then
`scripts/run_logged.sh check 'scripts/check.sh --e2e'` green once.

## Risks
- **Near-simultaneous events** reorder under a last-bit change. The rule is stated, and replay can
  honestly say "differs".
- **Galperin at large ratios**: rounding could change the count. It is tested only up to 1 : 10⁶.
- **Collapse detection is a heuristic** (D4), and it is labelled as such.

## Out of scope / Not done
Sticky pairs merged into one body (*build change, 2026-12-03:* with e = 0 a colliding pair and
every touching neighbour still closing on it take one common velocity in one event, the limit of
the cascade of sticking collisions; a touching chain had taken 70 events without it, but the
blocks are still separate bodies afterwards; after the slice review, a stuck group driven into a
wall rests in one event when the cascade's ratio (M − (1 + e_w)m_wall)/M is ≥ 0, and each event's
ΔKE comes from its formula so that CL-C2 compares two routes); a minimal second reference implementation beside R6 (the closed forms R1-R5 check the
logic).

## Forks for the author (recommended option taken)
- D3 resolves simultaneous events left to right; the alternative is refusing such runs.
- D5 caps output at 2,000 events, then shows grid-only frames; the alternative is a lower
  `max_events`.
- D7 allows N ≤ 4 and mass ratios up to 10⁸.
- One e for every block pair (phase Q1 allows one per pair). The alternative is a per-pair e, which
  adds a matrix input; it can come later as v1.1.0.
- Four slices, where the phase plan estimated 5: the engine and the model share slice 1, because
  the engine has only one user until 4.2.
Reverse any of these before slice 1 by editing this plan.

## Review record
Plan review (3 reviewers, 2026-12-03). The must-fix findings were applied:
- **science:** signed wall impulses; the collapse tests decided (e = 0.05 and 0.1, with initial
  conditions stated, and the engine round checked against M); the collapse flag latches, with a
  rule for zero intervals;
- **numerics:** an e = 0 pair takes one common velocity (exact zero closing speed) and
  c > c_min, after an e = 0 touching chain hit the event cap at one instant in a scratch run; one
  consistent mass-ratio bound (10⁸);
- **scope:** `make api-types` run from the root; a limits test file; the 1.6 wiring listed with
  its checks.
Worth-doing items applied: anchored positions; τ including the gap-rounding term; max(g, 0);
grid-only frames for the 1 : 10⁶ preset; one merged sampling pass; arctan and π in `decimal`; the
exponent renamed n; the e = 0.3 mutant; the momentum per event; decision 31's sample label; guide
checkpoints; per-pair e as a fork.
