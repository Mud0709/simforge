"""The inverse normal against published tables, hand-solved equations and direct integration."""

# ruff: noqa: RUF001, RUF003 (maths symbols are the notation)

from __future__ import annotations

import math
import random
from typing import Any

import pytest
from pydantic import ValidationError
from scipy.integrate import quad

from simforge.foundations.quant.inverse_normal import model
from simforge.foundations.quant.inverse_normal.schemas import InverseNormalInputs

# Upper points of the standard normal, as printed in statistical tables.
Z = {0.9: 1.281552, 0.95: 1.644854, 0.975: 1.959964, 0.99: 2.326348, 0.995: 2.575829}
TABLE = 5e-7  # half of the last printed digit


def find(**kw: Any) -> Any:
    return model.run(InverseNormalInputs(**kw)).result


@pytest.mark.parametrize("p", list(Z))
def test_z_against_tables(p: float) -> None:
    assert find(probability=p).z == pytest.approx(Z[p], abs=TABLE)
    assert find(probability=1 - p).z == pytest.approx(-Z[p], abs=TABLE)
    assert find(probability=1 - p, side="above").z == pytest.approx(Z[p], abs=TABLE)
    assert find(probability=2 * p - 1, side="middle").z == pytest.approx(Z[p], abs=TABLE)


def test_values_by_hand() -> None:
    # 170 + 8 × 1.281552.
    r = find()
    assert (r.low, r.high) == (None, pytest.approx(170 + 8 * Z[0.9], abs=8 * TABLE))
    middle = find(side="middle", probability=0.95)
    assert middle.low == pytest.approx(170 - 8 * Z[0.975], abs=8 * TABLE)
    assert middle.high == pytest.approx(170 + 8 * Z[0.975], abs=8 * TABLE)
    assert find(find="mean").mean == pytest.approx(180 - 8 * Z[0.9], abs=8 * TABLE)
    assert find(find="spread").spread == pytest.approx(10 / Z[0.9], abs=1e-5)
    # 160 = μ − 1.281552σ and 185 = μ + 1.644854σ.
    both = find(find="both")
    assert both.spread == pytest.approx(25 / (Z[0.9] + Z[0.95]), abs=1e-5)
    assert both.mean == pytest.approx(160 + Z[0.9] * both.spread, abs=2e-5)


def test_the_area_by_integration() -> None:
    rng = random.Random(5)
    for _ in range(150):
        kw: dict[str, Any] = {
            "find": rng.choice(["value", "mean", "spread", "both"]),
            "side": rng.choice(["below", "above"]),
            "probability": rng.uniform(0.001, 0.999),
            "mean": rng.uniform(-100, 100),
            "spread": 10 ** rng.uniform(-2, 2),
            "value": rng.uniform(-100, 100),
            "value_1": rng.uniform(-100, 0),
            "value_2": rng.uniform(1, 100),
            "probability_1": rng.uniform(0.001, 0.4),
            "probability_2": rng.uniform(0.41, 0.999),
        }
        if kw["find"] == "value" and rng.random() < 0.3:
            kw["side"] = "middle"
        try:
            out = model.run(InverseNormalInputs(**kw))
        except ValidationError as error:
            assert kw["find"] == "spread", (kw, error)  # noqa: PT017
            continue
        assert all(c.passed for c in out.checks), (kw, out.checks)
        r = out.result

        def bell(x: float, m: float = r.mean, s: float = r.spread) -> float:
            return math.exp(-(((x - m) / s) ** 2) / 2) / (s * math.sqrt(2 * math.pi))

        low = r.mean - 12 * r.spread if r.low is None else r.low
        high = r.mean + 12 * r.spread if r.high is None else r.high
        area = quad(bell, low, high, points=[r.mean] if low < r.mean < high else None)[0]
        wanted = kw["probability_2"] if kw["find"] == "both" else kw["probability"]
        assert area == pytest.approx(wanted, abs=1e-7), kw


def test_impossible_requests_are_refused() -> None:
    for kw, words in (
        ({"find": "mean", "side": "middle"}, "only works when you look for the value"),
        ({"find": "spread", "probability": 0.5}, "whatever σ is"),
        ({"find": "spread", "value": 170}, "x is the mean"),
        ({"find": "spread", "value": 160}, "less than half"),
        ({"find": "spread", "side": "above"}, "more than half"),
        ({"find": "both", "probability_1": 0.95}, "two different"),
        ({"find": "both", "probability_1": 0.97}, "swap the two"),
    ):
        with pytest.raises(ValidationError, match=words):
            InverseNormalInputs(**kw)  # type: ignore[arg-type]
