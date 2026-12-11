# Roadmap 6.1 plan: the backtest engine (`quant.backtest.run`)

Status: **plan, reviewed** (2026-12-11; 3 reviewers; must-fix applied in "Review changes" below, which supersedes the text above where they differ). Phase plan: `docs/plans/ROADMAP_6_PHASE_PLAN.md`
(B1-B7 apply). Risky (scientific core, inputs), so 3 reviewers before any build.

## Scope
Roadmap 6.1: a fixed strategy menu on one price series, the one-bar execution delay,
proportional costs, equity and drawdown, point metrics, the break-even cost, the buy-and-hold
benchmark, bit-exact truncation invariance as a test and a per-run check;
`POST /api/v1/quant/backtest/run`; `/quant/backtest`. **Out:** parameter search, holdout and
walk-forward, intervals (6.2); grids and nulls (6.3).

## Decisions
- **D1. Signals** s_t ∈ {−1, 0, +1} from P_0..P_t only, computed window-locally
  (`sliding_window_view(P, w).mean(axis=1)`, one reduction per window, so the value for a
  window depends on that window's prices alone and truncation is bit-exact). Before the first
  index f where a signal is defined, s_t = 0.
  - *buy_and_hold:* s_t = +1 (f = 0).
  - *ma_crossover(fast, slow),* 2 ≤ fast < slow ≤ 1000: d_t = MA_fast,t − MA_slow,t; s_t = +1 if
    d_t > b_t, −1 if d_t < −b_t, else 0, with the **tie band** b_t = 4·slow·ε·max(P over the slow
    window) (two means of w terms each carry at most about w·ε·max|P| of rounding; without the
    band a constant series gives spurious crossings, measured in the phase review). f = slow − 1.
  - *momentum(lookback L),* 1 ≤ L ≤ 1000: s_t = sign(P_t − P_{t−L}) by exact comparison
    (P_t > P_{t−L}: +1; <: −1; =: 0). f = L.
  - *mean_reversion(window w, entry k),* 5 ≤ w ≤ 1000, 0.25 ≤ k ≤ 5: z_t = (P_t − m_t)/sd_t
    over the window ending at t (sd with ddof = 1); s_t = −1 if z_t ≥ k, +1 if z_t ≤ −k, else 0
    (no hysteresis: stateless). sd_t ≤ 8·ε·max(P over the window) (`is_constant`'s rule,
    vectorised) gives 0. f = w − 1.
  - *direction:* `long_short` or `long_only` (s ← max(s, 0)). Buy-and-hold ignores it.
- **D2. Delay and positions.** w_t = s_{t−1} for t ≥ 1 and w_0 = 0: the signal of close t−1 is
  traded at close t. The position held over (t−1, t] is w_{t−1} and earns r_t = P_t/P_{t−1} − 1.
  τ_t = |w_{t−1} − w_{t−2}| (w_{−1} = 0) is the turnover traded at close t−1.
- **D3. Costs from equity at the trade, compounded.** E_t = E_{t−1}·(1 − c·τ_t)·(1 + w_{t−1}
  r_t), so 1 + R_t = (1 − c τ_t)(1 + g_t) with gross g_t = w_{t−1} r_t. c = cost_bps/10⁴,
  0 ≤ cost_bps ≤ 500 (so 1 − cτ ≥ 0.9 > 0). This supersedes the phase plan's additive sketch:
  it makes the benchmark's closed form exact and charges cost where it is paid.
- **D4. The evaluated span.** Periods t = f + 2 .. n − 1 (the first period a position decided by
  a defined signal can earn), m = n − f − 2 ≥ 30 periods or the request is refused with the
  numbers. E at the span start is 1. **The benchmark** is buy-and-hold over the same span:
  w = 1 from close f + 1, so its equity is (1 − c)·P_{n−1}/P_{f+1} (closed form, D6).
- **D5. Metrics** over the span (strategy and benchmark alike), q periods per year:
  total return E_end − 1; annualised return E_end^{q/m} − 1 (geometric); volatility sd(R)·√q
  (ddof = 1); Sharpe mean(R)/sd(R)·√q, risk-free rate 0, **None when sd(R) = 0** (labelled
  "√q annualisation assumes uncorrelated returns"); max drawdown max_t (1 − E_t/max_{s ≤ t} E_s);
  turnover Σ τ·q/m per year; exposure = share of periods with w ≠ 0; hit rate = share of
  periods with w ≠ 0 and R > 0 among those with w ≠ 0 (None without exposure); trades = number
  of periods with τ > 0; **break-even cost** c* = mean(g)/mean(τ(1 + g)) in bps, exact for
  mean(R) = 0 (so Sharpe = 0); "no trades" when Σ τ = 0; "loses before costs" when mean(g) ≤ 0.
  Point values only: intervals are 6.2's.
- **D6. Ruin.** If 1 + w_{t−1} r_t ≤ 0 (a short through a rise of 100 % or more in one period),
  equity is 0 from that period on, `ruined_at` names the date or row, metrics use the returns up
  to and including it, and a note says so. Long-only cannot ruin (prices > 0).
- **D7. Inputs.** As `ForecastRequest`: source, options, recipe, `column`, optional
  `time_column`, plus `strategy` (discriminated by `kind`, parameters per D1 with the bounds
  above, `fast < slow` checked), `direction`, `cost_bps` (finite, 0-500, default 10),
  `periods_per_year` (1-100,000 or null: then suggested from the median date spacing, 365.25 /
  median days rounded, with 252 for a median of 1 day and a five-day week detected by its
  weekday share ≥ 95 %; null without dates is refused). Prices must be > 0 (refused with the
  count and first row). Stored inputs: the forecast shape (hashes, options, column positions)
  plus the settings as sent.
- **D8. Per-run checks.** (i) truncation: at 5 cut points spread evenly over f + 1 .. n − 2,
  positions recomputed on P[: cut + 1] equal the full run's prefix (`np.array_equal`);
  (ii) cost identity per period: |(1 + R_t) − (1 − cτ_t)(1 + g_t)| ≤ 4ε(1 + |g_t|);
  (iii) benchmark equity against (1 − c)P_{n−1}/P_{f+1}, relative error ≤ 3m·ε (Higham's γ_m
  for m products, rounded up); (iv) span length m ≥ 30.
- **D9. Cost and limits.** Work units = n × (largest window + 1) × 6 (the full run plus five
  truncated ones), limit set from a timed worst case (n = 50,000, window 1000) so a request stays
  under 4 s on the cloud CPU; WorkBudget charged before running.
- **D10. Plot.** Every k-th period (5.2's rule, cap 2,000) of equity (strategy, benchmark),
  drawdown and position, plus every period where the position changes if the total stays under
  the cap (otherwise k-th only, stated). Metrics always use every period.
- **D11. Samples** (B7), drawn by `scripts/make_series_samples.py` with their own seeds after the
  existing three, which do not change: `momentum_prices` (1,000 days; log returns follow
  u_t = 0.15·u_{t−1} + e_t, e_t ~ N(0.0002, 0.01²)) and `mean_reverting_prices` (1,000 days;
  ln P_t − ln 100 = 0.97(ln P_{t−1} − ln 100) + e_t, e_t ~ N(0, 0.01²)). `SampleId` grows; the
  API contract is regenerated.

## Reference results (independent of the code)
1. **Hand example** (fractions, `fractions.Fraction`): P = 10, 11, 12, 11, 10, 11, 12;
   momentum L = 1, long_short, c = 1 %; positions, gross, net and equity by hand, and the same
   prices with **no delay** giving a different equity (the fixture pins the index convention).
2. **Break-even:** at c = c* computed by hand on the example, mean(R) = 0 exactly in fractions;
   and in floats the Sharpe at c* is within 1e-12 of 0.
3. **Benchmark** equity = (1 − c)P_{n−1}/P_{f+1} within 3mε, on random positive series.
4. **Truncation, exhaustive:** for every t on 3 random series (lengths 300) and the 5 bundled
   price samples, every strategy and direction: positions on P[: t + 1] equal the prefix,
   bit-exact. **A leaky fixture** (a centred moving average) must fail it.
5. **Constant prices:** no trade after the entry for every strategy (tie band and sd rule).
6. **Max drawdown** against the O(m²) definition on random equity paths (exact equality: both
   are max/min of the same floats).
7. **Sign symmetry:** long_short momentum on prices 1/P equals the negated positions on P
   (exact: comparisons flip).
8. **Annualisation:** with q = 1 the metrics equal per-period values; Sharpe scales by √q.

## Slices (test-first with `tdd`)
### Slice 1: engine core (risky: scientific core)
`quant/backtest/engine.py`: signals, positions, returns, equity, metrics, break-even, ruin.
**Acceptance:** `uv run pytest tests/quant/backtest/test_engine.py -q`; `uv run ruff check
--no-cache`; `uv run mypy`. Yes/no: the hand example in fractions, including no-delay ≠ delay?
truncation exhaustive and the leaky fixture fails? constant prices trade once at most?
break-even exact in fractions?
### Slice 2: samples, schemas, model, API, registry, golden run (risky: inputs, stored data)
D7-D11. **Acceptance:** `uv run pytest tests/quant/backtest tests/api/test_quant_backtest_api.py
-q`; `uv run pytest tests/api -q -k "backtest or every_model or golden or replay or samples"`;
`make api-types` then no diff. Yes/no: every 422 (prices ≤ 0, m < 30, fast ≥ slow, cost out of
range, no q without dates) tested? no names or values stored? replay identical? worst request
timed and under 4 s? existing sample files unchanged (git diff empty)?
### Slice 3: page (routine)
`/quant/backtest` with `BacktestLab` on the Phase 5 data hook: strategy form, metrics table
(strategy beside benchmark, labels), equity and drawdown charts, position strip, break-even
line, checks and notes. **Acceptance:** `npx vitest run src/components/BacktestLab.test.tsx`,
`npm run -s typecheck`, `npx eslint src e2e`, `npx prettier --check src e2e`, Playwright
`e2e/quant-backtest.spec.ts`. Yes/no: benchmark always shown? "assumes uncorrelated returns"
shown by the Sharpe? delay and cost conventions stated on the page?
### Slice 4: docs (routine)
Quant guide part for 6.1 (intuition first: a backtest replays decisions in time order; the
hand example; why the delay; costs and the break-even; drawdown; what one backtest cannot tell
you, leading to 6.2), `SCIENTIFIC_VALIDATION.md`, `ARCHITECTURE.md`, `ROADMAP.md` (6.1 ✅),
`README.md`, brief 6.1. **Acceptance:** `python3 scripts/check_excerpts.py`, `python3
scripts/doc_index.py --check`; full check in GitHub CI.

## Review changes (2026-12-11, supersede the text above where they differ)
- **Scaling (numerics must-fix).** Signals work on P·2^k with 2^k = `pow2_scale(P)` (exact, so
  signs and comparisons are unchanged and truncation stays bit-exact even though the factor of
  P[: cut + 1] may differ: comparisons are scale-free). Without it a constant 1.7e308 gave NaN
  means, ~1e200 overflowed the squares in sd, ~1e-170 underflowed sd to 0 (measured in review).
- **Memory.** Window statistics are computed in row chunks of 4,096 windows (each window still
  one reduction, so bit-exact); a (49,001 × 1000) temporary cost +373 MB when unchunked.
  Measured time for a full n = 50,000, w = 1000 mean-reversion run: about 0.21 s.
- **Growth factors.** a_t = P_t/P_{t−1} is computed as one division; 1 + g_t = 1 + w_{t−1}(a_t −
  1) for short or flat, and a_t itself for w = +1, so a long period carries one rounding.
  Benchmark bound: γ_{4m+3} = (4m + 3)ε/(1 − (4m + 3)ε) relative (measured worst 1.8mε).
- **Model-layer gate.** m ≥ 30 is checked in the model (request layer); the engine accepts any
  m ≥ 1, so the hand examples run.
- **Break-even reference** uses a second hand series with mean(g) > 0 (P = 10, 11, 12, 13, 12,
  13, 14, 15, momentum L = 1, long_only): c* by hand in fractions, mean(R) = 0 exactly at c*.
  In floats, at q = 1: |mean(R)| ≤ 4ε·max(1 + |g|) (each R_t = (1 + R_t) − 1 cancels, so its error is relative to 1, not to |R_t|; a first bound of 4m·ε·mean|R| failed at 6.7e-17 against 5.7e-18) (the Sharpe at c* is not tested against a fixed
  1e-12: √q and 1/sd amplify rounding, measured up to 1.9e-11). c* above 500 bps (the model's
  cost range) is shown as "above 500 bps", not as a number.
- **Drawdown** uses a running maximum that starts at E = 1 before the first span period, so the
  entry cost and a first loss count.
- **Sign symmetry** (reference 7) runs on series whose reciprocals are strictly ordered as the
  prices are (checked in the test), since fl(1/x) is only weakly monotone.
- **Samples** use business days (Monday-Friday dates), so the suggestion gives 252 periods a year;
  starting values u_0 = 0 and ln P_0 = ln 100. `tests/quant/test_samples.py` gets a test per new
  sample (lag-1 autocorrelation of log returns near 0.15 within 3/√n; the AR(1) coefficient of
  ln P near 0.97 within a stated bound), `samples/README.md` and `SAMPLES` in
  `quant/profiling/model.py` list them.
- **Self-check (ii)** is labelled a consistency check (it re-evaluates the engine's own
  formula); the independent evidence is the hand examples.
- **Acceptance, made executable (scope must-fix):**
  - Slice 1 tests in `tests/quant/backtest/test_engine.py`, one per reference: `test_hand_example_fractions`,
    `test_no_delay_differs`, `test_break_even_fractions`, `test_break_even_floats`,
    `test_benchmark_closed_form` (γ_{4m+3}), `test_truncation_exhaustive`,
    `test_leaky_fixture_fails`, `test_constant_prices_trade_once`, `test_drawdown_brute_force`
    (exact), `test_sign_symmetry`, `test_annualisation` (q = 1 equals per period; Sharpe × √q
    within 4ε), `test_ruin_hand_example` (a short through a doubling: `ruined_at` is that
    period, equity 0 after), `test_extreme_scales` (1e-170, 1e200, 1.7e308 constant), and the
    per-run checks each made to fail by a broken fixture.
  - Slice 2 adds `uv run ruff check --no-cache`, `uv run mypy`, `tests/quant/test_samples.py` and
    `tests/api/test_backtest_limits.py::test_worst_request_time` (n = 50,000, window 1000, under
    4 s, marked like the other limit tests); golden runs re-pinned with `uv run python -m
    tests.api.pin_golden_runs`; contract: `make api-types`, commit, rerun, `git diff
    --exit-code`.
  - Slice 3 also wires `frontend/src/lib/reference/compare.ts` (input and summary fields),
    `e2e/stored-fields.spec.ts` CASES, `src/lib/runs/pages.ts` and `pages.test.ts`, and links to
    `/quant/backtest` from `/quant/datasets` and the forecast page. Yes/no: a saved backtest run
    reopens on its page? compare shows its fields?
  - Slice 4: `python3 scripts/doc_index.py` (regenerate), then `--check`; every guide excerpt
    tagged `<!-- src: path:a-b -->`. Yes/no: the part opens with intuition? the hand example
    worked? checkpoints and exercises? validation entry labels proved/tested/observed?

## Forks for the author (recommended option taken)
1. Mean reversion without hysteresis (stateless) rather than enter/exit thresholds: simpler to
   reason about and to test; reverse in this plan before Slice 1.
2. Cost charged multiplicatively at the trade (D3) rather than the additive sketch.
