"""One hand-built table per operation, the expected table written by hand, and the refusals."""

from __future__ import annotations

import numpy as np
import pytest

from simforge.quant.data.clean import RecipeError, StepLog, apply_recipe
from simforge.quant.profiling.parsing import DatasetError

from ._util import MARKERS, assert_all_str, clean, recipe, rows, table

BASE = "name,qty,day\nb,3,2024-01-03\na,1,2024-01-01\nc,2,2024-01-02\n"


def refusal(csv: str, *steps: dict, step: int, op: str, mention: str) -> None:
    with pytest.raises(RecipeError) as err:
        clean(csv, *steps)
    text = str(err.value)
    assert text.startswith(f"Step {step} ({op}): "), text
    assert mention in text, text


def test_recipe_error_is_a_dataset_error() -> None:
    assert issubclass(RecipeError, DatasetError)


# ---- empty recipe -----------------------------------------------------------------------------
def test_empty_recipe_changes_nothing() -> None:
    csv = "a,b\n1,NA\n,x\n 2 ,y\n"
    parsed = table(csv)
    ct = clean(csv)
    assert ct.header == parsed.header == ("a", "b")
    assert ct.rows == parsed.rows == rows("1,NA", ",x", " 2 ,y")
    assert ct.source_rows == [1, 2, 3]
    assert ct.log == []
    assert ct.fixed_types == {}


# ---- columns ----------------------------------------------------------------------------------
def test_select_columns_keeps_listed_in_listed_order() -> None:
    ct = clean(BASE, {"op": "select_columns", "columns": ["day", "name"]})
    assert ct.header == ("day", "name")
    assert ct.rows == rows("2024-01-03,b", "2024-01-01,a", "2024-01-02,c")
    assert ct.source_rows == [1, 2, 3]
    assert ct.log == [StepLog(1, "select_columns", 3, 3, 0, ct.log[0].note)]


def test_drop_columns() -> None:
    ct = clean(BASE, {"op": "drop_columns", "columns": ["qty"]})
    assert ct.header == ("name", "day")
    assert ct.rows == rows("b,2024-01-03", "a,2024-01-01", "c,2024-01-02")


def test_drop_columns_removing_everything_is_refused() -> None:
    refusal(
        BASE,
        {"op": "drop_columns", "columns": ["name", "qty", "day"]},
        step=1,
        op="drop_columns",
        mention="column",
    )


def test_rename_column_changes_header_only() -> None:
    ct = clean(BASE, {"op": "rename_column", "column": "qty", "to": "count"})
    assert ct.header == ("name", "count", "day")
    assert ct.rows == rows("b,3,2024-01-03", "a,1,2024-01-01", "c,2,2024-01-02")


def test_rename_to_existing_name_is_refused() -> None:
    refusal(
        BASE,
        {"op": "rename_column", "column": "qty", "to": "day"},
        step=1,
        op="rename_column",
        mention="day",
    )


def test_names_refer_to_the_current_header() -> None:
    # After the rename, the old name no longer exists (step 2 fails) and the new one does.
    refusal(
        BASE,
        {"op": "rename_column", "column": "qty", "to": "count"},
        {"op": "drop_columns", "columns": ["qty"]},
        step=2,
        op="drop_columns",
        mention="qty",
    )
    ct = clean(
        BASE,
        {"op": "rename_column", "column": "qty", "to": "count"},
        {"op": "drop_columns", "columns": ["count"]},
    )
    assert ct.header == ("name", "day")


@pytest.mark.parametrize(
    ("step", "op"),
    [
        ({"op": "select_columns", "columns": ["name", "zzz"]}, "select_columns"),
        ({"op": "drop_columns", "columns": ["zzz"]}, "drop_columns"),
        ({"op": "rename_column", "column": "zzz", "to": "q"}, "rename_column"),
        ({"op": "set_type", "column": "zzz", "type": "numeric"}, "set_type"),
        ({"op": "drop_missing", "columns": ["zzz"]}, "drop_missing"),
        ({"op": "fill_missing", "column": "zzz", "value": "1"}, "fill_missing"),
        ({"op": "forward_fill", "column": "zzz"}, "forward_fill"),
        ({"op": "filter_range", "column": "zzz", "min": "1"}, "filter_range"),
        ({"op": "filter_categories", "column": "zzz", "values": ["a"]}, "filter_categories"),
        ({"op": "sort", "column": "zzz"}, "sort"),
    ],
)
def test_unknown_column_names_step_and_column(step: dict, op: str) -> None:
    # Step 2, so the step number is checked too (step 1 is a harmless no-op sort).
    refusal(BASE, {"op": "sort", "column": "name"}, step, step=2, op=op, mention="zzz")


# ---- set_type ---------------------------------------------------------------------------------
def test_set_type_changes_validity_not_cells() -> None:
    csv = "k,x\na,1\nb,2\nc,abc\n"
    ct = clean(csv, {"op": "set_type", "column": "x", "type": "numeric"})
    assert ct.rows == rows("a,1", "b,2", "c,abc")
    assert ct.fixed_types == {"x": "numeric"}
    t = ct.typing("x")
    assert (t.type, t.overridden, t.invalid, t.missing) == ("numeric", True, 1, 0)
    assert len(t.valid_rows) == 2
    assert (ct.log[0].rows_before, ct.log[0].rows_after, ct.log[0].cells_changed) == (3, 3, 0)


def test_set_type_date_on_numbers_makes_them_invalid() -> None:
    ct = clean("x,k\n1,a\n2,b\n3,c\n", {"op": "set_type", "column": "x", "type": "date"})
    t = ct.typing("x")
    assert (t.type, t.invalid, len(t.valid_rows)) == ("date", 3, 0)
    assert ct.rows == rows("1,a", "2,b", "3,c")


def test_set_type_categorical_accepts_everything_present() -> None:
    ct = clean("x,k\n1,a\nabc,b\nNA,c\n", {"op": "set_type", "column": "x", "type": "categorical"})
    t = ct.typing("x")
    assert (t.type, t.invalid, t.missing, len(t.valid_rows)) == ("categorical", 0, 1, 2)


def test_fixed_type_follows_the_column_through_a_rename() -> None:
    ct = clean(
        "x,k\n1,a\nz,b\n",
        {"op": "set_type", "column": "x", "type": "numeric"},
        {"op": "rename_column", "column": "x", "to": "y"},
    )
    assert ct.fixed_types == {"y": "numeric"}
    assert ct.typing("y").invalid == 1


def test_overrides_argument_fixes_types_by_position() -> None:
    parsed = table("k,x\na,1\nb,z\n")
    ct = apply_recipe(parsed, recipe(), MARKERS, {1: "numeric"})
    assert ct.fixed_types == {"x": "numeric"}
    assert ct.typing("x").invalid == 1


def test_types_are_reinferred_on_the_current_rows() -> None:
    csv = "k,x\na,1\nb,2\nc,oops\nd,4\n"
    ct = clean(csv, {"op": "filter_categories", "column": "k", "values": ["a", "b", "d"]})
    t = ct.typing("x")
    assert (t.type, t.invalid, t.overridden) == ("numeric", 0, False)


# ---- drop_missing -----------------------------------------------------------------------------
DM = "n,t\n1,x\nNA,y\n,z\n4x,w\n5,v\n"


def test_drop_missing_drops_missing_and_invalid_by_default() -> None:
    ct = clean(
        DM,
        {"op": "set_type", "column": "n", "type": "numeric"},
        {"op": "drop_missing", "columns": ["n"]},
    )
    assert ct.rows == rows("1,x", "5,v")
    assert ct.source_rows == [1, 5]
    assert (ct.log[1].rows_before, ct.log[1].rows_after) == (5, 2)


def test_drop_missing_can_keep_invalid() -> None:
    ct = clean(
        DM,
        {"op": "set_type", "column": "n", "type": "numeric"},
        {"op": "drop_missing", "columns": ["n"], "include_invalid": False},
    )
    assert ct.rows == rows("1,x", "4x,w", "5,v")
    assert ct.source_rows == [1, 4, 5]


def test_drop_missing_without_columns_checks_every_column() -> None:
    ct = clean("n,t\n1,x\n2,\n3,z\nNA,q\n", {"op": "drop_missing"})
    assert ct.rows == rows("1,x", "3,z")
    assert ct.source_rows == [1, 3]


# ---- fill_missing -----------------------------------------------------------------------------
def test_fill_missing_fills_empty_and_marker_cells_only() -> None:
    ct = clean(
        "n,t\n1,x\nNA,y\n,z\n4,w\n",
        {"op": "fill_missing", "column": "n", "value": "0"},
    )
    assert ct.rows == rows("1,x", "0,y", "0,z", "4,w")
    assert ct.log[0].cells_changed == 2
    assert (ct.log[0].rows_before, ct.log[0].rows_after) == (4, 4)
    assert ct.typing("n").missing == 0


def test_fill_missing_leaves_invalid_cells_alone() -> None:
    ct = clean(
        "n,t\n1,x\nNA,y\nabc,z\n,w\n",
        {"op": "set_type", "column": "n", "type": "numeric"},
        {"op": "fill_missing", "column": "n", "value": "5"},
    )
    assert ct.rows == rows("1,x", "5,y", "abc,z", "5,w")
    assert ct.log[1].cells_changed == 2
    t = ct.typing("n")
    assert (t.missing, t.invalid) == (0, 1)


def test_unfilled_missing_cells_keep_their_marker_text() -> None:
    ct = clean(
        "n,t\nNA,x\n,NA\n3,\n",
        {"op": "fill_missing", "column": "t", "value": "q"},
    )
    assert ct.rows == rows("NA,x", ",q", "3,q")
    assert ct.log[0].cells_changed == 2


@pytest.mark.parametrize(
    ("column", "value"),
    [("n", "abc"), ("n", "inf"), ("d", "01/02/2024"), ("d", "x"), ("d", "2024-01-01T00:00Z")],
)
def test_fill_value_must_be_valid_for_the_column_type(column: str, value: str) -> None:
    refusal(
        "n,d\n1,2024-01-01\nNA,NA\n",
        {"op": "fill_missing", "column": column, "value": value},
        step=1,
        op="fill_missing",
        mention=value,
    )


def test_fill_value_valid_for_date_and_categorical() -> None:
    ct = clean(
        "d,c\n2024-01-01,a\nNA,NA\n",
        {"op": "fill_missing", "column": "d", "value": "2024-06-30"},
        {"op": "fill_missing", "column": "c", "value": "anything at all"},
    )
    assert ct.rows == rows("2024-01-01,a", "2024-06-30,anything at all")


def test_fill_value_is_checked_against_the_fixed_type() -> None:
    # "5" would be fine for a numeric column, but the column was set to date.
    refusal(
        "x,k\n2024-01-01,a\nNA,b\n",
        {"op": "set_type", "column": "x", "type": "date"},
        {"op": "fill_missing", "column": "x", "value": "5"},
        step=2,
        op="fill_missing",
        mention="5",
    )


# ---- forward_fill -----------------------------------------------------------------------------
FF = "d,v\n2024-01-03,NA\n2024-01-01,1.50\n2024-01-04,\n2024-01-02,NA\n"


def test_forward_fill_after_a_date_sort_copies_the_previous_raw_text() -> None:
    ct = clean(FF, {"op": "sort", "column": "d"}, {"op": "forward_fill", "column": "v"})
    # Sorted: 01-01 (1.50), 01-02 (NA), 01-03 (NA), 01-04 (empty); "1.50" must not become "1.5".
    assert ct.rows == rows(
        "2024-01-01,1.50", "2024-01-02,1.50", "2024-01-03,1.50", "2024-01-04,1.50"
    )
    assert ct.source_rows == [2, 4, 1, 3]
    assert ct.log[1].cells_changed == 3


def test_forward_fill_without_a_sort_is_refused() -> None:
    refusal(FF, {"op": "forward_fill", "column": "v"}, step=1, op="forward_fill", mention="sort")


def test_forward_fill_after_a_sort_by_a_non_date_column_is_refused() -> None:
    refusal(
        FF,
        {"op": "sort", "column": "v"},
        {"op": "forward_fill", "column": "v"},
        step=2,
        op="forward_fill",
        mention="date",
    )


def test_a_later_sort_by_another_column_breaks_the_guard() -> None:
    refusal(
        FF,
        {"op": "sort", "column": "d"},
        {"op": "sort", "column": "v"},
        {"op": "forward_fill", "column": "v"},
        step=3,
        op="forward_fill",
        mention="sort",
    )


def test_sorting_by_the_date_again_restores_the_guard() -> None:
    ct = clean(
        FF,
        {"op": "sort", "column": "d"},
        {"op": "sort", "column": "v"},
        {"op": "sort", "column": "d"},
        {"op": "forward_fill", "column": "v"},
    )
    assert [r[1] for r in ct.rows] == ["1.50"] * 4


def test_filters_keep_order_so_forward_fill_stays_allowed() -> None:
    ct = clean(
        "d,v,k\n2024-01-01,5,a\n2024-01-02,NA,b\n2024-01-03,NA,a\n",
        {"op": "sort", "column": "d"},
        {"op": "filter_categories", "column": "k", "values": ["a"]},
        {"op": "forward_fill", "column": "v"},
    )
    assert ct.rows == rows("2024-01-01,5,a", "2024-01-03,5,a")
    assert ct.log[2].cells_changed == 1


def test_forward_fill_never_fills_rows_with_a_missing_or_invalid_sort_key() -> None:
    ct = clean(
        "d,v\n2024-01-02,NA\n2024-01-01,5\nNA,\nbad,NA\n",
        {"op": "set_type", "column": "d", "type": "date"},
        {"op": "sort", "column": "d"},
        {"op": "forward_fill", "column": "v"},
    )
    # Sorted: 01-01 (5), 01-02 (NA -> 5), then the missing-key and invalid-key rows, unfilled.
    assert ct.rows == rows("2024-01-01,5", "2024-01-02,5", "NA,", "bad,NA")
    assert ct.log[2].cells_changed == 1


def test_forward_fill_leaves_leading_gaps() -> None:
    ct = clean(
        "d,v\n2024-01-01,NA\n2024-01-02,3\n2024-01-03,\n",
        {"op": "sort", "column": "d"},
        {"op": "forward_fill", "column": "v"},
    )
    assert ct.rows == rows("2024-01-01,NA", "2024-01-02,3", "2024-01-03,3")
    assert ct.log[1].cells_changed == 1


# ---- filter_range -----------------------------------------------------------------------------
FR = "id,x\na,1\nb,5\nc,10\nd,NA\ne,abc\nf,5.0\n"
SET_X = {"op": "set_type", "column": "x", "type": "numeric"}


def test_filter_range_numeric_inclusive_drops_missing_and_invalid() -> None:
    ct = clean(FR, SET_X, {"op": "filter_range", "column": "x", "min": "5", "max": "10"})
    assert ct.rows == rows("b,5", "c,10", "f,5.0")
    assert ct.source_rows == [2, 3, 6]
    assert (ct.log[1].rows_before, ct.log[1].rows_after) == (6, 3)


@pytest.mark.parametrize(
    ("bounds", "kept"),
    [
        ({"min": "5.5"}, ["c"]),
        ({"max": "5"}, ["a", "b", "f"]),
        ({"min": "-3", "max": "1"}, ["a"]),
        ({"min": "20"}, []),
    ],
)
def test_filter_range_single_and_empty_bounds(bounds: dict, kept: list[str]) -> None:
    ct = clean(FR, SET_X, {"op": "filter_range", "column": "x", **bounds})
    assert [r[0] for r in ct.rows] == kept


DATES = "id,t\na,2024-01-30\nb,2024-01-31 15:00\nc,2024-02-01\nd,NA\n"


@pytest.mark.parametrize(
    ("bounds", "kept"),
    [
        ({"min": "2024-01-31", "max": "2024-01-31"}, ["b"]),  # one whole day
        ({"max": "2024-01-31"}, ["a", "b"]),  # date-only max includes the whole day
        ({"max": "2024-01-31T15:00"}, ["a", "b"]),  # a max with a time is exact and inclusive
        ({"max": "2024-01-31T14:59"}, ["a"]),
        ({"min": "2024-01-31T15:01"}, ["c"]),
        ({"min": "2024-02-01"}, ["c"]),
    ],
)
def test_filter_range_dates(bounds: dict, kept: list[str]) -> None:
    ct = clean(DATES, {"op": "filter_range", "column": "t", **bounds})
    assert [r[0] for r in ct.rows] == kept


@pytest.mark.parametrize(
    ("column", "bounds"),
    [
        ("x", {"min": "abc"}),
        ("x", {"max": "nan"}),
        ("x", {"max": "inf"}),
        ("x", {"min": "10", "max": "5"}),
        ("x", {"min": "2024-01-01"}),  # a date bound on a numeric column
        ("t", {"min": "5"}),  # a number on a date column
        ("t", {"max": "31/01/2024"}),  # not ISO 8601
        ("t", {"max": "2024-01-31T00:00Z"}),  # a time zone, which 1.3 rejects
        ("t", {"min": "2024-01-31T00:00+01:00"}),
        ("t", {"min": "2024-02-01", "max": "2024-01-01"}),
        ("c", {"min": "a"}),  # a categorical column has no order
    ],
)
def test_filter_range_refusals(column: str, bounds: dict) -> None:
    csv = "x,t,c\n1,2024-01-01,u\n2,2024-01-02,v\n"
    refusal(
        csv,
        {"op": "filter_range", "column": column, **bounds},
        step=1,
        op="filter_range",
        mention=column if column == "c" else next(iter(bounds.values())),
    )


# ---- filter_categories ------------------------------------------------------------------------
FC = "c,n\nUK,1\n UK,2\nFR,3\nDE,4\nNA,5\nuk,6\n"


def test_filter_categories_keep_matches_exactly_after_trimming() -> None:
    ct = clean(FC, {"op": "filter_categories", "column": "c", "values": ["UK", "FR"]})
    # " UK" matches after trimming; "uk" (case) and the missing cell do not.
    assert ct.rows == rows("UK,1", " UK,2", "FR,3")
    assert ct.source_rows == [1, 2, 3]


def test_filter_categories_drop_removes_listed_values() -> None:
    ct = clean(FC, {"op": "filter_categories", "column": "c", "values": ["UK"], "keep": False})
    assert ct.rows == rows("FR,3", "DE,4", "NA,5", "uk,6")
    assert ct.source_rows == [3, 4, 5, 6]


# ---- drop_duplicates --------------------------------------------------------------------------
def test_drop_duplicates_exact_text_keeps_first() -> None:
    ct = clean("a,b\nx,1\ny,2\nx,1\n x,1\nx,1\nx,1.0\n", {"op": "drop_duplicates"})
    assert ct.rows == rows("x,1", "y,2", " x,1", "x,1.0")
    assert ct.source_rows == [1, 2, 4, 6]
    assert (ct.log[0].rows_before, ct.log[0].rows_after) == (6, 4)


# ---- sort -------------------------------------------------------------------------------------
def test_sort_categorical_both_directions() -> None:
    csv = "k,n\nb,1\na,2\nc,3\n"
    up = clean(csv, {"op": "sort", "column": "k"})
    assert up.rows == rows("a,2", "b,1", "c,3")
    assert up.source_rows == [2, 1, 3]
    down = clean(csv, {"op": "sort", "column": "k", "descending": True})
    assert down.rows == rows("c,3", "b,1", "a,2")
    assert down.source_rows == [3, 1, 2]


def test_sort_numeric_compares_values_not_text() -> None:
    ct = clean("id,n\nr1,10\nr2,9\nr3,100\n", {"op": "sort", "column": "n"})
    assert [r[0] for r in ct.rows] == ["r2", "r1", "r3"]  # 9 < 10 < 100 (text order: 10, 100, 9)


# ---- log and invariants -----------------------------------------------------------------------
def test_log_is_one_exact_entry_per_step() -> None:
    ct = clean(
        "n,t\n1,x\nNA,y\n,z\n4,w\n",
        {"op": "fill_missing", "column": "n", "value": "0"},
        {"op": "filter_range", "column": "n", "min": "1"},
        {"op": "sort", "column": "t", "descending": True},
    )
    assert [(e.step, e.op) for e in ct.log] == [
        (1, "fill_missing"),
        (2, "filter_range"),
        (3, "sort"),
    ]
    assert [(e.rows_before, e.rows_after, e.cells_changed) for e in ct.log] == [
        (4, 4, 2),
        (4, 2, 0),  # the two filled zeros are below 1
        (2, 2, 0),
    ]
    assert all(isinstance(e.note, str) for e in ct.log)
    assert ct.rows == rows("1,x", "4,w")  # descending by t: x then w


def test_every_cell_is_a_str_after_every_prefix_of_a_long_recipe() -> None:
    csv = "d,n,c\n2024-01-03,3,x\n2024-01-01,NA,y\n2024-01-02,2,x\n2024-01-01,NA,y\n"
    steps = [
        {"op": "set_type", "column": "n", "type": "numeric"},
        {"op": "sort", "column": "d"},
        {"op": "forward_fill", "column": "n"},
        {"op": "fill_missing", "column": "n", "value": "0"},
        {"op": "filter_range", "column": "n", "min": "1"},
        {"op": "rename_column", "column": "c", "to": "cat"},
        {"op": "drop_duplicates"},
        {"op": "drop_missing"},
        {"op": "filter_categories", "column": "cat", "values": ["x"]},
        {"op": "select_columns", "columns": ["cat", "d"]},
        {"op": "drop_columns", "columns": ["cat"]},
    ]
    for k in range(1, len(steps) + 1):
        ct = apply_recipe(table(csv), recipe(*steps[:k]), MARKERS)
        assert_all_str(ct)
        assert len(ct.log) == k
    assert ct.header == ("d",)
    assert ct.rows == rows("2024-01-02", "2024-01-03")


# ---- typed accessors --------------------------------------------------------------------------
def test_numeric_accessor_has_nan_where_not_valid() -> None:
    ct = clean("k,x\na,1.5\nb,NA\nc,abc\nd,2\n", SET_X)
    values, valid = ct.numeric("x")
    assert values.dtype == np.float64
    assert valid.dtype == np.bool_
    assert valid.tolist() == [True, False, False, True]
    assert values[valid].tolist() == [1.5, 2.0]
    assert np.isnan(values[~valid]).all()


def test_dates_accessor_is_int64_microseconds() -> None:
    ct = clean(
        "k,t\na,2024-01-01\nb,NA\nc,2024-01-01T00:00:01.5\nd,31/01/2024\n",
        {"op": "set_type", "column": "t", "type": "date"},
    )
    values, valid = ct.dates("t")
    assert values.dtype == np.int64
    assert valid.tolist() == [True, False, True, False]  # 31/01/2024 is ambiguous: invalid
    # 2024-01-01 is day 19723 after 1970-01-01: 19723 * 86400 s = 1_704_067_200 s.
    assert values[valid].tolist() == [1_704_067_200_000_000, 1_704_067_201_500_000]


def test_categories_accessor_strips_and_flags_missing() -> None:
    ct = clean("k,c\na, x \nb,NA\nc,y\n")
    values, valid = ct.categories("c")
    assert valid.tolist() == [True, False, True]
    assert [v for v, ok in zip(values, valid, strict=True) if ok] == ["x", "y"]


# ---- review fixes (2026-12-10) ------------------------------------------------------------------


def test_a_recipe_may_remove_every_row() -> None:
    ct = clean("a,b\n1,x\n2,y\n", {"op": "filter_categories", "column": "b", "values": ["z"]})
    assert ct.rows == []
    assert ct.log[0].rows_after == 0


def test_a_date_only_max_on_the_last_calendar_day_keeps_that_day() -> None:
    ct = clean(
        "d\n9999-12-31T23:59\n2024-01-01\n",
        {"op": "filter_range", "column": "d", "max": "9999-12-31"},
    )
    assert ct.rows == rows("9999-12-31T23:59", "2024-01-01")


def test_filling_the_sorted_date_column_breaks_the_forward_fill_guard() -> None:
    # The filled date (2000-01-01) sits last, out of order, so carrying values is refused.
    refusal(
        "d,x\n2024-01-01,1\n2024-01-03,2\n,\n",
        {"op": "sort", "column": "d"},
        {"op": "fill_missing", "column": "d", "value": "2000-01-01"},
        {"op": "forward_fill", "column": "x"},
        step=3,
        op="forward_fill",
        mention="sort",
    )


def test_forward_fill_never_copies_an_invalid_cell() -> None:
    ct = clean(
        "d,v\n2024-01-01,5\n2024-01-02,oops\n2024-01-03,NA\n2024-01-04,\n2024-01-05,7\n"
        "2024-01-06,NA\n",
        {"op": "set_type", "column": "v", "type": "numeric"},
        {"op": "sort", "column": "d"},
        {"op": "forward_fill", "column": "v"},
    )
    # The value on 01-02 is unknown, so nothing before it is repeated past it either.
    assert [r[1] for r in ct.rows] == ["5", "oops", "NA", "", "7", "7"]
    assert ct.log[2].cells_changed == 1
    assert "2 missing cell(s) after an invalid cell stay missing" in ct.log[2].note
