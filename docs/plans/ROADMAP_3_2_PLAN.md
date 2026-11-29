# Roadmap 3.2 plan: AD-AS, short and long run

Status: **built** (2026-11-28: slices 1-5 on branch `claude/phase3-3-2-ad-as`; the plan was
reviewed first, 3 reviewers, must-fix applied) (stacked on the 3.1 branch; written with the phase plan
`docs/plans/ROADMAP_3_PHASE_PLAN.md`, the recommended answer taken at every fork, each fork
marked "Fork" below). It touches the scientific core, so it got 3 `reviewer`s (angles a, b, c
of the autopilot skill, step 3); must-fix M1-M5 applied in Tolerances (underflow), D6-D7
(half-life, C4, Δp*), D4 (cost-push meaning and cap) and D11 (editor props); worth-doing
items applied where one line, the rest under "Not done". The lessons of the 3.1 reviews are built in from the start (Tolerances, D7,
D9): per-component rounding bounds with the starting value included, per-period judgement of
every residual check, assumptions labelled as assumptions, "up to rounding" never "exactly".

## Scope
**Row:** `ROADMAP.md:124`, step 3.2 "AD-AS, short and long run": aggregate demand against
short-run aggregate supply with backward-looking expectations, converging to long-run supply at
potential output; demand, cost-push, monetary and fiscal shifts as baseline against scenario.
Capability map "Short-run macro: Core: ... AD-AS (short and long run)", "Experiments" (shocks,
baseline against scenario) and "Interpretation" (equations in the UI, results labelled
illustrative) (`ROADMAP.md:46-50`). Phase plan P1-P4, P7 and forks 2, 3, 6, 7 (price-level
form; abstract periods; the four kinds from version 1.0.0).
**In:** `economy.ad_as` v1.0.0 (pure engine, model, checks), its API, page `/economy/ad-as`,
docs, guide chapter (Part 12) and brief; a shared `ShockListEditor` extracted from
`MultiplierLab` (D11; its second real user).
**Out:** the NK model, the shock library and IRFs, schools, Monte Carlo, sensitivity
(3.3-3.7); interest rates and crowding out (3.3); a potential-output (LRAS) shift; rational
expectations (`ROADMAP.md:51`, "Later"); `economy.multiplier` and `economy.solow` unchanged
(no version bump; the frontend extraction leaves their responses alone); Track A's E5 explorer
(`docs/IB_FOUNDATIONS.md:219`, an optional precursor; nothing here builds or waits for it).

## Before deciding
1. **What an economist would do that a naive plan would not.** (a) **State the AD equation
   and the timing** (the phase reviewers' note): AD x_t = d_t + η(m_t − p_t) (real balances;
   η = 1 is the quantity equation in logs, m + v = p + y, with v absorbed in d), SRAS
   p_t = p^e_t + κx_t + s_t, expectations p^e_t = p_{t−1} (naive; adaptive with weight 1),
   both equations holding **simultaneously within period t**, the expectation predetermined.
   The timing and the expectation rule are **assumptions**, labelled as such. (b) **Solve the
   period's two equations together** and read off the convergence factor φ = 1/(1 + ηκ): each
   period the remaining gap shrinks by φ, with no oscillation possible for η, κ > 0 (a proved
   property of this form, not an observation). (c) **Separate the AD shift from its impact
   split**: a horizontal AD shift D splits on impact into output φD and price κφD (the slope
   of SRAS); κ → 0 is the Keynesian flat-SRAS limit, κ → ∞ the classical vertical one; both
   limits are tests. (d) **Long-run neutrality as a theorem**: a permanent money change Δm
   gives Δp* = Δm and Δx* = 0; a permanent demand or fiscal shift gives Δp* = Δd/η; a
   temporary cost-push shock leaves the long run unchanged. (e) **Cumulative output gap**: a
   permanent Δm gives Σ_t x_t → Δm/κ, an exact limit (a sacrifice-ratio precursor; the ratio
   itself is 3.4). (f) **Work in gaps, compute each variable by a contracting recurrence of its
   own** (the 3.1 lesson "deviations, not differences"): reading x off AD as d + η(m − p)
   cancels as p → p*, so x_t gets its own recurrence and the AD and SRAS equations become
   per-run residual checks. (g) **State how fiscal shifts enter**: through d_t, one for one,
   the size being the AD shift already including any multiplier (the 3.1 model's k is not
   composed in; no crowding out until 3.3).
2. **Raw material (checked).** `economy/shocks.py:19-34` (`ShockProfile`, `shock_path`);
   `economy/equations.py:7-17` (`ILLUSTRATIVE_NOTE`, `Equation`); `economy/multiplier/`
   (`simulation.py` pure engine, `schemas.py:19-21` limits and `:26-160` schemas,
   `model.py:109-138` U, `_gamma` and threshold derivations in comments, `:279` checks, `:448`
   run); `api/routes/economy.py:162-240` (`_multiplier_tolerances`, `MULTIPLIER` entry,
   headline); `ARCHITECTURE.md:532-559` (decision 24; 23 is taken by 2.6 on another branch);
   frontend `MultiplierLab.tsx`, `MultiplierResults.tsx`, `EquationsList.tsx`,
   `IllustrativeNote.tsx`, `lib/economy/multiplierFields.ts`; tests
   `tests/economy/test_multiplier*.py`, `tests/api/test_multiplier_{api,limits}.py`,
   `test_registry.py`, `golden_runs.json`; `SCIENTIFIC_VALIDATION.md:1746` (3.1's section, the
   template); guide Part 11 at `docs/ECONOMY_LEARNING_GUIDE.md:677`.
3. **Methods and tools.** NumPy for the two recurrences; stdlib `fractions.Fraction` for exact
   references and `decimal` (50 digits, `Decimal.ln`) for the half-life reference. No SciPy;
   no new dependency (`backend/pyproject.toml:7-13`).
4. **What proves it right, other than Claude saying so.** R1-R8 in exact rational
   arithmetic; the reduced recurrences equal a **per-period exact solve of the two structural
   equations** in `Fraction` (two independent computations; checked in this session on one
   case of three mixed shocks, η = 1, κ = ½, 30 periods: equal); closed forms R3 against exact
   iteration; neutrality R5 and the limits R7 as theorems; four planted mutants the reference
   helper must reject; the golden digest per version.

## Decisions
Each: options, **choice**, reason. Reversal: before the owning slice, edit the decision; after
it, edit that slice.

- **D1. Model form** (phase fork 7). (a) **price-level form, gap variables**: x_t = y_t − ȳ
  (output gap), p_t (price level), both in log points from the baseline steady state;
  AD x_t = d_t + η(m_t − p_t), SRAS p_t = p_{t−1} + κx_t + s_t, LRAS x = 0; (b) Mankiw's
  inflation-form dynamic AD-AS (nearly the 3.3 model). (a) matches IB diagrams and stays
  distinct from 3.3. Reverse: before slice 1.
- **D2. Normalisation and units** (P7, fork 6). (a) **steady state at x = p = 0, no ȳ or m̄
  input**: potential is the line x = 0, prices are measured from the starting level; units
  "log points (≈ percent for small changes)", periods abstract; (b) inputs ȳ and m̄ with
  level paths. (a) removes two inputs that only add constants and a cancellation source;
  y = ȳ + x is stated in the UI. The model is exactly linear in its variables; the link to
  levels (log-linearisation) is an approximation and labelled so; at large sizes the gap is
  stated (100 log points is a factor e, ≈ +172%, not +100%). Fork. Reverse: before slice 2.
- **D3. Inputs.** η ∈ [0.1, 5] (AD slope in real balances), κ ∈ [0.01, 5] (SRAS slope),
  horizon H ∈ [1, 400], at most 4 shocks, |size| ≤ 100 log points, start_period ∈ [1, H − 1].
  So ηκ ∈ [0.001, 25], φ ∈ [1/26, 0.999]. Defaults: η = 1 (the quantity equation, Before
  deciding 1a), κ = 0.5 (illustrative, stated as such; φ = 2/3); default shock: one permanent
  +5 monetary shift at period 5.
- **D4. Shocks** (P3, fork 2). `AdAsShock{kind: "demand" | "fiscal" | "monetary" | "cost_push",
  profile: ShockProfile}`. Demand and fiscal add to d_t (fiscal one for one, D1 and Before
  deciding 1g), monetary to m_t, cost-push to s_t; all act in their start period.
  **Meaning of s_t** (stated in the plan, the equations' meaning and the page): under
  p^e_t = p_{t−1}, s_t adds to **this period's inflation**, not a one-off level shift of SRAS;
  a shock with persistence ρ is an inflation impulse every period it lasts, and its cumulative
  gap is −a/(κ(1 − ρ)) (R6), which explodes as ρ → 1. **Cost-push persistence is capped at
  ρ ≤ 0.9** (refused above, message naming the cap): the impulse's memory 1/(1 − ρ) is then at
  most 10 periods, its cumulative gap at most 10 one-off shocks' (−10a/κ), and output returns
  to potential well inside H, which is the row's LRAS lesson; at ρ = 1 it would never return
  (x* = −s/κ). Fork: (b) any ρ < 1 with a page warning above 0.9; (c) allow ρ = 1 and show the
  permanent gap as the lesson. Reverse: before slice 2.
- **D5. Engine: two contracting recurrences.** With φ̂ = fl(1/fl(1 + fl(ηκ))):
  price p_t = φ(p_{t−1} + κd_t + κη·m_t + s_t); gap x_t = φ(x_{t−1} + Δd_t + ηΔm_t − ηs_t),
  where Δe_t = e_s at the start and fl(fl(ρ − 1)·e_{t−1}) after it (no subtraction of two
  nearly equal path values). Both start from x_0 = p_0 = 0, exact zeros, so the starting-value
  error is 0 by construction (a test asserts it bit-exact; the bound still carries the term).
  Option (b), x_t from AD after p_t, rejected (Before deciding 1f).
- **D6. Outputs.** Periods 0..H: baseline paths (identically 0, drawn as reference lines) and
  scenario x_t, p_t; inflation π_t = p_t − p_{t−1} (one rounding, labelled); diagram data per
  period, AD position p*_t = m_t + d_t/η and SRAS position p_{t−1} + s_t (the price at
  potential on each curve; the page draws lines of slopes −1/η and κ through them);
  summary: `convergence_factor` φ, `adjustment_half_life` ln 2 / log1p(ηκ) periods, both
  labelled **properties of the adjustment mechanism (how fast expectations catch up), not of
  this run's response**, which decays at the slower of φ and the shock's ρ (ρ = 0.999 at the
  defaults: half-life 1.7 periods, response for hundreds); `long_run_price_change` Δp*, always
  a number: the R5 closed form over permanent shocks, and **0 when every shock is temporary**
  (labelled "all shocks temporary: prices return to the start", R5), `impact_output_gap` and
  `impact_price_change` (the first-listed shock alone, closed form R4; the monetary price
  impact computed as fl(κη)·φ̂·a, never fl(1 − φ̂)·a, which cancels when ηκ is small), `final_output_gap` x_H, `final_price_change` p_H;
  `equations`, `assumptions`, `units`, `method_note`, `illustrative_note`, `checks`.
- **D7. Per-run checks** (decision 12). C1 `identical_before_first_effect`: x, p, π exactly 0
  for t < s_min (exact identity, mismatches = 0). C2 `ad_residual` and C3 `sras_residual`
  (numerical diagnostics): max over periods of |residual_t| / B_t, **each period against its
  own bound B_t** ("Tolerances", including the underflow term), threshold 2; only periods
  t < s_min have B_t = 0, and there the residual must be 0 exactly (C1's periods). C4
  `distance_to_long_run` (informational, `passed = null`): |x_H| and |p_H − Δp*|, with the
  periods still needed for λ^n < 1e-6, where λ = max(φ, the largest ρ < 1 among the shocks). A check that cannot
  fail gives no verdict.
- **D8. Equations** (P4): E1 AD, E2 SRAS, E3 expectations p^e_t = p_{t−1} (labelled
  assumption), E4 LRAS x = 0, E5 the reduced price recurrence with φ = 1/(1 + ηκ), E6 the
  long run p* = m + d/η, E7 the shock path; Unicode text, each with a one-line meaning.
- **D9. API.** `POST /api/v1/economy/ad-as/simulate`, `GET /api/v1/economy/ad-as/info`;
  `AD_AS` `ModelEntry`, headline "φ {φ}, long-run Δp {Δp*}". Replay tolerances, per field:
  φ and half-life 1e-12 relative (a few roundings, and `log`/`log1p` within a few ulp, an
  assumption about the platform's libm, stated); Δp* absolute 2γ_4·Σ|terms| (|Δd/η| or |Δm|
  over permanent shocks: one division, up to 3 additions; exact when 0); impact gap and price 2γ_6 relative
  (φ̂'s γ_3, the coefficient's 1-2 roundings, one product); final gap and price twice E^x_H and
  E^p_H; a 0 from no shock compared exactly. No work budget: cost O(H·4).
  (Slice 3:) every rule is derived from the validated stored inputs, never the stored summary
  (a malformed summary gives a verdict, not a 500); the baseline paths, identically 0 by D2, are
  not sent (the page draws the zero lines).
- **D10. Page.** `/economy/ad-as` in `Workspace`: Parameters (η, κ, H, the shock list);
  Visualisation (x_t and p_t against the zero baseline with Δp* dashed; π_t; the AD-AS plane:
  LRAS at x = 0, AD and SRAS at period s_min − 1, s_min and H, and the path of (x_t, p_t));
  Results (`IllustrativeNote`, summary table); Assumptions (`EquationsList`,
  `AssumptionsList`); Validation (`ChecksTable`); `ReferenceRunPanel`; nav link "AD-AS" after
  "Multiplier". One line under the editor: "demand and fiscal shifts enter identically here
  (both move d_t); the label records the cause"; one line on s_t's meaning (D4).
- **D11. Shock list editor.** (a) **extract `components/ShockListEditor.tsx` from
  `MultiplierLab`, with the kinds, the profile fields with per-model bounds (size ±1e4 for the
  multiplier, ±100 for AD-AS; ρ ≤ 0.9 for cost-push), the default shock (multiplier:
  government_spending +10 at 5; AD-AS: monetary +5 at 5) and the maximum count as props**
  (two real users in one lab, the frontend
  analogue of the `physics/sweep_checks.py` precedent); (b) copy it. (a) avoids two drifting
  copies; `MultiplierLab.test.tsx` and `multiplier.spec.ts` must pass unchanged as its guard.
- **D12. ARCHITECTURE decision 25** (the next free number after 24): AD-AS as a new model in
  gap form; two contracting recurrences cross-checked by the structural equations;
  `ShockProfile`'s second user; the shared editor; `_gamma` stays per module (a 4-line helper,
  not a shared abstraction).

## Reference formulas (derived on paper in slice 1; checked by the reviewers)
φ = 1/(1 + ηκ) ∈ (0, 1); n = t − s; a shock of size a, persistence ρ, from s.
- **R1** Reduction: substituting AD into SRAS gives p_t = φp_{t−1} + (1 − φ)(m_t + d_t/η) + φs_t
  and x_t = φx_{t−1} + φ(Δd_t + ηΔm_t − ηs_t), equal in exact arithmetic to the per-period solve
  of AD and SRAS together (x_0 = p_0 = 0).
- **R2** Stability: the homogeneous parts decay as φ^n, monotonically (0 < φ < 1 for ηκ > 0).
- **R3** Paths: with AD shift D (demand, fiscal: D = a; monetary: D = ηa),
  p_t = κφD·Σ_{j=0}^{n} φ^j ρ^{n−j} = κφD(φ^{n+1} − ρ^{n+1})/(φ − ρ) (ρ ≠ φ), κφD(n + 1)φ^n
  (ρ = φ); x_t then follows from AD: x_t = aρ^n − ηp_t (demand, fiscal), x_t = η(aρ^n − p_t)
  (monetary); permanent (ρ = 1): p_t = (D/η)(1 − φ^{n+1}), x_t = Dφ^{n+1}.
  Cost-push: p_t = φa(φ^{n+1} − ρ^{n+1})/(φ − ρ) (ρ ≠ φ), x_t = −ηp_t.
- **R4** Impact split (n = 0): demand and fiscal x_s = φa, p_s = κφa; monetary x_s = ηφa,
  p_s = (1 − φ)a = κηφa (computed in the second form, D6); cost-push p_s = φa, x_s = −ηφa (stagflation: p up, x down).
- **R5** Long run: permanent Δm: Δp* = Δm, Δx* = 0 (neutrality); permanent Δd: Δp* = Δd/η;
  any ρ < 1 shock: p, x → 0. At a finite horizon tests compare paths with R3's finite forms
  and the summary's Δp* with the closed form, never p_H with Δp*.
- **R6** Cumulative gap: permanent Δm: Σ_{n=0}^{N} x = ηΔm·φ(1 − φ^{N+1})/(1 − φ) → Δm/κ;
  permanent Δd: → Δd/(ηκ); one-off cost-push a: → −a/κ; cost-push with ρ < 1: → −a/(κ(1 − ρ)).
- **R7** Limits (tests named "at the bounds", since they run at κ = 0.01 and 5, not in the limit): as κ → 0 (φ → 1), p_s/D → 0 and x_s/D → 1; as κ → ∞ (φ → 0), x_s → 0 and p_s → D/η
  (tested at the bounds κ = 0.01, 5 with η = 5, against R4 values in `Fraction`, and by sign).
- **R8** Superposition: several shocks give the sum of the single responses. Half-life
  ln 2/ln(1 + ηκ), referenced in `decimal` at 50 digits; the float value must agree to 1e-13
  relative (fixed now: γ_3 for 1 + ηκ's inputs plus a few ulp of `log1p`, `log` and the division,
  with a wide margin).

## Tolerances (floats against exact rationals; justified, fixed before results are seen)
Inputs are converted exactly (`Fraction(x)`), so only the code's rounding is measured. u = 2⁻⁵³,
γ_k = ku/(1 − ku) (Higham 2002, §3.1); every count is rechecked against the code as written in
slice 1 and the test states the final count.
- **Coefficients.** φ̂: relative error ≤ γ_3, δ_φ = γ_3φ. Price coefficients κ, fl(κη), 1;
  gap coefficients 1, η, −η.
- **Components, per shock** (3.1 lesson: never of a summed shock, which cancelling shocks make
  tiny). Path values by repeated multiplication: relative ≤ γ_n; Δe_t: ≤ γ_{n+2} of |Δe_t|
  (ρ − 1 is exact for ρ ∈ [½, 1] by Sterbenz, one rounding otherwise; one product).
  K^p_t = Σ_i |v_i e_i,t|, K^x_t = Σ_i |u_i,t| (|ηΔm|, |Δd|, |ηs|), n from s_min.
- **Path bounds** (first order, starting-value term included even though it is 0 here):
  E^p_t = φ^t·E^p_0 + γ_{3n+7}·Σ_{j=0}^{n} φ^{j+1}K^p_{t−j} + δ_φ·Σ_{j=0}^{n} (j + 1)φ^j K^p_{t−j},
  E^x_t the same with K^x and γ_{3n+8} (n path, 2 for Δe, 1 coefficient, 3 summing 4 components,
  2 per step over n + 1 steps; price: 2 for the coefficient, no Δe), E_0 = 0.
- **Underflow (absolute term).** Relative bounds alone fail once paths go subnormal (at η = κ
  = 5, φ = 1/26, a one-off shock of size 5 at period 1, x and p are subnormal near t = 218 with
  residuals of order 1e-322 while γ·S ≈ 0). Every operation is modelled as fl(x∘y) =
  (x∘y)(1 + δ) + ε, |ε| ≤ μ = 2⁻¹⁰⁷⁴ (Higham 2002, §2.1, gradual underflow), so each bound gets
  an absolute term: E^p_t += c_p·μ·Σ_{j=0}^{n} φ^j and E^x_t += c_x·μ·Σ_{j=0}^{n} φ^j (c_p, c_x the
  operations per step, counted in slice 1), and B^AD_t, B^S_t add μ times their own operation
  counts. Hence B_t > 0 for every t ≥ s_min.
- **C2.** r^AD_t = x̂_t − fl(d̂_t + η(m̂_t − p̂_t)); B^AD_t = E^x_t + ηE^p_t + γ_{n+3}(K^d_t + ηK^m_t) +
  γ_4σ_t, σ_t = |d_t| + η|m_t| + η|p_t| + |x_t| (K^d, K^m: the demand-plus-fiscal and monetary
  path magnitudes). **C3.** r^S_t = p̂_t − p̂_{t−1} − κx̂_t − ŝ_t; B^S_t = E^p_t + E^p_{t−1} +
  κE^x_t + γ_nK^s_t + γ_4(|p_t| + |p_{t−1}| + κ|x_t| + |s_t|). Each period is judged against its
  own B_t (3.1 lesson: no global scale).
Tests and thresholds use **twice** the first-order bounds (second-order margin; nu·H ≪ 1 for
H ≤ 400). A measured worst case on the slice-1 grid above a bound is a finding
(`systematic-debugging`), never a reason to loosen it.

## Seams (where tests attach; what each catches and misses)
1. **Engine** (`economy/ad_as/simulation.py`): R1-R8 in `Fraction`, the per-period exact
   solve, mutants. *Catches* timing, slope, sign and expectation errors. *Misses* schemas,
   checks, HTTP.
2. **Model and checks** (`model.py`, `schemas.py`): C1-C4 on hand-made perturbations; schema
   refusals. *Catches* check logic, per-period thresholds, refusals. *Misses* HTTP.
3. **API and registry**: 422s, golden, replay, contract. 4. **Frontend**: Vitest, Playwright;
   *misses* the science (seams 1-2).

## Slices (test-first with `tdd`)
Common commands (from the root): `scripts/run_logged.sh lint 'cd backend && uv run ruff check
. && uv run ruff format --check . && uv run mypy'`. "Full pytest" is
`scripts/run_logged.sh <slice>-pytest 'cd backend && uv run pytest -q'`; allowed failures:
those under "Known red" in `docs/HANDOFF.md` at build time (none on 2026-11-28,
`docs/HANDOFF.md:13`). "No existing test changed" means `git diff --stat --diff-filter=MDR
HEAD -- backend/tests frontend/src frontend/e2e` lists only files the slice names.

### Slice 1: the engine (risky: scientific core; `test-writer-risky`, `builder-risky`, 1 `reviewer`)
`economy/ad_as/__init__.py`, `economy/ad_as/simulation.py` (pure: `AdAsEconomy` dataclass,
`convergence_factor`, `half_life`, `price_components`, `gap_components`, `simulate_price`,
`simulate_gap`, `long_run_price_change`, `impact`), reusing `economy/shocks.py` unchanged.
**Acceptance.**
- **Test files (new):** `backend/tests/economy/test_ad_as.py` with a helper
  `assert_matches_reference(simulate)` (per-period exact solve of AD and SRAS in `Fraction`)
  applied to the engine and to four mutants defined in the file: φ = 1/(1 + κ) (η dropped);
  expectations p^e_t = p*_t (no inertia); the shock one period late; +ηs_t in the gap recurrence.
- **Commands:** `scripts/run_logged.sh s1-engine 'cd backend && uv run pytest
  tests/economy/test_ad_as.py -q'` (red before, green after); full pytest; the common commands;
  the `git diff` above.
- **Checks:** (1) The reduced recurrences equal the per-period exact solve in `Fraction`, and R3,
  R4 (ρ ∈ {0, ½, φ, 1}) equal exact iteration, for every kind? (2) The float paths are within
  twice E^p, E^x per period on a grid including φ = 0.999 and 1/26, ρ = 0.999999, and a
  cancelling pair (+a at ρ = 0.5, −a at ρ = 0.5000001), and the underflow case (η = κ = 5, a
  one-off size-5 shock at period 1, H = 400), with x_0, p_0 bit-exact 0? (3) R5, R6
  finite forms, R7 at the input bounds, R8 superposition and the `decimal` half-life hold
  within their stated tolerances, and the signs of R4 hold for each kind? (4) Each mutant
  fails `assert_matches_reference` and the engine passes? (5) Full pytest (only the known red),
  ruff, format and mypy pass, and no existing test file changed?

### Slice 2: equations, schemas, model and per-run checks (risky: checks, tolerances, limits; `test-writer-risky`, `builder-risky`, 1 `reviewer`)
`economy/ad_as/schemas.py` (D3, D4: strict, finite, bounds, the cost-push ρ = 1 refusal,
start < H); `economy/ad_as/model.py` (`MODEL_INFO` `economy.ad_as` 1.0.0, `UNITS`,
`ASSUMPTIONS` incl. timing and naive expectations as assumptions, `EQUATIONS` E1-E7,
`METHOD_NOTE` "up to rounding", thresholds with derivations in comments, `per_run_checks`
C1-C4, `run`).
**Acceptance.**
- **Test files (new):** `backend/tests/economy/test_ad_as_checks.py`,
  `backend/tests/economy/test_ad_as_schemas.py`.
- **Commands:** `scripts/run_logged.sh s2-model 'cd backend && uv run pytest
  tests/economy/test_ad_as_checks.py tests/economy/test_ad_as_schemas.py
  tests/economy/test_ad_as.py -q'`; full pytest; the common commands.
- **Checks:** (1) C1 counts a 1-ulp change in x, p or π at any t < s_min and is 0 on the default
  run? (2) C2 and C3 flag a perturbation of 4·B_t planted in one late period of a run whose
  other periods have much larger bounds (per-period judgement), pass at 1·B_t, fail on a nonzero
  residual where B_t = 0 (t < s_min), pass the underflow case (η = κ = 5, one-off size 5 at
  period 1, H = 400), and the worst measured value on the slice-1 grid is below 2? (3) The
  schema refuses NaN, ±Infinity, unknown fields, η or κ out of range, |size| > 100, start = 0,
  start ≥ H, 5 shocks and cost-push ρ > 0.9, each message naming the value to change? (4)
  E1-E7 are present, E3 and the timing are in `ASSUMPTIONS` (not in a "proved" list), Δp* is
  0 (labelled) with only temporary shocks, and `grep -n "exactly" backend/src/simforge/economy/ad_as/`
  shows no use of it for a float result (manual reading of the grep's lines)? (5) Full pytest
  (only the known red), ruff, format and mypy pass?

### Slice 3: API, registry and contract (risky: inputs and limits; `builder-risky`, `/security-review`)
Route and info endpoint (D9), `AD_AS` entry with tolerances and headline, `api/registry.py`,
response union in `api/outputs.py`, a `CASES` entry appended in `tests/api/test_registry.py`,
golden pinned, `make api-types`.
**Acceptance.**
- **Test files:** new `backend/tests/api/test_ad_as_api.py` (default run; saved and replayed
  "identical"; stored inputs rebuild the request; headline), new
  `backend/tests/api/test_ad_as_limits.py` (422 for every slice-2 refusal over HTTP, plus a body
  over the cap of decision 14); appended case in `backend/tests/api/test_registry.py`;
  `backend/tests/api/golden_runs.json`.
- **Commands:** `scripts/run_logged.sh s3-api 'cd backend && uv run pytest
  tests/api/test_ad_as_api.py tests/api/test_ad_as_limits.py tests/api/test_registry.py
  tests/api/test_golden_digests.py tests/api/test_replay.py tests/api/test_run_outputs.py -q'`;
  `cd backend && uv run python -m tests.api.pin_golden_runs` then `git diff
  backend/tests/api/golden_runs.json`; `make api-types` then `scripts/run_logged.sh s3-tsc 'cd
  frontend && npx tsc --noEmit'`; full pytest; the common commands.
- **Checks:** (1) Every refusal is a 422 naming what to change? (2) The golden diff only appends
  `economy.ad_as` 1.0.0 and no other digest changes? (3) Every summary field has exactly one
  replay rule with a reason (decided by `test_registry.py`), and a saved run replays
  "identical" and recomputes bit-identical (decided by `test_ad_as_api.py`)?
  (4) The regenerated contract is in the slice and `tsc` passes? (5) Full pytest (only the known
  red), ruff, format and mypy pass?

### Slice 4: the page (routine: `test-writer`, `builder`)
D10, D11: `frontend/src/app/economy/ad-as/page.tsx`, `components/AdAsLab.tsx`,
`components/AdAsResults.tsx`, `components/ShockListEditor.tsx` (extracted; `MultiplierLab.tsx`
then uses it), `lib/economy/adAsFields.ts`; nav link in `app/layout.tsx`; `lib/runs/pages.ts`,
`lib/api/models.ts`, `lib/export/tables.ts`, `lib/reference/overlay.ts`,
`lib/reference/compare.ts` (ARCHITECTURE "Adding a new model", step 4).
**Acceptance.**
- **Test files:** new `frontend/src/components/AdAsLab.test.tsx`,
  `frontend/src/components/ShockListEditor.test.tsx`, `frontend/e2e/ad-as.spec.ts`; updated
  `frontend/src/lib/export/tables.test.ts`, `frontend/e2e/stored-fields.spec.ts`; unchanged
  `frontend/src/components/MultiplierLab.test.tsx`, `frontend/e2e/multiplier.spec.ts`.
- **Commands:** `scripts/run_logged.sh s4-vitest 'cd frontend && npx vitest run
  src/components/AdAsLab.test.tsx src/components/ShockListEditor.test.tsx
  src/components/MultiplierLab.test.tsx src/lib/export/tables.test.ts'`; `git diff --stat HEAD
  -- frontend/src/components/MultiplierLab.test.tsx frontend/e2e/multiplier.spec.ts` (prints
  nothing); `scripts/run_logged.sh e2e 'scripts/check.sh --e2e'`.
- **Checks:** (1) One assertion each: the default run shows x_t and p_t against the zero
  baseline, the dashed Δp*, π_t, the AD-AS plane with LRAS at x = 0, the summary under the
  "illustrative model output" note, E1-E7 under Assumptions, and the ChecksTable? (2) The editor
  offers the four AD-AS kinds, refuses a fifth shock and a size of 101 (a `ShockListEditor.test.tsx`
  case with the AD-AS props) while the multiplier props still accept 1e4, and a server 422 (permanent cost-push)
  appears beside the form? (3) The multiplier tests pass unchanged with the extracted editor?
  (4) A run saves, reopens from `?run=`, pins as a reference and appears in the stored-fields
  case; the CSV has `name [unit]` headers? (5) `scripts/check.sh --e2e` passes in full (only the
  known red)?

### Slice 5: docs, guide, brief and close-out (routine: `builder`)
`SCIENTIFIC_VALIDATION.md` section `economy.ad_as` v1.0.0 (proved R1-R8; tested; observed;
assumptions apart; thresholds and their derivation; limitations: no interest rate, no LRAS
shift, naive expectations); `ARCHITECTURE.md` decision 25 (D12) and the API table; `README.md`
endpoint; `ROADMAP.md` 3.2 ✅ with this plan's path; `docs/ECONOMY_LEARNING_GUIDE.md` Part 12
(about 250 lines: AD from real balances, SRAS and expectations, the impact split and φ, the
long run and neutrality, the four shifts, why the gap has its own recurrence; checkpoints and
exercises without solutions); `docs/briefs/3.2.md`; `docs/INDEX.md` regenerated; this plan's
status.
**Acceptance.**
- **Files:** those listed above.
- **Commands:** `scripts/run_logged.sh s5-docs 'python3 scripts/check_excerpts.py && python3
  scripts/doc_index.py --check'`; `grep -c "" docs/ECONOMY_LEARNING_GUIDE.md` before and after
  (the Part 12 line count); `git diff HEAD -- ROADMAP.md`; `scripts/run_logged.sh e2e
  'scripts/check.sh --e2e'`.
- **Checks:** (1) Excerpt and index checks pass? (2) Part 12 is 200-300 lines and has a
  "Checkpoint" and an "Exercises" heading with no solutions? (3) (manual) SV labels every claim
  proved, tested or observed, with expectations and timing under assumptions? (4) (manual) The ROADMAP diff
  changes only the 3.2 row; ARCHITECTURE has decision 25; the brief labels every claim? (5)
  `scripts/check.sh --e2e` passes (only the known red)?

## Risks
- **Tolerance too tight** (largest): first-order bounds omit O(u²); the factor 2 covers them
  for H ≤ 400. The Δe rounding and the two recurrences' independent errors are new against
  3.1; a miss is debugged, not loosened.
- **φ near 1** (κη = 0.001): φ^400 ≈ 0.67, far from the long run; C4 is informational and says
  how many periods remain.
- **Frontend extraction** touches 3.1's page; guarded by its unchanged tests (slice 4).
- **Framing**: "self-correcting" and "neutral" are model results under stated assumptions
  (naive expectations, fixed potential), not claims about real economies; the page says so.
- **Unverified:** every count, threshold and measured worst case (measured in slices 1-2); the
  libm accuracy assumption in D9.

## Out of scope / Not done
- A potential-output (LRAS) shift; ȳ and m̄ as inputs (D2b); cost-push persistence above 0.9 (D4b, c).
- The 0.9 cap on cost-push persistence is enforced by the server only (a 422 beside the form); the shared editor has no per-kind bounds yet (D11 listed it as a prop; whole-step review, 2026-11-28).
- Interest rates, crowding out and a policy rule (3.3); the sacrifice ratio (3.4); adaptive
  expectations with weight below 1; rational expectations (`ROADMAP.md:51`).
- Composing the 3.1 multiplier into the fiscal shift (the size is the AD shift).
- Review items (2026-11-28, worth doing, not applied): none beyond those applied in one line
  (monetary impact form, `decimal` tolerance, large-size units, the fiscal-equals-demand line,
  C2's γ_{n+3}, R7 test names, the manual and command marks in the Acceptance checks).

## Genuine stops found
None. Checked: no new dependency (`backend/pyproject.toml:7-13`; `decimal`, `fractions` are
stdlib); no roadmap scope or order change (the work is the 3.2 row); Track A untouched; no
auth, network or new stored user data (inputs stored as for every model); stored runs
unchanged (one model appended, `economy.multiplier` not re-versioned); no guard-rail file
touched. Forks taken with the recommended answer: D1 (price-level form), D2 (gap
normalisation), D4 (cost-push ρ capped at 0.9), D11 (shared editor).
