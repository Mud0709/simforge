# SimForge Quant Research Lab learning guide

**Who this is for:** an IBDP1 student building SimForge who wants to *understand* how the
Quant Research Lab reads data and summarises it, well enough to explain and change the code.

**What it covers:** the dataset profile (`quant.dataset_profile` v1.0.0, roadmap step 1.3),
the first Quant Lab feature. Every number in a worked example was computed by running the
code on the bundled samples; every quoted code excerpt is checked against the real file by a
script.

**Companion guides:** [LEARNING_GUIDE.md](LEARNING_GUIDE.md) covers the Physics Lab and the
shared engineering (floating-point numbers, tests as evidence, how a request travels through
the app); [ECONOMY_LEARNING_GUIDE.md](ECONOMY_LEARNING_GUIDE.md) covers the Economy Lab. This
guide links to them instead of repeating them.

---

## How to use this guide

| Tag | Meaning |
|---|---|
| **[IB Maths]** | IB Maths AA/AI statistics: mean, standard deviation, quartiles, histograms |
| **[IB CS-ish]** | Ideas from computing: text encodings, parsing, hashing |
| **[Beyond IB]** | University-level or professional practice, built from intuition first |

Each part is short and ends with a **checkpoint**: answer it *before* moving on. Exercises are
in Part 8, without solutions on purpose: send me your working and I'll give feedback.

### Contents
- [Part 0 — What the Quant Lab does now, and where it is going](#part-0--what-the-quant-lab-does-now-and-where-it-is-going)
- [Part 1 — The journey of a file](#part-1--the-journey-of-a-file)
- [Part 2 — Parsing: from bytes to a table of text](#part-2--parsing-from-bytes-to-a-table-of-text)
- [Part 3 — Type inference: what is each value?](#part-3--type-inference-what-is-each-value)
- [Part 4 — Missing values and duplicates](#part-4--missing-values-and-duplicates)
- [Part 5 — The statistics, and two numerical traps](#part-5--the-statistics-and-two-numerical-traps)
- [Part 6 — Validation, security and privacy decisions](#part-6--validation-security-and-privacy-decisions)
- [Part 7 — What was reused, and what was not](#part-7--what-was-reused-and-what-was-not)
- [Part 8 — Exercises](#part-8--exercises)
- [Part 9 — IB Foundations Q1: describing data the IB way](#part-9--ib-foundations-q1-describing-data-the-ib-way)
- [Part 10 — Cleaning recipes (roadmap 5.1)](#part-10--cleaning-recipes-roadmap-51)
- [Part 11 — Exploring the cleaned table (roadmap 5.2)](#part-11--exploring-the-cleaned-table-roadmap-52)
- [Part 12 — Correlation, and how far to trust its interval (roadmap 5.3)](#part-12--correlation-and-how-far-to-trust-its-interval-roadmap-53)
- [Part 13 — Regression with honest standard errors (roadmap 5.4)](#part-13--regression-with-honest-standard-errors-roadmap-54)
- [Part 14 — Time series: memory, stationarity and seasons (roadmap 5.5)](#part-14--time-series-memory-stationarity-and-seasons-roadmap-55)
- [Part 15 — Forecasting, and scoring forecasts honestly (roadmap 5.6)](#part-15--forecasting-and-scoring-forecasts-honestly-roadmap-56)
- [Part 16 — Backtesting a trading rule honestly (roadmap 6.1)](#part-16--backtesting-a-trading-rule-honestly-roadmap-61)
- [Part 17 — Out-of-sample testing, and how sure a Sharpe ratio is (roadmap 6.2)](#part-17--out-of-sample-testing-and-how-sure-a-sharpe-ratio-is-roadmap-62)
- [Part 18 — Overfitting: why the best backtest flatters, and how to deflate it (roadmap 6.3-6.4)](#part-18--overfitting-why-the-best-backtest-flatters-and-how-to-deflate-it-roadmap-63-64)
- [Part 19 — IB Foundations Q2: can one thing predict the other?](#part-19--ib-foundations-q2-can-one-thing-predict-the-other)
- [Part 20 — IB Foundations Q3: how many tries until luck evens out?](#part-20--ib-foundations-q3-how-many-tries-until-luck-evens-out)
- [Part 21 — IB Foundations Q1 again: data in classes](#part-21--ib-foundations-q1-again-data-in-classes)
- [Part 22 — IB Foundations Q4: how much does a clue change the chance?](#part-22--ib-foundations-q4-how-much-does-a-clue-change-the-chance)
- [Part 23 — IB Foundations Q5: is this game worth playing?](#part-23--ib-foundations-q5-is-this-game-worth-playing)
- [Part 24 — IB Foundations Q6: can a few students speak for a school?](#part-24--ib-foundations-q6-can-a-few-students-speak-for-a-school)
- [Part 25 — IB Foundations Q7: from a probability back to a value](#part-25--ib-foundations-q7-from-a-probability-back-to-a-value)
- [Changelog](#changelog)

---

## Part 0 — What the Quant Lab does now, and where it is going

Before you can analyse data you have to know what is in it. Real files are messy: a number
written as `1,200`, a date that could be 1 February or 2 January, "NA" meaning "not
available" in one column and Namibia in the next. A *profile* answers, honestly, "what did
we actually read?":

- how many rows and columns, and what type each column is (and *why* it was given that type);
- how many values are missing, and how they were written;
- how many rows are exact duplicates;
- descriptive statistics, a preview and two charts.

**Descriptive, not inferential.** Every number describes the rows in this file. Nothing here
estimates a population, tests a hypothesis or predicts anything; those come in Phase 5 with
confidence intervals and stated assumptions. Mixing the two up is one of the commonest errors
in data work: a sample mean is a fact about the sample, and only becomes evidence about a
population once you add assumptions about how the sample was drawn.

**Where it goes next** (see `ROADMAP.md`): run replay (1.4), then cleaning recipes, correlation,
regression, time series (Phase 5), and backtesting with overfitting checks (Phase 6).

**Checkpoint 0:** a profile says the mean age in a survey file is 38.3. Write one sentence
that claims only what the profile supports, and one that claims more than it supports.

---

## Part 1 — The journey of a file

Intuition first. You pick `survey.csv`. What happens?

1. **Browser.** The page reads the file's *bytes* and encodes them as base64 text
   (`lib/quant/upload.ts`). It does not send the file name: the server doesn't need it.
2. **Size guard.** Before FastAPI reads the request, a small middleware checks its size
   (`api/body_limit.py`). Too big: 413, and nothing more is read.
3. **Schema.** The JSON is validated like every SimForge request (`StrictModel`: unknown
   fields rejected, limits enforced). The options are put in a *canonical* form (Part 6).
4. **Pure profile** (`quant/profiling/`): decode → parse → type each column → statistics →
   checks. No HTTP, no database, no disk.
5. **Response.** The profile goes back to the browser. The bytes are gone from the server.
   If you ticked "save", the experiment log gets the file's hash, size, settings and counts:
   no rows of data.

Four small modules, one job each:

| File | Job | Knows about |
|---|---|---|
| `parsing.py` | bytes → table of text cells, or a clear error | CSV rules, encodings |
| `inference.py` | what kind of value each cell is; each column's type | text patterns |
| `statistics.py` | mean, SD, quartiles, histogram, counts, duplicates | numbers |
| `model.py` | runs the others in order, builds the checks | everything above |

This is the same "pure scientific core, thin API layer" structure as the physics and economy
models (ARCHITECTURE.md, decision 2), applied to data instead of equations.

**Checkpoint 1:** which step would you change to accept semicolon-separated files
automatically, and which steps would not need to change at all?

---

## Part 2 — Parsing: from bytes to a table of text

### 2.1 Bytes are not text **[IB CS-ish]**
A file is a sequence of bytes (numbers 0-255). Text appears only when you choose an
*encoding* that maps bytes to characters. SimForge accepts **UTF-8**, today's standard: ASCII
characters are one byte each, and `ü` or `−` take two or three. Two things go wrong in
practice:

- a file saved as UTF-16 (two bytes per character) or an old Windows encoding. Decoding
  fails, and we say so ("re-save it as UTF-8") rather than guessing;
- Excel often starts UTF-8 files with a *byte-order mark* (the bytes `EF BB BF`). If we kept
  it, the first column would be called `﻿name` instead of `name`. We remove it and report
  that it was there.

### 2.2 What CSV actually is
"Comma-separated values" sounds trivial until a value contains a comma. The rules (RFC 4180):
a field may be wrapped in double quotes; inside quotes, commas and even newlines are just
text, and `""` means one literal quote. So this is **one** row with two fields:

```
3,"says ""hi"", then
leaves"
```

That is why we never split lines on commas ourselves: Python's `csv` module implements the
rules. `strict=True` makes it refuse malformed quoting instead of guessing:

<!-- src: backend/src/simforge/quant/profiling/parsing.py:146-152 -->
```python
    reader = csv.reader(
        io.StringIO(text, newline=""),
        delimiter=DELIMITER_CHARS[delimiter],
        quotechar='"',
        doublequote=True,
        strict=True,
    )
```

### 2.3 Never repair silently
The heart of the parser is a loop over records. Read it slowly:

<!-- src: backend/src/simforge/quant/profiling/parsing.py:161-181 -->
```python
        for record in reader:
            start_line = previous_line + 1
            previous_line = reader.line_num
            if len(record) == 0:
                blank += 1
                continue
            if header is None:
                header = _check_header(record)
                continue
            if len(rows) >= MAX_DATA_ROWS:
                raise DatasetError(
                    f"The file has more than {MAX_DATA_ROWS:,} data rows, the limit for "
                    "this version. Use a sample of the data."
                )
            if len(record) != len(header):
                bad_total += 1
                if len(bad) < MAX_EXAMPLES:
                    bad.append((len(rows) + bad_total, start_line, len(record)))
                continue
            rows.append(tuple(record))
            row_lines.append(start_line)
```

- A **blank line** has zero fields: skipped, but counted and reported.
- The **first non-blank record** is the header (names must be non-empty and unique).
- A row with the **wrong number of fields** is remembered (row number, line number, count)
  and, after the loop, the whole file is rejected with those details.

Why reject instead of "fixing"? pandas, by default, pads a short row with missing values.
That turns a *structural* error (a stray comma, the wrong delimiter) into fake missing data
that quietly changes every statistic. An error with "row 2 (line 3) has 2 fields" lets you
find and fix the real problem.

**Row vs line.** A quoted field can contain a newline, so one *row* can span two *lines*.
Messages give both: the row number (data rows, header not counted) and the line where it
starts, which is what a text editor shows.

**Checkpoint 2:** a file uses semicolons but you leave the delimiter on "comma". Will the
parser reject it? What will the profile show, and what hint does SimForge add?

---

## Part 3 — Type inference: what is each value?

### 3.1 Cells first
Each cell is trimmed of surrounding spaces, then given exactly one *kind*: missing, number,
number-with-leading-zero, too-large number, date, ambiguous date, or text. The patterns:

<!-- src: backend/src/simforge/quant/profiling/inference.py:39-44 -->
```python
_NUMBER = re.compile(r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?")
_LEADING_ZERO = re.compile(r"[+-]?0[0-9]")
_ISO_DATE = re.compile(
    r"[0-9]{4}-[0-9]{2}-[0-9]{2}(?:[T ][0-9]{2}:[0-9]{2}(?::[0-9]{2}(?:\.[0-9]{1,6})?)?)?"
)
_AMBIGUOUS_DATE = re.compile(r"[0-9]{1,2}[/.-][0-9]{1,2}[/.-][0-9]{2,4}")
```

Reading `_NUMBER` aloud: optional sign; then either digits with an optional decimal part, or
a decimal point followed by digits; then an optional exponent like `e-3`. Why not just try
Python's `float()`? Because it is *too* generous: `float("inf")`, `float("nan")` and
`float("1_000")` all succeed. And `[0-9]` rather than `\d`, because `\d` also matches
Arabic-Indic digits like `١٢`.

<!-- src: backend/src/simforge/quant/profiling/inference.py:63-75 -->
```python
def classify(cell: str, missing_markers: frozenset[str]) -> Kind:
    value = cell.strip()
    if value == "" or value in missing_markers:
        return Kind.MISSING
    if _NUMBER.fullmatch(value):
        if not math.isfinite(float(value)):
            return Kind.NON_FINITE_NUMBER
        return Kind.LEADING_ZERO_NUMBER if _LEADING_ZERO.match(value) else Kind.NUMBER
    if _ISO_DATE.fullmatch(value):
        return Kind.DATE if parse_date(value) is not None else Kind.TEXT
    if _AMBIGUOUS_DATE.fullmatch(value):
        return Kind.AMBIGUOUS_DATE
    return Kind.TEXT
```

Order matters: "missing" is decided first, so a marker like `NaN` is never read as a number.

### 3.2 The ambiguous cases, and the decision for each
| Value | Could mean | Decision |
|---|---|---|
| `1,200` | twelve hundred, or 1.2 with a decimal comma | text. Guessing wrong silently scales a value by 1000 |
| `007` | the number 7, or an ID / postcode where the zeros matter | text unless you override; converting loses the zeros forever |
| `01/02/2024` | 1 February (UK) or 2 January (US) | text, flagged "ambiguous". The file cannot tell you |
| `2023-02-29` | looks like a date | text: 2023 is not a leap year (the calendar check) |
| `1e999` | a number | too large for a double (≈1.8e308): flagged, not numeric |

The principle: **when two readings are possible, don't pick one silently.** Show the evidence
and let the person who knows the data decide.

### 3.3 Columns
A column is `numeric` if *every* non-missing cell is a number, `date` if every one is a date,
`empty` if all are missing, and otherwise `categorical`. A categorical column is **mixed** if
its values come from at least two of three groups: number-like, date, other text. It is
reported with the counts of each. In the messy sample, `income_gbp` holds six numbers plus
`1,200` (twice) and `unknown`: "Mixed: 6 numeric-looking, 0 date-looking and 3 other values
among 9 non-missing values. Nothing was converted."

### 3.4 Overrides never change the data
If you set `income_gbp` to numeric, the six numbers become valid, and `1,200`, `1,200` and
`unknown` become **invalid**: counted, shown with their row numbers (3, 4, 7), and left out
of the statistics. They are not converted and not deleted. For every column, exactly:

> missing + invalid + valid = rows

which is the first per-run check in the Validation section (unfold "Full results, checks and assumptions").

**Checkpoint 3:** a column holds `5`, `07`, `12`. What type is inferred, and why? If you
override it to numeric, what are the valid values?

---

## Part 4 — Missing values and duplicates

### 4.1 How "missing" is represented
Missing is not a value in the file; it is a *decision* about values. SimForge's rule: a cell
is missing if, after trimming spaces, it is empty or exactly equals one of the markers
(default `N/A, NA, NaN, None, null`; case-sensitive).

The messy sample shows why the rule must be visible and editable:

- `age` has 3 missing values: one empty cell and two `NA`. The profile reports both
  representations, `(empty) ×1, 'NA' ×2`, so you can see *how* the data were missing;
- `country` also has 3 "missing" values, but they are `NA` = **Namibia**. Remove `NA` from the
  markers and Namibia becomes the second most common country;
- `rating` contains a lower-case `n/a`. It is not a default marker, so the column becomes
  mixed. Add `n/a` to the markers and `rating` becomes numeric, with 1 missing value.

Percentages are of **all rows**: `age` is 3 of 10 → 30.0%.

### 4.2 Duplicates: exact, counted, not removed
A duplicate row is identical, *character for character*, to an earlier row:

<!-- src: backend/src/simforge/quant/profiling/statistics.py:223-234 -->
```python
def duplicate_rows(rows: list[tuple[str, ...]], max_examples: int) -> Duplicates:
    """Rows whose cells are identical, character for character, to an earlier row."""
    positions: dict[tuple[str, ...], list[int]] = {}
    for i, row in enumerate(rows):
        positions.setdefault(row, []).append(i + 1)
    repeated = [rows_ for rows_ in positions.values() if len(rows_) > 1]
    return Duplicates(
        duplicate_rows=len(rows) - len(positions),
        distinct_rows=len(positions),
        groups=len(repeated),
        examples=[r[:max_examples] for r in repeated[:max_examples]],
    )
```

A dictionary maps each distinct row to the list of row numbers where it occurs. Then
`duplicates = rows − distinct rows`. In the messy sample, row 7 repeats row 3 (respondent 003
entered twice), so there is 1 duplicate.

Why "exact"? Because it is the claim we can make without assumptions: `"UK"` and `" UK "` or
`"1"` and `"1.0"` *might* be the same thing, but deciding that is cleaning, and cleaning is a
separate, recorded step (Phase 5). Why "not removed"? A repeated row might be a data-entry
error, or two genuinely identical observations. Only you know.

**Checkpoint 4:** a file has rows A, B, A, A, C, B. How many duplicate rows, distinct rows and
duplicate groups are there? Check that distinct + duplicate = rows.

---

## Part 5 — The statistics, and two numerical traps

### 5.1 The definitions **[IB Maths]**
For the n valid values of a numeric column:

- **mean** `x̄ = (1/n) Σ xᵢ`;
- **sample standard deviation** `s = √( Σ (xᵢ − x̄)² / (n − 1) )`.
  Careful: IB Maths SL papers use the *population* standard deviation σ, dividing by **n**.
  `n − 1` is the convention for describing a sample in data tools (it is the right choice when
  the data are later used to estimate a population). With n = 7 the two differ by a factor
  √(7/6) ≈ 1.08: not a rounding difference;
- **quartiles** by linear interpolation (Hyndman and Fan's *type 7*): for the p-th quantile,
  `h = (n − 1)p`, `j = ⌊h⌋`, and `Q = x₍ⱼ₎ + (h − j)(x₍ⱼ₊₁₎ − x₍ⱼ₎)` on the sorted values.

Worked example, the `age` column of the messy sample: valid values sorted are
`29, 29, 34, 38, 42, 45, 51` (n = 7, sum 268).

- mean = 268 / 7 = 38.2857…;
- Q1: h = 6 × 0.25 = 1.5, so halfway between x₍₁₎ = 29 and x₍₂₎ = 34 → **31.5**;
- median: h = 3 → x₍₃₎ = **38**;
- Q3: h = 4.5 → halfway between 42 and 45 → **43.5**.

**Conventions differ.** Many school calculators (the TI-84, for example) find quartiles as the
median of each half, excluding the middle value: lower half `29, 29, 34` gives Q1 = **29**,
not 31.5. Neither is "wrong"; they are different definitions, which is why SimForge names the
one it uses. A test checks the difference on 1-7 (type 7 gives Q1 = 2.5, median-of-halves
gives 2).

**Histogram:** `k = ⌈log₂ n⌉ + 1` equal-width bins (Sturges' rule, at most 50), every bin
`[left, right)` except the last, which includes the maximum. Each valid value lands in
exactly one bin, which a per-run check confirms. One exception: if the values differ only in
their last binary digits (1 and 1.0000000000000002), there are not k distinct numbers between
them to use as edges, so the histogram gets fewer bins and a note says so.

### 5.2 Trap 1: overflow **[Beyond IB]**
A double can hold numbers up to about 1.8 × 10³⁰⁸. Now take the column `[1e308, 1e308]`. The
mean is obviously 1e308, but the *sum* is 2e308, which overflows to infinity, and inf / 2 is
still inf. Squares overflow even sooner.

The fix: divide every value by a power of two 2ᵉ ≥ max|x| first, so every value is between −1
and 1, do the sums, then multiply back.

<!-- src: backend/src/simforge/quant/profiling/statistics.py:126-140 -->
```python
    # Scale by a power of two, 2^e >= max |x|: multiplying by 2^-e only changes the binary
    # exponent, so it is exact (it cannot round), and every |y| <= 1 keeps the sums finite.
    _, e = math.frexp(float(np.max(np.abs(x))))
    y = np.ldexp(x, -e)
    std: float | None = None
    mean_y = float(np.mean(y))
    # The exact mean lies in [min, max]; clamping only removes a rounding step outside it.
    unscaled = _unscale(mean_y, e)
    mean = hi if unscaled is None else min(max(unscaled, lo), hi)
    if n >= 2 and lo == hi:
        # Every value is identical: the spread is exactly 0. Computing it would leave a
        # rounding residue (e.g. 1.7e-17 for three 0.1s), since mean_y is itself rounded.
        std = 0.0
    elif n >= 2:
        std = _unscale(math.sqrt(float(np.sum((y - mean_y) ** 2)) / (n - 1)), e)
```

**A constant column (lines 134-137).** If every value is the same, the spread is 0 *by
definition*, so the code says so directly. Computing it would not give 0: `0.1` is not an
exact binary fraction, so the computed mean of three `0.1`s is a hair off `0.1`, and the
"spread" around that slightly wrong mean came out as `1.7 × 10⁻¹⁷`. A rounding leftover
shown as a result is exactly what "never present an approximation as exact" forbids.

**Why a power of two, not max|x| itself?** Doubles are stored in binary as mantissa × 2ᵉ.
Dividing by 2ᵉ only changes the exponent, so the division is exact. The first version of this
code divided by max|x| (52000 for the income column), and that division rounded every value:
the mean of six whole numbers that average exactly 37125 came out as 37124.99999999999. A
test now guards this. It is a nice example of an approximation sneaking in where none was
needed.

### 5.3 Trap 2: answers that do not fit
Some answers are genuinely too big. The SD of `[−1.7e308, 1.7e308]` is about 2.4e308, beyond
the largest double. `_unscale` then returns `None`, the API sends `null`, and the page shows
"—" with a note. Never `inf`: an infinite SD looks like a result and would poison anything
built on it.

The same thinking protects the quartiles. The textbook formula `a + g(b − a)` computes
`b − a`, which overflows when a = −1.7e308 and b = 1.7e308. The code uses `(1 − g)a + gb` and
clamps to `[a, b]`:

<!-- src: backend/src/simforge/quant/profiling/statistics.py:87-102 -->
```python
def quantile(sorted_x: FloatArray, p: float) -> float:
    """Type 7 quantile of already sorted, finite values; never overflows.

    Interpolates as (1 - g) a + g b, a weighted average of two neighbours, so the result lies
    between them. Clamping to [a, b] removes any rounding step outside that interval.
    """
    n = len(sorted_x)
    h = (n - 1) * p
    j = math.floor(h)
    g = h - j
    a = float(sorted_x[j])
    if g == 0.0:
        return a
    b = float(sorted_x[j + 1])
    q = (1.0 - g) * a + g * b
    return min(max(q, a), b)
```

Clamping is justified mathematically, not a hack: the exact quantile *is* between a and b,
so any value outside that interval is a rounding artefact.

### 5.4 How we know the numbers are right
The tests compare with **independent references**, never with the code's own output:

- Python's `statistics` module computes the mean and SD with exact fractions, and
  `statistics.quantiles(method="inclusive")` is type 7. Twenty random samples spanning 12
  orders of magnitude must agree to 1e-12;
- the two bundled samples have every answer worked out **by hand** from the CSV text
  (`tests/quant/test_samples.py`);
- extreme cases (huge, tiny, constant, single values) have known answers.

**Checkpoint 5:** compute Q1 and Q3 of `2, 4, 4, 4, 5, 5, 7, 9` by type 7, then by the
median-of-halves method. Then explain, in one sentence, why SimForge's results table says
which convention it uses.

---

## Part 6 — Validation, security and privacy decisions

### 6.1 Uploaded files are untrusted input
Anyone can send anything. The rules that follow from that:

- **Nothing in the file is ever executed.** It is decoded as text and pattern-matched; no
  `eval`, no formula evaluation (a spreadsheet cell `=HYPERLINK(...)` is just text here).
- **No paths from the request.** A sample is chosen by a fixed identifier from a list
  (`SampleId = Literal["lab_measurements", "messy_survey"]`), so `../../etc/passwd` is a
  schema error, not a file read. A test checks exactly that.
- **Limits everywhere**, so one request cannot exhaust memory or time: 2 MiB file, 50,000
  rows, 100 columns, 200-character names, about 131,000 characters per cell, 20 markers.
  A 2 MB file with 200,000 cells takes about 0.4 s.

### 6.2 Two size limits, and why base64 makes them different
The file travels as base64, which turns every **3 bytes into 4 characters**. So:

<!-- src: backend/src/simforge/quant/profiling/limits.py:17-18 -->
```python
MAX_FILE_BYTES = 2 * 1024 * 1024  # 2 MiB of CSV text
MAX_BASE64_CHARS = 4 * ((MAX_FILE_BYTES + 2) // 3)
```

2 MiB = 2,097,152 bytes → 699,051 groups of 3 (rounding up) → 2,796,204 characters. The
whole request may be at most that plus 64 KiB for the JSON and options, plus room for a
cleaning recipe (roadmap 5.1, Part 10: 32 KiB, allowed six times over because a client may
escape every character as `\uXXXX`):

<!-- src: backend/src/simforge/quant/profiling/limits.py:26-32 -->
```python
_OPTIONS_MARGIN_BYTES = 64 * 1024
# A cleaning recipe (roadmap 5.1) is at most 32 KiB as canonical UTF-8 JSON; a client may
# escape every character as \uXXXX (6 bytes for up to 3 UTF-8 bytes, 6 for 1 ASCII byte), so
# its room in the body is 6 times that. A recipe over 32 KiB is refused by the schema with a
# 422 that names the limit, never by the body limit with a bare 413.
_RECIPE_MARGIN_BYTES = 6 * 32 * 1024
MAX_REQUEST_BYTES = MAX_BASE64_CHARS + _OPTIONS_MARGIN_BYTES + _RECIPE_MARGIN_BYTES
```

A subtle point: 2,097,152 is not a multiple of 3, so a string of 2,796,204 characters can
decode to **2,097,153** bytes, one byte over the limit, while still passing the schema. So
the *decoded* size must be checked too. The parser does that for every file, uploaded or
bundled:

<!-- src: backend/src/simforge/quant/profiling/parsing.py:55-58 -->
```python
    if len(data) > MAX_FILE_BYTES:
        raise DatasetError(
            f"The file is {len(data):,} bytes; the limit is {MAX_FILE_BYTES:,} bytes (2 MiB)."
        )
```

(An earlier version of this guide said the longest string could decode to "up to 2 bytes"
more and that a second, separate check was the only guard. Both were wrong: the maximum is
one byte, and the duplicate check was removed in the pre-merge review of the past PRs.)

A test sends exactly that 2,097,153-byte file and expects the rejection.

And the request limit is enforced **before** FastAPI reads the body, otherwise a 1 GB request
would be read into memory first and rejected afterwards:

<!-- src: backend/src/simforge/api/body_limit.py:27-30 -->
```python
        for name, value in scope["headers"]:
            if name == b"content-length" and value.isdigit() and int(value) > self.max_bytes:
                await self._reject(send)
                return
```

(For a body sent in chunks without a declared length, the middleware counts bytes as they
arrive and stops at the limit.) It applies to every route; physics and economy requests are
under a kilobyte, and a test confirms they still work.

### 6.3 Identity: what a hash proves, and what it does not **[IB CS-ish]**
SHA-256 turns any bytes into a 64-character fingerprint. Change one byte and the fingerprint
changes completely; two different files with the same fingerprint have never been found. So
the hash **identifies** the exact file profiled.

It does **not** show the data are accurate. A file of invented numbers hashes perfectly well.
"Identity" and "quality" are different questions; the page says so under Validation.

A profile depends on more than the file: the delimiter, the markers and the overrides change
the result. So the run's identity (`input_hash`) covers all of them:

<!-- src: backend/src/simforge/api/routes/quant.py:73-79 -->
```python
def _profile_inputs(_: ProfileRequest, result: profiling.ProfileComputation) -> dict[str, Any]:
    # Identity of the computation: the file's bytes (by hash and size) and every option.
    # No rows, file name or column names: overrides use positions; markers are typed settings.
    return {
        "dataset": {"sha256": result.dataset.sha256, "byte_size": result.dataset.byte_size},
        "options": result.options.model_dump(mode="json"),
    }
```

Settings that *mean* the same thing must give the same identity, so the options are made
canonical first: markers trimmed, de-duplicated and sorted; overrides sorted by column.

<!-- src: backend/src/simforge/quant/profiling/schemas.py:66-77 -->
```python
    @field_validator("missing_markers")
    @classmethod
    def _canonical_markers(cls, markers: list[str]) -> list[str]:
        return sorted({m.strip() for m in markers} - {""})

    @field_validator("column_types")
    @classmethod
    def _canonical_overrides(cls, overrides: list[ColumnOverride]) -> list[ColumnOverride]:
        columns = [o.column for o in overrides]
        if len(set(columns)) != len(columns):
            raise ValueError("each column may be overridden at most once")
        return sorted(overrides, key=lambda o: o.column)
```

The page applies the same idea so that changed settings can never pass as fresh results. It
remembers the exact settings each result was computed with, and shows a "settings have
changed" notice the moment they differ:

<!-- src: frontend/src/components/QuantLab.tsx:48-59 -->
```tsx
function settingsKey(
  source: string,
  delimiter: Delimiter,
  markers: string[],
  overrides: Overrides,
): string {
  const canonicalMarkers = [...new Set(markers)].sort();
  const canonicalOverrides = Object.entries(overrides)
    .map(([c, t]) => [Number(c), t] as const)
    .sort((a, b) => a[0] - b[0]);
  return JSON.stringify([source, delimiter, canonicalMarkers, canonicalOverrides]);
}
```

The first profile on the page was worked out beforehand from a built-in sample, so there is a table to
look at before you choose a file. Columns are picked from a list of the file's own names rather than
typed, because a typed name can be wrong and a listed one can't. After a rerun the page says what you
changed. It gives no cause when the *data* changed: two different tables are not a controlled
comparison.

**Changing the data on the page you are on.** Every Quant page has a list of datasets and a button for your
own file. After a change the page has to know which column is the price. If your file has `Date`,
`Close` and `Volume`, only one is named like a price, so it takes `Close` and tells you. If it has both `Close`
and `Adj Close`, either could be meant, and they give different returns (the adjusted one allows for
dividends and splits). A quiet guess would be wrong half the time and look right every time, so the page
leaves the box empty and asks. That is a rule worth keeping in your own work: a program may guess when it
says so, and must ask when the guess changes the answer.

The old result stays on screen, marked as the previous data's, so you can see what you are about
to compare. The two runs still aren't a controlled comparison, for the reason above.

*Check yourself:* why does the page clear "periods per year" when the data changes, but keep the trading
cost?

It also numbers each request and ignores a reply that arrives after a newer request has
started, so a slow old reply can never overwrite a newer result.

### 6.4 Privacy: keep as little as possible
- The server keeps **nothing** from the file after replying: no disk, no database, no logs.
- The browser keeps the file in memory so you can re-profile it; reloading discards it.
- Saving to the experiment log is **opt-in** and stores only the hash, size, settings and
  counts. Overrides refer to column *positions*, so not even column names are stored. A test
  searches the saved database for every cell value and column name and finds none. One
  honest exception: the settings include the missing-value markers you type, and a marker is
  text that occurs in your data. Use generic markers (`NA`, `-999`), never personal values.
- What is **not** claimed: there is no login, so the experiment log is visible to anyone using
  the deployment. Claiming "multi-user isolation" would be false.

**Checkpoint 6:** someone suggests storing every uploaded file "so replay is easier". Give two
reasons against, and describe how replay can work without storing the file (hint: the hash).

### 6.5 Exporting and comparing a profile (roadmap 1.6)
The profile page has a CSV download, made in your browser. It holds the **per-column
statistics** (counts, percentages, mean, quartiles and so on), never your file's rows: no
preview, no example values, no top categories. Column names do go in it, and they come from
your file, so they are untrusted text. A name such as `=HYPERLINK(...)` could run as a
formula when the CSV is opened in a spreadsheet, so any text starting with `=`, `+`, `-`, `@`,
a tab or CR gets a leading `'` (main guide, Part 17.3). Numbers are not touched.

A profile can also be the **reference run** of the page: the comparison table then shows how
the counts changed (rows, missing cells, duplicates, mixed columns). A profile of an uploaded
file is held in the browser tab only, because recomputing it would need the file, which the
server never keeps (6.4); it is lost on reload, and the page says so.

**Checkpoint 6b:** why is a column name such as `-income` guarded in the CSV, but a mean of
`-3.2` is not? And what would be lost, and what risked, if the CSV included the file's rows?

---

## Part 7 — What was reused, and what was not

| Reused as is | Why it fits |
|---|---|
| `Workspace` (the shared layout) | A profile has inputs, charts, results, assumptions and checks, just like a model |
| `record_run` and the experiment log | A profile is a deterministic computation from inputs (bytes + options) |
| `StrictModel`, the OpenAPI contract, the 422 error path | Uploads are just another validated request |
| `PlotlyChart` | Bar charts for missingness and distributions |

| Extracted now, because a second lab needed it | Before |
|---|---|
| `ValidationCheck` schema → `core/schemas.py` | lived in the Solow schemas |
| `ChecksTable.tsx` | lived inside `SolowResults.tsx` |

| Deliberately **not** reused or added | Why |
|---|---|
| Schema-driven number fields (`lib/fields.ts`) | The form is a file, a delimiter and text markers, not numbers with bounds |
| pandas | Its CSV defaults (padding short rows, NA guessing, type guessing) would all need switching off; the `csv` module and NumPy are enough and easier to trace. pandas arrives in Phase 5 |
| A generic "dataset store" | No second use yet; datasets are not stored at all |

The rule is the project's: **extract a shared abstraction only when two real examples need
it.** Solow plus the dataset profile made two users of per-run checks, so the checks table
became shared. Nothing else did.

**Checkpoint 7:** Phase 5 will add a regression model that takes a dataset. Which of today's
pieces should it reuse, and what new shared piece might it justify?

---

## Part 8 — Exercises

No solutions here: send me your working.

1. **[IB Maths]** For `age` in the messy sample (`29, 29, 34, 38, 42, 45, 51`), compute the
   population SD σ (divide by n) and the sample SD s (divide by n − 1). What is s/σ, and why
   does it not depend on the data?
2. **[IB Maths]** Find a data set of 5 values where type-7 quartiles and median-of-halves
   quartiles agree, and one where they differ. What property decides it?
3. Write three cells that `classify` puts in three different kinds, none of which appears in
   the table in Part 3.2. Predict the kind first, then check with a test.
4. Design a CSV file of at most 5 lines that the parser rejects for **two** different reasons.
   Which error is reported, and why that one?
5. The histogram puts a value equal to an interior edge in the bin to its right. Write a
   4-value data set that shows this, and the counts you expect.
6. **[Beyond IB]** Why does scaling by `2^−e` keep `|y| ≤ 1`? What is the largest possible
   value of `Σ(yᵢ − ȳ)²` for n values, and why can it never overflow?
7. A classmate says "the hash proves our survey data are correct". Write a two-sentence reply.
8. Profile the messy sample three times: defaults; without `NA` as a marker; with `n/a` added
   and `income_gbp` set to numeric. Predict the `mixed_columns` check and the missing-cell
   total each time, then check in the app.

**Learning plan.** Parts 0-1 and 4 first (one sitting); then Parts 2-3 with the code open;
then Part 5 with a calculator; Part 6 last. Exercises 1, 2 and 8 are the most useful for IB
statistics.

---

## Part 9 — IB Foundations Q1: describing data the IB way

*Track A (IB Foundations), Maths AA SL 4.2-4.3. Page: `/foundations/quant/descriptive`.
Model `quant.foundations.descriptive`.* Part 5 described a column of a *file* with the data
tools' conventions. This module describes a *typed data set* the way an IB paper does, and
puts the two conventions side by side so the difference stops being a mystery.

### 9.1 What you put in, what you get **[IB Maths]**
You type 2 to 1000 numbers and, optionally, a transformation `y = a x + b`. You get the mean,
median, mode(s), range, the IB quartiles and IQR, σ and σ², the 1.5 × IQR outlier fences, the
outliers, a box plot, the interpolated quartiles and s beside them, and every statistic of y
twice: recomputed from the new data, and predicted by the rules.

### 9.2 The IB's quartiles: medians of halves
Sort the data. The lower half is everything below the median position, the upper half
everything above it; **with an odd n the median itself goes in neither half**. Q1 and Q3 are
the medians of the halves. This is the TI-84 and Casio rule.

<!-- src: backend/src/simforge/foundations/quant/descriptive/statistics.py:97-100 -->
```python
def ib_halves(xs: list[Fraction]) -> tuple[list[Fraction], list[Fraction]]:
    """Lower and upper halves of sorted values; with an odd count the median is in neither."""
    n = len(xs)
    return xs[: n // 2], xs[(n + 1) // 2 :]
```

`n // 2` is whole-number division: for n = 7 the lower half is `xs[:3]` (3 values) and the
upper half starts at `(7 + 1) // 2 = 4`, skipping index 3, the median. For n = 10 both halves
have 5 values and nothing is skipped.

Worked example (the first preset): `12 15 15 17 18 | 20 21 23 24 41`. Median (18 + 20)/2 =
19; Q1 = median(12 15 15 17 18) = 15; Q3 = median(20 21 23 24 41) = 23; IQR = 8.
The interpolated rule of Part 5.1 gives h = 9 × 0.25 = 2.25, so Q1 = 15 + 0.25(17 − 15) =
15.5, and Q3 = 22.5. Same data, two honest answers.

**Checkpoint 9.2.** For `1 3 5 7 9 11 13`, find Q1 both ways before reading on. (Answers: 3
and 4. Why is the IB's further from the median?)

### 9.3 σ divides by n, s by n − 1
The IB treats the data as the whole population: `σ² = Σ(xᵢ − x̄)² / n`. Data tools divide by
`n − 1`, because a sample's own mean sits closer to its values than the population mean does,
so dividing by n would underestimate the spread of the population. In this module the
data *are* the whole story, so σ is the IB answer; s is shown so you recognise it when a
spreadsheet (`STDEV.S`) disagrees with your calculator. For the preset, σ² = 590.4/10 = 59.04
and s² = 590.4/9 = 65.6.

### 9.4 Outliers and box plots
An outlier is a value **more than** 1.5 × IQR below Q1 or above Q3. For the preset, the fences
are 15 − 12 = 3 and 23 + 12 = 35, so 41 is an outlier. A value exactly on a fence is not one.
In the box plot the whiskers stop at the last values *inside* the fences (12 and 24 here) and
the outlier is drawn on its own; the dotted lines are the fences.

### 9.5 Transformations: y = a x + b
Adding b slides every value along: the centre (mean, median, quartiles) moves by b, the gaps
between values do not change, so σ and the IQR stay the same. Multiplying by a stretches every
gap by |a|: σ and the IQR are multiplied by |a| and σ² by a². If a is negative the order of the
data reverses, so **the new Q1 comes from the old Q3**. The page shows each statistic of y
recomputed from the transformed data next to the rule's prediction, and a per-run check
confirms they are identical (not merely close).

**Checkpoint 9.5.** Temperatures with mean 20 °C and σ = 4 °C are converted with
F = 1.8C + 32. Predict the new mean and σ, then check on the page.

### 9.6 Exact arithmetic, and why 0.1 means one tenth **[Beyond IB]**
A computer stores 0.1 as the nearest binary fraction, which is not exactly 0.1. Usually that
does not matter, but it can decide an outlier: with data `0.1 0.1 0.1 0.3 0.3 0.3 0.6`, the
fence is 0.3 + 1.5 × 0.2 = **0.6 exactly** in decimals, so 0.6 is *not* an outlier. In binary,
the stored 0.1 and 0.3 put the fence a hair below the stored 0.6, which would wrongly flag it.
So the module reads every value as the decimal you wrote (Python's `Fraction(repr(x))`), does
all the arithmetic exactly with fractions, and rounds only once at the end. Every reported
number is the exact answer rounded once; σ is the square root of the rounded σ², within about
1.5 roundings. The module's last digits therefore never depend on the computer it runs on.

### 9.7 How we know it is right
- **Tests (independent references):** values worked by hand (above), the closed forms for
  1..n (mean (n + 1)/2, σ² = (n² − 1)/12, s² = n(n + 1)/12), the fence cases, and Python's
  `statistics` module run on the same exact fractions for random data sets.
- **Per-run checks:** an independent float mean (`fsum`) and two-pass σ, and NumPy's own
  interpolated percentile, each against the exact value within a stated rounding bound; the
  five-number summary in order; and the transformation rules holding exactly. The rules are
  theorems, so that check tests the code, not the data.
- **Not claimed:** the IB conventions were taken from secondary revision sources, not checked
  against the official Maths AA guide (`docs/IB_FOUNDATIONS.md`, Q1); grouped data and
  frequency tables are not covered.

### 9.8 Exercises (no solutions on purpose)
1. Make a set of 8 values whose IB and interpolated Q1 are equal. What has to be true?
2. Find data where adding one value changes the median but not Q1 (IB rule).
3. Why can σ never be larger than s for the same data? When are they equal?
4. With a = −1 and b = 0, explain why the IQR is unchanged but Q1 and Q3 swap roles.
5. Give a data set where a value is an outlier by the IB rule but would not be one with the
   interpolated quartiles.

## Part 10 — Cleaning recipes (roadmap 5.1)

### 10.1 Why a recipe, not an edit
Real files need cleaning: a duplicated row, a missing age, a column you do not need. The
tempting way is to open the file and fix it. The trouble is that nobody, including you next
month, can then tell what was changed, or check that a result came from the data rather than
from the fixing. So SimForge never edits the file. A **recipe** is an ordered list of small,
named steps ("drop duplicate rows", "drop rows where age is missing", "sort by age"). Every
time you press Apply, the recipe runs again on the **original bytes**, and the page shows a
log: rows before and after each step, and how many cells it changed.

This is the same idea as a lab method: the raw readings stay in your notebook, and the method
says exactly what you did to them. Professionals call it a reproducible pipeline.

**Checkpoint 10.1.** Why is "rows before, rows after" for every step more useful than just
the final row count? (Think about which step you would blame if the final count looked wrong.)

### 10.2 The eleven steps
Keep columns, drop columns, rename, set a type, drop rows with missing values, fill missing
values with a constant, carry the last value forward, keep rows in a range, keep or drop
categories, drop duplicate rows, and sort. Three rules hold for all of them:
- **Cells keep their exact text.** `1.50` stays `1.50`; what a cell *is* (missing, a number, a
  date) follows Part 3's rules. A type that you did not set is worked out again from the rows
  that remain, so dropping the text rows of a mixed column can make it numeric, and the log
  says so.
- **Columns are named as they are at that step**, after any earlier renames. A recipe that
  names a column the file does not have is refused with the step number: never guessed.
- **Ranges are inclusive**, and a date without a time means the whole day, so "up to
  2024-01-31" keeps 31 January at 15:00.

### 10.3 Filling is not measuring
Filling a missing value invents a number. Filling with a constant (say 0) changes the count,
the mean and every spread computed later. **Mean filling** looks harmless but is worse in a
hidden way: every filled value sits exactly on the mean, so the spread shrinks, and every
standard error computed later (Phase 5's correlations and regressions) comes out too small:
the analysis looks more certain than the data allow. That is why SimForge does not offer it
(decision recorded in the 5.1 plan).

**Carrying the last value forward** is common for time series (yesterday's price stands until
a new one arrives), but it only makes sense in time order. So it is allowed only straight after
an ascending sort by a date column, rows without a valid date are never filled, and the log
warns that carried values add *zero changes*: measured volatility goes down and
autocorrelation goes up (Part 5's statistics will see a calmer series than the real one).

**Checkpoint 10.3.** A column of five daily temperatures, 10, ?, ?, 16, 14, is forward-filled.
Write the filled column, then say whether its standard deviation went up or down compared with
the three real readings.

### 10.4 Sorting fairly
Sorting is **stable**: rows with equal values keep their order, in both directions, and
missing or invalid values always go last. Stability matters because "sort by date, then by
city" should not shuffle rows randomly between runs; the same recipe must give the same table
every time (the replay checks this by comparing a fingerprint of the whole answer).

### 10.5 Privacy: a recipe is part of the data
A recipe names columns and can hold values from the file (a fill value, a category). So the
experiment log stores only the recipe's **SHA-256** and its number of steps, exactly as it
stores only the file's hash. To replay a saved cleaning run you paste the same recipe; it is
checked against the stored hash before it is used. Copy the recipe as JSON from the editor to
keep it.

### 10.6 How we know it works
| Claim | How it was checked | Label |
|---|---|---|
| Each step does what its definition says | 127 tests on hand-built tables of 3-8 rows, each expected table written out by hand | Tested |
| A cleaned table is profiled exactly as Part 2-5 describe | the cleaned profile equals the 1.3 profile of the hand-cleaned file's bytes | Tested |
| Rows are accounted for | per run: rows in minus each step's drops = rows out (exact) | Checked per run |
| The same recipe gives the same answer | replay gives an identical output digest | Tested (determinism only) |
| The recipe is never stored | a test reads the database row after a save | Tested |

**Checkpoint 10.6.** The determinism test passes. Does that prove the recipe engine is
*correct*? What else is needed, and where in the table above is it?

### Exercises (no solutions)
1. With the messy survey sample, build a recipe that drops duplicates and then rows with a
   missing age. Predict the row count after each step from the CSV before pressing Apply.
2. Add "keep categories: UK" on `country`. Why does `" UK "` (with spaces) survive, given
   that duplicates treat `" UK"` and `"UK"` as different?
3. Put "drop duplicates" last instead of first. Can the row count differ? Explain with an
   example of two rows.

## Part 11 — Exploring the cleaned table (roadmap 5.2)

### 11.1 Look before you model
Before fitting a line or a forecast, look at the data. Two pictures do most of the work. A
**scatter matrix** is a grid of scatter plots, one for every pair of chosen columns, so you
can see at a glance which columns move together, which form clusters and which have odd
points. A **time plot** draws each column against a date column, so you can see trends,
jumps and holes in the record. The page `/quant/explore` draws both for the cleaned table
from Part 10 (the same file and recipe, kept in the browser's memory).

### 11.2 Drawing a subset, honestly
A file of 50,000 rows would draw 50,000 points in every panel: the browser stalls and the
response grows to megabytes. So the charts draw a **stated subset**: with n complete rows
(rows where every chosen column holds a valid number), k = ⌈n / 5,000⌉ and every k-th
complete row is drawn, starting with the first. There is no random draw, so the same table
always gives the same picture, and the page says "every k-th complete row". Every count and
statistic still uses **all** rows. Time plots draw every k-th row with a valid date (up to
10,000 points), missing values left as breaks in the line, with k = ⌈n / 10,000⌉ for n dated rows.

**Checkpoint 11.2.** A table has 12,001 complete rows. What is k, and how many points does
each scatter panel draw?

### 11.3 Lag-1 autocorrelation: does each value resemble the next?
For a series x₁, x₂, …, xₙ with mean m,

r₁ = Σ (xₜ − m)(xₜ₊₁ − m) / Σ (xₜ − m)²

The top multiplies each value's distance from the mean by the next value's. If neighbours
sit on the same side of the mean (a slow drift or a trend), the products are mostly positive
and r₁ is near +1. If they flip sides (up, down, up), r₁ is negative. With no relation, r₁ is
near 0. A small example: 1, 2, 3, 4 has m = 2.5, distances −1.5, −0.5, 0.5, 1.5, products
0.75 − 0.25 + 0.75 = 1.25 and squares adding to 5, so r₁ = 0.25. This is NIST's definition
(the usual one in time-series books); it divides by the whole sum of squares, so even a
perfect straight line gives less than 1 for a short series.

Two things follow:
- **r₁ depends on the order of the rows.** Shuffle the rows and the mean and standard
  deviation stay the same, but r₁ changes (1, 3, 2, 4 gives −0.35). So SimForge computes it in
  time order when a date column is chosen (rows without a valid date left out, ties kept in
  table order) and otherwise in the table's order, and the page says which. For a table whose
  order means nothing, r₁ means nothing either.
- **A missing value breaks the chain.** Only pairs of neighbours that are both valid enter the
  top; every valid value enters the bottom. The page shows how many pairs were used.

**Checkpoint 11.3.** Part 10 warned that forward fill "adds zero changes". Using the formula,
explain why filling a few gaps by carrying the last value forward pushes r₁ up.

### 11.4 Gaps in time
A **gap** is an interval longer than 1.5 × the median interval between consecutive distinct
timestamps. The median, not the mean, so that one long hole does not hide itself by stretching
the yardstick. It is a heuristic, labelled so: daily prices skip weekends, so every weekend
shows as a gap, which is exactly what you need to know before Phase 5's time-series steps treat
the data as evenly spaced. Repeated timestamps are counted, never merged. Gaps are shaded on
the time plots and at most 100 are listed, with the total.

### 11.5 Why "centring" needs care
NIST's NumAcc4 file holds values like 10000000.2, 10000000.1, 10000000.3: the information
sits in the ninth digit. Subtract a mean that is off by one rounding step and the error is a
visible share of each tiny distance. So the code centres twice: subtract the mean, then
subtract the mean of what is left (it should be zero; any remainder is the first mean's
rounding error). Sums are added with correct rounding (`math.fsum`). With that, r₁ matches
exact fraction arithmetic on the same numbers to 13+ digits.

### 11.6 How we know it works
| Claim | How it was checked | Label |
|---|---|---|
| Mean, s and r₁ are accurate | NIST StRD's certified values for 9 files (PiDigits, Lottery, Lew, Mavro, Michelso, NumAcc1-4): at most half a digit lost beyond what reading the decimals as doubles allows, and 13+ digits against exact fractions on the same doubles | Tested (independent reference) |
| r₁ follows the stated conventions | hand-worked series: 1, 2, 3, 4 → 0.25; 1, −1, 1, −1 → −0.75; a missing value; time order with a tie and a missing date | Tested (by hand) |
| The subset rule | 5,001 complete rows → k = 2; 5,000 → k = 1; incomplete rows interleaved | Tested (by hand) and checked per run |
| Gaps | a daily series with one missing week; one timestamp → no gap | Tested (by hand) |
| Saved runs hold no column names | a test reads the database row after a save | Tested |

**Checkpoint 11.6.** NumAcc4's standard deviation is correct to only about 8 digits, yet the
test passes. Why is that not a weakness of the code? (Hint: 11.5 and "reading the decimals as
doubles".)

### Exercises (no solutions)
1. Explore the lab measurements sample with `date` as the time column. Predict, before
   pressing Explore, whether r₁ of `length_cm` will be positive. Then sort by `period_s` in
   the recipe (with no time column) and explain why r₁ changes.
2. Make a CSV of 10 daily dates with two days missing. Predict the median interval, the number
   of gaps and their lengths.
3. Why does the scatter matrix draw only complete rows, while each column's statistics use
   every valid value? Give an example where the two differ.

## Part 12 — Correlation, and how far to trust its interval (roadmap 5.3)

### 12.1 What r measures, and what it does not
**Pearson's r** asks: if one column sits above its mean, does the other tend to as well? With
deviations dₓ = x − x̄ and d_y = y − ȳ,

r = Σ dₓ d_y / √(Σ dₓ² · Σ d_y²)

The top is positive when the two sit on the same side of their means together; the bottom
scales the answer into [−1, 1]. r = ±1 only when the points lie exactly on a line. A small
example (from the tests): x = 1, 2, 4, 5 and y = 2, 1, 4, 5 have deviations −2, −1, 1, 2 and
−1, −2, 1, 2, so Σ dₓ d_y = 9, each sum of squares is 10, and r = 0.9.

Three warnings the page repeats:
- **r measures straight-line association only.** y = x² for x = −2, …, 2 gives r = 0 exactly,
  although y is completely determined by x. Always look at the scatter ("Show scatter" on the
  page) before trusting a number.
- **Correlation is not causation.** Ice-cream sales and drownings are correlated because both
  follow the weather.
- **Rows in time order are usually not independent** (Part 11's r₁). Every p-value and interval
  here assumes independent rows; with dependent rows they come out too confident. Steps 5.5 and
  5.6 deal with time series properly.

**Spearman's r_s** is Pearson's r applied to the **ranks** of the values instead of the values
(tied values share the average of their ranks). It asks whether y tends to rise when x rises,
in a straight line or not, and one extreme value can move it by only one rank. Any increasing
change of scale (y → eʸ, say) leaves r_s unchanged. In the example the ranks are 1, 2, 3, 4 and
2, 1, 3, 4: one swap, Σd² = 2, and r_s = 1 − 6·2/(4·15) = 0.8.

**Checkpoint 12.1.** Without computing: what are r and r_s for y = x³ with x = −3, …, 3? Which
of the two is exactly 1, and why?

### 12.2 Missing values: pairwise, with n per pair
A row with a missing value in one column can still be used for every pair that does not involve
that column. SimForge uses, for each pair, the rows where **both** values are valid, and shows
that pair's n. The price: different pairs can rest on different rows, so the matrix can show
combinations that no single set of rows would produce. That is why n is shown in every row of
the table.

### 12.3 The p-value: "how surprising, if there were no correlation?"
The p-value is the probability, **if the true correlation were zero**, of a sample correlation
at least as far from zero as the one observed. For Pearson it comes from

t = r √((n − 2) / (1 − r²)), compared with Student's t on n − 2 degrees of freedom.

This is exact **if the pair comes from a bivariate normal distribution** (two bell curves tied
together), which the page says and does not check. With n = 4 there are 2 degrees of freedom,
and the formula simplifies to p = 1 − |r|, so the example's p is 0.1: a sample of 4 that
correlates at 0.9 is not very surprising even with no real link.

For Spearman with at most 9 rows and no ties, the p-value is **exact** with no assumption about
the shape of the data: the code lists all n! orderings of the ranks (9! = 362,880) and counts the
share at least as extreme. For n = 4: 8 of the 24 orderings have |r_s| ≥ 0.8, so p = 1/3.
Otherwise the same t formula is used, labelled approximate (at n = 7 it is within 0.03 of the
exact value).

A tiny p is shown as "< 1e-300" rather than as 0: it is never exactly zero.

**Many pairs, many tests.** Eight columns make 28 pairs. Testing each at 5 % means about 1.4
"significant" pairs are expected even when nothing is related. The page states this count and
does not correct for it (a correction such as Holm's is a choice the reader should make
knowingly).

**Checkpoint 12.3.** A table has 20 columns and none are really related. About how many of the
pairs will show p < 0.05?

### 12.4 The interval: Fisher's z trick
r cannot go past ±1, so its sampling distribution is squashed and lopsided near the ends, and
"r ± 2 standard errors" can spill outside [−1, 1]. Fisher's trick: stretch the scale with
z = atanh r (which runs from −∞ to ∞), where the distribution is close to normal with standard
error 1/√(n − 3); build the interval there; squeeze it back with tanh. For Spearman the same
recipe is used with the standard error multiplied by √(1 + r_s²/2) (Bonett and Wright, 2000).
Both intervals are **approximate**, and labelled so.

<!-- src: backend/src/simforge/quant/stats/correlation.py:111-124 -->
```python
def fisher_interval(
    r: float, n: int, confidence: float, variance_factor: float = 1.0
) -> tuple[float, float] | None:
    """tanh(atanh r ± z √(variance_factor / (n - 3))); [r, r] at |r| = 1; None for n < 4.
    variance_factor 1 is Fisher's (Pearson); 1 + r_s²/2 is Bonett and Wright's (Spearman)."""
    if n < 4:
        return None
    if abs(r) >= 1.0:
        return (r, r)
    z = float(stats.norm.ppf(0.5 + confidence / 2))
    half = z * math.sqrt(variance_factor / (n - 3))
    centre = math.atanh(r)
    return (math.tanh(centre - half), math.tanh(centre + half))

```

By hand for r = 0.5, n = 28: atanh 0.5 = 0.549306, 1.959964/√25 = 0.391993, and
tanh(0.549306 ± 0.391993) = [0.156028, 0.735818], which the tests check.

### 12.5 What "95 %" means: a simulation that counts
A 95 % interval is a claim about the **method**: over many samples, about 95 % of the intervals
it builds contain the true correlation. It is **not** the chance that one particular interval
contains it (the true value is fixed; it is either in or not). With real data we never know
the true value, so this cannot be checked there. In a simulation we choose it.

The page's second section draws many samples of n pairs from a population with a chosen true
correlation ρ (normal data, or heavy-tailed data from a t distribution with 3 degrees of
freedom), builds the interval for each, and counts how many contain the truth. It is seeded:
the same settings always give the same counts. Two yardsticks come with it:
- **The exact coverage.** For normal data, the exact distribution of r is known (Hotelling,
  1953), so the true coverage of Fisher's interval can be computed by integration, without
  simulating. At n = 10 and 95 % it is 0.94892, 0.94961 and 0.95146 for ρ = 0, 0.5 and 0.9:
  close to 95 %, not exactly, because the method is an approximation.
- **The band a perfect method would land in.** Even a perfect 95 % method gives a count that
  varies from run to run (a binomial count). The page shows the range that holds 99.9 % of such
  counts. A simulated coverage inside the band is consistent with the stated level; the
  per-run check compares the Pearson count with the exact coverage's band and, by design,
  misses about 1 run in 1,000 even when everything is right, so it is informational, never a
  red failure.

Spearman's target is not ρ but (6/π) asin(ρ/2), the value r_s settles to in large normal
samples; for heavy-tailed data it has no closed form, so Spearman is not counted there.

**What the heavy-tailed run teaches.** With t₃ data the normal assumption is broken, and the
Pearson interval's coverage falls well below 95 % and gets worse as n grows (about 51 % at
n = 1,000 and ρ = 0.5, seed 12345, 20,000 samples): more data makes the interval narrower around a wobblier estimate. This is
observed in the simulation, not derived.

**Checkpoint 12.5.** A simulation with 5,000 samples gives 4,730 hits for a 95 % interval. Is
that evidence that the method under-covers? What would you compare it with?

### 12.6 How we know it works
| Claim | How it was checked | Label |
|---|---|---|
| r is accurate | NIST StRD Norris (r² against the certified R²) and offset data near 10⁷, against exact fraction arithmetic on the same doubles, 13+ digits | Tested (independent reference) |
| Known cases | perfect lines → ±1; y = x² on a symmetric x → 0; affine and increasing-map invariance; ties by hand | Tested (by hand and by identity) |
| Pearson's p | the exact null density of r integrated numerically, and the closed-form t CDF for 2 degrees of freedom | Tested (independent reference) |
| Spearman's exact p | every ordering enumerated separately with `itertools` (n = 5) | Tested (independent enumeration) |
| Fisher interval | by hand at r = 0.5, n = 28 | Tested (by hand) |
| Exact coverage | Hotelling's density integrates to 1; equals the Beta form at ρ = 0, where the coverage also has a closed form; its mean matches a simulation | Tested (independent reference) |
| Simulated coverage | inside the 99.9 % binomial band of the exact coverage (normal data, fixed seeds) | Tested (statistical, seeded) |
| Spearman's mean | Moran's (1948) formula for E[r_s] at n = 50 | Tested (statistical, seeded) |
| Heavy tails break the interval | coverage far below 95 % at large n | Observed |
| Saved runs hold no column names | a test reads the database row after a save | Tested |

### Exercises (no solutions)
1. Correlate `length_cm` and `period_s` in the lab measurements sample. Then predict whether
   r_s will be larger or smaller than r, and check. (Hint: what is the physical law relating
   them, and is it a straight line?)
2. Run the coverage simulation at ρ = 0.9 with n = 5 and then n = 50 (normal data). Compare each
   coverage with the exact coverage and its band. Which run is closer to 95 %, and why might the
   approximation be worse for small n?
3. Repeat exercise 2 with heavy tails. Explain in two sentences why a larger sample does not
   rescue the interval here.

## Part 13 — Regression with honest standard errors (roadmap 5.4)

### 13.1 The idea: the line that misses least
A regression asks: how does one column (the **response**, y) change with others (the
**predictors**, x₁, …, x_k)? Ordinary least squares (OLS) draws the line, or with several
predictors the flat surface, y ≈ β₀ + β₁x₁ + … + β_k x_k that makes the **sum of squared
misses** as small as possible. Each miss is a **residual**, eᵢ = yᵢ − ŷᵢ: the gap between a
row's actual y and the fitted ŷ. Squaring makes misses above and below count the same and
punishes a big miss more than two small ones.

With one predictor the answer has a closed form you can do by hand. With deviations from the
means, Sxx = Σ(xᵢ − x̄)² and Sxy = Σ(xᵢ − x̄)(yᵢ − ȳ),

slope b = Sxy / Sxx, intercept a = ȳ − b x̄.

The example the tests and the page's e2e test use: x = 1, 2, 3, 4, 5 and y = 2, 4, 5, 4, 5.
x̄ = 3 and ȳ = 4; the deviations are −2, −1, 0, 1, 2 and −2, 0, 1, 0, 1, so Sxx = 10 and
Sxy = 4 + 0 + 0 + 0 + 2 = 6. The slope is 0.6 and the intercept 4 − 0.6 · 3 = 2.2. The fitted
values are 2.8, 3.4, 4.0, 4.6, 5.2, and the residuals −0.8, 0.6, 1.0, −0.6, −0.2 (they add to 0,
which always happens with an intercept).

**What a coefficient means.** The slope is the change in the *fitted* y per unit of x. With
several predictors, βⱼ is the change per unit of xⱼ **with the other predictors held fixed**.
That phrase matters: in a regression of house price on floor area and number of rooms, the
rooms coefficient can be negative (more rooms in the same area means smaller rooms), even though
houses with more rooms cost more on average.

**Checkpoint 13.1.** Add 10 to every y in the example. Which of slope, intercept and residuals
change, and by how much?

### 13.2 How much of the variation is fitted: R², and what it is not
Split the variation of y around its mean (TSS = Σ(yᵢ − ȳ)²) into the part the line fits and the
part it misses (RSS = Σeᵢ²). R² = 1 − RSS/TSS is the **share fitted**. In the example
TSS = 4 + 0 + 1 + 0 + 1 = 6 and RSS = 0.64 + 0.36 + 1 + 0.36 + 0.04 = 2.4, so R² = 0.6.

R² is a description, not a verdict:
- It **never falls when a predictor is added**, even a column of random noise. The **adjusted
  R²**, 1 − (1 − R²)(n − 1)/(n − p) with p coefficients, charges for each one (0.466667 here).
- A high R² does not mean the straight-line model is right. Anscombe's quartet is four small
  data sets with the same slope, intercept and R² (about 0.67): one is a fair line, one is a
  clean curve, one is a line with one outlier, one is a vertical stack with one far point. Only
  a plot tells them apart, which is why the page draws the data and the residuals.
- Without an intercept, SimForge reports the **uncentred** R² = 1 − RSS/Σyᵢ², labelled so: it
  measures something else and is usually much larger, so the two must not be compared.

### 13.3 Standard errors, t, p and intervals (classical)
Imagine taking a fresh sample from the same process and fitting again: the slope would come out
a little different. The **standard error** (SE) is the typical size of that wobble. The
classical formula for the slope with one predictor is SE = s / √Sxx, where
s = √(RSS / (n − p)) is the residual standard deviation, the typical size of a miss. Here
s = √(2.4 / 3) = 0.894427 and SE = 0.894427 / √10 = 0.282843. Dividing by n − p, not n, makes
s² unbiased: p numbers were already fitted from the same data.

From the SE come three things:
- **t = estimate / SE** (2.12 here): how many standard errors the estimate is from 0.
- **p**: the probability, **if the true coefficient were 0**, of a t at least this far from 0,
  from Student's t on n − p degrees of freedom. It is **not** the probability that the
  coefficient is 0, and a large p is **not** evidence of no effect: with 5 rows the slope's
  p is 0.12 although the slope is plainly positive. Small samples give large p-values to real
  effects.
- **The interval**, estimate ± t* · SE, with t* from the t distribution (3.182 at 95 % and
  3 degrees of freedom): [−0.30, 1.50] here. As in Part 12, "95 %" describes the **method**:
  over many samples, 95 % of such intervals contain the true slope. Section 13.5 shows it.

These are **exact if the classical assumptions hold**: the relationship really is a straight
line, the errors are independent, normal, and have the **same spread everywhere**. The page
labels them `exact_if_classical_assumptions` and checks none of these itself; the diagnostics
(13.6) help you judge them. The **F test** asks whether all the slopes together are 0; with one
predictor F = t² (4.5 here) and gives the same p.

**Checkpoint 13.3.** Two studies estimate the same slope, 0.6. One has SE 0.28, the other
SE 0.05. Which interval contains 0? What would you tell someone who says "study 1 shows there is
no effect"?

### 13.4 When the spread is not constant: robust (HC) standard errors
The classical SE assumes every error has the same spread. Often it does not: the error in a
measurement can grow with the thing measured, or richer households vary more in spending. The
slope estimate itself is still fine on average; what goes wrong is the SE, and with it every p
and interval.

**Heteroskedasticity-consistent (HC)** standard errors, from White (1980), replace the single
s² by each row's own squared residual, weighted by how much that row pulls on the slope. With
one predictor, HC0's SE for the slope is √(Σ(xᵢ − x̄)² eᵢ²) / Sxx: rows far from x̄ with big
residuals count most. HC0 is too small in small samples, so three corrections exist:
- **HC1** multiplies by √(n/(n − p)), the same correction as in s.
- **HC2** divides each eᵢ² by (1 − hᵢ), and **HC3** by (1 − hᵢ)², where hᵢ is the row's
  **leverage** (13.6). A high-leverage row drags the line towards itself, so its residual
  understates its error; dividing by (1 − hᵢ) undoes some of that.

The page shows **HC3 by default** beside the classical SE (it behaves best in small samples in
the simulations of Long and Ervin, 2000), with HC0-HC2 on request. HC errors are labelled
**asymptotic**: they are right in large samples, and their t is compared with n − p degrees of
freedom by convention, not by proof. A row with leverage 1 is fitted exactly (its residual is 0
whatever the data), so HC2 and HC3 are undefined there and the page shows a dash and a note.

The same happens to a whole coefficient when every row that decides it is fitted exactly. Say
one predictor is 1 for group A and 0 otherwise, and all of group A's responses are 4. Its
residuals are all 0, so its robust variance is 0. On a computer the residuals come out near
10⁻¹⁶ instead, and dividing by that noise once gave "p below 10⁻¹³⁰": rounding error dressed up
as overwhelming evidence. SimForge now estimates how large an SE rounding alone could produce,
and shows a dash when the computed one is no larger (after removing the extra error that
nearly related predictors add). Zero spread in a few rows is not proof of
certainty; it means those rows cannot tell you their spread.

<!-- src: backend/src/simforge/quant/stats/ols.py:187-191 -->
```python
    one_minus_h = 1.0 - leverage
    weights: dict[str, FloatArray | None] = {
        "HC0": e2,
        "HC2": None if ones.any() else e2 / one_minus_h,
        "HC3": None if ones.any() else e2 / (one_minus_h * one_minus_h),
```

The **Line with unequal spread** sample (200 rows from y = 1 + 2x + error, the error's standard
deviation 0.5x) shows the difference: slope 2.067, classical SE 0.041, HC3 SE 0.124. The
classical SE is about three times too small.

### 13.5 Which interval keeps its promise? A simulation
The page's second section tests the claim "95 %" directly, as Part 12 did for correlation. It
fixes one design (n values of x from a log-normal distribution, so a few x values are large),
draws many samples of y = 1 + 2x + error, fits each, and counts how often each method's
interval contains the true slope 2.
- **Equal spread:** the classical interval is exact, and its count lands inside the 99.9 %
  binomial band around 95 %. That is a per-run check (informational: by design it misses
  about 1 run in 1,000).
- **Spread growing with x:** observed with seed 12345, the classical interval covers only
  about 70 % at n = 30 and 73 % at n = 300; HC3 covers 89.6 % and 94.0 %. More data does not
  rescue the classical interval, because its formula is wrong, not noisy. HC3 approaches 95 %
  as n grows (the asymptotic label), but at n = 30 it still under-covers.

A fact the simulation also shows, which is **proved**, not observed: on every sample HC0's
interval lies inside HC1's and HC2's, and HC2's inside HC3's (along each step every row's
weight is at least what it was before), so along those steps the counts can never fall. The page checks this on every run.

**Checkpoint 13.5.** A colleague runs the equal-spread simulation with 1,000 samples and gets
93.8 %. Should they conclude the classical interval is wrong? What would you compare the number
with?

### 13.6 Diagnostics: is the straight line reasonable?
The page keeps these folded under "Diagnostics" so the first view stays small.
- **Residuals against fitted values.** If the model is right, a shapeless horizontal band. A
  **curve** says a straight line is the wrong shape; a **funnel** says the spread changes (use
  the HC errors).
- **Normal Q-Q plot** of the standardised residuals against normal quantiles (Blom's positions).
  Points near the line y = x mean roughly normal errors; curling ends mean heavy or light tails.
- **Leverage hᵢ**: how unusual a row's x values are, between 0 and 1 (they add to p). A row
  with h above 2p/n is counted as high leverage.
- **Cook's distance**: how much all the fitted values move if that one row is removed. The ten
  largest are listed with their row numbers in the file. Above 4/n is a common prompt for a
  closer look, **not** a reason to delete a row: an influential point may be the most
  informative one.
- **Breusch-Pagan** (Koenker's form): regress e² on the predictors; n·R² of that regression is
  compared with χ² on k degrees of freedom. A small p says the spread changes with the
  predictors.
- **Jarque-Bera**: n/6 · (S² + (K − 3)²/4) from the residuals' skewness S and kurtosis K,
  compared with χ² on 2 degrees of freedom. A small p says the errors are not normal.
- **Durbin-Watson**, only when you name a date column: Σ(eₜ − eₜ₋₁)² / Σeₜ² in date order.
  About 2 means neighbouring residuals are unrelated; near 0, they follow each other (the rows
  are not independent, which every SE here assumes; steps 5.5-5.6 handle time series); near 4,
  they alternate. That reading assumes an intercept. Rows left out (a missing value or no valid
  date, counted on the page) are bridged: the residuals either side of a gap count as
  neighbours. No p-value is given: its exact distribution depends on the x values.

Both tests are **asymptotic**, and both answer only "would this data be surprising if the
assumption held?". A large p is not proof that the assumption holds, and with a huge n even a
harmless departure gives a tiny p. Look at the plots first.

### 13.7 Getting the digits right
Solving for the coefficients is where careless code loses accuracy. The textbook route forms
XᵀX and solves the normal equations; that **squares the condition number κ** (a measure of how
nearly the predictors duplicate each other), so a problem with κ = 10⁵ loses about 10 digits of
16. SimForge never forms XᵀX:
1. Each column is scaled by a power of two (exact: only the exponent changes) so they are of
   similar size.
2. X is factorised by a **pivoted QR decomposition** (X = QR with Q's columns at right angles
   and R triangular), which loses digits in proportion to κ, not κ², when the residuals are
   small (with large residuals any method's answer moves with up to κ², because the problem
   itself is that sensitive: Wampler3-5 below). A tiny diagonal entry of R
   means a predictor is (nearly) a combination of the others: that request is refused with the
   predictor named, because its coefficient is not determined.
3. One step of **iterative refinement**: compute the residual y − Xβ̂ *exactly* (each product
   split into two parts whose sum is exact, Dekker's trick, and each row summed by
   `math.fsum`), solve for the correction, and add it.

<!-- src: backend/src/simforge/quant/stats/ols.py:153-158 -->
```python
    b = solve(ys)
    resid = exact_residual(xs, ys, b)
    if np.all(np.isfinite(resid)):
        b = b + solve(resid)
        resid = exact_residual(xs, ys, b)
    fitted = ys - resid
```

The yardstick is NIST's Statistical Reference Datasets: eleven files with certified answers to
15 digits, some built to break naive code. Accuracy is measured as the **log relative error**
(LRE), roughly the number of correct digits. On Norris (an easy line) SimForge gets about 14
digits; on Longley (economic data with strongly related predictors) 11; on Filip (a 10th-degree
polynomial, κ about 5 × 10⁹) about 7.4, which is all the input itself allows once its decimals
are rounded to binary (exact fraction arithmetic on the same numbers gets 7.6). The page shows κ
and adds a note when κ ≥ 10⁶. The full table is in `SCIENTIFIC_VALIDATION.md`.

**Checkpoint 13.7.** Why does a constant predictor make the fit impossible when there is an
intercept, but not when there is none?

### 13.8 What regression cannot tell you
- **Association, not causation.** A slope says how y and x move together in this data. Whether
  changing x would change y needs an experiment or a careful argument about what else differs.
- **Only inside the data.** The line is trusted only over the range of x it was fitted on. The
  pendulum's period against length looks straight over a short range but is a square root.
- **Rows are assumed independent.** Monthly data usually are not; the SEs then come out too
  small. Durbin-Watson hints at it; 5.5-5.6 deal with it.
- **Many predictors, many tests.** Ten coefficients tested at 5 % give about one "significant"
  result by chance alone.

### 13.9 How we know it works
| Claim | How it was checked | Label |
|---|---|---|
| Coefficients, SEs, s and R² are accurate | All 11 NIST StRD linear regression files against the certified values, by LRE, with floors set from measurement and labelled a regression guard | Tested (independent reference) |
| The solver is as accurate as the problem's conditioning allows | Against exact least squares in `Fraction` arithmetic on the same doubles: Filip is limited by its rounded inputs and reaches them; Longley and Wampler3-5 lose digits to κ (and κ² times the residual size) | Tested (independent reference) |
| The hand example | slope 0.6, intercept 2.2, R² 0.6, s, SE, HC0, HC1 by hand; HC2 and HC3 on the same design with its leverages by hand | Tested (by hand) |
| HC errors, F, BP, JB, DW, Cook's distance | Against `statsmodels` (a development-only reference library) on the same data | Tested (independent implementation) |
| Cook's distance means what it says | Equal to refitting with each row left out | Tested (independent method) |
| Classical interval exact under its assumptions | Simulated coverage inside the 99.9 % band at n = 6, 30, 300 | Tested (statistical, seeded) |
| The simulation counts correctly | Hits recounted with `statsmodels` on the same draws | Tested (independent implementation) |
| HC counts nested | Proved; checked on every run | Proved |
| Classical under-covers with unequal spread | Seeded simulation | Observed |
| Saved runs hold no column names | A test reads the database row after a save | Tested |

### Exercises (no solutions)
1. Load the **Line with unequal spread** sample, fit `y` on `x`, and compare the classical and
   HC3 intervals for the slope. Open the diagnostics: which plot shows the problem, and which
   test agrees?
2. In the lab measurements sample, fit `period_s` on `length_cm`. Look at the residual plot.
   What shape do you see, and what does physics say the true relationship is? Which column,
   made from `length_cm`, would turn it into a straight line, and what slope would you expect?
3. Run the coverage simulation with unequal spread at n = 10, 100 and 1,000 (same seed).
   Describe in three sentences what happens to the classical and HC3 coverages, and why one
   approaches 95 % and the other does not.

## Part 14 — Time series: memory, stationarity and seasons (roadmap 5.5)

### 14.1 Order is information
Every model so far treated rows as a bag: shuffle them and the mean, the correlation and the
regression stay the same. A **time series** is a column read in time order, where the order
*is* the information. Today's price is close to yesterday's; this January looks like last
January. The page `/quant/series` reads one numeric column, puts it in order by a date column
(or keeps the file's order when there is none) and asks four questions: how does it move, how
much does each value remember the ones before it, does it settle around a level or wander off,
and is there a repeating season?

**Gaps are refused, never bridged.** A missing value, a row without a date or two rows with the
same date stop the analysis with the count and the first row, pointing to the cleaning recipe.
Why not just skip the row? Because skipping joins its neighbours: a two-day change would look
like a one-day change, and every lag after it would be off by one. Uneven spacing *between*
dates (a missing weekend, say) is not detected; that is stated as an assumption.

**Checkpoint 14.1.** A file has prices for Monday, Tuesday and Thursday. Why does dropping
Wednesday's empty row change the lag-1 autocorrelation, even though no value changes?

### 14.2 Transforms: levels, changes and returns
Prices are usually studied as **returns**, not levels, because a 1-unit move means something
different at 10 and at 1,000.

| Transform | Formula | Needs |
|---|---|---|
| log | ln xₜ | every x > 0 |
| difference | xₜ − xₜ₋₁ | — |
| simple return | (xₜ − xₜ₋₁)/xₜ₋₁ | every x > 0 |
| log return | ln(xₜ/xₜ₋₁) | every x > 0 |

A difference or a return has one value fewer than the column (the first time point has no
previous value). Log returns *add up* over time (the log return over a week is the sum of the
daily ones); simple returns do not.

**A numerical trap.** The obvious formula xₜ/xₜ₋₁ − 1 subtracts two numbers close to 1, so a
return of 10⁻⁶ keeps only about 10 of its 16 digits. SimForge computes the difference first,
(xₜ − xₜ₋₁)/xₜ₋₁, and the log return as log1p of that ratio: measured on 3,000 returns of size
10⁻⁶ against exact fractions, the errors were 0 and 2.2 × 10⁻¹⁶ (relative), against 8 × 10⁻⁷
for the obvious formulas. **[Beyond IB]**

**A series that does not vary is refused.** But "does not vary" has to allow for rounding: the
log returns of 3 × 1.01ᵗ should all be ln 1.01, yet each carries the rounding of the prices it
came from. The test compares the spread with 8ε times the size of that inherited rounding (ε ≈
2.2 × 10⁻¹⁶), not with the size of the returns themselves.

### 14.3 Rolling volatility
A **rolling standard deviation** is the SD of the last w values, recomputed at every time point.
For returns it is called **rolling volatility**: it shows calm and turbulent stretches. Two
choices are stated, not hidden:
- **Trailing window.** The value at t uses xₜ₋w₊₁ … xₜ only, never the future, so the same line
  could have been drawn on that day (forecasting in 5.6 and back-testing in Phase 6 need this).
  The first w − 1 points have no value and the line starts later.
- **Annualising** (returns only) multiplies by √a, a = 252 trading days, 52 weeks, 12 months or
  4 quarters. Why a square root? If returns are **uncorrelated with constant variance**, the
  variance of a sum of a returns is a times one return's variance, so the SD grows like √a.
  That is exact for log returns under those assumptions and an approximation for simple ones.

Each window's SD is centred on its own mean in two passes (as in 5.2), because the
one-pass formula Σx² − n x̄² loses every digit when the level is large and the spread small.

### 14.4 Autocorrelation: how much does each value remember?
The **autocorrelation at lag k** is the correlation between the series and itself shifted by k:

rₖ = Σₜ (xₜ − x̄)(xₜ₊ₖ − x̄) / Σₜ (xₜ − x̄)².

<!-- src: backend/src/simforge/quant/series/autocorrelation.py:37-45 -->
```python
def acf(x: FloatArray, nlags: int) -> FloatArray:
    """r_0 = 1, r_1..r_nlags."""
    d = centred(x * pow2_scale(x))
    den = float(d @ d)
    out = np.empty(nlags + 1)
    out[0] = 1.0
    for k in range(1, nlags + 1):
        out[k] = float(d[:-k] @ d[k:]) / den
    return out
```

A worked example (the tests use it): x = 1, 3, 2, 5, 4, 6. The mean is 3.5 and the deviations
are −2.5, −0.5, −1.5, 1.5, 0.5, 2.5, whose squares add to 17.5. The lag-1 products are 1.25 +
0.75 − 2.25 + 0.75 + 1.25 = 1.75, so r₁ = 1.75/17.5 = 0.1. The bottom always uses all n values;
the top has only n − k products, which pulls long lags towards 0 (the standard "biased" form,
chosen because it always gives a valid set of correlations).

The **ACF chart** plots r₁, r₂, … as bars with two bands:
- **±1.96/√n** is where about 95 % of the bars fall *if the values were independent*
  (white noise). With 20 lags, about one bar crossing by chance is expected.
- **Bartlett's band** widens with the lag: at lag k it assumes the autocorrelations *beyond*
  k − 1 are zero, so it asks "is there anything left at lag k, given what came before?".

The **partial autocorrelation** φₖₖ is the correlation at lag k after removing what lags 1 to
k − 1 already explain. An AR(1) process, xₜ = φxₜ₋₁ + eₜ, has ACF φ, φ², φ³, … (slowly fading)
but PACF φ at lag 1 and 0 after: the PACF says how many past values matter directly. SimForge
computes it from the ACF by the Durbin-Levinson recursion; if rounding makes the
autocorrelations inconsistent, the PACF stops and says so rather than showing nonsense.

**Ljung-Box** turns the first h autocorrelations into one test of "all of them are zero":
Q = n(n + 2) Σₖ rₖ²/(n − k), compared with a chi-square on h degrees of freedom. h is 10, or 2m
with a season of period m, capped at n/5 (the rule in Hyndman and Athanasopoulos, FPP3). The
p-value is **asymptotic**: good for large n.

**Checkpoint 14.2.** Why is r₁ of a random walk close to 1, and r₁ of its differences close to
0?

### 14.5 Stationarity: does it settle or wander?
A series is (loosely) **stationary** if its mean, spread and autocorrelations do not drift over
time: it keeps coming back to a level. A **random walk**, xₜ = xₜ₋₁ + eₜ, is not: it has a
**unit root**, every shock stays for ever, and its variance grows with t. The difference
matters because a regression of one random walk on another finds "significant" slopes far more
often than 5 % (a **spurious regression**), and a forecast of a random walk gets less certain the
further ahead it goes.

Two tests, with **opposite null hypotheses**:

| Test | Null | Small p means |
|---|---|---|
| ADF (augmented Dickey-Fuller) | the series has a unit root | evidence it is stationary |
| KPSS | the series is stationary | evidence it is not |

ADF regresses the change Δxₜ on the previous level xₜ₋₁ (plus some lagged changes, chosen by
AIC, up to a cap that grows like n^¼). If the series wanders, the level does not predict the
change, so the coefficient is 0; the test asks whether it is clearly negative. Its t statistic
does **not** follow Student's t under the null, which is why it has its own critical values
(MacKinnon's). KPSS measures how far the running sum of deviations strays. Both use the same
**deterministic part**: a constant (`c`) or a constant and a trend (`ct`), so their nulls stay
exact opposites.

Read together at 5 %:

| | KPSS does not reject | KPSS rejects |
|---|---|---|
| **ADF rejects** | stationary | conflicting |
| **ADF does not reject** | inconclusive | unit root |

"Inconclusive" usually means the series is too short to tell. "Conflicting" is common near a
unit root, with a break, or with a trend that `c` leaves out. Neither test proves its null.

**Honest limits.** KPSS's p-value comes from a short table (0.01 to 0.10); outside it the page
shows a bound ("< 0.01" or "> 0.10"). ADF's p-value comes from MacKinnon's approximation, which
returns exactly 0 or 1 for a statistic beyond either end of its table; the page shows "< 0.001"
or "> 0.99" instead of a 0 or a 1 that would look exact. Below 50 values the tests are not run: with an AIC lag
search ADF rejects a true unit root 24 % of the time at n = 20 (measured), so the table would
often say "stationary" for a random walk. From 50 to 99 a note gives the measured size.

**Checkpoint 14.3.** ADF gives p = 0.30 and KPSS gives p < 0.01. Which cell, and what would you
try next?

### 14.6 Seasons: STL decomposition
Monthly sales, temperatures and electricity use repeat every year. **STL** (Seasonal-Trend
decomposition by Loess, Cleveland et al. 1990) splits a series additively:

series = trend + seasonal + remainder.

It smooths with **loess** (local weighted regressions): first the seasonal pattern, one
smoother per position in the cycle (all Januaries, then all Februaries, …), then the trend from
what is left. The **remainder** is defined as what is left over, so the three parts add back to
the series exactly up to rounding; a per-run check confirms it. **Robust** weights make outliers
move the trend and season less. You choose the period (12 for monthly data with a yearly cycle);
the page never guesses it. A decomposition describes the data; it is not a model of how they
were made.

### 14.7 Scaling and libraries
Every statistic here (r, φ, the tests, the shape of STL) is **scale-free**, so the series is
first multiplied by an exact power of two to bring it near 1, and the STL parts and the rolling
SD are multiplied back exactly. Measured at review, statsmodels fails without this on extreme
data (KPSS raises on a random walk times 10¹⁶⁰). ADF, KPSS and STL come from **statsmodels**; its
version is in the response and in a saved run's summary, so a replay under another version shows
as a mismatch rather than passing silently.

### 14.8 How we know it works
| Claim | How it was checked | Label |
|---|---|---|
| r₁ is accurate | NIST's certified lag-1 autocorrelations (9 files) | Tested (independent reference) |
| ACF, PACF, Ljung-Box | The hand example in exact fractions; statsmodels on the same data | Tested (by hand, independent implementation) |
| ACF of an AR(1) | Within 4 standard errors of φᵏ at n = 20,000 | Tested (statistical, seeded) |
| Returns, rolling SD | Exact fractions and 60-digit logs; `statistics.stdev` per window | Tested (independent reference) |
| ADF at lag 0 | Equals the slope's t from our own OLS (5.4) | Tested (independent method) |
| Test size | ADF (lag 0), KPSS (c, ct), Ljung-Box inside the binomial 99.9 % band around 5 % | Tested (statistical, seeded) |
| Test power | Tested: ADF rejects ≥ 95 % on an AR(1) and KPSS ≥ 90 % on a random walk (n = 2,000); measured 100 % and 97 % | Tested (statistical, seeded) |
| STL | A line plus a centred season recovered within 10⁻¹¹; parts add up on every run | Tested; checked per run |
| Saved runs hold no names or values | A test reads the database row after a save | Tested |

### Exercises (no solutions)
1. Load **Random-walk prices**. Analyse `price` with no transform, then with `log_return`. For
   each, write down r₁, the Ljung-Box p and the joint reading, and explain the change in two
   sentences.
2. Load **AR(1) series**. Read φ off the ACF and off the PACF. Which is easier, and why? What
   should r₃ be in theory?
3. Load **Monthly series with a season**. Run with period 12, then with period 6. Which
   remainder looks more like noise, and what does the wrong period do to the seasonal part?
4. Take the monthly sample with `c`, then with `ct`. Which cell of the joint table changes, and
   which description of the series (a level, or a level plus a trend) fits the plot?

## Part 15 — Forecasting, and scoring forecasts honestly (roadmap 5.6)

### 15.1 The simplest honest guesses
Before trusting a clever forecast, ask what a lazy one would have said. The page `/quant/forecast`
always offers four lazy forecasts, the **baselines** (Hyndman and Athanasopoulos, *Forecasting:
Principles and Practice*, 3rd ed., §5.2, "FPP3"):

| Method | Forecast for every step ahead | When it is the right model |
|---|---|---|
| Mean | the average of the past, ȳ | values scattered around a fixed level |
| Naive | the last value, y_T | a random walk (prices, often) |
| Seasonal naive | the value one season ago | a strong repeating season |
| Drift | the line from the first value to the last, y_T + j(y_T − y₁)/(T − 1) | a random walk with a steady trend |

and one fitted model, the **AR(p)** (autoregression): yₜ = c + φ₁yₜ₋₁ + … + φₚyₜ₋ₚ + eₜ, a
regression of each value on the p before it. Part 13's least squares fits it; Part 14's PACF
hints at p; here AIC chooses it unless you do.

Why bother with baselines? Because a complicated model that cannot beat "tomorrow equals today"
is not forecasting, it is decorating. Every score on the page is relative to naive (or seasonal
naive when you give a period).

**Worked example (by hand).** y = 3, 5, 4, 6, 8 (T = 5), period m = 2, three steps ahead.

- **Mean:** ȳ = 26/5 = 5.2 at every step.
- **Naive:** 8, 8, 8.
- **Seasonal naive:** step 1 repeats the value one season back from step 1, y₄ = 6; step 2
  repeats y₅ = 8; step 3 goes round again, y₄ = 6. So 6, 8, 6.
- **Drift:** slope (8 − 3)/4 = 5/4, so 8 + 5/4 = 9.25, then 10.5, then 11.75.

**Checkpoint 15.1.** For y = 2, 4, 3, 5, 7, 6 write down all four baselines three steps ahead
(m = 2). Which two methods agree at step 2, and why?

### 15.2 Why intervals widen
A forecast without an interval hides how unsure it is. Each method has its own model of how the
series moves, and the interval comes from that model's errors.

**Naive, on a random walk.** If yₜ = yₜ₋₁ + eₜ with independent errors of SD σ, then
y_{T+h} = y_T + e_{T+1} + … + e_{T+h}. The forecast error is a sum of h independent errors, so
its variance is hσ² and its SD is **σ√h**. Errors add up; the fan opens like a square root.

**σ has to be estimated.** For naive, σ̂² is the average squared one-step change:
σ̂² = Σ(yₜ − yₜ₋₁)²/(T − 1). In the example the changes are 2, −1, 2, 2, so
σ̂² = (4 + 1 + 4 + 4)/4 = 13/4. The 95 % interval one step ahead is

  8 ± 1.96 × √(13/4) = 8 ± 3.53, from 4.47 to 11.53,

and three steps ahead 8 ± 1.96 × √(39/4) = 8 ± 6.12.

Each method divides by its own count of usable pieces (degrees of freedom), so that σ̂² is
unbiased: the mean by T − 1 (one mean estimated), naive by T − 1 (T − 1 changes), seasonal naive
by T − m (T − m seasonal changes), drift by T − 2 (T − 1 changes, one slope estimated).

**Drift needs one more term.** The slope is estimated from the same data, and its error grows
with the horizon: the forecast error's variance is σ²h(1 + h/(T − 1)). FPP3 prints T in place of
T − 1; with T − 1 increments the variance is exactly this (a test checks it by simulation at
T = 6, where the two differ most). **[Beyond IB]**

**A stationary AR levels off.** For an AR(1) with |φ| < 1, the error variance h steps ahead is
σ²(1 + φ² + φ⁴ + … + φ^{2(h−1)}) = σ²(1 − φ^{2h})/(1 − φ²), a geometric series. As h grows it
approaches σ²/(1 − φ²), the variance of the series itself: far ahead, the best guess is the
long-run mean, and the interval is as wide as the series' own spread. For a general AR(p) the
1, φ, φ², … become the **ψ-weights**: how much a shock today still moves the series j steps
later. A per-run check confirms them against the forecast recursion fed a single unit shock.

| Method | SD of the error h steps ahead |
|---|---|
| Mean | σ̂√(1 + 1/T) (flat) |
| Naive | σ̂√h |
| Seasonal naive | σ̂√(k + 1), k = full seasons already passed |
| Drift | σ̂√(h(1 + h/(T − 1))) |
| AR(p) | σ̂√(ψ₀² + … + ψ²_{h−1}) |

**Checkpoint 15.2.** An AR(1) has φ = 0.7 and σ = 1. Compute the 95 % half-width one step and
very many steps ahead. Why does the second not keep growing?

### 15.3 Training data and test data
How good is a forecaster? The tempting answer is to fit it to all the data and measure how
closely it follows them. That flatters it: the model has already *seen* those values, and a
model with enough knobs can follow anything it has seen. The question that matters is how well
it predicts values it has **not** seen.

**Rolling-origin evaluation** (FPP3 §5.10, "time series cross-validation") answers that
question many times over. Pick an origin t. Refit every method on y₁ … yₜ only, forecast the
next h values, and record the errors against what actually happened. Move the origin forward
and repeat. The page uses up to 200 origins spread evenly from an initial window to T − h.

```
origin 1:  [train train train train] test test
origin 2:  [train train train train train] test test
origin 3:  [train train train train train train] test test
```

The training data are cut in exactly one line of code, so a mistake cannot hide anywhere else:

<!-- src: backend/src/simforge/quant/series/evaluate.py:132-135 -->
```python
    for t in origins:
        train = y_work[:t].copy()  # the only slice of the data: nothing after t is visible
        trained_on.append(len(train))
        actual = y_orig[t : t + h]
```

A test changes every value after an origin and checks that nothing forecast at that origin
moved, for every method. A per-run check confirms that each origin's fits saw exactly t values.
Phase 6's backtests rest on the same guarantee.

**Checkpoint 15.3.** Someone fits an AR(12) to all 144 months, then reports its one-step errors
on months 100 to 144. Why is that score too good, and what would the page do instead?

### 15.4 MASE: better than naive?
Mean absolute error (MAE) is in the series' own units: 2.4 units of sales means nothing for
temperatures. Comparing across series needs a scale-free measure. **MASE** (mean absolute
scaled error; Hyndman and Koehler 2006) divides each error by Q, the average one-step error the
naive method made *inside that origin's training window*:

  MASE = mean of |error| / Q.

**MASE below 1 means the method's errors are smaller, on average, than naive's one-step errors
inside the training window; above 1, larger.** For one step ahead that is "better than naive";
further ahead even naive scores above 1 (below), so compare methods by their MASE on the same
origins. RMSE (root mean squared
error) punishes big misses more than MAE does; both are shown.

**Worked example.** y = 1, 3, 2, 4, 3, 5, 4, 6, 5, 7, 6, 8, origins after 6, 8 and 10 values,
h = 2, the naive method. At each origin naive forecasts the last value twice; the next two
actual values are one below and one above it, so every error is ±1 and MAE = 1. The scales:
the first six values change by 2, 1, 2, 1, 2, so Q = 8/5; after eight values Q = 11/7; after ten,
Q = 14/9. So

  MASE = (5/8 + 7/11 + 9/14)/3 ≈ 0.635.

Notice that MASE can be above 1 even for naive itself when h > 1: its errors several steps
ahead are bigger than its own one-step errors in the training window. The fair comparison is
between methods on the same origins, which is what the "against naive" column does.

A training window that is flat to rounding has Q ≈ 0; dividing by it would be meaningless, so
that origin is left out of MASE (MAE and RMSE keep it) and the page counts how many were.

The accuracy table is captioned *observed on this series and period, not a general ranking*. A
method that wins here can lose on the next series. **Scores are evidence, not verdicts.**

**Checkpoint 15.4.** Method A has MAE 3.0 and MASE 0.9; method B has MAE 2.8 and MASE 1.1 on a
different series. Can you say which method is better? What would you need?

### 15.5 Logs: the median, not the mean
Prices and sales grow by percentages, so their changes are often steadier on the log scale.
With **log** ticked, every method forecasts ln y, and the page maps back with exp.

The interval maps back exactly: exp keeps order, so if ln y lies between a and b with 95 %
probability, y lies between eᵃ and eᵇ with 95 % probability. The point does not map so simply.
If ln y is normal with mean μ and SD s, then e^μ is the **median** of y (half above, half below),
but the **mean** of y is e^{μ + s²/2}, larger. The page labels the point "median" and says so.
With s = 0.1 the two differ by 0.5 %; with s = 1 by 65 %.

**Checkpoint 15.5.** Why is the interval in the original units not symmetric around the median?

### 15.6 Plug-in intervals are too narrow
Every interval above uses σ̂ (and for the AR, φ̂) as if they were the true values. They are
estimates, so the intervals are a little too narrow. How much? The coverage section at the
bottom of the page simulates thousands of series and counts how often the true future value
lands inside each interval.

| Interval | What theory says | Label |
|---|---|---|
| Naive with the true σ, on a random walk | 95 % exactly | Exact |
| Naive with σ̂ | 2F_t(1.96) − 1 on n − 1 degrees of freedom: 94.03 % at n = 30 | Exact |
| Drift with σ̂ | the same on n − 2: 94.00 % at n = 30 | Exact |
| AR(1) with the true φ | 95 % exactly | Exact |
| AR(1) fitted (plug-in) | nothing simple | Observed: 88.9 % at n = 30, h = 5 |

The σ̂ shortfall is small and known exactly: using a Student-t quantile instead of 1.96 would
remove it. The fitted AR's shortfall is bigger and grows with h, because an error in φ̂ is
raised to the power h in the forecast. That is why every interval on the page is labelled
*approximate*.

**Checkpoint 15.6.** At n = 300 and h = 5 the fitted AR(1) covered 94.3 %. Why does a longer history
help?

### 15.7 How we know it works
| Claim | How it was checked | Label |
|---|---|---|
| Baselines and intervals | The y = 3, 5, 4, 6, 8 example in fractions; drift variance by simulation | Tested (by hand, seeded) |
| AR fit, forecasts, SEs, order | statsmodels' AutoReg and ar_select_order on seeded series | Tested (independent implementation) |
| Ljung-Box on AR residuals | statsmodels' acorr_ljungbox | Tested (independent implementation) |
| ψ-weights | AR(1) closed form; the recursion's impulse response on every run | Tested; checked per run |
| No look-ahead | Perturbing the future changes nothing at the origin, every method | Tested (invariant) |
| MASE | The 12-value example in fractions | Tested (by hand) |
| Coverage | True-σ, true-parameter and Student-t rows inside the 99.9 % binomial band | Tested (seeded) |
| Huge, tiny and explosive data | Values near 10³⁰⁰ and 10⁻³⁰⁰ give the same answers scaled; overflow is null with a note | Tested |

### Real data: CO₂ and oil
The page's own sample is now a real one: carbon dioxide at Mauna Loa, every month from 1959 to 2025
(NOAA). It has what the invented series were built to have, a trend and a yearly season, but nobody
chose its rules. The AR model does best here because it can follow both at once. That is a result
about these 804 months, not proof that AR models are best.

**Brent oil price** (US EIA, monthly from 1988) is there for the backtest pages. It is one market
with one history. If a rule beats holding on it, ask what Part 18 asks: how many rules were tried?

### Exercises (no solutions)
0. Forecast the CO₂ series 24 months ahead. Which methods miss the yearly swing, which miss the
   climb, and which miss both?
1. Load **Monthly series with a season**, period 12. Which methods beat seasonal naive, by how
   much, and does the per-step MAE chart say the advantage holds at every horizon?
2. Load **Random-walk prices** without log, choose naive's bands, and read its 95 % half-width at
   steps 1, 4 and 9 from the CSV. Do their ratios match √h? (With log the bands are exp-mapped and
   lopsided, so take ln of the ends first.)
3. Load **AR(1) series**. AIC's order and φ̂: how close to the true φ = 0.7 in its description?
   Set the AR order to 6 and compare the MASE. What does a too-large order cost?
4. In the coverage section, keep n = 30 and raise h from 1 to 10 for the AR(1). Plot the fitted
   coverage against h by hand. Explain the shape in two sentences.


## Part 16 — Backtesting a trading rule honestly (roadmap 6.1)

### 16.1 A backtest replays decisions in time order
A **backtest** asks: "if I had followed this rule in the past, what would have happened?" The
page `/quant/backtest` takes one price series and one rule, and walks through the days in order.
On each day the rule may look at prices **up to and including that day's close**, and nothing
after. Then it decides to be long (+1, own the asset), flat (0) or short (−1, gain when the price
falls).

The easiest way to fool yourself is to let the rule peek. A *centred* moving average (the
average of the 5 days around today, 2 of them in the future) looks smooth and clever in a
backtest and cannot be computed on the day. This kind of mistake is called **look-ahead**. Real
research code leaks like this in one line: a z-score over the whole sample, or a parameter
chosen on all the data.

SimForge guards against it in two ways:
- **By construction.** Every window statistic is computed one window at a time from that
  window's own prices, so a signal on day t cannot depend on day t + 1.
- **By a test that can fail.** Cut the price series after day t and rerun the rule. If the
  signals up to t change, the rule looked ahead. The tests do this for **every** t on random
  and sample series and demand bit-for-bit equality. A deliberately leaky rule (the centred
  average) is kept in the tests, and the check must catch it, which shows the check has teeth.
  Every run on the page repeats it at 5 cut points (the *no_look_ahead* check).

**Checkpoint 16.1.** A rule goes long when today's price is below the average of the *whole*
series. Explain in one sentence why this leaks, and which cut of the series would expose it.

### 16.2 When the trade happens
Deciding at a close and trading at that same close assumes you can act on a price the instant
you see it. SimForge is more careful: **a decision at the close of day t is traded at the close
of day t + 1**, so it first earns the return from t + 1 to t + 2. In symbols, with sₜ the signal
and wₜ the position held after the trade at the close of t:

  wₜ = sₜ₋₁,  and the position over (t − 1, t] is wₜ₋₁, earning rₜ = Pₜ/Pₜ₋₁ − 1.

<!-- src: backend/src/simforge/quant/backtest/engine.py:157-161 -->
```python
def positions(s: SignalArray) -> SignalArray:
    """w_0..w_{n-1}: w_0 = 0, w_t = s_{t-1}."""
    w = np.zeros(len(s), dtype=np.int8)
    w[1:] = s[:-1]
    return w
```

**Worked example (by hand).** P = 10, 11, 12, 11, 10, 11, 12 (days 0-6). Rule: momentum with
L = 1 (long if the price rose since yesterday, short if it fell), long and short, cost 1 %.

| Day t | 0 | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|---|
| Pₜ | 10 | 11 | 12 | 11 | 10 | 11 | 12 |
| signal sₜ | 0 (undefined) | +1 | +1 | −1 | −1 | +1 | +1 |
| position wₜ = sₜ₋₁ | 0 | 0 | +1 | +1 | −1 | −1 | +1 |

The first signal is defined at f = 1, so the first period a position can earn is t = f + 2 = 3;
the **span** is t = 3 to 6 (m = 4 periods). Each period's gross return is gₜ = wₜ₋₁ rₜ:
−1/12, −1/11, −1/10 (short while the price rose 10 %), −1/11. Every one is a loss. The rule
keeps arriving one day late on a zig-zag. Section 16.3 adds the costs; equity ends at
**1323/2000 = 0.6615**, a 33.85 % loss. The same signals traded at the close they saw would have
ended at 64827/68750 ≈ 0.943: the delay alone moves the result by more than a quarter of the
starting money. A test pins both numbers, so a change to the timing cannot pass unnoticed.

The delay also decides which patterns a rule can use. If today's return only predicts
*tomorrow's* (a one-day memory), a rule that trades a day late earns the return two days ahead,
where the memory has almost gone. The *Prices with momentum* sample has trends that last weeks
instead, so momentum with L = 20 profits there while L = 1 earns about nothing.

**Checkpoint 16.2.** On P = 10, 12, 14, 16, 18 with momentum L = 1, long only, at which close is
the first trade, and which period first earns?

### 16.3 Costs, turnover and the break-even cost
Every trade costs something: commission plus about half the gap between the buying and the
selling price (half the **bid-ask spread**). SimForge charges c per unit traded, in basis points
(1 bp = 0.01 %), paid from equity when the trade happens. Going from long to short trades 2
units. With τₜ = |wₜ₋₁ − wₜ₋₂| the units traded at the close before period t:

  1 + Rₜ = (1 − c·τₜ)(1 + gₜ),  equity Eₜ = Eₜ₋₁ (1 + Rₜ), E = 1 at the start of the span.

In the example, τ = 1, 0, 2, 0, so the factors are 0.99 × 11/12, 10/11, 0.98 × 9/10 and 10/11,
whose product is 1323/2000.

**The break-even cost.** Expand the formula: Rₜ = gₜ − c·τₜ(1 + gₜ). The average net return is
zero exactly when

  c* = Σ gₜ / Σ τₜ(1 + gₜ).

At c*, the average period return and so the **Sharpe ratio** are exactly zero. Equity still
shrinks a little at c*: returns that average zero compound to less than 1 (a 10 % gain then a
10 % loss leaves 0.99). So c* is where the rule stops having any average edge, not where it
breaks even in money. The page shows it in bps, or says "no trades", "loses before costs" (Σg ≤ 0, as
in the example) or "above 500 bps" (beyond the model's range).

*Second example.* P = 100, 101, 102, 103, 102, 103, 104, 105, momentum L = 1, long only. The
positions over the span are long, long, long, flat, long, so g = 1/102, −1/103, 1/102, 0, 1/104
and τ = 1, 0, 0, 1, 1. Then c* = 10661/1649545 ≈ 0.00646, **64.6 bps**. The test checks this in
exact fractions and that the mean net return at c* is zero.

A rule that trades every day can have a real edge and still lose it all to costs: compare the
break-even cost with what trading really costs you.

**Checkpoint 16.3.** Why does a long-to-short switch count as 2 units, and what happens to c*
if a rule trades twice as often with the same gross returns?

### 16.4 Reading the metrics
Every number is for the span, for both the rule and **buy-and-hold over the same days** (long
from the same close, paying the same entry cost, so its equity is exactly (1 − c)·P_end/P_start).
A rule is only interesting if it beats doing nothing clever.

| Metric | Meaning | Watch out |
|---|---|---|
| Total return | E_end − 1 | one path, one number |
| Annual return | E_end^(q/m) − 1, geometric | q periods per year: 252 trading days, 52 weeks, 12 months |
| Volatility | SD of the period returns × √q | |
| Sharpe ratio | mean / SD × √q, risk-free rate 0 | √q assumes uncorrelated returns (Lo 2002) |
| Largest drawdown | the biggest fall from a running peak | starts from E = 1, so an early loss counts |
| Exposure, hit rate | share of periods holding, share of those that gained | |

Periods per year are suggested from the dates: about one day apart with at least 95 % weekdays
gives 252, other daily data 365, otherwise 365.25 divided by the median gap in days (so hourly
data give 8,766).

**Ruin.** A short loses everything if the price doubles in one period (1 + gₜ ≤ 0). Then equity
is 0 from that day, the metrics stop there and the page says so. A long-only rule cannot be
ruined, because a price cannot fall below 0.

### 16.5 Numerical care **[Beyond IB]**
- **Bit-exact windows.** A moving average computed as a difference of running sums is fast but
  inexact: on a constant series of 123.456 the fast and slow averages differed in the last bits
  and created false crossings. Each window is therefore summed on its own (in blocks of 4,096
  windows, so memory stays small at 50,000 rows), which also makes the truncation test exact.
- **A tie band.** Two averages of the same constant prices can still differ by rounding. The
  crossover counts as a tie (signal 0) when |fast − slow| ≤ 4 × slow × ε × the largest price in
  the window, where ε = 2⁻⁵² ≈ 2.2 × 10⁻¹⁶. (Observed in the plan's review, not a test: on
  hundreds of constant series the largest gap was about 17 times smaller than the band.)
- **Exact rescaling.** Prices are multiplied by a power of two before any window statistic, so
  10⁻¹⁷⁰ or 10²⁰⁰ cannot underflow or overflow, and signals are unchanged.
- **Error bounds that fit the arithmetic.** A long period's factor is the ratio Pₜ/Pₜ₋₁ itself
  (one rounding). The benchmark is checked against its closed form within (4m + 3)ε. The float
  check of c* bounds the mean by 4ε(1 + |g|), not by ε|R|, because Rₜ = (1 + Rₜ) − 1 cancels.

### 16.6 What one backtest cannot tell you
A backtest is one path through history. Its Sharpe ratio is an estimate with a standard error
of roughly √((1 + SR²/2)/n) for independent returns, so a few hundred days can make a lucky rule
look skilled. And if you try many rules and settings and keep the best, the best looks better
than it is. Part 17 (roadmap 6.2) adds out-of-sample testing and intervals; Part 18 (6.3-6.4) makes the
overfitting visible and deflates it.

### 16.7 How we know it works
| Claim | How it was checked | Label |
|---|---|---|
| Positions, costs, equity | The 7-price example in fractions; delay and no delay differ | Tested (by hand) |
| Break-even cost | The 8-price example in fractions; mean net return 0 at c* in floats | Tested (by hand) |
| No look-ahead | Every cut of 3 random and the sample series, bit-exact; a leaky rule fails | Tested (invariant) |
| Benchmark | (1 − c)P_end/P_start within (4m + 3)ε, also on every run | Tested; checked per run |
| Drawdown | Against the O(m²) definition, exact | Tested (brute force) |
| Extreme and constant prices | 10⁻¹⁷⁰, 10²⁰⁰, 1.7 × 10³⁰⁸ constant: same signals, no false trades | Tested |
| Samples' planted edges | Momentum: return autocorrelations far above noise; mean reversion: AR coefficient 0.97 within 4 standard errors | Tested (fixed files) |

### Exercises (no solutions)
1. Load **Prices with momentum**. Run momentum with L = 1, 5 and 20, long only, at 10 bps. Which
   L has the best Sharpe, and is it above buy-and-hold's? Note the break-even cost of each, and
   explain with 16.2 why L = 1 does worst.
2. Load **Mean-reverting prices**. Run mean reversion (window 20, k = 1.5) long and short, then
   momentum L = 20. Explain from the sample's description why one wins.
3. Load **Random-walk prices**. Try several rules. Its log returns are independent, so no rule
   has a timing edge. What do the results tell you about trusting one good-looking backtest?
4. Raise the cost on your best rule from Exercise 1 until the Sharpe ratio reaches zero. Does
   that match the break-even cost the page printed?


## Part 17 — Out-of-sample testing, and how sure a Sharpe ratio is (roadmap 6.2)

### 17.1 A backtest that chose its own settings grades its own exam
In Part 16 you picked one setting (say momentum with L = 20) and ran it. In practice people try
many settings and keep the best. The trouble: the best of many backtests is partly the best
*luck*. Imagine 20 students each guessing a 10-question true/false test. The top score will be
well above 5 out of 10, yet nobody knew anything. Picking the best setting on the same prices
you then report is the same mistake, and the reported Sharpe ratio flatters it.

The fix is the one every exam uses: study on some questions, get graded on others. Split the
history into **train** periods (where you choose) and **test** periods (where you are judged).
The test periods come **after** the train periods, because in real life you cannot study
tomorrow's prices.

**Checkpoint 17.1.** Why must the test periods come after the train periods for prices, when a
random split is fine for, say, a survey of students?

### 17.2 Holdout and walk-forward
The section **Out of sample** on `/quant/backtest` offers two splits:
- **Holdout.** Choose on the first 70 % of the periods (you can set 50-90 %), test once on the
  rest.
- **Walk-forward.** Choose on a train window, test on the next test window, then slide forward
  and choose again. *Rolling* uses only the last train window (the market may have changed);
  *anchored* uses everything so far (more data, older data).

Every setting's positions are computed once on the whole series with the causal engine from
Part 16, so a window of them never contains a later price. In each fold the setting with the
best **in-sample** Sharpe ratio wins (ties go to the first in the grid). Then the test windows
are joined into one **out-of-sample path**. It starts flat and pays to enter, and when the
chosen setting changes at a fold boundary, that change is a trade and pays its cost:

<!-- src: backend/src/simforge/quant/backtest/walk_forward.py:147-153 -->
```python
def joined_positions(grid: GridArray, chosen: list[int], folds: list[Fold]) -> SignalArray:
    """w[t-1] = the chosen configuration's w[t-1] for every test period t; 0 elsewhere, so the
    path starts flat (w[T1-2] = 0) and a switch at a boundary is charged like any trade."""
    w = np.zeros(grid.shape[1], dtype=np.int8)
    for c, f in zip(chosen, folds, strict=True):
        w[f.test_start - 1 : f.test_end - 1] = grid[c, f.test_start - 1 : f.test_end - 1]
    return w
```

The folds table shows, for every fold, the chosen setting, its **in-sample** Sharpe ratio (the
winner's own score) and the **out-of-sample** Sharpe ratio of the test window side by side. The
gap between the two columns is the first sign of overfitting; roadmap 6.3 turns it into a
dashboard.

Each run checks itself: the series is **cut** at a fold's train end and every setting is
recomputed. If anything chosen in that fold changes, something used a later price. The tests
also feed it a deliberately peeking grid, which it must catch.

**Example (observed, 2026-12-11).** On *Prices with momentum*, momentum lookbacks 1, 5, 10, 20
and 40, rolling 250/125, long and short, 5 bps: 6 folds, 4 different winners, an
out-of-sample Sharpe ratio of about 2.4 against 1.2 for buy-and-hold. One fold's winner scored
4.7 in-sample and −1.8 out-of-sample: the in-sample column flatters.

### 17.3 A Sharpe ratio has a standard error
A Sharpe ratio from n returns is an **estimate**, so it has a standard error (SE): how much it
would wobble if history were replayed with fresh luck. For independent, normally distributed
returns, Lo (2002) gives, per period,

  SE ≈ √((1 + SR²/2) / n).

Intuition: the 1 is the uncertainty in the mean (as for any average), the SR²/2 is the extra
uncertainty from estimating the SD too. With n = 250 days and a daily SR of 0.05 (about 0.8 a
year), SE ≈ 0.063 a day, about 1.0 a year. So a one-year backtest with an annual Sharpe of 0.8
cannot tell skill from no skill: the 95 % interval, 0.8 ± 1.96 × 1.0, includes 0.

Mertens (2002) keeps independence but allows **skewed** and **fat-tailed** returns:

  SE ≈ √((1 + SR²/2 − γ₃·SR + (γ₄ − 3)·SR²/4) / n),

with skewness γ₃ and kurtosis γ₄ (3 for a normal distribution). Both are **asymptotic**: they are
the large-n answer. Both assume independent returns, and the page says so.

**Checkpoint 17.3.** Show from the formula that Mertens' SE equals Lo's when γ₃ = 0 and γ₄ = 3.

### 17.4 The stationary bootstrap: resampling without losing the order
The **bootstrap** asks "what other paths could this one have been?" by resampling the returns
you have. Plain resampling shuffles single days, which destroys any pattern from one day to the
next (momentum lives in exactly that). The **stationary bootstrap** (Politis and Romano 1994)
resamples **blocks** of consecutive days instead, with random lengths averaging b, wrapping round
the end. Inside a block the order survives. SimForge uses b = ⌈n^{1/3}⌉ by default (a rule of
thumb, stated as such), draws everything from one seeded generator, and reports **percentile**
intervals: the middle 95 % of the resampled values. They are labelled **approximate**. The
mean-return interval is for the simple average period return × periods per year, not the
compounded annual return in the metrics table (compounding makes that one larger when returns
are volatile). The drawdown interval is labelled **illustrative**: no result says it covers
anything.

### 17.5 Does "95 %" keep its promise? A simulation
The section **How sure is a Sharpe ratio?** simulates many return series whose true Sharpe
ratio is known, builds each interval, and counts how often it contains the truth. Each row
states its large-n limit:

| Returns | Lo | Mertens | Bootstrap |
|---|---|---|---|
| independent, normal | 95 % | 95 % | about 95 % as b grows |
| independent, Student-t (5 df) | 95 % only if the true SR is 0; below otherwise (94.8 % at 0.1, 91.0 % at 0.5) | 95 %, reached slowly | about 95 % |
| AR(1), φ = 0.3 | about 85 % | about 85 % (the returns are normal, so it equals Lo) | about 95 % as b grows |

For Student-t returns, Lo's formula misses the fat-tail term (γ₄ − 3)SR²/4 = 1.5 SR², which is
zero only at SR = 0. Why about 85 % for AR(1)? Positively correlated returns make the mean wobble more: its variance
is about (1 + φ)/(1 − φ) ≈ 1.86 times the independent value, so the true SE is √1.86 ≈ 1.36
times Lo's, and a ±1.96 Lo interval is really ±1.44 true SEs, which catches about 85 %.

**Observed (seed 1, n = 250, 1,000 series, SR = 0.1):** independent normal: Lo 94.5 %, Mertens
94.5 %, bootstrap 92.5 %. AR(1): Lo 83.8 %, Mertens 83.9 %, bootstrap 90.9 %. The bootstrap is
the only one that partly corrects for the correlation; at this n its blocks (b = 7) are still
short, so it falls short of 95 %.

A finding from building it: with Student-t (5 df) returns, Mertens' SE approaches the truth
**slowly** (measured SE ratios 0.964 at n = 500, 0.985 at 2,000, 1.003 at 8,000), because that
distribution's 8th moment is infinite. Asymptotic means "eventually", not "at your n".

### 17.6 How we know it works
| Claim | How it was checked | Label |
|---|---|---|
| Lo's SE | Against the exact SD of the Sharpe estimate from the noncentral t distribution (scipy), within relative 3/n at n = 50, 250, 1,000 | Tested (independent reference) |
| Mertens' SE | Equals Lo's at normal moments; matches 100,000-series Monte Carlos for Laplace and skewed χ²(5) returns, where Lo's does not | Tested (Monte Carlo) |
| Bootstrap draws | b = 1 gives i.i.d. indices (chi-square test); block lengths average b; wrap-round; same seed, same draws | Tested (invariants of the code path) |
| Folds and selection | Hand-worked folds; a 3-setting grid with a known winner; ties to the first | Tested (by hand) |
| No future in selection | Cutting at a train end changes no choice; a peeking grid is caught; also on every run | Tested; checked per run |
| One walk-forward fold = holdout | Identical positions and metrics | Tested (invariant) |
| Lo's coverage at n = 2,000 | 5,000 normal series, SR 0 and 0.2: inside the 99.9 % binomial band of 95 %, widened 0.5 % | Tested (simulation) |
| Request time | Worst accepted requests 2.9-3.2 s on the cloud CPU, under 4 s | Observed (timed test) |

### Exercises (no solutions)
1. On *Prices with momentum*, run lookbacks 1, 5, 20, 60 with walk-forward 250/125. Compare the
   in-sample and out-of-sample columns. Which fold flattered most?
2. Run the same grid on *Random-walk prices*. The in-sample Sharpe ratios are still positive.
   Explain why, using 17.1.
3. Switch from rolling to anchored. Does the chosen setting change less often? Why might it?
4. In the simulation, set AR(1), 100 series, and raise n from 100 to 2,000 with the bootstrap on
   (more series would pass the work limit). What happens
   to Lo's coverage, and to the bootstrap's? Connect each to its stated limit.
5. Compute Lo's SE by hand for a daily SR of 0.05 over 500 days, then annualise (× √252). Is an
   annual Sharpe ratio of 0.8 distinguishable from 0?


## Part 18 — Overfitting: why the best backtest flatters, and how to deflate it (roadmap 6.3-6.4)

### 18.1 An experiment you can do with coins
Give 20 friends a coin each. Each friend is a "strategy": heads means the market goes up
tomorrow. Toss for 100 days and score each friend. Nobody has any skill, yet the best friend
will look impressive, often 60 or more correct out of 100. Choose that friend as your
"strategy" and you will be disappointed, because tomorrow they are as good as a coin again.

A grid of trading settings is the same 20 friends. Each setting gets a Sharpe ratio on the
past; the best one is partly skill (if any) and partly the luckiest coin. The more settings you
try, the luckier the luckiest one is. This is **overfitting by search**, and it is the most
common way a backtest lies without anyone cheating.

**Checkpoint 18.1.** If you tried 200 friends instead of 20, would the best score go up, down
or stay the same? Would the best friend's *skill* change?

### 18.2 Reading the dashboard on `/quant/overfitting`
The page runs every setting of one rule on a **holdout split** (Part 17): Sharpe ratios on the
first 70 % (in-sample, where you would choose) and on the rest (out-of-sample, where you are
judged). For moving-average crossover and mean reversion the two grids are drawn as
**heatmaps** on one shared colour scale (red below 0, blue above); for momentum, with one
parameter, as two lines against the lookback. A ★ marks the in-sample best. The settings
table under the charts holds the same numbers.

Three things to look for:
- **Decay of the best.** The in-sample best's out-of-sample Sharpe ratio is usually lower. That
  gap is not bad luck: it is the selection effect of 18.1 being removed. On one run it can go
  either way: on both bundled samples the best happens to do *better* out of sample, because
  the test period is short and one draw is noisy.
- **Does in-sample rank predict out-of-sample rank?** Spearman's rank correlation over all
  settings (Part 7's rank idea) is near +1 if good settings stay good, near 0 if the ranking was
  luck, and negative in the classic overfitting picture. It is labelled *observed*: one series
  gives one draw, so it has no p-value here (neighbouring settings are not independent).
- **Islands versus plateaus.** A lone bright cell among dull ones is suspicious; a broad
  plateau of similar values suggests the rule is not balanced on a knife-edge.

**Checkpoint 18.2.** Why do both heatmaps share one colour scale? What could you wrongly
conclude if each had its own?

### 18.3 How good does the best look on pure noise?
Turn 18.1 into numbers. A Sharpe ratio estimated from n periods of returns with true Sharpe 0
has a standard error of about 1/√n (Lo, Part 17.3). If N settings were *independent*, the best
would be the largest of N such estimates. The expected largest of N standard normal numbers,
E[max of N], is an integral that the code evaluates numerically (to better than 1e-10):

| N | 1 | 2 | 10 | 20 | 100 | 400 |
|---|---|---|---|---|---|---|
| E[max of N] | 0 | 0.564 | 1.539 | 1.867 | 2.508 | 2.968 |

It grows like √(2 ln N) for very large N (3.03 at N = 100, so that formula is only a rough
guide for real grids). The page's "best expected on noise" is E[max of N] / √n, annualised: with
7 momentum lookbacks it is about 0.87 a year on *Prices with momentum* (1,000 prices) and 1.59 on
*Random-walk prices* (500 prices, and 365 periods a year from its daily dates: fewer periods
mean bigger luck, and the annualisation differs). It is an
**upper guide**: grid settings are strongly correlated (lookback 20 and 25 make similar trades),
so the effective number of independent tries is smaller than N, and costs pull a useless
setting's true Sharpe below 0.

**Checkpoint 18.3.** Two settings that always make the same trades count as N = 2 on the page.
How many independent tries are they really?

### 18.4 Shuffling: a null that accounts for every setting
To ask "could the whole search have found this on structureless data?", build that data from
the series itself. Take the in-sample returns and put them in a random order: the same ups and
downs, the same average, spread, skew and fat tails, but no order. Rebuild a price path,
rerun **the whole search** (every setting, choose the best) and record the best Sharpe ratio.
Do this B times.

<!-- src: backend/src/simforge/quant/backtest/overfit.py:195-208 -->
```python
    g = p[1:] / p[:-1] - 1.0
    observed = search(rebuild(float(p[0]), g))
    rng = np.random.Generator(np.random.PCG64(seed))
    trace = np.empty(reps, dtype=np.float64)
    for b in range(reps):
        stop_if_cancelled()
        s = search(rebuild(float(p[0]), g[rng.permutation(len(g))]))
        trace[b] = math.nan if s is None else s
    arr = trace[~np.isnan(trace)]
    undefined = reps - len(arr)
    if observed is None:
        return NullResult(None, arr, undefined, 0, None, trace)
    exceed = int(np.count_nonzero(arr >= observed))
    return NullResult(observed, arr, undefined, exceed, (1 + exceed) / (reps + 1), trace)
```

The p-value is (1 + number of shuffles at or above the observed best) / (B + 1). The "1 +"
counts the real series as one of the orders, which makes the test **exactly valid** when the
returns are exchangeable (any order equally likely, as for independent returns): it rejects at
most 5 % of the time at p ≤ 0.05. Because each shuffle reruns the whole search, the null already
contains the luck of trying N correlated settings: no correction for N is needed.

What a small p means, precisely: the search exploits the **order** of the returns. That order
could be a trend, mean reversion, or just volatility clustering (calm and wild days bunching
together), which shuffling also destroys. It does **not** mean the strategy is profitable, or
that it beats buying and holding after costs. On *Prices with momentum* (the page's
defaults: lookbacks 1, 5, 10, 20, 40, 60, 120, long only, 10 bps, 200 shuffles, seed 12345)
p ≈ 0.005; on *Random-walk prices* with the same inputs p ≈ 0.83.

**Checkpoint 18.4.** Why must the shuffles use only in-sample returns?

### 18.5 PSR and DSR: one probability for the best **[Beyond IB]**
The **probabilistic Sharpe ratio** (Bailey and López de Prado, 2012) asks how confidently a
measured Sharpe ratio SR̂ clears a benchmark SR*:

PSR(SR*) = Φ( (SR̂ − SR*)·√(n − 1) / √(1 − γ₃·SR̂ + (γ₄ − 1)·SR̂²/4) ),

with per-period Sharpe ratios, sample skewness γ₃ and kurtosis γ₄ (3 for a normal). Negative skew
and fat tails widen the denominator, so they lower PSR: a strategy that earns small gains and
rare crashes gets less credit. It is asymptotic and assumes independent returns.

The **deflated Sharpe ratio** (2014) sets the benchmark to the best you would expect from N
useless tries: SR₀ = √V · E[max of N], where V is the variance of the N settings' in-sample
Sharpe ratios. DSR = PSR(SR₀). With N = 1, SR₀ = 0 and DSR = PSR(0). Read both as confidence
levels with 0.95 as the usual bar; neither is a p-value, and neither is the probability of
making money.

Why the shuffle p and DSR can disagree: the shuffle reruns the real, correlated search; DSR
pretends the N settings were independent, which overstates the luck, so DSR is **conservative**.
Our tests found it is far more conservative than "5 % false alarms": with N = 10 independent
noise strategies and V known, DSR > 0.95 happens about 0.7 % of the time (exactly
1 − Φ(E[max] + 1.645)^N), and less with V estimated. On *Prices with momentum* above, PSR(0) ≈
0.9996 but DSR ≈ 0.88: the edge is real (the shuffle says so), yet DSR is not convinced, because
it charges for 7 tries as if they were independent.

**Checkpoint 18.5.** Show that the DSR formula with N = 1 is exactly PSR(0).

### 18.6 What this cannot tell you
- One series is one draw. A good dashboard on one asset is weak evidence about the next asset.
- The grid itself was chosen by someone who had seen the data: no test can deflate choices that
  were never written down.
- Exchangeability fails when volatility clusters, so a small shuffle p can come from volatility
  timing rather than direction timing.
- The effective N is unknown; this page shows N and leaves its interpretation to you.

### 18.7 How we know it works
| Claim | How it was checked | Label |
|---|---|---|
| E[max of N] | Closed forms for N = 1-3, Harter's (1961) table for N = 4, 5, 10, 100 (6 decimals), a Monte Carlo at N = 20 | Tested (independent reference) |
| Best Sharpe on noise | 20,000 Monte Carlo grids of N independent normal series: mean best = E[max]/√n within 4 standard errors plus 3/n | Tested (simulation) |
| Shuffle p-value size | 400 random-walk series, a 2 × 2 MA grid, B = 99: p ≤ 0.05 in at most the exact binomial 99.9 % bound | Tested (simulation) |
| DSR | The paper's worked example (annual SR 2.5, 1,250 days, N = 100): 0.9004; N = 1 equals PSR(0) | Tested (published example; algebra) |
| PSR calibration | 20,000 normal series at the true Sharpe: PSR > 0.95 in 5 % ± band | Tested (simulation) |
| DSR false alarms | N = 1: 5 %; N = 10 with V known: the exact formula above, within binomial bands | Tested (simulation) |
| Out-of-sample column | Against a plain NumPy momentum backtest | Tested (independent reference) |
| No future | Cutting the series at the train end leaves every in-sample number and the shuffles unchanged; also on every run | Tested; checked per run |
| Detection of a real edge | *Prices with momentum*: p ≤ 0.05 for seeds 1-5 (p = 0.0099 at B = 100) | Observed (regression guard) |
| Request time | Worst accepted requests 1.7-3.0 s on the cloud CPU, under 4 s | Observed (timed test) |

### Exercises (no solutions)
1. On *Random-walk prices*, run momentum with lookbacks 1, 2, 3, ... 20. Note the best
   in-sample Sharpe and the "best expected on noise". Are they close? Repeat with 3 lookbacks.
2. On *Prices with momentum*, compare the shuffle p with DSR. Explain the disagreement in two
   sentences, using 18.4 and 18.5.
3. Run a 10 × 10 mean-reversion grid on *Mean-reverting prices*. Is the bright region an island
   or a plateau? What does that suggest?
4. Raise the cost to 50 bps on *Prices with momentum*. Which number moves most: the in-sample
   best, the out-of-sample best, or p? Why does p move at all?
5. Using the E[max] table, how many independent useless settings would you need before the
   best one's expected Sharpe ratio passes 1.0 a year over 1,000 daily prices (q = 252)?


## Part 19 — IB Foundations Q2: can one thing predict the other?

*Track A (IB Foundations), Maths AA 4.4 and 4.10. Page: `/foundations/quant/correlation`. Model
`quant.foundations.regression`.* Part 13 fits lines too, and asks how sure the slope is. This page
stays with what a graphic calculator gives you, and with what those numbers mean.

### 19.1 r: how close to a line? **[IB Maths]**
Take each point's distance from the mean point: `x − mean x` across and `y − mean y` up. If the two
are usually both positive or both negative, their products add up to a large positive number. That sum
is Sxy. Dividing by `√(Sxx·Syy)` removes the units, and leaves a number from −1 to 1: r.

The starting data are eight made-up students: hours of revision and test scores. Mean x is 4.5 and
mean y is 61. Sxx = 42, Sxy = 151 and Syy = 830, so

`r = 151/√(42 × 830) = 0.809`

r has no unit, so measuring in minutes instead of hours changes nothing. What it can't see is a
curve: points on a perfect U can have r = 0.

### 19.2 Which line is best?
A line misses most points. Draw a square on each miss. The best line is the one whose squares have the
smallest total area. The moving picture shows this: the line turns about the mean point, goes past the
best position and comes back, and the total under the picture falls to its lowest value and stops.

The best line always goes through the mean point, and its gradient is `a = Sxy/Sxx`. Here
`a = 151/42 = 3.60`: each extra hour goes with 3.6 more marks. The intercept `b = 61 − 4.5a = 44.8`
is what the line gives at zero hours. That only means something if zero is near your data.

<!-- src: backend/src/simforge/foundations/quant/regression/model.py:68-75 -->
```python
def _fit(known: Sequence[Fraction], wanted: Sequence[Fraction]) -> tuple[Fraction, Fraction]:
    """Gradient and intercept of the least-squares line that predicts ``wanted``."""
    n = len(known)
    mean_k, mean_w = sum(known, Fraction(0)) / n, sum(wanted, Fraction(0)) / n
    s_kw = sum(((k - mean_k) * (w - mean_w) for k, w in zip(known, wanted, strict=True)), 0)
    s_kk = sum(((k - mean_k) ** 2 for k in known), 0)
    gradient = Fraction(s_kw) / s_kk
    return gradient, mean_w - gradient * mean_k
```

The names are `known` and `wanted`, not x and y, because the same function makes both lines. The
numbers are `Fraction`s, so 0.1 is one tenth and nothing is rounded until the end.

### 19.3 Two lines, two jobs
The y-on-x line makes the **vertical** misses small, so use it to predict y. To predict x, use the
x-on-y line, which makes the **horizontal** misses small. They are different lines unless r is 1 or
−1. Try it: from y = 79 the x-on-y line gives x = 7.77. Put 7.77 into the other line and you get 72.8,
not 79. Neither line is wrong. Each answers its own question.

Multiply the two gradients and you get r² exactly: `(Sxy/Sxx)(Sxy/Syy) = Sxy²/(Sxx·Syy)`.

### 19.4 When not to trust it
- **Outside the data** (extrapolation). At 20 hours the line promises 117 marks. The data stop at 8.
- **Few points.** With three unrelated pairs, |r| is above 0.9 more than a quarter of the time.
- **One odd point.** Change the last score to 20 and r falls from 0.809 to −0.08.
- **Cause.** Students who revise more may also sleep more, or like the subject more.

### 19.5 How we know it works
Hand-worked values; the published answers of Anscombe's four data sets, which share a line and an r
but look nothing alike; 300 random data sets against NumPy and Python's `statistics` module; and 500
other lines, none of which beats the best one. Every run also checks that the misses add up to 0 and
have no link left with the known quantity, which is true for the best line only.

> **Checkpoint 19.** r = 0.95 between ice-cream sales and drownings. What does r tell you, and what
> doesn't it?

### Exercises (no solutions)
1. By hand, find r and both lines for (1, 2), (2, 3), (3, 7). Check them on the page.
2. Make a data set of five points with r = 0 that anyone would call strongly linked.
3. Add 10 to every y. Which of r, a and b change? Then double every x. Say why before you run it.

---

## Part 20 — IB Foundations Q3: how many tries until luck evens out?

*Track A (IB Foundations), Maths AA 4.8, 4.9 and 4.12. Page: `/foundations/quant/distributions`.
Model `quant.foundations.distributions`.*

### 20.1 One try, many tries **[IB Maths]**
Flip ten coins and count the heads. That count is one **try**. You could get 3 or 8. Do it 1000 times
and the counts pile up into a shape: about a quarter of them are 5, and almost none are 0 or 10. The
page plays this as a film, with the shape that the formula expects drawn as an outline.

### 20.2 Counting: the binomial distribution
Each of n trials succeeds with chance p, and the trials don't affect each other. The chance of exactly
k successes is `C(n, k)·pᵏ·(1 − p)ⁿ⁻ᵏ`: the chance of one such pattern, times the number of patterns.
For ten coins, `P(5) = 252/1024 = 24.6%`, and `P(4 to 6) = (210 + 252 + 210)/1024 = 65.6%`. The mean is
np = 5 and the variance np(1 − p) = 2.5.

### 20.3 Measuring: the normal distribution
Heights aren't counted, they are measured, so ask for a **range** instead of one exact value. The
chance is the area under the curve. `z = (x − μ)/σ` says how many standard deviations x is from the
mean, and every normal distribution has the same chances in terms of z: 68.3% within 1, 95.4% within 2,
99.7% within 3. Going backwards, from a chance to a value, is what a calculator calls the inverse
normal: 90% of values lie below μ + 1.28σ.

### 20.4 Does luck even out?
Not completely. The *share* of tries in your range gets closer to the exact chance, but slowly. After
1000 tries of the coins it is within 3 percentage points at least 95% of the time. For half that gap
you need four times the tries, because the gap goes as `1/√(tries)`.

A common mistake is to think that luck pays you back, so that tails is due after five heads. It isn't.
The five heads are still there after 10,000 flips. They just stop mattering.

Rare results need more patience. A chance of 1 in 1000 needs about 10,000 tries before you have seen
ten of them, and until then the share jumps about. The page says so when that is the case.

### 20.5 Where the band comes from
The number of tries that land in your range is itself binomial: each try is a hit with the exact
chance. So the band needs no approximation. The same idea gives the check on every run:

<!-- src: backend/src/simforge/foundations/quant/distributions/model.py:95-97 -->
```python
def _count_limits(n: int, p: float) -> tuple[float, float]:
    """The central range of Binomial(n, p) that a run leaves with chance at most FALSE_ALARM."""
    return float(binom.ppf(FALSE_ALARM / 2, n, p)), float(binom.isf(FALSE_ALARM / 2, n, p))
```

A hit count outside these limits would happen to correct code about once in a million runs. That makes
it a **statistical** check: passing it is evidence, not proof. The unit tests feed the model a slightly
unfair coin and make sure that the check notices.

### 20.6 How we know it works
The chances are compared with exact fractions built from `math.comb`, with SciPy integrating the
normal curve, and with the 68-95-99.7 values. Over 1000 different seeds the band is tested to hold at
least as often as it says.

> **Checkpoint 20.** A coin has landed heads 60 times in 100. You flip it 900 more times and it behaves
> fairly from now on. Roughly what share of heads do you expect at the end, and did luck "pay back"?

### Exercises (no solutions)
1. A test has 10 questions with 4 options each. What is the chance of 5 or more by guessing? Check it.
2. Keep p = 0.5 and raise n from 10 to 50 to 200. Which distribution do the bars start to look like?
3. How many tries bring the share within half a percentage point for the coins? Predict it from the
   rule of four, then try.

---

## Part 21 — IB Foundations Q1 again: data in classes

### 21.1 Why group at all?
Ten test scores can be read one by one. A thousand cannot. Sorting them into classes of equal width shows
the shape, and costs one thing: you no longer know where in its class a value was.

The starting data in classes of 5 are: 10 to 15 (1 value), 15 to 20 (4), 20 to 25 (4), 40 to 45 (1). A value
on a boundary goes in the upper class, so 15 is in "15 to 20".

### 21.2 The mean from a table
Pretend every value sits in the middle of its class:

`(1 × 12.5 + 4 × 17.5 + 4 × 22.5 + 1 × 42.5)/10 = 21.5`.

The real mean is 20.6. How wrong can the estimate be? No value is more than half a class from its midpoint,
so the mean cannot be either. That is a proof, not a rule of thumb, and each run checks it.

### 21.3 Reading a cumulative frequency graph
Plot how many values lie below each boundary and join the points. Go across from half of the values, then
down: that is the median. A quarter and three quarters give the quartiles.

<!-- src: backend/src/simforge/foundations/quant/descriptive/statistics.py:165-176 -->
```python
    def read_off(self, p: Fraction) -> Fraction:
        """The value where the straight-line cumulative frequency graph reaches p of n.

        Where the graph is flat at that height (empty classes), the middle of the flat part.
        """
        target = p * sum(self.frequencies)
        c = self.cumulative
        if target in c:
            level = [b for b, k in zip(self.boundaries, c, strict=True) if k == target]
            return (level[0] + level[-1]) / 2
        k = next(i for i, below in enumerate(c) if below > target) - 1
        return self.boundaries[k] + self.width * (target - c[k]) / self.frequencies[k]
```

Straight lines assume that values are spread evenly inside a class. The graph gives 16.9, 20 and 23.1; the
values themselves give 15, 19 and 23. In an exam, "use the graph to estimate" asks for the first set.

> **Checkpoint 21.** With one huge class, what does the table say the mean is? What does that tell you about
> the choice of class width?

### Exercises (no solutions)
1. Work out the mean from the table for a class width of 10, then check it.
2. Try widths of 2, 5 and 20. Which histogram tells you most about the scores?
3. Invent six values whose grouped mean is wrong by nearly half a class width.

---

## Part 22 — IB Foundations Q4: how much does a clue change the chance?

`/foundations/quant/probability`, model `quant.foundations.probability` v1.0.0.

### 22.1 A positive test **[IB AA 4.11]**
One person in a hundred has an illness. The test finds 90% of ill people, and wrongly flags 9% of healthy
ones. Yours is positive. Most people guess about 90%. Count 1,000 people instead: 10 are ill and 9 of them
test positive; 990 are healthy and about 89 of them test positive. So of 98 positives, 9 are ill: about 9%.

### 22.2 The formula is that count **[IB AA 4.6, 4.11]**
"Given B" means: throw away everyone who is not in B, then look at the share of A.

`P(A|B) = P(A ∩ B) ÷ P(B)`

It is not the same as `P(B|A)`. The 90% was `P(B|A)`, the chance of a positive test for someone ill.

### 22.3 Independent **[IB AA 4.6]**
If the clue changes nothing, `P(A|B) = P(A)`, the two are **independent**. The same thing written another way:
`P(A ∩ B) = P(A) × P(B)`. The page decides this with exact fractions, because 0.1 × 0.2 in ordinary
computer arithmetic is not exactly 0.02.

### 22.4 Bayes' theorem **[IB AA 4.13, HL]**
Three machines make bulbs. The clue is that a bulb is faulty. Each machine's branch has the chance
`share × fault rate`; add the three to get P(faulty), then ask what part each one is. That is all Bayes'
theorem does: it turns `P(B|A)` round into `P(A|B)`.

**Checkpoint:** in 22.1, why does making the illness more common make the same test more convincing?

### 22.5 Exercises (no solutions)
- **EQ22.1** Which would help more in 22.1: catching 100% of ill people, or halving the false alarms?
- **EQ22.2** Two events can't happen together, and neither is impossible. Are they independent?

## Part 23 — IB Foundations Q5: is this game worth playing?

`/foundations/quant/expected-value`, model `quant.foundations.expected_value` v1.0.0.

### 23.1 An average before you play **[IB AA 4.7]**
Play the wheel 100 times. About 50 games give nothing, 30 give $2, 15 give $5 and 5 give $20. That is
60 + 75 + 100 = $235, or $2.35 a game. You don't need the 100: `E(X) = Σ x P(X = x)` multiplies each prize by
its chance and adds up.

<!-- src: backend/src/simforge/foundations/quant/expected_value/model.py:71-73 -->
```python
    expected = sum((p * c for p, c in zip(prizes, chances, strict=True)), Fraction(0))
    squares = sum((p * p * c for p, c in zip(prizes, chances, strict=True)), Fraction(0))
    gain = expected - typed(r.price)
```

The numbers are kept as exact fractions, because in binary 0.3 × 2 + 0.15 × 5 + 0.05 × 20 can miss 2.35 in the
last digit, and then a fair game would not look fair.

### 23.2 Fair **[IB AA 4.7]**
A game is **fair** when the expected gain is 0, so when the price equals `E(X)`.
Here `X` is the prize. If a question calls your *gain* `X`, price already taken off, then fair means `E(X) = 0`. At $3 you lose $0.65 a game
on average. That is not what happens in any single game: most games lose $3, and one in twenty wins $17.

### 23.3 Luck fades slowly
The first graph shows the average prize so far. After 10 games it can be anywhere. After 1000 it usually lies
within about $0.14 of 2.35, the standard deviation of one prize divided by `√1000`. Four times as many games
only halve that. The average settles; your total loss does not. It keeps growing.

### 23.4 How different the games are **[IB AA 4.14, HL]**
`Var(X) = E(X²) − [E(X)]²` = 24.95 − 5.5225 = 19.4. Its root, $4.41, is the standard deviation of one prize.

**Checkpoint:** after five games without a prize, is the sixth more likely to win?

### 23.5 Exercises (no solutions)
- **EQ23.1** Change only prize 4 so that a game at $3 is fair.
- **EQ23.2** Find two wheels with the same expected value and very different standard deviations.

## Part 24 — IB Foundations Q6: can a few students speak for a school?

`/foundations/quant/sampling`, model `quant.foundations.sampling` v1.0.0. The school is made up, which is the
point: we know the true mean, 8 hours of sleep, and can see how far each survey is off.

### 24.1 Five ways to choose **[IB AA 4.1]**
- **Simple random:** every group of 40 is equally likely.
- **Systematic:** start somewhere at random and take every 25th on the list.
- **Stratified:** the right number from each year (16, 12, 8 and 4), at random inside the year.
- **Quota:** the same numbers from each year, but whoever is easiest to find.
- **Convenience:** whoever is easiest to find.

<!-- src: backend/src/simforge/foundations/quant/sampling/model.py:112-121 -->
```python
    if method == "random":
        return np.asarray(rng.choice(SCHOOL, n, replace=False))
    if method == "systematic":
        step = SCHOOL / n
        places = np.floor((rng.random() + np.arange(n)) * step).astype(int)
        return np.asarray(
            np.minimum(places, SCHOOL - 1)
        )  # rounding could reach 1000, once in 10^13 tries
    if method == "convenience":
        return np.arange(n)
```

### 24.2 Bias and scatter **[IB AA 4.1]**
Repeat the survey 500 times. Two things can go wrong. The answers can **scatter** around the truth: luck, and
it shrinks when you ask more students. Or they can all lean to one side: **bias**. The convenience sample says
9.5 hours every time, because it only meets the youngest. Asking 200 instead of 40 still leaves it an hour off.

Quota sampling gets the years right, so it leans less. But the easy to find sleep longer, and it can't know.
It improves only once so many are asked that the easy ones run out.

### 24.3 Why stratified beats random here
A random sample can happen to catch too many of the youngest. A stratified one can't, so that part of the
luck is gone: a typical miss of 0.15 hours instead of 0.22. If every year slept the same, there would be
nothing to gain.

A systematic sample does as well here, because the list is sorted by year: every 25th student gives each year
its share. It would fail on a list with a rhythm of its own, such as every 25th being a class leader.

**Checkpoint:** you see one survey and not the truth. Which of bias and scatter could you notice?

### 24.4 Exercises (no solutions)
- **EQ24.1** How many students would you take from each year in a stratified sample of 70?
- **EQ24.2** From 40 to 160 students, by what factor does the scatter of a random sample shrink? Compare with
  `√4`, and explain the small difference (hint: 160 is a good part of 1000).

## Part 25 — IB Foundations Q7: from a probability back to a value

`/foundations/quant/inverse-normal`, model `quant.foundations.inverse_normal` v1.0.0.

### 25.1 Asking the question backwards **[IB AA 4.9]**
Part 20's normal curve answers "what share of people is shorter than 180 cm?". Here the share is given: which height has
90% of people below it? Picture an edge that slides along the curve from the left and stops when 90% of the
area lies behind it. With a mean of 170 and a standard deviation of 8 it stops at 180.25.

A calculator's `invNorm` always counts from the left. "10% are above x" is the same as "90% are below x". For the middle
95%, 2.5% is left on each side, so ask for 0.025 and 0.975.

### 25.2 The z-value **[IB AA 4.12]**
`z` counts standard deviations from the mean: `z = (x − μ)/σ`. Every normal curve has the same `z` for the same share,
1.28 for 90%, so one table served for all of them. Turned round, `x = μ + zσ`.

That also finds what is missing. If 90% of bottles must hold less than 180 ml and σ is 8, then `180 = μ + 1.2816 × 8`, so
μ = 169.7. If both are missing you need two facts, and subtract one equation from the other:

<!-- src: backend/src/simforge/foundations/quant/inverse_normal/model.py:79-80 -->
```python
        spread = (r.value_2 - r.value_1) / (z - z_1)
        mean = r.value_1 - z_1 * spread
```

### 25.3 Questions without an answer
"Half of the values are below 170, and the mean is 170. What is σ?" Any σ fits. "90% are below 160, and the mean is
170" fits none, because half are already below 170. The page refuses both and says why.

**Checkpoint:** x is two standard deviations above the mean. Which share do you type to get it back?

### 25.4 Exercises (no solutions)
- **EQ25.1** Marks are normal with mean 62 and σ = 11. The top 15% get a 7. From which mark?
- **EQ25.2** 5% of parcels weigh under 2 kg and 10% over 5 kg. Find μ and σ by hand, then check them on the page.

## Changelog
- **2026-12-25 (IB Foundations Q7):** Part 25 added: the inverse normal.
- **2026-12-24 (IB Foundations Q5, Q6):** Parts 23 and 24 added: expected value and fair games, and sampling.
- **2026-12-24 (IB Foundations Q4):** Part 22 added: conditional probability, independence and
  Bayes' theorem.
- **2026-12-24:** Part 6.3 says how the data is changed on any Quant page, and when a program may guess a
  column.
- **2026-12-23:** Part 6.3 says how a page opens on a stored profile, why columns are picked from a list and
  why a change of data gets no cause.
- **2026-12-23 (IB Foundations Q1, grouped data):** Part 21 added: classes, the mean from a table and its
  largest error, histograms and reading a cumulative frequency graph.
- **2026-12-23 (IB Foundations Q2-Q3):** Parts 19 and 20 added: correlation and both regression lines,
  and the binomial and normal distributions met by chance.
- **2026-12-11 (roadmap 6.3-6.4):** Part 18 added: overfitting by search (the coin experiment),
  reading the in- and out-of-sample heatmaps and the rank correlation, E[max of N] and the best
  Sharpe ratio expected on noise, the shuffle null and its p-value (an exactly valid test), PSR and DSR (and why
  DSR is conservative), and what this cannot tell you. Contents now lists Part 18.
- **2026-12-11 (roadmap 6.2):** Part 17 added: why choosing settings on the reported data
  flatters, holdout and walk-forward, the joined out-of-sample path, Lo's and Mertens' standard
  errors, the stationary bootstrap, and a coverage simulation with each row's large-n limit.
  16.6 now points to Part 17. Contents now lists Part 17.
- **2026-12-11 (roadmap 6.1):** Part 16 added: a backtest as decisions replayed in time order,
  look-ahead and the truncation test, the one-bar delay worked by hand, costs and the break-even
  cost, the metrics beside buy-and-hold, ruin, numerical care, and what one backtest cannot
  tell you. Contents now lists Part 16.
- **2026-12-11 (roadmap 5.6):** Part 15 added: the four baselines and the AR(p), why intervals
  widen (σ√h, drift's extra term, a stationary AR levelling off, ψ-weights), training versus test
  data and rolling-origin evaluation, MASE against naive, the median after exp, and why plug-in
  intervals are too narrow. Contents now lists Part 15.
- **2026-12-10 (roadmap 5.5):** Part 14 added: order as information and why gaps are refused,
  transforms and returns computed without cancellation, trailing rolling volatility and
  annualising, the ACF, PACF, their bands and Ljung-Box, ADF and KPSS read together, STL
  decomposition, and scaling before library calls. Contents now lists Parts 11-14.
- **2026-12-10 (roadmap 5.4):** Part 13 added: least squares by hand, R² and its limits,
  classical and robust (HC) standard errors, a seeded simulation of which interval keeps its
  promise, diagnostics, accurate solving (QR with refinement, NIST), and what regression cannot
  tell you.
- **2026-12-10 (roadmap 5.3):** Part 12 added: Pearson and Spearman correlation, pairwise
  missing values, exact and approximate p-values, many tests, Fisher's z interval, and a seeded
  simulation of what "95 %" means, with the exact coverage and a heavy-tailed counterexample.
- **2026-12-10 (roadmap 5.2):** Part 11 added: scatter matrices and time plots, the stated
  subset rule, lag-1 autocorrelation and row order, gaps, and careful centring (NIST NumAcc4).
- **2026-12-10 (roadmap 5.1):** Part 10 added: cleaning recipes, why filling is not measuring,
  forward fill and order, stable sorting, and why a recipe is stored only as a hash.
- **2026-12-05 (IB Foundations Q1):** Part 9 added: describing data with the IB's quartiles
  and σ beside the interpolated ones, outliers and box plots, y = a x + b, exact decimal
  arithmetic.
- **2026-10-24 (roadmap 1.6):** 6.5 added: the profile's CSV export (statistics only, never
  rows; column names guarded against formula injection) and a profile as a reference run.
- **2026-10-21 (review of the merged PRs):**
  - 6.2 corrected: base64's 3-byte groups allow 1 extra byte, not 2, and the parser's
    size check is the one that catches it; a duplicate check was removed.
  - 5.2: a constant column now has SD exactly 0.
  - 3.3: "mixed" means values from at least two of number-like, date, other.
  - Stray quotes inside unquoted fields are now rejected, as the guide always said.
- **2026-10-18 (pre-merge review):** overrides are now cleared when the delimiter changes
  (a different delimiter makes different columns, so position-based overrides could land on
  the wrong column); a one-column file with blank lines gets a note; the privacy wording now
  says that typed missing-value markers are stored with the settings.
- **2026-10-16 (roadmap 1.3):** first edition with the dataset profile: parsing, type
  inference, missing values and duplicates, statistics and overflow handling, validation and
  privacy decisions, reuse.
