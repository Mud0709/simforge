"""Reference results (plan "Reference results"), independent of the implementation.

Mathematical or exact-by-hand checks: (1) the cleaned profile equals 1.3's ``run()`` on the
hand-cleaned CSV bytes, (2) an empty recipe gives 1.3's profile, (3) select/rename commute,
(4) sorting rules, (5) a date-only max keeps the whole day. The last section is *determinism
only* (same input, same output; idempotence): it says nothing about correctness.
"""

from __future__ import annotations

import base64
import hashlib
import json

import pytest
from simforge.quant.data.table import load_table

from simforge.quant.data.clean import CleanTable, apply_recipe
from simforge.quant.data.recipe import Recipe
from simforge.quant.profiling.model import run
from simforge.quant.profiling.schemas import (
    ColumnOverride,
    ParseOptions,
    ProfileRequest,
    SampleSource,
    UploadSource,
)

from ._util import MARKERS, clean, recipe, rows, table


def upload(data: bytes) -> UploadSource:
    return UploadSource(kind="upload", content_base64=base64.b64encode(data).decode())


# ---- (1) cleaned profile == 1.3 run() on the hand-cleaned bytes ------------------------------
RAW = (
    "id,country,price,day,note\n"
    "1,UK,10.5,2024-01-02,a\n"
    "2,FR,NA,2024-01-01,b\n"
    "3,UK,abc,2024-01-03,c\n"
    "4,DE,7,2024-01-02,d\n"
    "5,UK,8,2024-01-05,e\n"
    "1,UK,10.5,2024-01-02,a\n"  # an exact repeat of row 1
)
STEPS = [
    {"op": "drop_columns", "columns": ["note"]},
    {"op": "set_type", "column": "price", "type": "numeric"},
    {"op": "drop_duplicates"},  # drops row 6
    {"op": "filter_categories", "column": "country", "values": ["UK", "FR"]},  # drops row 4
    {"op": "sort", "column": "day"},  # 01-01 (row 2), 01-02 (row 1), 01-03 (row 3), 01-05 (row 5)
]
# The recipe's result, worked out by hand:
HAND_CLEANED = (
    "id,country,price,day\n"
    "2,FR,NA,2024-01-01\n"
    "1,UK,10.5,2024-01-02\n"
    "3,UK,abc,2024-01-03\n"
    "5,UK,8,2024-01-05\n"
)


def test_reference_1_cleaned_table_is_the_hand_cleaned_table() -> None:
    ct = clean(RAW, *STEPS)
    assert ct.header == ("id", "country", "price", "day")
    assert ct.rows == rows(
        "2,FR,NA,2024-01-01", "1,UK,10.5,2024-01-02", "3,UK,abc,2024-01-03", "5,UK,8,2024-01-05"
    )
    assert ct.source_rows == [2, 1, 3, 5]
    assert [(e.rows_before, e.rows_after) for e in ct.log] == [
        (6, 6),
        (6, 6),
        (6, 5),
        (5, 4),
        (4, 4),
    ]


def test_reference_1_cleaned_profile_equals_run_on_hand_cleaned_bytes() -> None:
    raw = RAW.encode()
    identity, ct = load_table(upload(raw), ParseOptions(), Recipe.model_validate({"steps": STEPS}))
    assert identity.sha256 == hashlib.sha256(raw).hexdigest()
    assert identity.byte_size == len(raw)
    assert identity.source == "upload"

    # The one set_type step is a 1.3 override on the cleaned table's column 2 (price).
    options = ParseOptions(column_types=[ColumnOverride(column=2, type="numeric")])
    expected = run(ProfileRequest(source=upload(HAND_CLEANED.encode()), options=options))
    assert [c.name for c in expected.columns] == list(ct.header)
    for i, name in enumerate(ct.header):
        t, col = ct.typing(name), expected.columns[i]
        assert (t.inferred, t.type, t.overridden) == (
            col.inferred_type,
            col.type,
            col.overridden,
        ), name
        assert (t.missing, t.invalid, len(t.valid_rows)) == (
            col.missing_count,
            col.invalid_count,
            col.valid_count,
        ), name

    # Statistics worked out by hand: price has valid 10.5 and 8, one missing (NA), one invalid.
    price = ct.typing("price")
    assert (price.type, price.missing, price.invalid, len(price.valid_rows)) == (
        "numeric",
        1,
        1,
        2,
    )
    values, valid = ct.numeric("price")
    assert values[valid].mean() == pytest.approx(9.25)
    numeric = expected.columns[2].numeric
    assert numeric is not None
    assert (numeric.count, numeric.mean, numeric.min, numeric.max) == (2, 9.25, 8.0, 10.5)
    assert expected.duplicates.duplicate_rows == 0


# ---- (2) an empty recipe gives 1.3's profile exactly -----------------------------------------
@pytest.mark.parametrize("sample_id", ["lab_measurements", "messy_survey"])
@pytest.mark.parametrize("override", [False, True])
def test_reference_2_empty_recipe_equals_the_1_3_profile(sample_id: str, override: bool) -> None:
    options = (
        ParseOptions(column_types=[ColumnOverride(column=0, type="categorical")])
        if override
        else ParseOptions()
    )
    source = SampleSource(kind="sample", sample_id=sample_id)  # type: ignore[arg-type]
    expected = run(ProfileRequest(source=source, options=options))
    identity, ct = load_table(source, options, Recipe())
    assert identity.sha256 == expected.dataset.sha256
    assert ct.header == expected.table.header
    assert ct.rows == expected.table.rows
    assert ct.source_rows == list(range(1, len(expected.table.rows) + 1))
    assert ct.log == []
    for i, name in enumerate(ct.header):
        t, col = ct.typing(name), expected.columns[i]
        assert (t.inferred, t.type, t.overridden) == (col.inferred_type, col.type, col.overridden)
        assert (t.missing, t.invalid, len(t.valid_rows)) == (
            col.missing_count,
            col.invalid_count,
            col.valid_count,
        )


# ---- (3) select then rename == rename then select ---------------------------------------------
def test_reference_3_select_and_rename_commute() -> None:
    csv = "a,b,c\n1,2,3\n4,5,6\n"
    one = clean(
        csv,
        {"op": "select_columns", "columns": ["a", "c"]},
        {"op": "rename_column", "column": "c", "to": "z"},
    )
    two = clean(
        csv,
        {"op": "rename_column", "column": "c", "to": "z"},
        {"op": "select_columns", "columns": ["a", "z"]},
    )
    assert one.header == two.header == ("a", "z")
    assert one.rows == two.rows == rows("1,3", "4,6")
    assert one.source_rows == two.source_rows == [1, 2]


def test_reference_3_select_sets_the_column_order() -> None:
    ct = clean("a,b,c\n1,2,3\n", {"op": "select_columns", "columns": ["c", "a"]})
    assert ct.header == ("c", "a")
    assert ct.rows == rows("3,1")


# ---- (4) sorting --------------------------------------------------------------------------------
NUM = "id,n\nr1,2\nr2,1\nr3,2\nr4,NA\nr5,1\nr6,abc\nr7,\n"
SET_N = {"op": "set_type", "column": "n", "type": "numeric"}


def ids(ct: CleanTable) -> list[str]:
    return [r[0] for r in ct.rows]


def test_reference_4_numeric_ties_keep_order_and_missing_invalid_go_last_ascending() -> None:
    ct = clean(NUM, SET_N, {"op": "sort", "column": "n"})
    # 1: r2, r5 ; 2: r1, r3 ; then missing/invalid in their current order: r4 (NA), r6, r7 ("").
    assert ids(ct) == ["r2", "r5", "r1", "r3", "r4", "r6", "r7"]
    assert ct.source_rows == [2, 5, 1, 3, 4, 6, 7]


def test_reference_4_descending_ties_keep_order_and_missing_invalid_stay_last() -> None:
    ct = clean(NUM, SET_N, {"op": "sort", "column": "n", "descending": True})
    assert ids(ct) == ["r1", "r3", "r2", "r5", "r4", "r6", "r7"]


DATES = "id,d\nr1,2024-01-02\nr2,2024-01-01T00:00\nr3,2024-01-01\nr4,NA\nr5,03/04/2024\n"
SET_D = {"op": "set_type", "column": "d", "type": "date"}


def test_reference_4_equal_instants_tie_and_ambiguous_dates_are_invalid_last() -> None:
    up = clean(DATES, SET_D, {"op": "sort", "column": "d"})
    # 2024-01-01 and 2024-01-01T00:00 are the same instant: r2 stays before r3.
    assert ids(up) == ["r2", "r3", "r1", "r4", "r5"]
    down = clean(DATES, SET_D, {"op": "sort", "column": "d", "descending": True})
    assert ids(down) == ["r1", "r2", "r3", "r4", "r5"]


def test_reference_4_sort_is_stable_for_equal_text_keys() -> None:
    ct = clean("k,i\nb,1\na,2\nb,3\na,4\nb,5\n", {"op": "sort", "column": "k"})
    assert ct.rows == rows("a,2", "a,4", "b,1", "b,3", "b,5")


# ---- (5) a date-only max keeps the whole day ---------------------------------------------------
def test_reference_5_date_only_max_keeps_15_00() -> None:
    csv = "id,t\na,2024-01-31 15:00\nb,2024-02-01 00:00\nc,2024-01-31\n"
    ct = clean(csv, {"op": "filter_range", "column": "t", "max": "2024-01-31"})
    assert ids(ct) == ["a", "c"]  # 15:00 on the 31st is kept; midnight of the 1st is not


# ---- determinism only (not a correctness claim) -----------------------------------------------
def digest(ct: CleanTable) -> str:
    payload = [
        list(ct.header),
        [list(r) for r in ct.rows],
        ct.source_rows,
        [(e.step, e.op, e.rows_before, e.rows_after, e.cells_changed) for e in ct.log],
    ]
    return hashlib.sha256(json.dumps(payload).encode()).hexdigest()


def test_determinism_replaying_a_recipe_gives_the_same_digest() -> None:
    parsed, rec = table(RAW), Recipe.model_validate({"steps": STEPS})
    first = apply_recipe(parsed, rec, MARKERS)
    second = apply_recipe(parsed, rec, MARKERS)
    assert digest(first) == digest(second)
    # The original table is never edited in place.
    assert parsed.rows == table(RAW).rows


def test_determinism_the_recipe_does_not_mutate_its_input_table() -> None:
    parsed = table("a,b\n1,NA\n,x\n")
    before = list(parsed.rows)
    apply_recipe(parsed, recipe({"op": "drop_missing"}, {"op": "sort", "column": "a"}), MARKERS)
    assert parsed.rows == before


@pytest.mark.parametrize(
    "op",
    [
        {"op": "drop_duplicates"},
        {"op": "drop_missing"},
        {"op": "drop_missing", "columns": ["b"], "include_invalid": False},
    ],
)
def test_idempotence_applying_twice_equals_once(op: dict) -> None:
    csv = "a,b\n1,x\n1,x\nNA,y\n2,\n2,z\n2,z\n"
    once = clean(csv, op)
    twice = clean(csv, op, op)
    assert (once.header, once.rows, once.source_rows) == (
        twice.header,
        twice.rows,
        twice.source_rows,
    )
    assert twice.log[1].rows_before == twice.log[1].rows_after
