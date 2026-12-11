# Roadmap 6.2 plan: out-of-sample validation and metrics with uncertainty

Status: **plan, reviewed** (2026-12-11; 3 reviewers; must-fix applied in "Review changes" below, which supersedes the text above where they differ). Phase plan: `docs/plans/ROADMAP_6_PHASE_PLAN.md`
(B1-B7); 6.1 plan and its review changes apply (engine, conventions, scaling, samples). Risky
(scientific core, statistics, inputs), so 3 reviewers before any build.

## Scope
Roadmap 6.2: a holdout split and walk-forward parameter choice over a grid, joined out-of-sample
metrics, Sharpe intervals (asymptotic and stationary bootstrap) and bootstrap intervals for the
mean return and drawdown, and a seeded coverage simulation; `quant.backtest.walk_forward`
(`POST /api/v1/quant/backtest/walk-forward`) and `quant.backtest.walk_forward.coverage`
(`POST /api/v1/quant/backtest/walk-forward/coverage`); two sections added to `/quant/backtest`.
**Out:** heatmaps, degradation across the grid, nulls (6.3); the deflated Sharpe ratio (6.4).

## Decisions
- **D1. Grid.** The request names one rule kind (not buy-and-hold) and a list of values for each
  of its parameters (1-20 values each, sorted and de-duplicated; MA crossover keeps only pairs
  with fast < slow); at most 400 configurations, at least 1. Grid order is the lexicographic
  order of the parameter tuples, and ties in selection go to the first in that order (stated).
- **D2. Signals once, causally.** Each configuration's positions are computed once on the whole
  series by the 6.1 engine (causal by construction and by test), so restricting them to a window
  never uses later prices. The common span starts at f_max + 2 (f_max over the grid), the same
  for every configuration and the benchmark, so all are compared on the same periods.
- **D3. Folds.** Over the common span of M periods: *holdout*: train the first ⌊ρM⌋ periods
  (ρ = 0.5-0.9, default 0.7), test the rest; *walk-forward*: train windows of L_train periods,
  test windows of L_test, stepping by L_test, either *rolling* (the last L_train periods) or
  *anchored* (everything since the span start); the last test window is cut at the series end.
  Each window ≥ 20 periods; at most 100 folds. One walk-forward fold equals the holdout with the
  same train length (an invariant test).
- **D4. Selection.** In each fold, the in-sample Sharpe ratio (per period, net of costs, on that
  fold's train periods only) of every configuration; the best is chosen; a configuration whose
  train returns have SD 0 is never chosen unless all have (then the first). Only the chosen
  configuration's positions are used in the test window.
- **D5. The joined out-of-sample path.** Positions w^OOS_t = w^{chosen(i)}_t for t in test window
  i; equity, costs and metrics by the 6.1 `_evaluate` on these joined positions, so a switch of
  configuration at a fold boundary is charged like any trade. The benchmark is buy-and-hold over
  the same test periods. Also reported: each fold's chosen configuration, its in-sample Sharpe
  and its out-of-sample Sharpe (the start of 6.3's degradation story).
- **D6. Sharpe standard errors** (per period, then × √q; labelled asymptotic, i.i.d.):
  Lo (2002): SE = √((1 + SR²/2)/n); Mertens (2002): SE = √((1 + SR²/2 − γ₃SR + (γ₄ − 3)SR²/4)/n)
  with sample skewness γ₃ and kurtosis γ₄ (not excess). Interval SR ± z·SE. Both assume
  independent returns; the page says so.
- **D7. Stationary bootstrap** (Politis and Romano 1994): resample blocks with geometric lengths of
  mean b, wrapping round the end; b = ⌈n^{1/3}⌉ by default (a stated rule of thumb, not the
  Politis-White automatic choice), 1 ≤ b ≤ n/4 if given; B = 200-5,000 replications (default
  1,000), seed by the 3.6 rule. Percentile intervals (labelled approximate) for the Sharpe ratio,
  the mean period return (annualised as mean·q) and the maximum drawdown of the resampled path.
  Draws come from one PCG64 stream in a stated order so a seed reproduces them.
- **D8. Coverage simulation** `quant.backtest.sharpe_coverage` (seeded, no dataset): scenarios
  *iid_normal*, *iid_t5* (Student-t, 5 df, scaled to SD σ) and *ar1* (returns with
  autocorrelation φ = 0.3); true per-period Sharpe SR₀ given (−0.2 to 0.5), n = 50-2,000,
  replications 100-5,000, bootstrap B 100-1,000; rows: Lo, Mertens, bootstrap; each counts how
  often its 95 % interval contains SR₀ (for the AR(1), SR₀ = μ/σ_stationary). Exact targets do not
  exist: every row is labelled **asymptotic** (Lo, Mertens) or **approximate** (bootstrap), and
  the measured coverage **observed**; the test bounds are about the large-n limit only (D10).
- **D9. Per-run checks.** `selection_no_future` (perturbing every price after each fold's train
  end leaves its choice unchanged: run at up to 3 folds, exact identity); `oos_positions_match`
  (the joined positions in each test window equal the chosen configuration's, exact identity);
  `bootstrap_seeded` (informational: B, b, seed).
- **D10. Work and limits.** Work units = n × (largest window + 1) × configurations (signals) +
  B × n × 3 (bootstrap); limit set from a timed worst case to stay under 4 s; charged before
  running. Coverage: replications × n × (1 + B/50) units, its own limit.
- **D11. Stored inputs** follow 6.1 plus the grid, fold settings, B, b and seed; the summary holds
  counts, the chosen configurations, and OOS total return and Sharpe (compared within 1e-9; the
  bootstrap ends exactly, seeded).

## Reference results (independent of the code)
1. **Lo's SE** against a 200,000-replication Monte Carlo of the per-period Sharpe estimate under
   i.i.d. normal returns (n = 50, 250; SR₀ = 0, 0.1): within the Monte Carlo error 1/√(2R) of the
   SD plus a stated finite-n allowance, both computed in the test.
2. **Mertens' SE** equals Lo's when γ₃ = 0 and γ₄ = 3 (exact algebra) and matches a Monte Carlo for
   Student-t returns within the same kind of bound.
3. **Bootstrap:** with mean block length b = 1 the stationary bootstrap's draws are i.i.d.
   uniform indices (distributional check: chi-square on index counts at a stated false-alarm
   rate); block lengths are geometric with mean b (sample mean within 4 standard errors);
   wrap-round holds; the same seed gives the same draws.
4. **Folds by hand** for small M (holdout, rolling, anchored, the cut last window).
5. **Selection by hand:** a 3-configuration grid on a hand series where the best in-sample
   configuration is known; ties go to the first.
6. **No future in selection:** perturbing prices after a train end changes no earlier choice.
7. **One fold = holdout:** identical OOS positions and metrics.
8. **Coverage, large n:** at n = 2,000 under i.i.d. normal returns, Lo's interval coverage is within
   a binomial 99.9 % band of 95 % ± a stated asymptotic allowance (0.5 %); smaller n and the AR(1)
   are observed only.

## Slices (test-first with `tdd`)
### Slice 1: statistics core (risky: statistics)
`quant/backtest/uncertainty.py`: Lo and Mertens SEs, the stationary bootstrap and its intervals.
**Acceptance:** `uv run pytest tests/quant/backtest/test_uncertainty.py -q`; `uv run ruff check
--no-cache`; `uv run mypy`. Yes/no: Lo SE within its Monte Carlo bound? Mertens = Lo at normal
moments? b = 1 draws i.i.d. (chi-square)? geometric block mean? seed reproduces?
### Slice 2: folds, selection and the joined path (risky: scientific core)
`quant/backtest/walk_forward.py`. **Acceptance:** `uv run pytest
tests/quant/backtest/test_walk_forward.py -q`, ruff, mypy. Yes/no: folds by hand? selection by
hand with ties? perturbation leaves choices unchanged? one fold = holdout? boundary switch charged?
### Slice 3: models, schemas, API, registry, golden runs, coverage (risky: inputs, stored data)
D8-D11. **Acceptance:** `uv run pytest tests/quant/backtest tests/api/test_quant_backtest_wf_api.py
tests/api/test_backtest_limits.py -q`; `uv run pytest tests/api -q -k "backtest or every_model or
golden or replay"`; golden re-pinned for the two new models only; `make api-types`, commit, rerun,
`git diff --exit-code`. Yes/no: every 422 tested? no names stored? replay identical? worst
requests timed under 4 s? coverage at n = 2,000 inside its band?
### Slice 4: page sections (routine)
On `/quant/backtest`: "Out of sample" (grid inputs, holdout or walk-forward, the folds table with
in- and out-of-sample Sharpe, the joined equity beside buy-and-hold, intervals with labels) and
"How sure is a Sharpe ratio?" (the coverage table). compare.ts, pages.ts, export tables,
stored-fields e2e for both models. **Acceptance:** `npx vitest run`, typecheck, eslint, prettier,
Playwright `e2e/quant-backtest.spec.ts e2e/stored-fields.spec.ts`. Yes/no: in-sample and
out-of-sample shown side by side? every interval labelled? coverage labelled observed?
### Slice 5: docs (routine)
Guide Part 17 (intuition: a backtest that chose its settings on the same data grades its own
exam; holdout and walk-forward; why a Sharpe ratio has a standard error; blocks keep the order the
bootstrap would destroy; coverage), validation entries, architecture, README, roadmap (6.2 ✅),
brief 6.2. **Acceptance:** `check_excerpts.py`, `doc_index.py` then `--check`.

## Review changes (2026-12-11, supersede the text above where they differ)
- **Index convention at fold boundaries (D5, two must-fix).** For test window i covering periods
  t ∈ [Tᵢ, Uᵢ), the joined positions are w^OOS_{t−1} = w^{cᵢ}_{t−1}: position indices Tᵢ − 1 ..
  Uᵢ − 2 take the chosen configuration's positions, so the first test period is earned by the
  new choice. The joined path is evaluated by 6.1's `_evaluate` with f = T₁ − 2 and
  w^OOS_{T₁−2} = 0: the out-of-sample path starts flat and pays its entry cost in its first
  period, and a change of choice at a boundary is charged like any trade. The benchmark is
  `benchmark(prices, T₁ − 2, c)`: long from index T₁ − 1, the same entry convention. A hand test
  pins all three.
- **Large-n limits per row (D8, must-fix).** Lo on i.i.d. normal returns → 95 %; Mertens on any
  i.i.d. returns with finite fourth moment → 95 %; Lo on Student-t or AR(1) returns → **not** 95 %
  (AR(1), φ = 0.3: the variance ratio is about (1 + φ)/(1 − φ) ≈ 1.86, so about 85 %); Mertens on
  AR(1) → not 95 %; stationary bootstrap → 95 % only as b grows with n (approximate). The page
  and the validation table state each limit; measured coverage is labelled observed. The
  Student-t scenario uses 5 degrees of freedom (population kurtosis 9, used as the reference;
  sample kurtosis has infinite variance there). The AR(1) starts from its stationary
  distribution (σ_ε = σ√(1 − φ²)).
- **Drawdown (phase plan 1d, descoped on 2026-12-11).** A maximum drawdown has no single true
  value to cover, and the bootstrap of a path maximum has no consistency result, so it gets no
  coverage row; its bootstrap interval is labelled **illustrative, no coverage evidence**. The
  phase plan's paragraph 1d is amended to say so.
- **Reference 1 (must-fix):** the exact SD of the per-period Sharpe estimate under i.i.d. normal
  returns comes from the noncentral t: √n·SR̂ ~ t′_{n−1}(√n·SR₀), variance by `scipy.stats.nct`
  (an independent implementation); Lo's SE must agree within relative 3/n (n = 50, 250, 1,000;
  SR₀ = 0, 0.1); for SR₀ = 0 also the closed form √((n − 1)/((n − 3)n)). Mertens' SE equals Lo's
  at γ₃ = 0, γ₄ = 3 exactly, and with the population moments of t₅ matches a chunked
  100,000-replication Monte Carlo within relative 4/√(2R) + 3/n.
- **Reference 3:** chi-square on index counts at α = 0.001 (seeded); block-length mean without the
  final, cut block, within 4 standard errors; references 3 and 7 are labelled invariants of the
  code path, not independent results.
- **Reference 8 (must-fix):** Lo only (no bootstrap in CI), i.i.d. normal, n = 2,000,
  R = 5,000, SR₀ ∈ {0, 0.2}, seed fixed: coverage within the 99.9 % binomial band of 95 %
  (±1.0 %) widened by 0.5 % for the finite-n gap (measured in review: 95.1 %, 94.75 %).
- **Cost (must-fix).** Window statistics are computed once per distinct window length over the
  grid (a cache passed to the 6.1 engine), so signals cost n × Σ(distinct window + 1); with the
  3 perturbation reruns of `selection_no_future` the charge is that × 4, against 6.1's limit of
  300,300,000. Positions are kept as int8 per configuration; returns are looped per
  configuration so only a configurations × folds table of Sharpe ratios is stored. Bootstrap:
  B × n ≤ 50,000,000 (B ≤ 1,000 at n = 50,000), indices drawn vectorised in chunks (a uniform
  start and a "new block" Bernoulli(1/b) at each position, from one PCG64 stream in a stated
  order, so b = 1 is exactly i.i.d.). Coverage: replications × n ≤ 20,000,000 for Lo and
  Mertens, and replications × B × n ≤ 100,000,000 when the bootstrap row is asked for.
- **Constant returns.** A Sharpe ratio, its SEs and the moments are None when the returns are
  constant by `is_constant`'s rule (8ε·max|r|), also in 6.1's metrics (which used SD > 0 exactly).
  Bootstrap resamples with constant returns are left out and counted; with more than 1 % of
  them, no interval is given and a note says why.
- **Naming and Acceptance details.** The coverage model is `quant.backtest.walk_forward.coverage`
  (Phase 5's `<model>.coverage` convention). Slice 3 adds two `CASES` entries in
  `tests/api/test_registry.py`; its golden yes/no is "`git diff tests/api/golden_runs.json`
  shows only the two added entries". Slice 4 names `src/lib/reference/compare.ts` (input and
  summary fields), `src/lib/runs/pages.ts`, `src/lib/export/tables.ts`. The per-fold in- and
  out-of-sample Sharpe table stays a table: no statistic across configurations (that is 6.3).

- **Build changes (2026-12-11, after the slice reviews).** D9's leak check cuts the series at
  each checked train end instead of perturbing later prices (cheaper, and it also catches a leak
  through an order-free statistic). Limits re-timed so the worst accepted request stays under
  4 s: signals 300,300,000 as planned; a new ranking limit, settings × (n + Σ train lengths) ≤
  200,000,000; walk-forward bootstrap B × m ≤ 10,000,000 (planned 50,000,000); coverage
  replications × B × n ≤ 50,000,000 (planned 100,000,000). A ruined out-of-sample path gets no
  standard error or interval. The coverage rows state each large-n limit by the delta method,
  as a function of SR₀ (Lo on t₅ is 95 % at SR₀ = 0).

## Forks for the author (recommended option taken)
1. Selection by in-sample Sharpe only (not a choice of metric): one rule, easy to reason about.
2. Block length by n^{1/3} (stated rule) rather than Politis-White automatic selection.
