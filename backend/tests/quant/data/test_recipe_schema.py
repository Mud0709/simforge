"""Recipe validation: limits, the discriminator, the bound rule, the 32 KiB cap (plan D1, D10)."""

from __future__ import annotations

import hashlib

import pytest
from pydantic import ValidationError

from simforge.quant.data.recipe import (
    MAX_LIST_ITEMS,
    MAX_OPERATIONS,
    MAX_RECIPE_BYTES,
    MAX_TEXT_CHARS,
    Recipe,
    canonical_json,
    recipe_sha256,
)


def make(*steps: dict) -> Recipe:
    return Recipe.model_validate({"steps": list(steps)})


def test_limits_are_the_plan_values() -> None:
    assert MAX_OPERATIONS == 30
    assert MAX_TEXT_CHARS == 200
    assert MAX_LIST_ITEMS == 100
    assert MAX_RECIPE_BYTES == 32 * 1024


def test_empty_recipe_is_valid() -> None:
    assert Recipe().steps == []
    assert make().steps == []


@pytest.mark.parametrize(
    "step",
    [
        {"op": "select_columns", "columns": ["a"]},
        {"op": "drop_columns", "columns": ["a"]},
        {"op": "rename_column", "column": "a", "to": "b"},
        {"op": "set_type", "column": "a", "type": "numeric"},
        {"op": "drop_missing"},
        {"op": "fill_missing", "column": "a", "value": "0"},
        {"op": "forward_fill", "column": "a"},
        {"op": "filter_range", "column": "a", "min": "1"},
        {"op": "filter_categories", "column": "a", "values": ["x"]},
        {"op": "drop_duplicates"},
        {"op": "sort", "column": "a"},
    ],
)
def test_every_operation_validates(step: dict) -> None:
    assert make(step).steps[0].op == step["op"]


def test_unknown_op_is_rejected() -> None:
    with pytest.raises(ValidationError):
        make({"op": "explode", "column": "a"})


def test_missing_op_is_rejected() -> None:
    with pytest.raises(ValidationError):
        make({"column": "a"})


def test_extra_field_is_rejected() -> None:
    with pytest.raises(ValidationError):
        make({"op": "sort", "column": "a", "ascending": True})


def test_set_type_rejects_unknown_type() -> None:
    with pytest.raises(ValidationError):
        make({"op": "set_type", "column": "a", "type": "integer"})


def test_defaults() -> None:
    dm = make({"op": "drop_missing"}).steps[0]
    assert dm.columns == []
    assert dm.include_invalid is True
    assert make({"op": "sort", "column": "a"}).steps[0].descending is False
    fc = make({"op": "filter_categories", "column": "a", "values": ["x"]}).steps[0]
    assert fc.keep is True


def test_operation_count_limit() -> None:
    step = {"op": "drop_duplicates"}
    assert len(make(*[step] * 30).steps) == 30
    with pytest.raises(ValidationError):
        make(*[step] * 31)


def test_text_length_limit() -> None:
    ok = "a" * 200
    assert make({"op": "forward_fill", "column": ok}).steps[0].column == ok
    with pytest.raises(ValidationError):
        make({"op": "forward_fill", "column": "a" * 201})
    with pytest.raises(ValidationError):
        make({"op": "rename_column", "column": "a", "to": "b" * 201})
    with pytest.raises(ValidationError):
        make({"op": "fill_missing", "column": "a", "value": "v" * 201})
    with pytest.raises(ValidationError):
        make({"op": "filter_range", "column": "a", "max": "9" * 201})


@pytest.mark.parametrize(
    "step",
    [
        {"op": "forward_fill", "column": ""},
        {"op": "rename_column", "column": "a", "to": ""},
        {"op": "fill_missing", "column": "a", "value": ""},
        {"op": "filter_range", "column": "a", "min": ""},
    ],
)
def test_empty_text_is_rejected(step: dict) -> None:
    with pytest.raises(ValidationError):
        make(step)


def test_list_limits() -> None:
    assert len(make({"op": "drop_columns", "columns": ["c"] * 100}).steps[0].columns) == 100
    with pytest.raises(ValidationError):
        make({"op": "drop_columns", "columns": ["c"] * 101})
    with pytest.raises(ValidationError):
        make({"op": "drop_missing", "columns": ["c"] * 101})
    with pytest.raises(ValidationError):
        make({"op": "filter_categories", "column": "a", "values": ["v"] * 101})


@pytest.mark.parametrize("op", ["select_columns", "drop_columns"])
def test_column_lists_need_at_least_one(op: str) -> None:
    with pytest.raises(ValidationError):
        make({"op": op, "columns": []})


def test_filter_categories_needs_a_value() -> None:
    with pytest.raises(ValidationError):
        make({"op": "filter_categories", "column": "a", "values": []})


def test_filter_range_needs_a_bound() -> None:
    with pytest.raises(ValidationError):
        make({"op": "filter_range", "column": "a"})
    with pytest.raises(ValidationError):
        make({"op": "filter_range", "column": "a", "min": None, "max": None})
    assert make({"op": "filter_range", "column": "a", "min": "1"}).steps[0].max is None
    assert make({"op": "filter_range", "column": "a", "max": "1"}).steps[0].min is None
    both = make({"op": "filter_range", "column": "a", "min": "1", "max": "2"}).steps[0]
    assert (both.min, both.max) == ("1", "2")


def test_size_cap_is_32_kib_of_canonical_json() -> None:
    big = {"op": "filter_categories", "column": "a", "values": ["a" * 200] * 100}  # about 20 KB
    one = make(big)
    assert 15_000 < len(canonical_json(one)) < MAX_RECIPE_BYTES
    with pytest.raises(ValidationError, match="32,768"):
        make(big, big)  # about 40 KB


def test_canonical_json_exact_and_key_order_free() -> None:
    r = make({"op": "sort", "column": "a"})
    assert canonical_json(r) == b'{"steps":[{"column":"a","descending":false,"op":"sort"}]}'
    reordered = Recipe.model_validate({"steps": [{"column": "a", "op": "sort"}]})
    assert canonical_json(reordered) == canonical_json(r)
    assert canonical_json(Recipe()) == b'{"steps":[]}'


def test_hash_is_sha256_of_canonical_json_and_sensitive() -> None:
    r = make({"op": "drop_duplicates"})
    assert recipe_sha256(r) == hashlib.sha256(b'{"steps":[{"op":"drop_duplicates"}]}').hexdigest()
    assert recipe_sha256(r) != recipe_sha256(Recipe())
    assert recipe_sha256(make({"op": "sort", "column": "a"})) != recipe_sha256(
        make({"op": "sort", "column": "a", "descending": True})
    )
