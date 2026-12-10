# Roadmap 5.4 plan: ordinary least squares with diagnostics (`quant.stats.ols`)

Status: **plan, in review** (2026-12-10). Phase plan row 5.4; capability map "Statistics, Core:
OLS with robust standard errors, residual diagnostics". Touches the scientific core, so 3 fresh
reviewers (statistics, numerics and inputs, scope and teaching) before any build. At every fork
the recommended option is taken and listed at the end.

## Scope
**In:** a straight-line (linear in the coefficients) fit of one numeric response on 1-10 numeric
predictors of the 5.1 cleaned table, with an optional intercept: coefficients, classical and
heteroscedasticity-consistent (HC) standard errors, t intervals and p-values, R², adjusted R²,
the overall F test, the residual standard deviation, the design's condition number, and
residual diagnostics (residuals against fitted values, a normal Q-Q plot, leverage, Cook's
distance, Breusch-Pagan, Jarque-Bera, Durbin-Watson), each labelled with what it assumes; a
**coverage simulation** for the slope's intervals with equal and unequal error variances; one
bundled sample with known true parameters. **Out:** derived terms (x², interactions, dummies
from categories; a user can add columns to the file), weighted or generalised least squares,
regularised regression, stepwise selection, prediction intervals for new x (5.6 brings
prediction intervals for forecasts), the Track A Q3 module.

## Before deciding
- **Model and notation.** y = Xβ + ε with n complete rows and p coefficients (p = predictors +
  1 with an intercept). β̂ minimises the sum of squared residuals e = y − Xβ̂. Rows are
  **listwise complete** (response and every predictor valid): unlike correlation, a fit needs one
  common set of rows. The count used and the count dropped are shown.
- **Solving: Householder QR, never the normal equations** (phase plan (c)). Forming XᵀX squares
  the condition number. Steps: scale each column of X to unit Euclidean norm (exact up to one
  rounding per entry; undone at the end), QR with column pivoting (`scipy.linalg.qr`,
  `pivoting=True`, LAPACK `dgeqp3`), β̂ from R β̂ = Qᵀy, then **one step of iterative refinement**
  with an exactly computed residual: r = y − Xβ̂ with each product split exactly (Dekker's
  two-product with Veltkamp splitting) and each row summed by `math.fsum`, then β̂ += the QR
  solution for r. Measured at planning time (2026-12-10, scripts kept out of the repository,
  minimum LRE of the coefficients against exact `Fraction` normal equations on the same doubles):

  | File | n | p | κ (scaled X) | QR only | QR + refinement | exact vs certified (C) |
  |---|---|---|---|---|---|---|
  | Norris | 36 | 2 | 2.8 | 12.4 | 15.7 | 14.1 |
  | Pontius | 40 | 3 | 18 | 12.7 | 15.5 | 13.5 |
  | NoInt1 | 11 | 1 | 1 | 16.0 | 16.0 | 14.7 |
  | NoInt2 | 3 | 1 | 1 | 15.7 | 16.0 | 15.4 |
  | Filip | 82 | 11 | 5.2e9 | 7.4 | 7.6 | 7.6 |
  | Longley | 16 | 7 | 4.3e4 | 10.9 | 11.4 | 14.6 |
  | Wampler1 | 21 | 6 | 2.2e3 | 9.8 | 16.0 | 16.0 |
  | Wampler2 | 21 | 6 | 2.2e3 | 13.9 | 16.0 | 13.2 |
  | Wampler3 | 21 | 6 | 2.2e3 | 9.6 | 10.9 | 16.0 |
  | Wampler4 | 21 | 6 | 2.2e3 | 8.9 | 8.9 | 16.0 |
  | Wampler5 | 21 | 6 | 2.2e3 | 6.9 | 6.9 | 16.0 |

  Wampler3-5 have large residuals by design, and a least-squares solution's sensitivity grows
  with κ² times the residual size, so their digits are lost by the problem, not the method.
  Filip's inputs, read as doubles, allow only 7.6 digits (C), and the code reaches that; so Filip
  is **fitted, not refused**, with its condition number and a collinearity note shown.
- **Rank.** A pivoted diagonal |R_kk| ≤ max(n, p) · ε · |R_11| (LAPACK's and NumPy's
  convention) means a predictor is (nearly) a combination of the others: a 422 naming that
  predictor ("x3 is a combination of the other predictors, so its coefficient is not
  determined"). The condition number κ of the column-scaled X (from its singular values) is
  always shown; at κ ≥ 10⁶ a note says that the predictors are nearly collinear and about
  log₁₀ κ digits of the coefficients are at risk.
- **Classical inference.** s² = Σe²/(n − p); Cov(β̂) = s² (XᵀX)⁻¹ = s² R⁻¹R⁻ᵀ (permutation and
  scaling undone). t = β̂ⱼ/SEⱼ on n − p degrees of freedom; interval β̂ⱼ ± t₁₋α/₂ SEⱼ. Labelled
  **exact if the errors are independent, normal and of equal variance** (not checked; the
  diagnostics speak to it). n − p ≥ 1 required (422 otherwise). F = (explained / (p − 1)) /
  s² with p − 1 and n − p df, exact under the same assumptions, only with an intercept and
  p ≥ 2.
- **R².** With an intercept, 1 − RSS/TSS with TSS centred on ȳ; without one, the uncentred
  1 − RSS/Σy² (what NIST certifies for NoInt1-2), labelled so, because the two are not
  comparable. Adjusted R² = 1 − (1 − R²)(n − i)/(n − p), i = 1 with an intercept, else 0. RSS
  and TSS by `math.fsum` of exactly computed squares where cheap (the residuals already exact).
- **HC standard errors** (fork 1): Cov_HC = (XᵀX)⁻¹ Xᵀ diag(ωᵢ) X (XᵀX)⁻¹ = R⁻¹ Qᵀ diag(ωᵢ) Q R⁻ᵀ,
  ω = e² (HC0, White 1980), e² n/(n − p) (HC1), e²/(1 − hᵢ) (HC2), e²/(1 − hᵢ)² (HC3, MacKinnon
  and White 1985), hᵢ = ‖row i of Q‖² the leverage. **HC3 is shown beside the classical errors;
  HC0-HC2 on request.** Intervals and p-values from t on n − p df, labelled **asymptotic**
  (valid for large n with unequal variances; HC3 is the one that behaves best in small samples,
  shown by the coverage simulation, not claimed). **Leverage 1:** a row with hᵢ ≥ 1 − 10⁻⁸
  (leverage is computed with rounding of order κε; the threshold is stated) fits exactly, so
  HC2 and HC3 are null with a note naming the count of such rows; HC0, HC1 and the classical
  errors still stand.
- **Diagnostics** (each labelled; none is a verdict):
  - Residuals against fitted values (look for curves and funnels) and a **normal Q-Q plot** of
    the standardised residals rᵢ = eᵢ/(s√(1 − hᵢ)) against normal quantiles at
    (i − 0.375)/(n + 0.25) (Blom). Charts draw the 5.2 subset rule (every k-th, ≤ 5,000 points;
    for Q-Q every k-th of the sorted values, keeping both tails' last points).
  - **Leverage** hᵢ (mean p/n; > 2p/n flagged, a rule of thumb, labelled) and **Cook's
    distance** Dᵢ = rᵢ² hᵢ / (p (1 − hᵢ)) (null at hᵢ = 1): the 10 largest listed with their
    source row numbers; Dᵢ > 4/n flagged as a rule of thumb, labelled.
  - **Breusch-Pagan** in Koenker's (1981) studentised form: n·R² of e² regressed on the same X;
    χ² on p − 1 df, **asymptotic**, robust to non-normal errors. Only with an intercept and
    p ≥ 2.
  - **Jarque-Bera**: n/6 · (S² + (K − 3)²/4) from the residuals' (biased) skewness S and kurtosis
    K; χ² on 2 df, **asymptotic** and known to be poor below a few hundred rows (stated).
  - **Durbin-Watson** d = Σ(eₜ − eₜ₋₁)²/Σeₜ², in time order when a date column is chosen (the
    5.2 rule: stable sort, rows without a valid date left out of d only, counted), otherwise in
    table order with the note that d means nothing if the order means nothing. **No p-value**
    (its exact distribution depends on X; the bounds tables are not implemented): d ≈ 2 means no
    lag-1 correlation of the residuals, near 0 positive, near 4 negative, stated.
- **p-values** below 1e-300 are shown as a bound (5.3's `p_below`), never 0; nothing non-finite
  reaches JSON.
- **Coverage simulation:** a separate seeded model `quant.stats.ols.coverage` (no dataset), as
  5.3's. Simple regression y = 1 + 2x + ε on a **fixed design**: x drawn once per run from a
  log-normal(0, 1) (skewed, so a few rows have high leverage, as in real data), sorted, then
  `replications` error vectors. Scenarios: (a) `equal`: ε ~ N(0, 1), every classical label
  holds; (b) `unequal`: ε ~ N(0, xᵢ²) (spread grows with x). Counts how often the slope's
  intervals contain 2: classical, HC0, HC1, HC2, HC3. Under (a) the classical interval is
  **exact**, so its count must fall within the 99.9 % binomial band of the nominal level (an
  informational per-run check as 5.3's; a real test in the suite with fixed seeds). Under (b) the
  classical shortfall and the ordering HC0 < HC1 < HC2 < HC3 are the lesson, labelled observed.
  Vectorised: A = (XᵀX)⁻¹Xᵀ is fixed, so β̂ = A·Y for a chunk of replications at once; work
  charged before the run (replications × n ≤ 2 × 10⁷, `WorkBudget`), chunks ≤ 10⁶ values. Inputs:
  n strict int in [6, 1,000], replications [100, 20,000], confidence (0.90, 0.95, 0.99),
  scenario, seed as 5.3.
- **Bundled sample** (phase plan Q8): `unequal_spread`, 200 rows y = 1 + 2x + ε with x
  log-normal(0, 1) and ε ~ N(0, (0.5x)²), generated once by a committed script with a fixed seed
  (true parameters in the sample's description). A page demo, not a test reference.
- **Dependency:** statsmodels was approved on 2026-12-10 (phase plan fork 1). In 5.4 it is used
  **only in tests**, as a second, independent implementation of HC0-HC3, Breusch-Pagan,
  Jarque-Bera, Durbin-Watson and Cook's distance; it is added to the project's dependencies now
  (5.5 uses it in production code).

## Decisions
- **D1. Model** `quant.stats.ols` v1.0.0, `POST /api/v1/quant/stats/ols`. Request: source,
  options, recipe (as 5.2), `response` (a numeric column name), `predictors` (1-10 distinct
  numeric names, not the response), `intercept` (default true), `confidence` (0.90, 0.95, 0.99,
  default 0.95), `robust` (a subset of HC0-HC3, default [HC3]), optional `time_column` (for
  Durbin-Watson only), `save_experiment`. 422s: unknown, repeated or non-numeric column, the
  response among the predictors, more than 10 predictors, fewer complete rows than p + 1, a
  rank-deficient design, a date column that is not a date column. Worst request (50,000 rows,
  10 predictors, every HC) under 2 s, measured.
- **D2. Response:** per coefficient (name, estimate, classical SE, t, p, interval; the chosen HC
  SEs with their intervals and p); fit (n used, n dropped, p, df, R² and its kind, adjusted R²,
  F with its p, s, κ); diagnostics (chart subsets, the 10 largest Cook's distances with source
  rows, leverage counts above 2p/n, BP, JB, DW with their labels and the order used); notes;
  assumptions; checks.
- **D3. Code:** `quant/stats/ols.py` (pure: fit, refinement, classical and HC covariances,
  leverage, R²), `quant/stats/diagnostics.py` (pure: Cook's, BP, JB, DW, Q-Q positions),
  `quant/stats/ols_model.py`, `quant/stats/ols_coverage.py` + `ols_coverage_model.py`, schemas.
- **D4. Per-run checks:** Xᵀe ≈ 0 (the normal equations hold at the solution: max |Xⱼᵀe| /
  (‖Xⱼ‖‖e‖) ≤ a stated multiple of ε·κ, numerical diagnostic); leverages sum to p and lie in
  [0, 1] (exact identity up to rounding, stated tolerance); with an intercept the residuals sum
  to about 0. Coverage model: counts ≤ replications; under (a) the classical count in the 99.9 %
  band of the nominal level, informational (expected to miss about 1 run in 1,000).
- **D5. Stored data:** as 5.2: hashes, options, the response and predictor positions (never
  names), intercept, confidence, the HC list, the date column position; the summary holds counts
  only. Coverage runs store their settings and replay without a file.
- **D6. Page** `/quant/regression`: the shared dataset and recipe, response and predictor
  pickers, a coefficient table (classical beside HC3, labels as tooltips and text), the fit
  block, residual and Q-Q charts, the Cook's table, the tests table, the coverage section
  ("which interval keeps its promise when the spread is unequal?"). Links from the datasets,
  explore and correlation pages.

## Reference results (independent of the code)
1. **NIST StRD linear regression, all 11 files** (Norris, Pontius, NoInt1, NoInt2, Filip,
   Longley, Wampler1-5): coefficients, standard errors, residual SD and R² against the certified
   values by LRE, each with a floor of min(measured − 0.5, C − 0.5) per quantity, where C is the
   exact `Fraction` computation's LRE on the same doubles; coefficients also against that exact
   computation, with the floors from the table above minus 0.5. Polynomial files build the
   power columns in the test; Pontius has x and x² as NIST specifies.
2. **Simple regression by hand:** slope Sxy/Sxx, intercept ȳ − b x̄, SE(slope) = s/√Sxx, HC0
   SE(slope) = √(Σ(xᵢ − x̄)² eᵢ²)/Sxx, HC1 = HC0 · √(n/(n − 2)); HC2 and HC3 on a 4-row design
   with leverages computed by hand.
3. **Leverage 1:** a predictor that is 1 on one row and 0 elsewhere gives h = 1 there: HC2 and
   HC3 null with the note, HC0 and the classical errors finite.
4. **Cook's distance by its definition:** leave-one-out refits, Dᵢ = Σ(ŷ − ŷ₍ᵢ₎)²/(p s²), on a
   20-row data set.
5. **statsmodels** (an independent implementation) on a 200-row seeded data set with unequal
   variances: HC0-HC3, Koenker's BP, JB, DW and Cook's to 1e-10 relative; F and its p.
6. **Exact t coverage:** under scenario (a) with fixed seeds, the classical count in the 99.9 %
   binomial band of the nominal level (n = 6, 30, 300); under (b) at n = 30 the classical
   coverage below the band (observed, labelled).
7. Edge cases: no intercept (uncentred R², no F, no BP), one predictor, n = p + 1 (df 1), a
   constant predictor with an intercept (rank refusal), a constant response (R² null with a
   note), huge and tiny scales (scaling), the 10-predictor limit.

## Slices (test-first with `tdd`)
### Slice 1: fit and inference (risky: scientific core)
`quant/stats/ols.py`, schemas, model without diagnostics. **Acceptance:** `cd backend && uv run
pytest tests/quant/stats/test_ols.py -q` with references 1-3 and 7; worst request timed
(≤ 2 s); ruff (no cache), mypy clean.

### Slice 2: diagnostics and the sample (risky: statistics)
`quant/stats/diagnostics.py`, wired into the model; `unequal_spread` sample and its generator.
**Acceptance:** `uv run pytest tests/quant/stats/test_ols_diagnostics.py -q` with references 4
and 5 (statsmodels added); the sample's generator reproduces the committed file.

### Slice 3: coverage simulation (risky: statistics, limits)
`quant/stats/ols_coverage.py`, model. **Acceptance:** `uv run pytest
tests/quant/stats/test_ols_coverage.py -q` with reference 6; worst request (n = 1,000, 20,000
replications) timed (< 10 s) and its peak memory recorded.

### Slice 4: API, registry, golden runs, contract (risky: inputs and stored data)
Both models: routes, `ModelEntry`, `registry.py`, `outputs.py`, a golden run each, `make
api-types`. **Acceptance:** `uv run pytest tests/api/test_quant_ols_api.py tests/api/test_registry.py
tests/api/test_replay.py tests/api/test_run_outputs.py -q -k "ols or every_model"`; every 422 of
D1; a saved run holds no column name; replay with the recipe supplied; a coverage run replays
without anything.

### Slice 5: page (routine)
`/quant/regression`, `RegressionLab`, Vitest, `e2e/quant-regression.spec.ts`; 1.6 wiring for
both models and a stored-fields case each. **Acceptance:** `cd frontend && npx vitest run
src/components/RegressionLab.test.tsx` and `CI=1 npx playwright test e2e/quant-regression.spec.ts
e2e/stored-fields.spec.ts` pass; lint, Prettier, `tsc` clean.

### Slice 6: docs (routine)
Guide Part 13, `SCIENTIFIC_VALIDATION.md` (the measured LRE table), `ARCHITECTURE.md`,
`ROADMAP.md`, `README.md`, brief. **Acceptance:** `python3 scripts/check_excerpts.py` and
`python3 scripts/doc_index.py` clean; the full check in GitHub CI.

## Forks for the author (recommended option taken)
1. Robust errors: (a) **HC3 beside classical, HC0-HC2 on request** (phase plan fork 5); (b)
   classical only.
2. Accuracy: (a) **QR with one refinement step on an exact residual** (measured above); (b) QR
   only (fewer digits on Norris and Wampler1-3).
3. Filip: (a) **fitted, with κ and a collinearity note** (the code reaches the input's ceiling);
   (b) refused above a κ limit.
4. Durbin-Watson: (a) **statistic only, no p-value, order stated**; (b) omitted.
5. Coverage as (a) **a separate seeded model**; (b) a flag on the fit.
