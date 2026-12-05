"""Two-body orbits: ``TwoBodyRequest`` bounds and the presets (roadmap 4.3, slice 1; plan O8).

Every bound is the interface's, checked on both sides with the neighbouring float
(``math.nextafter``) so an off-by-one bound (``<`` for ``<=``) is caught. Non-finite values,
unknown fields and non-integer sample counts are refused (``StrictModel``,
``strict=True`` on ``n_samples``).

Presets: each must be valid input, start at periapsis on +x moving in +y, and be built from
its (a, e) in ``PRESET_ELEMENTS`` by vis-viva. The (a, e) of each preset's state is
recomputed here at 50 digits (``decimal``) from the floats, independent of the code. Periods
are compared with external values: the sidereal year (365.256 d), the sidereal month
(27.32 d), Halley's comet (about 75.3 yr), and Kepler's third law for the LEO orbit.
"""

from __future__ import annotations

import math
from decimal import Decimal, localcontext
from typing import Any

import pytest
from pydantic import ValidationError

from simforge.physics.orbits.schemas import PRESET_ELEMENTS, PRESET_NOTES, PRESETS, TwoBodyRequest
from tests.approx import rel_approx

INF = math.inf
NAN = math.nan
EPS = 2.0**-52  # float64 machine epsilon
G = 6.67430e-11  # CODATA 2018
GM_SUN = 1.3271244e20  # IAU 2015 nominal, m^3 s^-2
AU = 149597870700.0  # m, exact (IAU 2012)
DAY = 86400.0
YEAR = 365.25 * DAY  # Julian year

PRESET_NAMES = {"earth_sun", "earth_moon", "leo_satellite", "halley", "equal_binary"}


def up(x: float) -> float:
    return math.nextafter(x, INF)


def down(x: float) -> float:
    return math.nextafter(x, -INF)


def body(**kw: Any) -> dict[str, Any]:
    return {**PRESETS["earth_sun"], **kw}


def accepted(**kw: Any) -> TwoBodyRequest:
    return TwoBodyRequest.model_validate(body(**kw))


def refused(payload: dict[str, Any]) -> None:
    with pytest.raises(ValidationError):
        TwoBodyRequest.model_validate(payload)


def kappa(e: float) -> float:
    return (1.0 + e) / (1.0 - e)


# --- defaults -----------------------------------------------------------------------------


def test_defaults_are_the_earth_sun_preset() -> None:
    r = TwoBodyRequest()
    for key, value in PRESETS["earth_sun"].items():
        assert getattr(r, key) == value, key
    assert r.n_samples == 401
    assert r.save_experiment is True


# --- bounds -------------------------------------------------------------------------------

FLOAT_BOUNDS = {
    "m1": (1.0, 1e31),
    "m2": (1.0, 1e31),
    "x0": (-1e14, 1e14),
    "y0": (-1e14, 1e14),
    "vx0": (-1e6, 1e6),
    "vy0": (-1e6, 1e6),
}


@pytest.mark.parametrize("field", sorted(FLOAT_BOUNDS))
def test_closed_float_bounds(field: str) -> None:
    lo, hi = FLOAT_BOUNDS[field]
    assert getattr(accepted(**{field: lo}), field) == lo
    assert getattr(accepted(**{field: hi}), field) == hi
    refused(body(**{field: down(lo)}))
    refused(body(**{field: up(hi)}))


def test_duration_is_positive_and_at_most_1e15() -> None:
    refused(body(duration=0.0))
    refused(body(duration=-1.0))
    assert accepted(duration=5e-324).duration == 5e-324
    assert accepted(duration=1e15).duration == 1e15
    refused(body(duration=up(1e15)))


def test_n_samples_bounds_and_strict_int() -> None:
    assert accepted(n_samples=2).n_samples == 2
    assert accepted(n_samples=2001).n_samples == 2001
    refused(body(n_samples=1))
    refused(body(n_samples=2002))
    for bad in (401.0, "401", True):
        refused(body(n_samples=bad))


@pytest.mark.parametrize("field", ["m1", "m2", "x0", "y0", "vx0", "vy0", "duration"])
@pytest.mark.parametrize("bad", [NAN, INF, -INF])
def test_non_finite_values_are_refused(field: str, bad: float) -> None:
    refused(body(**{field: bad}))


def test_unknown_fields_are_refused() -> None:
    refused(body(mass1=1.0))
    refused(body(z0=0.0))


# --- presets ------------------------------------------------------------------------------


def test_preset_tables_share_their_keys() -> None:
    assert set(PRESETS) == PRESET_NAMES
    assert set(PRESET_NOTES) == PRESET_NAMES
    assert set(PRESET_ELEMENTS) == PRESET_NAMES
    for name in PRESET_NAMES:
        assert isinstance(PRESET_NOTES[name], str)
        assert PRESET_NOTES[name].strip()


# (m1, m2, a, e, periods) from the interface and plan O8.
EXPECTED = {
    "earth_sun": (GM_SUN / G, 5.9722e24, 1.000001 * AU, 0.0167, 1),
    "earth_moon": (5.9722e24, 7.342e22, 3.844e8, 0.0549, 2),
    "leo_satellite": (5.9722e24, 4.2e5, 6.771e6, 0.0, 2),
    "halley": (GM_SUN / G, 2.2e14, 17.83 * AU, 0.967, 1),
    "equal_binary": (GM_SUN / G, GM_SUN / G, AU, 0.5, 2),
}


@pytest.mark.parametrize("name", sorted(PRESET_NAMES))
def test_preset_values_and_construction(name: str) -> None:
    m1, m2, a, e, periods = EXPECTED[name]
    p = PRESETS[name]
    req = TwoBodyRequest(**p)  # valid input
    # Masses and (a, e): the interface's literal values, one rounding each (2 eps).
    assert req.m1 == rel_approx(m1, 2 * EPS)
    assert req.m2 == rel_approx(m2, 2 * EPS)
    a_tab, e_tab = PRESET_ELEMENTS[name]
    assert a_tab == rel_approx(a, 2 * EPS)
    assert e_tab == e
    # Periapsis on +x moving in +y (anticlockwise).
    assert req.y0 == 0.0
    assert req.vx0 == 0.0
    assert req.x0 > 0.0
    assert req.vy0 > 0.0
    # r_p = a (1 - e): two roundings (4 eps). v_p by vis-viva, sqrt(mu (1+e) / (a (1-e))):
    # about 7 roundings, halved by the square root (8 eps).
    mu = G * (req.m1 + req.m2)
    assert req.x0 == rel_approx(a_tab * (1.0 - e_tab), 4 * EPS)
    assert req.vy0 == rel_approx(math.sqrt(mu * (1 + e_tab) / (a_tab * (1 - e_tab))), 8 * EPS)
    # The state's own (a, e) at 50 digits must give back the table: a relative and e absolute
    # within 16 eps kappa (the state's rounding, amplified by the energy's cancellation).
    with localcontext() as ctx:
        ctx.prec = 50
        mu_d = Decimal(G) * (Decimal(req.m1) + Decimal(req.m2))
        r = Decimal(req.x0)
        v = Decimal(req.vy0)
        energy = v * v / 2 - mu_d / r
        a_d = -mu_d / (2 * energy)
        e_d = r * v * v / mu_d - 1  # e-vector along +x at a periapsis on +x
        period = 2 * Decimal(math.pi) * (a_d**3 / mu_d).sqrt()
    k16 = 16 * EPS * kappa(e_tab)
    assert float(a_d) == rel_approx(a_tab, k16)
    assert abs(float(e_d) - e_tab) <= k16
    # Duration: a whole number of periods. Decimal(math.pi) is within 1.3e-16 of pi
    # (about 0.6 eps relative); T carries 1.5 x the relative error of a (24 eps kappa).
    assert req.duration == rel_approx(periods * float(period), 24 * EPS * kappa(e_tab) + 2 * EPS)


def _period(name: str) -> float:
    p = TwoBodyRequest(**PRESETS[name])
    a, _ = PRESET_ELEMENTS[name]
    return 2 * math.pi * math.sqrt(a**3 / (G * (p.m1 + p.m2)))


def test_preset_periods_match_known_values() -> None:
    # Sidereal year 365.256 d; the preset's a = 1.000001 au with GM_sun + GM_earth gives
    # 365.2569 d. 0.1 % covers the preset's rounded data.
    assert abs(_period("earth_sun") / DAY / 365.25 - 1) <= 1e-3
    # LEO at a = 6,771 km: Kepler's third law gives 92.41 min; 0.1 %.
    assert abs(_period("leo_satellite") / 60.0 / 92.4 - 1) <= 1e-3
    # Sidereal month 27.32 d; the two-body model without the Sun gives 27.28 d (0.15 % short):
    # 0.5 % covers the missing solar perturbation.
    assert abs(_period("earth_moon") / DAY / 27.32 - 1) <= 5e-3
    # Halley's comet: about 75.3 yr (planetary perturbations move it between about 74 and
    # 79 yr); a = 17.83 au gives 75.29 yr; 0.5 %.
    assert abs(_period("halley") / YEAR / 75.3 - 1) <= 5e-3
    # Two solar masses at 1 au: T = T_earth_sun / sqrt(2) to within the Earth's mass share
    # (1.5e-6) and the earth_sun a of 1.000001 au (1.5e-6): 1e-5.
    assert abs(_period("equal_binary") / _period("earth_sun") * math.sqrt(2) - 1) <= 1e-5
