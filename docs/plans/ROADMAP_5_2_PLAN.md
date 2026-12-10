# Roadmap 5.2 plan: exploration of the cleaned table (`quant.data.explore`)

Status: **plan, reviewed** (2026-12-10; 3 angles by 2 fresh reviewers, must-fix applied: per-file NIST bounds from the input rounding, the subset rule, the order used for r₁, the row-order reference). Phase plan row 5.2; capability map "Exploration, Core:
scatter matrix, time plots". Summary statistics are 1.3's (already tested against exact rational
arithmetic) and are reused, not re-implemented.

## Scope
**In:** a scatter matrix of up to 8 numeric columns; time plots of numeric columns against a date
column, with gaps and repeated timestamps marked; per numeric column the 1.3 summary plus the lag-1
autocorrelation in a stated order; NIST StRD univariate certified values as references for the
mean, standard deviation and lag-1 autocorrelation. **Out:** correlation coefficients and their
intervals (5.3), smoothing or trend lines (5.5), resampling to a regular calendar (5.5).

## Before deciding
- A scatter matrix of n rows draws n points per panel. At 50,000 rows a browser chart stalls and
  the response would be megabytes, so the points shown are a **stated subset**. A row is
  *complete* when every chosen column is valid in it; with n complete rows, k = ⌈n/5,000⌉ and
  the complete rows at positions 0, k, 2k, … (in the cleaned table's order) are shown, an exact
  deterministic rule (no random draw), with "every k-th complete row" on the page. Only complete
  rows are drawn (no nulls). Counts and statistics always use every row. Time plots follow the
  same rule with 10,000 points; gaps are always found from every row.
- The lag-1 autocorrelation r₁ = Σₜ(xₜ − x̄)(xₜ₊₁ − x̄) / Σₜ(xₜ − x̄)² (NIST's definition, the
  standard biased estimator, Box and Jenkins) depends on the **order** of the rows. It is reported
  in time order when a date column is chosen (rows sorted stably by it, so tied timestamps keep
  their table order, and rows with a missing or invalid date left out of r₁ too, which can make
  its mean differ from the summary's), otherwise in table order, and the page says which. Missing
  values break the sequence: the numerator sums adjacent pairs where both values are valid, the
  denominator all valid values, both centred on 1.3's mean of those values; the pair count is
  shown (a convention, stated). r₁ is null with fewer than 3 valid values, no pairs, or zero
  variance.
- Time plots need sorted, valid dates. Rows with a missing or invalid date are left out and
  counted. A **gap** is an interval longer than 1.5 × the median interval between consecutive
  distinct timestamps (a heuristic, labelled so; daily data with weekends missing will show
  weekend gaps, which is the point); repeated timestamps are counted, not merged. With fewer than
  2 distinct timestamps there is no median interval and no gap. At most 100 gaps are listed, with
  the total count.

## Decisions
- **D1. Model** `quant.data.explore` v1.0.0, `POST /api/v1/quant/data/explore`; the request is
  5.1's (source, options, recipe) plus `columns` (0-8 numeric column names; empty = the first 8
  numeric columns) and `time_column` (a date column name or null).
- **D2. Response:** per chosen column its 1.3 `NumericSummary`, r₁ (null when fewer than 3 valid
  values or zero variance) with its order and pair count; the scatter subset (row numbers of the
  original file, values per column, `null` where missing), `k`, the complete-pair count per pair
  of columns; when a time column is set, the sorted ISO timestamps, the values per column, the gaps
  (start, end, length in days) and the count of repeated timestamps and of rows left out.
- **D3. Statistics** reuse `quant/profiling/statistics.py: numeric_stats`; r₁ is new code in
  `quant/data/explore.py`, summed with `math.fsum` after centring (NumAcc4's values differ only in
  the 9th digit, so naive sums lose them).
- **D4. Checks per run:** shown points equal the stated subset rule; complete-pair counts are at
  most each column's valid count; time-plot rows + left-out rows = rows.
- **D5. The page** `/quant/explore`: the dataset and recipe from the shared Quant context (5.1),
  column and time-column pickers, a Plotly `splom` and a line chart per column with gaps shaded.

## Reference results (independent of the code)
1. NIST StRD univariate, the nine files PiDigits, Lottery, Lew, Mavro, Michelso and NumAcc1-4
   (`backend/tests/quant/nist/`): mean, s and r₁ against the certified values read from the files,
   by log relative error (LRE, digits correct). The ceiling is set by the input, not the method:
   reading each decimal as the nearest double moves NumAcc3-4's s by about ε·|x|/s ≈ 1e-16 ×
   1e7 / 0.1 ≈ 1e-8 relative (s LRE ≈ 9.5 and 8.3 even in exact arithmetic on those doubles). So
   the test computes, in exact `Fraction` arithmetic on the same doubles, each statistic's LRE
   against the certified value (the ceiling C), and requires the code's LRE ≥ min(13, C − 0.5):
   the code may lose at most half a digit beyond what the inputs allow. Separately, the code
   agrees with that exact computation to ≥ 13 digits (the method's own accuracy). A bound that
   fails is investigated, never loosened to pass.
2. r₁ of a hand-worked series (1, 2, 3, 4: r₁ = 0.25) and of an alternating series (1, −1, 1, −1:
   r₁ = −0.75), both by hand in exact fractions.
3. r₁ with a missing value in the middle, by hand from the stated convention.
4. The scatter subset at n = 5,001 complete rows (k = 2, rows 0, 2, …, 5,000) and n = 5,000
   (k = 1), with incomplete rows interleaved; gaps on a hand-built daily series with one missing
   week; no gap with one distinct timestamp.
5. Row order: permuting the rows leaves the mean and s unchanged and changes r₁ (a hand case);
   r₁ in time order with a tie and a missing date, by hand.

## Slices (test-first with `tdd`)
### Slice 1: model, NIST references (risky: scientific core; main session builds, tests written first)
`quant/data/explore.py`, `schemas.py` additions, model.
**Acceptance:** `cd backend && uv run pytest tests/quant/data/test_explore.py -q` passes, with all
nine NIST files at the stated LRE bounds and references 2-4; mypy and ruff clean.

### Slice 2: API, registry, golden, contract (risky: inputs and limits)
Route, registry entry (inputs as 5.1 plus the chosen columns as **positions in the cleaned
table**, never names, which are file content; rebuild maps positions back to names by loading the
cleaned table, resolved when `columns` is empty), `replay_needs_recipe` as 5.1, golden run, types.
**Acceptance:** `cd backend && uv run pytest tests/api/test_quant_explore_api.py
tests/api/test_registry.py -q -k "explore or every_model"` passes; a non-numeric column, a
non-date time column, a repeated column and 9 columns give 422; a saved run's inputs and summary
hold no column name; the largest response (2 MiB file, 8 columns, time plot) is measured and
recorded.

### Slice 3: the page (routine)
`/quant/explore`, `ExploreLab`, Vitest and `frontend/e2e/quant-explore.spec.ts`.
**Acceptance:** `cd frontend && npx vitest run src/components/ExploreLab.test.tsx` and
`npx playwright test e2e/quant-explore.spec.ts` pass; lint, Prettier and `tsc` clean.

### Slice 4: docs (routine)
Guide Part 11, `SCIENTIFIC_VALIDATION.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `README.md`, brief.
**Acceptance:** `python3 scripts/check_excerpts.py` and `python3 scripts/doc_index.py` clean; the
full `scripts/check.sh --e2e` passes in GitHub CI (the author's choice of 2026-12-10: local full
runs are too slow in the cloud).

## Forks for the author (recommended option taken)
1. Many rows: (a) **every k-th row, stated**; (b) a seeded random sample; (c) all points.
2. Gap rule: (a) **1.5 × the median interval, labelled heuristic**; (b) a user-set interval.
3. Column choice in saved runs: (a) **stored as positions in the cleaned table**; (b) by name.
