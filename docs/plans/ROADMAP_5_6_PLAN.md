# Roadmap 5.6 plan: forecasting against baselines (`quant.series.forecast`)

Status: **plan, reviewed** (2026-12-11; 3 fresh reviewers: statistics, numerics and cost,
scope and teaching; every must-fix and should-fix applied, the larger ones in "Review
changes" below). Phase plan row 5.6; capability map "Time series,
Core: forecasting against naive baselines, with prediction intervals and rolling-origin
evaluation". At every fork the recommended option is taken and listed at the end.

## Scope
**In:** one numeric column read by 5.5's shared loader (`quant/series/load.py`: date order,
gaps refused), optionally on the log scale; h-step forecasts from the four baselines of
Hyndman and Athanasopoulos, *Forecasting: Principles and Practice*, 3rd ed. (FPP3) §5.2 (mean,
naive, seasonal naive, drift) and one fitted model, an **AR(p) with an intercept fitted by
SimForge's own least squares** (5.4); prediction intervals at 80 % and 95 %; a rolling-origin
evaluation (MAE, RMSE, MASE per method, "worse than naive" said plainly); residual checks for the
AR model (Ljung-Box with p fitted degrees of freedom); a seeded interval-coverage simulation as
a second model; a test that changing data after an origin never changes that origin's forecast.
**Out:** ARIMA with differencing or moving-average terms, exponential smoothing (ETS), seasonal
AR terms, exogenous regressors, multiple series, forecast combination, calendar dates for future
steps (steps are counted, not dated), bootstrapped intervals, automatic period detection.

## Before deciding
- **Notation.** y₁..y_T the series (T values, after the optional log). h = horizon (steps
  ahead), m = seasonal period, p = AR order, σ = the one-step error SD, z = the normal quantile
  (1.2816 for 80 %, 1.9600 for 95 %).
- **Point forecasts and intervals (FPP3 §5.2, Table 5.2; derivations in the guide).**

  | Method | ŷ_{T+h} | Interval half-width / z | Exact when σ is known and the model is |
  |---|---|---|---|
  | Mean | ȳ | σ√(1 + 1/T) | i.i.d. normal around a constant |
  | Naive | y_T | σ√h | a random walk |
  | Seasonal naive | y_{T+h−m(k+1)}, k = ⌊(h − 1)/m⌋ | σ√(k + 1) | a seasonal random walk |
  | Drift | y_T + h(y_T − y₁)/(T − 1) | σ√(h(1 + h/(T − 1))) | a random walk with drift |

  The drift variance uses T − 1 (the number of increments whose mean is the drift estimate),
  derived exactly for a normal random walk with drift; FPP3's table prints T, an approximation
  for large T. Stated in the guide and validation.
- **σ estimated from each method's own one-step residuals**, with the divisor that makes σ̂²
  unbiased under that method's model: mean Σ(yₜ − ȳ)²/(T − 1); naive Σ(yₜ − yₜ₋₁)²/(T − 1);
  seasonal naive Σ(yₜ − yₜ₋ₘ)²/(T − m); drift Σ(dₜ − d̄)²/(T − 2) over the increments dₜ.
  With σ̂ the intervals are **approximate**: a Student-t quantile would make them exact under
  each baseline's normal model (t_{T−1} for mean and naive, t_{T−m} for seasonal naive, t_{T−2}
  for drift), but SimForge uses z (FPP3's convention), so they are slightly too narrow for small
  T; labelled so on every row. Exact coverage is tested
  with known σ (simulation, D5).
- **AR(p).** yₜ = c + φ₁yₜ₋₁ + … + φₚyₜ₋ₚ + eₜ, fitted by conditional least squares with 5.4's
  `fit` (QR, never XᵀX) on rows p+1..T. **Order:** given (1-24), or by AIC over 1..P with
  P = min(12, ⌊T/10⌋), all orders fitted on the **same** rows (P+1..T) so the AICs compare, AIC
  = n_eff·ln(RSS/n_eff) + 2(p + 1); the chosen order is then refitted on all its rows
  (statsmodels' `ar_select_order` convention). Forecasts by recursion; the h-step variance by
  the ψ-weights, σ̂²Σ_{j<h}ψⱼ², ψ₀ = 1, ψⱼ = Σ_{i≤min(j,p)} φᵢψⱼ₋ᵢ, with σ̂² = s² from the fit
  (RSS/(n_eff − p − 1)). **Plug-in**: it ignores the uncertainty in φ̂ and ĉ, so intervals are
  approximate and too narrow in short series (shown by D5). If the fitted polynomial has a root
  on or inside the unit circle (largest |root of z^p − φ₁z^{p−1} − … − φₚ| ≥ 1 − 1e-8,
  `numpy.roots`), a note says the fit is not stationary and the intervals grow without bound;
  forecasts are still shown. For known φ and σ, AR(1)'s variance σ²(1 − φ²ʰ)/(1 − φ²) is exact
  (the test reference).
- **Log scale.** With `log: true` every method works on ln y (all y > 0, else 422); point
  forecasts and interval ends are mapped back by exp. The mapped interval keeps the log-scale
  interval's coverage (exp is increasing), so it is as approximate as that one; the point
  forecast becomes the **median**, not the mean, on the original scale:
  labelled. Accuracy is always measured on the original scale.
- **Rolling-origin evaluation** (FPP3 §5.10, "time series cross-validation"). Origins
  t₁ < … < t_K with K = `origins` (default 20, 1-200), evenly spaced from T₀ = ⌈T/2⌉ (or
  `initial` if given) to T − h, integer positions, duplicates removed. At each origin every
  method is **refitted on y₁..y_t only** (AR order re-selected too when it is automatic) and
  forecasts t+1..t+h. Errors eₜ,ⱼ = y_{t+j} − ŷ. Per method: MAE and RMSE over all origins and
  steps, and per-step MAE (j = 1..h, for the chart); **MASE** = mean of |e| / Q_t, Q_t = the
  in-sample one-step MAE of the naive method (or seasonal naive when m is given) on y₁..y_t
  (Hyndman and Koehler 2006). A method whose MASE exceeds the naive (or seasonal naive) one gets
  "worse than naive" on the table. The benchmark (naive, or seasonal naive when a period is
  given) is always evaluated, even when it is not selected for display; with a period the flag
  reads "worse than seasonal naive". With Q_t = 0 (a flat training window) MASE is null with a note.
- **No look-ahead.** Each origin's fit receives `y[:t]` (a copy), never the whole array. Test:
  replace every value after the origin by 10⁶ × noise; the forecasts and intervals at that origin
  are bitwise identical (the guarantee Phase 6 builds on), including the automatically chosen
  AR order and the work charged. The slicing happens in one place, `evaluate.py`, so the
  guarantee has a single site to test.
- **Cost.** The AR fit dominates: one QR of an n_eff × (p + 1) design. Work units = Σ over the
  fits of n_eff·(p + 1)²; the request is charged with `WorkBudget` before running (3.6 rule),
  limit set at build so the worst request takes under 4 s (measured, as 5.5). Without an AR
  model, baselines are O(T) per origin.
- **What is not claimed.** A good MASE on one series is evidence about that series and period,
  not about the method; intervals assume normal errors; rolling origins share data, so their
  errors are not independent (no p-value for "A beats B"; Diebold-Mariano is out).

## Decisions
- **D1. Model** `quant.series.forecast` v1.0.0, `POST /api/v1/quant/series/forecast`. Request:
  source, options, recipe, `column`, optional `time_column`, `log` (default false), `horizon`
  (1-100; null = min(10, ⌈T/2⌉ − 1), the resolved value in the response), `period` (null or 2-1,000; seasonal naive only with it), `methods`
  (subset of mean, naive, seasonal_naive, drift, ar; default all that apply; at least one; no
  repeats), `ar_order` (null = AIC, else 1-24), `origins` (0-200, default 20; 0 = no
  evaluation), `initial` (null = ⌈T/2⌉, else ≥ 10), `save_experiment`. 422s: everything 5.5's
  loader refuses; log with a value ≤ 0; fewer than 20 values; a constant series (5.5's rule);
  seasonal_naive without a period; period > ⌊T/2⌋; ar_order with n_eff ≤ 2(p + 1); horizon ≥
  T/2; an evaluation with initial + horizon > T, or initial < max(10, m + 1, 2(p_max + 1)),
  where p_max is the given order, or P computed at T = initial;
  the work budget. Bounds use T after the log.
- **D2. Response:** T, the settings as sent and as resolved; per method: the h point forecasts
  and the 80 % and 95 % interval ends, σ̂, the label (`approximate`; the point labelled
  `median` with log), and for AR: the order, how it was chosen, coefficients with SEs (5.4's
  classical SEs, labelled conditional), σ̂, the root check, Ljung-Box on the residuals (h = 5.5's
  rule, df = h − p, null if ≤ 0); the history to plot (every k-th, cap 5,000, as 5.5, plus the
  last 2h values always); the evaluation (origins, per method MAE, RMSE, MASE, per-step MAE, the
  "worse than naive" flag); notes; assumptions; checks.
- **D3. Code:** `quant/series/forecast.py` (pure: the four baselines with σ̂ and intervals, AR
  fit/selection/recursion/ψ-weights, accuracy), `quant/series/evaluate.py` (rolling origin),
  `quant/series/forecast_model.py`, `forecast_coverage.py` + `forecast_coverage_model.py`,
  schemas in `quant/series/schemas.py`. No statsmodels at run time (Q4: OLS is our own); tests
  use statsmodels' `AutoReg`, `ar_select_order` and `acorr_ljungbox` as an independent
  implementation.
- **D4. Per-run checks:** `intervals_nested` (80 % inside 95 % for every method and step;
  exact); `ar_psi_matches` (the ψ-weights equal the impulse response of the point-forecast
  recursion run with c = 0, zero history and a unit shock, steps 0..h − 1; rel 1e-12 with an
  absolute floor of 1e-300; for p = 1 also σ̂²(1 − φ̂²ʰ)/(1 − φ̂²));
  `evaluation_no_future` (every origin's training length equals its origin; exact);
  `variance_monotone` (half-widths non-decreasing in h for naive, drift and AR; exact).
- **D5. Coverage simulation** `quant.series.forecast.coverage` v1.0.0, `POST
  /api/v1/quant/series/forecast/coverage`: scenario `random_walk` (σ = 1) or `ar1` (φ = 0.7,
  c = 0, σ = 1, burn-in 100), n (20-1,000), horizon (1-20), replications (100-20,000), level
  (0.8, 0.95), seed. The page says what coverage means in one sentence: out of N simulated
  futures, the share that landed inside the interval; the target is 80 % or 95 %. For each replication, simulate n + h values; count whether y_{n+h} lies in
  each interval: random walk: naive with **known σ (exact)**, naive with σ̂, drift with σ̂; AR(1):
  the **known-parameter** interval (exact), the fitted AR(1) plug-in interval. Shown: hits,
  coverage, the 99.9 % binomial band (5.3's rule) around each row's exact coverage where one is
  known (nominal for known σ; the t formulas above for naive and drift with σ̂). Work budget
  replications × (n + h + 100) ≤ 20,000,000; draws in chunks of at most 10⁶; the AR(1) fits of
  all replications at once in vectorised closed form (one regressor and an intercept).
- **D6. Samples:** 5.5's `random_walk_prices`, `ar1_series`, `monthly_season` (their true
  parameters are in their descriptions).
- **D7. Page `/quant/forecast`:** the shared dataset-and-recipe panel, column, date column, log,
  horizon, period, methods, AR order, evaluation (origins, initial); a chart of the history and
  each method's point forecasts as lines, with the 80 % and 95 % bands of one chosen method at
  a time (the level written in the legend); a table of forecasts; a per-step MAE chart (error
  against steps ahead); the accuracy table (MAE, RMSE, MASE; "worse than naive" as text),
  captioned "observed on this series and period, not a general ranking"; the AR details, and the coverage
  simulation section. Links from `/quant/series`.
- **D8. Stored data** (as 5.5): hashes, options, column positions, settings as sent. Summary:
  T, horizon, methods, origins used, the AR order chosen; exact tolerances. Never names or
  values. The coverage model stores its settings (no dataset).

## Reference results (independent of the code)
1. **By hand** on y = 3, 5, 4, 6, 8 (T = 5) and m = 2, h = 3: each baseline's points, σ̂ and
   both interval ends in fractions (worked in the guide).
2. **AR against statsmodels** `AutoReg(y, p, trend="c")` (an independent implementation of the
   same conditional least squares): coefficients rel 1e-10, forecasts rel 1e-10; forecast SEs
   and coefficient SEs rel 1e-9 after rescaling statsmodels' by √(n_eff/(n_eff − p − 1)),
   because statsmodels uses σ̂² = RSS/n_eff and SimForge RSS/(n_eff − p − 1) (both the same
   ψ-weight plug-in); the seeded series must have AIC at lag 0 above the chosen order (asserted:
   statsmodels also tries lag 0, which SimForge does not offer); `ar_select_order(maxlag=P,
   ic="aic")` the same order on three seeded series (orders 1, 2, 3).
3. **AR(1) exact variance** σ²(1 − φ²ʰ)/(1 − φ²) equals the ψ-sum for known φ (h = 1..50).
4. **Coverage with known σ** (random walk naive, AR(1) known parameters): inside the 99.9 %
   binomial band around the nominal level at n = 30, 300 (20,000 replications). **With σ̂ on a
   random walk** the coverage is known exactly: naive 2F_{t,n−1}(z) − 1, drift (true drift 0)
   2F_{t,n−2}(z) − 1; inside the band around those values. The AR plug-in coverage: observed.
5. **No look-ahead:** the perturbation test above, for every method, with and without log.
6. **MASE by hand** on a 12-value series with 3 origins and h = 2 (fractions).
7. **Ljung-Box on AR residuals** against `acorr_ljungbox(model_df=p)`.
8. **Degenerate:** a straight line (AR perfect fit: σ̂ = 0, intervals of width 0 with a note),
   a constant training window inside the evaluation (MASE null), values near 1e±300, n = 20.

## Slices (test-first with `tdd`)
### Slice 1: forecasting core (risky: scientific core)
`forecast.py`: baselines, σ̂, intervals, log mapping, AR fit and order selection, recursion,
ψ-weights, root check, accuracy measures. **Acceptance:** `uv run pytest
tests/quant/series/test_forecast.py -q`; `uv run ruff check --no-cache`; `uv run mypy`. Yes/no: hand example in fractions? AutoReg agreement?
exact AR(1) variance? drift with T − 1 stated?
### Slice 2: rolling origin and coverage (risky: statistics, cost)
`evaluate.py`, `forecast_coverage.py`. **Acceptance:** `uv run pytest
tests/quant/series/test_evaluate.py tests/quant/series/test_forecast_coverage.py -q`; `uv run
ruff check --no-cache`; `uv run mypy`. Yes/no:
no-look-ahead test? MASE by hand? known-σ coverage in band? work charged before running?
### Slice 3: models, schemas, API, registry, golden runs (risky: inputs, stored data)
D1, D2, D4, D5, D8. **Acceptance:** `uv run pytest tests/api/test_quant_forecast_api.py
tests/quant/series -q`; `uv run pytest tests/api -q -k "forecast or every_model or golden or
replay"`; `make api-types` leaves no diff. Yes/no: every 422 tested? no names stored? replay
identical? worst request under 4 s, measured?
### Slice 4: page (routine)
`/quant/forecast`, Vitest with the hand example, `e2e/quant-forecast.spec.ts`, stored-fields
cases, export tables, compare fields, links. **Acceptance:** `npx vitest run`, `npm run -s
typecheck`, `npx eslint src e2e`, `npx prettier --check src e2e`, Playwright
`e2e/quant-forecast.spec.ts e2e/stored-fields.spec.ts`. Yes/no: "worse than naive" as text? bands
labelled? coverage section works without a dataset? the median label shown when log is on?
### Slice 5: docs (routine)
Guide Part 15, `SCIENTIFIC_VALIDATION.md` (both models, the coverage table), `ARCHITECTURE.md`,
`ROADMAP.md` (5.6 ✅, Phase 5 done), `README.md`, brief 5.6. **Acceptance:**
`python3 scripts/check_excerpts.py`, `python3 scripts/doc_index.py`; full check in GitHub CI.
Part 15 in this order: (i) the four baselines as the simplest honest guesses; (ii) why
intervals widen (errors add up: σ√h for a random walk, levelling off for a stationary AR);
(iii) training versus test data, and why scoring on data the model saw flatters it; (iv) MASE
below 1 means better than naive on average; (v) the median and the mean after exp; (vi)
plug-in intervals are too narrow, shown by the coverage section. Yes/no: Part 15 opens with
intuition? the hand example y = 3, 5, 4, 6, 8 worked in fractions? checkpoints and exercises,
about 250 lines? the coverage table in `SCIENTIFIC_VALIDATION.md` labelled exact, approximate
and observed? Contents list updated?

## Review changes (2026-12-11, supersede the text above where they differ)
- **Fitting path and cost.** Measured: 5.4's `fit` costs about 0.42 µs per n_eff·(p + 1) (275 ms
  at n = 50,000, 13 columns), so 200 origins with AIC by full fits would take minutes. AIC and
  every per-origin fit use a **QR-only path**: one unpivoted QR (`mode="r"`) of [1, y_{t−1} ..
  y_{t−P}, y] on the common rows gives RSS_k = ‖R[k+1:, −1]‖² for every order k at once (about
  14 ns per unit, measured); a rank-deficient order (|R_jj| ≤ max(n, P)·ε·|R_11|, 5.4's rule)
  is skipped; ties and RSS = 0 go to the smaller order; the chosen order is refitted by one
  small QR. 5.4's full `fit` runs once, for the full-series AR whose SEs are shown. Work units
  = Σ over fits of n_eff·(columns + 4), charged **before** running as an upper bound (the
  refit counted at order P), so the charge never depends on the data; the limit is set at build
  so the worst request is under 4 s (about 1.5×10⁸ units expected).
- **Rank deficiency.** A given order that is rank-deficient on the full series is a 422 naming
  the order (a straight line or a short cycle with p ≥ 2); at an evaluation origin the AR row is
  null for that origin, counted in a note.
- **Scaling and overflow.** Every method works on the series scaled by a power of two (as 5.4
  and 5.5) and scales back; any non-finite output (an interval end after exp, a drift beyond
  the float range) is null with a note, never inf in the JSON.
- **Perfect fits.** σ̂ = 0 (a straight line at p = 1): intervals of width 0 with a note,
  Ljung-Box on the residuals null with a note; the line's φ̂ = 1 also gives the unit-root note
  (reference 8 expects both).
- **Log.** σ̂ is reported on the log scale, labelled; Q_t and every error of the evaluation are
  on the original scale.
- **Evaluation details.** Origins tₖ = T₀ + ⌊k(T − h − T₀)/(K − 1)⌋ for k = 0..K − 1 (integer
  arithmetic; K = 1 means T₀; duplicates removed, the count used returned). The default initial
  is max(⌈T/2⌉, m + 1, 3P₀ + 3) with P₀ = min(12, ⌊⌈T/2⌉/10⌋) or the given order; a given
  `initial` must be at least max(10, m + 1, 3p_max + 3) (so the AR has n_eff > 2(p + 1)). P is
  recomputed at each origin as min(12, ⌊t/10⌋); the no-look-ahead test covers it. Q_t at or
  below 8ε × 5.5's rounding floor of the training window counts as 0: that origin is dropped
  from the method's MASE (MAE and RMSE keep it), and the count dropped is returned.
- **Roots.** `numpy.roots` of the trimmed polynomial (trailing zero coefficients removed; tested
  with φₚ = 0); |root| ≥ 1 − 1e-8 is "on or outside stationarity", a stated choice. The note says
  the intervals then grow linearly (unit root) or faster (explosive).
- **AR coefficient SEs** are labelled "conditional, asymptotic" (t is not exact for AR).
- **Response size.** At most 5 methods × h = 100 × 5 numbers plus the history (≤ 5,000 + 2h):
  about 100 KB. Per-origin forecasts are never returned, only the per-method and per-step
  accuracy.
- **Stored summary (D8):** T, horizon, methods, origins used, the resolved initial and the AR
  order chosen on the full series (not per origin).
- **Reference 1** uses T = 5, below the API's minimum of 20: it tests the pure functions.

## Forks for the author (recommended option taken)
1. Fitted model: (a) **AR(p) by SimForge's own least squares**, statsmodels as the test
   reference; (b) statsmodels ARIMA/ETS at run time (more models, a black box for intervals).
2. AR order: (a) **AIC over 1..min(12, T/10) on a common sample, or given**; (b) always given.
3. Drift interval: (a) **T − 1, the exact variance for a normal random walk with drift**;
   (b) FPP3's printed T.
4. Log option: (a) **forecast ln y, map back, point labelled median**; (b) no log option.
5. Evaluation default: (a) **20 origins from ⌈T/2⌉, every method refitted at each**; (b) every
   possible origin (slow at large T).
6. Coverage simulation: (a) **a second model and a page section, as 5.3 and 5.4**; (b) tests
   only.
7. Future steps: (a) **counted (1..h), no calendar dates**; (b) dates extrapolated from the
   median spacing.
