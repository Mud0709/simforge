# Roadmap Phase 5 plan: Quant Research Lab, data, statistics and forecasting (phase level)

Status: **plan, reviewed** (2026-12-10; 3 reviewers, must-fix applied: the ADF p-value source, the recipe's place in stored data and the body limit; worth-doing items applied where they were one line, the rest under "Not done"). The author authorised Phase 5 on 2026-12-10. At every
fork the recommended answer is taken and listed under "Forks for the author". Fork 1 (new
dependencies) was decided by the author on 2026-12-10: pandas and statsmodels are added. The plan touches the scientific core, so it needs 3 `reviewer`s (angles a, b and c
of the autopilot skill, step 3) before any build. Each step gets its own plan,
`docs/plans/ROADMAP_5_<n>_PLAN.md`, before it is built.

## Scope
**Rows:** `ROADMAP.md`, the Phase 5 paragraph ("Adds pandas for data handling. Cleaning recipes,
exploration, correlation, OLS and diagnostics (NIST StRD references, confidence-interval coverage
simulations), time series and forecasting against baselines"). Capability map, Quant Research
Lab rows, the Core items only:
- "Data": cleaning as a replayable recipe;
- "Exploration": scatter matrix, time plots;
- "Statistics": correlation with confidence intervals; OLS with robust standard errors, residual
  diagnostics, checked against NIST certified values;
- "Time series": returns, rolling volatility, decomposition, autocorrelation, stationarity
  tests, forecasts with prediction intervals always compared with naive baselines.

**Out:** "Data, Later" (public-domain samples; NIST StRD files are used as test fixtures only),
Backtesting and Overfitting (Phase 6), the design system and report export (Phase 7). Track A's
Q2 (correlation and the regression line the IB way, `docs/IB_FOUNDATIONS.md`) is an optional
precursor only: nothing here builds it or waits for it, and no Track B item is shortened.

## Before deciding
1. **What a statistician would do that a naive plan would not.**
   (a) **Cleaning is a recipe, not an edit.** Every change to the data is an ordered list of
   small, named, pure operations applied to the original bytes, so the cleaned table can be
   rebuilt and audited at any time, and each operation reports how many rows and cells it
   touched. Silent imputation is avoided: filling a missing value with the mean shrinks the
   variance and every standard error computed later, so the recipe offers dropping, a stated
   constant, and (for ordered data only) carrying the last value forward, each labelled with
   what it does to later statistics.
   (b) **A confidence interval is a claim about a procedure.** "95 %" means the method
   captures the true value in 95 % of repeated samples *when its assumptions hold*. So every
   interval is labelled exact (for example the OLS t interval under normal, equal-variance
   errors), asymptotic or approximate (the Fisher z interval for a correlation), and the lab
   runs **coverage simulations**: draw many samples from a model with a known answer and count
   how often the interval contains it. Where the method is exact, the count must match 95 %
   within a binomial bound (a test of the code); where an assumption is broken on purpose
   (unequal variances, heavy tails), the shortfall is the lesson, labelled observed.
   (c) **Least squares is solved by QR, never by the normal equations.** Forming XᵀX squares
   the condition number, so ill-conditioned designs (Longley, Wampler) lose half their digits.
   NIST's Statistical Reference Datasets (StRD) give certified coefficients, standard errors,
   residual standard deviation and R² to 15 significant digits for designs of rising
   difficulty (Norris, Pontius, NoInt1-2, Longley, Wampler1-5, Filip). Accuracy is measured as
   the log relative error (digits correct, McCullough 1998). Filip (a degree-10 polynomial) is
   so ill-conditioned that double precision may fail: then the model refuses with the
   condition number rather than print wrong digits.
   (d) **Robust standard errors answer "what if the variances are unequal?".** White's HC0 and
   the small-sample corrections HC1-HC3 (MacKinnon and White 1985; Long and Ervin 2000
   recommend HC3) are shown beside the classical ones; diagnostics (residuals against fitted
   values, a normal Q-Q plot, leverage and Cook's distance, Breusch-Pagan, Jarque-Bera, the
   condition number, and Durbin-Watson for ordered data only) say which assumption looks
   broken. A diagnostic test can only fail to find a problem, never prove there is none.
   (e) **Time series break the "independent rows" assumption.** Returns (simple and log),
   rolling volatility with a stated annualisation convention, the autocorrelation function with
   approximate bands, Ljung-Box, a decomposition into trend, season and remainder, and two
   stationarity tests with **opposite null hypotheses** (ADF: "has a unit root"; KPSS: "is
   stationary"), shown together because each alone is easy to misread. NIST StRD's univariate
   sets certify the lag-1 autocorrelation as well as the mean and standard deviation.
   (f) **A forecast is only worth something if it beats a naive one.** Every forecast is shown
   beside the mean, naive, seasonal naive and drift baselines (Hyndman and Athanasopoulos,
   *Forecasting: Principles and Practice*, 3rd ed., ch. 5), whose prediction intervals have
   closed forms, **approximate** when σ is estimated (exact for known σ, which is how their
   coverage is tested); models are scored by rolling-origin evaluation (each forecast uses only data
   before its origin) with MAE, RMSE and MASE, so "worse than naive" is said plainly. A test
   checks there is no look-ahead: changing values after the origin never changes a forecast
   (the precursor of Phase 6's guarantee). An AR(1) with known parameters has an exact h-step
   forecast variance, σ²(1 − φ²ʰ)/(1 − φ²), the reference for interval coverage.
2. **Citations.** NIST StRD (www.itl.nist.gov/div898/strd), McCullough (1998, *American
   Statistician* 52), White (1980), MacKinnon and White (1985), Long and Ervin (2000), Fisher
   (1921) for the z transform, Ljung and Box (1978), Dickey and Fuller (1979) with MacKinnon
   (1994, 1996) p-values and MacKinnon (2010) critical values, Kwiatkowski et al. (1992), Cleveland et al. (1990) for STL, and Hyndman and
   Athanasopoulos (FPP3) are cited from standard references. Each step plan verifies the
   formula or certified value it uses before building; NIST values are copied from the NIST
   files, never retyped from memory.

## Cross-step architecture decisions
Each: options, **choice**, reason. To reverse one, edit it before the owning step's plan.

- **Q1. Data stays per request (decision 13 is kept).** (a) **Every analysis request carries
  its source (an upload as base64, or a bundled sample id), the 1.3 parse options and a cleaning
  recipe; the server re-parses, re-applies the recipe and analyses, then forgets the bytes**;
  (b) store uploaded datasets server-side. (a) needs no new kind of stored data, keeps replay
  exact (same bytes, same recipe, same answer) and keeps the 2 MiB and 50,000-row limits. The
  cost is a re-parse per request, a few hundred milliseconds at the limit.
- **Q2. One shared data layer, `quant/data/`.** Source → bytes (1.3 `decode_upload`) →
  `ParsedTable` (1.3 parser) → typed columns (1.3 inference and overrides) → recipe →
  analysis table. Every Phase 5 model calls it; none parses CSV itself. Models receive plain
  NumPy arrays with explicit missing masks, never library-specific objects, and response
  schemas expose only lists of floats, strings and nulls.
- **Q3. pandas, if approved (fork 1), lives only inside `quant/data/` and the time-series
  windowing.** It does the table operations of the recipe (filters, sorting, duplicates) and
  rolling windows; the 1.3 parser and type rules stay the authority on what a cell is (pandas'
  own `read_csv` type guessing is not used, because it would silently change 1.3's strict
  rules). Without pandas, the same interface is written on NumPy.
- **Q4. statsmodels, if approved, only where an established implementation is safer than our
  own:** the ADF and KPSS tests (their p-values come from published response surfaces and
  tables), STL decomposition, and ARIMA-type forecasting models. Each use is wrapped, its
  version is recorded in the run metadata (as NumPy and SciPy already are), and each is checked
  by independent references (simulated test size, known cases). **OLS and correlation are our
  own code**, checked against NIST and closed forms; in tests statsmodels may serve as a second,
  independent implementation. Without statsmodels: classical moving-average decomposition,
  ADF with MacKinnon's (1994) p-value response surfaces copied and cited, KPSS with its published
  table, and AR(p) fitted by our OLS instead of ARIMA.
- **Q5. Simulations reuse the 3.6 seed rule.** PCG64 from a user-visible seed; coverage counts
  are compared with binomial bounds at a stated false-alarm rate (3.6 and 4.5 precedent); work
  is charged before the run with `WorkBudget` (replications × n × cost per fit).
- **Q6. Every inferential number carries its assumption.** Each interval, p-value and test is
  labelled exact (and under what), asymptotic, or approximate, in the response and on the page,
  as the standards require.
- **Q7. Pages share one dataset-and-recipe panel.** Each step adds its own page under
  `/quant` (`/quant/datasets` gains the recipe editor; then `/quant/explore`,
  `/quant/correlation`, `/quant/regression`, `/quant/series`, `/quant/forecast`), all using one
  shared panel that holds the chosen file in browser memory only and the recipe. A shared
  component is justified here (six pages in one lab), and Phase 7's design system restyles it.
- **Q8. Bundled synthetic samples with known answers.** Each step adds the samples its tests
  and pages need, generated once by a committed script with a fixed seed and stated true
  parameters (a linear model with unequal variances, an AR(1), a random walk with drift, a
  series with a known season). They are references for the pages, not for the tests, which use
  closed forms and NIST files.

## Steps
| Step | Outcome; models, endpoints, pages | Independent references | Risk | Slices | Depends on |
|---|---|---|---|---|---|
| 5.1 | Cleaning recipes and the shared data layer `quant.data.clean`: typed recipe operations (select, rename, set type, drop or fill missing, filter rows, drop duplicates, sort), a per-operation log of rows and cells touched, the cleaned table's profile; `POST /api/v1/quant/data/clean`; a recipe editor on `/quant/datasets` | hand-built tables with known results; each operation against its definition; replaying the recipe gives the same output digest; the cleaned table profiled by 1.3's own path from hand-cleaned bytes | risky (uploads, inputs, limits) | 4-5 | Phase 1 (1.3, 1.4) |
| 5.2 | Exploration `quant.data.explore` on the cleaned table: a scatter matrix (up to 8 numeric columns), time plots against a date column with gaps marked, and summary statistics; `POST /api/v1/quant/data/explore`; `/quant/explore` | NIST StRD univariate certified mean, standard deviation and lag-1 autocorrelation (PiDigits to NumAcc4); invariance of each statistic under row order where it should be | risky (numerics) | 3-4 | 5.1 |
| 5.3 | Correlation `quant.stats.correlation`: Pearson and Spearman matrices with confidence intervals and p-values, pairwise counts, and a coverage simulation; `POST /api/v1/quant/stats/correlation`; `/quant/correlation` | perfect and zero correlation; invariance under affine maps; Pearson's exact null t distribution (bivariate normal); the exact distribution of r under bivariate normality (numerical integration) for the Fisher z coverage; Spearman by its permutation null, its interval (Bonett-Wright variance) labelled approximate | risky (core, statistics) | 4-5 | 5.1 |
| 5.4 | OLS `quant.stats.ols`: QR fit, classical and HC0-HC3 standard errors, t intervals, R², diagnostics (residual plots, Q-Q, leverage, Cook's distance, Breusch-Pagan, Jarque-Bera, Durbin-Watson for ordered data, condition number), and a coverage simulation; `POST /api/v1/quant/stats/ols`; `/quant/regression` | NIST StRD linear regression (Norris to Filip) by log relative error, with a stated minimum per dataset or a stated refusal (Filip); closed forms for simple regression including HC0; exact t coverage under normal equal-variance errors; HC2 and HC3 refused or labelled at leverage 1 | risky (core, numerics) | 5 | 5.1 |
| 5.5 | Time-series analysis `quant.series.analyse`: returns, rolling volatility, ACF and PACF with bands, Ljung-Box, decomposition, ADF and KPSS together; `POST /api/v1/quant/series/analyse`; `/quant/series` | AR(1) theoretical autocorrelations φᵏ; NIST lag-1 autocorrelation; simulated size of each test under its null; a series with a known trend and season | risky (core, statistics) | 5 | 5.1, 5.2 |
| 5.6 | Forecasting `quant.series.forecast`: the four baselines and at least one fitted model with prediction intervals, rolling-origin evaluation (MAE, RMSE, MASE), a no-look-ahead test, and an interval coverage simulation; `POST /api/v1/quant/series/forecast`; `/quant/forecast` | the baselines' intervals with known σ (exact) and estimated σ (approximate, labelled); the AR(1) exact h-step variance; perturbing post-origin data changes nothing | risky (core, statistics) | 5 | 5.5 |

**Pull requests:** three, each one area: data (this plan, 5.1, 5.2), statistics (5.3, 5.4) and
time series (5.5, 5.6). The 4.5 gas follow-up decided on 2026-12-10 is Physics work, so it gets
a small PR of its own. Each step is still planned, reviewed and accepted on its own; the PR
groups them so fewer PRs wait in line.

## Forks for the author
Each: the options, the **recommended choice taken**, and how to reverse it.
1. **New dependencies** (Q3, Q4): (a) **pandas and statsmodels**; (b) pandas only; (c)
   neither. **Decided by the author on 2026-12-10: (a).** The fallbacks in Q3 and Q4 stay
   recorded in case a library later proves unsuitable.
2. **Step split and order.** (a) **six steps as above, in the phase paragraph's order**; (b)
   merge 5.1 and 5.2. Reverse: edit the table before 5.1's plan.
3. **Data per request or stored** (Q1): (a) **per request, as decision 13**; (b) stored server
   side (a new kind of stored data, with security review). Reverse: before 5.1's plan.
4. **Missing-value filling** (5.1): (a) **drop, constant, forward fill for ordered data, each
   labelled**; (b) also mean or median filling, with a warning. Reverse: in 5.1's plan.
5. **Robust standard errors** (5.4): (a) **HC3 shown beside the classical ones, HC0-HC2 on
   request**; (b) classical only. Reverse: in 5.4's plan.
6. **Pages** (Q7): (a) **one page per step sharing a dataset-and-recipe panel**; (b) one Quant
   workspace with tabs (better left to Phase 7's design system). Reverse: in 5.1's plan.

## Risks
- **Statistical tests are random.** Fixed seeds make them deterministic, with stated
  false-alarm rates, and a failure is investigated before any tolerance changes.
- **Library drift** (statsmodels or pandas versions changing numbers): versions are recorded per
  run, golden runs compare within stated tolerances, and the library's results are checked by
  independent references, so a silent change is caught.
- **Upload-driven work** (50,000 rows × 100 columns, many Monte Carlo replications): every
  model charges `WorkBudget` before running; recipe length and column counts are capped.
- **User-controlled text** (column names, category values) reaches responses and exports: 1.3's
  guards (display truncation, CSV and formula injection) are reused, not rewritten.
- **Misread statistics** (a p-value as a probability the hypothesis is true; "fail to reject" as
  "accept"): the pages and guide chapters state what each number means and does not mean.
- **Citations are from memory until each step plan verifies them.**

## Out of scope / Not done
- Public-domain example datasets beyond NIST test fixtures; storing uploads.
- Multivariate time-series models (VAR), GARCH, regularised regression, panel data.
- Backtesting and overfitting tools (Phase 6); the design system and report export (Phase 7).
- Track A's Q2-Q3.

Review items (2026-12-10, worth doing, left to the step plans): HC2 and HC3 at leverage 1
(5.4); Filip's minimum digits (5.4); forward fill's effect on returns and autocorrelation is
named in 5.5's guide chapter; 5.2's summary statistics reuse 1.3's rather than add new ones.

## Genuine stops found
- None open. The new dependencies (pandas, statsmodels) were the author's decision, taken on
  2026-12-10 (fork 1).
- No roadmap reorder, Track A untouched, no authentication or network, no guard-rail file
  touched. Recipes name columns and hold values from the file, so a saved run stores only the
  recipe's SHA-256 and its length, never the recipe (5.1 D6): no new kind of stored data.
