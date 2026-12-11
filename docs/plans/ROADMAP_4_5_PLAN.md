# Roadmap 4.5 plan (4b): kinetic-theory gas (`physics.kinetic.gas`)

Status: **plan, reviewed** (2026-12-09; 3 reviewers, must-fix applied, see Review record). Phase plan: `docs/plans/ROADMAP_4_PHASE_PLAN.md`
(row 4b, item (g) of "Before deciding", Q8); the collision rules are 4.2's
(`docs/plans/ROADMAP_4_2_PLAN.md`, D2, D3, D5, D6). It touches the scientific core (an engine,
statistics), inputs and limits, so it gets 3 reviewers before any slice is built. Nothing here is
built until the author says go.

## Scope
N smooth, **perfectly elastic** hard discs (e = e_w = 1) in a rectangular box, from a seeded
starting state, run by an event-driven engine for many collisions. From the run: the **pressure**
from the momentum given to the walls, the **temperature** from the kinetic energy, the **speed
distribution** and, with two species, **equipartition**. A page `/physics/gas`. IB Physics link:
B.3 (gas laws, the kinetic model of an ideal gas, pressure from molecular impacts, mean kinetic
energy and temperature), here in two dimensions, where the mean kinetic energy per particle is kT
(two degrees of freedom) instead of 3/2 kT.
**Out:** inelastic gases and jams (so the unbuilt resting-contact rule is not needed: with e = 1
energy is conserved and no cascade can occur), gravity, moving walls (no work, no adiabatic
compression), mixtures of more than two species, transport coefficients (viscosity, diffusion),
the H-theorem as a computed quantity, phase transitions (η is capped well below freezing), cell
lists (fork 2), three dimensions.

## Before deciding
- **A professional** (molecular-dynamics practitioner) would: use an event queue with per-disc
  collision counters to invalidate stale events (Rapaport, *The Art of Molecular Dynamics
  Simulation*, ch. 14; Alder and Wainwright 1959), measure pressure from the wall impulses over
  long windows with block-averaged error bars, compare with the second virial coefficient (exact)
  and Henderson's equation of state (approximate) for hard discs, test the velocity law with a
  goodness-of-fit test on well-spaced samples, and say that equilibrium statistics assume the
  dynamics explores the energy surface (ergodicity, assumed, not proved).
- **Raw material:** 4.2's `contact_time` (importable; the D3 impulse, the wall floor, τ and the
  overlap scan are inline in 4.2's `simulate` and are re-implemented here, see D1); the 3.6
  seed rule (PCG64 from a user-visible seed, `numpy.random.Generator`); `scipy.stats.kstest`
  (already a dependency); `WorkBudget`; `DiscScene` (4.2) for the animation.
- **Prototype (scratch, 2026-12-09, pure Python, cloud CPU, no checks inside the loop):** a heap
  queue with counters, one species, equal speeds in random directions. 100,000 events: N = 100:
  4.7-5.8 s (47-58 µs per event); N = 400: 23 s (232 µs per event: the O(N) rescheduling
  dominates). Timings are **observed** on one machine; the build, with its checks, will be slower
  and measures again. (The prototype's pressure agreement mixed two area conventions and is not
  evidence; see D5.)
- **What proves it right, other than Claude saying so:** (1) a **cross-check against 4.2's
  engine** (an independent implementation of the same rules, O(N²) per event): the same next event
  from the same state over many random states, and the same sequence up to the first divergence
  (chaos makes longer agreement impossible; see Tolerances); (2) exact conservation laws: KE (elastic) at every event to a rounding bound,
  and the momentum and angular momentum checks of 4.2's CD-C4 at pair events; (3) **closed-form
  and cited equilibrium results**: the second virial coefficient B₂ = πσ²/2 (exact), Henderson's
  hard-disc equation of state (approximate, labelled so), the exact finite-N microcanonical speed
  law, 2-D Maxwell-Boltzmann as its N → ∞ limit, equipartition; each tested statistically with a
  fixed seed and a stated false-alarm rate (the 3.6 precedent); (4) a hand-built one-disc and
  two-disc case where the wall impulse per unit time is exact (R1).

## Decisions
**D1. Engine: a new elastic event-queue engine, cross-checked with 4.2** (fork 1).
`physics/kinetic/engine_gas.py`: positions as anchors x(t) = x_k + v(t − t_k) per disc (4.2 D5,
no position correction), a binary heap of candidate events (time, kind, i, j, count_i, count_j);
an event whose counts no longer match is stale and skipped.
- **Rescheduling:** after an event at t the discs involved are re-anchored at t; each is paired with
  every other disc k, whose position at t is extrapolated from k's anchor *without* re-anchoring k;
  Δr, Δv are taken at t; `t + contact_time(...)` is pushed with both discs' current counts; plus the
  disc's earliest wall. O(N log N) per event.
- **Reuse:** `contact_time` is imported from 4.2. The elastic impulse (D3 with e = 1), the wall
  floor and time, τ and the overlap measure are short and inline in 4.2's `simulate`, so they are
  **re-implemented** here (about 30 lines), not refactored out of 4.2: 4.2's engine, its golden
  digests and its stored runs stay untouched. The next-event cross-check (Tolerances) is what ties
  the two implementations together.
- **Simultaneous events, 4.2's rule:** pop stale entries; collect every valid entry within τ of
  the earliest (4.2 D6's window, with the closing speed computed from Δr, Δv, since
  `contact_time` does not return it); apply the one with the smallest 4.2 order key (pairs by
  (i, j), then walls by disc and side, x before y) at the earliest time; push the others back.
  Counted and reported as a modelling rule. **τ is scale-free:** 4.2's 4ε·max(t, 1 s) has a 1 s
  floor that is huge for argon-like times (about 10⁻¹³ s between events); here
  τ = 4ε·max(t, t_s) + 8ε(L + R)/c_eff with t_s = L/V (L the larger box side, V = √(2KE₀/m_min)).
- **Memory and per-event work:** the engine keeps only the current state, the heap, the frames,
  block sums and per-event scalars (never all velocities per event, unlike 4.2's event rows); G1 and
  G3 are accumulated as the run goes; the overlap measure checks only the moved discs against the
  others (O(N)); KE is tracked by the event's exact change (zero for e = 1) and re-summed with
  `math.fsum` every block. The heap is rebuilt without stale entries when they outnumber live
  ones three to one, so it holds O(N²) entries at most; the build measures the peak.
- Reverse: extend `engine_discs.simulate` with a queue mode (rejected: it would change a released
  engine's code path and its stored runs' replay).

**D2. Size: N ≤ 200, no cell lists** (fork 2). Work = max_events × N, charged through
`WorkBudget` before the run, limit `WORK_LIMIT_GAS` in a `BUILDER MAY SET` block: target the
worst valid request under 10 s on the CI machine (the build measures with all checks on and
records; the prototype's 5 × 10⁻⁷ s per unit is a lower bound). max_events ∈ [10,000, 500,000]
(the floor gives the statistics something to work with: D5's minimums still decide).

**D3. Species and units: SI, up to two species** (forks 3, 4). Each species: a count nₛ ≥ 1 and
a mass m (kg, [10⁻²⁷, 10⁻²⁰]); **one radius R for all discs** (m, [10⁻¹¹, 10⁻⁸]), so the
one-component virial and Henderson references apply to mixtures too (two radii would need a
mixture equation of state: out). Mass ratio ≤ 100 (equipartition between very unequal masses
relaxes too slowly to test). N = Σnₛ ∈ [2, 200]. Box L_x, L_y (m, [10⁻¹⁰, 10⁻⁵], each at least
10 diameters). Packing fraction η ∈ [10⁻³, 0.4] (below 10⁻³ almost no pair collisions happen and
an equal-speed start never relaxes). k_B = 1.380649 × 10⁻²³ J/K (exact, SI 2019).
Starting temperature T₀ (K, [1, 10⁵]) sets the total energy: KE₀ = N k_B T₀ (2-D). Presets: an
argon-like dilute gas (η ≈ 0.01), a dense hard-disc fluid (η ≈ 0.3), a helium-argon mixture
(two species, equal radii, mass ratio 10), and "all the same speed" (to watch the
distribution relax).
Masses and radii cited in the build (argon 39.948 u; radii labelled as model choices).

**D4. Starting state, seeded.** Centres on a square lattice filling the box (deterministic, so a
dense start never fails, unlike random placement), species assigned to lattice sites by a seeded
shuffle; velocities either (a) **equal speeds** √(2k_BT₀/m) per disc of mass m in uniformly random
directions, or (b) **Maxwell-Boltzmann** components drawn from N(0, k_BT₀/m); then rescaled so
KE₀ = N k_BT₀ up to rounding (checks use the measured KE₀). Seed: a user-visible integer (3.6
rule). η ≤ 0.4 is Henderson's fluid range (freezing of hard discs is near η ≈ 0.70); the schema
refuses a lattice that leaves less than 10⁻³ R between neighbours or between a disc and a wall.

**D5. Measurements.**
- **Temperature:** T = KE/(N k_B) (2-D, two degrees of freedom); constant up to rounding (elastic).
  Per species Tₛ = KEₛ/(nₛ k_B) as a time average over the measurement window.
- **One area convention:** A′ = (L_x − 2R)(L_y − 2R), the region the centres can reach, and
  perimeter′ = 2(L_x − 2R) + 2(L_y − 2R). Then P = Σ|wall impulses| / (t_window · perimeter′),
  ρ′ = N/A′, η′ = ρ′πR² and Z = P A′/(N k_B T). Why: for non-interacting discs this makes Z = 1
  exactly (R1), so every departure from 1 is caused by the pair collisions. A finite box still
  has wall layers, an O(σ/L) effect on the wall pressure; it is **measured**, not modelled.
- **References:** the dilute virial form Z_v = 1 + 2η′ + 3.128η′² (B₂ exact, B₃ cited), and
  Henderson's Z_H(η′) = (1 + η′²/8)/(1 − η′)² (approximate).
- **Error bars:** B = 20 equal time blocks after equilibration; standard error s/√B. "3 s.e." with
  19 degrees of freedom is a 0.74 % two-sided false-alarm rate, stated as such.
- **Equilibration in collisions:** statistics start once every disc has had at least 10 pair
  collisions (wall hits do not change a speed, so they do not count). If that never happens, G4-G6
  report "not equilibrated" (not a failure), and the page says why.
- **Speeds:** after equilibration, one disc chosen by the seeded generator per snapshot, snapshots
  spaced by at least 5 **pair** collisions per disc on average, K ≤ 2,000. Fewer than K_min = 200
  samples: G5 reports "not enough samples". A histogram of all N speeds is shown, but only the
  spaced single-disc samples enter the test.

**D6. Per-run checks** (each labelled):
- **G1 energy (tested bound):** |KE_end − KE₀| ≤ 8ε · (events + 1) · KE₀, KE₀ measured.
- **G2 no overlap (measured):** the deepest overlap after any event against 4.2's δ_g.
- **G3 pair invariants (tested bound):** momentum and angular momentum about the box centre
  unchanged at every pair event (4.2 CD-C4), the largest ratio reported.
- **G4 pressure (observed, shown, never pass/fail):** Z ± s.e. beside Z_v and Z_H. The build
  measures Z − Z_H at three box sizes (L/σ = 10, 20, 40) and two densities and records the trend
  with L in `SCIENTIFIC_VALIDATION.md`; tests assert only the dilute agreement in Slice 2 and the
  measured trend's direction.
- **G5 speed law (statistical test):** Kolmogorov-Smirnov of the spaced single-disc samples
  against the exact finite-N law (R3, one species; for two species each species against its own
  marginal, R3′) at α = 0.001; reported with its p-value and the words "a 1 in 1,000 false alarm
  rate if the law holds". For N ≥ 50 the finite-N law and Maxwell-Boltzmann differ by at most
  0.005 in CDF, so the page says a pass cannot tell them apart.
- **G6 equipartition (statistical, two species):** T₁ − T₂ against 3 standard errors of the
  **per-block difference** (n₁T₁ + n₂T₂ is fixed, so the two are anticorrelated and adding their
  errors in quadrature would be too small).

**D7. Output.** Summary (Z, s.e., Z_H, 1 + 2η, T, Tₛ, KS statistic and p, counts, η, mean free
time, events, simultaneous count, pair collisions per disc, equilibration status); series:
running Z per block, Tₛ per block, the speed histogram (40 bins) with the finite-N and
Maxwell-Boltzmann curves on the bin centres; animation frames: up to 100 snapshot times of all
centres (≤ 40,000 numbers, about 0.8 MB of JSON with the rest; measured and recorded in Slice 3).
The frames skip collisions (labelled, unlike 4.2's every-event samples). Replay **identical**, as
4.2: the engine uses only +, −, ×, /, √ and `math.fsum`, and the seeded generator is fixed by
NumPy's PCG64, so a "differs" signals a code or library change.

**D8. Page:** `/physics/gas` (fork 5), linked from the Physics lab and from `/physics/collisions`.
Charts: speed histogram with both curves; Z against block with the three reference lines;
temperature per species against block; the animation in `DiscScene`, with the caption saying
the discs are not to scale when R is far below the box size (drawn at a minimum pixel size).

## Reference formulas (independent of the code)
**R1. One disc, exact pressure.** A single disc of mass m, speed components (vₓ, v_y), in an
L_x × L_y box: it hits the right wall every 2(L_x − 2R)/|vₓ| seconds with impulse 2m|vₓ|, so the
time-averaged force on that wall is m vₓ²/(L_x − 2R); summed over walls per unit reachable perimeter
this is checked to rounding over whole round trips (tested, exact to 10⁻¹²).
**R2. Virial and Henderson.** 2-D hard discs, diameter σ, number density ρ, η = ρπσ²/4:
Z = 1 + B₂ρ + O(ρ²) with B₂ = πσ²/2 (exact), so Z ≈ 1 + 2η; Henderson (Mol. Phys. 30, 971, 1975):
Z_H = (1 + η²/8)/(1 − η)² (approximate, accurate to about 1 % in the fluid range; cited).
**R3. Finite-N speed law (one species).** With walls, momentum is not conserved but energy is;
the N velocities lie uniformly on the sphere Σ m vᵢ²/2 = E in 2N dimensions (microcanonical,
assuming ergodicity; cited). The marginal density of one disc's velocity is ∝ (1 − m v²/2E)^(N−2)
in the plane, so the speed density is f_N(v) ∝ v (1 − m v²/2E)^(N−2) on 0 ≤ v ≤ √(2E/m), with the
normalising constant 2(N − 1) m/(2E) (derived in the plan's test file; checked by numerical
integration to 10⁻¹²). As N → ∞ with E = N k_BT, f_N → (m v/k_BT) exp(−m v²/2k_BT), 2-D
Maxwell-Boltzmann. **R3′ (two species):** the same sphere argument in mass-weighted coordinates uᵢ = √mᵢ vᵢ
gives, for a disc of mass m, f(v) ∝ v (1 − m v²/2E)^(N−2) with the same exponent (derived in the
test file).
**R4. Equipartition.** In equilibrium every species has the same mean kinetic energy per particle,
k_BT (2-D) (cited; a consequence of R3′).

## Tolerances
- Engine cross-check with 4.2: (a) **next event** from the same state, over 1,000 seeded random
  states with N ∈ [2, 8]: same kind and pair, time relative 10⁻¹² (both call the same
  `contact_time`; the wall time is the same formula); (b) **sequence:** the two engines agree in
  kinds and pairs up to the first divergence, which must come after K events, with K set in the
  test from the measured growth of the position difference (anchors versus 4.2's step-by-step
  advance round differently, and hard discs amplify a difference by about mean free path / σ per
  collision); the test records K, the plan does not guess it.
- G1, G3: 8ε × (events + 1) × scale, as 4.2 D10.
- Statistical tests: fixed seeds; α = 0.001 for KS; 3 standard errors for pressure and
  equipartition. The seeds used in tests are recorded; a test that would fail at its seed is not
  re-seeded to pass (it is a finding).

## Slices (test-first with `tdd`)
### Slice 1: the engine (risky: scientific core; `test-writer` with `model: opus`, `builder` with `model: opus`, 1 `reviewer` later)
`backend/src/simforge/physics/kinetic/engine_gas.py`, tests `tests/physics/test_gas_engine.py`.
**Acceptance.** `cd backend && uv run pytest tests/physics/test_gas_engine.py tests/physics/test_collisions_discs.py tests/api/test_golden_digests.py -q`
1. Cross-check with 4.2: the next-event test over 1,000 states and the sequence test up to K
   (Tolerances) pass; 4.2's tests and golden digests are unchanged.
2. R1 holds for each wall pair separately (one disc, then two non-touching discs); G1 and G3 hold
   over 100,000 events at N = 100.
3. Scale invariance: the same start scaled by 10⁻⁸ in length and 10³ in speed gives the same event
   kinds and pairs over 1,000 events (τ is scale-free).
4. Stale events are skipped (counted); no overlap beyond δ_g; the heap's peak size is recorded.
Mutants that must fail: no counter check (stale events applied); the wall impulse sign flipped;
the approach floor removed; τ with 4.2's 1 s floor (fails check 3).

### Slice 2: model, statistics, checks (risky: scientific core; `test-writer` with `model: opus`, main session builds, 1 `reviewer` later)
`physics/kinetic/gas_schemas.py`, `gas_model.py` (`MODEL_INFO`, `UNITS`, `ASSUMPTIONS`, `run()`,
checks G1-G6, presets), the R3 density and CDF in `physics/kinetic/speed_law.py`.
**Acceptance.** `cd backend && uv run pytest tests/physics/test_gas_model.py tests/physics/test_gas_speed_law.py tests/physics/test_gas_schemas.py -q`
1. R3's CDF against numerical integration (10⁻¹²) and its N → ∞ limit against Maxwell-Boltzmann.
2. Dilute preset (η′ ≈ 0.01, L/σ ≥ 40): Z within 3 s.e. of Z_v; the G4 trend (Z − Z_H at three box
   sizes) is measured and its direction asserted.
3. KS passes at the presets' seeds; a planted wrong law (Maxwell-Boltzmann at N = 2, CDF gap 0.153,
   against the critical 0.044 at K = 2,000) is rejected; two species: G6 passes. (Amended 2026-12-10:
   the earlier "T₁, T₂ start apart in the 'all the same speed' start" contradicted D4, whose equal
   speeds per mass give every disc k_BT₀ of kinetic energy, so both species start at T₀.)
4. Too few pair collisions gives "not equilibrated" / "not enough samples", not a failure.
5. Refusals: η outside [10⁻³, 0.4], a lattice that does not fit, N > 200, mass ratio > 100,
   non-finite values, each naming what to change.

### Slice 3: API, registry, golden, contract (risky: inputs and limits; `test-writer`, main session builds, `/security-review`)
`api/routes/kinetic_gas.py`: `POST /api/v1/physics/kinetic/gas/simulate`, `GET .../info`,
`GET .../presets`; registry entry, outputs union, one golden run appended.
**Acceptance.** `cd backend && uv run pytest tests/api/test_gas_api.py tests/api/test_gas_limits.py tests/api/test_registry.py tests/api/test_golden_digests.py -q`, then `make api-types && git diff --exit-code frontend/src/lib/api`.
1. Refusals at the HTTP boundary: unknown fields, every bound of D2-D4, non-finite values, 413 for
   an over-size body; the budget refuses (an injected smaller limit) before the engine runs.
2. The worst valid request completes within the D2 target; its time and response size are
   recorded and the size is under 2 MB.
3. A saved run replays identical; a tampered stored summary gives no 500; every summary field has
   exactly one replay rule.
4. Every other golden digest is unchanged.

### Slice 4: the page (routine; `test-writer`, main session builds)
`/physics/gas`, `GasLab.tsx`, `GasResults.tsx`, the 1.6 wiring, nav links, a stored-fields case.
**Acceptance.** `cd frontend && npx vitest run src/components/GasLab.test.tsx src/lib` and `CI=1 npx playwright test e2e/gas.spec.ts e2e/stored-fields.spec.ts --trace off`.
1. The default preset shows the histogram with both curves and Z with its two references.
2. Every statistical result carries its label (tested, observed, statistical test with α).
3. A run with too few collisions shows "not equilibrated" instead of a pass or a fail.
4. The animation plays 200 discs, labelled "frames skip collisions"; a run reopens with its
   inputs and the CSV holds the summary.

### Slice 5: docs, guide, brief (routine: main session)
`SCIENTIFIC_VALIDATION.md`, `ARCHITECTURE.md` (the event-queue engine beside 4.2's), `ROADMAP.md`
4b ✅ (Phase 4 then complete), `README.md`, Physics guide **Part 28** (pressure from impacts,
temperature as mean KE, why the speeds spread out, what a statistical test can and cannot say),
brief `docs/briefs/4.5.md`.
**Acceptance.** `python3 scripts/doc_index.py --check`, `python3 scripts/check_excerpts.py`, then
`scripts/run_logged.sh check 'scripts/check.sh --e2e'` green once.
1. ROADMAP shows 4b ✅; the validation file lists proved, cited, tested, statistical and observed
   items, with the measured G4 trend and the worst request's time and size.
2. Guide Part 28 and the brief exist; IB B.3 coverage is claimed only as `IB_FOUNDATIONS.md` has
   checked it; excerpts match; the index is current.

## Risks
- Statistical tests can fail by chance (1 in 1,000 per test at its seed); seeds are fixed, so a
  failure is deterministic and is investigated, never re-seeded away.
- Ergodicity is assumed: a very dilute gas of few discs in a rectangle may relax slowly; the
  equal-speed preset shows the relaxation, and the equilibration fraction is stated.
- The prototype's 232 µs per event at N = 400 is why N stops at 200 without cell lists.
- SI values near 10⁻²⁶ kg and 10⁻¹⁰ m: the engine works in SI floats; scale-invariance of the
  collision rule is tested (the same start scaled by powers of ten gives the same event sequence).

## Not done
Cell lists, inelastic gases, transport, the H-function, moving walls, 3-D.

## Forks for the author (recommended option taken)
1. **Engine:** (a) **a new elastic event-queue engine reusing 4.2's functions, cross-checked
   against 4.2** (recommended: 4.2's engine and stored runs untouched); (b) a queue mode inside
   4.2's engine. Differs from the phase plan's "on the 4.2 engine" wording only in this sense.
2. **Size:** (a) **N ≤ 200 without cell lists** (recommended: enough for the statistics, simpler);
   (b) cell lists and N up to about 1,000 (a larger slice 1).
3. **Units:** (a) **SI with argon-like presets** (recommended: matches IB B.3); (b) reduced units.
4. **Species:** (a) **up to two** (recommended: equipartition is the strongest evidence that
   temperature means mean KE); (b) one.
5. **Page:** (a) **its own page `/physics/gas`** (recommended); (b) a third view on
   `/physics/collisions`.

## Review record
Three reviewers, 2026-12-09. Must-fix, applied: (a) physics: one area convention (A′ for ρ, η and
Z; the prototype had mixed them), equal radii for the mixture (Henderson and B₂ are one-component),
KS spacing counted in pair collisions with a minimum K; (b) engine: only `contact_time` is
importable (the rest re-implemented, 4.2 untouched), τ made scale-free, the sequence cross-check
replaced by next-event plus agreement up to a measured divergence, memory kept to frames and
block sums; (c) scope: Acceptance blocks completed (slices 3-5), a minimum η and an
equilibration rule, replay identical as 4.2. Worth doing, applied: max_events floor, mass-ratio cap,
G6 on the per-block difference, the 3 s.e. false-alarm rate stated, the planted-law test at N = 2,
B₃ in the dilute reference, O(N) overlap scan, heap compaction, G1 against the measured KE₀,
100 frames with the size recorded. Overthinking: SI underflow (not a risk at T ≥ 1 K).
