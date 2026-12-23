"""The bundled datasets, profiled, against answers worked out by hand.

Every expected value below was derived from the CSV text in
``src/simforge/quant/profiling/samples/`` without running the code.
"""

from __future__ import annotations

import math

import numpy as np
import pytest

from simforge.quant.profiling import model
from simforge.quant.profiling.schemas import (
    ColumnOverride,
    ParseOptions,
    ProfileRequest,
    SampleSource,
)


def profile(sample: str, **options: object) -> model.ProfileComputation:
    return model.run(
        ProfileRequest(
            source=SampleSource(kind="sample", sample_id=sample),
            options=ParseOptions(**options),
        )
    )


def test_lab_measurements() -> None:
    p = profile("lab_measurements")
    assert (len(p.table.rows), len(p.table.header), p.missing_cells) == (12, 5, 0)
    assert p.duplicates.duplicate_rows == 0
    by = {c.name: c for c in p.columns}
    assert [c.type for c in p.columns] == ["numeric", "date", "categorical", "numeric", "numeric"]

    trial = by["trial"].numeric
    assert trial is not None
    # 1..12: mean 6.5; sample variance n(n+1)/12 = 13; type 7 Q1 at h = 2.75 -> 3.75.
    assert (trial.mean, trial.q1, trial.median, trial.q3) == (6.5, 3.75, 6.5, 9.25)
    assert trial.std == pytest.approx(math.sqrt(13), rel=1e-15)

    length = by["length_cm"].numeric
    assert length is not None
    assert (length.mean, length.min, length.max) == (50.0, 20.0, 80.0)

    period = by["period_s"].numeric
    assert period is not None
    # (3 * 0.90 + 3 * 1.27 + 3 * 1.55 + 3 * 1.79) / 12 = 16.53 / 12 = 1.3775
    assert period.mean == pytest.approx(1.3775, rel=1e-15)

    date = by["date"].date
    assert date is not None
    assert (date.count, date.unique, date.span_days) == (12, 3, 2.0)
    assert (date.min, date.max) == ("2026-09-01", "2026-09-03")

    material = by["material"].categorical
    assert material is not None
    assert [(t.value, t.count) for t in material.top] == [
        ("steel", 5),
        ("copper", 4),
        ("aluminium", 3),
    ]
    assert all(c.passed for c in p.checks if c.kind == "exact_identity")


def test_messy_survey_with_default_options() -> None:
    p = profile("messy_survey")
    assert (len(p.table.rows), len(p.table.header)) == (10, 6)
    assert p.table.blank_lines_skipped == 1
    # Row 7 repeats row 3 exactly (respondent 003 entered twice).
    assert (p.duplicates.duplicate_rows, p.duplicates.examples) == (1, [[3, 7]])
    by = {c.name: c for c in p.columns}

    rid = by["respondent_id"]
    assert rid.type == "categorical"
    assert "leading zeros" in rid.inference_reason
    assert rid.kind_counts.leading_zero_number == 10

    age = by["age"]
    assert age.type == "numeric"
    assert (age.missing_count, age.missing_markers_found) == (3, {"": 1, "NA": 2})
    assert age.missing_percent == 30.0
    assert age.numeric is not None
    # 34, 29, 51, 42, 29, 38, 45 -> sorted 29 29 34 38 42 45 51, sum 268.
    assert age.numeric.mean == pytest.approx(268 / 7, rel=1e-15)
    assert (age.numeric.q1, age.numeric.median, age.numeric.q3) == (31.5, 38.0, 43.5)

    # 'NA' is Namibia here, but the default markers read it as missing: the documented
    # ambiguity. ' UK ' is trimmed to 'UK' for categories.
    country = by["country"]
    assert country.missing_count == 3
    assert country.categorical is not None
    assert [(t.value, t.count) for t in country.categorical.top] == [
        ("UK", 4),
        ("FR", 2),
        ("DE", 1),
    ]

    income = by["income_gbp"]
    assert income.type == "categorical"
    assert income.missing_count == 1
    assert (income.kind_counts.number, income.kind_counts.text) == (6, 3)
    assert "Mixed: 6 numeric-looking" in income.inference_reason

    visit = by["visit_date"]
    assert visit.type == "categorical"
    assert visit.kind_counts.ambiguous_date == 10
    assert visit.categorical is not None
    assert visit.categorical.unique == 8

    rating = by["rating"]
    assert rating.type == "categorical"  # the lower-case 'n/a' is not a default marker
    assert (rating.kind_counts.number, rating.kind_counts.text) == (9, 1)

    assert p.missing_cells == 7
    checks = {c.id: c for c in p.checks}
    assert checks["mixed_columns"].value == 2.0  # income_gbp, rating
    assert all(c.passed for c in p.checks if c.kind == "exact_identity")


def test_messy_survey_with_overrides_and_namibia_kept() -> None:
    p = profile(
        "messy_survey",
        missing_markers=["NaN", "n/a"],  # 'NA' removed: Namibia is a country again
        column_types=[
            ColumnOverride(column=3, type="numeric"),
            ColumnOverride(column=5, type="numeric"),
        ],
    )
    by = {c.name: c for c in p.columns}
    country = by["country"]
    assert country.missing_count == 0
    assert country.categorical is not None
    assert ("NA", 3) in [(t.value, t.count) for t in country.categorical.top]
    assert by["age"].type == "categorical"  # 'NA' in age is now text, so age is mixed

    income = by["income_gbp"]
    assert (income.type, income.overridden, income.invalid_count) == ("numeric", True, 3)
    assert [e.row for e in income.invalid_examples] == [3, 4, 7]
    assert income.numeric is not None
    assert income.numeric.mean == 222750 / 6  # 37125, exactly representable

    rating = by["rating"]  # 'n/a' is now a marker: missing, not invalid
    assert (rating.missing_count, rating.invalid_count) == (1, 0)
    assert rating.numeric is not None
    assert rating.numeric.mean == pytest.approx(31 / 9, rel=1e-15)
    assert {c.id: c.value for c in p.checks}["invalid_values"] == 3.0


def test_unequal_spread_matches_its_generator() -> None:
    # The committed file is exactly what the seeded script writes (plan ROADMAP_5_4_PLAN.md,
    # slice 2), and it profiles as 200 rows of two numeric columns with nothing missing.
    import importlib.util
    from pathlib import Path

    script = Path(__file__).parents[3] / "scripts" / "make_unequal_spread.py"
    spec = importlib.util.spec_from_file_location("make_unequal_spread", script)
    assert spec is not None
    assert spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    sample = Path(model.__file__).parent / "samples" / "unequal_spread.csv"
    assert sample.read_text() == module.make()
    p = profile("unequal_spread")
    assert (len(p.table.rows), len(p.table.header), p.missing_cells) == (200, 2, 0)
    assert [c.type for c in p.columns] == ["numeric", "numeric"]


def test_series_samples_match_their_generator() -> None:
    # The committed files are exactly what the seeded script writes (plan ROADMAP_5_5_PLAN.md,
    # D6); each profiles as a date column and a numeric column with nothing missing.
    import importlib.util
    from pathlib import Path

    script = Path(__file__).parents[3] / "scripts" / "make_series_samples.py"
    spec = importlib.util.spec_from_file_location("make_series_samples", script)
    assert spec is not None
    assert spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    folder = Path(model.__file__).parent / "samples"
    made = module.make()
    for sample, rows in (
        ("random_walk_prices", 500),
        ("ar1_series", 300),
        ("monthly_season", 144),
        ("momentum_prices", 1000),
        ("mean_reverting_prices", 1000),
    ):
        assert (folder / f"{sample}.csv").read_text() == made[f"{sample}.csv"]
        p = profile(sample)
        assert (len(p.table.rows), len(p.table.header), p.missing_cells) == (rows, 2, 0)
        assert [c.type for c in p.columns] == ["date", "numeric"]
    # The first price is the stated start, 100.
    assert made["random_walk_prices.csv"].splitlines()[1] == "2024-01-01,100.0000"


def test_public_samples_match_the_figures_their_sources_publish() -> None:
    # Annual means that NOAA publishes for Mauna Loa (co2_annmean_mlo) and the EIA for Brent,
    # neither of which is in our files. NOAA averages the months, so it agrees to the 0.01 ppm it
    # prints. The EIA averages days, not months, so a year of months agrees only to about 1 %.
    from pathlib import Path

    folder = Path(model.__file__).parent / "samples"
    for sample, years, published, tolerance in (
        ("mauna_loa_co2", (1959, 2025), {1959: 315.98, 2000: 369.71, 2023: 421.08}, 0.0051),
        ("brent_oil", (1988, 2025), {2000: 28.66, 2008: 96.94, 2012: 111.63}, 1.0),
    ):
        lines = (folder / f"{sample}.csv").read_text().splitlines()[1:]
        by_year: dict[int, list[float]] = {}
        for line in lines:
            date, value = line.split(",")
            by_year.setdefault(int(date[:4]), []).append(float(value))
        assert (min(by_year), max(by_year)) == years
        assert {len(v) for v in by_year.values()} == {12}
        for year, mean in published.items():
            assert abs(np.mean(by_year[year]) - mean) <= tolerance
        p = profile(sample)
        assert (len(p.table.header), p.missing_cells) == (2, 0)
        assert [c.type for c in p.columns] == ["date", "numeric"]


def _sample_prices(name: str) -> tuple[list[str], np.ndarray]:
    from pathlib import Path

    lines = (Path(model.__file__).parent / "samples" / f"{name}.csv").read_text().splitlines()[1:]
    dates = [line.split(",")[0] for line in lines]
    return dates, np.array([float(line.split(",")[1]) for line in lines])


def test_backtest_samples_planted_edges() -> None:
    """Roadmap 6.1 samples: business days, and the planted edges visible within their sampling
    error. For an AR(1) with coefficient phi, the least-squares estimate from n values has
    standard error about sqrt((1 - phi^2)/n) (Box and Jenkins); 4 standard errors keep the
    false-alarm rate below 1e-4 for this one fixed draw (the files are fixed, so it either
    passes or the generator changed)."""
    from datetime import date

    for name in ("momentum_prices", "mean_reverting_prices"):
        dates, p = _sample_prices(name)
        assert len(p) == 1000
        assert all(date.fromisoformat(d).weekday() < 5 for d in dates)
        assert np.all(p > 0)
    # Momentum: log returns = a hidden AR(1) trend (0.98, SD 0.003) + noise (SD 0.01), so the
    # lag-k autocorrelation is 0.98^k x 9e-6/(9e-6 + 1e-4) and r_1 + ... + r_20 is about 1.34
    # in theory. Without an edge (white noise) that sum has SD about sqrt(20/n) = 0.14, so a
    # sum above 4 of those SDs shows the trend is there (false alarm below 1e-4). Its spread for
    # this process is wide (SD about 0.5 in a 2,000-draw simulation, plan review), so the upper
    # side is only checked loosely, at theory + 4 x 0.5.
    _, p = _sample_prices("momentum_prices")
    u = np.diff(np.log(p))
    d = u - u.mean()
    s20 = sum(float(np.dot(d[k:], d[:-k]) / np.dot(d, d)) for k in range(1, 21))
    assert 4 * math.sqrt(20 / len(u)) < s20 < 1.34 + 4 * 0.5
    _, p = _sample_prices("mean_reverting_prices")
    x = np.log(p) - math.log(100.0)
    phi = float(np.dot(x[1:], x[:-1]) / np.dot(x[:-1], x[:-1]))  # no intercept: mean 0 known
    assert abs(phi - 0.97) <= 4 * math.sqrt((1 - 0.97**2) / (len(x) - 1))
