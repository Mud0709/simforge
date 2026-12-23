"""What every request schema refuses, checked on the shared base and through one real route."""

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from simforge.core.schemas import StrictModel


class _Inputs(StrictModel):
    mass: float = 1.0
    count: int = 1
    limit: float | None = None
    elastic: bool = False
    either: bool | float = 0.0


@pytest.mark.parametrize("field", ["mass", "count", "limit"])
@pytest.mark.parametrize("value", [True, False])
def test_a_boolean_is_not_a_number(field: str, value: bool) -> None:
    with pytest.raises(ValidationError) as refusal:
        _Inputs(**{field: value})  # type: ignore[arg-type]
    assert [e["loc"][0] for e in refusal.value.errors()] == [field]  # it names the field


def test_booleans_stay_booleans_where_they_belong() -> None:
    inputs = _Inputs(elastic=True, either=True, limit=None, mass=2)
    assert inputs.elastic is True
    assert inputs.either is True
    assert inputs.mass == 2.0


def test_a_route_refuses_true_for_a_mass(client: TestClient) -> None:
    # Newton's second law with m = true would quietly be a 1 kg ball.
    r = client.post(
        "/api/v1/physics/projectile/simulate",
        json={"parameters": {"mass": True}, "save_experiment": False},
    )
    assert r.status_code == 422, r.text
    assert r.json()["detail"][0]["loc"] == ["body", "parameters", "mass"]
