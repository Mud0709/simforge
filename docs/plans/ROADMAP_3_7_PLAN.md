# Roadmap 3.7 plan: sensitivity analysis (one-parameter sweeps and a tornado chart)

Status: planned and reviewed (3 plan reviewers, findings applied; see Review record). Step 3.7 of
`ROADMAP.md` (Phase 3, Economy Lab). It builds on 3.3 (`economy.nk3` 1.0.0) and 3.4
(`economy.nk3.impulse_responses` 1.0.0) and follows the phase plan's row 3.7, P6 and fork 12
(`docs/plans/ROADMAP_3_PHASE_PLAN.md`): an `economy.nk3` sensitivity study on `numerics/sweep.py`,
sharing only what both labs use; no registry-wide sweep.

## Scope
A new model `economy.nk3.sensitivity` 1.0.0. Given the NK form's parameters (the **base**), one
**outcome** and one 3.4 library shock: (1) a **tornado**: the outcome at each of the five
parameters moved by ±δ (relative) with the others at the base; (2) a **one-parameter sweep**: the
outcome on an even grid of one chosen parameter, with unstable or undefined points shown as gaps
with their reason, and the grid's lowest and highest outcome refined with `numerics/sweep.py`
`refine_maximum`. Every number is labelled "computed" (one model evaluation per point); closed
forms are shown where they exist, labelled "exact". No change to 3.3-3.6.

## Decisions
Each lists the options, the **choice** in bold, and the reason.

- **D1. Vehicle.** (a) **A fourth panel "Sensitivity" on `/economy/nk3` using the NK form's
  parameters as the base, as 3.4 and 3.6**; (b) a new page. (a): one page per model family.
- **D2. Outcomes** (each a scalar function of the parameters for a fixed unit shock):
  `spectral_radius` ρ(A) (no shock or horizon); `asymptotic_half_life` (3.4's
  `ln 2/(−ln max(ρ(A), ρ_shock))`); `sacrifice_ratio` (3.4's, `null` with its reason where
  undefined); `cumulative_output` (Σ x_j over lags 0..H−1); `cumulative_unemployment` (Σ ũ_j);
  `inflation_long_run` (π̃_∞), **refused for a temporary shock** (it is exactly 0 there). Default
  `asymptotic_half_life` with `demand.one_off`, horizon 40. The response states which inputs the
  outcome uses (ρ(A) ignores the shock and horizon; only `cumulative_unemployment` uses β).
  Continuity: proved for ρ(A), the half-life, the cumulative outcomes and π̃_∞ where defined; the
  sacrifice ratio is continuous where R2 applies, **observed only** for persistent cost-push
  (its peak and trough lags can jump).
- **D3. Evaluation.** Each point is one 3.4 `run` (about 1-3 ms; so the sacrifice ratio keeps
  3.4's rounding-bound rule) or, for `spectral_radius`, nk3's `eigenvalues`, after 3.3's exact
  stability test (`is_stable_exact`). An unstable point is
  `null` with "unstable: κaφ_π must lie in (0, 2(1 − aφ_x))"; an undefined outcome is `null`
  with 3.4's reason; a half-life with `1 − r < 10⁻⁸` is `null` with "too close to the stability
  boundary to measure" (rounding in r is amplified by 1/(1 − r)). The **base** must be stable
  (3.3's refusal, reused).
- **D4. Tornado.** δ ∈ [0.01, 0.5], default 0.1. For each parameter p: `low = outcome(p(1−δ))`,
  `high = outcome(p(1+δ))`, each **clamped** to p's schema bounds (stated when clamped), `null`
  with its reason if unstable or undefined; `swing = |high − low|`. Stored and returned **keyed
  by parameter** (a, κ, φ_π, φ_x, β); the display order is computed: a row with a `null` side
  first, labelled "leaves the stable or defined region within ±δ" (the largest sensitivity of
  all); then by swing, largest first; swings equal to 10⁻¹² relative (with an absolute floor of 10⁻¹² times the base value, so rounding-level swings tie; grouped by chaining neighbours in sorted order, so the grouping is transitive) are **tied** and keep the
  fixed order, marked "tied". Row notes: φ_x = 0 at the base ("base value 0: a relative change
  moves nothing"); low and high on the same side of the base ("the outcome turns between them:
  the swing understates the change"). κ and φ_π enter x and ρ(A) only through `c = κaφ_π`
  (for demand, fiscal and monetary shocks), so their bars tie for those outcomes: the page
  teaches this as the blind spot of one-at-a-time changes.
- **D5. Sweep.** `sweep_parameter` (one of the five), `lower < upper` inside that parameter's
  schema bounds, `n_points` ∈ [5, 201] (default 41), points `lower + i(upper − lower)/(n − 1)`.
  Default: κ over its whole range [0.01, 5] (unstable above κ = 2 at the default base: a gap).
  **Extremes:** the lowest and highest defined grid values, `null` (fields kept, values `null`)
  if no point is defined. Each is refined by `refine_maximum` on the **3-point slice** around it
  (negated for the minimum) only if the point is interior and both neighbours are defined;
  otherwise kept with its reason ("at the edge of the range", "next to a gap"). The objective
  returns −∞ (in the maximised sense) at an undefined point, so `refine_maximum` then keeps the
  grid point. `xatol = 10⁻⁶ (upper − lower)`; `refine_maximum` gains an optional `maxiter`
  (default unchanged; 100 here). `interior_peaks` counts interior peaks and troughs on each run of consecutive defined points
  and its total is reported; more than one interior extreme makes the refinement local, and the
  page says so.
- **D6. Work budget** (`WorkBudget`, the first Economy user): cost `(n_points + 12)·H' +
  2·100·H'` periods, `H' = H` (1 for `spectral_radius`), checked **before any work**; limit
  `2·10⁵`. The schema bounds give at most 165,200, so the refusal is **defence in depth**, tested
  with a smaller injected limit.
- **D7. Stored summary and replay.** `base_value`; `tornado.<p>.low`, `.high`, `.swing` for each
  parameter; `minimum.at`, `minimum.value`, `maximum.at`, `maximum.value`; `undefined_points`;
  `interior_peaks`. Rules, one pattern each: `undefined_points`, `interior_peaks` exact;
  `minimum.at`, `maximum.at` absolute `2(xatol + √ε·max(|lower|, |upper|))` (scipy's Brent stops
  within `√ε|x| + xatol/3`; an **engineering tolerance, not a proved bound**); `base_value`,
  `tornado.*.low`, `tornado.*.high`, `tornado.*.swing`, `minimum.value`, `maximum.value`
  relative `10⁻⁹` with an absolute floor `10⁻⁹·S`, S the largest |outcome| in the recomputed run
  (so values that are 0 up to rounding do not report "differs"); engineering, not proved.
- **D8. Limits.** As D5 and D6, plus 3.4's preset, persistence (`check_persistence`, reused) and
  horizon [2, 400] rules; `inflation_long_run` needs a permanent preset; non-finite values and
  unknown fields refused.
- **D9. Per-run checks.** **SN-C1 closed form**, at every defined point of the base, the tornado
  and the grid, with **engineering** bounds (generous constants, not derived): for
  `spectral_radius` and `asymptotic_half_life`, ρ(A) against R1 within `16u(1 + |T| + aφ_x)`
  absolute; for `cumulative_output` and `cumulative_unemployment` with no cost-push, R6 within
  `8Hu(Σ|x_j| + |π̃_{H−1}|/κ)` absolute (divided by β for ũ); "not applicable" otherwise (the
  sacrifice ratio and π̃_∞ are checked in tests, and π̃_∞ is the closed form itself). **SN-C2
  refinement**: each refined extreme is no worse than its grid point and lies in its neighbour
  interval. **SN-C3 base consistency**: the base value equals the outcome from a separate 3.4 run
  of the base (an orchestration identity, compared exactly).

## Reference formulas (independent of the code; proved here)
With `c = κaφ_π`, `T = 1 − a(κφ_π + φ_x)`, `D = −aφ_x` (trace and determinant of the 2×2 state
matrix of `(π̃, r̃)`):
- **R1 Spectral radius.** `D ≤ 0`, so both eigenvalues are real and
  `ρ(A) = |T|/2 + √(T²/4 + aφ_x)`. ρ falls in c while `T > 0` and rises while `T < 0`; its
  minimum over κ is at `κ* = (1 − aφ_x)/(aφ_π)`, always inside the stable range, where
  `ρ = √(aφ_x)`. At φ_x = 0, `ρ = |1 − c|`. ρ ignores β and the shock.
- **R2 Sacrifice ratio.** `SR = 1/κ` wherever 3.4 proves it (no cost-push after the peak; this
  includes one-off cost-push); a, φ_π, φ_x and β swings are 0 there.
- **R3 Long-run inflation.** Permanent unit demand or fiscal shift: `π̃_∞ = 1/(aφ_π)`; permanent
  unit monetary shift: `π̃_∞ = −1/φ_π`; cost-push permanent: not a steady state (refused by 3.4's
  rules if so). Independent of κ, φ_x and β. Tests check it against the Fraction-iterated π̃_t
  converging, not the formula alone.
- **R4 Unemployment.** `ũ = −x/β` each lag, so `cumulative_unemployment = −cumulative_output/β`.
- **R5 Half-life.** `ln 2/(−ln r)`, `r = max(ρ(A), ρ_shock)`: for a one-off shock minimised at
  κ*; flat in the model parameters wherever ρ_shock dominates.
- **R6 Cumulative output.** With no cost-push, `π̃_t − π̃_{t−1} = κx_t` telescopes from π̃_{−1} = 0:
  `Σ_{j=0}^{H−1} x_j = π̃_{H−1}/κ`. So for a temporary shock the cumulative output gap measures the
  **inflation still left at the horizon** (it tends to 0 like r^H), not "output lost": the
  page and guide say so.
- **Ties.** For demand, fiscal and monetary shocks x, r̃ and ρ(A) depend on κ and φ_π only through
  c (scale π̃ by 1/κ): their tornado bars for `spectral_radius`, `asymptotic_half_life` and the
  cumulative outcomes are equal up to rounding.

## Tolerances
Tests: closed forms against computed values within rounding bounds justified per test (absolute
near 0); every outcome also against a **Fraction iteration** of the 3.3 equations
(`cumulative_output`, `sacrifice_ratio` and its `null` decision at 2-3 sets including cost-push,
`inflation_long_run` by convergence). Tests use asymmetric, non-unit parameters (e.g. a = 0.8,
κ = 0.3, φ_π = 1.2, φ_x = 0.15, β = 2.5) so that swaps are visible. Refinement:
`|at − κ*| ≤ 2(xatol + √ε|κ*|) + 10⁻⁹` (ρ has a corner at κ*; it is unimodal there, so Brent's
bounded method still converges). Replay: D7.

## Slices (test-first with `tdd`)
### Slice 1: engine, outcomes, tornado, sweep, checks (risky: scientific core; `test-writer` with `model: opus`, main session builds, 1 `reviewer`)
Package `backend/src/simforge/economy/nk3_sens/` (`study.py`, `schemas.py`, `model.py`);
`numerics/sweep.py` `refine_maximum(..., maxiter=None)` (backward compatible).
**Acceptance.** `cd backend && uv run pytest tests/economy/test_nk3_sens.py tests/numerics -q`
1. R1-R6 and the Fraction references hold on grids inside and across the stability boundary
   (unstable points `null`, decided exactly), φ_x = 0 and > 0; the refinement finds κ*; a sweep
   ending just inside the boundary passes SN-C1 (the half-life cut-off).
2. Tornado: clamping stated; display order, ties and the `null`-first rule; R2's zero swings;
   R4's β-only swing; the φ_x = 0 row and the turning-point note.
3. Mutants fail: φ_π and φ_x swapped in T, a dropped from T, ũ = −x, low and high swapped; gaps
   inside a sweep keep the grid extreme with its reason; SN-C3 flags a planted mismatch.
4. The budget refuses before any work with an injected small limit.

### Slice 2: schemas, API, registry, golden run, contract (risky: inputs and limits; `test-writer`, main session builds, `/security-review`)
`POST /api/v1/economy/nk3/sensitivity/simulate`, `GET .../sensitivity/info`; `ModelEntry` with
D7's rules; registry, `outputs.py`, a golden case appended and pinned.
**Acceptance.** `cd backend && uv run pytest tests/economy/test_nk3_sens_schemas.py tests/api/test_nk3_sens_api.py tests/api/test_nk3_sens_limits.py tests/api/test_registry.py tests/api/test_golden_digests.py -q`, then from the root `make api-types && git diff --exit-code frontend/src/lib/api` **before** committing the regenerated files (a non-empty diff is expected only in that commit).
1. Refusals (422 with a message): unknown fields, outcome or parameter not in the lists,
   `lower ≥ upper`, bounds outside the parameter's range, `n_points`, δ or H out of range,
   persistence rules, `inflation_long_run` with a temporary shock, non-finite values, an
   unstable base; over-size body 413.
2. A saved run replays "identical"; every summary field matches exactly one rule, including a run
   with no defined grid point.
3. Other golden digests unchanged.

### Slice 3: the Sensitivity panel (routine; `test-writer`, main session builds)
`Nk3SensitivityPanel`: outcome, shock (and persistence), horizon, δ; sweep parameter (its range
resets to the parameter's schema range when it changes), range, points. A tornado chart
(horizontal bars from the base value, low and high distinguished by colour **and** label), a sweep
chart with gaps and their reasons, the extremes ("refined" or the reason), the closed form beside
the computed values where it exists, the checks, CSV; the 1.6 wiring (union, CSV, stored fields,
reopening, no overlay); the stale-result note as 3.6.
**Acceptance.** `cd frontend && npx vitest run src/components/Nk3SensitivityPanel.test.tsx` and
`npx vitest run src/components/Nk3Lab.test.tsx src/lib/export/tables.test.ts`, and
`CI=1 npx playwright test e2e/nk3-sens.spec.ts e2e/stored-fields.spec.ts --trace off`.
1. The default run shows the κ and φ_π bars tied ("tied") and a minimum near κ = 1 (R1).
2. The sacrifice-ratio tornado (demand, one-off) shows only κ's bar (R2); unstable points appear
   as gaps with their reason.
3. A run reopens with its inputs; CSV holds the tornado and the sweep.

### Slice 4: docs, guide, brief (routine: main session)
`SCIENTIFIC_VALIDATION.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `README.md`, Economy guide Part 17
(~250 lines: what sensitivity means, one-at-a-time changes and their blind spot (the κ/φ_π tie),
tornado charts, R1's "more aggressive is not always faster", R6's "cumulative output measures
inflation left over", budgets), brief `docs/briefs/3.7.md`.
**Acceptance.** `python3 scripts/doc_index.py --check`, `python3 scripts/check_excerpts.py`, then
`scripts/run_logged.sh check 'scripts/check.sh --e2e'` green once.

## Risks
- **One-at-a-time blindness:** interactions are invisible (κ and φ_π enter together as c); stated.
- **Kinks and gaps:** ρ has a corner at κ*; outcomes vanish across the stability boundary; the
  sweep never interpolates across a gap.
- **Cost:** at most 165,200 simulated periods per run (well under a second).

## Out of scope / Not done
Two-parameter (heat-map) sweeps; global or variance-based sensitivity (Sobol); derivatives in the
response; sweeps of 3.5's sets or 3.6's Monte Carlo; moving `physics/sweep_checks.py` to `core/`.

## Forks for the author (recommended option taken)
D1 a panel on the NK page; D2 the six outcomes; D4 relative ±δ one-at-a-time tornado; D7
engineering replay tolerances. Reverse before slice 1 by editing this plan.

## Review record
Plan review (3 reviewers, 2026-12-02). Maths: SN-C1's fixed 10⁻¹⁰ fails near the stability edge and
for cancelling sums (engineering bounds per outcome, half-life cut-off); R6 added (cumulative
output is π̃_{H−1}/κ); gaps inside refinement; κ and φ_π tie (not "κ largest"); π̃_∞ is its own
formula; turning points and `null` swings labelled; SR continuity for persistent cost-push only
observed. Tests: swap mutants invisible at symmetric defaults (asymmetric parameters, real
mutants); Fraction references for every outcome; SN-C3 tested. Architecture: budget checked up
front with `maxiter`; replay absolute floor; Brent's real stopping rule in `*.at`; explicit rule
table, tornado keyed by parameter, fixed shape for empty extremes; `interior_peaks` per defined
run; sweep range resets per parameter.
