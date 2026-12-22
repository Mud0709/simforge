"""Physical input limits: absurd inputs get a 422 with a reason, never a 500.

Limits (agreed with the author): mass >= 1e-6 kg, initial speed >= 1e-3 m/s, drag rate
k = b/m <= 1e4 s^-1, and integrator steps dt >= 1e-9 s. Below these the linear-drag model is
not physically meaningful, and the arithmetic can overflow or underflow.
"""

from __future__ import annotations

import itertools
import math
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.physics.projectile.integrator_study import decay_mismatch
from simforge.physics.projectile.schemas import ProjectileParameters
from tests.approx import rel_approx

SIM = "/api/v1/physics/projectile/simulate"
SWEEP = "/api/v1/physics/projectile/angle-sweep"
STUDY = "/api/v1/physics/projectile/integrators"


def post(client: TestClient, url: str, params: dict[str, Any], **extra: Any) -> Any:
    return client.post(url, json={"parameters": params, "save_experiment": False, **extra})


@pytest.mark.parametrize(
    ("params", "fragment"),
    [
        ({"mass": 1e-305, "drag_coefficient": 1e6}, "mass"),  # k overflows to inf
        ({"mass": 1e-7}, "mass"),
        ({"initial_speed": 1e-200}, "initial_speed"),  # kinetic energy underflows to 0
        ({"initial_speed": 5e-4}, "initial_speed"),
        ({"mass": 1e-3, "drag_coefficient": 100.0}, "k = b/m"),  # k = 1e5 s^-1
    ],
)
@pytest.mark.parametrize("url", [SIM, SWEEP, STUDY])
def test_absurd_inputs_are_rejected_with_a_reason(
    client: TestClient, url: str, params: dict[str, Any], fragment: str
) -> None:
    r = post(client, url, params)
    assert r.status_code == 422
    assert fragment in r.text


def test_limits_themselves_are_allowed() -> None:
    ProjectileParameters(mass=1e-6, initial_speed=1e-3, drag_coefficient=0.01)  # k = 1e4
    ProjectileParameters(mass=1e-3, drag_coefficient=10.0)  # k exactly 1e4 s^-1
    with pytest.raises(ValueError, match="k = b/m"):
        ProjectileParameters(mass=1e-3, drag_coefficient=10.000001)


@pytest.mark.parametrize(
    ("params", "dt_values"),
    [
        ({}, [1e-310, 0.1]),  # subnormal step: horizon/dt overflows
        ({"mass": 2.0, "drag_coefficient": 5e-324}, [0.1, 0.05]),  # k underflows to 0
    ],
)
def test_integrator_study_degenerate_inputs_get_422(
    client: TestClient, params: dict[str, Any], dt_values: list[float]
) -> None:
    assert post(client, STUDY, params, dt_values=dt_values).status_code == 422


def _explained(r: Any) -> bool:
    """A 422 whose detail actually says something (a sentence, not just a status)."""
    detail = r.json()["detail"]
    text = detail if isinstance(detail, str) else " ".join(d.get("msg", "") for d in detail)
    return len(text) > 30


def test_corners_of_the_allowed_space_never_crash(client: TestClient) -> None:
    # Every corner, on every endpoint and with every solver, either runs or is refused with
    # a 422 that explains why (for example the stiffness guard). Never a 500. Where the
    # simulator runs, the numerical flight time must agree with the exact one.
    corners = itertools.product(
        [1e-6, 1e6], [1e-3, 1e4], [0.0, 1e4], [0.01, 1000.0], [0.0, 1e5], [0.001, 90.0]
    )
    ran = 0
    for mass, speed, k, g, h, angle in corners:
        b = k * mass
        if b > 1e6:
            continue
        params = {
            "mass": mass,
            "initial_speed": speed,
            "drag_coefficient": b,
            "gravity": g,
            "launch_height": h,
            "launch_angle_deg": angle,
        }
        requests: list[tuple[str, dict[str, Any]]] = [
            (SIM, {"solver": {"method": m}}) for m in ("RK45", "DOP853", "Radau")
        ]
        requests += [(SWEEP, {"n_angles": 10}), (STUDY, {})]
        for url, extra in requests:
            r = post(client, url, params, **extra)
            assert r.status_code in (200, 422), (url, params, r.text[:200])
            if r.status_code == 422:
                assert _explained(r), (url, params, r.text[:200])
            elif url == SIM:
                ran += 1
                body = r.json()
                exact = body["analytical"]["flight_time"]
                numeric = body["numerical"]["flight_time"]
                assert math.isfinite(exact)
                assert exact > 0
                # Agreement is only meaningful when the motion is much larger than the
                # solver's absolute tolerance (1e-10 m by default). At the slowest corners
                # the projectile rises ~1e-14 m, so the solver error, which the response
                # reports honestly, dominates; there we require a finite, positive result.
                scale = body["analytical"]["range"] + body["analytical"]["max_height"] - h
                if scale > 1e-6:
                    assert numeric == rel_approx(exact, rel=1e-5), (url, extra, params)
    assert ran > 0


def test_sweep_ignores_the_launch_angle_so_zero_is_allowed(client: TestClient) -> None:
    flat = {"launch_angle_deg": 0.0, "launch_height": 0.0}
    assert post(client, SWEEP, flat).status_code == 200
    # The simulator and the study do use the angle: from the ground, 0 degrees cannot fly.
    assert "zero flight time" in post(client, SIM, flat).text
    assert "zero flight time" in post(client, STUDY, flat).text


@pytest.mark.parametrize("angle", [1e-150, 1e-138, 1e-120, 1e-10])
@pytest.mark.parametrize("url", [SIM, STUDY])
def test_a_flight_under_a_microsecond_is_refused(
    client: TestClient, url: str, angle: float
) -> None:
    # From the ground, the drag-free flight time is 2 v0 sin(theta) / g. At v0 = 20 m/s and
    # g = 9.80665 m/s^2 that is about 7.1e-11 s at 1e-10 degrees, far under 1e-6 s; the
    # smaller angles used to crash the solver with a 500.
    r = post(client, url, {"launch_angle_deg": angle, "launch_height": 0.0})
    assert r.status_code == 422, r.text[:200]
    assert "under one microsecond" in r.text


def test_a_flight_just_over_a_microsecond_runs(client: TestClient) -> None:
    # In vacuum, 2 v0 sin(theta) / g = 2e-6 s at v0 = 20 m/s, g = 9.80665 m/s^2.
    angle = math.degrees(math.asin(2e-6 * 9.80665 / (2 * 20.0)))
    params = {"launch_angle_deg": angle, "launch_height": 0.0, "drag_coefficient": 0.0}
    r = post(client, SIM, params)
    assert r.status_code == 200, r.text[:200]
    assert r.json()["analytical"]["flight_time"] == rel_approx(2e-6, rel=1e-9)


@pytest.mark.parametrize("endpoint", ["simulate", "integrators", "angle-sweep"])
@pytest.mark.parametrize("b", [5e-324, 1e-310, 2.3e-308, 1e-306])
def test_vanishing_drag_is_refused_with_a_reason(
    client: TestClient, endpoint: str, b: float
) -> None:
    # g/k overflows below k = g/1.8e308, so the flight time came out as 0 s and a 500.
    r = client.post(
        f"/api/v1/physics/projectile/{endpoint}",
        json={"parameters": {"drag_coefficient": b, "gravity": 1000.0}},
    )
    assert r.status_code == 422
    assert "use drag_coefficient = 0 (vacuum)" in r.text


def test_the_weakest_allowed_drag_equals_vacuum(client: TestClient) -> None:
    # k t = 1e-200 x 3 s changes the exact flight time by a relative 1e-200, below any double.
    def flight_time(b: float) -> float:
        r = client.post(
            "/api/v1/physics/projectile/simulate",
            json={"parameters": {"drag_coefficient": b, "mass": 1.0}},
        )
        assert r.status_code == 200, r.text
        return float(r.json()["analytical"]["flight_time"])

    # Closed form without drag from the ground: 2 v sin(45 deg) / g. The root search with drag
    # stops within 4 eps, so 1e-14 leaves a margin of ten.
    exact = 2.0 * 20.0 * math.sqrt(0.5) / 9.80665
    assert flight_time(1e-200) == rel_approx(exact, rel=1e-14)
    assert flight_time(0.0) == rel_approx(exact, rel=1e-14)


def test_a_long_heavily_damped_flight_does_not_overflow_the_landing_fit(
    client: TestClient,
) -> None:
    # v = 10 km/s with k = 1 /s lasts about 722 s, so e^(kNh) passes e^709, the largest double.
    r = client.post(
        STUDY,
        json={
            "parameters": {"initial_speed": 1e4, "drag_coefficient": 1.0, "mass": 1.0},
            "dt_values": [0.1, 0.05, 0.025],
            "methods": ["rk4", "euler"],
        },
    )
    assert r.status_code == 200, r.text


@pytest.mark.parametrize(
    ("factor", "kh", "n", "expected"),
    [
        (0.5, 1.0, 1, math.e / 2 - 1),
        (0.5, 1.0, 2, math.e**2 / 4 - 1),
        (-0.5, 1.0, 1, math.e / 2 + 1),  # an odd power keeps the sign
        (-0.5, 1.0, 2, math.e**2 / 4 - 1),
        (0.0, 1.0, 5, 1.0),  # explicit Euler at kh = 1
        (0.9, 1.0, 2000, math.inf),  # (0.9 e)^2000 is about 1e777
    ],
)
def test_decay_mismatch_by_hand(factor: float, kh: float, n: int, expected: float) -> None:
    assert decay_mismatch(factor, kh, n) == rel_approx(expected, rel=1e-14)


def test_decay_mismatch_where_the_exponential_alone_overflows() -> None:
    # R = e^-1 rounded, kh = 1, n = 1000: e^1000 overflows, the product is 1 within n eps.
    assert decay_mismatch(math.exp(-1.0), 1.0, 1000) < 1e-12
