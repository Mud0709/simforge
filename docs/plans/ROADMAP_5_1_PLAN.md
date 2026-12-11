# Roadmap 5.1 plan: cleaning recipes and the shared data layer (`quant.data.clean`)

Status: **plan, reviewed** (2026-12-10, with the phase plan; 3 reviewers, must-fix applied: date
bounds through 1.3's own date rule, the date key type, the recipe's size against the body limit,
the recipe kept out of stored data, a docs Acceptance block). Pandas is approved (phase fork 1,
2026-12-10).

## Scope
Phase plan row 5.1; capability map "Data, Core: cleaning as a replayable recipe". **Out:** mean or
median filling (phase fork 4), derived columns (returns and differences belong to 5.5), joins of
several files, filling within groups, storing uploads or recipes, downloading the cleaned file
(Phase 7's report export).

## Before deciding
- 1.3 already turns bytes into a table of **text cells** with strict, tested rules for what a
  cell is (`quant/profiling/parsing.py`, `inference.py`) and profiles that table
  (`model.py: _profile_column`, duplicates in `statistics.py: duplicate_rows`). The recipe works
  on that same text table, so a cleaned table is again a 1.3 table and its profile is 1.3's
  profile, not a second implementation of it.
- Users refer to columns by **name** (names are unique after 1.3's header check); a recipe built
  for one file that names a missing column is refused with the step number and the name.
- A recipe is data: a JSON list of typed operations. It names columns and holds values taken
  from the file, so it is treated like the file itself (D6).

## Decisions
- **D1. The operations** (each a `StrictModel` with `op` as discriminator; at most 30 per recipe):

  | op | fields | rows kept or cells changed |
  |---|---|---|
  | `select_columns` | `columns` (names, in the order wanted) | keeps only these, in this order |
  | `drop_columns` | `columns` | removes these |
  | `rename_column` | `column`, `to` (non-empty, ≤ 200 characters, unique) | header only |
  | `set_type` | `column`, `type` (numeric, date, categorical) | none; as 1.3's override, values that do not fit become *invalid* |
  | `drop_missing` | `columns` (empty = every column), `include_invalid` (default true) | drops rows missing (or invalid) in any listed column |
  | `fill_missing` | `column`, `value` | missing cells (not invalid ones) get `value`, which must be valid for the column's type |
  | `forward_fill` | `column` | a missing cell copies the previous row's value (D3) |
  | `filter_range` | `column`, `min`, `max` (either may be null, not both; numbers for numeric, 1.3 dates for date columns; `min` ≤ `max`), inclusive | keeps rows in range; rows missing or invalid in that column are dropped and counted separately |
  | `filter_categories` | `column`, `values`, `keep` (true keeps them, false drops them) | exact text match after trimming, as 1.3 |
  | `drop_duplicates` | none | drops rows identical to an earlier row, 1.3's definition (exact text) |
  | `sort` | `column`, `descending` (default false) | stable sort by the typed value; missing and invalid rows last in both directions, in their current order |

- **D2. Each operation is logged**: step number, op, rows before and after, cells changed, and a
  plain note (for example "fill_missing changes counts, the mean and every spread computed
  later: 12 cells now hold 0"). Counts are exact. Text echoed in notes (names, values) is cut to
  1.3's display length (`MAX_DISPLAY_CHARS`, 120) with "…".
- **D3. Order-dependent operations are guarded.** `forward_fill` is refused unless an earlier
  `sort` by a **date** column is still in force (no later `sort`, filter or duplicate drop has
  changed the order: filters keep order, so they are allowed). Rows whose sort key is missing or
  invalid (sorted last) are never filled. Its note says it assumes one ordered series (rows from
  several entities sharing timestamps would be filled across each other) and that carried
  values create zero changes, lower measured volatility and raise lag-1 autocorrelation in 5.5.
  It is done with an index mask in NumPy, not pandas' `ffill` (which fills only NaN and can warn).
  `drop_duplicates` keeps the first occurrence in the current order.
- **D4. Pandas holds the table during the recipe.** A `DataFrame` of `object` dtype whose every
  cell is a Python `str` (a test asserts this after every operation, and that unfilled missing
  cells keep their original marker text), so cells stay byte-identical. Pandas' own CSV reading,
  type guessing and missing-value handling are not used.
- **D5. Typing through the recipe.** Each column's 1.3 typing is computed once, then permuted with
  the rows (`take`) after sorts and filters, and recomputed only for a column whose cells change
  (fill) or whose type is set. Types are **re-inferred on the current rows** unless `set_type`
  fixed them (so a mixed column can become numeric after its text rows are dropped; the log says
  when a column's inferred type changes). Typed keys: numbers as float64 (integers beyond 2⁵³
  compare as their nearest double, noted); dates as **int64 microseconds** from 1.3's own
  `parse_date` (naive, valid from year 1 to 9999), never pandas `datetime64[ns]`.
  `filter_range` bounds on a date column must pass 1.3's `classify` as `Kind.DATE` (so time zones,
  which 1.3 rejects, are refused with a 422); a date-only `max` includes that whole day
  (comparison is `< next day 00:00`), a `max` with a time is exact.
- **D6. Stored data: the recipe is treated like the file.** The request carries the recipe; the
  input hash covers it; but a saved run stores only the recipe's SHA-256 and its operation count,
  like the file's hash (1.3 stores no column names or values on purpose). Replay needs the file
  and the recipe JSON again, and checks both hashes before running (`replay_needs_file`, extended
  to say the recipe is needed too).
- **D7. The shared loader** `quant/data/table.py: load_table(source, options, recipe) ->
  CleanTable` returns the cleaned header, rows, row provenance (the original 1-based data row of
  each kept row), the per-column typing, the log, and accessors `numeric(name) -> (values: float64
  array, valid: bool array)`, `dates(name)` (int64 µs and validity) and `categories(name)`. Every
  later Phase 5 model calls it.
- **D8. The response** reuses 1.3's pieces: `dataset` (identity: hash, size, source), `recipe_log`,
  the cleaned table's `columns` (`ColumnProfile`), `duplicates`, `preview` (first 20 cleaned rows
  with their original row numbers), and `checks`. Model `quant.data.clean` version `1.0.0`;
  `POST /api/v1/quant/data/clean`; `save_experiment` opt-in.
- **D9. Checks per run**: rows in minus rows dropped by each step equals rows out (exact); every
  column's missing + invalid + valid = rows (as 1.3); after `drop_duplicates` with no later
  change, zero duplicates; after `drop_missing` on a column, zero missing there; the cleaned
  profile's 1.3 checks all pass.
- **D10. Limits.** The 1.3 file limits; at most 30 operations; names, values and `to` at most 200
  characters; at most 100 names or values per list; the **whole recipe at most 32 KiB** as
  canonical JSON (a 422 naming the limit), and `MAX_REQUEST_BYTES` raised by that 32 KiB so a
  maximal file with a maximal recipe is a 422 or a result, never a bare 413. The cleaned table must
  keep at least one column; zero rows is allowed and said plainly. Work: the plan's `WorkBudget`
  charge was dropped after measuring (2026-12-10, cloud CPU): the worst accepted requests (a
  2 MiB file of 49,000 × 20 or 10,000 × 100 cells, 30 sorts, fills and filters) took 1.2-1.9 s,
  because each distinct cell text is classified once and kinds are permuted with the rows. The
  file limit already bounds the work below the 5 s target; a budget would refuse nothing.
- **D11. The page**: `/quant/datasets` gains a "Clean" section below the profile: a list of steps
  (add, edit, remove, move up or down), Apply, the log table and the cleaned profile (the existing
  result components). The chosen file, options and recipe live in a `QuantDataProvider` context in
  `app/quant/layout.tsx`, in browser memory only (lost on reload, as decision 13 intends), so
  later Quant pages reuse them (phase Q7). The recipe can be copied as JSON and pasted back.

## Reference results (independent of the code)
Hand-built tables of 3-8 rows with the expected table written out by hand in the test, one per
operation and one per refusal, plus: (1) the cleaned profile equals 1.3's `run()` on the
hand-cleaned CSV bytes with the recipe's `set_type` steps passed as 1.3 overrides (same columns,
counts, statistics); (2) an empty recipe gives 1.3's profile exactly; (3) `select_columns` then
`rename_column` equals renaming then selecting the new name; (4) sorting: ties keep their order
ascending and descending, `2024-01-01` and `2024-01-01T00:00` tie, missing and invalid go last in
both directions; (5) a date-only `max` keeps `2024-01-31 15:00`. **Determinism only, labelled
so:** replaying a recipe gives the same output digest; `drop_duplicates` and `drop_missing` are
idempotent.

## Slices (test-first with `tdd`)
### Slice 1: recipe engine and loader (risky: uploads and inputs; `test-writer`, main session builds)
`uv add pandas` and `uv add --dev pandas-stubs`; `quant/data/recipe.py` (operation schemas),
`quant/data/clean.py` (apply, log), `quant/data/table.py` (D7).
**Acceptance:** `cd backend && uv run pytest tests/quant/data -q` passes; every D1 operation has a
hand-built test and a refusal test (unknown column, a fill value of the wrong type, forward fill
without a date sort, `min > max`, a date bound with a time zone); references (1)-(5) pass; the
all-`str` invariant is asserted after every operation; `uv run mypy src` and `uv run ruff check`
are clean.

### Slice 2: model, API, registry, golden run (risky: inputs, limits, stored data; `/security-review`)
`quant/data/model.py`, `schemas.py`; route in `api/routes/quant.py`; registry entry storing the
recipe hash only (D6); outputs union; a golden run on the `messy_survey` sample with a 4-step
recipe; OpenAPI and `schema.d.ts` regenerated; the worst case measured and the work limit set.
**Acceptance:** `cd backend && uv run pytest tests/quant tests/api -q` passes; an oversized recipe,
an unknown op, a non-finite range bound and a missing column each give 422 naming the step; a
2 MiB file with a 32 KiB recipe is accepted or refused with 422, never 413; a saved run's stored
inputs contain no column name or value from the recipe (a test reads the database row); the
contract is current (`cd backend && uv run python scripts/export_openapi.py`, then
`git diff --exit-code` on the generated files); the measured worst case is recorded in
`SCIENTIFIC_VALIDATION.md`.

### Slice 3: the page (routine; `test-writer`, main session builds)
`QuantDataProvider`, `RecipeEditor`, the Clean section; Vitest for the editor (add, move, remove,
copy and paste JSON) and a Playwright spec `frontend/e2e/quant-clean.spec.ts` (sample, three
steps, Apply, the log and the cleaned counts shown).
**Acceptance:** `cd frontend && npm run test -- RecipeEditor QuantLab` passes; `npx playwright test
e2e/quant-clean.spec.ts` passes; `npm run lint`, Prettier and `npx tsc --noEmit` are clean.

### Slice 4: docs (routine)
Quant guide chapter (Part 8, recipes: why not edit in place, what filling does to statistics),
`SCIENTIFIC_VALIDATION.md`, `ARCHITECTURE.md` (the data layer; decision 13 extended to recipes),
`ROADMAP.md`, `README.md`, a brief in `docs/briefs/`.
**Acceptance:** `python3 scripts/doc_index.py` leaves the index unchanged on a rerun;
`python3 scripts/check_excerpts.py` passes; GitHub CI (the full `scripts/check.sh --e2e` job) is
green on the PR.

## Risks
- Pandas silently converting text: D4's invariant test.
- A recipe that drops every row: allowed, said plainly, and later models refuse an empty table.
- Large uploads × long recipes: D10's measured limit.

## Not done (review items, worth doing later)
Filling within groups (several entities in one file); a per-column order other than a date for
forward fill (numeric sequence numbers).

## Forks for the author (recommended option taken)
1. Mean or median filling: (a) **not offered** (phase fork 4); (b) offered with a warning.
2. Columns named by (a) **name**; (b) position (stable across renames, but harder to read).
3. Forward fill (a) **only after a date sort still in force**; (b) any time, trusting the file.
4. Saved runs store (a) **the recipe's hash only, replay asks for the recipe again**; (b) the
   recipe itself (column names and values from the file in the database; needs a security
   review of the experiments page).
