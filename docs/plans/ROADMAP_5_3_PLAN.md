# Roadmap 5.3 plan: correlation with confidence intervals (`quant.stats.correlation`)

Status: **plan, reviewed** (2026-12-10; 3 fresh reviewers: statistics, numerics and inputs, scope and teaching; every must-fix and should-fix applied). Phase plan row 5.3; capability map
"Statistics, Core: correlation with confidence intervals". Touches the scientific core, so 3
fresh reviewers (statistics, numerics and inputs, scope) before any build. At every fork the
recommended option is taken and listed at the end.

## Scope
**In:** Pearson and Spearman correlation matrices for 2-8 numeric columns of the 5.1 cleaned
table, with, per pair, the count used, the coefficient, a confidence interval, a p-value for
"no correlation", and every label saying what each number assumes; a **coverage simulation**
that draws samples from a model with a known correlation and counts how often each interval
contains it. **Out:** partial correlation, multiple-testing corrections beyond a stated warning,
Kendall's τ, robust correlation (later, if asked); the Track A Q2 module.

## Before deciding
- **Notation:** ρ is the true (population) correlation; r the sample Pearson coefficient; r_s
  the sample Spearman coefficient (IB notation); ρ_s Spearman's population value.
- **Rows are assumed independent.** Every p-value and interval assumes it; data in time order
  (5.2) usually breaks it and makes both too optimistic. Stated in every label, with a page note
  pointing to 5.5.
- **Pairwise, not listwise.** Each pair uses the rows where both values are valid (pairwise
  complete), so n differs between pairs and is shown in every cell. The means, the centring and
  Spearman's ranks are all recomputed on that pair's rows, never taken from the whole column. Listwise deletion would throw
  away rows unnecessarily; the cost of pairwise (a matrix that need not be positive
  semi-definite) is irrelevant here because no later step inverts it. Stated.
- **Pearson r** = Σ(x − x̄)(y − ȳ) / √(Σ(x − x̄)² Σ(y − ȳ)²). Evaluation: each column of the
  pair scaled by a power of two (exponent capped as in 5.2, so subnormals and values near
  1.8e308 work), centred twice (corrected two-pass), sums by `math.fsum` over `tolist()`, then
  r = Sxy / (√Sxx · √Syy). Cauchy-Schwarz holds exactly for the centred doubles, so |r| can
  exceed 1 only through the rounding of the products, the two square roots and the division:
  about 3ε, so |r| − 1 ≤ 4ε is clipped (counted and shown), and a larger excess fails a per-run
  check (the value is still clipped so nothing non-finite is returned). A value at ±1 goes
  through the |r| = 1 path below. Null with n < 3 or a constant column in that pair.
- **Spearman ρ** = Pearson r of the ranks, ties given their average rank (the standard
  definition, so tied data are handled exactly and stated).
- **Pearson p-value:** t = r √((n − 2)/((1 − r)(1 + r))) on n − 2 degrees of freedom (the
  factored form avoids cancellation near |r| = 1). Labelled **"exact if the data are bivariate
  normal (not checked) and rows independent"** (also exact when x and y are independent and one
  is normal); otherwise approximate. A p-value that underflows is shown as "< 1e-300", never 0;
  at |r| = 1 it is null with the note "a perfect fit in the sample". Nothing non-finite reaches
  JSON.
- **Pearson interval:** Fisher's z, tanh(atanh r ± z₁₋α/₂ / √(n − 3)), n ≥ 4 (null for n < 4). **Approximate**
  even under bivariate normality (its exact coverage is computed in the tests by integrating the
  exact density of r and is close to, not equal to, nominal for small n). At |r| = 1 the
  interval is [r, r] with a note ("a perfect fit in the sample; the interval method breaks
  down"), never infinite.
- **Spearman p-value:** for n ≤ 9 with no ties, the **exact** permutation p (all n! orderings,
  at most 362,880); otherwise the t formula on the ranks, **approximate** (largest gap from the
  exact p measured at 0.0273 over all orderings at n = 7). **Spearman interval:** Fisher z with
  the Bonett-Wright (2000) variance (1 + r_s²/2)/(n − 3), n ≥ 4, labelled approximate; Bonett and
  Wright support it for |ρ_s| ≤ 0.9 and moderate n, stated. At |r_s| = 1 the interval is
  [r_s, r_s] with the same note as Pearson's.
- **Many pairs, many p-values.** With 8 columns there are 28 pairs; at α = 0.05 on average 1.4 will
  look "significant" by chance when nothing is correlated. The page says so beside the matrix;
  no correction is applied (a stated choice: corrections belong with a stated family of tests).
- **Correlation is not causation, and r measures only straight-line association** (Anscombe's
  quartet). The page shows the 5.2 scatter of a chosen pair beside its numbers.
- **Coverage simulation:** a separate model, because it takes no dataset and is seeded:
  `quant.stats.correlation.coverage`. Inputs: true ρ in (−1, 1), n in [4, 1,000], replications
  in [100, 20,000], confidence level (0.90, 0.95, 0.99), seed, and a scenario: (a) bivariate
  normal (every label's assumption holds), (b) heavy tails, a bivariate t with 3 degrees of freedom
  and the same correlation (assumption broken on purpose). Output: coverage of the Pearson and
  Spearman intervals with a binomial 99.9 % band around the nominal level, and for scenario (a)
  the **exact** Fisher z coverage (numerical integration), the number the simulation must match
  within the binomial band. Spearman's true value under the normal scenario is
  (6/π) asin(ρ/2) (Pearson 1907), so its coverage is counted against that, not against ρ.
  Scenario (b): Spearman's true value has no closed form, so only Pearson coverage (true ρ, which
  exists for 3 df: the t's correlation is the scale matrix's) is counted; observed, labelled.
  Under scenario (b) both coordinates share one χ²₃ draw W: (Z₁, Z₂)·√(3/W) with (Z₁, Z₂)
  bivariate normal, so the shape stays elliptical and the correlation is ρ (covariance
  ν/(ν − 2)·Σ). Its fourth moments are infinite, so Pearson's sampling variance does not settle
  down: the lesson, labelled observed. Spearman under (b) is not counted (no closed form).
  Under (a) Spearman's interval is not exact either; labelled. A sample with r_s = ±1 (probability
  about 8 % at n = 4, ρ = 0) gives the [r_s, r_s] interval and counts as a miss: stated.
  **Exact coverage** under (a): Hotelling's density
  f(r) = (n−2)Γ(n−1)(1−ρ²)^((n−1)/2)(1−r²)^((n−4)/2) / [√(2π)Γ(n−½)(1−ρr)^(n−3/2)]
  · ₂F₁(½, ½; n−½; (1+ρr)/2), built in log space (`gammaln`; Γ overflows from n ≈ 172), and
  coverage = F(tanh(ζ + c)) − F(tanh(ζ − c)) with ζ = atanh ρ, c = z/√(n − 3), F the integral of f.
  Inputs keep |ρ| ≤ 0.99 so the density is not a spike quadrature misses.
  **Bands:** exact binomial quantiles (`binom.ppf` at 0.0005 and 0.9995) around a coverage
  probability: on the page around the nominal level ("what a perfect method would give"); in the
  check around the exact coverage. Labelled which is which.
  **Work:** charged before the run with `WorkBudget` (replications × n ≤ 2 × 10⁷), draws and
  correlations processed in chunks of at most 10⁶ values per array (about 50 MB peak); the worst
  request must take under 10 s, measured and recorded in slice 2.

## Decisions
- **D1. Models** `quant.stats.correlation` v1.0.0, `POST /api/v1/quant/stats/correlation`
  (request = 5.2's: source, options, recipe, `columns` 2-8 numeric names or empty = the first
  8 numeric, plus `confidence`, a `Literal` of 0.90, 0.95, 0.99, default 0.95);
  `quant.stats.correlation.coverage` v1.0.0, `POST /api/v1/quant/stats/correlation/coverage`
  (strict ints: n in [4, 1,000], replications in [100, 20,000], seed in [0, 2⁵³ − 1] as nk3's
  `MAX_SEED`; ρ finite with |ρ| ≤ 0.99; confidence as above; scenario `normal` or `t3`).
  Worst data request (50,000 rows, 8 columns, 28 pairs) must take under 2 s, measured.
- **D2. Response** per pair (a < b, positions in `columns`): n, Pearson {r, interval, p,
  labels}, Spearman {ρ, interval, p, labels}, notes; per column its valid count; the confidence
  level; the many-pairs warning; assumptions; checks.
- **D3. Code:** `quant/stats/correlation.py` (pure: pearson, ranks, spearman, fisher_interval,
  t_pvalue), `quant/stats/coverage.py` (simulation, exact Fisher coverage by integration),
  schemas and models. SciPy for the t and normal quantiles and CDFs (already a dependency).
- **D4. Per-run checks:** no |r| beyond 1 + 4ε before clipping (clip count shown); each interval
  contains its estimate and lies in [−1, 1]; for coverage: counts ≤ replications, and in scenario
  (a) the Pearson coverage within the 99.9 % exact binomial band of the exact coverage, shown as
  an **informational** statistical check with the plain-words note "this comparison is expected
  to miss about 1 run in 1,000 even when everything is right", never a red failure.
- **D5. Stored data:** as 5.2: the file's and recipe's hashes, the options, the resolved column
  positions (never names) and the confidence; the summary holds counts only. Coverage runs store
  ρ, n, replications, confidence, scenario and seed (no data at all) and replay without a file.
- **D6. Page** `/quant/correlation`: the shared dataset and recipe, column picker, a heatmap of
  r with the interval, n and p in each cell (table form too, for accessibility), the scatter of a
  chosen pair (a separate 5.2 explore call for those two columns, so this response stays small),
  and a "How trustworthy is the interval?" coverage section that says in words: "95 % describes
  the method over many samples, not the chance that this one interval contains the true value",
  and shows both targets (ρ for Pearson, (6/π) asin(ρ/2) for Spearman).
- **D7. No bundled sample** for this step: the coverage simulation is the known-answer case
  (Q8 satisfied by the seeded model); the lab measurements sample has strongly correlated columns
  for the page demo.

## Reference results (independent of the code)
1. **Pearson r against NIST StRD:** Norris (simple linear regression with an intercept, so
   r² = R² exactly; certified R² to 15 digits): compare **r² with R²** and **1 − r² with 1 − R²**
   by LRE ≥ min(13, C − 0.5), C from exact `Fraction` r² on the same doubles (no square root);
   also r against exact `Fraction` arithmetic (≥ 13 digits) for Norris, Pontius' x and y, and
   offset data (values near 1e7 apart by 0.1); subnormal and near-1.8e308 pairs.
2. Perfect correlation (y = 3x + 2 → 1; y = −x → −1), zero correlation by symmetry (x = −2..2,
   y = x²: r = 0 exactly), a constant column → null; affine invariance r(ax + b, cy + d) =
   sign(ac) r(x, y) and Spearman's invariance under any increasing map (y → eʸ).
3. Spearman with ties by hand (average ranks); the exact permutation p by independent
   enumeration (n = 5, all 120 orderings, by `itertools`) for the n ≤ 9 path; the t approximation
   against that enumeration at n = 7 within 0.03 (observed largest gap 0.0273; the label stays
   "approximate").
4. Pearson's null distribution: the exact null density of r, (1 − r²)^((n−4)/2) / B(½, (n−2)/2),
   integrated numerically to a two-sided p at n = 4 and 10, equals the code's t p-value; also the
   closed form of Student's t CDF for 2 degrees of freedom (F(t) = ½ + t/(2√(2 + t²))) at n = 4.
   Fisher z interval by hand at r = 0.5, n = 28: [0.156028, 0.735818] (tanh(0.549306 ± 0.391993)).
   Edge cases: n = 3 (no interval), a constant or all-missing column after a recipe, all ranks
   tied, r clipped to exactly ±1: null or the stated path, never a 500.
5. Hotelling's density checked independently of its own formula: ∫f = 1 (to 1e-10); at ρ = 0 it
   equals the closed form r² ~ Beta(½, (n − 2)/2); its mean matches a 200,000-draw simulation
   (n = 4, 10, 50; ρ = 0, 0.5, 0.9). Exact coverages to compare (95 %): n = 10 gives 0.94892,
   0.94961, 0.95146 at ρ = 0, 0.5, 0.9 (computed at planning time, recomputed in the test). The
   simulation's coverage (scenario a, 20,000 replications, fixed seeds) lies within the exact
   binomial 99.9 % band of the exact value.
6. Spearman's sample mean under bivariate normality against Moran's (1948)
   E[r_s] = 6/(π(n + 1))·[asin ρ + (n − 2) asin(ρ/2)] (not the population value, which differs by
   about 5e-4 at n = 1,000): n = 50, 20,000 replications, within 4 standard errors.
7. Scenario (b): the mean of simulated r at n = 1,000 approaches ρ (observed, labelled; heavy
   tails make its spread large), and with one shared χ² draw the sample correlation of a
   10⁶-draw sample is within 4 s.e. of ρ.

## Slices (test-first with `tdd`)
### Slice 1: correlation core and model (risky: scientific core)
`quant/stats/correlation.py`, schemas, model. **Acceptance:** `cd backend && uv run pytest
tests/quant/stats/test_correlation.py -q` passes with references 1-4 (including the Fisher
interval by hand and the edge cases); the worst data request timed (≤ 2 s); ruff (no cache),
mypy clean.

### Slice 2: coverage simulation (risky: statistics, limits)
`quant/stats/coverage.py`, model. **Acceptance:** `uv run pytest
tests/quant/stats/test_coverage.py -q` with references 5-7; the worst request (n = 1,000,
20,000 replications) timed (< 10 s) and its peak memory measured, both recorded.

### Slice 3: API, registry, golden runs, contract (risky: inputs and stored data)
Both models: route, `ModelEntry`, `registry.py`, the `outputs.py` union, a golden run each,
`make api-types`. **Acceptance:** `uv run pytest tests/api/test_quant_correlation_api.py
tests/api/test_registry.py tests/api/test_replay.py tests/api/test_run_outputs.py -q -k
"correlation or every_model"` and `tests/api/test_golden_digests.py -k correlation`; 422s for 1
column, 9 columns, a repeated or non-numeric column, confidence 0.9500001, |ρ| > 0.99, a
non-finite ρ, n < 4, replications, n or seed out of range, a non-integer n, an unknown scenario,
and work over the budget; a saved run holds no column name; replay and recompute pass with the
recipe supplied; a coverage run replays without anything.

### Slice 4: page (routine)
`/quant/correlation`, `CorrelationLab`, Vitest, `e2e/quant-correlation.spec.ts`; 1.6 wiring for
both models (`models.ts`, `tables.ts`, `compare.ts`, `pages.ts`, a case each in
`e2e/stored-fields.spec.ts`). **Acceptance:** `cd frontend && npx vitest run
src/components/CorrelationLab.test.tsx` and `CI=1 npx playwright test e2e/quant-correlation.spec.ts
e2e/stored-fields.spec.ts` pass; lint, Prettier, `tsc` clean.

### Slice 5: docs (routine)
Guide Part 12, `SCIENTIFIC_VALIDATION.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `README.md`, brief.
**Acceptance:** `python3 scripts/check_excerpts.py` and `python3 scripts/doc_index.py` clean;
the full check in GitHub CI.

## Forks for the author (recommended option taken)
1. Missing values: (a) **pairwise complete, n per cell**; (b) listwise.
2. Many p-values: (a) **a stated warning, no correction**; (b) Holm correction; (c) both.
3. Coverage as (a) **a separate seeded model** `quant.stats.correlation.coverage`; (b) a flag on
   the data model.
4. Heavy-tailed scenario: (a) **bivariate t, 3 df**; (b) none (normal only).
