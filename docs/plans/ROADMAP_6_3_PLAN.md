# Roadmap 6.3-6.4 plan: overfitting dashboard and the deflated Sharpe ratio

Status: **plan, reviewed** (2026-12-11; 3 reviewers; must-fix applied in "Review changes" below, which supersedes the text above where they differ). Phase plan: `docs/plans/ROADMAP_6_PHASE_PLAN.md`
(1f, B1-B7); the 6.1 and 6.2 plans and their review and build changes apply (engine, index
conventions, `is_constant` rule, `WindowCache`, `select`, limits). One plan for both steps
because 6.4 lives in 6.3's model and response (phase plan B6) and they ship as one PR. Risky
(scientific core, statistics, inputs), so 3 reviewers before any build.

## Scope
**6.3:** `quant.backtest.overfit` (`POST /api/v1/quant/backtest/overfit`) and the page
`/quant/overfitting`: one rule's grid run on a holdout split, in-sample and out-of-sample Sharpe
heatmaps, N tried, degradation (the in-sample best's in-sample against out-of-sample Sharpe, the
rank correlation over all settings, the best's out-of-sample rank), the expected best Sharpe of N
independent useless settings, and a permutation null of the best in-sample Sharpe with its
p-value.
**6.4:** in the same response, the probabilistic Sharpe ratio (PSR) of the in-sample best and its
deflated Sharpe ratio (DSR) with N and the variance of the trial Sharpe ratios; a card on the page.
**Out:** walk-forward heatmaps (one value per setting needs one split), the probability of
backtest overfitting by combinatorial cross-validation (Bailey et al. 2017), an effective-N
estimate by clustering, block or sign-flip nulls, multiple-testing corrections for several rules
at once, a p-value for the rank correlation (settings are dependent, so the textbook one is wrong).

## Decisions
- **D1. Inputs.** The 6.2 request without walk-forward: dataset, column, optional date column,
  the same `GridSpec` (one rule, 1-20 values per parameter, at most 400 settings), a holdout
  `train_share` (0.5-0.9, default 0.7), direction, cost, periods per year, `null_reps` B and a
  seed. Momentum has one parameter, so its "heatmap" is one row (stated on the page); MA
  crossover is fast × slow with fast ≥ slow cells empty; mean reversion is window × entry.
- **D2. One split, reused machinery.** Signals once on the whole series (6.1 engine, shared
  `WindowCache`), the common span from `span_start`, the fold from 6.2's `holdout`. In-sample
  Sharpe per setting = 6.2's train Sharpe (per period, net of costs, `sharpe_or_none`); the
  in-sample best = 6.2's `select` (ties to the first, a constant or ruined setting never chosen
  unless all are). Out-of-sample Sharpe per setting: that setting's positions alone over the test
  periods by the 6.2 joined-path convention (enter flat at T₁ − 2, pay entry), so each cell is
  what that setting would have shown had it been chosen. Ruined paths give None.
- **D3. Degradation (all observed, no p-values).** For the in-sample best: in-sample and
  out-of-sample Sharpe (annualised by √q) and their difference. Over all settings with both
  values defined (at least 3, else None): Spearman's rank correlation of in-sample against
  out-of-sample Sharpe (average ranks for ties; `scipy.stats.spearmanr`), and the best's
  out-of-sample rank "k of N". The page says what each means: a negative correlation is the
  classic overfitting sign, but one series gives one draw.
- **D4. N and the expected maximum.** N = the number of settings in the grid (all valid ones,
  including any with a None Sharpe; stated). E[max of N standard normals] by quadrature
  ∫ x·N·φ(x)Φ(x)^{N−1} dx (`scipy.integrate.quad`, absolute error below 1e-10, labelled
  numerical), shown beside √(2 ln N) labelled asymptotic. The expected best in-sample Sharpe of N
  *independent* settings with true Sharpe 0 is that times the Sharpe's standard error at 0,
  1/√n (per period, Lo at SR = 0); labelled an **upper guide**: grid neighbours are correlated,
  so the grid's effective N is smaller.
- **D5. Permutation null.** Simple returns g₁..g_T of the prices up to the train end T (index
  T₀ − 1 of the in-sample window's last price; nothing later) are put in a random order, prices
  rebuilt as P*_t = P₀∏(1 + g*), and the **whole search** rerun on P* (signals, span, in-sample
  Sharpe of every setting, the best). B replications (100-2,000, default 500), one PCG64 stream
  from the seed (3.6 rule), one `permutation(T)` per replication in order. Observed statistic S =
  the best in-sample per-period Sharpe; null values S*_b (a replication where every Sharpe is
  None contributes −∞, counted). p = (1 + #{S*_b ≥ S})/(B + 1), labelled **Monte Carlo
  permutation p-value**: valid (P(p ≤ α) ≤ α) when the returns are exchangeable, e.g. i.i.d.;
  it tests timing skill beyond the shuffled returns, not profitability. No p if S is None. The
  null histogram and the observed value are returned (values, not bins).
- **D6. PSR (6.4).** Bailey and López de Prado (2012): PSR(SR*) = Φ((SR̂ − SR*)·√(n − 1) /
  √(1 − γ₃SR̂ + (γ₄ − 1)SR̂²/4)) with the per-period SR̂, sample skewness γ₃ and kurtosis γ₄ (not
  excess) of the in-sample best's n train returns, SR* = 0 shown. The denominator is
  ≥ (1 − γ₃SR̂/2)² ≥ 0 because γ₄ ≥ 1 + γ₃² for sample moments; at 0 (to `is_constant`-style
  rounding, 8ε) PSR is None with a note. Labelled asymptotic (i.i.d. returns).
- **D7. DSR (6.4).** Bailey and López de Prado (2014): DSR = PSR(SR₀) with SR₀ = √V·E[max_N Z],
  V the sample variance (ddof 1) of the in-sample per-period Sharpe ratios of the settings with a
  defined Sharpe, N from D4, E[max_N Z] by the D4 quadrature (the paper's approximation
  (1 − γ)Φ⁻¹(1 − 1/N) + γΦ⁻¹(1 − 1/(Ne)), γ Euler's constant, is shown beside it, labelled
  approximate). N = 1 gives SR₀ = 0, so DSR = PSR(0) exactly. Fewer than 2 defined Sharpes: V and
  DSR None unless N = 1. The page states what DSR is (the probability that the best's true
  Sharpe beats the best you would expect from N useless tries) and what it is not (a p-value;
  correlated trials make it conservative).
- **D8. Per-run checks.** `selection_in_sample_only` (6.2's truncation check on the one fold:
  cut at the train end, same best and same in-sample Sharpe column, exact identity);
  `null_in_sample_only` (rerun the first min(B, 10) null replications on the series cut at the
  train end with the same seed: identical values, exact identity); `best_is_heatmap_max` (the
  selected cell holds the largest in-sample Sharpe, exact); `null_seeded` (informational: B,
  seed).
- **D9. Work and limits.** Signals as 6.2: n × Σ(distinct window + 1) × 2 (one truncation
  rerun) ≤ 300,300,000; ranking settings × (n + T) ≤ 200,000,000; null B × (T × Σ(distinct
  window + 1) + settings × T) × (1 + 10/B) ≤ a limit timed so the worst accepted request stays
  under 4 s; charged before running, with advice (fewer replications, a shorter series, fewer
  settings).
- **D10. Stored inputs** follow 6.2 (dataset and recipe hashes, column positions, settings as
  sent, seed); the summary holds N, the best setting, its in- and out-of-sample Sharpe, the rank
  correlation, p, PSR and DSR, compared within 1e-9 (p exactly: seeded counts).

## Reference results (independent of the code)
1. **E[max of N standard normals]:** closed forms N = 1 (0), 2 (1/√π), 3 (3/(2√π)) to 1e-12;
   N = 4, 5, 10, 100 against Harter's (1961) table (1.029375, 1.162964, 1.538753, 2.507594) to
   its 6 decimals; a seeded 200,000-replication Monte Carlo at N = 20 within 4 standard errors.
2. **Expected best Sharpe on noise:** for N independent i.i.d. normal series with true Sharpe 0
   (n = 250, N = 10 and 50, R = 20,000), the mean of the best per-period Sharpe estimate matches
   E[max_N Z]/√n within 4 Monte Carlo standard errors plus a finite-n allowance 3/n relative.
3. **Spearman by hand:** 5-point examples with and without ties (hand ranks), +1 and −1 cases.
4. **Permutation size:** R = 400 seeded i.i.d. normal price series (n = 300, a 3 × 3 MA grid,
   B = 99): the share with p ≤ 0.05 is at most 0.05 + 3.09·√(0.05·0.95/400) (one-sided binomial,
   false-alarm 0.001). Labelled: valid by exchangeability, this is a check of the code.
5. **Planted edge:** returns with AR(1) φ = 0.15 (n = 1,000, a momentum grid, B = 99, R = 100,
   seeded): detection at p ≤ 0.05 in at least the rate measured at review time minus a two-sided
   binomial allowance (the rate is stated in the validation table as observed).
6. **PSR published example:** Bailey and López de Prado (2014), §4 (annual SR 2.5, 1,250 daily
   periods, N = 100, annual V = 0.5, skew −3, kurtosis 10, their approximation for E[max]):
   DSR = 0.9004 to 4 decimals. Hand algebra: γ₃ = 0, γ₄ = 3 makes the PSR denominator Lo's
   1 + SR̂²/2 (exact).
7. **PSR calibration:** i.i.d. normal returns with true per-period Sharpe 0.1, n = 500, R = 20,000
   seeded: the share with PSR(0.1) > 0.95 is 5 % within the two-sided 99.9 % binomial band widened
   by 0.5 % for the finite-n gap (so an always-0 or always-1 PSR fails).
8. **DSR false-positive rate (corrects the phase plan's "about α").** DSR deflates by the
   *expected* maximum, not a quantile of it, so on N independent noise trials with known Sharpe
   variance P(DSR > 1 − α) = 1 − Φ(E[max_N Z] + z₁₋α)^N, far below α for N > 1 (N = 10: 0.0072;
   N = 100: 0.0016). Tests: N = 1 gives α = 0.05 within its binomial band; N = 10 matches that
   formula within its binomial band plus a stated allowance for V and the moments being
   estimated (R = 20,000, n = 500). The validation table and Part 18 say DSR is conservative.
9. **No future:** truncation at the train end leaves the best, the in-sample Sharpe column and the
   null values identical (also a per-run check).

## Slices (test-first with `tdd`)
### Slice 1: statistics core (risky: statistics)
`quant/backtest/overfit.py`: `expected_max_normal`, `expected_max_approx`, `spearman`,
`psr`, `dsr`, `permutation_null` (takes the prices up to T and a search function).
**Acceptance:** `uv run pytest tests/quant/backtest/test_overfit.py -q`; `uv run ruff check
--no-cache`; `uv run mypy`. Yes/no: references 1-4 and 6-8 pass?
### Slice 2: the search, model, schemas, API, registry, golden runs (risky: core, inputs, stored data)
`overfit_model.py`; D1-D3, D8-D10; reference 5 and 9. **Acceptance:** `uv run pytest
tests/quant/backtest tests/api/test_quant_backtest_overfit_api.py tests/api/test_backtest_limits.py
-q`; `uv run pytest tests/api -q -k "backtest or every_model or golden or replay or registry"`;
`git diff tests/api/golden_runs.json` shows one added entry; `make api-types`, rerun,
`git diff --exit-code`. Yes/no: every 422 tested? no names stored? replay identical? worst
requests timed under 4 s?
### Slice 3: page `/quant/overfitting` (routine)
`OverfitLab.tsx` with the Phase 5 data hook: inputs; the two heatmaps on one diverging colour
scale centred on 0 (Plotly heatmap as `CorrelationLab`), the best cell marked; N, the expected
best on noise (labelled upper guide), degradation cards; the null histogram with the observed
line and p (labelled); the PSR/DSR card with SR₀, V, N and both E[max] values (labelled). Nav
(`pages.ts`), `compare.ts`, `tables.ts`, stored-fields e2e, a new `e2e/quant-overfitting.spec.ts`.
**Acceptance:** `npx vitest run`, typecheck, eslint, prettier, Playwright on the two specs.
Yes/no: both heatmaps on one scale? every number labelled by how it was obtained?
### Slice 4: docs (routine)
Guide Part 18 (intuition: try enough settings and one will look brilliant; the best of N coin
tosses; shuffling as a null; PSR and DSR; what out-of-sample decay looks like), validation
entries, architecture, README, roadmap (6.3 ✅, 6.4 ✅), briefs 6.3 and 6.4. **Acceptance:**
`check_excerpts.py`, `doc_index.py` then `--check`.

## Forks for the author (recommended option taken)
1. Heatmaps on a holdout split only (one value per setting); walk-forward stays in 6.2.
2. Permutation null (exact under exchangeability) rather than a block-bootstrap null.
3. DSR's E[max] by numerical quadrature, with the paper's approximation shown beside it.
4. Reference 8 corrects the phase plan's 6.4 acceptance ("false-positive rate about α"): that
   claim is false for N > 1, so the test uses the exact rate instead; the phase plan row is amended.

## Review changes (2026-12-11, supersede the text above where they differ)
- **Indices (D2, D5).** With 6.2's `Fold`: the prefix is `prices[:fold.train_end]`; its returns
  g₁..g_{train_end−1}; each replication draws `permutation(train_end − 1)`; P*₀ = prices[0]; the
  test periods start at `fold.test_start` (= `train_end`). The observed S is computed on the same
  rebuild P₀∏(1 + g) in the original order, so S and every S* come from one code path. A rebuilt
  price that is not finite raises the existing `overflow_error` (422). Each replication uses a
  fresh `WindowCache`. The model-level null takes the full series and the fold, so the per-run
  check `null_in_sample_only` (first min(B, 10) replications on the series cut at `train_end`)
  can fail.
- **Null values in the response.** Strict schemas refuse −∞: the null values hold the finite
  replications only, and a count `null_undefined` holds the all-None ones (counted as below S).
  "p exact on replay" is kept (same machine code path); a value within rounding of S is noted as
  the one way another machine could differ.
- **Wording.** A rejection means "the search exploits the order of the returns" (trends, mean
  reversion, or volatility clustering), not "timing skill" or profitability. PSR and DSR: "how
  confidently the measured Sharpe clears the benchmark SR* (or SR₀), asymptotic, i.i.d.
  returns; 0.95 is the usual bar; not a p-value and not the probability of profit". The page
  says why the permutation p (reruns the whole search, so it accounts for correlated settings)
  and DSR (deflates by an independent-trials expectation, so it is conservative) can disagree.
- **Labels and units.** E[max_N Z] is **numerical** (quadrature, error below 1e-10), never
  "exact"; the expected best Sharpe on noise is an **asymptotic guide** (null of true Sharpe 0;
  costs make a useless setting's true Sharpe negative, another reason it is an upper guide). The
  heatmaps, the expected best and SR₀ are shown annualised (× √q, q stated); PSR/DSR are computed
  per period. In-sample Sharpe uses 6.2's train convention (no entry cost), out-of-sample the
  joined-path convention (flat at `test_start − 2`, pays entry); the page says so. √(2 ln N) only
  in the guide; the card shows the quadrature and the paper's approximation (None at N = 1,
  where Φ⁻¹(0) = −∞; SR₀ = 0 is special-cased at N = 1).
- **N and V.** N counts every setting in the grid; V (ddof 1) uses only defined Sharpes, since an
  undefined Sharpe has no value to vary. `dsr` takes V as an argument. If every Sharpe is None:
  ρ, p, PSR and DSR are None (tested), although `select` still names setting 0.
- **Moments.** Biased sample moments (as `uncertainty.moments`), which make γ₄ ≥ 1 + γ₃².
- **Warnings are errors in pytest.** Spearman: rank with `scipy.stats.rankdata`, Pearson of the
  ranks by hand, None when either rank column is constant (tested). `quad` over [−12, 12] with its
  error estimate checked below 1e-10.
- **Reference 2** allowance justified: the Sharpe estimate's SD exceeds 1/√n by about 1/n
  relative ((n − 1)/(n − 3) variance factor); 3/n is three times that (measured bias 0.7 % at
  n = 250 against 1.2 %).
- **Reference 4** uses the exact binomial quantile `binom.ppf(0.999, 400, 0.05)/400`; plus a case
  with tied settings.
- **Reference 5 is a regression guard, not a reference.** Moved off the reference list; the
  validation table labels the detection rate **observed**. The independent power claim is
  replaced by a floor from a separate plain-numpy simulation of the same AR(1) and lookback
  rule, written in the test (not the model code).
- **Reference 6 ("DSR published example")** pins the paper's conventions: q = 250, √(n − 1), the
  paper's E[max] approximation, kurtosis 10 (not excess), V per period = V_annual/q: 0.9004
  (0.900397). The test also shows q = 252 gives 0.8997, so conventions are told apart.
- **Reference 8** with the **known** V = 1/n: N = 10 matches 1 − Φ(E[max] + z)^N within its
  two-sided 99.9 % binomial band; N = 1 gives 5 % within the band widened by 0.5 % (as ref. 7).
  With V estimated from the trials the rate is far lower (reviewer's simulation 0.00035 at
  N = 10): reported as observed, one-sided (≤ α). The phase plan's 6.4 row is amended.
- **Cost (D9), measured.** The search costs about 46 µs per setting per replication at short n
  (call overhead), so the null is charged B × (T·Σ(w + 1) + settings·(T + c₀)) × (1 + 10/B) with
  c₀ timed (about 10,000); ranking is charged settings × 2n. Limits are timed so the worst
  accepted request, all limits together, stays under 4 s; default B = 200 (range 100-2,000) if
  a 2,500-price, 400-setting request does not fit at 500. A worst case with a short series,
  400 settings and B = 2,000 is timed.
- **Page.** A settings table under the heatmaps (setting, in- and out-of-sample Sharpe, both
  ranks; feeds `tables.ts`); symmetric colour limits ±max|value| over both maps, centre 0, RdBu;
  "invalid pair" (fast ≥ slow) and "undefined Sharpe" cells told apart in hover text and with a
  "—" mark; the best cell marked by a symbol, not colour alone. Momentum: in- and out-of-sample
  Sharpe as two lines against the lookback instead of a one-row heatmap. An in- vs
  out-of-sample scatter (one dot per setting) shows the rank correlation.
- **Summary keys (D10)** each with exactly one fnmatch rule: `settings`, `best*`, `null_reps`,
  `seed`, `train_share` exact; Sharpe values, `rank_correlation`, `psr`, `dsr` within 1e-9 (None
  compares by equality); `p_value` exact.
- **Acceptance cwd.** Backend commands run in `backend/` (`uv run pytest …`, golden pin by
  `PYTHONPATH=. uv run python /tmp/pin_bt.py quant.backtest.overfit` before `git diff
  tests/api/golden_runs.json`); `make api-types` from the repository root.
- **Part 18 order.** An experiment first (N coin-toss "strategies"), reading the heatmaps and
  decay, shuffling as a null, E[max] and its √(2 ln N) growth, PSR and DSR, then "what this
  cannot tell you" (one series is one draw, effective N, exchangeability); checkpoints and
  exercises; about 250 lines.
- **Build changes, slice 1 (2026-12-11).** Reference 4 runs on a 2 × 2 MA grid (fast 3, 8;
  slow 20, 60) and a 200-series tied-settings case, not 3 × 3: the 3 × 3 version took 32 s in
  CI terms; the size claim does not depend on the grid. `spearman` and `psr` refuse non-finite
  inputs; V = 0 gives SR₀ = 0 (identical trials are one trial).
- **Build changes, slice 2 (2026-12-11, after its review).** The null's cost is charged per
  rule type, fitted from timed runs (units of about 1 ns): each distinct window costs
  T × (weight × (w + 1) + fixed) with weight/fixed 2/20 (MA crossover), 0/0 (momentum: no window
  statistics), 5/110 (mean reversion); each setting 35 T + 50,000; limit 3,000,000,000 × (B +
  10 checked shuffles). Five worst cases, one per cost shape, run in 1.7-3.0 s. A 400-setting
  grid fits only with B = 100 on a short series (stated on the page). Ranking is not charged
  (at most 40M values). `best_is_heatmap_max` is dropped (it repeated `select`'s own argmax).
  The out-of-sample column has an independent plain-NumPy reference.
