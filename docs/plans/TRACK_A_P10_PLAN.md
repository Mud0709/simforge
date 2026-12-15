# Track A plan, step P10: radioactive decay as a random process

Written 2026-12-14 for the IB Foundations (Track A) Physics module P10 (`docs/IB_FOUNDATIONS.md`
P10). Inputs: that entry and "Model identities vs claims about the real world"; the P5 and P9
plans' conventions (layout decision 34, `FoundationsInput`); the seeded-RNG conventions of
`economy.nk3.monte_carlo` (PCG64(SeedSequence(seed)), `MAX_SEED`, `statistical_test` checks
with a stated false-alarm rate). Reviewed by three reviewers (physics and IB, statistics, scope and wiring); their must-fix points are applied below. Track B is not touched: no Track B step depends on this module.

## Scope
**In:** one model, `physics.foundations.decay` v1.0.0: a sample of N0 identical unstable
nuclei, each decaying at random with half-life T½, simulated in steps of Δt = T½/s for H
half-lives, R independent runs from one seed. Outputs: the counts N(t) of up to 20 runs, the
mean over all runs, the expected curve `N0·2^(−t/T½)`, the pointwise 95 % band for one run, the
activity (decays per step / Δt) of the first run and its expectation, and three half-life
estimates from the random data (reading N0/2 off the first run's graph, the same off the mean,
and the HL gradient of ln N against t). Endpoints `GET /api/v1/foundations/physics/decay/info`
and `POST .../decay/simulate`; page `/foundations/physics/decay` (minimal UI: two charts and a
table; Phase 7 is undecided); a line on `/foundations/physics`.
**Out:** background count, detectors and count rate with efficiency, decay chains and daughter
products, α/β/γ properties and nuclear stability (E.3 content without a simulation; stated in
the app and in `IB_FOUNDATIONS.md`, so E.3 is not claimed complete), binding energy (E.2).

## Decisions (recommended options taken; the author may change any; reviews applied)
- **D1. Inputs** (`FoundationsDecayRequest(FoundationsInput)`, strict, flat fields: there is
  only one kind of setup, so no `setup` union; `save_experiment: bool = True` as every model):
  `n0` int 1..1,000,000 (default 1000); `half_life` float in [1e-6, 1e12] (default 10, in
  "time units": the page uses seconds as its example, activities are "per time unit"; the floor
  keeps every activity finite, at most 1e6 decays / 5e-9 = 2e14); `half_lives` int 1..20
  (default 6, H); `steps_per_half_life` int 1..200 (default 10, s); `runs` int 1..200 (default
  20, R); `seed` int 0..2⁵³ − 1 (default 12345; the same `MAX_SEED` value as the other seeded
  models). Work limit: R·H·s ≤ 100,000 binomial draws (422 with what to change). Presets
  (`GET .../decay/presets`, as the other Physics modules): "few nuclei" (N0 50: lumpy, runs
  spread widely), "many nuclei" (N0 100,000: smooth) and "one step per half-life" (s = 1: the
  same law at whole half-lives, a coarse curve).
- **D2. Survivors per step are binomial.** Each nucleus survives one step with probability
  `p = 2^(−1/s)` (= e^(−λΔt), λ = ln 2/T½), independently, so `N_{k+1} ~ Binomial(N_k, p)`.
  One random stream per run, `SeedSequence(seed).spawn(R)` with PCG64, so run 1 does not change
  when R changes. `p` depends only on s: time is in units of the half-life, shown as `k·T½/s`.
  The code uses powers of a float p; references use `2^(−k/s)`; they differ by about 1e-15
  relative.
- **D3. No time-step error.** Thinning a binomial by an independent binomial is binomial (proof
  below), so `N(t_k) ~ Binomial(N0, 2^(−k/s))` exactly, and the joint law at grid times is that
  of continuous-time exponential lifetimes sampled at those times (both are Markov with the same
  one-step law). The step size changes only how finely the curve is drawn and how the activity
  is averaged.
- **D4. Activity.** The page shows the **mean activity over each step**: decays in the step ÷ Δt
  (never called a count rate: detectors and efficiency are out of scope; IB distinguishes the
  two). Its expectation is `N0·q_k(1 − p)/Δt`, close to `λN` at the middle of the step (66.97
  against 66.95 on the defaults) and below `λN` at the start of the step by the factor
  `(1 − p)/(λΔt)`: 0.966 at s = 10 but 0.72 at s = 1. The HL `A = λN` is stated in one line
  with that factor, not drawn as a second series.
- **D5. Half-life estimates**, each labelled an estimate with its error sources: (a) the first
  run: the first grid time with N ≤ N0/2, linearly interpolated with the time before (the SL
  graph method; resolution Δt; joining grid points with straight lines tends to read it a
  little late); null with a reason if the run
  never falls to N0/2; (b) the same on the mean of all runs (less noise, plus the small error of
  interpolating an exponential linearly); (c) HL: weighted least squares of ln(mean N) against t
  over the grid times fixed by the inputs (not the data) where the **expected** total R·N0·q_k
  is at least 100, weights R·N0·q_k (the inverse of the delta-method variance of ln N̄);
  `T½ = ln 2/λ̂`; null with a reason if fewer than 3 times qualify or a mean is 0. Its bias from
  taking the log of a random count is at most about 1/(2·100) in ln N, stated. Only the first
  halving is used in (a) and (b); the guide shows averaging successive halvings by hand.
- **D6. One-run band, pointwise:** at each grid time the 2.5 % and 97.5 % quantiles of
  Binomial(N0, q_k), so at least 95 % of runs lie inside at that time; the page says "at each
  time separately", since a whole run often leaves the band somewhere.
- **D7. Replay: exact on the same NumPy version and platform.** Counts are integers from seeded
  streams; NumPy's binomial sampler uses libm `log`/`exp`, so neither another NumPy nor another
  platform is promised the same stream; the golden run may need re-pinning there (as the other
  seeded models).
- **D8. Per-run checks:** E1 (exact identity, bookkeeping: true by construction) the decays of
  every run add to N0 − N_end. S1 (statistical test) the total survivors over all runs at one
  half-life is Binomial(R·N0, ½) exactly; S2 the same at the end, Binomial(R·N0, 2^(−H)) (S2
  omitted when H = 1, where it repeats S1). Pass when the total lies in the exact central
  1 − 10⁻⁶ interval (`binom.ppf(5e-7)`, `binom.isf(5e-7)`); informational ("cannot fail here")
  when that interval is the whole range [0, R·N0]. S3 (statistical, approximate) the spread
  across runs at one half-life, `Σ(N_i − N0/2)²/(N0/4)` against the χ²_R quantiles at 5e-7 and
  1 − 5e-7, run when R ≥ 10 and N0/4 ≥ 10 (a heuristic for the normal approximation; the exact
  tail reaches about 8e-7 near that edge, at N₀ = 41), else informational. Joint false-alarm rate of a correct
  model at most about 3×10⁻⁶.
- **D9. Display:** at most 201 display points: the grid indices `round(linspace(0, H·s, m))`
  with m = min(H·s, 200) + 1 (always including t = 0 and the end). Checks, estimates and the
  band use the full grid. Up to 20 runs are returned and drawn faint; the mean and the expected
  curve bold; R > 20 gives a note that only the first 20 are drawn.
- **D10. IB levels and scope:** SL: random decay, half-life from graphs in whole half-lives.
  AHL: decay constant, `N = N0e^(−λt)`, `A = λN`, `T½ = ln 2/λ` and the ln N gradient. The model
  shows decay is random; it cannot show it is spontaneous (unaffected by temperature or
  chemistry), which the page states.

## Proofs the tests rely on (model identities)
- **Thinning.** If N ~ Binomial(n, a) and, given N, M ~ Binomial(N, b), then M ~ Binomial(n, ab):
  each of the n nuclei survives both stages independently with probability ab. By induction
  `N_k ~ Binomial(N0, p^k)`, `p^k = 2^(−k/s) = 2^(−t_k/T½)`.
- **Mean and variance.** E[N_k] = N0 q_k, Var = N0 q_k(1 − q_k), q_k = 2^(−t_k/T½); at one
  half-life the variance is N0/4 (largest there), but the relative spread sd/mean
  = √((1 − q)/(N0 q)) keeps growing as N falls, which is what shows at late times.
- **Sum of runs.** R independent Binomial(N0, q) totals are Binomial(R·N0, q).
- **Decays in a step.** E[N_k − N_{k+1}] = N0 q_k (1 − p); `(1 − p)/(λΔt) → 1` as s → ∞.
- **Lifetimes.** For continuous exponential lifetimes the survivors at t are Binomial(N0, e^(−λt)):
  the stepped model has the same law at grid times (D3).

## Hand-worked example (defaults: N0 1000, T½ 10, H 6, s 10, R 20)
Δt = 1, λ = ln 2/10 ≈ 0.0693 per time unit, p = 2^(−0.1) ≈ 0.93303. Expected N: 1000, 500,
250, 125, 62.5, 31.25, 15.625 at t = 0, 10, ..., 60. One run's sd at one half-life √250 ≈ 15.8;
the exact 95 % band there is about 469 to 531. Expected decays in the first step
1000(1 − p) ≈ 66.97, so activity ≈ 67.0 per time unit against λN0 ≈ 69.3 (step averaging).
Total survivors at one half-life over the 20 runs ~ Binomial(20,000, ½): mean 10,000, sd 70.7.

## Tests (independent references, written apart from the build)
`backend/tests/foundations/physics/test_decay_model.py` and
`backend/tests/api/test_foundations_decay_api.py`, references computed in the tests (exact
`math.comb`/`Fraction` sums, SciPy `binom` only where named), never the code's output:
- **Law at a grid time:** N at one half-life over 400 seeds (R = 1, N0 = 200) against
  Binomial(200, ½) by a chi-square goodness of fit (bins with expected count ≥ 5, threshold at
  p = 1e-6); the same for s = 1 and for s = 50, each against the exact law (not a two-sample
  test).
- **Mean curve:** the total over R = 200 runs at every integer half-life (H = 6) inside the exact
  Binomial(R·N0, 2^(−h)) interval at level 1e-6/6 each (Bonferroni over the 6 times).
- **Band:** its defining property checked with exact sums for small N0: CDF(lo − 1) < 0.025 ≤
  CDF(lo) and the mirror at the top.
- **HL fit:** N0 = 10⁶, H ≤ 6 (smallest expected count 15,625), λ̂ within 6 delta-method
  standard errors using the full covariance Cov(N_j, N_k) = N0·q_k(1 − q_j), j < k.
- **Edges:** N0 = 1 (a run survives one half-life in about half of 400 seeds, exact interval);
  R = 1; H = 1 (S2 omitted); T½ at 1e-6 and 1e12 (finite activity); the work limit; s = 200.
- **Bookkeeping, replay and streams:** decays add up; the same seed gives identical runs; run 1
  unchanged when R changes; another seed differs.
- **Refusals:** over the work limit, zero, negative, non-finite, subnormal, booleans as ints,
  half-life outside its bounds; a corrupted result makes each check fail.
- **API:** 422s, presets endpoint, golden run, replay exact, `test_registry`.

## Wiring and documents
Backend: `foundations/physics/decay/{__init__,schemas,core,model}.py`, routes and presets in
`api/routes/foundations_physics.py`, `api/registry.py`, `api/outputs.py` union, golden run.
Frontend: `lib/api/models.ts`, `lib/export/tables.ts`, `lib/reference/overlay.ts` (no overlay,
with the reason), `lib/reference/compare.ts`, `lib/runs/pages.ts`,
`lib/foundations/decay/fields.ts`, `e2e/stored-fields.spec.ts`, the line on
`/foundations/physics` and a card on the `/foundations` index. Docs: ROADMAP Track A table, a
new `P10 ✅` row (radioactive decay taken out of the "Later" row; Track B rows untouched);
`IB_FOUNDATIONS.md` P10 status, the "next wave" line, and the Q3 note (no shared engine is
extracted until a second model needs it: the shared-abstraction rule);
`SCIENTIFIC_VALIDATION.md` section; README; `LEARNING_GUIDE.md` chapter; `docs/briefs/A-P10.md`;
`docs/INDEX.md`; `docs/HANDOFF.md` rewritten at the end of the build on this branch (conflicts
with other open PRs resolved in git when they merge).

## Acceptance
- `cd backend && uv run pytest tests/foundations/physics/test_decay_model.py
  tests/api/test_foundations_decay_api.py tests/api/test_registry.py
  tests/api/test_golden_digests.py tests/api/test_replay.py -q`; ruff, ruff format, mypy;
  `make api-types` committed; `npx vitest run src/lib/foundations/decay src/components/DecayLab.test.tsx`;
  lint, prettier, tsc; Playwright `e2e/foundations-decay.spec.ts` and the stored-fields case;
  `python3 scripts/doc_index.py` and `python3 scripts/check_excerpts.py`; GitHub CI (the full
  check) green before the PR is ready.
- Yes/no: the defaults draw 20 faint runs, the mean, the expected curve and the band; on the
  defaults the total at one half-life lies in the exact 1 − 10⁻⁶ interval (9,654 to 10,346) and
  every check passes; a request over the work limit shows the 422 reason on the page; the s = 1
  preset gives the same law at whole half-lives (tests); a run reopens from the experiment log,
  compares and exports CSV.
