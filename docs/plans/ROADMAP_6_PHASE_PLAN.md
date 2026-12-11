# Roadmap Phase 6 plan: Quant Research Lab, backtesting and overfitting (phase level)

Status: **plan, reviewed** (2026-12-11; 3 reviewers; must-fix applied: the position index, the exact expected maximum, what the null tests, bit-exact truncation, the per-period cost identity, the benchmark formula, the closed-form break-even cost, the drift in the random-walk sample, sample seeds; one-line worth-doing items applied, the rest under "Not done"). The author authorised Phase 6 on 2026-12-11.
At every fork the recommended answer is taken and listed under "Forks for the author". The
plan touches the scientific core, so it needs 3 `reviewer`s (angles a, b and c of the autopilot
skill, step 3) before any build. Each step gets its own plan, `docs/plans/ROADMAP_6_<n>_PLAN.md`,
before it is built. Citations below are from memory until each step plan verifies them.

## Scope
**Rows:** `ROADMAP.md`, the Phase 6 paragraph ("Walk-forward engine with a no-look-ahead
guarantee test, costs, out-of-sample validation, overfitting dashboard"). Capability map, Quant
Research Lab rows:
- "Backtesting", Core: walk-forward engine that cannot look ahead, transaction costs, in- and
  out-of-sample splits, metrics with uncertainty;
- "Overfitting", Core: parameter heatmaps, out-of-sample degradation, number of configurations
  tried, random/permutation nulls; Ext: deflated Sharpe ratio (fork 2).

**Out:** portfolios of several assets, intraday data, order books, leverage limits, margin and
financing costs, live or paper trading, any market data from the network, user-written strategy
code (fork 1), the design system and report export (Phase 7). No Track A item exists for this
phase; nothing here changes Track A.

## Before deciding
1. **What a careful quant would do that a naive plan would not.**
   (a) **A backtest is a simulation of decisions, so time order is the whole game.** The
   signal for period t+1 may use only prices up to and including the close of t. The commonest
   bug in real research is a one-line leak (a centred moving average, a full-sample z-score, a
   parameter chosen on the whole series). The engine makes the leak hard to write *and* a test
   makes it detectable: truncating the price series after any time t must leave every signal and
   position up to t unchanged (**truncation invariance**). A deliberately leaky strategy kept in
   the tests must fail that test, which shows the test has power.
   (b) **Execution timing is stated, not hidden.** Decision at the close of t, trade at the
   close of t+1 (fork 3), so the position decided at t first earns the return from t+1 to t+2.
   This one-bar delay costs a little performance and removes the "traded at a price you only
   just saw" optimism. **Index convention:** s_t is the signal computed from prices up to the
   close of t; w_t is the position held *after* the trade at the close of t, so w_t = s_{t-1};
   the position held over (t-1, t] is w_{t-1} and earns r_t = P_t/P_{t-1} − 1. A hand-computed
   fixture where delay and no delay give different equity pins this (truncation invariance holds
   either way, so it cannot). Cash earns 0 and shorting is free apart from trading costs: stated
   assumptions, not facts about markets.
   (c) **Costs are charged on turnover, from equity, when the trade happens** (6.1 plan D3
   refines this paragraph: 1 + R_t = (1 − c|w_{t-1} − w_{t-2}|)(1 + w_{t-1} r_t), so the
   break-even cost below becomes mean(g)/mean(τ(1 + g))). First sketch: R_t = w_{t-1} r_t − c |w_{t-1} − w_{t-2}|,
   with c a proportional cost per unit traded (commission plus half the bid-ask spread, in basis
   points), charged in the period after the trade (a stated convention). Per period, gross minus
   net equals c|Δw| up to a rounding bound of about ε·max(|r_t|, c|Δw|) (a bookkeeping check;
   it does not hold for compounded equity, and the independent reference is the hand-computed
   equity curve). A strategy that trades every day can lose an edge entirely to costs; the page
   shows the **break-even cost** c* = mean(gross return) / mean(turnover), the cost at which the
   mean net return, and so the Sharpe ratio, is exactly zero (closed form; net Sharpe itself is
   not monotone in c, so no bisection). No trades: c* is "not defined"; c* ≤ 0: "loses before
   costs". **Ruin:** if 1 + R_t ≤ 0 (a short through a >100 % rise, or a huge c) the run stops
   there and says so, before any log return or drawdown is computed.
   (d) **Every backtest number is an estimate from one path.** The Sharpe ratio from n
   periods has a standard error of about √((1 + SR²/2)/n) for i.i.d. normal returns (Lo 2002),
   larger with fat tails and skew (Mertens 2002), and different again with autocorrelation.
   So metrics carry intervals: the asymptotic one (labelled, with its assumption) and a
   stationary block bootstrap (Politis and Romano 1994; labelled approximate). A coverage
   simulation shows where each interval holds and where it fails (i.i.d. interval on
   autocorrelated returns: the shortfall is the lesson, labelled observed). Drawdown has no
   simple interval; it gets the bootstrap one only, labelled illustrative (amended 2026-12-11 by
   the 6.2 review: a maximum drawdown has no single true value to cover, so it has no coverage
   row).
   Annualising a Sharpe ratio by √q assumes uncorrelated returns (Lo 2002); the page says so.
   (e) **Out-of-sample means "not used for any choice".** An in-/out-of-sample split holds back
   the last part of the series; **walk-forward** repeats this: choose parameters on a training
   window, apply them to the next test window, slide forward, and join the test windows. Only
   the joined test returns are out of sample. Indicator warm-up may read earlier prices (they
   are past data), but parameter choice reads only the training window; a perturbation test
   checks it.
   (f) **Overfitting is what search does to a maximum.** Try N settings on noise and the best
   in-sample Sharpe grows with N even though every true Sharpe is 0. For N *independent* trials
   the expected maximum of N standard normals is computed exactly by quadrature (N = 100: about
   2.51 standard errors); √(2 ln N) (3.03 at N = 100) is only its asymptotic size and is
   labelled so. Neighbouring grid settings are strongly correlated, so a grid's effective N is
   smaller and the independent-trials figure is an upper guide, labelled. The dashboard always
   shows N, compares in-sample with out-of-sample for every setting (degradation), and builds a
   **permutation null** by rerunning the *whole search* on the series' returns in random order.
   Permuting keeps the marginal distribution (drift, variance, skew, fat tails) and destroys
   all serial structure (the autocorrelation momentum and mean reversion use, and volatility
   clustering), so it asks "is there *timing* skill beyond holding the asset?", not "is the
   strategy profitable?". The p-value (1 + #null ≥ observed)/(B + 1) is valid for exchangeable
   returns, so its size test uses i.i.d. series. The deflated Sharpe ratio (fork 2) turns the
   expected-maximum idea into one probability.
2. **Reuse.** The 5.1 data layer and 5.5 `load_series` (dated, no gaps, no repeats) supply the
   price series; the 5.6 rolling-origin code is the precedent for the single-slicing-point design
   and the perturbation test; the 3.6 seed rule and `WorkBudget` govern simulations; runs are
   recorded with `record_run` like every Quant model. No new dependency (NumPy and SciPy only).
3. **Is Phase 6 bigger than it looks?** Yes in tests, no in code: the engine itself is a few
   hundred lines, but every claim (no look-ahead, cost identity, interval coverage, the null's
   size) needs an independent reference. Four steps, two PRs (fork 4).

## Cross-step architecture decisions
Each: options, **choice**, reason. To reverse one, edit it before the owning step's plan.

- **B1. Strategies are a fixed menu of pure functions** `signal(prices[: t + 1], params) ->
  {-1, 0, +1}`, evaluated in a vectorised form for speed, with the truncation test (not trust)
  as the guarantee. **Truncation must be bit-exact** (`np.array_equal` on positions; a tolerance
  cannot catch a flipped threshold): rolling statistics are computed window-locally (each
  window's own sum, e.g. `sliding_window_view(...).mean(1)`), never as differences of a running
  cumulative sum (inexact: on a constant series fast − slow MA was non-zero, giving false
  crossings), never by FFT or a full-sample statistic. Ties (fast = slow) give 0; a constant
  z-score window (`numerics.is_constant`) gives 0. Menu: buy-and-hold (the benchmark, always shown), moving-average crossover
  (fast, slow), time-series momentum (lookback), mean reversion on a rolling z-score (window,
  entry threshold). Each has at most two tunable parameters so a grid is a heatmap. Long-only or
  long/short is a request option.
- **B2. One series, positive prices.** Prices come from the shared data layer (a column of a
  cleaned table with a date column, through `load_series`) or a bundled sample; prices ≤ 0 are
  refused at the boundary with the row number. The date column is optional (as in
  `load_series`); without it periods per year has no suggestion and must be given. Simple returns drive the equity curve
  (compounded); log returns appear only where a formula needs them, labelled.
- **B3. Annualisation is the user's stated periods per year** (default 252, suggested from the
  median date spacing), shown beside every annualised number. The risk-free rate is 0 (stated).
- **B4. Per-run checks** (the studio convention): bit-exact truncation invariance at a few
  seeded cut points, the per-period cost identity, the benchmark's equity against its closed
  form, and walk-forward parameter choice independent of test-window data. **The buy-and-hold
  benchmark follows the same rules as every strategy** (fair comparison): it enters at the close
  of period 1, so its equity is (1 − c)·P_T/P_1, with a relative bound of about 3n·ε (Higham's
  γ for n products), not a fixed constant.
- **B5. Simulations follow the 3.6 seed rule** (PCG64 from a user-visible seed); counts are
  compared with binomial bounds at a stated false-alarm rate; every request is charged to
  `WorkBudget` before it runs; units include the window length (configurations × periods ×
  window × replications), since window-local statistics cost about n·w per series. Caps are set
  from a timed worst case.
- **B6. One model per step, all under `quant/backtest/`**: `quant.backtest.run` (6.1),
  `quant.backtest.walk_forward` (6.2), `quant.backtest.overfit` (6.3, with the deflated Sharpe
  ratio of 6.4 as part of its response). Pages `/quant/backtest` and `/quant/overfitting`, using
  the Phase 5 data hook (`useQuantData` / `requestSource` in `frontend/src/lib/quant/dataset`;
  there is no shared panel component to reuse). Stored inputs copy the Phase 5 shape (dataset
  sha256 and size, recipe sha256 and steps, columns as positions, settings as sent) plus
  strategy, grid, cost, seed and periods per year, so replay reproduces the run.
- **B7. Bundled samples with known answers**, made by the committed sample script with fixed
  seeds: the existing random walk (its drift is 0.0003 a day, so a long position earns the drift:
  it has **no timing edge relative to buy-and-hold**, which is how the pages describe it), a
  series whose returns follow an AR(1) with a stated positive coefficient (a planted momentum
  edge), and a price whose **log** follows an Ornstein-Uhlenbeck process (a planted
  mean-reversion edge; prices stay positive). The new samples get their own seeds and are drawn
  after the existing ones, so the 5.5-5.6 samples and their tests do not change; `SampleId` is
  a closed Literal, so the OpenAPI contract is regenerated in 6.1.

## Steps
| Step | Outcome; models, endpoints, pages | Independent references | Risk | Slices | Depends on |
|---|---|---|---|---|---|
| 6.1 | Backtest engine `quant.backtest.run`: the strategy menu, positions with the one-bar delay, proportional costs, equity and drawdown curves, trades, point metrics (annualised return and volatility, Sharpe, max drawdown, turnover, exposure, hit rate), break-even cost, buy-and-hold benchmark; `POST /api/v1/quant/backtest/run`; `/quant/backtest` | hand-computed equity on 5-10 prices, including a fixture where delay and no delay differ; the break-even cost against its closed form on hand data; benchmark = (1 − c)P_T/P_1 within 3nε; constant prices give no trades after entry; bit-exact truncation invariance for every t on random and bundled series; a leaky fixture strategy fails it; max drawdown against a brute-force O(n²) definition | risky (core, inputs) | 4-5 | 5.5 (`load_series`) |
| 6.2 | Out-of-sample validation `quant.backtest.walk_forward`: a holdout split and walk-forward (rolling or anchored windows) choosing parameters on each training window from a grid; joined out-of-sample metrics; Sharpe intervals (Lo/Mertens asymptotic, stationary bootstrap approximate) and bootstrap intervals for return and drawdown; a coverage simulation; added to `/quant/backtest` | the per-period Sharpe standard error against a high-replication Monte Carlo under i.i.d. normal returns (tolerance from Monte Carlo error 1/√(2R) plus a stated finite-n bias); cutting the series at each train end leaves the chosen parameters unchanged; walk-forward with one window equals the holdout; mean block length 1 matches the i.i.d. bootstrap in distribution; drawdown interval illustrative, no coverage row (amended 2026-12-11, see 1d) | risky (core, statistics) | 4-5 | 6.1 |
| 6.3 | Overfitting dashboard `quant.backtest.overfit`: a two-parameter grid with in-sample and out-of-sample Sharpe heatmaps, N tried, degradation (selected setting's in-sample vs out-of-sample, rank correlation over all settings), and a permutation/random-walk null of the best in-sample Sharpe with its p-value; `POST /api/v1/quant/backtest/overfit`; `/quant/overfitting` | expected maximum of N independent Sharpe estimates on noise (exact quadrature, Monte Carlo check); the permutation p-value's size on i.i.d. series within a one-sided binomial bound; the planted AR(1) edge is detected at a stated rate | risky (core, statistics) | 4-5 | 6.2 |
| 6.4 | Deflated Sharpe ratio (Ext, fork 2) in the overfit response: probabilistic Sharpe ratio and DSR with N and the variance of the trial Sharpe ratios; a card on `/quant/overfitting` | PSR against a published worked example or a Monte Carlo of the Sharpe estimate; DSR's false-positive rate on N independent noise trials with known Sharpe variance equals 1 − Φ(E[max_N Z] + z₁₋α)^N (two-sided binomial bound; amended 2026-12-11: it is about α only at N = 1, far below α for N > 1); N = 1 reduces DSR to PSR | risky (core, statistics) | 2 | 6.3 |

**Pull requests:** two (fork 4): PR A = this plan, 6.1 and 6.2 (the engine and out-of-sample
validation); PR B = 6.3 and 6.4 (overfitting). Both start on top of the unmerged Phase 5 time
series branch (5.6), so each holds those commits until PRs #62 and #63 merge; `main` is merged
in after each merge, as the PR rule requires.

## Forks for the author
Each: the options, the **recommended choice taken**, and how to reverse it.
1. **Strategy definition** (B1): (a) **a fixed menu of four with at most two parameters each**;
   (b) a rule builder combining indicators; (c) user-written code (refused: running uploaded
   code is a security risk). Reverse: before 6.1's plan.
2. **Deflated Sharpe ratio** (Ext): (a) **include as step 6.4**; (b) core only. Asked on
   2026-12-11; reverse by deleting 6.4.
3. **Execution timing** (1b): (a) **decide at close t, trade at close t+1**; (b) trade at close
   t (no delay, optimistic). Reverse: before 6.1's plan.
4. **Pull requests:** (a) **two, as above**; (b) one for the whole phase. Asked on 2026-12-11.

## Risks
- **A leak that the truncation test cannot see** (for example a parameter chosen on the full
  series before the engine runs): parameter choice happens only inside `walk_forward`, and 6.2's
  perturbation test covers it.
- **Simulation tests are random.** Fixed seeds, stated false-alarm rates; a failure is
  investigated before any tolerance changes.
- **Grids × permutations × periods can be large**: every request charges `WorkBudget`; grid size
  and replications are capped; the worst accepted request is timed and the limit justified.
- **Misread results** (a backtest Sharpe as the future Sharpe; a p-value as the chance the
  strategy works): the pages and guide chapters say what each number means and does not mean.

## Out of scope / Not done
- Portfolios, leverage, financing and borrow costs, slippage models beyond a proportional cost,
  intraday data, market impact.
- Probability of backtest overfitting by combinatorially symmetric cross-validation (Bailey et
  al. 2017), White's Reality Check and Hansen's SPA test: named in the guide as next steps.
- Report export and the design system (Phase 7).
- A driftless random-walk sample (the permutation null already removes the drift question).

Every step plan's Acceptance block names: the pytest files and test names for each reference
(the leaky fixture must fail), tolerances with their justification, binomial bounds with a
numeric false-alarm rate and seed, the WorkBudget cap and the timed worst request, the route and
the contract regeneration command, the Vitest and Playwright specs, the documentation updates,
and `scripts/run_logged.sh check 'scripts/check.sh --e2e'` (or GitHub CI, the decision of
2026-12-10).

## Genuine stops found
- None open. No new dependency, no new kind of stored data (runs store inputs as every Quant
  model does), no network, no authentication, no roadmap reorder, Track A untouched.
