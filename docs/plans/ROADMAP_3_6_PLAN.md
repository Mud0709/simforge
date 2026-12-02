# Roadmap 3.6 plan: Monte Carlo with recorded seeds and fan charts

Status: planned and reviewed (3 plan reviewers, findings applied; see Review record). Step 3.6 of `ROADMAP.md` (Phase 3, Economy Lab). It builds on 3.3
(`economy.nk3` 1.0.0) and follows the phase plan's row 3.6, method 1(f), P5 and fork 11
(`docs/plans/ROADMAP_3_PHASE_PLAN.md`).

## Scope
A new model `economy.nk3.monte_carlo` 1.0.0: **random AR(1) shocks** `e_t = ρe_{t−1} + ση_t`,
`η_t ~ N(0, 1)` independent, fed into the 3.3 equations from the steady state, **N paths** from a
**recorded seed**; per period the Monte Carlo mean, standard deviation and quantile **fan chart**
of x, π̃, r̃ and ũ, beside the **exact** Gaussian mean (0) and standard deviation from the
transient covariance Σ_t. Every Monte Carlo number is labelled "Monte Carlo estimate (N paths,
seed s)"; every Σ_t number "exact (Gaussian, from the model's covariance)". No change to 3.3-3.5.

## Decisions
Each lists the options, the **choice** in bold, and the reason.

- **D1. Vehicle.** (a) **A new model id taking `Nk3Parameters`, 1-4 random shocks, horizon,
  number of paths and seed; a third panel "Monte Carlo" on `/economy/nk3` using the NK form's
  parameters (as 3.4)**; (b) a new page. (a): same parameters, same page, as 3.4.
- **D2. Shocks.** Each random shock: `kind` (demand, fiscal, monetary, cost-push; each kind at most
  once), `persistence` ρ ∈ [0, 0.95] (cost-push ≤ 0.9, 3.3's cap) and `sigma` σ ∈ [10⁻⁶, 10]
  (units of the kind, per period). Default: one demand shock, ρ = 0.8, σ = 1. **No deterministic
  shocks** (the mean path is then exactly 0, the steady state); a fan around a 3.3 scenario is a
  later extension. Paths start from the steady state: `e_0 = 0`, shocks act from period 1.
- **D3. Randomness** (P5, fork 11a). `numpy.random.Generator(PCG64(SeedSequence(seed)))`;
  `seed` an integer in [0, 2⁵³), default 12345, never chosen by the server. Draws in one call,
  `standard_normal((K, H, N))` (K shocks in request order, period, path); the response states the
  generator, the draw order and the NumPy version.
- **D4. Simulation.** The 3.3 structural equations iterated period by period on arrays of N paths
  (`x_t = −a r_{t−1} + d_t`, `π̃_t = π̃_{t−1} + κx_t + s_t`, `r̃_t = φ_π π̃_t + φ_x x_t + m_t`,
  `ũ_t = −x_t/β`), elementwise IEEE operations only (no sums, no library calls). Given the same
  draws, a path is therefore bit-identical on any machine; the draws themselves can differ in
  the last bit where NumPy's normal sampler calls the C library's `exp`/`log` (Risks). Statistics
  are computed one period at a time. Stability is 3.3's refusal (reused).
- **D5. Exact moments.** State `z_t = (π̃_t, r̃_t, e^1_t, …, e^K_t)`, `z_t = Mz_{t−1} + Bη_t`;
  `Σ_t = MΣ_{t−1}Mᵀ + BBᵀ`, `Σ_0 = 0`, iterated in plain Python floats with `math.fsum` (dimension
  ≤ 6, deterministic, no BLAS). x is **not** a function of z_t (IS uses r̃_{t−1}): `x_t = c·z_{t−1}
  + b·η_t` with z_{t−1} and η_t independent, so `Var x_t = cΣ_{t−1}cᵀ + |b|²` (from the reviews);
  `Var ũ_t = Var x_t/β²`. M, B, c, b are read off the one-period step by unit inputs. This is an
  exact formula **evaluated in floating point**, checked against R2. Exact mean 0; exact Gaussian bands mean ± z·sd with z₀.₉₅ = 1.6448536269514722 and
  z₀.₇₅ = 0.6744897501960817 (Φ⁻¹, standard values).
- **D6. Estimates and fan chart.** Per period: mean, sd (with N − 1; display values from NumPy
  reductions, which only affect the digest), and the 5, 25, 50, 75, 95 %
  sample quantiles (NumPy's default "linear" rule, Hyndman and Fan type 7), drawn as 50 % and 90 %
  bands with the median; the exact 90 % band drawn beside it as dashed lines; 5 sample paths
  (the first five). Coverage, labelled **pointwise**: the share of paths inside the exact 90 % band
  at each period, `null` where the exact sd is 0 (e.g. x at period 1 under monetary or cost-push
  shocks only). A 90 % pointwise band does not contain 90 % of whole paths; the page says so.
- **D7. Stored summary and replay.** Final period H for each variable: `mc_mean`, `mc_sd` (both
  with `math.fsum`, correctly rounded and order-free), `mc_q05`, `mc_q50`, `mc_q95`, `exact_sd`,
  `coverage_90_count` (paths inside the exact band) and `n_paths`. No pooled coverage (periods of
  one path are correlated, so it is not Binomial). Replay rules: `exact_sd`, counts and `n_paths`
  **exact** (Python floats and integers, deterministic); the drawn statistics get an **engineering
  tolerance**, absolute `10⁻⁹ · exact_sd`, reason: a last-bit change in a few C-library-dependent
  draws moves them by about 10⁻¹⁶ of the sd, while different draws (another NumPy or seed) move
  them by about sd/√N ≥ 7·10⁻³ of the sd, so the rule separates the two (not a proved bound). A
  count can still flip if a path sits within one ulp of a band edge (negligible; documented).
  **A NumPy upgrade in the lockfile changes the draws: re-pin this model's golden run then** (the
  response states the NumPy version).
- **D8. Limits.** `n_paths` ∈ [100, 20000] (default 2000), `horizon` ∈ [2, 200] (default 40),
  `H·N ≤ 10⁶` (so the draws are at most 32 MB and each series 8 MB), refused with a message
  naming what to lower. `seed` a strict integer in [0, 2⁵³ − 1] (JavaScript's safe range); the
  panel's "new seed" stays inside it.
- **D9. Per-run statistical checks** (each two-sided at false-alarm 10⁻⁶; together at most
  3·10⁻⁶ per run, union bound, stated): S-C1 the final-period sample mean of x within
  4.8917·(exact sd) (Φ⁻¹(1 − 5·10⁻⁷) = 4.89164, rounded up)/√N of 0; S-C2 the final-period sample variance of x within the χ²_{N−1}
  quantiles at 5·10⁻⁷ and 1 − 5·10⁻⁷; S-C3 the final-period 90 % coverage count within the
  Binomial(N, 0.9) quantiles likewise. Quantiles from SciPy (`chi2.ppf`, `binom.ppf`, numerical
  inverses, not closed forms). Each is exact in distribution (i.i.d. Gaussian paths, linear
  model). Labelled "statistical check: a correct model fails one of these about 3 times in a
  million runs". Plus 3.3's stability refusal.

## Reference formulas (independent of the code)
- **R1 Scalar AR(1)** from `e_0 = 0`: `Var e_t = σ²(1 − ρ^{2t})/(1 − ρ²)` (`tσ²` at ρ = 1, not
  allowed here); tested on the drawn shocks.
- **R2 Variance by the impulse response.** By linearity, `y_t = Σ_{j=1}^{t} g^y_{t−j} η_j σ` where
  `g^y_ℓ` is the response of y at lag ℓ to a unit persistent shock of that kind with persistence ρ
  starting at period 1 (3.4's IRF). So `Var y_t = σ² Σ_{ℓ=0}^{t−1} (g^y_ℓ)²`, summed over
  independent shocks. Computed in `Fraction` from the structural equations (an independent
  route to D5's Σ_t), compared within a rounding bound.
- **R3 Mean.** Zero-mean shocks, a linear model: E y_t = 0 exactly.
- **R4 Statistical tests** at fixed seeds and small t (1-3, where ρ^t and ρ^{2t} differ most),
  with σ ≠ 1 (e.g. 2, so "σ used as the variance" shows), false-alarm stated, each naming a
  mutant it must catch and the N that gives the power: sample mean (z-test); sample variance
  against χ² bounds (mutants: σ as the variance; ρ^t for ρ^{2t}); independence of paths (the
  lag-1 cross-path correlation against its null sd; mutant: the same draws reused across paths);
  coverage against Binomial bounds with **exact** Gaussian quantiles (pointwise). R2 is tested
  with a demand-type shock paired with a monetary one (demand and fiscal enter identically).
- **R5 Reproducibility.** Same seed: bit-identical paths; different seed: different paths; the
  first K·H·N draws of `PCG64(SeedSequence(seed))` in the stated order are the ones used.

## Tolerances
Σ_t against R2: the recursion's rounding is bounded in the test from |M|, |c| and |Σ| (entrywise
absolute values, so cancellation in cΣcᵀ is covered), not only by the reference's own sum; the
constant is stated and justified there.
Statistical tests: thresholds at false-alarm 10⁻⁶ each (not tolerances). Replay: exact (D7).

## Slices (test-first with `tdd`)
### Slice 1: engine, exact moments, statistics, checks (risky: scientific core; `test-writer` with `model: opus`, main session builds, 1 `reviewer`)
Package `backend/src/simforge/economy/nk3_mc/` (`simulation.py`, `moments.py`, `model.py`).
**Acceptance.** `cd backend && uv run pytest tests/economy/test_nk3_mc.py -q`
1. R1, R2 and R3 hold (R2 for each kind and a mix of kinds, `φ_x` = 0 and > 0).
2. R4's tests pass at their seeds and each named mutant fails them.
3. R5 holds; D9's checks pass on the defaults and fail on a planted mutant.

### Slice 2: schemas, API, registry, golden run, contract (risky: inputs and limits; `test-writer`, main session builds, `/security-review`)
`POST /api/v1/economy/nk3/monte-carlo/simulate`, `GET .../monte-carlo/info`; `ModelEntry` with
D7's rules; registry, `outputs.py`, a golden case appended and pinned.
**Acceptance.** `cd backend && uv run pytest tests/economy/test_nk3_mc_schemas.py tests/api/test_nk3_mc_api.py tests/api/test_nk3_mc_limits.py tests/api/test_registry.py tests/api/test_golden_digests.py -q`, then from the root `make api-types && git diff --exit-code frontend/src/lib/api` **before** committing the regenerated files (a non-empty diff is expected only in that commit).
1. Refusals (422 with a message): unknown fields, duplicate kinds, 0 or more than 4 shocks,
   σ ≤ 0 or > 10, ρ above its cap, non-finite values, seed outside [0, 2⁵³ − 1] or not a strict
   integer (`1e5`, `true`, `"5"`), N and H out of range, H·N above 10⁶, unstable parameters;
   over-size body 413.
2. A saved run replays "identical"; every summary field matches exactly one rule.
3. Other golden digests unchanged.

### Slice 3: the Monte Carlo panel (routine; `test-writer`, main session builds)
`Nk3MonteCarloPanel` on `/economy/nk3`: shock rows (kind, ρ, σ), N, H, seed (with "new seed"
writing a visible number); four fan charts (90 % and 50 % bands, median, exact 90 % band dashed,
five sample paths); a table at the final period (estimate beside exact, with labels); coverage;
the checks; CSV; 1.6 wiring (union, CSV, stored fields, reopening, no overlay).
**Acceptance.** `cd frontend && npx vitest run src/components/Nk3MonteCarloPanel.test.tsx` and
`npx vitest run src/components/Nk3Lab.test.tsx src/lib/export/tables.test.ts`, and
`CI=1 npx playwright test e2e/nk3-mc.spec.ts e2e/stored-fields.spec.ts --trace off`.
1. Every estimate is labelled with N and the seed; every exact value says "exact".
2. The same seed gives the same numbers twice; the seed is shown and stored.
3. A run reopens with its inputs; CSV holds the bands and the exact sd.

### Slice 4: docs, guide, brief (routine: main session)
`SCIENTIFIC_VALIDATION.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `README.md`, Economy guide Part 16
(~250 lines: randomness and seeds, the AR(1) variance, fan charts, pointwise against whole-path
bands, why the exact band matters, false alarms), `docs/briefs/3.6.md`.
**Acceptance.** `python3 scripts/doc_index.py --check`, `python3 scripts/check_excerpts.py`, then
`scripts/run_logged.sh check 'scripts/check.sh --e2e'` green once.

## Risks
- **Random tests:** fixed seeds make them deterministic; thresholds at 10⁻⁶.
- **Cross-version draws** (P5): replay may say "differs" on another NumPy; documented.
- **Cross-machine bits:** paths use elementwise IEEE operations only; NumPy's normal sampler
  calls `exp`/`log` in rare branches, so a different C library could in principle change a draw;
  the golden test on CI would show it.
- **Cost:** H·N ≤ 10⁶ per shock, at most 4 shocks: well under a second, under 100 MB.

## Out of scope / Not done
Deterministic scenarios under the fan; non-Gaussian or correlated shocks; whole-path (simultaneous)
bands; random parameters; a fan for 3.5's schools.

## Forks for the author (recommended option taken)
D1 a panel on the NK page; D2 no deterministic shocks yet; D7 exact replay with an honest
"differs" across NumPy versions. Reverse before slice 1 by editing this plan.

## Review record
Plan review (3 reviewers, 2026-12-02). Maths: x is not a function of z_t (IS lag), so Var x_t uses
Σ_{t−1}; z = 4.8916, not 4.89; union bound of the three checks; degenerate sd-0 periods; Σ_t
tolerance must bound the recursion. Tests: mutants invisible at σ = 1 and large t; pooled coverage
not Binomial (dropped); an independence statistic named; pointwise versus whole-path in the guide.
Architecture: exact replay needed a fallback (engineering tolerance for drawn statistics); a NumPy
bump needs a re-pin; memory bound H·N ≤ 10⁶; Acceptance commands fixed; seed range written as
2⁵³ − 1.
Step reviews (2026-12-02, backend slices and whole step): σ below about 10⁻¹⁶⁰ underflowed the
variances and crashed the checks, so σ now has a floor of 10⁻⁶; "probability 10⁻⁶" became "at
most 10⁻⁶" (discrete Binomial, rounded-up z); the panel marks a result that no longer matches its
inputs (the form's parameters included); the exact coverage count on replay is kept and its
one-ulp edge case documented in the code.
