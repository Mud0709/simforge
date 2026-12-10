# Roadmap 5.5 plan: time-series analysis (`quant.series.analyse`)

Status: **plan, in review** (2026-12-10). Phase plan row 5.5; capability map "Time series, Core:
returns, rolling volatility, decomposition, autocorrelation, stationarity tests". Touches the
scientific core, so 3 fresh reviewers (statistics, numerics and inputs, scope and teaching)
before any build. At every fork the recommended option is taken and listed at the end.

## Scope
**In:** one numeric column of the 5.1 cleaned table, read as a series in a stated order (a date
column's order, or the file's order with a note), optionally transformed (differences, simple
returns or log returns), then: the series and its transform as time plots; a rolling standard
deviation ("rolling volatility" when the series is returns) with an optional annualisation;
the autocorrelation function (ACF) and partial autocorrelation function (PACF) with bands;
Ljung-Box; an STL decomposition into trend, season and remainder when a period is given; and
the ADF and KPSS stationarity tests **side by side**, with their opposite null hypotheses and a
table of the four joint outcomes. Three bundled synthetic samples with stated true parameters.
**Out:** forecasting (5.6), multivariate series, GARCH, seasonal unit-root tests, multiplicative
decomposition other than by a log transform, calendar-aware resampling, filling or imputing
(the 5.1 recipe does that, labelled there), simulations on the page (the tests' size is
measured in the test suite and stated in the guide, not offered as a page feature).

## Before deciding
- **Order.** A series needs an order. With a date column: the 5.2 rule (stable sort by date,
  rows without a valid date left out and counted). Without one: the file's order, with the note
  "the rows are taken to be in time order". Observations are indexed by position, not calendar
  time: weekends or missing months are not inserted (stated; 5.2's gap list on `/quant/explore`
  shows them).
- **Missing values: refused, not bridged.** A missing value inside the series breaks every
  lag-based statistic (bridging makes a two-step change look like one step). The request is a
  422 naming the count and pointing to the recipe's drop or forward-fill steps, each of which
  states its own effect (5.1). Leading and trailing missing values are refused the same way
  (one rule, easy to state). The guide names forward fill's effect: a filled stretch has zero
  returns, which lowers volatility and adds autocorrelation (phase plan review item).
- **Transforms.** Levels; first differences Δxₜ = xₜ − xₜ₋₁; simple returns xₜ/xₜ₋₁ − 1
  (refused if any xₜ₋₁ = 0); log returns ln(xₜ/xₜ₋₁) (refused unless every value is > 0).
  Computed elementwise in double precision; log returns via `np.log1p(xₜ/xₜ₋₁ − 1)` only
  when that is more accurate (measured at build time against `math.log` on exact ratios from
  `Fraction`; otherwise `np.log(xₜ/xₜ₋₁)`). n − 1 values result; all later statistics use the
  transformed series.
- **Rolling standard deviation.** Window w (2 to min(n, 1,000)), sample SD (divide by w − 1),
  each window centred on its own mean by two passes (no running-sum shortcut, which loses digits
  when the level is large compared with the spread, the NIST NumAcc lesson of 5.2). Computed in
  chunks of windows so memory stays below about 50 MB. Annualisation: optional, × √m with m
  chosen from 252 (trading days), 52, 12, 4 or 1, stated as a convention ("if the returns are
  independent, the variance over m periods is m times one period's"), not a fact about the data.
  Called volatility only when the series is returns.
- **ACF.** rₖ = Σₜ (xₜ − x̄)(xₜ₊ₖ − x̄) / Σₜ (xₜ − x̄)² for k = 1..K (the standard biased form, as
  NIST's lag-1 and statsmodels' `acf`), with the 5.2 centring (power-of-two scale, corrected
  two-pass) and each sum by a pairwise NumPy dot (cost n·K; at 50,000 × 200 about 0.05 s). K
  defaults to min(⌊10 log₁₀ n⌋, n − 1) (statsmodels' default), and is at most 200 and at most
  n/2 − 1. Bands: ±z/√n (white noise, approximate) and Bartlett's ±z·√((1 + 2Σⱼ₍ⱼ<ₖ₎ rⱼ²)/n)
  (for an MA(k − 1) process, approximate), both shown, at 95 %.
- **PACF.** By the Durbin-Levinson recursion on the ACF (the Yule-Walker PACF, statsmodels'
  `method="ldb"`), own code, a few lines; band ±z/√n (approximate). |φₖₖ| > 1 cannot happen
  from a valid biased ACF (positive semi-definite), checked per run.
- **Ljung-Box.** Q = n(n + 2) Σₖ₌₁ʰ rₖ²/(n − k), χ² on h degrees of freedom, asymptotic, at
  h = 10 for a non-seasonal series and 2m with a period m, both capped at n/5 (Hyndman and
  Athanasopoulos, FPP3 §5.4). Own code; no degrees-of-freedom correction (the series is not a
  model's residuals; 5.6 corrects it for its residuals). Below 1e-300, p is a bound, as 5.3.
- **Decomposition: STL** (Cleveland et al. 1990) by `statsmodels.tsa.seasonal.STL`, additive,
  period m (2 to n/2, an integer the user gives: 12 for monthly data with a yearly cycle),
  `robust` off by default (on as an option, which downweights outliers), other parameters at
  statsmodels' defaults (seasonal window 7, the trend window from Cleveland's rule), stated.
  trend + seasonal + remainder = series up to rounding (checked per run). Measured at planning
  time: on a noiseless line plus an exact 12-period season (n = 120), STL returns the trend and
  season to 1.4e-13 and a remainder of 6e-14, because its local fits reproduce straight lines
  and constant seasonal sub-series. Without a period there is no decomposition (no automatic
  period detection: guessing a period is a forecasting-flavoured choice better left to the user).
- **Stationarity: ADF and KPSS together**, both by statsmodels (phase plan Q4: their p-values
  come from published response surfaces and tables).
  - ADF (Dickey and Fuller 1979): H₀ "has a unit root" (not stationary). Regression with a
    constant ("c", default) or constant and trend ("ct"), lag length by AIC up to
    min(⌊12 (n/100)^¼⌋, 24) (Schwert's rule, capped at 24 because the search at n = 50,000 took
    4.0 s with 56 lags and 0.8 s with 24, measured). p-value from MacKinnon (1994)'s response
    surface, critical values from MacKinnon (2010), both labelled asymptotic and approximate.
  - KPSS (Kwiatkowski et al. 1992): H₀ "is stationary" (around a level, or a trend with "ct").
    Bandwidth `nlags="auto"` (Hobijn et al. 1998). Its p-value is interpolated in a table that
    only spans 0.01 to 0.10: outside it the page shows "p < 0.01" or "p > 0.10" (statsmodels
    returns the end value with an `InterpolationWarning`; the wrapper turns that into a bound,
    and the warning never reaches the user or the test log).
  - The joint table: ADF rejects and KPSS does not → evidence of stationarity; ADF does not and
    KPSS does → evidence of a unit root; both reject → conflicting (often a structural break or
    near-unit root); neither → the data cannot tell (often too short). The page states the cell
    the run lands in, at 5 %, with "evidence", never "proof".
  - Measured at planning time (seeded, 2,000 replications, 5 %): ADF with "c" on random walks
    rejects 8.6 % at n = 50 and 6.4 % at n = 200; with "ct" 12.7 % and 6.6 %; KPSS with "c" on
    white noise 4.5 % and 5.5 %, with "ct" 6.4 % and 5.7 %; KPSS "c" on a stationary AR(1),
    φ = 0.5, rejects 9.7 % and 7.5 %. Small samples over-reject: stated on the page and in the
    guide as observed.
- **What the page and the guide state beside the numbers:** rₖ is a correlation between the
  series and itself shifted by k steps, not a correlation between two variables; the bands are
  approximate and about 1 in 20 lags crosses a 95 % band by chance; a large Ljung-Box p is not
  evidence of independence; ADF's and KPSS's nulls are opposite, a test can only fail to reject,
  and "fail to reject" is not "accept"; STL's components are smoothers' outputs, not observed
  quantities, and depend on the period and windows chosen; annualisation assumes independent
  returns; returns are not prices, and autocorrelation in prices says little about returns.
- **Stored data.** Column positions (value column, date column), transform, window, m, K, the
  period, STL robust flag and the two regression types. Never names or values.

## Decisions
- **D1. Model** `quant.series.analyse` v1.0.0, `POST /api/v1/quant/series/analyse`. Request:
  source, options, recipe (as 5.2), `column` (numeric), optional `time_column` (a date column),
  `transform` (`none`, `difference`, `simple_return`, `log_return`; default `none`), `window`
  (2-1,000; default min(20, n)), `annualise` (null, 1, 4, 12, 52, 252; default null), `lags` (null
  = the default rule, else 1-200), `period` (null, or 2 to n/2), `stl_robust` (default false),
  `adf_regression` and `kpss_regression` (`c`, `ct`; default `c`), `confidence` fixed at 95 %
  for the bands (stated), `save_experiment`. 422s: unknown or non-numeric column, a non-date
  time column, any missing value in the series (count named), fewer than 20 values after the
  transform (ADF and KPSS are meaningless below that; stated), a zero (simple) or non-positive
  (log) value, a constant series (ACF undefined), lags ≥ n/2, period > n/2, window > n.
- **D2. Response:** the order used and rows left out; the plot series (values, transformed
  values, rolling SD, STL components), each as every k-th point (cap 5,000, the last kept,
  stated, 5.2's rule) with source positions; summary (n, mean, SD of the analysed series);
  ACF and PACF arrays with both bands; Ljung-Box (h, Q, df, p); ADF (statistic, p, lags used,
  critical values, regression) and KPSS (statistic, p or a bound, bandwidth, critical values,
  regression); the joint reading; notes; assumptions; checks; library versions in metadata.
- **D3. Code:** `quant/series/` (new package): `transforms.py` (transforms, rolling SD; pure),
  `autocorrelation.py` (ACF, bands, PACF, Ljung-Box; pure), `stationarity.py` (ADF and KPSS
  wrappers, the joint reading), `decompose.py` (STL wrapper), `model.py`, `schemas.py`.
- **D4. Per-run checks:** `acf_bounded` (every |rₖ| ≤ 1 + 4ε, exact identity up to the stated
  roundings); `pacf_bounded` (|φₖₖ| ≤ 1; positive semi-definiteness); `stl_adds_up` (max
  |trend + season + remainder − x| ≤ 64·ε·max|x|, numerical diagnostic); `rolling_sd_matches`
  (the last window's SD recomputed by `math.fsum` two-pass, relative difference ≤ 1e-12).
- **D5. Dependencies:** statsmodels moves from the development group to the runtime
  dependencies (decided 2026-12-10, phase plan fork 1); its version and pandas' are added to
  `environment_info()` so every run records them (the existing NumPy and SciPy entries
  precedent). No other new dependency.
- **D6. Samples:** `random_walk_prices` (500 daily prices, log returns i.i.d. normal with mean
  0.0003 and SD 0.01, from 100), `ar1_series` (300 values, φ = 0.7, σ = 1, a burn-in of 100),
  `monthly_season` (144 months: 50 + 0.2t + a fixed 12-month pattern + N(0, 1)), each with a
  date column, made by a committed script with a fixed seed, true parameters in the sample's
  description.
- **D7. Page `/quant/series`:** column, date column, transform, then sections: plots (series,
  transform, rolling SD), "Autocorrelation" (ACF and PACF bar charts with bands, Ljung-Box),
  "Stationarity" (the two tests and the joint table), "Decomposition" (shown when a period is
  given). Links from datasets, explore and regression.

## Reference results (independent of the code)
1. **NIST StRD univariate lag-1 autocorrelation** (the 9 files 5.2 uses): r₁ from the ACF
   against the certified value, with 5.2's LRE floors (the same definition and centring).
2. **Hand-worked ACF, PACF and Ljung-Box** on x = 1, 3, 2, 5, 4 (every sum by hand in
   fractions), and PACF from Yule-Walker solved by hand for k = 2.
3. **AR(1) theory:** ρₖ = φᵏ and φₖₖ = 0 for k ≥ 2 (seeded, n = 20,000, φ = 0.7: within 4
   Bartlett standard errors of the theory, statistical).
4. **statsmodels as an independent implementation** of `acf`, `pacf(method="ldb")` and
   `acorr_ljungbox` (relative 1e-10 on random data; the formulas are the same, the code is not).
5. **ADF's statistic at lag 0** equals the t of the slope in our own OLS (5.4) of Δxₜ on xₜ₋₁
   with an intercept (measured agreement 1e-15 at planning time), so the wrapper is checked by an
   independent fit; with "ct", the same plus a trend column.
6. **Test size (statistical, seeded, 2,000 replications, n = 200):** ADF with lag 0 fixed on
   random walks and KPSS on white noise reject within a binomial 99.9 % band around 5 % widened
   by the measured finite-sample bias (planning values above), labelled; the AIC-selected ADF's
   size is stated as observed, not tested against 5 %.
7. **Power, by construction:** ADF rejects and KPSS does not on an AR(1) with φ = 0.5, n = 2,000;
   the reverse on a random walk, n = 2,000 (seeded; power close to 1 is expected at these sizes, to be
   measured at build time before the test is fixed).
8. **Transforms by hand** (simple and log returns from Fractions; log returns of a geometric
   series exactly constant); **rolling SD** against `statistics.stdev` per window; annualisation
   by √m exactly.
9. **STL:** a noiseless line plus an exact season returns its parts to 1e-11 (measured 1.4e-13,
   tolerance 100× for other CPUs and library versions, stated); the sum identity on random data.

## Slices (test-first with `tdd`)
### Slice 1: transforms, rolling SD, ACF, PACF, Ljung-Box (risky: scientific core)
Pure functions with references 1-4 and 8. **Acceptance:** `uv run pytest tests/quant/series -q`
passes; yes/no: NIST r₁ floors met? the hand example exact? statsmodels agreement at 1e-10?
the worst case (n = 50,000, K = 200, w = 1,000) under 1 s, measured?
### Slice 2: stationarity and decomposition wrappers (risky: statistics, library use)
References 5-7 and 9; KPSS bounds; warnings silenced only inside the wrapper (pytest keeps
warnings as errors). **Acceptance:** tests pass; yes/no: DF at lag 0 equals our OLS t? KPSS
outside its table returns a bound, not a value? size within the stated band?
### Slice 3: model, schemas, API, samples, registry, golden runs (risky: inputs, stored data)
D1, D2, D4-D6; `environment_info()` gains statsmodels and pandas; one golden run; a saved run's
row holds no names; replay and recompute with the file and recipe. **Acceptance:** API and
registry tests pass; worst request (50,000 values, every option, period 12) under 3 s,
measured; yes/no: each 422 in D1 tested?
### Slice 4: page (routine)
`/quant/series`, Vitest with a hand fixture, `e2e/quant-series.spec.ts` (upload, transform,
ACF, both tests), stored-fields case, export tables. **Acceptance:** Vitest, typecheck, lint,
Prettier, the e2e spec.
### Slice 5: docs (routine)
Guide Part 14 (covers each item of "What the page and the guide state", checkpoints, exercises
without solutions, about 250 lines), `SCIENTIFIC_VALIDATION.md`, `ARCHITECTURE.md`,
`ROADMAP.md`, `README.md`, brief 5.5. **Acceptance:** `check_excerpts.py` and `doc_index.py`
clean; full check in GitHub CI.

## Forks for the author (recommended option taken)
1. Missing values: (a) **refused with the count, pointing to the recipe**; (b) bridged.
2. ADF lag search: (a) **AIC up to min(Schwert, 24)**; (b) Schwert's maximum uncapped (4 s at the
   size limit).
3. Decomposition: (a) **STL with a user-given period**; (b) classical moving averages; (c) an
   automatically detected period.
4. Bands: (a) **both white-noise and Bartlett bands for the ACF**; (b) white-noise only.
5. Size simulations: (a) **in the tests and the guide, not on the page**; (b) a page section.
