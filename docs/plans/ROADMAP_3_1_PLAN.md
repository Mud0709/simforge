# Roadmap 3.1 plan: Keynesian multiplier

Status: **plan, not yet reviewed** (2026-11-28; written with the phase plan
`docs/plans/ROADMAP_3_PHASE_PLAN.md`, recommended answer taken at every fork). It touches the
scientific core (a new model, its references and tolerances), so it gets 3 `reviewer`s in a
planning-only tick (`CLAUDE.md`, "Reviews"; angles a, b, c of the autopilot skill, step 3).
Not authorised for the autopilot yet: the `ROADMAP.md` row is ⏳, not 🔜.

## Scope
**Row:** `ROADMAP.md`, step 3.1 "Keynesian multiplier." Capability map "Short-run macro: Core:
Keynesian multiplier" and, for this model, "Experiments: ... fiscal shocks; baseline against
scenario" and "Interpretation: equations shown in the UI, results labelled as illustrative"
(`ROADMAP.md:46-50`).
**In:** `economy.multiplier` v1.0.0 (pure engine, model, checks), the lab-wide pieces the
phase plan assigns to 3.1 (`economy/shocks.py`, `economy/equations.py`, `EquationsList`,
`IllustrativeNote`; phase plan P3, P4), its API, page, docs and guide chapter.
**Out:** AD-AS, the NK model, the shock library, Monte Carlo and sensitivity (3.2-3.7);
`economy.solow` unchanged (phase fork 5); Track A's E5 explorer (a separate, optional
precursor; `docs/IB_FOUNDATIONS.md:219-240`).

## Before deciding
1. **What an economist would do that a naive plan would not.** (a) Model the multiplier as a
   **process in time** (each round of spending comes out of last period's income) rather than
   only the static 1/(1 − MPC): then the impact multiplier (1 for spending), the build-up and
   the long-run multiplier are all visible, and the static formula is the limit, a check.
   (b) Include **all three leakages** (saving, tax, imports) so the IB HL formula
   1/(MPS + MPT + MPM) is an identity the tests check exactly, and distinguish spending from
   **tax** changes (tax multiplier −c/(1 − b), lagged one period) and the **balanced-budget**
   case (= 1 only with lump-sum taxes and no other leakages). (c) Report the **fiscal cost**
   (budget balance path): a spending rise partly pays for itself through tax revenue when
   τ > 0, by an exact long-run amount. (d) **Deviations by their own recurrence** (phase plan,
   Before deciding 1d), with the level difference as a check. (e) Compute the withdrawal rate
   w = 1 − b **directly as a sum of non-negative terms** (no cancellation, like Solow's λ,
   `SCIENTIFIC_VALIDATION.md:1673-1680`). (f) Label it: illustrative model output, units
   "model units", not a forecast.
2. **Raw material (checked).** The Solow model's structure (`economy/solow/model.py:25-100`
   info, units, assumptions, method note, thresholds; `:185-258` checks; `:261-304` run),
   schemas with cross-field validators (`economy/solow/schemas.py:27-112`), its `ModelEntry`
   and declared tolerances (`api/routes/economy.py:42-98`); `core/schemas.py`
   (`StrictModel`, `ValidationCheck`); `tests/api/test_registry.py:20` (`CASES`, which also
   drives `tests/api/test_golden_digests.py:35`); the Solow page (`SolowLab.tsx`,
   `SolowResults.tsx`, `lib/economy/solowFields.ts`, `PAGE_MODELS` at `SolowLab.tsx:26`).
3. **Methods and tools.** NumPy for the recurrences; stdlib `fractions.Fraction` for exact
   references (float inputs converted exactly with `Fraction(x)`); no SciPy needed. No new
   dependency.
4. **What proves it right, other than Claude saying so.** R1-R7 below in exact rational
   arithmetic; the closed forms R3 equal to exact rational iteration (two independent
   computations of the same quantity); the identity R2 exactly; the balanced-budget theorem
   R5 (Haavelmo 1945; standard texts) as a limit; three planted mutants that the reference
   helper must reject; golden digest per version.

## Decisions
Each: options, **choice**, reason. Reversal: before the owning slice, edit the decision;
after it, edit that slice.

- **D1. Model form.** (a) **expenditure-lag dynamic multiplier:** Y_t = C_t + I_t + G_t +
  X_t − M_t, C_t = C̄ + c[(1 − τ)Y_{t−1} − T_{t−1}], M_t = mY_{t−1}, so Y_t = A_t + bY_{t−1}
  with A_t = C̄ + I_t + G_t + X̄ − cT_{t−1} and b = c(1 − τ) − m; (b) the static Keynesian
  cross with a "rounds" animation only. (a) has a real dynamic, exact references and the
  static result as its limit. Timing is an assumption stated in the UI. Fork for the author.
- **D2. Inputs.** c ∈ [0, 0.95] (MPC out of disposable income), τ ∈ [0, 0.6], m ∈ [0, 0.6];
  autonomous C̄, Ī, Ḡ ∈ [0, 1e4], X̄ ∈ [−1e4, 1e4], lump-sum tax T̄ ∈ [−1e4, 1e4] (negative =
  net transfers), model units per period; horizon H ∈ [1, 400] periods. Validators:
  **b ≥ 0** (m ≤ c(1 − τ): induced imports come out of induced spending; message names both
  numbers); baseline Y* > 0; every shock's start < H. Since c ≤ 0.95, w ≥ 0.05 and the
  multiplier is at most 20. A scenario with Y_t ≤ 0 is a `ModelDomainError` (422) naming the
  first such period. Fork: b ≥ 0 (alternative: allow −1 < b < 0, oscillating rounds).
- **D3. Deviations.** (a) **ΔY_t = ΔA_t + bΔY_{t−1} from ΔY = 0, reported as the response;
  levels by the level recurrence; their difference a per-run check (C3)**; (b) ΔY as the
  difference of levels (cancellation when ΔY ≪ Y).
- **D4. Shocks** (phase plan P3). `economy/shocks.py`: `ShockProfile{size, start_period ≥ 1,
  persistence ρ ∈ [0, 1]}`, `shock_path(profile, horizon) -> FloatArray` by repeated
  multiplication (e_s = size, e_{t+1} = ρe_t; 0 before s). `MultiplierShock{kind:
  "government_spending" | "lump_sum_tax" | "private_demand", profile}`, at most 4 per run,
  |size| ≤ 1e4. Spending and private demand enter A_t at t; a tax change enters A_t as −cΔT_{t−1}
  (one period later). Period 0 is the pre-shock steady state (hence start ≥ 1).
- **D5. Start at the baseline steady state** Y_0 = Y* = A/w. (Alternative, a chosen Y_0:
  not needed for the multiplier's lesson; Not done.)
- **D6. Outputs.** Periods 0..H; baseline and scenario paths of Y, C, I, G, X − M, tax revenue
  τY_t + T_t and budget balance τY_t + T_t − G_t; deviation ΔY and Δbudget; `rounds` (the
  first shock's one-off rounds ΔA·b^j, j = 0..min(H, 30), the IB "rounds of spending"); summary:
  multiplier k = 1/w, tax multiplier −c/w, long-run ΔY* (permanent shocks only, R4; else
  null), impact multiplier of the first shock, cumulative multiplier ΣΔY/ΣΔG (spending shocks
  only; else null), final ΔY; `equations`, `assumptions`, `units`, `method_note`,
  `illustrative_note`, `checks`.
- **D7. Per-run checks.** C1 `identical_before_first_effect` (exact identity: baseline and
  scenario bit-identical for t < first effective period, mismatches = 0; a tax shock's first
  effective period is s + 1); C2 `steady_state_residual` |Â + b̂Ŷ* − Ŷ*|/Ŷ* (numerical
  diagnostic); C3 `deviation_consistency` max_t |(Y^scen_t − Y^base_t) − ΔY_t| against a
  derived bound (numerical diagnostic); C4 `expenditure_identity` max_t |Y_t − (C + I + G + X
  − M)_t|/|Y_t| (numerical diagnostic); C5 `distance_to_long_run` |ΔY_H − ΔY*|/|ΔY*| with a
  note on the b^n periods still needed (informational; `passed = null`, and "no permanent
  shock" when ΔY* is null). Thresholds C2-C4 are derived in slice 2 from the rounding model in
  "Tolerances" and stated beside the constants; a check that cannot fail gives no verdict
  (decision 12).
- **D8. Equations** (phase plan P4): E1 the identity, E2 consumption, E3 imports, E4 the
  reduced recurrence with b, E5 Y* = A/(1 − b) and k = 1/(1 − b) = 1/(MPS + MPT + MPM), E6 the
  shock path; Unicode text, each with a one-line meaning.
- **D9. API.** `POST /api/v1/economy/multiplier/simulate`, `GET /api/v1/economy/multiplier/info`
  in `api/routes/economy.py`; `MULTIPLIER` `ModelEntry` (inputs: parameters, shocks, horizon;
  summary as D6; headline "k {k}, long-run ΔY {ΔY*}"); replay tolerances: k and the tax
  multiplier 1e-12 relative (closed forms, a few roundings), ΔY* and final ΔY twice the slice-1
  bound, cumulative multiplier twice its bound. No work budget: cost is O(H·4) arithmetic.
- **D10. Page.** `/economy/multiplier` in `Workspace`: Parameters (economy fields via `spec()`,
  a list editor for up to 4 shocks, default one permanent +10 government-spending change at
  period 5); Visualisation (Y baseline vs scenario; ΔY with ΔY* dashed; rounds bar chart;
  budget balance); Results (`IllustrativeNote`, summary table); Assumptions (`EquationsList`,
  `AssumptionsList`); Validation (`ChecksTable`); reference run via `ReferenceRunPanel`; nav
  link "Multiplier" after "Economy Lab". Defaults c = 0.8, τ = 0.2, m = 0.1 (b = 0.54,
  k ≈ 2.17), C̄ = 50, Ī = 150, Ḡ = 200, X̄ = 0, T̄ = 0: illustrative, stated as such.

## Reference formulas (derived on paper in slice 1; checked by the reviewers)
With w = 1 − b = (1 − c)(1 − τ) + τ + m, n = t − s, a shock ΔA_t = a·ρ^n for t ≥ s:
- **R1** Y* = A/w is the unique fixed point of Y = A + bY (0 ≤ b < 1); |Y_t − Y*| = b^t|Y_0 − Y*|.
- **R2** MPS + MPT + MPM + MPC_dom = 1 exactly, with MPS = (1 − c)(1 − τ), MPT = τ, MPM = m,
  MPC_dom = b; so k = 1/w = 1/(MPS + MPT + MPM).
- **R3** ΔY_t = a·Σ_{j=0}^{n} b^j ρ^{n−j} = a(b^{n+1} − ρ^{n+1})/(b − ρ) for ρ ≠ b, a(n + 1)b^n for
  ρ = b; special cases ρ = 0: ab^n; ρ = 1: a(1 − b^{n+1})/w.
- **R4** Permanent spending or demand change: ΔY* = a/w; permanent tax change ΔT: ΔY* = −cΔT/w;
  cumulative one-off response Σ_{t≥s} ΔY_t = a/w.
- **R5** Balanced budget (ΔG = ΔT = a, permanent): ΔY* = (1 − c)a/w, equal to a when τ = m = 0.
- **R6** Long-run budget: permanent ΔG = a gives Δbalance* = τa/w − a (partial self-financing
  τ/w < 1 whenever (1 − c)(1 − τ) + m > 0).
- **R7** Superposition: the response to several shocks is the sum of the single responses.

## Tolerances (floats against exact rationals; justified, fixed before results are seen)
Inputs are converted exactly (`Fraction(x)`), so only the code's rounding is measured. With
u = 2⁻⁵³ and γ_k = ku/(1 − ku) (Higham 2002, §3.1): b̂ = fl(c·fl(1 − τ)) − m has
|b̂ − b| ≤ δ_b = γ_3·(c(1 − τ) + m); the shock path by repeated multiplication has relative
error ≤ γ_n; each recurrence step one multiply and one add. To first order,
|ΔŶ_t − ΔY_t| ≤ γ_{3(n+1)}·S_t + δ_b·Σ_j j b^{j−1}|ΔA_{t−j}|, S_t = Σ_j b^j|ΔA_{t−j}| (sums in
`Fraction`). Tests use **twice** this bound (second-order margin), stated in the test. The
same model with |A| terms bounds the level paths; C3's bound is the sum of both level bounds
plus u·|ΔY|. If a measured worst case on the slice-1 grid exceeds the bound, that is a finding
(`systematic-debugging`), not a reason to loosen it.

## Seams (where tests attach; what each catches and misses)
1. **Shock paths** (`economy/shocks.py`): exact rational paths. *Catches* start, persistence and
   off-by-one errors. *Misses* any model.
2. **Engine** (`economy/multiplier/simulation.py`): R1-R7 in `Fraction`, mutants. *Catches*
   leakage, timing and sign errors. *Misses* schemas and checks.
3. **Model and checks** (`model.py`, `schemas.py`): C1-C5 on hand-made perturbations; schema
   refusals. *Catches* check logic, thresholds, domain errors. *Misses* HTTP.
4. **API and registry**: 422s, golden, replay, contract. 5. **Frontend**: Vitest, Playwright;
   *misses* the science (seams 1-3).

## Slices (test-first with `tdd`)
Common commands (from the root): `scripts/run_logged.sh lint 'cd backend && uv run ruff check
. && uv run ruff format --check . && uv run mypy'`. "Full pytest" is
`scripts/run_logged.sh <slice>-pytest 'cd backend && uv run pytest -q'`; allowed failures:
those listed under "Known red" in `docs/HANDOFF.md` at build time (none on 2026-11-28,
`docs/HANDOFF.md:13`). "No existing test changed" means `git diff --stat --diff-filter=MDR
HEAD -- backend/tests` lists only the files the slice names.

### Slice 1: shock paths and the engine (risky: scientific core; `test-writer-risky`, `builder-risky`, 1 `reviewer`)
`economy/shocks.py` (D4: `ShockProfile` schema, `shock_path`); `economy/multiplier/__init__.py`,
`economy/multiplier/simulation.py` (pure: `MultiplierEconomy` dataclass, `spending_propensity`
b, `withdrawal_rate` w by the direct sum, `steady_state_output`, `autonomous_path`,
`simulate_levels`, `simulate_deviation`, `long_run_deviation`, `rounds`).
**Acceptance.**
- **Test files (new):** `backend/tests/economy/test_shocks.py`,
  `backend/tests/economy/test_multiplier.py` (with a helper `assert_matches_reference(simulate)`
  applied to the real engine and to three mutants defined in the test file: b without −m, the
  tax unlagged, the shock starting one period late).
- **Commands:** `scripts/run_logged.sh s1-engine 'cd backend && uv run pytest
  tests/economy/test_shocks.py tests/economy/test_multiplier.py -q'` (red before, green
  after); full pytest; the common commands; the `git diff` above (prints nothing).
- **Checks:** (1) `shock_path` equals the exact rational path size·ρ^(t − s) (ρ ∈ {0, ½, 1}) and
  is 0 before s? (2) The R3 closed forms (ρ ∈ {0, ½, b, 1}) equal exact rational iteration
  exactly, and the float engine is within the stated twice-γ bound on a grid including b = 0,
  b = 0.95, τ = 0.6, m = 0.6·c(1 − τ)? (3) R2 holds exactly in `Fraction`; R4, R5 (= a at
  τ = m = 0) and R6 hold within the bound; superposition R7 holds? (4) Each of the three
  mutants fails `assert_matches_reference` and the real engine passes? (5) Full pytest (only
  the known red), ruff, format and mypy pass, and no existing test file changed?

### Slice 2: equations, schemas, model and per-run checks (risky: checks, tolerances, limits; `test-writer-risky`, `builder-risky`, 1 `reviewer`)
`economy/equations.py` (`Equation` schema, `ILLUSTRATIVE_NOTE`); `economy/multiplier/schemas.py`
(D2, D4: strict, finite, bounds, validators); `economy/multiplier/model.py` (`MODEL_INFO`
`economy.multiplier` 1.0.0, `UNITS`, `ASSUMPTIONS` incl. the timing, `EQUATIONS` E1-E6,
`METHOD_NOTE`, thresholds with their derivation in comments, `per_run_checks` C1-C5, `run`).
**Acceptance.**
- **Test files (new):** `backend/tests/economy/test_multiplier_checks.py`,
  `backend/tests/economy/test_multiplier_schemas.py`.
- **Commands:** `scripts/run_logged.sh s2-model 'cd backend && uv run pytest
  tests/economy/test_multiplier_checks.py tests/economy/test_multiplier_schemas.py
  tests/economy/test_multiplier.py -q'`; full pytest; the common commands.
- **Checks:** (1) C1 counts a 1-ulp change in any reported baseline or scenario series before
  the first effective period (and a tax shock's period s is included), and is 0 on the default
  run? (2) C2-C4 thresholds are named constants with the derivation in a comment, and the worst
  value measured on the slice-1 grid is below each threshold (the test prints nothing; it
  asserts)? (3) The schema refuses NaN, ±Infinity, unknown fields, b < 0, Y* ≤ 0, start ≥ H,
  start = 0 and 5 shocks, each message naming the number to change; a scenario with Y_t ≤ 0
  raises `ModelDomainError` naming the period? (4) Every equation id E1-E6 is present, the
  summary's k equals 1/w and the long-run ΔY* is null when no shock is permanent? (5) Full
  pytest (only the known red), ruff, format, mypy pass?

### Slice 3: API, registry and contract (risky: inputs and limits; `builder-risky`, `/security-review`)
Route and info endpoint (D9), `MULTIPLIER` entry with tolerances and headline,
`api/registry.py`, response union in `api/outputs.py`, `CASES` entry appended in
`tests/api/test_registry.py`, golden pinned, `make api-types`.
**Acceptance.**
- **Test files:** new `backend/tests/api/test_multiplier_api.py` (default run; saved and
  replayed "identical"; stored inputs rebuild the request; headline), new
  `backend/tests/api/test_multiplier_limits.py` (422 for every slice-2 refusal over HTTP, plus a
  body over the cap of decision 14); appended case in `backend/tests/api/test_registry.py`;
  `backend/tests/api/golden_runs.json`.
- **Commands:** `scripts/run_logged.sh s3-api 'cd backend && uv run pytest
  tests/api/test_multiplier_api.py tests/api/test_multiplier_limits.py
  tests/api/test_registry.py tests/api/test_golden_digests.py tests/api/test_replay.py
  tests/api/test_run_outputs.py -q'`; `cd backend && uv run python -m tests.api.pin_golden_runs`
  then `git diff backend/tests/api/golden_runs.json`; `make api-types` then
  `scripts/run_logged.sh s3-tsc 'cd frontend && npx tsc --noEmit'`; full pytest; the common
  commands.
- **Checks:** (1) Every refusal is a 422 naming what to change? (2) The golden diff only appends
  `economy.multiplier` 1.0.0 and no other digest changes? (3) Every stored summary field has
  exactly one replay rule with a reason (the existing registry test passes), and a saved run
  replays "identical" and recomputes bit-identical? (4) The regenerated contract is in the slice
  and `tsc` passes? (5) Full pytest (only the known red), ruff, format, mypy pass?

### Slice 4: the page (routine: `test-writer`, `builder`)
D10: `frontend/src/app/economy/multiplier/page.tsx`, `components/MultiplierLab.tsx`,
`components/MultiplierResults.tsx`, shared `components/EquationsList.tsx` and
`components/IllustrativeNote.tsx`, `lib/economy/multiplierFields.ts`; nav link in
`app/layout.tsx`; `lib/runs/pages.ts`, `lib/api/models.ts`, `lib/export/tables.ts`,
`lib/reference/overlay.ts`, `lib/reference/compare.ts` (ARCHITECTURE "Adding a new model",
step 4).
**Acceptance.**
- **Test files:** new `frontend/src/components/MultiplierLab.test.tsx`,
  `frontend/src/components/EquationsList.test.tsx`, `frontend/e2e/multiplier.spec.ts`; updated
  `frontend/src/lib/export/tables.test.ts`, `frontend/e2e/stored-fields.spec.ts`.
- **Commands:** `scripts/run_logged.sh s4-vitest 'cd frontend && npx vitest run
  src/components/MultiplierLab.test.tsx src/components/EquationsList.test.tsx
  src/lib/export/tables.test.ts'`; `scripts/run_logged.sh e2e 'scripts/check.sh --e2e'`.
- **Checks:** (1) The default run shows both Y paths, ΔY with the dashed ΔY*, the rounds chart,
  the budget balance, the summary under the "illustrative model output" note, E1-E6 under
  Assumptions and the ChecksTable? (2) The shock editor adds up to 4 shocks, refuses a fifth, and
  server 422 messages appear beside the form? (3) A run saves, reopens from `?run=`, pins as a
  reference and appears in the stored-fields case; the CSV has `name [unit]` headers? (4)
  `scripts/check.sh --e2e` passes in full (only the known red)?

### Slice 5: docs, guide, brief and close-out (routine: `builder`)
`SCIENTIFIC_VALIDATION.md` section `economy.multiplier` v1.0.0 (proved R1-R7, tested, observed;
thresholds and their derivation; limitations); `ARCHITECTURE.md` decision 23 (shocks and
equations as data, deviations by recurrence) and the API table; `README.md` endpoint;
`ROADMAP.md` 3.1 ✅ with this plan's path; `docs/ECONOMY_LEARNING_GUIDE.md` Part 11 (about 250
lines: the multiplier process, leakages and the IB formula, tax and balanced-budget
multipliers, fiscal cost, deviations vs differences; checkpoints and exercises without
solutions); `docs/briefs/3.1.md`; `docs/INDEX.md` regenerated; this plan's status.
**Acceptance.**
- **Files:** those listed above.
- **Commands:** `scripts/run_logged.sh s5-docs 'python3 scripts/check_excerpts.py && python3
  scripts/doc_index.py --check'`; `scripts/run_logged.sh e2e 'scripts/check.sh --e2e'`.
- **Checks:** (1) Excerpt and index checks pass? (2) Part 11 has checkpoints and exercises
  without solutions in about 250 lines, at IB level first? (3) SV labels every claim proved,
  tested or observed? (4) ROADMAP 3.1 is ✅ and no other row changed; ARCHITECTURE decision 23
  exists; the brief labels every claim?

## Risks
- **Tolerance too tight** (largest): the first-order bound omits O(u²) terms; the factor 2
  covers them for H ≤ 400 (nHu ≪ 1). A miss is debugged, not loosened.
- **b near 0.95**: slow convergence (b^400 ≈ 1.2e-9), so C5 is informational and the note says
  how many periods remain.
- **Shock-list UI** is the first list-valued form in the studio (`lib/fields.ts` handles
  scalars); kept in this page's component, not generalised.
- **Unverified:** every threshold and measured worst case (measured in slices 1-2).

## Out of scope / Not done
- A chosen initial output Y_0 off the steady state (D5b); oscillating rounds with b < 0 (D2).
- Crowding out and interest rates (they arrive with the NK model in 3.3); accelerator
  (Samuelson's multiplier-accelerator) dynamics; government debt dynamics beyond the balance.
- Equations and the illustrative label on the Solow page (phase fork 5).

## Genuine stops found
None. Checked: no new dependency (`backend/pyproject.toml:7-13`, `frontend/package.json:22-27`;
equations are Unicode, not a LaTeX library); no roadmap scope or order change (the work is the
3.1 row); Track A and `backend/physics/foundations/` untouched; no auth, network access or new
stored user data (inputs stored as for every model); stored runs unchanged (one new model
appended, no version bump); no guard-rail file touched.
