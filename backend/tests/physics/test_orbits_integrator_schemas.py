"""Long-run integrator comparison: request bounds and presets (roadmap 4.4, slice 1; plan D2,
D11). Written test-first: the module is imported inside a fixture, so the tests fail with
ModuleNotFoundError until built.

Bounds are checked on both sides with the neighbouring value (``math.nextafter`` for floats,
+-1 for integers), so an off-by-one bound (``<`` for ``<=``) is caught. The orbit fields are
"the same as 4.3" (plan D2): their bounds are 4.3's ``TwoBodyRequest`` bounds, written here
from that schema's Field declarations (m1, m2 in [1, 1e31] kg; x0, y0 in [-1e14, 1e14] m;
vx0, vy0 in [-1e6, 1e6] m/s). The eccentricity cap (D3), unbound orbits and the step caps
(D8) are the model's (``test_orbits_integrator_model.py``).

Presets: ``earth_sun`` and ``equal_binary`` reuse 4.3's states exactly; ``eccentric_0_7`` is
new. Each preset's eccentricity is recomputed here at 50 digits (``decimal``) from its floats
with the LRL vector e = (v x L)/mu - r_hat, independent of the code.

Interface the builder implements (``simforge.physics.orbits.integrator_schemas``):

``OrbitIntegratorRequest`` (StrictModel: unknown fields and non-finite values refused), fields
    m1, m2 (kg), x0, y0 (m), vx0, vy0 (m/s): the relative state at t = 0 (body 2 seen from
      body 1), bounds as 4.3, defaults a valid bound orbit;
    orbits: int, 1-200;
    steps_per_orbit: list[int], 1-4 values, each 8-20 000, no duplicates;
    methods: list of "euler" | "rk4" | "symplectic_euler" | "velocity_verlet", 1-4 values,
      no duplicates, default all four in that order;
    save_experiment: bool, default True.
``PRESETS: dict[str, dict]`` with at least "earth_sun", "equal_binary", "eccentric_0_7"; each
    a dict of request fields (at least m1, m2, x0, y0, vx0, vy0) that validates as a request.
"""

from __future__ import annotations

import importlib
import math
from decimal import Decimal, localcontext
from types import ModuleType
from typing import Any

import pytest
from pydantic import ValidationError

from simforge.physics.orbits.schemas import PRESETS as TWO_BODY_PRESETS
from simforge.physics.orbits.two_body import G
from tests.approx import rel_approx

INF = math.inf
ALL_METHODS = ["euler", "rk4", "symplectic_euler", "velocity_verlet"]
ORBIT_FIELDS = ("m1", "m2", "x0", "y0", "vx0", "vy0")
FLOAT_BOUNDS = {
    "m1": (1.0, 1e31),
    "m2": (1.0, 1e31),
    "x0": (-1e14, 1e14),
    "y0": (-1e14, 1e14),
    "vx0": (-1e6, 1e6),
    "vy0": (-1e6, 1e6),
}


@pytest.fixture
def schemas() -> ModuleType:
    return importlib.import_module("simforge.physics.orbits.integrator_schemas")


def base() -> dict[str, Any]:
    """A valid request: the equal binary (e = 0.5), 1 orbit, 100 steps per orbit."""
    p = TWO_BODY_PRESETS["equal_binary"]
    return {**{k: p[k] for k in ORBIT_FIELDS}, "orbits": 1, "steps_per_orbit": [100]}


def valid(schemas: ModuleType, **changes: Any) -> Any:
    return schemas.OrbitIntegratorRequest.model_validate({**base(), **changes})


def invalid(schemas: ModuleType, **changes: Any) -> str:
    with pytest.raises(ValidationError) as info:
        schemas.OrbitIntegratorRequest.model_validate({**base(), **changes})
    return str(info.value)


def test_defaults_are_valid(schemas: ModuleType) -> None:
    req = schemas.OrbitIntegratorRequest()
    assert req.methods == ALL_METHODS
    assert req.save_experiment is True
    assert 1 <= req.orbits <= 200
    assert 1 <= len(req.steps_per_orbit) <= 4
    assert all(8 <= n <= 20_000 for n in req.steps_per_orbit)


def test_unknown_and_4_3_only_fields_are_refused(schemas: ModuleType) -> None:
    invalid(schemas, colour="red")
    invalid(schemas, duration=1.0)  # 4.3's run length: here the length is orbits
    invalid(schemas, n_samples=401)


@pytest.mark.parametrize("field", ORBIT_FIELDS)
def test_orbit_field_bounds_are_4_3s(schemas: ModuleType, field: str) -> None:
    lo, hi = FLOAT_BOUNDS[field]
    # Only the field's own bound is exercised; the orbit may be unbound or degenerate at the
    # bound, which the model refuses, not the schema.
    valid(schemas, **{field: lo})
    valid(schemas, **{field: hi})
    assert field in invalid(schemas, **{field: math.nextafter(lo, -INF)})
    assert field in invalid(schemas, **{field: math.nextafter(hi, INF)})


@pytest.mark.parametrize("field", ORBIT_FIELDS)
@pytest.mark.parametrize("bad", [math.nan, math.inf, -math.inf])
def test_non_finite_orbit_fields_are_refused(schemas: ModuleType, field: str, bad: float) -> None:
    assert "finite" in invalid(schemas, **{field: bad})


def test_orbits_bounds(schemas: ModuleType) -> None:
    assert valid(schemas, orbits=1).orbits == 1
    assert valid(schemas, orbits=200).orbits == 200
    for bad in (0, 201, 1.5, -1):
        assert "orbits" in invalid(schemas, orbits=bad)


def test_steps_per_orbit_bounds(schemas: ModuleType) -> None:
    assert valid(schemas, steps_per_orbit=[8]).steps_per_orbit == [8]
    assert valid(schemas, steps_per_orbit=[20_000]).steps_per_orbit == [20_000]
    four = [8, 100, 1000, 20_000]
    assert valid(schemas, steps_per_orbit=four).steps_per_orbit == four
    for bad in ([7], [20_001], [], [8, 16, 32, 64, 128], [100, 100], [100.5], [math.nan]):
        assert "steps_per_orbit" in invalid(schemas, steps_per_orbit=bad)


def test_methods(schemas: ModuleType) -> None:
    for subset in (["euler"], ["velocity_verlet", "rk4"], ALL_METHODS):
        assert valid(schemas, methods=subset).methods == subset
    for bad in ([], ["leapfrog"], ["rk4", "rk4"], [*ALL_METHODS, "euler"]):
        assert "methods" in invalid(schemas, methods=bad)


# --- Presets (plan D11) ------------------------------------------------------------------


def eccentricity_50_digits(p: dict[str, Any]) -> float:
    """|e| with e = (v x L)/mu - r_hat, L = x v_y - y v_x, at 50 digits from the floats."""
    with localcontext() as ctx:
        ctx.prec = 50
        mu = Decimal(G) * (Decimal(p["m1"]) + Decimal(p["m2"]))
        x, y, vx, vy = (Decimal(p[k]) for k in ("x0", "y0", "vx0", "vy0"))
        r = (x * x + y * y).sqrt()
        ang = x * vy - y * vx
        ex = vy * ang / mu - x / r
        ey = -vx * ang / mu - y / r
        return float((ex * ex + ey * ey).sqrt())


def test_presets_validate_and_have_their_eccentricity(schemas: ModuleType) -> None:
    """earth_sun and equal_binary are 4.3's states exactly; eccentric_0_7 has e = 0.7. The
    states come from (a, e) by vis-viva in float, so e is recovered to a few eps; 1e-12
    relative leaves a wide margin and is far below any physical difference."""
    presets = schemas.PRESETS
    assert {"earth_sun", "equal_binary", "eccentric_0_7"} <= set(presets)
    for name, p in presets.items():
        req = schemas.OrbitIntegratorRequest.model_validate({**p, "save_experiment": False})
        assert req.methods, name
    for name in ("earth_sun", "equal_binary"):
        for k in ORBIT_FIELDS:
            assert presets[name][k] == TWO_BODY_PRESETS[name][k], (name, k)
    expected = {"earth_sun": 0.0167, "equal_binary": 0.5, "eccentric_0_7": 0.7}
    for name, e in expected.items():
        assert eccentricity_50_digits(presets[name]) == rel_approx(e, 1e-12), name
