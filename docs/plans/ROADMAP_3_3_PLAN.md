# Roadmap 3.3 plan: the backward-looking three-equation New Keynesian model with Okun's law

Status: **built** (2026-11-29: slices 1-5 on branch `claude/phase3-3-3-nk`; planned and reviewed first, 3 reviewers; review record at the end; stacked on 3.2; written with the
phase plan `docs/plans/ROADMAP_3_PHASE_PLAN.md`, the recommended answer taken at every fork, each
marked "Fork" below). It touches the scientific core, so it gets 3 `reviewer`s (angles a, b, c
of the autopilot skill, step 3) before any slice is built. The 3.1 and 3.2 lessons are built in:
per-component rounding bounds with the starting value included, every residual check judged
per period against its own bound with an underflow term, assumptions labelled as assumptions,
"up to rounding" never "exactly", deviations computed by a contracting recurrence of their own.

## Scope
**Row:** `ROADMAP.md:125`, step 3.3: IS curve, Phillips curve and Taylor rule with unemployment
from Okun's law; steady state and stability (eigenvalues, the Taylor principle); baseline against
scenario. Capability map "Short-run macro", "Experiments", "Interpretation" (`ROADMAP.md:46-50`).
Phase plan row 3.3 (`ROADMAP_3_PHASE_PLAN.md:146`) and forks 1-4, 6, 10.
**In:** `economy.nk3` v1.0.0 (pure engine, model, checks, stability refusal), its API, page
`/economy/nk3`, docs, guide Part 13, `docs/briefs/3.3.md`.
**Out:** named shock library, IRF metrics (peak, half-life, sacrifice ratio: 3.4), schools
(3.5), Monte Carlo (3.6), sensitivity (3.7); an adjusting r* (fork 10b); a lower bound on the
rate; rational expectations (`ROADMAP.md:51`, "Later"); `economy.ad_as`, `economy.multiplier`,
`economy.solow` unchanged (no version bump, no digest change); Track A untouched.

## Before deciding
1. **What an economist would do that a naive plan would not.** (a) **State the timing**: the IS
   curve uses last period's rate r_{t−1} (policy acts with a one-period lag), the Phillips curve
   has inflation expectations π^e_t = π_{t−1} (backward-looking, an assumption), the Taylor rule
   responds to this period's π_t and x_t; so each period is solved **recursively** (IS, then PC,
   then the rule, then Okun), no simultaneous solve. (b) **Say which rate r is**: as in the
   Carlin-Soskice three-equation model (real-rate timing as in Carlin-Soskice; a Taylor rule
   instead of their MR rule), r is the **real** rate the central bank sets, so the
   Taylor principle ("raise the nominal rate more than one for one with inflation") reads
   φ_π > 0 here: with i_t = r_t + π^e_{t+1} = r_t + π_t (backward expectations), the nominal
   coefficient is 1 + φ_π. (c) **Reduce to a state-space system and derive stability on paper**
   (R2): eigenvalues of a 2×2 matrix and Jury's conditions, not a simulation that "looks
   stable". (d) **Long run as theorems**: a permanent demand shift with a fixed r* leaves output
   at potential but inflation permanently off target by d/(aφ_π) (the steady-state inflation gap from a fixed r*, fork 10;
   not the Barro-Gordon inflation bias, which comes from policy discretion);
   a permanent rule deviation m moves inflation by −m/φ_π; temporary shocks die out. (e) **Work in
   deviations and give the output gap its own recurrence in shock increments** (ARCHITECTURE
   decision 24's lesson): x read off IS as −a r̃_{t−1} + d_t cancels as the economy settles.
2. **Raw material (checked).** `economy/shocks.py:19-34` (`ShockProfile`, `shock_path`);
   `economy/equations.py`; the 3.2 template `economy/ad_as/{simulation,schemas,model}.py`
   (Δe pattern `simulation.py:68-82`, limits `schemas.py:19-24`, `_gamma`, `MU`, thresholds
   `model.py:112-134`, `per_run_checks` `:222`, `run` `:333`); `core/errors.py:4`
   `ModelDomainError` (422 at `api/runs.py:76`); `api/routes/economy.py:270` (`_ad_as_response`);
   tests `tests/economy/test_ad_as*.py`, `tests/api/test_ad_as_{api,limits}.py`,
   `test_registry.py`, `golden_runs.json`; frontend `AdAsLab.tsx`, `AdAsResults.tsx`,
   `ShockListEditor.tsx`, `lib/economy/adAsFields.ts`, `app/layout.tsx:27`, `lib/runs/pages.ts:16`,
   `e2e/ad-as.spec.ts`; `ARCHITECTURE.md:560-618` (decisions 24-25); `SCIENTIFIC_VALIDATION.md:1934-2105`
   (3.2's section, the template); guide Part 12 at `docs/ECONOMY_LEARNING_GUIDE.md:928-1178`.
3. **Methods and tools.** NumPy for the recurrences; stdlib `fractions.Fraction` (exact
   references, the exact stability decision) and `decimal` at 50 digits (eigenvalue reference).
   No new dependency (`backend/pyproject.toml:7-14`).
4. **What proves it right, other than Claude saying so.** Two independent exact computations in
   `Fraction`: the structural equations iterated in order, and the reduced recurrences (R1); in
   this session they were run on one case (a = 1, κ = φ_π = φ_x = ½, a permanent demand shift,
   a temporary monetary shock and a cost-push shock, 60 periods) and were **equal**; the φ_x = 0
   closed forms (R3) equalled exact iteration over 26 periods (same script); at
   κaφ_π = 2(1 − aφ_x) an eigenvalue is −1 (checked numerically, φ_π = 2). Plus steady states
   (R4), Cayley-Hamilton (R5), planted mutants, the golden digest.

## Decisions
Each: options, **choice**, reason. Reversal: before the owning slice, edit the decision; after
it, edit that slice.

- **D1. Model form** (phase row; forks 3, 10). (a) **deviation form**: x_t output gap (log
  points), π̃_t = π_t − π^T, r̃_t = r_t − r*, ũ_t = u_t − u*; IS x_t = −a r̃_{t−1} + d_t; PC
  π̃_t = π̃_{t−1} + κx_t + s_t; rule r̃_t = φ_π π̃_t + φ_x x_t + m_t; Okun ũ_t = −x_t/β; fixed r*;
  start at the steady state (all zero, r̃_0 = 0). (b) levels with π^T, r*, u* inputs. (a), as 3.2's
  D2: the levels only add constants; the page states π = π^T + π̃ etc. Fork 10 (fixed r*).
- **D2. Units and periods** (fork 6). Abstract periods; x in log points (≈ %); π̃, r̃ in
  percentage points per period; ũ in percentage points. Linearity is exact in the model, its
  link to real economies is not (labelled).
- **D3. Inputs.** a ∈ [0.01, 5] (rate sensitivity of demand), κ ∈ [0.01, 5], φ_π ∈ [0.01, 5],
  φ_x ∈ [0, 5], β ∈ [0.5, 10] (Okun coefficient), H ∈ [1, 400], ≤ 4 shocks, |size| ≤ 100,
  start ∈ [1, H − 1], cost-push ρ ≤ 0.9 (3.2's cap and reason: a permanent cost-push leaves
  x* = −s/κ forever). φ_π = 0 is refused by its bound with the message "φ_π must be positive:
  at 0 inflation never returns to target (a unit root)". Defaults a = 1, κ = 0.5 (arbitrary round numbers),
  φ_π = 0.5, φ_x = 0.5 (the real-rate form of Taylor's 1993 coefficients 1.5 and 0.5; Taylor used
  quarterly data with annualised rates, this model uses abstract periods, so the numbers are
  borrowed, not calibrated), β = 2 (the later rule of thumb; Okun's original coefficient was
  about 3); both citations checked in slice 5;
  default shock demand +1, ρ = 0.8, at period 5. Eigenvalues at the defaults ≈ 0.843, −0.593.
- **D4. Stability: refuse, decided exactly.** (a) **refuse any set with κaφ_π ≥ 2(1 − aφ_x)**
  (R2; this also implies aφ_x < 1) by a `ModelDomainError` raised in `model.run` before any
  computation, decided in `Fraction` of the float inputs (no rounding at the boundary), message:
  "unstable: κ·a·φ_π = X is not below 2(1 − a·φ_x) = Y; the policy rule overshoots and the
  oscillation grows. Lower φ_π or φ_x (or κ or a)". (b) label and show the explosion (needs
  overflow handling and a different page; a lesson 3.5 may want, fork 8). (c) a schema box small
  enough to be always stable (forbids legal, stable sets). (a) is the conservative choice and
  keeps every output bounded (R6). Near the boundary runs are allowed; C4 reports the slow decay.
- **D5. Shocks** (fork 2). `Nk3Shock{kind: "demand" | "fiscal" | "monetary" | "cost_push",
  profile}`; demand and fiscal add to d_t one for one (fiscal enters only via d_t; the size is
  the IS shift), monetary to m_t (rate points; hits output one period later), cost-push to s_t
  (an inflation impulse each period it lasts, as in 3.2 D4).
- **D6. Engine: two contracting recurrences** (decision 24 pattern). Coefficients T = 1 − κaφ_π −
  aφ_x, D = −aφ_x, q = 1 − κaφ_π.
  Gap: x_t = T x_{t−1} − D x_{t−2} + Δd_t − aΔm_{t−1} − aφ_π s_{t−1} (Δe as in
  `ad_as/simulation.py:74-80`: e_s at the start, fl(fl(ρ − 1)·e_{t−1}) after; every drive term
  decays, so x has relative accuracy). Inflation: π̃_t = q π̃_{t−1} − κaφ_x x_{t−1} +
  κ(d_t − a m_{t−1}) + s_t (|q| < 1 under D4). Then r̃_t by the rule, ũ_t = −x_t/β. All from
  exact zeros. (b) iterate the structural equations in float (simpler; x cancels near the steady
  state; the residual checks would only see the last rounding, a check that cannot fail).
  The Δe helper is written in `nk3/simulation.py`; moving it into `economy/shocks.py` and making
  `ad_as` use it is noted under "Not done" (3.2 stays untouched).
- **D7. Outputs.** Periods 0..H: x_t, π̃_t, r̃_t, ũ_t (baselines identically 0, not sent).
  Summary: `eigenvalues` [λ₁, λ₂] (real, R2; λ_big = (T + sgn(T)√(T² + 4aφ_x))/2 with
  sgn(0) := +1 (so T = 0 gives λ = ±√(aφ_x)), λ_small = D/λ_big; both 0 only when T = D = 0), `spectral_radius`, `stability_margin` 2(1 − aφ_x) − κaφ_π,
  `alternating_mode` (true when an eigenvalue is negative, i.e. φ_x > 0 or q < 0: an overshooting
  component, labelled), `steady_state_inflation_gap` π̃* = (D_p/a − M_p)/φ_π and
  `steady_state_rate_gap` r̃* = D_p/a over permanent shocks (0, labelled, when all are
  temporary), `final_*` at H for the four series; `equations`, `assumptions`, `units`,
  `method_note`, `illustrative_note`, `checks`.
- **D8. Per-run checks** (decision 12). C1 `identical_before_first_effect` (all series exactly 0
  for t < s_min). C2 `is_residual` x̂_t − fl(−a r̂_{t−1} + d̂_t) and C3 `pc_residual`
  π̂_t − π̂_{t−1} − κx̂_t − ŝ_t: max over t of |r_t|/B_t, each period against its own bound,
  threshold 2; B_t = 0 only for t < s_min, where the residual must be 0. C4 `steady_state`
  (informational, `passed = null`): |x_H|, |π̃_H − π̃*|, |r̃_H − r̃*| and the periods still needed
  for spectral_radius^n·max(1, n) and the slowest ρ < 1 below 1e-6. The rule and Okun lines are
  definitions (one evaluation each), so they get no check (a check that cannot fail gives no
  verdict).
- **D9. Equations** (fork 4, Unicode in the response): E1 IS, E2 PC, E3 π^e_t = π_{t−1}
  (assumption), E4 Taylor rule (with "r is the real rate; nominal i = r + π under E3"), E5 Okun,
  E6 the stability condition 0 < κaφ_π < 2(1 − aφ_x), E7 the steady state π̃* = (D_p/a − M_p)/φ_π,
  r̃* = D_p/a (the steady-state inflation gap from a fixed r*, not the Barro-Gordon bias), E8 the shock path; each with a one-line meaning.
- **D10. API.** `POST /api/v1/economy/nk3/simulate`, `GET /api/v1/economy/nk3/info`; `NK3`
  `ModelEntry`, headline "λ {λ₁}, {λ₂}; π̃* {π̃*}". Replay tolerances per field, derived from the
  stored inputs (never the stored summary): eigenvalues and spectral radius 2γ_10·(|T| +
  √(T² + 4aφ_x)) + 2δ_T absolute, with the absolute δ_T of Tolerances; margin and steady states 2γ_k·Σ|terms| (k counted in slice 1);
  `alternating_mode` exact; finals twice their path bounds; a 0 from no shock exactly. Cost
  O(H²) ≤ 1.6·10⁵ for the bounds (Tolerances); no work budget needed.
- **D11. Page.** `/economy/nk3` in `Workspace`: Parameters (a, κ, φ_π, φ_x, β, H, the shared
  `ShockListEditor` with props: four kinds, size ±100, default demand +1 ρ 0.8 at 5, max 4);
  under it the stability condition with the current value of each side (a hint; the server
  decides); Visualisation (x, π̃, r̃, ũ against zero with π̃* and r̃* dashed; the stability
  triangle in the (aφ_x, κaφ_π) plane with the current point); Results (`IllustrativeNote`,
  summary table); Assumptions (`EquationsList`, `AssumptionsList`); Validation (`ChecksTable`);
  `ReferenceRunPanel`; nav link "NK model" after "AD-AS".
- **D12. ARCHITECTURE decision 26**: NK3 in deviation form; recursive timing; a second-order gap
  recurrence in shock increments cross-checked by the structural equations; the exact stability
  refusal as a `ModelDomainError`; `ShockListEditor`'s third user.

## Decisions for the author
Taken conservatively, reversible before the owning slice:
1. **r is the real rate** (D1, Before deciding 1b), so the Taylor principle is φ_π > 0 and the
   nominal rate is only an equation, not an output series. Alternative: a nominal-rate rule with
   IS in i − π (then the principle is φ_π > 1). Slice 1.
2. **Unstable sets are refused**, not shown (D4). Alternative: show the explosion (D4b), which
   3.5 could reuse. Slice 2.
3. **Defaults** (D3) are illustrative; Taylor (1993, quarterly data, annualised rates) and Okun
   (original coefficient about 3; 2 is the later rule of thumb) are cited from memory, to be
   checked against the sources in slice 5 or the label says "not verified".

## Reference formulas (derived on paper in slice 1; checked by the reviewers)
n = t − s; a shock of size A, persistence ρ, from s. T, D, q as in D6.
- **R1** Reduction: the D6 recurrences equal the structural equations iterated in order, in
  exact arithmetic (Before deciding 4).
- **R2** Stability: state (x_{t−1}, π̃_{t−1}) with A = [[−aφ_x, −aφ_π], [−κaφ_x, q]]; tr A = T,
  det A = D = −aφ_x ≤ 0, so T² − 4D ≥ 0: **both eigenvalues are real** (no complex cycles; a
  negative eigenvalue gives sign alternation). Jury (2×2): |D| < 1, 1 − T + D = κaφ_π > 0,
  1 + T + D = 2 − κaφ_π − 2aφ_x > 0; together ⇔ 0 < κaφ_π < 2(1 − aφ_x). At equality an
  eigenvalue is −1. φ_x = 0: eigenvalues 0 and q = 1 − κaφ_π (monotone if κaφ_π < 1,
  alternating if 1 < κaφ_π < 2).
- **R3** φ_x = 0 closed forms: permanent demand D_p: x_{s+n} = D_pq^n,
  π̃_{s+n} = D_p(1 − q^{n+1})/(aφ_π);
  one-off demand: x_s = A, x_{s+n} = −aφ_πκA q^{n−1} (n ≥ 1), π̃_{s+n} = κAq^n; AR(1) demand:
  π̃_{s+n} = κA(q^{n+1} − ρ^{n+1})/(q − ρ) (ρ ≠ q), κA(n + 1)q^n (ρ = q); monetary at s: x_s = 0,
  x_{s+1} = −aA; cost-push one-off: π̃_s = A, x_{s+1} = −aφ_πA.
- **R4** Steady state (stable, permanent D_p, M_p, no permanent cost-push): x* = ũ* = 0,
  r̃* = D_p/a, π̃* = (D_p/a − M_p)/φ_π (the steady-state inflation gap from a fixed r*, D_p/(aφ_π)); temporary shocks: all → 0.
- **R5** Cayley-Hamilton (a test of the reference): for one-off or permanent shocks only, once
  the drive has ended (one period after the last m or s term, and after the last Δd),
  x_t = T x_{t−1} − D x_{t−2} exactly, checked in `Fraction` on the structural reference.
- **R6** Boundedness: the gap's impulse response h_j = Σ_{k=0}^{j} λ₁^kλ₂^{j−k} obeys
  |h_j| ≤ (j + 1)ρ(A)^j ≤ j + 1, so every output is finite for H ≤ 400 and |size| ≤ 100 (no
  overflow path; a non-finite result still raises `ModelDomainError` as a guard).
- **R7** Signs and limits: demand up → x, π̃, r̃ up and ũ down on impact; a positive monetary
  shock lowers x at s + 1 and π̃ after; cost-push raises π̃ then lowers x (stagflation); at the
  bounds of κ and φ_π the R2 eigenvalues match `decimal`. **R8** Superposition.

## Tolerances (floats against exact rationals; fixed before results are seen)
Inputs converted exactly (`Fraction(x)`); u = 2⁻⁵³, γ_k = ku/(1 − ku) (Higham 2002, §3.1);
μ = 2⁻¹⁰⁷⁴ per operation under gradual underflow (§2.1). Every count k is rechecked against the
code in slice 1 and the test states it.
- **Coefficients.** D̂ and the products aφ_π, κaφ_x, κa: relative ≤ γ_3 each (δ_D). T̂ and q̂
  can cancel to near 0, so their bounds are **absolute**: δ_T = γ_3·(1 + κaφ_π + aφ_x),
  δ_q = γ_2·(1 + κaφ_π).
- **Components, per shock** (never of a summed shock): path values ≤ γ_n, Δe ≤ γ_{n+2}.
- **Gap bound** (first order; the propagation of any error injected at step k is exactly
  h_{t−k}, R6): E^x_t = Σ_{j=0}^{t−s_min} |ĥ_j|·(ℓ^x_{t−j} + c_x μ), with local
  ℓ^x_t = γ_{k_x}(|T x_{t−1}| + |D x_{t−2}| + Σ_i |u_{i,t}|) + δ_T|x_{t−1}| + δ_D|x_{t−2}|, ĥ_j
  computed in float (its own error is second order), starting-value term carried (0 here).
  k_x = n + c with n from s_min and c counted in slice 1 (n for the path, 2 for Δe, the
  coefficient and the summing, as in 3.2); k_π likewise.
- **Inflation bound.** E^π_t = Σ_j |q|^j (ℓ^π_{t−j} + κaφ_x E^x_{t−1−j} + c_π μ), ℓ^π as above
  with K^π_t = Σ_i |v_{i,t}|.
- **C2** B^IS_t = E^x_t + aE^r_{t−1} + γ_{n+3}K^d_t + γ_3(|x_t| + a|r_{t−1}| + |d_t|) + μ terms,
  E^r_t = φ_πE^π_t + φ_xE^x_t + γ_3(φ_π|π̃_t| + φ_x|x_t| + |m_t|). **C3** B^PC_t = E^π_t + E^π_{t−1} +
  κE^x_t + γ_nK^s_t + γ_4(|π̃_t| + |π̃_{t−1}| + κ|x_t| + |s_t|) + μ terms.
- **Eigenvalues** against `decimal` (50 digits): within 2γ_10·(|T| + √(T² + 4aφ_x)) + 2δ_T
  absolute (δ_T absolute, so the bound holds when T cancels).
Tests and thresholds use **twice** the first-order bounds (nu·H ≪ 1 for H ≤ 400). A measured
worst case above a bound is a finding (`systematic-debugging`), never a reason to loosen it.

## Seams
1. **Engine** (`economy/nk3/simulation.py`): R1-R8 in `Fraction`/`decimal`, mutants. *Catches*
   timing, sign, coefficient errors. *Misses* schemas, checks, HTTP.
2. **Model and checks** (`model.py`, `schemas.py`): C1-C4 on planted perturbations, the D4
   refusal, schema refusals. 3. **API and registry**: 422s, golden, replay, contract.
4. **Frontend**: Vitest, Playwright; *misses* the science.

## Slices (test-first with `tdd`)
Common commands (from the root): `scripts/run_logged.sh lint 'cd backend && uv run ruff check
. && uv run ruff format --check . && uv run mypy'`. "Full pytest" is
`scripts/run_logged.sh <slice>-pytest 'cd backend && uv run pytest -q'`; allowed failures: those
under "Known red" in `docs/HANDOFF.md` at build time (none on 2026-11-29). "No existing test
changed" means `git diff --stat --diff-filter=MDR HEAD -- backend/tests frontend/src frontend/e2e`
lists only files the slice names.

### Slice 1: the engine (risky: scientific core; `test-writer-risky`, `builder-risky`, 1 `reviewer`)
`economy/nk3/__init__.py`, `economy/nk3/simulation.py` (pure: `Nk3Economy`, `coefficients`,
`eigenvalues`, `is_stable_exact` (Fraction), `gap_components`, `inflation_components`,
`simulate_gap`, `simulate_inflation`, `rate`, `unemployment`, `steady_state`, `impulse_kernel`
h_j), reusing `economy/shocks.py` unchanged.
**Acceptance.**
- **Test files (new):** `backend/tests/economy/test_nk3.py` with `assert_matches_reference(sim)`
  (structural equations iterated in `Fraction`) applied to the engine and to four mutants in the
  file, each a variant of the recurrence code: IS with r_t instead of r_{t−1}; PC without π_{t−1}
  (no inertia); the monetary shock one period early; +aφ_π s_{t−1} in the gap recurrence. They
  run on a case with all four shock kinds and φ_x > 0 (a = 1, κ = 0.5, φ_π = φ_x = 0.5; demand,
  fiscal, monetary and cost-push at distinct periods), so the early-monetary and s_{t−1}
  mutants fire. E^x, E^π and h_j (in `Fraction`) are computed in the test file, never taken
  from `model.py`.
- **Commands:** `scripts/run_logged.sh s1-engine 'cd backend && uv run pytest
  tests/economy/test_nk3.py -q'` (red before, green after); full pytest; the common commands;
  the `git diff` above.
- **Checks:** (1) The engine equals the structural `Fraction` reference, and R3 (ρ ∈ {0, ½, q,
  1}), R4, R5 hold in exact arithmetic for every kind? (2) The float paths lie within twice E^x,
  E^π per period on a grid with spectral radius near 1 (κaφ_π = 1e-6), near −1 (margin 1e-6),
  T = D = 0, T̂ = 0 with D ≠ 0 (a = 1, κ = 1, φ_π = 0.75, φ_x = 0.25; and a = 1, κ = 1,
  φ_π = 0.5, φ_x = 0.5), T or q ≈ 0 by non-dyadic cancellation (φ_x = 0, κ = 0.7, a = 1,
  φ_π = fl(1/0.7); the other grid points are exact by Sterbenz's lemma), a cancelling pair (+A at ρ = 0.5, −A at ρ = 0.5000001) and an underflow case
  (a = φ_π = 1, κ = 0.99, φ_x = 0, so q = 0.01; one-off size 5 at period 1, H = 400: paths subnormal after about 155 periods), with x_0, π̃_0 bit-exact 0?
  (3) Eigenvalues match `decimal` within their tolerance (λ = ±√(aφ_x) at the two T̂ = 0
  points, sgn(0) := +1), are real for every grid point, and
  `is_stable_exact` is false exactly at κaφ_π = 2(1 − aφ_x) and true one ulp below? (4) Each
  mutant fails the reference and the engine passes; R7 signs and R8 hold? (5) Full pytest,
  ruff, format, mypy pass and no existing test changed?

### Slice 2: equations, schemas, model, checks and the stability refusal (risky: checks, tolerances, limits; `test-writer-risky`, `builder-risky`, 1 `reviewer`)
`economy/nk3/schemas.py` (D3, D5: strict, finite, bounds, cost-push cap, start < H);
`economy/nk3/model.py` (`MODEL_INFO` `economy.nk3` 1.0.0, `UNITS`, `ASSUMPTIONS` incl. timing,
backward expectations and "r is the real rate", `EQUATIONS` E1-E8, `METHOD_NOTE`, thresholds with
derivations in comments, `per_run_checks` C1-C4, the D4 refusal, `run`).
**Acceptance.**
- **Test files (new):** `backend/tests/economy/test_nk3_checks.py`, `backend/tests/economy/test_nk3_schemas.py`.
- **Commands:** `scripts/run_logged.sh s2-model 'cd backend && uv run pytest
  tests/economy/test_nk3_checks.py tests/economy/test_nk3_schemas.py tests/economy/test_nk3.py -q'`;
  full pytest; the common commands.
- **Checks:** (1) C1 counts a 1-ulp change in any series at t < s_min and is 0 on the default?
  (2) C2 and C3 flag 4·B_t planted in one late period of a run with much larger earlier bounds,
  pass at 1·B_t, fail a nonzero residual where B_t = 0, pass the underflow case, and the worst
  measured value on the slice-1 grid is below 2? (3) `run` raises `ModelDomainError` at and above
  the boundary (φ_π = 2 with the other defaults; φ_x = 2 with a = 1), its message naming both
  sides and what to lower, and accepts 1 ulp inside? (4) The schema refuses NaN, ±Infinity,
  unknown fields, each parameter out of range (φ_π = 0 with the unit-root message), |size| > 100,
  start = 0 and ≥ H, 5 shocks, cost-push ρ > 0.9? (5) E1-E8 present, E3 and the real-rate note
  in `ASSUMPTIONS`, π̃* = 0 labelled for temporary shocks, `grep -n "exactly"
  backend/src/simforge/economy/nk3/` shows no float claim (manual), full pytest, ruff, mypy pass?

### Slice 3: API, registry and contract (risky: inputs and limits; `builder-risky`, `/security-review`)
Route and info (D10), `NK3` entry with tolerances and headline, `api/registry.py`, response union
in `api/outputs.py`, a `CASES` entry appended in `tests/api/test_registry.py`, golden appended,
`make api-types`.
**Acceptance.**
- **Test files:** new `backend/tests/api/test_nk3_api.py` (default run, save and replay
  "identical", stored inputs rebuild the request, headline), new
  `backend/tests/api/test_nk3_limits.py` (422 for every slice-2 refusal over HTTP, including the
  D4 instability, and a body over the decision-14 cap); appended case in
  `backend/tests/api/test_registry.py`; `backend/tests/api/golden_runs.json`.
- **Commands:** `scripts/run_logged.sh s3-api 'cd backend && uv run pytest tests/api/test_nk3_api.py
  tests/api/test_nk3_limits.py tests/api/test_registry.py tests/api/test_golden_digests.py
  tests/api/test_replay.py tests/api/test_run_outputs.py -q'`; `cd backend && uv run python -m
  tests.api.pin_golden_runs` then `git diff backend/tests/api/golden_runs.json`; `make api-types`
  then `scripts/run_logged.sh s3-tsc 'cd frontend && npx tsc --noEmit'`; full pytest; the common
  commands; `/security-review` on the slice diff.
- **Checks:** (1) Every refusal, the instability included, is a 422 naming what to change, and a
  stored run with unstable inputs replays as a verdict, not a 500? (2) The golden diff only
  appends `economy.nk3` 1.0.0? (3) Every summary field has one replay rule with a reason and a
  saved run replays "identical"? (4) The regenerated contract is in the slice and `tsc` passes?
  (5) `/security-review` finds nothing unresolved; full pytest, ruff, mypy pass?

### Slice 4: the page (routine: `test-writer`, `builder`)
D11: `frontend/src/app/economy/nk3/page.tsx`, `components/Nk3Lab.tsx`, `components/Nk3Results.tsx`,
`lib/economy/nk3Fields.ts`; nav link in `app/layout.tsx`; `lib/runs/pages.ts`, `lib/api/models.ts`,
`lib/export/tables.ts`, `lib/reference/overlay.ts`, `lib/reference/compare.ts` (ARCHITECTURE
"Adding a new model", step 4). `ShockListEditor.tsx` unchanged.
**Acceptance.**
- **Test files:** new `frontend/src/components/Nk3Lab.test.tsx`, `frontend/e2e/nk3.spec.ts`;
  updated `frontend/src/lib/export/tables.test.ts`, `frontend/e2e/stored-fields.spec.ts`;
  unchanged `ShockListEditor.test.tsx`, `AdAsLab.test.tsx`, `e2e/ad-as.spec.ts`.
- **Commands:** `scripts/run_logged.sh s4-vitest 'cd frontend && npx vitest run
  src/components/Nk3Lab.test.tsx src/components/ShockListEditor.test.tsx
  src/components/AdAsLab.test.tsx src/lib/export/tables.test.ts'`; `git diff --stat HEAD --
  frontend/src/components/ShockListEditor.tsx frontend/src/components/AdAsLab.test.tsx
  frontend/e2e/ad-as.spec.ts` (prints nothing); `scripts/run_logged.sh e2e 'scripts/check.sh --e2e'`.
- **Checks:** (1) The default run shows the four series against the zero line labelled
  "baseline (no shock)", the summary under the
  "illustrative model output" note, E1-E8 under Assumptions, the ChecksTable and the stability
  triangle with the current point inside? (2) A permanent demand shock shows π̃* dashed at
  d/(aφ_π) and r̃* at d/a? (3) φ_π = 2 (other defaults) shows the server's 422 beside the form and
  no stale chart? (4) A run saves, reopens from `?run=`, pins as a reference and appears in the
  stored-fields case; the CSV has `name [unit]` headers? (5) `scripts/check.sh --e2e` passes in full?

### Slice 5: docs, guide, brief and close-out (routine: `builder`)
`SCIENTIFIC_VALIDATION.md` section `economy.nk3` v1.0.0 (proved R1-R8, R7-R8 on paper and in fractions; tested; observed;
assumptions apart; thresholds; limitations: fixed r*, no lower bound, backward expectations,
abstract periods); `ARCHITECTURE.md` decision 26 and the API table; `README.md` endpoint;
`ROADMAP.md` 3.3 ✅ with this plan's path; `docs/ECONOMY_LEARNING_GUIDE.md` Part 13 (about 250
lines, intuition first: the central bank as a thermostat, the lag, why too strong a reaction
overshoots (the triangle), the steady-state inflation gap from a fixed r* (not
the Barro-Gordon bias), Okun; checkpoints and exercises
without solutions); `docs/briefs/3.3.md`; the D3 citations checked or labelled (Taylor 1993:
quarterly data, annualised rates; Okun: original coefficient about 3, 2 the later rule of thumb); `docs/INDEX.md`
regenerated; this plan's status.
**Acceptance.**
- **Files:** those listed above.
- **Commands:** `scripts/run_logged.sh s5-docs 'python3 scripts/check_excerpts.py && python3
  scripts/doc_index.py --check'`; `grep -c "" docs/ECONOMY_LEARNING_GUIDE.md` before and after;
  `git diff HEAD -- ROADMAP.md`; `scripts/run_logged.sh e2e 'scripts/check.sh --e2e'`.
- **Checks:** (1) Excerpt and index checks pass? (2) Part 13 is 200-300 lines with a "Checkpoint"
  and an "Exercises" heading and no solutions? (3) (manual) SV labels every claim proved, tested or
  observed, with timing, expectations and the real-rate reading under assumptions? (4) (manual) The
  ROADMAP diff changes only the 3.3 row; ARCHITECTURE has decision 26; the brief labels every
  claim? (5) `scripts/check.sh --e2e` passes?

## Risks
- **Tolerance too tight** (largest): the O(H²) kernel bound is new; the coupling term
  κaφ_x E^x into π̃ and near-repeated eigenvalues (T ≈ 0, small φ_x) need the grid of slice 1. A
  miss is debugged, never loosened.
- **Near the boundary**: spectral radius ≈ 1 gives slow decay (C4 says how long), not an error.
- **Framing**: "the Taylor principle" here is φ_π > 0 because r is real (Decisions for the author
  1); the page says so. Results are illustrative, not forecasts; there is no lower bound on r.
- **Unverified**: every count, threshold and worst case (measured in slices 1-2); the D3 citations.

## Out of scope / Not done
- Moving the Δe helper into `economy/shocks.py` for `ad_as` and `nk3` (would touch 3.2).
- A nominal-rate series; an adjusting r*; a lower bound on the rate; showing explosive runs (D4b).
- Peak, half-life, cumulative loss, sacrifice ratio (3.4); rational expectations.

## Genuine stops found
None. Checked: no new dependency; no roadmap scope or order change (the 3.3 row only); Track A
untouched; no auth, network or new stored data kind; existing models not re-versioned; no
guard-rail file touched. Forks taken with the recommended answer: 1 (order), 2 (four kinds from
1.0.0), 3 (one model per concept), 4 (Unicode equations), 6 (abstract periods), 10 (fixed r*).

## Review record
2026-11-29, 3 `reviewer`s (angles a, b, c). Must-fix applied: (1) λ_big with sgn(0) := +1
(D7) and two T̂ = 0 grid points in slice 1; (2) absolute coefficient bounds δ_T, δ_q
(Tolerances, D10, eigenvalue tolerance) and a non-dyadic cancellation grid point. Should-fix
applied: "steady-state inflation gap from a fixed r*" (not Barro-Gordon); D3 defaults labelled,
Taylor's quarterly data and Okun's original ≈ 3 noted and added to slice 5; "baseline (no
shock)" label; Carlin-Soskice real-rate timing with a Taylor rule instead of MR; D_p in R3 and
the full π̃* in E7; R5 restricted and labelled a test of the reference; k_x = n + c; bounds and
h_j computed in the test file; the mutants' four-kind case with φ_x > 0. Also fixed: D4's
"C5" now reads C4.
