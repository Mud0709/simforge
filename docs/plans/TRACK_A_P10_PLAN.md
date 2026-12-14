# Track A plan, step P10: radioactive decay as a random process

Written 2026-12-14 for the IB Foundations (Track A) Physics module P10 (`docs/IB_FOUNDATIONS.md`
P10). Inputs: that entry and "Model identities vs claims about the real world"; the P5 and P9
plans' conventions (layout decision 34, `FoundationsInput`); the seeded-RNG conventions of
`economy.nk3.monte_carlo` (PCG64(SeedSequence(seed)), `MAX_SEED`, `statistical_test` checks
with a stated false-alarm rate). Track B is not touched: no Track B step depends on this module.

## Scope
**In:** one model, `physics.foundations.decay` v1.0.0: a sample of N0 identical unstable
nuclei, each decaying at random with half-life T½, simulated in steps of Δt = T½/s for H
half-lives, R independent runs from one seed. Outputs: the counts N(t) of up to 20 runs, the
mean over all runs, the expected curve `N0·2^(−t/T½)`, the exact 95 % band for one run, the
activity (decays per step / Δt) of the first run and its expectation, and three half-life
estimates from the random data (reading N0/2 off the first run's graph, the same off the mean,
and the HL gradient of ln N against t). Endpoints `GET /api/v1/foundations/physics/decay/info`
and `POST .../decay/simulate`; page `/foundations/physics/decay` (minimal UI: two charts and a
table; Phase 7 is undecided); a line on `/foundations/physics`.
**Out:** background count, detectors and count rate with efficiency, decay chains and daughter
products, α/β/γ properties and nuclear stability (E.3 content without a simulation; stated in
the app and in `IB_FOUNDATIONS.md`, so E.3 is not claimed complete), binding energy (E.2).

## Decisions (recommended options taken; the author may change any)
- **D1. Inputs** (`FoundationsInput`, strict): `n0` int 1..1,000,000 (default 1000);
  `half_life` float in (0, 1e12] (default 10; "time units", the page says seconds but any unit
  works); `half_lives` int 1..20 (default 6, the run's length H); `steps_per_half_life` int
  1..200 (default 10, s); `runs` int 1..500 (default 20, R); `seed` int 0..2⁵³ − 1 (default
  12345). Work limit: R·H·s ≤ 200,000 binomial draws (422 with what to change).
- **D2. Survivors per step are binomial.** Each nucleus survives one step with probability
  `p = 2^(−1/s)` (= e^(−λΔt), λ = ln 2/T½), independently, so `N_{k+1} ~ Binomial(N_k, p)`;
  drawn with NumPy `Generator(PCG64(SeedSequence(seed))).binomial`, runs as a vector, steps in
  order. `p` depends only on s, not on T½: time is in units of the half-life, and the times
  shown are `k·T½/s`.
- **D3. No time-step error.** Thinning a binomial by another independent binomial is binomial
  (proof below), so `N(t_k) ~ Binomial(N0, 2^(−k/s))` exactly: the same law as continuous-time
  exponential lifetimes sampled at the grid times. The step size changes only how finely the
  curve is drawn and how the activity is averaged, never the distribution of N at a grid time.
- **D4. Activity.** The page's activity is decays in a step divided by Δt (what a counter
  measures over Δt), with expectation `N0·2^(−t_k/T½)(1 − p)/Δt`; beside it the instantaneous
  `A = λN` (HL). They differ by the averaging over a step (ratio `(1 − p)/(λΔt)` → 1 as s grows);
  the page says so.
- **D5. Half-life estimates** (labelled "estimated from random data"): (a) first run: the first
  grid time with N ≤ N0/2, linearly interpolated with the time before (the SL graph method);
  null, with a reason, if the run never falls to N0/2 within H half-lives (possible by chance,
  for example with small N0); (b) the same on the mean of all runs; (c) HL: least squares of ln(mean N)
  against t over grid times where the mean is at least 10, slope −λ̂, `T½ = ln 2/λ̂`; null with
  a reason if fewer than 3 points qualify.
- **D6. Exact one-run band:** for each grid time, the 2.5 % and 97.5 % quantiles of
  Binomial(N0, q_k) (SciPy `binom.ppf`), so "95 %" is exact up to the discreteness (the page
  says "at least 95 %").
- **D7. Replay: exact on the same NumPy.** The counts are integers from a seeded stream;
  replay compares them exactly. NumPy does not promise the same binomial stream across
  versions; a NumPy upgrade may need the golden run re-pinned (as the other seeded models).
- **D8. Per-run checks:** E1 (exact identity) for every run, the decays add up: Σ decays =
  N0 − N_end. S1 and S2 (statistical tests, false alarm at most 10⁻⁶ each): the total survivors
  over all runs at one half-life is Binomial(R·N0, ½) and at the end Binomial(R·N0, 2^(−H))
  exactly (independent runs add), so pass when the total lies inside the exact central
  1 − 10⁻⁶ interval (SciPy `binom.ppf(5e-7)`, `binom.isf(5e-7)`). S3 (statistical, approximate)
  spread across runs at one half-life: `Σ(N_i − N0/2)²/(N0/4)` against the χ²_R quantiles at
  5e-7 and 1 − 5e-7 (the known mean gives R degrees of freedom); valid when R ≥ 10 and
  N0/4 ≥ 10 (normal approximation, labelled), otherwise informational.
- **D9. Display:** up to 20 runs are returned and drawn faint; the mean and the expected curve
  drawn bold; R > 20 gives a note that only the first 20 are drawn.

## Proofs the tests rely on (model identities)
- **Thinning.** If N ~ Binomial(n, a) and, given N, M ~ Binomial(N, b), then M ~ Binomial(n, ab):
  each of the n nuclei survives both stages independently with probability ab. By induction
  `N_k ~ Binomial(N0, p^k)`, `p^k = 2^(−k/s) = 2^(−t_k/T½)`.
- **Mean and variance.** E[N_k] = N0 q_k, Var = N0 q_k(1 − q_k), q_k = 2^(−t_k/T½); at one
  half-life the variance is N0/4 (largest there).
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
`backend/tests/foundations/physics/test_decay_*.py`: the exact laws above by SciPy `binom`
(not the code): goodness of fit of N at one half-life over many seeds to Binomial(N0, ½)
(chi-square on binned counts, threshold at a stated tiny false-alarm rate; fixed seeds make
the test deterministic); the step size does not change the law at integer half-lives (s = 1
against s = 50, two-sample test); mean over many runs against N0·2^(−t/T½) within an exact
binomial interval; the decay bookkeeping; N0 = 1 (each run survives one half-life with
probability ½); the half-life fit on N0 = 10⁶ within a delta-method bound; the band against
`binom.ppf`; replay identical for the same seed, different for another; inputs at limits;
refusals (work limit, zero/negative/non-finite, subnormal, booleans as ints); a corrupted
result to show each check can fail; the API (422s, golden run, replay exact, `test_registry`).

## Wiring and documents
Backend: `foundations/physics/decay/{__init__,schemas,core,model}.py`, routes in
`api/routes/foundations_physics.py`, `api/registry.py`, `api/outputs.py` union, golden run.
Frontend: `lib/api/models.ts`, `lib/export/tables.ts`, `lib/reference/overlay.ts` (no overlay,
with the reason), `lib/reference/compare.ts`, `lib/runs/pages.ts`,
`lib/foundations/decay/fields.ts`, `e2e/stored-fields.spec.ts`, the line on
`/foundations/physics`. Docs: ROADMAP Track A row, `IB_FOUNDATIONS.md` P10 status,
`SCIENTIFIC_VALIDATION.md` section, README, `LEARNING_GUIDE.md` chapter, `docs/briefs/A-P10.md`,
`docs/INDEX.md`. `docs/HANDOFF.md` is left to the merge (several open PRs rewrite it).

## Acceptance
- `cd backend && uv run pytest tests/foundations/physics tests/api -q`; ruff, ruff format,
  mypy; `make api-types` committed; `npx vitest run` for the new files; lint, prettier, tsc;
  Playwright `foundations-decay.spec.ts` and the stored-fields case; CI before the PR is ready.
- Yes/no: the defaults draw 20 faint runs around the expected curve and the band; the mean at
  one half-life is close to 500 and every check passes on the defaults; s = 1 and s = 50 give
  the same law at integer half-lives (tests); a request over the work limit shows the 422 reason
  on the page; a run reopens from the experiment log, compares and exports CSV.
