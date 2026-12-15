"""Subnormal inputs to the IB Foundations physics modules: a 422 naming the field, never a
false check failure or a 500.

A subnormal double (0 < |x| < 2.2e-308) carries fewer than 53 bits; the per-run checks divide
by relative scales built from such inputs, which underflow to 0. Each case below gave a false
Fail (value 1e300 against threshold 1) or a 500 before the shared floor (2026-12-10); 0 itself
stays a valid input.
"""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient

ROOT = "/api/v1/foundations/physics"
TINY = 5e-324  # the smallest positive subnormal double


def _post(client: TestClient, module: str, body: dict[str, Any]) -> Any:
    return client.post(f"{ROOT}/{module}/simulate", json={**body, "save_experiment": False})


@pytest.mark.parametrize(
    ("module", "setup", "field"),
    [
        ("collisions", {"kind": "collision_1d", "u1": TINY}, "u1"),
        ("collisions", {"kind": "collision_1d", "u1": 1e-310}, "u1"),
        ("collisions", {"kind": "explosion_1d", "v1": -TINY}, "v1"),
        ("kinematics", {"kind": "line", "u": TINY, "a": 0.0}, "u"),
        ("kinematics", {"kind": "projectile", "angle_deg": TINY}, "angle_deg"),
    ],
)
def test_a_subnormal_input_is_refused_naming_its_field(
    client: TestClient, module: str, setup: dict[str, Any], field: str
) -> None:
    r = _post(client, module, {"setup": setup})
    assert r.status_code == 422, r.text
    assert f"{field} = " in r.text
    assert "too close to 0" in r.text


@pytest.mark.parametrize(
    ("module", "setup"),
    [
        ("collisions", {"kind": "collision_1d", "u1": 1e-300}),  # small but normal
        ("collisions", {"kind": "explosion_1d", "v1": 0.0}),
        ("kinematics", {"kind": "line", "u": 0.0, "a": 1.0}),
        ("kinematics", {"kind": "projectile", "angle_deg": 0.0, "height": 10.0}),
    ],
)
def test_zero_and_small_normal_inputs_still_run_with_no_failed_check(
    client: TestClient, module: str, setup: dict[str, Any]
) -> None:
    r = _post(client, module, {"setup": setup})
    assert r.status_code == 200, r.text
    assert all(c["passed"] is not False for c in r.json()["checks"]), r.json()["checks"]


# Small but normal launch angles from the ground: the flight-time root finder failed to
# converge for angles near 1e-108 to 1e-160 degrees (a 500, found by review 2026-12-10).
@pytest.mark.parametrize("angle", [1e-120, 1e-138, 1e-10, 9.99e-4])
def test_a_launch_angle_below_a_thousandth_of_a_degree_is_refused(
    client: TestClient, angle: float
) -> None:
    r = _post(client, "kinematics", {"setup": {"kind": "projectile", "angle_deg": angle}})
    assert r.status_code == 422, r.text
    assert "at least 0.001 degrees" in r.text


@pytest.mark.parametrize("height", [0.0, 1000.0])
def test_the_smallest_allowed_angle_runs_with_every_check_passing(
    client: TestClient, height: float
) -> None:
    setup = {"kind": "projectile", "angle_deg": 1e-3, "height": height, "speed": 0.1, "g": 30.0}
    r = _post(client, "kinematics", {"setup": setup})
    assert r.status_code == 200, r.text
    assert all(c["passed"] is not False for c in r.json()["checks"]), r.json()["checks"]


# Graphing has no "setup": a subnormal inside one of the points must be refused naming the field.
@pytest.mark.parametrize("field", ["x", "y", "delta_y"])
@pytest.mark.parametrize("tiny", [TINY, -TINY, 1e-310])
def test_a_subnormal_inside_a_graph_point_is_refused(
    client: TestClient, field: str, tiny: float
) -> None:
    if field == "delta_y" and tiny < 0:
        pytest.skip("a negative delta_y is refused for another reason")
    points = [
        {"x": 1.0, "y": 1.0, "delta_y": 0.1},
        {"x": 2.0, "y": 2.0, "delta_y": 0.1},
        {"x": 3.0, "y": 3.0, "delta_y": 0.1, field: tiny},
    ]
    r = _post(client, "graphing", {"points": points})
    assert r.status_code == 422, r.text
    assert f"{field} = " in r.text
    assert "too close to 0" in r.text


# P11 uncertainty: the request model is flat (no "setup"), so it has its own cases.
@pytest.mark.parametrize(
    ("body", "field"),
    [
        ({"operation": "add", "a": 1e-310}, "a"),
        ({"operation": "add", "a": TINY}, "a"),
        ({"operation": "add", "b": -1e-310}, "b"),
        ({"operation": "add", "b": -TINY}, "b"),
    ],
)
def test_a_subnormal_uncertainty_input_is_refused_naming_its_field(
    client: TestClient, body: dict[str, Any], field: str
) -> None:
    r = client.post(
        f"{ROOT}/uncertainty/simulate",
        json={**body, "delta_a": 0.1, "delta_b": 0.1, "save_experiment": False},
    )
    assert r.status_code == 422, r.text
    assert f"{field} = " in r.text
    assert "too close to 0" in r.text


def test_zero_and_small_normal_uncertainty_inputs_still_run(client: TestClient) -> None:
    # 0 and a small normal value are allowed for a sum (delta_a = 1e-30 is the smallest Delta)
    body = {"operation": "add", "a": 0.0, "delta_a": 1e-30, "b": 1e-300, "delta_b": 1e-30}
    r = client.post(f"{ROOT}/uncertainty/simulate", json={**body, "save_experiment": False})
    assert r.status_code == 200, r.text
    assert all(c["passed"] is not False for c in r.json()["checks"]), r.json()["checks"]
