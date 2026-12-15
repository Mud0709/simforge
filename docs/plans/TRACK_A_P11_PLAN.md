# Track A plan, step P11: measurement uncertainty and graphing

Written 2026-12-14 for the IB Foundations (Track A) Physics module P11 (`docs/IB_FOUNDATIONS.md`
P11, shortlist rank 5). Inputs: that entry, "Model identities vs claims about the real world",
the P5/P9/P10 conventions (layout decision 34, `FoundationsInput`, presets endpoint), and the
seeded-RNG conventions of the other seeded models (PCG64(SeedSequence(seed)), `MAX_SEED`,
`statistical_test` checks with a stated false-alarm rate). Reviewed by three reviewers (maths and
statistics, IB physics, scope and wiring); their must-fix points are applied below. Track B is not touched: Phase 5
regression stays as planned; no Track B step depends on this module.

## Scope
**In:** two small models on one page `/foundations/physics/uncertainty` (minimal UI: Phase 7 is
undecided), plus a line on `/foundations/physics`:
1. `physics.foundations.uncertainty` v1.0.0, **propagation**: two measured quantities
   `a ± Δa`, `b ± Δb` and one operation (a + b, a − b, a × b, a ÷ b, aⁿ). It returns the IB
   rule's uncertainty with its steps (absolute, fractional, percentage), the exact worst case
   over the box `[a ± Δa] × [b ± Δb]`, the first-order "quadrature" spread, and a seeded Monte
   Carlo sample (histogram, mean, standard deviation). Endpoints `GET .../uncertainty/info`,
   `GET .../uncertainty/presets`, `POST .../uncertainty/simulate` (the Foundations verb).
2. `physics.foundations.graphing` v1.0.0, **graphing**: 3 to 50 data points `(x, y ± Δy)`. It
   returns the least-squares line (an extension, labelled), the steepest and shallowest straight
   lines that pass through every error bar (the IB maximum/minimum gradient lines, found
   exactly instead of "by eye"), the gradient and intercept with uncertainties, and whether any
   straight line fits through every bar. Endpoints `GET .../graphing/info`,
   `GET .../graphing/presets`, `POST .../graphing/simulate`.

**One PR, two slices.** P11 is one IB topic (Tool 3: uncertainties and graphing), so one PR;
it is built as slice 1 (propagation) then slice 2 (graphing), each with its own Acceptance.

**Out (stated on the page and in `IB_FOUNDATIONS.md`, so P11 is not claimed complete):**
x uncertainties (horizontal bars), linearising transforms (the page explains them in words; a
later version can add them), more than two quantities or chained operations, significant-figure
rounding rules (the page rounds the uncertainty to 1-2 s.f. as IB practice and says so), and any
free-text axis labels (no Foundations request takes user text; the page labels axes x and y).
Academic integrity, on the page: "If you use this for assessed work, check that your teacher
allows it, cite it, and make sure you can explain every step yourself." IB graphs often need
bars on both axes; the page says this version handles y bars only.

## Decisions (recommended options taken; the author may change any)
- **D1. Two models, one page.** The inputs share nothing (two numbers vs a table), so one
  model with a union would be two models in one schema. Each is small and validates on its own.
- **D2. Propagation inputs** (`FoundationsUncertaintyRequest(FoundationsInput)`, strict):
  `operation` ∈ {add, subtract, multiply, divide, power}; `a`, `delta_a`, `b`, `delta_b`
  (b ignored for power, still validated, documented), `exponent` n (power only; real in
  [−4, 4], n ≠ 0; default 2); `error_shape` ∈ {uniform, normal} (default uniform); `samples`
  int 10,000..1,000,000 (default 100,000; 10⁶ samples is about 16 MB of arrays, chosen on
  purpose); `seed` 0..2⁵³ − 1 (default 12345). Values |a|, |b| ≤ 1e12; uncertainties in
  [1e-30, 1e12] and at least 1e-6 × the value's size (a fractional uncertainty of at least
  one part per million: below that the samples quantise in floating point and the variance
  test fails). For multiply, divide and power: a ≥ 1e-12 (and b ≥ 1e-12 for divide) and
  fractional uncertainty ≤ 0.5 (each function is then monotonic on the box, so the worst case
  is at a corner, and every moment used is finite: at worst 1e48 for a⁻⁴). A **normal** shape
  is refused (422, with the reason) for divide and for non-integer or negative powers (the
  mean of 1/Y does not exist when Y is normal, so no standard deviation is defined), and for
  multiply and power above a fractional uncertainty of 0.2 (the variance test is far from its
  stated rate there: simulated P(z > 5) ≈ 1e-3 for x⁴ at σ = 0.5a, M = 1000).
- **D3. What each shape means.** Uniform: every value inside `a ± Δa` equally likely (a
  uniform reading of the stated range; the IB does not specify a distribution). Normal: Δa is taken as one standard
  deviation (σ = Δa), stated; then values outside ± Δa occur (about 32 %), so the worst-case
  box says nothing about them and that check is informational.
- **D4. The IB rule** (a first-order estimate of the worst case: exact for sums and
  differences, slightly under it for products and quotients): sum/difference `Δf = Δa + Δb`;
  product and quotient `Δf/|f| = Δa/|a| + Δb/|b|`; power `Δf/|f| = |n|·Δa/|a|`. Shown with each
  step: fractional (relative) and percentage uncertainties, then the absolute one. The subtract
  preset says outright that the uncertainties still add when the values are subtracted. The
  catalogue's "worst-case bound" wording is corrected to match.
- **D5. Exact worst case.** `f_min`, `f_max` over the four corners (two for power). Exact
  because on the allowed box every operation is monotonic in each variable (sums trivially;
  products, quotients and powers because a, b > 0 there). Reported: the interval and the
  largest deviation from the central value `max(f_max − f, f − f_min)`. For sums this equals
  the IB rule; for a product it is the IB rule plus Δa·Δb (proof below); for a quotient it is
  the IB rule × b/(b − Δb). The page says the IB rule is first order and by how much it differs.
- **D6. Quadrature (typical spread, first order):** `σ_f ≈ √((∂f/∂a·σ_a)² + (∂f/∂b·σ_b)²)`
  with σ = Δ/√3 (uniform) or Δ (normal). Labelled an approximation and "beyond the IB
  syllabus", as is the Monte Carlo standard deviation it is compared with. The example in the catalogue (x ± 1 plus y ± 1: IB 2, normal
  σ ≈ 1.41, uniform σ ≈ 0.82) is a test.
- **D7. Monte Carlo.** One PCG64 stream from `SeedSequence(seed)`: draw M values of a, then of
  b (b drawn for every operation, so the a-stream never depends on the operation). Returns the
  mean, standard deviation (ddof 1), min, max, and a 40-bin histogram over the sample range
  (counts only; ≤ 40 numbers). Replay exact on the same NumPy and platform (as the other
  seeded models); the golden run may need re-pinning elsewhere.
- **D8. Per-run checks.**
  - Rounding allowances use the scale `|a| + |b| + Δa + Δb` (for power, `|a|ⁿ`-sized: the
    largest corner), never |f|, which is near 0 for a subtraction of nearly equal values.
  - C1 (exact identity) uniform only: every sample lies in `[f_min, f_max]` (allowance 8 ulp of
    the scale). Normal: informational.
  - C2 (numerical diagnostic): for add/subtract the IB rule equals the exact worst case
    (|difference| ≤ 8 ulp of the scale); otherwise informational, stating the gap.
  - S1, S2 (statistical tests, asymptotic normal approximation): the sample mean and the sample
    variance against the mean, variance and fourth central moment of f computed by **Gauss
    quadrature of the centred integrand** (Gauss-Legendre, 64 × 64 nodes, for uniform;
    Gauss-Hermite, 40 × 40, for normal; centred as `f(a+u, b+v) − μ` with μ found first).
    Raw-moment formulas were rejected: they cancel catastrophically (review: (1000 ± 0.001) +
    (1000 ± 0.001) gave Var 1e-4 instead of 6.7e-7). On the allowed box every integrand is
    analytic and bounded away from its poles (fractional uncertainty ≤ 0.5), so the quadrature
    error is far below the statistical tolerance; labelled "computed by quadrature". z for the
    mean `(x̄ − μ)/√(Var/M)`; for the variance `(s² − Var)/√((μ₄ − Var²)/M)`. Pass when
    |z| ≤ 5. Nominal joint false-alarm rate about 1.1e-6; the real rate is higher for skewed
    cases at small M (simulated in review: uniform x⁻⁴ and a/b at fractional uncertainty 0.5
    near nominal; normal powers limited by D2), so the page and docs say "approximate,
    calibrated by simulation".
- **D9. Graphing inputs** (`FoundationsGraphingRequest`): `points`: list of 3..50
  `GraphPoint{x, y, delta_y}` (each a `FoundationsInput`, so the subnormal guard covers them),
  finite, |x|, |y| ≤ 1e12, `delta_y` in (0, 1e12]; at least two distinct x values, and the x
  spread (max − min) at least 1e-9 × max|x| (vertices are ill-conditioned below that); x values
  need not be sorted. No seed: deterministic.
- **D10. Least squares** (unweighted, ordinary): closed form `m = Sxy/Sxx`, `c = ȳ − m x̄`, with
  the standard errors from the residuals when n ≥ 3 (labelled "extension: not in the IB
  guide"). Weighted fits are out (Phase 5 has them in Track B).
- **D11. Maximum and minimum gradient lines, exactly.** The lines `y = mx + c` that pass
  through every bar satisfy `y_i − Δy_i ≤ m·x_i + c ≤ y_i + Δy_i` for all i: a convex polygon
  in the (m, c) plane (a linear program in two variables). The steepest and shallowest feasible
  m are attained at vertices, and every vertex is the line through one end of bar i and one end
  of bar j (i ≠ j, x_i ≠ x_j). Enumerate all such lines (at most 4·C(50,2) = 4,900), keep those
  that pass through every bar (allowance 1e-9 relative to the bar scale), take the largest and
  smallest m (ties: the largest/smallest c, so the result is unique). The pass-through allowance
  is 1e-9 × max(|y_i| + Δy_i, |m·x_i| + |c|), so large values with small bars do not fail by
  rounding. If none is feasible: "no straight line passes through every error bar"; the page
  says the data or the uncertainties are inconsistent with a straight line, and shows a
  **fallback** labelled as such: the lines through opposite ends of the first and last bars
  (by x), the usual by-eye construction. The exact method can give a different range from
  drawing by eye; the page says so. Uncertainties as IB practice: `Δm = (m_max − m_min)/2`,
  and also the other convention students meet, the largest gap `max(|m_max − m_LS|,
  |m_LS − m_min|)`; both labelled conventions (the guide does not fix one). `Δc =
  |c(m_max line) − c(m_min line)|/2` (the IB convention, not the full range of c over all lines
  that fit; it grows the further x = 0 is from the data, and means something only if x = 0 is
  physically meaningful). Percentage uncertainty of the gradient shown.
- **D12. Graphing checks.** G1 (numerical diagnostic): least-squares residuals sum to 0 and are
  orthogonal to x (relative to the scale). G2 (exact identity with allowance): the max and min
  lines pass through every bar. G3 (informational): whether the least-squares line passes
  through every bar (when it does, m_min ≤ m_LS ≤ m_max, also checked).
- **D13. Display and rounding.** Values are returned unrounded; the page shows the answer with
  the uncertainty rounded to 1 s.f. (2 if the leading digit is 1) and the value to the same
  decimal place, labelled "a common convention (the IB asks for an appropriate number of
  significant figures)". Rounding is display only. Percentage uncertainty is shown with every
  result.
- **D14. Presets** (made-up example data, labelled so): propagation: "area of a rectangle"
  (multiply, 12.0 ± 0.1 by 5.0 ± 0.1), "difference of nearly equal lengths" (subtract,
  10.5 ± 0.1 − 10.0 ± 0.1: large percentage uncertainty), "period squared" (power n = 2,
  1.52 ± 0.05). Graphing: "spring extension" (5 points, a line fits), "no line fits" (one
  outlier with small bars, showing the fallback), "pendulum, linearised" (T² against L, with
Δ(T²) = 2(ΔT/T)·T² from the power rule: links the two halves and shows linearising without a
transform feature).

## Proofs the tests rely on (model identities)
- **Sum:** `(a ± Δa) + (b ± Δb)` has extremes `a + b ± (Δa + Δb)`: the IB rule is exact.
- **Product, a, b > 0:** `(a + Δa)(b + Δb) − ab = aΔb + bΔa + ΔaΔb` and
  `ab − (a − Δa)(b − Δb) = aΔb + bΔa − ΔaΔb`, so the largest deviation is
  `|ab|(Δa/a + Δb/b) + ΔaΔb`: the IB rule plus the neglected second-order term.
- **Quotient, a, b > 0, Δb < b:** max `(a + Δa)/(b − Δb)`; its deviation
  `(aΔb + bΔa)/(b(b − Δb))` = IB rule × b/(b − Δb) ≥ the deviation at the min.
- **Power:** `xⁿ` is monotonic on x > 0, so the extremes are at the ends; the IB rule
  `|n|Δa/a` is the first-order term.
- **Moments:** for independent X, Y: `E[(X ± Y)ᵏ] = Σ C(k,j) E[Xʲ] E[(±Y)^{k−j}]`,
  `E[(XY)ᵏ] = E[Xᵏ]E[Yᵏ]`, `E[(X/Y)ᵏ] = E[Xᵏ]E[Y^{−k}]`.
- **Bounded LP:** with two distinct x values, every feasible line is pinned between two bars,
  so |m| ≤ (span of y ends)/(x gap): the feasible polygon is bounded and its extreme slopes are
  at vertices.

## Hand-worked examples
- (10 ± 0.1) × (5 ± 0.2), uniform: f = 50, IB 50(0.01 + 0.04) = 2.5 (5 %); exact max
  10.1 × 5.2 = 52.52 (deviation 2.52), min 47.52 (2.48). σ_a = 0.0577, σ_b = 0.1155; exact
  Var = (100 + 1/300)(25 + 1/75) − 2500 = 1.416711, σ = 1.19026; quadrature 1.19024.
- (x ± 1) + (y ± 1): IB 2; σ = √2 ≈ 1.414 (normal), √(2/3) ≈ 0.816 (uniform).
- Graph: x = 1..5, y = 2.1, 3.9, 6.2, 7.8, 10.1, Δy = 0.3 each: least squares m = 1.99,
  c = 0.05; the max/min lines and Δm are computed in the test by an independent LP
  (`scipy.optimize.linprog`).

## Tests (independent references, written apart from the build)
`tests/foundations/physics/test_uncertainty_model.py`, `test_graphing_model.py`,
`tests/api/test_foundations_uncertainty_api.py`:
- IB rule against hand values (the examples above, the presets); every operation.
- Worst case against a brute-force grid over the box (201 × 201 points) and the closed forms
  above; product = IB + ΔaΔb; quotient factor b/(b − Δb).
- Monte Carlo mean and variance against exact moments computed in the test with `fractions`/
  `mpmath`-free closed forms or `scipy.integrate.quad` (named), over several seeds; the
  catalogue's 1.41/0.82 example; the 10⁶-draw sampled check of the catalogue (2.518 within
  [2.48, 2.52] bounds).
- Refusals: normal + divide, normal + n = 0.5 or −1, normal above 0.2 fractional, a ≤ 0 or
  a < 1e-12 for multiply, fractional uncertainty > 0.5 or < 1e-6, Δ ≤ 0 or > 1e12, non-finite,
  booleans, subnormals (also inside graph points: `test_foundations_physics_subnormals.py`),
  samples out of range, seed. A limits test runs the extreme allowed corners (largest values,
  a⁻⁴ at a = 1e-12, (1000 ± 0.001) + (1000 ± 0.001)) and every check passes.
- The sampled worst-case example: the largest Monte Carlo deviation for (10 ± 0.1)(5 ± 0.2) is
  above 2.48 and at most 2.52 + allowance (not pinned to a draw).
- Graphing: least squares against `numpy.polyfit`; max/min lines against `scipy.optimize.linprog`
  (maximise and minimise m) on random feasible data sets (fixed seeds) and the hand example; the
  infeasible preset gives null with the reason and the fallback lines; Δm (both conventions)
  and Δc; unsorted x; two repeated x values plus one other; all x equal refused; 3 and 50
  points; values near 1e12 with bars of 1e-3 still fit.
- Checks can fail: corrupted outputs make C1, C2, S1/S2, G1, G2 fail (as the other modules).
- API: 422s with readable reasons, presets, golden runs for both models, replay exact,
  `test_registry` cases.

## Wiring and documents
Backend: `foundations/physics/uncertainty/{__init__,schemas,core,model}.py` and
`foundations/physics/graphing/{__init__,schemas,core,model}.py`; routes, presets, headlines and
the `UNCERTAINTY`/`GRAPHING` entries in `api/routes/foundations_physics.py`; `api/registry.py`; `api/outputs.py` union; golden runs.
Frontend: `lib/api/client.ts`, `lib/api/models.ts`, `lib/export/tables.ts`,
`lib/reference/compare.ts` (summary fields; the point list shows as one input cell, plus the
number of points as a summary), `lib/runs/pages.ts` (both ids map to the one page; each lab's
`useReopenedRun` names the other model in `elsewhere`, tested in e2e), `schema.d.ts` and
`openapi.json` from `make api-types`, `lib/foundations/uncertainty/fields.ts`, components
`UncertaintyLab.tsx`/`UncertaintyResults.tsx` and `GraphingLab.tsx`/`GraphingResults.tsx`
(editable table of points), page, physics-page card, `e2e/foundations-uncertainty.spec.ts`,
stored-fields cases. Docs: ROADMAP Track A table (`P11 ✅`, Track B rows untouched);
`IB_FOUNDATIONS.md` P11 status, the shortlist and the corrected "worst-case" wording;
`ARCHITECTURE.md` (a P11 bullet under decision 34: two models on one page, the API table
rows); `SCIENTIFIC_VALIDATION.md` section; README;
`LEARNING_GUIDE.md` chapter F6; `docs/briefs/A-P11.md`; `docs/INDEX.md`; `docs/HANDOFF.md`.

## Acceptance
Slice 1 (propagation): its model and API tests, registry, golden and replay; ruff, mypy.
Slice 2 (graphing): the same for graphing, then the page and docs. The whole step:
- `cd backend && uv run pytest tests/foundations/physics/test_uncertainty_model.py
  tests/foundations/physics/test_graphing_model.py tests/api/test_foundations_uncertainty_api.py
  tests/api/test_registry.py tests/api/test_golden_digests.py tests/api/test_replay.py -q`;
  ruff, ruff format, mypy; `make api-types` committed; Vitest for the new components; lint,
  prettier, tsc; Playwright `e2e/foundations-uncertainty.spec.ts` and the stored-fields cases;
  `python3 scripts/doc_index.py`, `python3 scripts/check_excerpts.py`; GitHub CI green.
- Yes/no: the default propagation shows IB 2.5 (5 %), exact 2.52 and a histogram whose
  standard deviation is near 1.19 for (10 ± 0.1)(5 ± 0.2); normal + divide shows the 422
  reason on the page; the default graph draws the bars, the least-squares line and the max/min
  lines with Δm; the "no line fits" preset says so; runs reopen from the experiment log,
  compare and export CSV.

## Changes during the build (2026-12-15)
- **Two pages, not one:** `/foundations/physics/uncertainty` and `/foundations/physics/graphing`,
  each with its own Workspace, so reopening a run needs no cross-model `elsewhere` handling.
- **Booleans refused** in every float input (`strict=True`): pydantic otherwise reads `true` as 1.
- **Whole-step review fixes:** graphing works in centred x (x − x̄), so data far from x = 0 gets
  no false slack or rounding; x spread at least 1e-100 (Sxx underflow); a power needs
  |n|·Δa/a ≥ 1e-6; the replay tolerance has an absolute term scaled to the run; the page says
  "maximum/minimum gradient" (correct for negative gradients) and sends only the fields the
  operation shows.
