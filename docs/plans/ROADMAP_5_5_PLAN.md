# Roadmap 5.5 plan: time-series analysis (`quant.series.analyse`)

Status: **plan, reviewed** (2026-12-10; 3 fresh reviewers: statistics, numerics and inputs,
scope and teaching; every must-fix and should-fix applied). Phase plan row 5.5; capability map
"Time series, Core: returns, rolling volatility, decomposition, autocorrelation, stationarity
tests". At every fork the recommended option is taken and listed at the end.

## Scope
**In:** one numeric column of the 5.1 cleaned table, read as a series in a stated order (a date
column's order, or the file's order with a note), optionally transformed (log, differences,
simple returns or log returns), then: time plots of the series and its transform; a trailing
rolling standard deviation ("rolling volatility" for returns) with an optional annualisation;
the autocorrelation function (ACF) and partial autocorrelation function (PACF) with bands;
Ljung-Box; an STL decomposition into trend, season and remainder when a period is given; and
the ADF and KPSS stationarity tests **side by side**, with their opposite null hypotheses and a
table of the four joint outcomes. Three bundled synthetic samples with stated true parameters,
also used by 5.6. A shared series loader that 5.6 reuses.
**Out:** forecasting (5.6), multivariate series, GARCH (volatility clustering is named in the
guide, with the squared-returns ACF as its tell, but not modelled), seasonal unit-root tests,
calendar resampling, filling or imputing (the 5.1 recipe does that), simulations on the page
(the tests' size and power are measured in the test suite and stated on the page and in the
guide).

## Before deciding
- **Notation.** n = the number of values analysed (after the transform). m = the seasonal
  period (FPP3's usage). a = periods per year for annualisation. K = ACF/PACF lags. h =
  Ljung-Box lags.
- **Order and the shared loader.** `quant/series/load.py`: `load_series(table, column,
  time_column) -> Series(values, dates | None, positions, notes)`, used by 5.5 and 5.6. With a
  date column, rows are sorted stably by date (5.2's `_time_order`, moved into `quant/data/` and
  imported by explore, OLS and series so there is one implementation). Without one, the file's
  order, with the note "the rows are taken to be in time order". Observations are indexed by
  position, not calendar time (stated; `/quant/explore` lists date gaps).
- **One rule for gaps: refuse, never bridge.** Leaving a row out joins its neighbours, so a
  two-step change looks like one step. So the request is a 422, with the count and the first
  row, pointing to the recipe's steps, for: a missing value in the column; a row without a valid
  date (when a date column is chosen); a **repeated date** (two rows on one date usually mean two
  stacked series). The checks run after ordering. Forward fill's effect is named in the guide: a
  filled stretch has zero returns, lowering volatility and adding autocorrelation.
- **Transforms** (computed from differences, so nothing cancels): `log` ln xₜ; `difference`
  xₜ − xₜ₋₁; `simple_return` (xₜ − xₜ₋₁)/xₜ₋₁; `log_return` log1p((xₜ − xₜ₋₁)/xₜ₋₁). `log`
  and both returns require every value > 0 (a return of a series that changes sign has no
  meaning). Measured at review, 3,000 returns of size 1e-6 against exact values (Fractions,
  60-digit logarithms): (x − p)/p error 0 and log1p((x − p)/p) 2.2e-16 relative, against 8.1e-7
  for x/p − 1, log(x/p) and log1p(x/p − 1). After the transform any non-finite value (overflow
  in a difference, a ratio of extremes) is a 422 with its count and first position.
- **Scaling.** The analysed series is scaled by an exact power of two to order 1 before the ACF,
  the rolling SD, ADF, KPSS and STL (5.2's rule): those statistics do not depend on scale, and
  measured at review, statsmodels fails without it (KPSS raises on a random walk × 1e160; ADF
  warns of a singular matrix). The STL parts and the rolling SD are multiplied back exactly.
- **Constant series.** After corrected two-pass centring, SD ≤ 8·ε·F (8ε as 5.4's rounding
  rule) is a 422 ("the series does not vary"), where F is the rounding the analysed values
  inherit from the levels (corrected at build after review): max|x| for none and differences,
  max|x|/min|xₜ₋₁| for returns, max(1, max|ln x|) for log. This catches the differences of an
  exact line and the log returns of an exact geometric series, which are constant up to rounding.
- **Length.** At least 20 values for the ACF, PACF, Ljung-Box, rolling SD and STL. **ADF and
  KPSS only from 50 values**: measured at review, ADF with an AIC lag search on random walks
  rejects 23.9 % at n = 20 and 11.9 % at n = 30 (nominal 5 %), so the joint table would often
  read "stationary" for a random walk. Below 50 the tests section says why it is not run. From
  50 to 99 a note gives the measured size (8.6 % at n = 50 with "c").
- **Rolling standard deviation.** **Trailing** window ending at t (no look-ahead, as 5.6 and
  Phase 6 require); the first w − 1 positions are null (a break in the line). w from 2 to
  min(n, 1,000), default min(20, n). Sample SD (w − 1), each window centred on its own mean by
  corrected two passes (pandas' rolling variance is an online update that loses digits when the
  level is large compared with the spread, so Q3's pandas option is not used here). Chunks of
  ⌊25 MB / (8w)⌋ windows; at n = 50,000, w = 1,000: 0.37 s, measured at review. Annualisation
  × √a, a ∈ {4, 12, 52, 252}, **only for returns** (otherwise a 422). Stated as a convention:
  for log returns, which add over periods, the variance over a periods is a times one period's
  if the returns are uncorrelated with constant variance; for simple returns it is an
  approximation.
- **ACF.** rₖ = Σₜ (xₜ − x̄)(xₜ₊ₖ − x̄) / Σₜ (xₜ − x̄)², the standard biased form (as NIST's
  lag 1 and statsmodels' `acf`), corrected two-pass centring, each sum by `np.dot` (BLAS: error
  about n·ε relative to the variance, 1.1e-11 at n = 50,000; cost 0.002 s for 200 lags,
  measured). Computed to max(K, h). K defaults to min(⌊10 log₁₀ n⌋, ⌊n/2⌋ − 1) and is at most
  min(200, ⌊n/2⌋ − 1). Bands at 95 % (fixed: the bands and the joint table share one stated
  level): ±1.96/√n (white noise; under i.i.d. E[rₖ] ≈ −1/n, so slightly off-centre, approximate)
  and Bartlett's ±1.96·√((1 + 2Σⱼ<ₖ rⱼ²)/n) (for an MA(k − 1) process, approximate). Both assume
  independent (linear-process) noise: returns with volatility clustering are uncorrelated but
  not independent, so the bands are too narrow for them and Ljung-Box over-rejects (stated). The
  5.2 explore page's r₁ uses `math.fsum` and skips pairs with a gap; on gap-free data the two r₁
  agree within 1e-12 (tested), and the guide says why the methods differ.
- **PACF.** Durbin-Levinson recursion on the ACF (Yule-Walker; statsmodels' `method="ldb"`),
  own code; band ±1.96/√n. |φₖₖ| ≤ 1 follows from a positive semi-definite ACF (checked).
- **Ljung-Box.** Q = n(n + 2) Σₖ₌₁ʰ rₖ²/(n − k), χ² on h − p_fitted df (p_fitted = 0 here; 5.6
  passes its model's count), asymptotic. h = 10 without a period, 2m with one, then
  min(h, ⌊n/5⌋, 200), at least 1 (FPP3 §5.4); Q uses its own r₁..r_h whatever K is. p below
  1e-300 is a bound (5.3).
- **STL** (Cleveland et al. 1990) by `statsmodels.tsa.seasonal.STL`, additive (a log transform
  first makes a season that grows with the level additive), seasonal window 7, trend and
  low-pass windows by statsmodels' rules, and **jumps of ⌈window/10⌉** for all three smoothers
  (Cleveland et al.'s advice). Measured at review at n = 50,000 without jumps: period 12 0.39 s,
  365 11.4 s, 2,000 62.6 s; with jumps 0.18, 0.27 and 0.28 s (robust 1.18, 1.76, 1.76 s). m from
  2 to min(⌊n/2⌋, 1,000). `robust` off by default. Without a period, no decomposition (no
  automatic period detection). STL always returns a seasonal component, even for noise: a
  visible season is not evidence of one (stated). `stl_adds_up` is a wrapper check, since
  statsmodels defines the remainder as x − trend − season.
- **Stationarity: ADF and KPSS together**, by statsmodels (phase plan Q4), with **one**
  deterministic setting `deterministic` = `c` (level) or `ct` (level and trend) applied to both,
  so the nulls stay opposite. With `ct`, "stationary" means trend-stationary; use it when the
  plot shows a trend (the drifted price sample).
  - ADF (Dickey and Fuller 1979): H₀ "has a unit root". Lag length by AIC up to
    maxlag = min(⌈12 (n/100)^¼⌉ (Schwert 1989), 24, ⌊n/2⌋ − 1 − n_trend, with n_trend 1 for `c` and 2 for `ct`: statsmodels' cap, corrected at build), passed explicitly
    (capped at 24 because the search at n = 50,000 took 4.0 s with 56 lags and 0.8 s with 24).
    `result_object=True`. p from MacKinnon (1994)'s response surface (asymptotic), critical
    values MacKinnon (2010). The p-value ignores the lag search (stated).
  - KPSS (Kwiatkowski et al. 1992): H₀ "is stationary". Bandwidth `nlags="auto"` (Hobijn,
    Franses and Ooms 2004). p interpolated in a table spanning 0.01-0.10; outside it the page
    shows "p < 0.01" or "p > 0.10", decided from the statistic against the table's end critical
    values (asymptotic, labelled).
  - Warnings: statsmodels' calls run under `warnings.catch_warnings(record=True)` behind a
    module-level lock (requests run in a thread pool and the warnings filter is global). An
    `InterpolationWarning` is expected (the bound above); a `SingularMatrixWarning`, a
    non-finite statistic or an exception makes that test "not available for this series" with
    a note; any other warning is re-raised (pytest keeps warnings as errors).
  - **Joint reading at 5 %, by the p-values** (ADF p < 0.05; KPSS p or its bound < 0.05): ADF
    rejects, KPSS does not → evidence of stationarity; ADF does not, KPSS does → evidence of a
    unit root; both reject → conflicting (a common reading: a structural break or a near-unit
    root); neither → the data cannot tell (a common reading: too short). Two 5 % tests read
    together, so the table's overall error rate is not 5 % (stated).
  - Measured at planning time (seeded, 2,000 replications, AIC-selected ADF): ADF "c" on random
    walks rejects 8.6 % at n = 50, 6.4 % at 200; "ct" 12.7 % and 6.6 %; KPSS "c" on white noise
    4.5 % and 5.5 %, "ct" 6.4 % and 5.7 %; KPSS "c" on an AR(1), φ = 0.5, 9.7 % and 7.5 %.
    Observed, stated.
- **What the page and the guide state beside the numbers:**
  - Intuition first: stationary means the mean, the spread and the correlations do not change
    over time; a unit root means a shock never fades (a random walk), while an AR(1) with
    |φ| < 1 forgets it (`random_walk_prices` against `ar1_series`).
  - rₖ correlates the series with itself shifted by k steps; the PACF is the lag-k correlation
    left after the shorter lags are accounted for (AR(1): ACF decays like φᵏ, PACF cuts off after
    lag 1); a PACF cut-off suggests an AR order, it does not identify one.
  - About 1 lag in 20 crosses a 95 % band by chance; the bands and Ljung-Box assume independent
    noise (volatility clustering breaks it; the squared returns' ACF is the tell).
  - A slowly decaying ACF of levels and a tiny Ljung-Box p usually reflect a trend or a unit
    root, not short-run dependence: analyse returns or differences. Over-differencing a
    stationary series puts r₁ near −0.5.
  - ADF's and KPSS's nulls are opposite; a test can only fail to reject, and "fail to reject" is
    not "accept"; ADF has low power against a near-unit-root stationary series (φ = 0.98), KPSS
    over-rejects persistent stationary series; small samples over-reject (the measured sizes).
  - STL's parts are smoothers' outputs and depend on the period and windows; a season always
    appears.
  - Overlapping windows make the rolling SD smooth and autocorrelated by construction, and it
    lags changes by about w/2; a short window is noisy, a long one late.
  - Annualisation assumes uncorrelated returns with constant variance.
  - Links back: Part 11 (r₁ generalised), Part 12 (p and "fail to reject"), Part 13 (ADF is the
    OLS of Δxₜ on xₜ₋₁: reference 5 below).
- **Cost.** No `WorkBudget`: the input limits (50,000 rows, K and h ≤ 200, w ≤ 1,000, m ≤
  1,000, ADF's 24 lags) bound the work, as in 5.2 and 5.4 (only simulation models charge one).
  Worst request (n = 50,000, w = 1,000, m = 1,000, robust STL, `ct`) measured at build; target
  under 4 s (parts measured at review: ADF 0.82 s, rolling SD 0.37 s, robust STL 1.76 s).
- **Library versions.** The response carries `statsmodels_version` and `pandas_version` (read
  with `importlib.metadata`, without importing), and the stored summary keeps
  `statsmodels_version`, as `economy.nk3.monte_carlo` keeps `numpy_version`. `environment_info()`
  is not changed: it feeds every model's `RunMetadata` (extra fields forbidden) and every replay
  comparison, so a new key there would mark all saved runs of every lab as from a different
  environment.

## Decisions
- **D1. Model** `quant.series.analyse` v1.0.0, `POST /api/v1/quant/series/analyse`. Request:
  source, options, recipe (as 5.2), `column` (numeric), optional `time_column` (a date column),
  `transform` (`none`, `log`, `difference`, `simple_return`, `log_return`; default `none`),
  `window` (null = min(20, n), else 2-1,000), `annualise` (null, 4, 12, 52, 252), `lags` (null =
  the default rule, else 1-200), `period` (null or 2-1,000), `stl_robust` (default false),
  `deterministic` (`c`, `ct`; default `c`), `save_experiment`. 422s: unknown or non-numeric
  column; a non-date time column; a missing value, a row without a valid date, a repeated date
  (count and first row named); `log` or a return with a value ≤ 0; a non-finite transformed
  value; fewer than 20 values after the transform; a constant series; lags > ⌊n/2⌋ − 1;
  period > ⌊n/2⌋; window > n; `annualise` without a return transform. Bounds that depend on n
  use n after the transform.
- **D2. Response:** the order used, n, the source rows' positions and (with a date column) dates
  for the plotted points, shared by all plotted series; plotted series (values, transformed,
  rolling SD with nulls, STL parts), each every k-th point by 5.2's `every_kth` (cap 5,000; the
  first point kept, the last not guaranteed, as 5.4); summary (n, mean, SD of the analysed
  series); ACF to K with both bands, PACF to K with its band; Ljung-Box (h, Q, df, p or bound);
  ADF (statistic, p, lags used, maxlag, critical values) and KPSS (statistic, p or a bound,
  bandwidth, critical values), each nullable with a note when not run or not available; the
  joint reading; notes; assumptions; checks; library versions.
- **D3. Code:** `quant/series/` (new): `load.py` (shared loader), `transforms.py` (transforms,
  rolling SD), `autocorrelation.py` (ACF, bands, PACF, `ljung_box(acf, n, h, fitted=0)`),
  `stationarity.py` (ADF and KPSS wrappers, the joint reading), `decompose.py` (STL wrapper),
  `model.py`, `schemas.py`. `_time_order` moves to `quant/data/`.
- **D4. Per-run checks:** `acf_bounded` (|rₖ| ≤ 1 + 4ε: Cauchy-Schwarz, up to the stated
  roundings); `pacf_bounded` (|φₖₖ| ≤ 1); `stl_adds_up` (wrapper check, max |trend + season +
  remainder − x| ≤ 64·ε·max|x|); `rolling_sd_matches` (the last window recomputed by `fsum` two
  passes, relative difference ≤ 1e-12).
- **D5. Dependencies:** statsmodels moves from the development group to the runtime
  dependencies (decided 2026-12-10, phase plan fork 1). Nothing else new.
- **D6. Samples** (a committed script, fixed seed, true parameters in each description), also
  for 5.6: `random_walk_prices` (500 daily prices from 100, log returns i.i.d. N(0.0003, 0.01²);
  5.6's naive and drift), `ar1_series` (300 values, φ = 0.7, σ = 1, burn-in 100; 5.6's AR(1)
  h-step variance), `monthly_season` (144 months, 50 + 0.2t + a centred 12-month pattern +
  N(0, 1); 5.6's seasonal naive). Each has a date column.
- **D7. Page `/quant/series`:** the shared dataset-and-recipe panel (Q7), column, date column,
  transform, then sections: plots (series, transform, rolling SD), Autocorrelation (ACF and PACF
  bars with bands, Ljung-Box), Stationarity (both tests, the joint table, the size note), and
  Decomposition (only with a period). Every label as text. Links from datasets, explore,
  correlation and regression.
- **D8. Stored data** (as 5.4): the file and recipe hashes, options, the column and date column
  as positions, and the other settings **as sent** (nulls stay null, so the input hash is that
  of the request). Summary: counts only (rows, n analysed, K, h, whether ADF, KPSS and STL ran)
  plus `statsmodels_version`, with exact tolerances. Never names or values.

## Reference results (independent of the code)
1. **NIST StRD univariate lag-1 autocorrelation** (the 9 files 5.2 uses): r₁ against the
   certified value; floors re-measured with the `np.dot` sums (not 5.2's `fsum` floors), and r₁
   against 5.2's function within 1e-12 on each file.
2. **Hand-worked** ACF, PACF (k = 2 by solving Yule-Walker by hand) and Ljung-Box on
   x = 1, 3, 2, 5, 4, 6 (n = 6, K ≤ 2), every sum in fractions; the same example in the guide.
3. **AR(1) theory** (seeded, n = 20,000, φ = 0.7, lags 1-10): rₖ within 4 standard errors of
   φᵏ, using the exact asymptotic variance n·Var(rₖ) ≈ (1 + φ²)(1 − φ²ᵏ)/(1 − φ²) − 2kφ²ᵏ
   (0.51/n at k = 1), not the code's band; φₖₖ for k ≥ 2 within 4/√n of 0. Ten comparisons at
   4 standard errors: stated.
4. **statsmodels as an independent implementation** of `acf`, `pacf(method="ldb")` and
   `acorr_ljungbox`: absolute 1e-12 on rₖ and φₖₖ (they are scaled by r₀ = 1; statsmodels does
   not correct the mean, which on offset data gives relative differences near zero lags of
   order 1e-7, measured), relative 1e-9 on Q and p.
5. **ADF's statistic at lag 0** equals the slope's t in our own OLS (5.4) of Δxₜ on xₜ₋₁ with an
   intercept (1e-15 at planning time); with `ct`, the same with a trend column.
6. **Test size (statistical, seeded, n = 200, 2,000 replications):** ADF with lag 0 fixed on
   random walks, KPSS on white noise (both settings) and Ljung-Box (h = 10) on white noise
   reject within the binomial 99.9 % band around 5 %, 3.4 % to 6.6 % (measured at review with
   lag 0: ADF 5.15 %, KPSS 5.9 % and 4.7 %). The AIC-selected ADF's size is stated as observed.
7. **Power (statistical, seeded, 200 replications, n = 2,000):** on an AR(1) with φ = 0.5, ADF
   rejects at least 95 % and KPSS at most 12 % (binomial bound around 5 %); on a random walk,
   KPSS rejects at least 90 % and ADF at most 12 % (measured at review: 100 %, about 5 %, 98 %,
   6 %).
8. **Transforms** from Fractions (and 60-digit logarithms) to the stated errors; a geometric
   series' log returns give the constant-series 422; rolling SD against `statistics.stdev` per
   window; the first w − 1 null; annualisation by √a exactly.
9. **STL:** a noiseless line plus a **centred** 12-month season returns its parts within 1e-11
   (measured 1.4e-13 without jumps; re-measured with jumps at build; tolerance stated).
10. **Degenerate and extreme series:** a straight line with `c` and `ct`, an exponential,
    values near 1e160, 1e-160 and subnormal: no 500; tests "not available" with a note where
    statsmodels cannot run; n = 50 to 53 for both settings (the ADF lag cap).

## Slices (test-first with `tdd`)
### Slice 1: loader, transforms, rolling SD, ACF, PACF, Ljung-Box (risky: scientific core)
References 1-4, 8. **Acceptance:** `uv run pytest tests/quant/series tests/quant/data -q`;
`uv run ruff check --no-cache`; `uv run mypy`. Yes/no: NIST r₁ floors met and equal to 5.2's
within 1e-12? the hand example exact? statsmodels agreement within the stated tolerances? the
worst case (n = 50,000, K = h = 200, w = 1,000) under 1 s, measured?
### Slice 2: stationarity and decomposition wrappers (risky: statistics, library use)
References 5-7, 9, 10; the warnings lock. **Acceptance:** `uv run pytest tests/quant/series -q`.
Yes/no: DF at lag 0 equals our OLS t? KPSS outside its table a bound? size inside 3.4-6.6 %?
no 500 on reference 10's series? no warning reaches pytest?
### Slice 3: model, schemas, API, samples, registry, golden run (risky: inputs, stored data)
D1, D2, D4-D8. **Acceptance:** `uv run pytest tests/api/test_quant_series_api.py
tests/quant/series tests/quant/test_samples.py -q`; `uv run pytest tests/api -q -k "series or
every_model or golden or replay or run_outputs"`; `make api-types` leaves no diff after commit.
Yes/no: every 422 in D1 tested? a saved row holds no column name? replay with the recipe
identical? export wiring in `outputs.py`? worst request under 4 s, measured?
### Slice 4: page (routine)
`/quant/series`, Vitest with the hand fixture, `e2e/quant-series.spec.ts` (upload, transform,
ACF, both tests), a stored-fields case, export tables. **Acceptance:** `npx vitest run`, `npm
run -s typecheck`, `npx eslint src e2e`, `npx prettier --check src e2e`, Playwright
`e2e/quant-series.spec.ts e2e/stored-fields.spec.ts`. Yes/no: shared panel used? labels as text?
decomposition hidden without a period?
### Slice 5: docs (routine)
Guide Part 14 and the Contents list, `SCIENTIFIC_VALIDATION.md` (with the size and power
table), `ARCHITECTURE.md`, `ROADMAP.md`, `README.md`, brief 5.5. **Acceptance:**
`python3 scripts/check_excerpts.py`, `python3 scripts/doc_index.py`; full check in GitHub CI.
Yes/no: Part 14 covers each "state" item, with checkpoints and exercises, about 250 lines?
size and power table in the validation file?

## Forks for the author (recommended option taken)
1. Gaps (missing values, rows without a date, repeated dates): (a) **refused with the count,
   pointing to the recipe**; (b) bridged with a note.
2. ADF lag search: (a) **AIC up to min(Schwert, 24)**; (b) Schwert's maximum uncapped (4 s at
   the size limit).
3. ADF and KPSS below 50 values: (a) **not run, with the reason**; (b) run with a warning.
4. Deterministic terms: (a) **one setting for both tests**; (b) one per test.
5. Decomposition: (a) **STL with a user-given period and 10 % jumps**; (b) classical moving
   averages; (c) an automatically detected period.
6. Library versions: (a) **in the response and the stored summary**; (b) in every run's
   environment (all saved runs of every lab would then replay as "different environment").
7. Size and power simulations: (a) **in the tests, the guide and a page note**; (b) a page
   section.
