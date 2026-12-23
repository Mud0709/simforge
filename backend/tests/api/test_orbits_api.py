"""Seam 3: two-body orbits over HTTP (roadmap 4.3, slice 2; plan O3, O8, O9, O10).

Expected numbers are independent of the code under test: closed forms worked from the inputs
(vis-viva for the start speed at periapsis, a = -mu/(2 eps), Kepler's third law, the escape speed
sqrt(2 mu / r)) and invariants read off the response (the barycentre, r2 - r1 = r, the energy
split). ``G`` is written out here (CODATA 2018), not imported.

Interface under test (routes under ``/api/v1/physics/orbits/two-body``):

* ``POST .../simulate`` takes ``TwoBodyRequest`` and returns ``TwoBodyResponse``;
* ``GET .../info`` returns ``MODEL_INFO`` (id ``physics.orbits.two_body``);
* ``GET .../presets`` lists ``{id, note, request}`` for the 5 preset ids;
* the registry entry: stored inputs are the request without ``save_experiment``; ``tolerances``
  with exactly one rule per summary field (plan O9): ``e`` absolute 1e-9, the passage counts
  within one, every other value relative 1e-9 with an absolute floor of 1e-9 times a scale of the
  orbit; ``headline`` never raises anything but a shape error (``KeyError``, ``TypeError``,
  ``ValueError``, ``ArithmeticError``), which the log turns into a dash.

Replay is "identical" or "within tolerance", not bitwise by contract (plan O9: ``sin``, ``cos``
and ``atan2`` are not correctly rounded across platforms).
"""

from __future__ import annotations

import copy
import fnmatch
import json
import math
import time
from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.api.registry import get_entry
from simforge.quant.profiling.limits import MAX_REQUEST_BYTES
from tests.api.test_multiplier_limits import message, names_number
from tests.api.test_replay import flat, replay_url, store_variant
from tests.approx import rel_approx

BASE = "/api/v1/physics/orbits/two-body"
URL = f"{BASE}/simulate"
LOG = "/api/v1/experiments"
MODEL_ID = "physics.orbits.two_body"
G = 6.67430e-11  # m^3 kg^-1 s^-2, CODATA 2018 (written out: independent of the code)
AU = 149_597_870_700.0  # m, exact (IAU 2012)
EPS = 2.0**-52  # machine epsilon of float64
U = 2.0**-53  # unit roundoff
PRESET_IDS = {"earth_sun", "earth_moon", "leo_satellite", "halley", "equal_binary"}
FLOAT_FIELDS = ("m1", "m2", "x0", "y0", "vx0", "vy0", "duration")
REQUEST_FIELDS = {*FLOAT_FIELDS, "n_samples"}
SUMMARY_FIELDS = {
    "a",
    "e",
    "period",
    "energy",
    "h",
    "x_end",
    "y_end",
    "vx_end",
    "vy_end",
    "periapsis_passages",
    "apoapsis_passages",
}
COUNT_FIELDS = {"periapsis_passages", "apoapsis_passages"}
CHECK_IDS = {"KP-C1", "KP-C2", "KP-C3", "KP-C4"}
SAMPLE_COLUMNS = (
    "t",
    "x1",
    "y1",
    "x2",
    "y2",
    "x",
    "y",
    "vx",
    "vy",
    "r",
    "kinetic",
    "potential",
    "total",
    "areal_velocity",
)
NON_FINITE = ["NaN", "Infinity", "-Infinity", "1e999", "-1e999"]


# --- helpers: closed forms from the inputs ------------------------------------------------------


def orbit(
    m1: float,
    m2: float,
    a: float,
    e: float,
    periods: float,
    *,
    n_samples: int = 401,
    retrograde: bool = False,
    save: bool = False,
) -> dict[str, Any]:
    """A request that starts at periapsis of the orbit (a, e), worked from the closed forms.

    r_p = a (1 - e) and, by vis-viva v^2 = mu (2/r - 1/a) at r_p,
    v_p = sqrt(mu (1 + e) / (a (1 - e))); the period is 2 pi sqrt(a^3 / mu) (Kepler's
    third law). The speed is along +y (-y if retrograde), perpendicular to r, so the start is
    at periapsis.
    """
    mu = G * (m1 + m2)
    v_p = math.sqrt(mu * (1.0 + e) / (a * (1.0 - e)))
    period = 2.0 * math.pi * math.sqrt(a**3 / mu)
    return {
        "m1": m1,
        "m2": m2,
        "x0": a * (1.0 - e),
        "y0": 0.0,
        "vx0": 0.0,
        "vy0": -v_p if retrograde else v_p,
        "duration": periods * period,
        "n_samples": n_samples,
        "save_experiment": save,
    }


def valid(**changes: Any) -> dict[str, Any]:
    """A valid request (the Earth round the Sun, 401 samples, one year), with ``changes``."""
    return {**orbit(1.9884e30, 5.9722e24, 1.000001 * AU, 0.0167, 1.0), **changes}


def mu_of(body: dict[str, Any]) -> float:
    return float(G * (body["m1"] + body["m2"]))


def closed_form(body: dict[str, Any]) -> dict[str, float]:
    """eps = v^2/2 - mu/r, a = -mu/(2 eps), T = 2 pi sqrt(a^3/mu), h = x vy - y vx."""
    mu = mu_of(body)
    r = math.hypot(body["x0"], body["y0"])
    eps = 0.5 * (body["vx0"] ** 2 + body["vy0"] ** 2) - mu / r
    a = -mu / (2.0 * eps)
    return {
        "mu": mu,
        "r0": r,
        "energy": eps,
        "a": a,
        "period": 2.0 * math.pi * math.sqrt(a**3 / mu),
        "h": body["x0"] * body["vy0"] - body["y0"] * body["vx0"],
        "v_esc": math.sqrt(2.0 * mu / r),
    }


def strict(text: str) -> Any:
    return json.loads(text, parse_constant=lambda c: pytest.fail(f"non-finite literal {c}"))


def post(client: TestClient, payload: dict[str, Any]) -> Any:
    r = client.post(URL, json=payload)
    assert r.status_code == 200, r.text
    return strict(r.text)


def post_text(client: TestClient, text: str) -> Any:
    return client.post(URL, content=text, headers={"Content-Type": "application/json"})


def refused(client: TestClient, body: dict[str, Any] | str) -> Any:
    """POST with saving on; assert a strict-JSON 422 and an empty log; return the response."""
    if isinstance(body, str):
        r = post_text(client, body)
    else:
        r = client.post(URL, json={"save_experiment": True, **body})
    assert r.status_code == 422, r.text
    strict(r.text)
    assert client.get(LOG).json() == [], "a refused run was stored"
    return r


def names_field(r: Any, field: str) -> bool:
    detail = r.json()["detail"]
    if isinstance(detail, str):
        return field in detail
    return any(field in (str(x) for x in d.get("loc", ())) or field in d["msg"] for d in detail)


def raw_text(body: dict[str, Any], key: str, literal: str) -> str:
    """The body as JSON text with ``body[key]`` replaced by a raw literal (NaN, 1e999, ...)."""
    b = copy.deepcopy(body)
    b[key] = "@@literal@@"
    return json.dumps(b).replace('"@@literal@@"', literal)


def all_checks_pass(out: Any) -> None:
    assert {c["id"] for c in out["checks"]} == CHECK_IDS
    assert [c["id"] for c in out["checks"] if not c["passed"]] == []


def presets(client: TestClient) -> dict[str, Any]:
    r = client.get(f"{BASE}/presets")
    assert r.status_code == 200, r.text
    return {p["id"]: p for p in strict(r.text)}


# --- 1. refusals: unknown fields, wrong types, non-finite values --------------------------------


@pytest.mark.parametrize(
    ("body", "field"),
    [
        ({"unknown": 1}, "unknown"),
        ({"pad": "x"}, "pad"),
        ({"e": 0.5}, "e"),  # a plausible but absent input: the input is a state, not elements
        ({"a": 1e9}, "a"),
        ({"m1": "heavy"}, "m1"),
        ({"m2": None}, "m2"),
        ({"x0": [1.0]}, "x0"),
        ({"y0": {"v": 1}}, "y0"),
        ({"vx0": "fast"}, "vx0"),
        ({"vy0": None}, "vy0"),
        ({"duration": "a year"}, "duration"),
        ({"n_samples": 401.5}, "n_samples"),
        ({"n_samples": 401.0}, "n_samples"),  # strict int: a float is refused even if whole
        ({"n_samples": "401"}, "n_samples"),
        ({"n_samples": True}, "n_samples"),
        ({"n_samples": False}, "n_samples"),
        ({"n_samples": None}, "n_samples"),
        ({"save_experiment": "maybe"}, "save_experiment"),
    ],
)
def test_unknown_fields_and_wrong_types_are_refused_and_named(
    client: TestClient, body: dict[str, Any], field: str
) -> None:
    assert names_field(refused(client, {**valid(), **body}), field)


def test_a_body_that_is_not_json_or_not_an_object_is_refused(client: TestClient) -> None:
    for text in ["", "{", "[]", "null", '"orbit"', "42"]:
        r = post_text(client, text)
        assert r.status_code == 422, (text, r.text)
    assert client.get(LOG).json() == []


@pytest.mark.parametrize("field", FLOAT_FIELDS)
@pytest.mark.parametrize("literal", NON_FINITE)
def test_non_finite_value_is_refused_and_named(
    client: TestClient, field: str, literal: str
) -> None:
    # Raw JSON literals: NaN and Infinity are not JSON but Python's parser reads them; 1e999 is a
    # JSON number that overflows to infinity.
    assert names_field(refused(client, raw_text(valid(), field, literal)), field)


@pytest.mark.parametrize("field", FLOAT_FIELDS)
@pytest.mark.parametrize("literal", ["NaN", "nan", "Infinity", "-inf", "1e999"])
def test_non_finite_value_sent_as_a_string_is_refused_and_named(
    client: TestClient, field: str, literal: str
) -> None:
    assert names_field(refused(client, {**valid(), field: literal}), field)


@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity", "1e999"])
def test_non_finite_n_samples_is_refused_and_named(client: TestClient, literal: str) -> None:
    assert names_field(refused(client, raw_text(valid(), "n_samples", literal)), "n_samples")


# --- 1. refusals: each field's bounds (plan O8) -------------------------------------------------

BOUNDS = [
    ("m1", 0.99, 1.0),
    ("m1", 0.0, 1.0),
    ("m1", -1.0, 1.0),
    ("m1", 1.0001e31, 1e31),
    ("m2", 0.99, 1.0),
    ("m2", -5.0, 1.0),
    ("m2", 1.0001e31, 1e31),
    ("x0", -1.0001e14, 1e14),
    ("x0", 1.0001e14, 1e14),
    ("y0", -1.0001e14, 1e14),
    ("y0", 1.0001e14, 1e14),
    ("vx0", -1.0001e6, 1e6),
    ("vx0", 1.0001e6, 1e6),
    ("vy0", -1.0001e6, 1e6),
    ("vy0", 1.0001e6, 1e6),
    ("duration", 0.0, 0.0),
    ("duration", -1.0, 0.0),
    ("duration", 1.0001e15, 1e15),
    ("n_samples", 1, 2),
    ("n_samples", 0, 2),
    ("n_samples", -5, 2),
    ("n_samples", 2002, 2001),
    ("n_samples", 10**9, 2001),
]


@pytest.mark.parametrize(("field", "value", "bound"), BOUNDS)
def test_field_outside_its_bound_is_refused_naming_field_and_bound(
    client: TestClient, field: str, value: float, bound: float
) -> None:
    r = refused(client, valid(**{field: value}))
    assert names_field(r, field), r.text
    assert names_number(message(r), bound, rel=1e-12), message(r)


def circular_at(m1: float, m2: float, r: float, periods: float = 1.0) -> dict[str, Any]:
    """A circular orbit of radius r: v = sqrt(mu / r) (centripetal balance), T = 2 pi r / v."""
    return orbit(m1, m2, r, 0.0, periods, n_samples=101)


@pytest.mark.parametrize(
    ("label", "body"),
    [
        ("smallest masses, smallest separation", circular_at(1.0, 1.0, 1.0)),
        ("largest masses, largest separation", circular_at(1e31, 1e31, 1e14)),
        ("test mass round a star", circular_at(1e31, 1.0, 1e12)),
        ("a satellite of one kilogram", circular_at(5.9722e24, 1.0, 6.771e6)),
        ("two samples", valid(n_samples=2)),
        ("most samples", valid(n_samples=2001)),
        ("a duration of one second", valid(duration=1.0)),
    ],
)
def test_values_at_their_bounds_are_accepted_with_finite_outputs(
    client: TestClient, label: str, body: dict[str, Any]
) -> None:
    out = post(client, {**body, "save_experiment": False})
    assert len(out["samples"]["t"]) == body["n_samples"], label
    all_checks_pass(out)


# --- 1. refusals: every O3 guard (plan O3) ------------------------------------------------------


@pytest.mark.parametrize("factor", [1.0001, 1.5, 10.0])
def test_an_unbound_start_is_refused_with_the_escape_speed_in_the_message(
    client: TestClient, factor: float
) -> None:
    # The speed is `factor` times the escape speed sqrt(2 mu / r) at r = 1 au round the Sun, so
    # the energy v^2/2 - mu/r = (factor^2 - 1) mu/r is positive: unbound for sure.
    base = orbit(1.9884e30, 5.9722e24, AU, 0.0, 1.0)
    v_esc = math.sqrt(2.0 * mu_of(base) / AU)
    body = {**base, "vy0": factor * v_esc}
    r = refused(client, body)
    text = message(r)
    # The message prints the escape speed to 6 significant figures (relative 5e-6): 1e-5 is that
    # rounding with a factor 2 margin.
    assert names_number(text, v_esc, rel=1e-5), text
    assert any(w in text.lower() for w in ("escape", "bound")), text
    assert any(w in text.lower() for w in ("lower", "reduce", "slower")), text


def test_a_start_at_exactly_the_escape_speed_is_refused(client: TestClient) -> None:
    # eps >= 0 is refused; the double nearest sqrt(2 mu / r) gives eps = 0 or a few ulp of
    # mu / r either side, and the guard must not turn the rounding into a crash. It is refused or
    # (if rounding puts eps just below 0) refused for being nearly parabolic (e > 0.99): never a
    # 500.
    base = orbit(1.9884e30, 5.9722e24, AU, 0.0, 1.0)
    v_esc = math.sqrt(2.0 * mu_of(base) / AU)
    r = client.post(URL, json={**base, "vy0": v_esc, "save_experiment": False})
    assert r.status_code == 422, r.text
    strict(r.text)


def test_the_eccentricity_just_above_the_limit_is_refused_and_just_below_accepted(
    client: TestClient,
) -> None:
    # e is set exactly by the start at periapsis (r_p = a (1 - e), vis-viva v_p).
    below = post(client, orbit(5.9722e24, 7.342e22, 1e9, 0.989, 1.0))
    assert below["elements"]["e"] == rel_approx(0.989, 1e-9)  # kappa = 188 at most amplifies eps
    all_checks_pass(below)
    r = refused(client, orbit(5.9722e24, 7.342e22, 1e9, 0.991, 1.0))
    text = message(r)
    assert names_number(text, 0.99, rel=1e-12), text
    assert names_number(text, 0.991, rel=1e-3), text  # the eccentricity the start has
    assert any(w in text.lower() for w in ("sideways", "across", "more speed", "radial")), text


@pytest.mark.parametrize(
    ("label", "change"),
    [
        ("v = 0", {"x0": 1e8, "y0": 0.0, "vx0": 0.0, "vy0": 0.0}),
        ("v along r (axis)", {"x0": 1e8, "y0": 0.0, "vx0": 100.0, "vy0": 0.0}),
        ("v against r (axis)", {"x0": 1e8, "y0": 0.0, "vx0": -100.0, "vy0": 0.0}),
        # (3, 4) and (30, 40) are exactly representable: h = 3e7*40 - 4e7*30 = 0 exactly.
        ("v along r (diagonal)", {"x0": 3e7, "y0": 4e7, "vx0": 30.0, "vy0": 40.0}),
        ("v along r (y axis)", {"x0": 0.0, "y0": 1e8, "vx0": 0.0, "vy0": -100.0}),
    ],
)
def test_a_head_on_start_with_h_zero_is_refused_with_what_to_change(
    client: TestClient, label: str, change: dict[str, float]
) -> None:
    body = valid(**change)
    # Independent check that h is exactly 0 and the start is bound, so only the O3 rule can refuse.
    cf = closed_form(body)
    assert cf["h"] == 0.0, label
    assert cf["energy"] < 0.0, label
    text = message(refused(client, body))
    assert any(w in text.lower() for w in ("radial", "sideways", "across")), (label, text)
    assert any(w in text.lower() for w in ("give", "more speed", "change")), (label, text)


@pytest.mark.parametrize(
    ("x0", "y0"), [(0.5, 0.0), (0.0, 0.0), (0.6, 0.6), (0.0, -0.9), (-0.999, 0.0), (0.0, 1e-300)]
)
def test_a_separation_below_one_metre_is_refused_naming_the_limit(
    client: TestClient, x0: float, y0: float
) -> None:
    assert math.hypot(x0, y0) < 1.0
    text = message(refused(client, valid(x0=x0, y0=y0, vx0=0.0, vy0=1e-5)))
    assert names_number(text, 1.0, rel=1e-12), text
    assert any(w in text.lower() for w in ("separation", "apart", "metre", "distance")), text


def test_a_separation_of_exactly_one_metre_is_accepted(client: TestClient) -> None:
    out = post(client, {**circular_at(1.0, 1.0, 1.0), "save_experiment": False})
    assert out["samples"]["r"][0] == rel_approx(1.0, 4 * U)
    all_checks_pass(out)


@pytest.mark.parametrize("periods", [1000.001, 1001.0, 2000.0, 1e6])
def test_a_run_of_more_than_1000_periods_is_refused_naming_the_limit(
    client: TestClient, periods: float
) -> None:
    body = orbit(5.9722e24, 7.342e22, 3.844e8, 0.0549, periods)
    text = message(refused(client, body))
    assert names_number(text, 1000, rel=1e-12), text
    assert any(w in text.lower() for w in ("shorten", "shorter", "fewer", "duration")), text
    # the message gives the number of periods the request asked for (to 6 significant figures)
    assert names_number(text, periods, rel=1e-5), text


def test_a_run_of_just_under_1000_periods_is_accepted(client: TestClient) -> None:
    # 1 - 1e-6 of the limit: the model's own period carries kappa*eps ~ 1e-14 of rounding, far less.
    out = post(client, orbit(5.9722e24, 7.342e22, 3.844e8, 0.0549, 999.999, n_samples=2001))
    assert out["periods_in_run"] == rel_approx(999.999, 1e-9)
    all_checks_pass(out)


def test_a_refused_request_does_not_leave_a_stored_run(client: TestClient) -> None:
    for body in (
        valid(vy0=1e6),  # unbound
        valid(vx0=0.0, vy0=0.0),  # h = 0
        valid(x0=0.1, y0=0.0),  # too close
        valid(duration=1e15),  # too many periods
    ):
        refused(client, body)


# --- 1. refusals: request size (ARCHITECTURE decision 14) ---------------------------------------


def test_body_over_the_request_cap_is_refused_before_it_is_read(client: TestClient) -> None:
    over = b'{"n_samples": 10, "pad": "' + b"x" * MAX_REQUEST_BYTES + b'"}'
    assert len(over) > MAX_REQUEST_BYTES
    r = client.post(URL, content=over, headers={"Content-Type": "application/json"})
    assert r.status_code == 413
    assert client.get(LOG).json() == []


# --- 2. info and presets ------------------------------------------------------------------------


def test_info_endpoint(client: TestClient) -> None:
    r = client.get(f"{BASE}/info")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["id"] == MODEL_ID
    assert body["version"]
    assert body["name"]


def test_presets_lists_the_five_with_a_note_and_a_request(client: TestClient) -> None:
    p = presets(client)
    assert set(p) == PRESET_IDS
    for pid, item in p.items():
        assert item["note"].strip(), pid
        # a preset gives the state and masses; n_samples and saving keep the page's defaults
        assert set(item["request"]) == set(FLOAT_FIELDS), pid


# Expected a (m) and e of each preset, from the sources quoted in the plan (O8): the preset is
# built at periapsis from them, so a response read back must return them.
PRESET_EXPECTED = {
    "earth_sun": (1.000001 * AU, 0.0167),
    "earth_moon": (3.844e8, 0.0549),
    "leo_satellite": (6.771e6, 0.0),
    "halley": (17.83 * AU, 0.967),
    "equal_binary": (AU, 0.5),
}
PRESET_PERIODS_IN_RUN = {
    "earth_sun": 1.0,
    "earth_moon": 2.0,
    "leo_satellite": 2.0,
    "halley": 1.0,
    "equal_binary": 2.0,
}


@pytest.mark.parametrize("pid", sorted(PRESET_IDS))
def test_every_preset_posts_successfully_and_matches_its_orbit(
    client: TestClient, pid: str
) -> None:
    request = presets(client)[pid]["request"]
    out = post(client, {**request, "save_experiment": False})
    all_checks_pass(out)
    a, e = PRESET_EXPECTED[pid]
    el = out["elements"]
    cf = closed_form(request)
    # a, T and h from the closed forms of the request. a = -mu/(2 eps) loses kappa = (1+e)/(1-e)
    # digits at the start (<= 60 here, 3 for Halley's e = 0.967 gives 60), so 1e-12 leaves a large
    # margin over 4 kappa eps = 5e-14 while still being 1e3 times tighter than the replay rule.
    assert el["a"] == rel_approx(cf["a"], 1e-12)
    assert el["period"] == rel_approx(cf["period"], 1e-12)
    assert el["mu"] == rel_approx(cf["mu"], 4 * U)
    assert el["h"] == rel_approx(cf["h"], 4 * U)
    # The preset's own a and e (its inputs) are read back from the orbit.
    assert el["a"] == rel_approx(a, 1e-9)  # the builder's vis-viva closes to 1e-9 at kappa <= 60
    assert abs(el["e"] - e) <= 1e-9
    assert el["periapsis"] == rel_approx(request["x0"], 1e-9)
    assert out["periods_in_run"] == rel_approx(PRESET_PERIODS_IN_RUN[pid], 1e-9)
    assert el["periapsis"] == rel_approx(a * (1 - e), 1e-9)
    assert el["apoapsis"] == rel_approx(a * (1 + e), 1e-9)
    assert el["speed0"] < el["escape_speed0"]
    assert out["model"]["id"] == MODEL_ID
    assert out["units"]["position"] == "m"
    assert out["assumptions"], "a run lists its assumptions"


def test_earth_sun_period_is_a_year_within_a_tenth_of_a_percent(client: TestClient) -> None:
    out = post(client, {**presets(client)["earth_sun"]["request"], "save_experiment": False})
    year = 365.25 * 86400.0  # s (Julian year)
    # 0.1 % is the task's bound; the true figure (a = 1.000001 au, GM_sun + GM_earth) differs
    # from the Julian year by about 3e-6 relative.
    assert out["elements"]["period"] == rel_approx(year, 1e-3)
    assert out["third_law_period"] == rel_approx(year, 1e-3)


@pytest.mark.parametrize(
    ("pid", "expected_s", "rel"),
    [
        # Kepler's third law with each preset's own masses and a, in the units the sources give:
        # the Moon's sidereal month is 27.32 d; Halley's period is about 75.3 yr (a^1.5 with
        # a = 17.83 au); the station's lap is 92.4 min; two solar masses at 1 au give 1/sqrt(2) yr.
        # Tolerances are the rounding of those quoted figures (4 significant digits at most).
        ("earth_moon", 27.32 * 86400.0, 2e-3),
        ("halley", 17.83**1.5 * 365.25 * 86400.0, 2e-3),
        ("leo_satellite", 92.4 * 60.0, 5e-3),
        ("equal_binary", 365.25 * 86400.0 / math.sqrt(2.0), 2e-3),
    ],
)
def test_other_preset_periods_match_published_figures(
    client: TestClient, pid: str, expected_s: float, rel: float
) -> None:
    out = post(client, {**presets(client)[pid]["request"], "save_experiment": False})
    assert out["elements"]["period"] == rel_approx(expected_s, rel)


def test_third_law_period_is_two_pi_root_a_cubed_over_mu(client: TestClient) -> None:
    out = post(client, {**valid(), "save_experiment": False})
    el = out["elements"]
    # the response states how T is computed; the two forms differ only by a few roundings
    assert out["third_law_period"] == rel_approx(
        2.0 * math.pi * math.sqrt(el["a"] ** 3 / el["mu"]), 1e-14
    )
    assert el["period"] == rel_approx(out["third_law_period"], 1e-14)


# --- 3. the worst valid request -----------------------------------------------------------------

# Time: the work is at most 2001 Kepler solves of at most 64 Newton steps (plan O10), a few
# milliseconds of arithmetic; 5 s only guards against a hundredfold regression on a slow CI box.
WORST_SECONDS = 5.0
# Size: 14 columns of 2001 floats, each at most about 26 bytes as JSON text (17 digits, sign,
# point, exponent, comma), is 730 kB, plus the elements, checks and notes: 1 MB is a ceiling.
WORST_BYTES = 1_000_000


def worst_request() -> dict[str, Any]:
    """2001 samples, e = 0.9899 (the O3 limit is 0.99), 1000 periods, Halley-like masses."""
    # 1000 periods less 1e-9 of one: the run's period is computed from the state with
    # kappa*eps ~ 4e-14 relative error, so a nominal 1000.000 could land over the limit.
    return orbit(1.9884e30, 2.2e14, 17.83 * AU, 0.9899, 1000.0 * (1.0 - 1e-9), n_samples=2001)


def test_the_worst_valid_request_completes_within_a_generous_time_and_size(
    client: TestClient,
) -> None:
    body = worst_request()
    start = time.perf_counter()
    r = client.post(URL, json=body)
    seconds = time.perf_counter() - start
    assert r.status_code == 200, r.text
    out = strict(r.text)
    size = len(r.content)
    print(
        f"\nworst valid request: {seconds:.3f} s, {size} bytes ({size / 1e6:.3f} MB), "
        f"e = {out['elements']['e']:.6f}, {out['periods_in_run']:.3f} periods, "
        f"max Kepler iterations {out['kepler_max_iterations']}"
    )
    assert len(out["samples"]["t"]) == 2001
    assert out["elements"]["e"] == rel_approx(0.9899, 1e-9)
    assert out["periods_in_run"] == rel_approx(1000.0, 1e-8)
    assert out["few_samples_per_period"] is True  # 2 samples per period
    all_checks_pass(out)
    # Plan R1: the Newton count stays at most 16 (11 measured in the plan's prototype).
    assert out["kepler_max_iterations"] <= 16
    # Starting at periapsis, passages strictly after t = 0: 1000 of each within a run of 1000
    # periods; the end can fall one short (the plan's 1e-9 slack counts a passage that near).
    assert 999 <= out["periapsis_passages"] <= 1000
    assert 999 <= out["apoapsis_passages"] <= 1000
    assert seconds < WORST_SECONDS, seconds
    assert size < WORST_BYTES, size


def test_the_worst_request_has_finite_samples_inside_the_orbit(client: TestClient) -> None:
    body = {**worst_request(), "save_experiment": False}
    out = post(client, body)  # strict(): no NaN or Infinity anywhere
    el = out["elements"]
    r = out["samples"]["r"]
    # Bounds from the closed forms: a (1 - e) <= r <= a (1 + e) at every sample, up to the
    # rounding of the position (4 kappa eps relative to a, kappa = 199 at e = 0.9899, times
    # phi/ (1-e) of plan O5 for 1000 periods: 1e-9 of a is a safe and meaningful margin).
    cf = closed_form(body)
    slack = 1e-9 * cf["a"]
    assert min(r) >= cf["a"] * (1 - 0.9899) - slack
    assert max(r) <= cf["a"] * (1 + 0.9899) + slack
    assert el["a"] == rel_approx(cf["a"], 1e-12)


# --- 5. response invariants, independent of the code --------------------------------------------

INVARIANT_CASES = [
    pytest.param(valid(), id="earth_sun"),
    pytest.param(orbit(1.9884e30, 2.2e14, 17.83 * AU, 0.967, 1.0), id="halley"),
    pytest.param(orbit(1.9884e30, 1.9884e30, AU, 0.5, 2.0), id="equal_masses"),
    pytest.param(orbit(1.0, 1e31, 1e12, 0.3, 1.5), id="1_kg_and_1e31_kg"),
    pytest.param(orbit(1e31, 1.0, 1e12, 0.3, 1.5, retrograde=True), id="retrograde_test_mass"),
    pytest.param(orbit(5.9722e24, 4.2e5, 6.771e6, 0.0, 3.0), id="circular_station"),
    pytest.param(orbit(5.9722e24, 7.342e22, 1e9, 0.989, 3.0), id="e_0.989"),
]


@pytest.mark.parametrize("body", INVARIANT_CASES)
def test_barycentre_stays_at_the_origin_at_every_sample(
    client: TestClient, body: dict[str, Any]
) -> None:
    out = post(client, {**body, "save_experiment": False})
    s = out["samples"]
    m1, m2 = body["m1"], body["m2"]
    n = body["n_samples"]
    assert all(len(s[c]) == n for c in SAMPLE_COLUMNS)
    for axis in ("x", "y"):
        for k in range(n):
            t1 = m1 * s[f"{axis}1"][k]
            t2 = m2 * s[f"{axis}2"][k]
            # m1 x1 + m2 x2 = 0 exactly. Each term is fl(fl(fl(m2/M) * x) * m1): a division and
            # two products, 3 u of relative error (the rounding of M = m1 + m2 is common to both
            # terms and cancels). So |sum| <= 3 u (|t1| + |t2|); 8 u leaves a margin of 2.7.
            assert abs(t1 + t2) <= 8 * U * (abs(t1) + abs(t2)), (axis, k, t1, t2)


@pytest.mark.parametrize("body", INVARIANT_CASES)
def test_the_difference_of_the_bodies_is_the_relative_sample(
    client: TestClient, body: dict[str, Any]
) -> None:
    out = post(client, {**body, "save_experiment": False})
    s = out["samples"]
    n = body["n_samples"]
    for axis in ("x", "y"):
        for k in range(n):
            rel = s[axis][k]
            diff = s[f"{axis}2"][k] - s[f"{axis}1"][k]
            # r2 - r1 = (m1/M + m2/M) r = r. Rounding: M (u, common), two divisions (u each),
            # two products (u each), the subtraction (u): at most 6 u |r_axis| at first order;
            # 8 u leaves a margin of 4/3.
            assert abs(diff - rel) <= 8 * U * abs(rel), (axis, k, diff, rel)


@pytest.mark.parametrize("body", INVARIANT_CASES)
def test_separation_is_the_length_of_the_relative_sample(
    client: TestClient, body: dict[str, Any]
) -> None:
    s = post(client, {**body, "save_experiment": False})["samples"]
    for k in range(body["n_samples"]):
        # math.hypot is accurate to 1 ulp (2 u); the same call here and in the model can differ
        # by that, and the model's own r is hypot of the same x, y.
        assert s["r"][k] == rel_approx(math.hypot(s["x"][k], s["y"][k]), 4 * U)


@pytest.mark.parametrize("body", INVARIANT_CASES)
def test_the_samples_follow_the_even_time_grid_and_the_start_state(
    client: TestClient, body: dict[str, Any]
) -> None:
    out = post(client, {**body, "save_experiment": False})
    s = out["samples"]
    n = body["n_samples"]
    assert s["t"][0] == 0.0
    assert s["t"][-1] == rel_approx(body["duration"], 4 * U)
    for k in range(n):
        assert s["t"][k] == rel_approx(body["duration"] * k / (n - 1), 4 * U), k
    # t = 0 reproduces the request. The relative start is (x0, y0), v = (vx0, vy0): the angle of
    # the start and E0 come back through sin and cos, so the error is a few eps of the orbit scale
    # amplified by 1/(1 - e) in position and 1/(1 - e)^2 in velocity (plan O5), with a margin of
    # 64 eps; the scale is a for the position and sqrt(mu/a) for the velocity.
    cf = closed_form(body)
    e = out["elements"]["e"]
    amp = 1.0 / (1.0 - e)
    v_scale = math.sqrt(cf["mu"] / cf["a"])
    for key, scale, power in (
        ("x", cf["a"], 1),
        ("y", cf["a"], 1),
        ("vx", v_scale, 2),
        ("vy", v_scale, 2),
    ):
        want = body[f"{key}0"]
        assert abs(s[key][0] - want) <= 64 * EPS * scale * amp**power, (key, s[key][0], want)


@pytest.mark.parametrize("body", INVARIANT_CASES)
def test_energy_split_is_the_reduced_mass_kinetic_and_the_gravitational_potential(
    client: TestClient, body: dict[str, Any]
) -> None:
    out = post(client, {**body, "save_experiment": False})
    s = out["samples"]
    m1, m2 = body["m1"], body["m2"]
    mu_red = m1 * m2 / (m1 + m2)
    for k in range(body["n_samples"]):
        v2 = s["vx"][k] ** 2 + s["vy"][k] ** 2
        # A product of 4 or 5 factors, each correct to u: 8 u is a margin of about 2.
        assert s["kinetic"][k] == rel_approx(0.5 * mu_red * v2, 8 * U)
        assert s["potential"][k] == rel_approx(-G * m1 * m2 / s["r"][k], 8 * U)
        assert s["total"][k] == pytest.approx(s["kinetic"][k] + s["potential"][k], rel=4 * U, abs=0)


@pytest.mark.parametrize("body", INVARIANT_CASES)
def test_total_energy_and_areal_velocity_are_constant(
    client: TestClient, body: dict[str, Any]
) -> None:
    out = post(client, {**body, "save_experiment": False})
    s = out["samples"]
    cf = closed_form(body)
    mu_red = body["m1"] * body["m2"] / (body["m1"] + body["m2"])
    e = out["elements"]["e"]
    kappa = (1.0 + e) / (1.0 - e)
    # Conservation of energy and h: the plan's 16 eps kappa bound (O7) on the specific values,
    # taken here with a factor 2 more because the response multiplies by the reduced mass and the
    # areal velocity is computed from the sample's own x, y, vx, vy.
    want_total = mu_red * cf["energy"]
    want_areal = 0.5 * abs(cf["h"])
    bound = 32 * EPS * kappa
    for k in range(body["n_samples"]):
        assert abs(s["total"][k] - want_total) <= bound * abs(want_total), k
        assert abs(s["areal_velocity"][k] - want_areal) <= bound * want_areal, k


# --- the default run is complete and labelled ---------------------------------------------------


def test_default_run_is_complete_and_labelled(client: TestClient) -> None:
    out = post(client, {})
    assert out["model"]["id"] == MODEL_ID
    assert out["notes"]
    assert out["assumptions"]
    all_checks_pass(out)
    assert out["metadata"]["run_id"]
    assert out["n_samples"] == 401
    assert all(len(out["samples"][c]) == 401 for c in SAMPLE_COLUMNS)


def test_a_retrograde_orbit_flips_the_sign_of_h_and_mirrors_the_samples(
    client: TestClient,
) -> None:
    # Mirror symmetry (y -> -y, vy -> -vy) of a start on the x axis: h flips, the samples mirror.
    fwd = post(client, {**valid(), "save_experiment": False})
    ret = post(
        client,
        {
            **orbit(1.9884e30, 5.9722e24, 1.000001 * AU, 0.0167, 1.0, retrograde=True),
            "save_experiment": False,
        },
    )
    assert fwd["elements"]["h"] > 0.0 > ret["elements"]["h"]
    assert ret["elements"]["h"] == rel_approx(-fwd["elements"]["h"], 1e-12)
    a = fwd["elements"]["a"]
    # position bound of plan O5: 4 eps phi/(1 - e) with phi = 2 pi (1 + 1.5 kappa); a margin of 4
    bound = 4 * 4 * EPS * 2 * math.pi * (1 + 1.5 * 1.034) * a / (1 - 0.0167)
    for k in range(401):
        assert abs(ret["samples"]["x"][k] - fwd["samples"]["x"][k]) <= bound
        assert abs(ret["samples"]["y"][k] + fwd["samples"]["y"][k]) <= bound


# --- 4. replay -----------------------------------------------------------------------------------

REPLAY_CASES: list[dict[str, Any]] = [
    {},  # the Earth round the Sun
    {**orbit(1.9884e30, 2.2e14, 17.83 * AU, 0.967, 2.0, n_samples=201)},  # Halley, two laps
    {**orbit(5.9722e24, 4.2e5, 6.771e6, 0.0, 5.0, n_samples=101)},  # circular (e at rounding noise)
    {**orbit(1.9884e30, 1.9884e30, AU, 0.5, 3.5, retrograde=True)},  # retrograde binary, 3.5 laps
    {**orbit(5.9722e24, 7.342e22, 1e9, 0.989, 10.0, n_samples=501)},  # the e = 0.99 end
]


def rules_for(client: TestClient, payload: dict[str, Any]) -> tuple[dict[str, Any], Any]:
    run = post(client, {**payload, "save_experiment": True})
    record = client.get(f"{LOG}/{run['metadata']['run_id']}").json()
    entry = get_entry(MODEL_ID)
    assert entry is not None
    return record, entry.tolerances(record["inputs"], record["summary"])


def rule(rules: dict[str, Any], field: str) -> Any:
    matching = [p for p in rules if fnmatch.fnmatchcase(field, p)]
    assert len(matching) == 1, (field, matching)
    return rules[matching[0]]


@pytest.mark.parametrize("payload", REPLAY_CASES)
def test_a_saved_run_replays_identical_or_within_tolerance(
    client: TestClient, payload: dict[str, Any]
) -> None:
    record, _ = rules_for(client, payload)
    r = client.post(replay_url(record["run_id"]), json={})
    assert r.status_code == 200, r.text
    assert r.json()["verdict"] in {"identical", "within_tolerance"}, r.json()


@pytest.mark.parametrize("payload", REPLAY_CASES)
def test_every_summary_field_has_exactly_one_o9_rule(
    client: TestClient, payload: dict[str, Any]
) -> None:
    record, rules = rules_for(client, payload)
    inputs = record["inputs"]
    summary = record["summary"]
    fields = flat(summary)
    assert set(fields) == SUMMARY_FIELDS
    assert "save_experiment" not in inputs
    for field in fields:
        r = rule(rules, field)
        assert r.reason, field
        assert math.isfinite(r.relative), field
        assert math.isfinite(r.absolute), field
    for pattern in rules:  # no dead rule
        assert any(fnmatch.fnmatchcase(f, pattern) for f in fields), pattern
    # From the inputs alone (never the stored summary): the scales of the orbit.
    cf = closed_form(inputs)
    a, mu = cf["a"], cf["mu"]
    v_scale = math.sqrt(mu / a)
    # The rule's scale is the same closed form as ours up to a few roundings, amplified by
    # kappa = (1 + e)/(1 - e) <= 199 in a = -mu/(2 eps): 1e-12 is 5e3 times that, and 1e3 times
    # tighter than the 1e-9 rule itself.
    tight = 1e-12
    for field in ("a", "period", "energy", "h", "x_end", "y_end", "vx_end", "vy_end"):
        assert rule(rules, field).relative == 1e-9, field  # plan O9: relative 1e-9
    assert rule(rules, "a").absolute == rel_approx(1e-9 * a, tight)
    assert rule(rules, "x_end").absolute == rel_approx(1e-9 * a, tight)
    assert rule(rules, "y_end").absolute == rel_approx(1e-9 * a, tight)
    assert rule(rules, "vx_end").absolute == rel_approx(1e-9 * v_scale, tight)
    assert rule(rules, "vy_end").absolute == rel_approx(1e-9 * v_scale, tight)
    assert rule(rules, "period").absolute == rel_approx(1e-9 * cf["period"], tight)
    assert rule(rules, "energy").absolute == rel_approx(1e-9 * abs(cf["energy"]), tight)
    # h can pass through a value far below r v only for a nearly radial orbit; a floor between
    # |h| and r0 |v0| (the largest h could be) is a scale of the orbit.
    h_rule = rule(rules, "h")
    r0v0 = cf["r0"] * math.hypot(inputs["vx0"], inputs["vy0"])
    assert 1e-9 * abs(cf["h"]) * (1 - tight) <= h_rule.absolute <= 1e-9 * r0v0 * (1 + tight)
    # e: absolute 1e-9 only (e of a circular orbit is rounding noise near 0)
    assert (rule(rules, "e").relative, rule(rules, "e").absolute) == (0.0, 1e-9)
    for field in COUNT_FIELDS:
        assert (rule(rules, field).relative, rule(rules, field).absolute) == (0.0, 1.0), field


def test_the_rules_are_rebuilt_from_inputs_not_from_the_stored_summary(
    client: TestClient,
) -> None:
    record, rules = rules_for(client, {})
    entry = get_entry(MODEL_ID)
    assert entry is not None
    tampered = entry.tolerances(
        record["inputs"], {"a": 1e30, "energy": -1e30, "x_end": 10**400, "e": "x"}
    )
    for field in SUMMARY_FIELDS:
        assert (rule(tampered, field).relative, rule(tampered, field).absolute) == (
            rule(rules, field).relative,
            rule(rules, field).absolute,
        ), field


def _set(summary: dict[str, Any], key: str, value: Any) -> dict[str, Any]:
    out: dict[str, Any] = json.loads(json.dumps(summary))
    out[key] = value
    return out


def _stored(client: TestClient, change: Callable[[dict[str, Any]], dict[str, Any]]) -> str:
    record, _ = rules_for(client, {})
    return store_variant(client, record, summary=change(record["summary"]), output_digest="0" * 64)


def test_a_tiny_change_in_a_value_is_within_tolerance(client: TestClient) -> None:
    record, _ = rules_for(client, {})
    s = record["summary"]
    # 1e-12 relative is far below the plan's 1e-9 relative rule.
    changed = _set(s, "a", s["a"] * (1 + 1e-12))
    run_id = store_variant(client, record, summary=changed, output_digest="0" * 64)
    replay = client.post(replay_url(run_id), json={}).json()
    assert replay["verdict"] == "within_tolerance"
    assert replay["largest_difference"]["field"] == "a"


@pytest.mark.parametrize("field", ["x_end", "y_end", "vx_end", "vy_end", "h", "energy", "period"])
def test_a_change_of_1e_12_in_any_value_is_within_tolerance(client: TestClient, field: str) -> None:
    record, rules = rules_for(client, {})
    # one tenth of the absolute floor of this field's rule: below tolerance for sure
    floor = rule(rules, field).absolute
    changed = _set(record["summary"], field, record["summary"][field] + 0.1 * floor)
    run_id = store_variant(client, record, summary=changed, output_digest="0" * 64)
    replay = client.post(replay_url(run_id), json={}).json()
    assert replay["verdict"] == "within_tolerance", (field, replay)


def test_a_small_change_in_e_is_within_tolerance_and_a_large_one_differs(
    client: TestClient,
) -> None:
    record, _ = rules_for(client, {})
    e = record["summary"]["e"]
    near = store_variant(
        client, record, summary=_set(record["summary"], "e", e + 1e-11), output_digest="0" * 64
    )
    far = store_variant(
        client, record, summary=_set(record["summary"], "e", e + 1e-6), output_digest="0" * 64
    )
    assert client.post(replay_url(near), json={}).json()["verdict"] == "within_tolerance"
    assert client.post(replay_url(far), json={}).json()["verdict"] == "differs"


@pytest.mark.parametrize("field", sorted(COUNT_FIELDS))
def test_a_count_off_by_one_is_within_tolerance_and_by_two_differs(
    client: TestClient, field: str
) -> None:
    record, _ = rules_for(client, {})
    n = record["summary"][field]
    one = store_variant(
        client, record, summary=_set(record["summary"], field, n + 1), output_digest="0" * 64
    )
    two = store_variant(
        client, record, summary=_set(record["summary"], field, n + 2), output_digest="0" * 64
    )
    assert client.post(replay_url(one), json={}).json()["verdict"] == "within_tolerance"
    assert client.post(replay_url(two), json={}).json()["verdict"] == "differs"


# Changes a replay must call "differs": outside O9's rules, or not a summary at all. A 500 is a bug.
TAMPERS: list[tuple[str, Callable[[dict[str, Any]], dict[str, Any]]]] = [
    ("a_1e-6", lambda s: _set(s, "a", s["a"] * (1 + 1e-6))),
    ("period_1e-6", lambda s: _set(s, "period", s["period"] * (1 + 1e-6))),
    ("energy_1e-6", lambda s: _set(s, "energy", s["energy"] * (1 + 1e-6))),
    ("h_1e-6", lambda s: _set(s, "h", s["h"] * (1 + 1e-6))),
    ("e_1e-6", lambda s: _set(s, "e", s["e"] + 1e-6)),
    ("x_end_1e-6", lambda s: _set(s, "x_end", s["x_end"] + 1e-6 * s["a"])),
    ("vy_end_1e-6", lambda s: _set(s, "vy_end", s["vy_end"] + 1e-6 * abs(s["vy_end"]) + 1e-3)),
    ("peri_plus_two", lambda s: _set(s, "periapsis_passages", s["periapsis_passages"] + 2)),
    ("apo_minus_two", lambda s: _set(s, "apoapsis_passages", s["apoapsis_passages"] - 2)),
    ("a_null", lambda s: _set(s, "a", None)),
    ("a_text", lambda s: _set(s, "a", "large")),
    ("e_text", lambda s: _set(s, "e", "0.0167")),
    ("x_end_list", lambda s: _set(s, "x_end", [1.0, 2.0])),
    ("x_end_object", lambda s: _set(s, "x_end", {"v": 1.0})),
    ("peri_text", lambda s: _set(s, "periapsis_passages", "one")),
    ("peri_null", lambda s: _set(s, "periapsis_passages", None)),
    ("missing_a", lambda s: {k: v for k, v in s.items() if k != "a"}),
    ("missing_e", lambda s: {k: v for k, v in s.items() if k != "e"}),
    ("missing_x_end", lambda s: {k: v for k, v in s.items() if k != "x_end"}),
    ("missing_passages", lambda s: {k: v for k, v in s.items() if k != "periapsis_passages"}),
    ("empty", lambda s: {}),
    # Integers beyond float range: float() overflows on them (house-style security review).
    ("a_bigint", lambda s: _set(s, "a", 10**400)),
    ("period_bigint", lambda s: _set(s, "period", 10**400)),
    ("e_bigint", lambda s: _set(s, "e", 10**400)),
    ("x_end_bigint", lambda s: _set(s, "x_end", -(10**400))),
    ("vy_end_bigint", lambda s: _set(s, "vy_end", 10**400)),
    ("peri_bigint", lambda s: _set(s, "periapsis_passages", 10**400)),
    ("apo_bigint", lambda s: _set(s, "apoapsis_passages", -(10**400))),
]


@pytest.mark.parametrize(("name", "change"), TAMPERS, ids=[t[0] for t in TAMPERS])
def test_changes_outside_o9_are_differs_never_a_500(
    client: TestClient, name: str, change: Callable[[dict[str, Any]], dict[str, Any]]
) -> None:
    run_id = _stored(client, change)
    r = client.post(replay_url(run_id), json={})
    assert r.status_code == 200, (name, r.text)
    assert r.json()["verdict"] == "differs", name


@pytest.mark.parametrize(("name", "change"), TAMPERS, ids=[t[0] for t in TAMPERS])
def test_a_tampered_stored_summary_gives_no_500_from_the_headline(
    client: TestClient, name: str, change: Callable[[dict[str, Any]], dict[str, Any]]
) -> None:
    record, _ = rules_for(client, {})
    tampered = change(record["summary"])
    entry = get_entry(MODEL_ID)
    assert entry is not None
    try:
        direct = entry.headline(tampered)
    except (KeyError, TypeError, ValueError, ArithmeticError):  # errors the log turns into a dash
        pass
    else:
        assert isinstance(direct, str), name
    run_id = store_variant(client, record, summary=tampered)
    one = client.get(f"{LOG}/{run_id}")
    assert one.status_code == 200, (name, one.text)
    assert isinstance(one.json()["headline"], str), name
    assert one.json()["headline"].strip(), name
    listed = client.get(LOG)
    assert listed.status_code == 200, (name, listed.text)
    assert any(x["run_id"] == run_id for x in listed.json()), name


@pytest.mark.parametrize(
    "inputs_change",
    [
        {"m1": 0.0},
        {"m2": 2e31},
        {"n_samples": 1},
        {"n_samples": 2002},
        {"duration": 0.0},
        {"vy0": 1e6},  # unbound
        {"vx0": 0.0, "vy0": 0.0},  # h = 0
        {"x0": 0.1, "y0": 0.0},  # closer than 1 m
        {"duration": 1e15},  # more than 1,000 periods
        {"bogus": 1},  # an unknown field
    ],
)
def test_stored_inputs_that_no_longer_validate_are_422(
    client: TestClient, inputs_change: dict[str, Any]
) -> None:
    record, _ = rules_for(client, {})
    run_id = store_variant(client, record, inputs={**record["inputs"], **inputs_change})
    for path in ("replay", "outputs"):
        r = client.post(f"{LOG}/{run_id}/{path}", json={})
        assert r.status_code == 422, (path, r.text)


def test_headline_is_a_non_empty_line_with_the_elements(client: TestClient) -> None:
    entry = get_entry(MODEL_ID)
    assert entry is not None
    run = post(client, {})
    record = client.get(f"{LOG}/{run['metadata']['run_id']}").json()
    headline = entry.headline(record["summary"])
    assert isinstance(headline, str)
    assert headline.strip()
    assert "\n" not in headline
    assert "One orbit takes 365 days" in headline
    assert record["headline"] == headline


def test_the_stored_summary_holds_the_o9_fields_and_not_omega(client: TestClient) -> None:
    run = post(client, {})
    record = client.get(f"{LOG}/{run['metadata']['run_id']}").json()
    # plan O9: omega is not stored (for a nearly circular orbit it is the angle of rounding noise)
    assert set(record["summary"]) == SUMMARY_FIELDS
    assert set(record["inputs"]) == REQUEST_FIELDS
    # the stored final state is the last sample
    assert record["summary"]["x_end"] == run["samples"]["x"][-1]
    assert record["summary"]["vy_end"] == run["samples"]["vy"][-1]
