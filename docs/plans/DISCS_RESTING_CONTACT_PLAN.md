# Plan: a resting-contact rule for jammed discs (`physics.collisions.discs` v1.1.0)

Status: **built 2026-12-23** (fork 1; changes from the plan in ARCHITECTURE decision 32); plan reviewed (2026-12-04; 3 reviewers, must-fix applied, see Review record). A follow-up to roadmap 4.2
(`docs/plans/ROADMAP_4_2_PLAN.md`, D4's build change and the open decision "jams against walls").
Not a roadmap step: it is built in a project thread when the author says go, not by the autopilot.
It touches the scientific core and the inputs, so it gets 3 reviewers before any build.

## The problem
A disc pressed into a wall (or a corner) by another disc, with a small wall restitution e_w, never
separates: the wall sends it back, its neighbour hits it again, and so on, all at one instant.
With e_w = 0 each round multiplies the speed into the wall by about (1 − e)/2, so the cascade
runs until the speeds underflow (about 2,000 events at e = e_w = 0.01, more than 20,000 in a
corner) and can use up the event cap. 4.2 stops and labels it ("no resting-contact rule"). The
1-D model (4.1) has a rule for its version of this (a stuck group at a wall comes to rest); 2-D has
none, because contacts can be at any angle.

## Scope
When a same-instant cascade is detected, the engine replaces the rest of it with **one
simultaneous, perfectly inelastic impulse on the whole contact network** (every touching pair and
every touching wall at that instant). Afterwards no contact is approaching, so the cascade ends.
**Out:** persistent contact forces (there is no gravity, so contacts never need to stay pressed),
friction, a general simultaneous-impact law with restitution (fork 3), any change for runs without
a jam.

## Decisions
- **J1. The rule (Moreau's perfectly inelastic impact, the "least kinetic energy" rule; cited from
  Brogliato, *Nonsmooth Mechanics*, verified at build).** Write the network as a matrix J: one
  row per contact k, so that (Jv)_k is the contact's normal **separating** speed (for a pair,
  (v_j − v_i)·n̂; for a wall, the velocity component away from the wall). Find impulses λ_k ≥ 0
  such that the new velocities v′ = v + M⁻¹Jᵀλ satisfy, for every contact, (Jv′)_k ≥ 0 (not
  approaching) and λ_k (Jv′)_k = 0 (a contact that separates on its own gets no push). These are the
  optimality conditions of: **minimise the kinetic energy of v′ over all λ ≥ 0**, so the new
  velocities exist and are unique even when λ is not (redundant contacts, as in a corner).
- **J2. What it guarantees (proved in the plan, tested in slice 1).**
  - (a) No contact of the network is approaching afterwards (proved for the exact minimiser; the
    solver of J5 meets it within the floor f of J7).
  - (b) ΔKE = −½ λᵀWλ ≤ 0 with W = JM⁻¹Jᵀ (from λ·Jv′ = 0), recorded as the event's formula ΔKE
    for CD-C2.
  - (c) Pair impulses are equal and opposite along the line of centres: momentum changes only by
    the wall impulses (CD-C1), and the angular momentum about any point changes only by the wall
    impulses' torque (CD-C4 extended).
  - (d) Tangential components at a pair are unchanged in the sense of 4.2: every impulse is along a
    contact normal (smooth discs).
  - (e) On a line with e = 0 the zero velocity is feasible and has the least kinetic energy, so it
    is the unique minimum: the rule gives 4.1's "the stuck group comes to rest"
    (`engine.py`, which needs e = 0 and r ≥ 0). Only the final velocities agree: 4.1 acts at the
    first wall event, this rule after K events. Where 4.1 lets the wall block rebound (r < 0) or
    e > 0, this rule still stops the whole group; R3 tests one such case and the guide says so.
- **J3. It is a model, and how close it is to the cascade.** The rule is not derived from the
  pairwise cascade it replaces. A prototype (2026-12-04) ran the 4.2 engine on seven jams (2 discs
  at 2°, 5° and 10° to the wall's normal, a corner with unequal masses, 3 discs in a row, e from 0.01
  to 0.3, e_w ∈ {0, 0.05}) and the cascade's final velocities matched the rule's to 9 digits
  (**Observed**). No general proof is known to us, so the page calls it "the resting-contact rule
  (a modelling rule)" and slice 1 tests the agreement where a cascade converges (R2).
- **J4. When it applies.** *(Changed when built: see ARCHITECTURE decision 32. "Below half" also
  stopped bouncy rows whose cascade ends by itself.)* All three must hold (numerics review: K alone misfires; an 8-disc
  Newton's cradle with e = 0.99 and no wall has a same-instant run of 27 events and ends on its
  own, and the rule would have made it perfectly inelastic):
  - the engine's same-instant counter reaches K = 10 (`COLLAPSE_SAME_INSTANT`, as 4.1 and 4.2);
  - the contact network touches a wall (a jam needs something to press against);
  - the closing speeds are dying out: the largest normal closing speed among the last 5 events is
    below half the largest among the 5 before.
  The network is every pair with |Δr| − σ ≤ δ_g and every wall with a gap ≤ δ_g, where δ_g is
  4.2's overlap bound (D5). The K pairwise events stay in the table (they are the model's own
  events); a new event row of kind `"jam"` records the rule (time, the discs involved, the total
  wall impulse vector, ΔKE, the velocities after). A cascade that ends on its own never meets the
  rule, so a run without a jam has the same engine events bit for bit.
- **J4b. Cost.** At most 100 jam events per run; the 101st stops the run with a new
  `stopped_reason` `"jam_cap"` and a note. The solver's worst case (J5) times 100 is charged in
  `work_cost` (`discs_model.py`) through `WorkBudget` before the run, and the worst request is
  timed against 4.2's limit (numerics review: a run could otherwise hold about 1,800 jams).
- **J5. The solver: an active-set method (Lawson and Hanson's NNLS)** on the least-squares form
  min ‖M^½v + M^−½Jᵀλ‖² over λ ≥ 0 (fork 2), written in pure Python with a fixed operation order
  and a small Householder QR for each subproblem, so it uses only +, −, ×, / and √ and a run stays
  bitwise reproducible (4.2's D9). It is finite (it ends after a bounded number of active-set
  changes; Lawson and Hanson, *Solving Least Squares Problems*, ch. 23, verified at build), copes
  with a singular W (redundant contacts in a corner) and does not slow down with the mass ratio.
  Projected Gauss-Seidel was the first choice and was dropped (numerics review): with a 0.01 kg
  disc at the wall and a 10⁶ kg disc behind it, it converges at a rate of about 1 − m_light/m_heavy
  and was still at −0.9999 m/s after 10,000 sweeps, where the answer is 0. The tolerances
  (and CD-C5's floor f) are measured against the disc speeds **just before the jam**, not the
  current ones, which shrink to 0 when the answer is rest. A solve that fails its KKT check is
  reported in the event's note and fails CD-C5, never hidden.
- **J6. Inputs and compatibility.** A new input `jam_rule: "none" | "resting_contact"`, default
  `"resting_contact"` (`"none"` keeps 4.2's behaviour, for comparison on the page). The model
  version becomes 1.1.0; the response gains `jam_events` and the event kind `"jam"`; a new preset
  **wall_jam** (two equal discs driven into the left wall, e = 0.01, e_w = 0). **Stored data:** the
  rerun layer refuses a record from another model version (`api/rerun.py`, 409 "run the model
  again"), the stored inputs gain a field (so their hash changes) and every response gains a field
  (so the discs golden digest changes). So **stored 4.2 runs stay viewable but can no longer be
  rerun**, and the discs golden run is re-pinned (fork 1). Only the stored records of this one
  model are affected; no other golden digest changes.
- **J7. A new per-run check, CD-C5:** at every jam event, λ ≥ 0, no network contact approaching
  beyond the floor f, and every pushed contact (λ_k > 0) separating at most at f, so the
  complementarity residual λ_k(Jv′)_k ≤ λ_k·f, with f = 8ε × (the network's size) × the speed
  scale before the jam (J5), justified in the test from the QR's rounding. CD-C1 to CD-C4 include the jam events.

## Reference checks (independent of the code)
- **R1. KKT and the minimum** on random small networks (fixed seed), including mass ratios of 10⁸
  and redundant corner contacts: the engine's solver against `scipy.optimize.nnls` (an independent
  implementation of the same method) on the same least-squares form,
  min ‖M^½v + M^−½Jᵀλ‖² over λ ≥ 0; velocities agree within a bound derived in the test from the
  KKT tolerance and the smallest non-zero eigenvalue of W on the test network (the stopping rule
  alone does not bound the velocity error when W is ill-conditioned), with the networks' condition
  numbers stated.
- **R2. Against the cascade.** On jams where the pairwise cascade converges within the cap
  (e_w = 0, the J3 cases and more angles), the rule's velocities against the cascade's final ones,
  within an event-scaled bound; one case where they would differ (if found) is recorded, not
  hidden.
- **R3. The 1-D reduction.** Discs on one horizontal line driven into a wall: rest, as 4.1's stuck
  group (4.1 run on the mapped blocks with e = 0 where its rule applies).
- **R4. Closed forms.** One disc into a corner: both components to zero. Two equal discs head-on
  into a wall: both stop, ΔKE = −KE. A disc pushed at angle φ to the wall's normal: the normal
  component goes, the tangential stays.

## Slices (test-first with `tdd`)
### Slice 1: the rule in the engine (risky: scientific core; `test-writer` with `model: opus`, main session builds, 1 `reviewer`)
`engine_discs.py` (the trigger, the network, the `"jam"` event), a new pure module
`contact_nnls.py` (the solver), `discs_model.py` (CD-C5, notes, `work_cost`).
**Acceptance.** `cd backend && uv run pytest tests/physics/test_collisions_discs.py tests/physics/test_collisions_discs_jam.py tests/physics/test_collisions_discs_review.py -q`
1. R1-R4 hold within their bounds; CD-C1 to CD-C5 pass on every jam test and every preset.
2. The 4.2 corner and wall jams that hit the event cap now end in fewer than 100 events with
   `jam_rule="resting_contact"`, and are unchanged with `"none"`.
3. Every 4.2 engine test passes unchanged; for a run without a jam the engine's events and
   samples are bitwise identical with either setting (the response still differs by the new
   `jam_events` field).
4. The trigger does not fire on an 8-disc Newton's cradle without a wall (e = 0.99 and e = 0.5),
   nor on any 4.2 preset; it fires on the wall and corner jams. A run past 100 jams stops with
   `"jam_cap"`.
5. Mutants fail: λ allowed negative (contacts pulled together: R4); the complementarity dropped
   (ΔKE too large: CD-C2 and R1); the wall rows' sign flipped; the trigger at K = 1 (pairwise
   events of ordinary runs change: test 3).

### Slice 2: schema, API, replay (risky: inputs; `test-writer`, main session builds, `/security-review`)
`discs_schemas.py` (`jam_rule`, `jam_events`, the event kind, the preset), the route's replay
rules, `make api-types`.
**Acceptance.** `cd backend && uv run pytest tests/api/test_collisions_discs_api.py tests/api/test_collisions_discs_limits.py tests/api/test_registry.py tests/api/test_golden_digests.py -q`, then `make api-types && git diff --exit-code frontend/src/lib/api`.
1. An unknown `jam_rule` is refused; the worst request with the rule on stays inside the measured
   time limit.
2. A stored v1.0.0 discs run gets the 409 "run the model again" (no 500); a new run replays
   "identical".
3. The discs golden run is re-pinned (`uv run python -m tests.api.pin_golden_runs`) and every
   other golden digest is unchanged.

### Slice 3: the view (routine)
`frontend/src/components/DiscsLab.tsx` (a "Resting-contact rule" switch, on by default),
`frontend/src/components/DiscsResults.tsx` (jam rows in the table, a note "jam at t = … resolved
by the resting-contact rule (a modelling rule)"), `frontend/src/lib/collisions/discs_fields.ts`,
`frontend/src/lib/reference/compare.ts` (`jam_rule` among the inputs), `frontend/src/lib/export/tables.ts`
(jam rows in the CSV), a case in `frontend/e2e/stored-fields.spec.ts`. A reopened v1.0.0 run has
no `jam_rule`; the form shows it as `"none"` (what that run used), never the new default.
**Acceptance.** `cd frontend && npx vitest run src/components/DiscsLab.test.tsx src/lib` and `CI=1 npx playwright test e2e/collisions.spec.ts e2e/stored-fields.spec.ts --trace off`.
1. The wall_jam preset shows one jam row and the note; with the switch off it shows 4.2's
   collapse note.
2. A reopened v1.0.0 run shows the rule as off.
3. The CSV holds the jam rows; the line view's tests pass unchanged.

### Slice 4: docs (routine)
`ARCHITECTURE.md` decision 32 amended, `SCIENTIFIC_VALIDATION.md` (the rule as a model, J2 proved,
J3 observed, R1-R4 tested), guide Part 25 (a short section: why the cascade never ends, what the
rule does, why it is a choice), brief 4.2 (one row), HANDOFF's open decision closed.
**Acceptance.** `python3 scripts/doc_index.py --check`, `python3 scripts/check_excerpts.py`, then `scripts/run_logged.sh check 'scripts/check.sh --e2e'` green once.
1. Decision 32 names the rule, its trigger and its label as a modelling rule.
2. `SCIENTIFIC_VALIDATION.md` separates J2 (proved), J3 (observed) and R1-R4 (tested).
3. The HANDOFF decision "jams against walls" is closed; every excerpt matches and the index is
   current.

## Risks
- **The rule could disagree with the cascade** on some network (J3 is observed, not proved): the
  page labels it a modelling rule, and R2 records any disagreement found.
- **The solver on a badly conditioned network** (mass ratios up to 10⁸): an active-set method does
  not slow down, but its rounding grows with the condition number; R1 tests the extremes and CD-C5
  reports any miss.
- **Bitwise replay** of new runs is kept, because the solver uses only correctly rounded
  operations in a fixed order;
  stored 4.2 runs can no longer be rerun (J6).

## Forks for the author (recommended option taken)
1. **Bump to v1.1.0 and accept that stored 4.2 runs can no longer be rerun** (they stay
   viewable; the refusal says "run the model again"), re-pinning the discs golden run. The
   alternative is a compatibility layer that maps a v1.0.0 record onto v1.1.0 with
   `jam_rule="none"` (more code in the shared replay layer, for runs made in the last few days).
2. **Our own Lawson-Hanson NNLS** (finite, robust to mass ratios, bitwise reproducible, about
   80 lines) rather than projected Gauss-Seidel (15 lines, but it stalls at large mass ratios, J5)
   or `scipy.optimize.nnls` in the engine (no code to write, but its arithmetic is not guaranteed
   identical across SciPy versions, so replay would become "within tolerance"; it stays the test
   reference).
3. **Perfectly inelastic for the jammed network** (the cascade it replaces dies out anyway),
   rather than a simultaneous impact law with restitution (several competing laws, none standard).
4. **Keep the status quo** (no rule, the jam labelled), which 4.2 took. Choosing this closes the
   open decision with no build.

## Review record
Plan review (3 reviewers, 2026-12-04). The must-fix findings were applied:
- **scope:** the compatibility story was false (the rerun layer refuses another model version, and
  the new input and output fields change the hashes), so J6 and fork 1 now say stored 4.2 runs
  can no longer be rerun and the discs golden run is re-pinned; slice 3's files and every slice's
  yes/no checks completed.
- **numerics:** projected Gauss-Seidel stalled at large mass ratios and its floor shrank with the
  answer, so the solver is now an active-set NNLS with floors from the pre-jam speeds; K alone
  fired on a Newton's cradle, so the trigger also needs a wall and dying closing speeds; jams per
  run are capped and charged to the work budget.
- **science:** CD-C5's complementarity bound now follows from the solver's KKT tolerance; J2(a) is
  labelled "within the floor" for the solver; J2(e) states where it differs from 4.1.
Worth-doing items applied: R1's velocity bound from W's conditioning; the cradle and mass-ratio
cases in the Acceptance.
