"""Input limits, the worst request and replay of the integrator comparison over HTTP (roadmap 4.4,
slice 2 acceptance 1-3; plan D2, D3, D8, D10; ARCHITECTURE decision 14): a result or a refusal,
never a 500.

Every refusal is a strict-JSON 422 that names what to change, and nothing is stored: unknown
fields, wrong types (strict integers), every field bound, empty, over-long and duplicated lists,
unknown methods, non-finite values (raw JSON literals and strings), e > 0.9 (D3), an unbound
start, the per-run cap (orbits x max N_o > 100,000) and the total cap (methods x orbits x sum N_o
> 800,000). A body over the request cap is refused with 413. The worst valid request (799,800
steps) completes within a generous time and size, printed with ``pytest -s``. A saved run replays
identical or within tolerance; changes outside the rules differ; a tampered stored summary never
gives a 500.
"""

from __future__ import annotations

import contextlib
import copy
import json
import math
import time
from collections.abc import Callable, Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.api.registry import get_entry
from simforge.quant.profiling.limits import MAX_REQUEST_BYTES
from tests.api.test_multiplier_limits import message, names_number
from tests.api.test_orbit_integrators_api import (
    AU,
    BASE,
    LOG,
    M_EARTH,
    M_SUN,
    METHODS,
    MODEL_ID,
    URL,
    at_periapsis,
    binary,
    earth,
    rule,
    strict,
)
from tests.api.test_replay import flat, replay_url, store_variant

G = 6.67430e-11  # m^3 kg^-1 s^-2, CODATA 2018 (written out: independent of the code)
FLOAT_FIELDS = ("m1", "m2", "x0", "y0", "vx0", "vy0")
NON_FINITE = ["NaN", "Infinity", "-Infinity", "1e999", "-1e999"]
PER_RUN_CAP = 100_000  # plan D8
TOTAL_CAP = 800_000  # plan D8


def small(**changes: Any) -> dict[str, Any]:
    """A valid, cheap request: the Earth round the Sun, 2 orbits at 64 steps, all methods."""
    return {**earth(orbits=2, steps_per_orbit=[64]), **changes}


def post_text(client: TestClient, text: str) -> Any:
    return client.post(URL, content=text, headers={"Content-Type": "application/json"})


def refused(client: TestClient, body: dict[str, Any] | str) -> Any:
    """POST with saving on; assert a strict-JSON 422 and an empty log; return the response."""
    if isinstance(body, str):
        r = post_text(client, body)
    else:
        # saving on unless the case itself sets save_experiment (a wrong-type case)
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


# --- 1. unknown fields, wrong types, lists ------------------------------------------------------


@pytest.mark.parametrize(
    ("change", "field"),
    [
        ({"unknown": 1}, "unknown"),
        ({"e": 0.5}, "e"),  # the input is a state, not elements
        ({"dt": 3600.0}, "dt"),  # D2: steps per orbit, not a time step
        ({"m1": "heavy"}, "m1"),
        ({"vy0": None}, "vy0"),
        ({"orbits": 2.5}, "orbits"),
        ({"orbits": 3.0}, "orbits"),  # strict int: a whole float is refused too
        ({"orbits": "3"}, "orbits"),
        ({"orbits": True}, "orbits"),
        ({"orbits": None}, "orbits"),
        ({"steps_per_orbit": 100}, "steps_per_orbit"),  # not a list
        ({"steps_per_orbit": [100.5]}, "steps_per_orbit"),
        ({"steps_per_orbit": [100.0]}, "steps_per_orbit"),
        ({"steps_per_orbit": ["100"]}, "steps_per_orbit"),
        ({"steps_per_orbit": [True]}, "steps_per_orbit"),
        ({"methods": "rk4"}, "methods"),  # not a list
        ({"methods": ["leapfrog"]}, "methods"),
        ({"methods": ["RK4"]}, "methods"),
        ({"methods": [None]}, "methods"),
        ({"save_experiment": "maybe"}, "save_experiment"),
    ],
)
def test_unknown_fields_and_wrong_types_are_refused_and_named(
    client: TestClient, change: dict[str, Any], field: str
) -> None:
    assert names_field(refused(client, {**small(), **change}), field)


def test_a_body_that_is_not_json_or_not_an_object_is_refused(client: TestClient) -> None:
    for text in ["", "{", "[]", "null", '"orbit"', "42"]:
        r = post_text(client, text)
        assert r.status_code == 422, (text, r.text)
    assert client.get(LOG).json() == []


@pytest.mark.parametrize(
    ("change", "field"),
    [
        ({"steps_per_orbit": []}, "steps_per_orbit"),
        ({"steps_per_orbit": [8, 16, 32, 64, 128]}, "steps_per_orbit"),
        ({"methods": []}, "methods"),
        ({"methods": [*METHODS, "euler"]}, "methods"),  # 5 elements
    ],
)
def test_empty_and_over_long_lists_are_refused(
    client: TestClient, change: dict[str, Any], field: str
) -> None:
    assert names_field(refused(client, {**small(), **change}), field)


@pytest.mark.parametrize(
    ("change", "field"),
    [
        ({"steps_per_orbit": [16, 16]}, "steps_per_orbit"),
        ({"steps_per_orbit": [16, 32, 16]}, "steps_per_orbit"),
        ({"methods": ["rk4", "rk4"]}, "methods"),
        ({"methods": ["euler", "rk4", "euler"]}, "methods"),
    ],
)
def test_duplicates_are_refused_naming_the_list(
    client: TestClient, change: dict[str, Any], field: str
) -> None:
    text = message(refused(client, {**small(), **change}))
    assert field in text, text
    assert "duplicate" in text.lower(), text


# --- 1. non-finite values ----------------------------------------------------------------------


@pytest.mark.parametrize("field", [*FLOAT_FIELDS, "orbits"])
@pytest.mark.parametrize("literal", NON_FINITE)
def test_non_finite_value_is_refused_and_named(
    client: TestClient, field: str, literal: str
) -> None:
    # Raw JSON literals: NaN and Infinity are not JSON but Python's parser reads them; 1e999 is a
    # JSON number that overflows to infinity.
    assert names_field(refused(client, raw_text(small(), field, literal)), field)


@pytest.mark.parametrize("field", FLOAT_FIELDS)
@pytest.mark.parametrize("literal", ["NaN", "nan", "Infinity", "-inf", "1e999"])
def test_non_finite_value_sent_as_a_string_is_refused_and_named(
    client: TestClient, field: str, literal: str
) -> None:
    assert names_field(refused(client, {**small(), field: literal}), field)


@pytest.mark.parametrize("literal", ["NaN", "Infinity", "1e999"])
def test_non_finite_steps_per_orbit_is_refused_and_named(client: TestClient, literal: str) -> None:
    text = json.dumps(small()).replace('"steps_per_orbit": [64]', f'"steps_per_orbit": [{literal}]')
    assert literal in text
    assert names_field(refused(client, text), "steps_per_orbit")


# --- 1. each field's bounds (plan D2; the orbit fields as 4.3) ----------------------------------

BOUNDS = [
    ("m1", 0.99, 1.0),
    ("m1", 0.0, 1.0),
    ("m1", -1.0, 1.0),
    ("m1", 1.0001e31, 1e31),
    ("m2", 0.99, 1.0),
    ("m2", 1.0001e31, 1e31),
    ("x0", -1.0001e14, 1e14),
    ("x0", 1.0001e14, 1e14),
    ("y0", -1.0001e14, 1e14),
    ("y0", 1.0001e14, 1e14),
    ("vx0", -1.0001e6, 1e6),
    ("vx0", 1.0001e6, 1e6),
    ("vy0", -1.0001e6, 1e6),
    ("vy0", 1.0001e6, 1e6),
    ("orbits", 0, 1),
    ("orbits", -3, 1),
    ("orbits", 201, 200),
    ("orbits", 10**9, 200),
]


@pytest.mark.parametrize(("field", "value", "bound"), BOUNDS)
def test_field_outside_its_bound_is_refused_naming_field_and_bound(
    client: TestClient, field: str, value: float, bound: float
) -> None:
    r = refused(client, small(**{field: value}))
    assert names_field(r, field), r.text
    assert names_number(message(r), bound, rel=1e-12), message(r)


@pytest.mark.parametrize(("value", "bound"), [(7, 8), (0, 8), (-16, 8), (20_001, 20_000)])
def test_steps_per_orbit_outside_its_bound_is_refused_naming_the_bound(
    client: TestClient, value: int, bound: int
) -> None:
    r = refused(client, small(steps_per_orbit=[16, value]))
    assert names_field(r, "steps_per_orbit"), r.text
    assert names_number(message(r), bound, rel=1e-12), message(r)


def test_values_at_their_bounds_are_accepted(client: TestClient) -> None:
    # 8 and 20,000 steps per orbit, 1 orbit, one method (20,008 steps); and 200 orbits at 8 steps
    for body in (
        small(orbits=1, steps_per_orbit=[8, 20_000], methods=["velocity_verlet"]),
        small(orbits=200, steps_per_orbit=[8], methods=["velocity_verlet"]),
    ):
        r = client.post(URL, json=body)
        assert r.status_code == 200, r.text
        strict(r.text)


# --- 1. domain refusals: eccentricity (D3), unbound start --------------------------------------


@pytest.mark.parametrize("e", [0.91, 0.95, 0.98])
def test_an_eccentricity_above_0_9_is_refused_naming_the_limit(
    client: TestClient, e: float
) -> None:
    # Below 4.3's 0.99 cap, so only D3 refuses. e is set exactly by the start at periapsis.
    body = at_periapsis(M_SUN, M_EARTH, AU, e, orbits=1, steps=[1000], methods=["velocity_verlet"])
    text = message(refused(client, body))
    assert names_number(text, 0.9, rel=1e-12), text
    assert names_number(text, e, rel=1e-3), text  # the eccentricity the start has
    assert "eccentricity" in text.lower(), text


def test_an_eccentricity_of_exactly_0_9_is_accepted(client: TestClient) -> None:
    body = at_periapsis(
        M_SUN, M_EARTH, AU, 0.9, orbits=1, steps=[1000], methods=["velocity_verlet"]
    )
    r = client.post(URL, json=body)
    assert r.status_code == 200, r.text
    # kappa = (1 + e)/(1 - e) = 19 amplifies a few eps of the state: 1e-12 is ample
    assert strict(r.text)["orbit"]["e"] == pytest.approx(0.9, abs=1e-12)


@pytest.mark.parametrize("factor", [1.0001, 1.5, 10.0])
def test_an_unbound_start_is_refused_with_the_escape_speed(
    client: TestClient, factor: float
) -> None:
    # Speed `factor` times sqrt(2 mu / r): energy (factor^2 - 1) mu/r > 0, unbound for sure.
    base = small()
    mu = G * (base["m1"] + base["m2"])
    r0 = math.hypot(base["x0"], base["y0"])
    v_esc = math.sqrt(2.0 * mu / r0)
    text = message(refused(client, {**base, "vx0": 0.0, "vy0": factor * v_esc}))
    # printed to 6 significant figures (relative 5e-6): 1e-5 is that with a factor 2 margin
    assert names_number(text, v_esc, rel=1e-5), text
    assert any(w in text.lower() for w in ("escape", "bound")), text
    assert any(w in text.lower() for w in ("lower", "reduce", "slower")), text


# --- 1. step caps (plan D8) ---------------------------------------------------------------------


@pytest.mark.parametrize(
    ("orbits", "steps"),
    [
        (11, [10_000]),  # 110,000
        (6, [8, 20_000]),  # 120,000 in the largest run
        (200, [501]),  # 100,200
    ],
)
def test_a_run_over_the_per_run_cap_is_refused_with_what_to_change(
    client: TestClient, orbits: int, steps: list[int]
) -> None:
    per_run = orbits * max(steps)
    assert per_run > PER_RUN_CAP
    body = small(orbits=orbits, steps_per_orbit=steps, methods=["velocity_verlet"])
    text = message(refused(client, body))
    assert names_number(text, PER_RUN_CAP, rel=1e-12), text
    assert names_number(text, per_run, rel=1e-12), text
    assert "orbits" in text, text
    assert "steps_per_orbit" in text, text


@pytest.mark.parametrize(
    ("orbits", "steps", "methods"),
    [
        (50, [2000, 1000, 500, 501], METHODS),  # 800,200: just over
        (100, [1000, 900, 800, 700], METHODS),  # 1,360,000
        (40, [2500, 2000, 1500, 1000], ["euler", "rk4", "velocity_verlet"]),  # 840,000
    ],
)
def test_a_request_over_the_total_cap_is_refused_with_what_to_change(
    client: TestClient, orbits: int, steps: list[int], methods: list[str]
) -> None:
    total = len(methods) * orbits * sum(steps)
    assert total > TOTAL_CAP
    assert orbits * max(steps) <= PER_RUN_CAP  # only the total cap can refuse
    text = message(refused(client, small(orbits=orbits, steps_per_orbit=steps, methods=methods)))
    assert names_number(text, TOTAL_CAP, rel=1e-12), text
    assert names_number(text, total, rel=1e-12), text
    assert any(w in text.lower() for w in ("fewer", "lower", "smaller")), text


def test_refusals_leave_no_stored_run(client: TestClient) -> None:
    for body in (
        small(vy0=1e6),  # unbound
        at_periapsis(M_SUN, M_EARTH, AU, 0.95, orbits=1, steps=[100]),  # e > 0.9
        small(orbits=200, steps_per_orbit=[1000], methods=["rk4"]),  # per-run cap
        small(orbits=50, steps_per_orbit=[2000, 1000, 500, 501]),  # total cap
    ):
        refused(client, body)


def test_body_over_the_request_cap_is_refused_before_it_is_read(client: TestClient) -> None:
    over = b'{"orbits": 1, "pad": "' + b"x" * MAX_REQUEST_BYTES + b'"}'
    assert len(over) > MAX_REQUEST_BYTES
    r = client.post(URL, content=over, headers={"Content-Type": "application/json"})
    assert r.status_code == 413
    assert client.get(LOG).json() == []


# --- 2. the worst valid request -----------------------------------------------------------------

# Time: 799,800 steps at the 6-21 us per step measured in the plan (D8) is 5-17 s; 12 s was
# measured for this request on the build machine. 25 s guards against a regression, not noise.
WORST_SECONDS = 25.0
# The bound is for the server as it runs (no tracing). `pytest --cov` (CI, scripts/check.sh)
# traces every Python line and measured 28 s for the same request that takes 13 s without it,
# so coverage is paused while the request is timed; the bound itself is unchanged.


@contextlib.contextmanager
def coverage_paused() -> Iterator[None]:
    try:
        import coverage
    except ImportError:  # pragma: no cover - coverage is a dev dependency
        yield
        return
    cov = coverage.Coverage.current()
    if cov is None:
        yield
        return
    cov.stop()
    try:
        yield
    finally:
        cov.start()


# Size: 4 runs, each at most 51 orbit ends x 9 series, 200 envelope bins x 4, 200 path points x
# 2, plus 200 exact-path points x 2: about 6,000 floats of at most ~26 bytes of JSON, 160 kB,
# plus checks and notes. 2 MB is a ceiling with a wide margin.
WORST_BYTES = 2_000_000


def test_the_worst_valid_request_completes_within_a_generous_time_and_size(
    client: TestClient,
) -> None:
    preset = {p["id"]: p for p in client.get(f"{BASE}/presets").json()}["earth_sun"]["request"]
    body = {
        **{k: preset[k] for k in FLOAT_FIELDS},
        "orbits": 50,
        "steps_per_orbit": [2000, 1000, 500, 499],
        "methods": METHODS,
        "save_experiment": False,
    }
    total = 4 * 50 * (2000 + 1000 + 500 + 499)
    assert total == 799_800 <= TOTAL_CAP
    assert PER_RUN_CAP == 50 * 2000  # the per-run cap exactly
    with coverage_paused():
        start = time.perf_counter()
        r = client.post(URL, json=body)
        seconds = time.perf_counter() - start
    assert r.status_code == 200, r.text
    out = strict(r.text)
    size = len(r.content)
    print(f"\nworst valid request: {total} steps, {seconds:.3f} s, {size} bytes")
    assert len(out["runs"]) == 16
    assert sum(run["n_completed"] for run in out["runs"]) == total  # nothing stops at e = 0.0167
    assert seconds < WORST_SECONDS, seconds
    assert size < WORST_BYTES, size


# --- 3. replay (plan D10) -----------------------------------------------------------------------

REPLAY_CASES: list[dict[str, Any]] = [
    small(),
    binary(orbits=10, steps_per_orbit=[8, 64]),  # stopped runs (D7) among them
    at_periapsis(M_SUN, M_EARTH, AU, 0.7, orbits=3, steps=[100], methods=["euler", "rk4"]),
]


def rules_for(client: TestClient, payload: dict[str, Any]) -> tuple[dict[str, Any], Any]:
    run = client.post(URL, json={**payload, "save_experiment": True})
    assert run.status_code == 200, run.text
    record = client.get(f"{LOG}/{run.json()['metadata']['run_id']}").json()
    entry = get_entry(MODEL_ID)
    assert entry is not None
    return record, entry.tolerances(record["inputs"], record["summary"])


@pytest.mark.parametrize("payload", REPLAY_CASES)
def test_a_saved_run_replays_identical_or_within_tolerance(
    client: TestClient, payload: dict[str, Any]
) -> None:
    record, _ = rules_for(client, payload)
    r = client.post(replay_url(record["run_id"]), json={})
    assert r.status_code == 200, r.text
    assert r.json()["verdict"] in {"identical", "within_tolerance"}, r.json()


def _with(summary: dict[str, Any], path: str, value: Any) -> dict[str, Any]:
    """A deep copy of ``summary`` with the dotted ``path`` set (the run key holds no dot)."""
    out: dict[str, Any] = json.loads(json.dumps(summary))
    keys = path.split(".")
    if keys[0] == "runs" and len(keys) == 3:
        out["runs"][keys[1]][keys[2]] = value
    else:
        out[path] = value
    return out


def _without(summary: dict[str, Any], path: str) -> dict[str, Any]:
    out: dict[str, Any] = json.loads(json.dumps(summary))
    keys = path.split(".")
    if keys[0] == "runs" and len(keys) == 3:
        del out["runs"][keys[1]][keys[2]]
    elif keys[0] == "runs" and len(keys) == 2:
        del out["runs"][keys[1]]
    else:
        del out[path]
    return out


def _key(summary: dict[str, Any]) -> str:
    return str(sorted(summary["runs"])[0])


def _replay(client: TestClient, record: dict[str, Any], summary: dict[str, Any]) -> Any:
    run_id = store_variant(client, record, summary=summary, output_digest="0" * 64)
    r = client.post(replay_url(run_id), json={})
    assert r.status_code == 200, r.text
    return r.json()


def test_a_change_of_a_tenth_of_each_floor_is_within_tolerance(client: TestClient) -> None:
    record, rules = rules_for(client, small())
    for field, value in flat(record["summary"]).items():
        if isinstance(value, bool) or not isinstance(value, float):
            continue  # counts and the stop reason are exact
        floor = rule(rules, field).absolute
        if floor == 0.0:
            floor = rule(rules, field).relative * abs(value)
        changed = _with(record["summary"], field, value + 0.1 * floor)
        assert _replay(client, record, changed)["verdict"] == "within_tolerance", field


def test_a_small_change_in_e_is_within_tolerance_and_a_large_one_differs(
    client: TestClient,
) -> None:
    record, _ = rules_for(client, small())
    e = record["summary"]["e"]
    near = _replay(client, record, _with(record["summary"], "e", e + 1e-11))
    far = _replay(client, record, _with(record["summary"], "e", e + 1e-6))
    assert near["verdict"] == "within_tolerance"
    assert far["verdict"] == "differs"


TAMPERS: list[tuple[str, Callable[[dict[str, Any]], dict[str, Any]]]] = [
    ("e_1e-6", lambda s: _with(s, "e", s["e"] + 1e-6)),
    ("period_1e-6", lambda s: _with(s, "period", s["period"] * (1 + 1e-6))),
    (
        "n_completed_plus_one",
        lambda s: _with(s, f"runs.{_key(s)}.n_completed", s["runs"][_key(s)]["n_completed"] + 1),
    ),
    (
        "orbits_completed_minus_one",
        lambda s: _with(
            s, f"runs.{_key(s)}.orbits_completed", s["runs"][_key(s)]["orbits_completed"] - 1
        ),
    ),
    ("stop_reason_escape", lambda s: _with(s, f"runs.{_key(s)}.stop_reason", "escape")),
    ("stop_reason_number", lambda s: _with(s, f"runs.{_key(s)}.stop_reason", 5)),
    (
        "max_position_1e-6_of_a",
        lambda s: _with(
            s,
            f"runs.{_key(s)}.max_position_error",
            s["runs"][_key(s)]["max_position_error"] + 1e-6 * AU,
        ),
    ),
    (
        "max_energy_plus_1e-6",
        lambda s: _with(
            s,
            f"runs.{_key(s)}.max_abs_energy_error",
            s["runs"][_key(s)]["max_abs_energy_error"] + 1e-6,
        ),
    ),
    ("n_completed_text", lambda s: _with(s, f"runs.{_key(s)}.n_completed", "many")),
    ("n_completed_null", lambda s: _with(s, f"runs.{_key(s)}.n_completed", None)),
    ("max_lrl_list", lambda s: _with(s, f"runs.{_key(s)}.max_lrl_error", [1.0])),
    ("max_lrl_object", lambda s: _with(s, f"runs.{_key(s)}.max_lrl_error", {"v": 1.0})),
    ("e_text", lambda s: _with(s, "e", "0.0167")),
    ("period_null", lambda s: _with(s, "period", None)),
    ("missing_e", lambda s: _without(s, "e")),
    ("missing_period", lambda s: _without(s, "period")),
    ("missing_runs", lambda s: _without(s, "runs")),
    ("missing_one_run", lambda s: _without(s, f"runs.{_key(s)}")),
    ("missing_run_field", lambda s: _without(s, f"runs.{_key(s)}.max_position_error")),
    ("runs_list", lambda s: _with(s, "runs", [1, 2])),
    ("runs_text", lambda s: _with(s, "runs", "runs")),
    ("runs_empty", lambda s: _with(s, "runs", {})),
    ("run_entry_not_a_dict", lambda s: {**s, "runs": {**s["runs"], _key(s): 3.0}}),
    ("empty", lambda s: {}),
    # Integers beyond float range: float() overflows on them (house-style security review).
    ("e_bigint", lambda s: _with(s, "e", 10**400)),
    ("period_bigint", lambda s: _with(s, "period", -(10**400))),
    ("max_position_bigint", lambda s: _with(s, f"runs.{_key(s)}.max_position_error", 10**400)),
    ("n_completed_bigint", lambda s: _with(s, f"runs.{_key(s)}.n_completed", 10**400)),
]


@pytest.mark.parametrize(("name", "change"), TAMPERS, ids=[t[0] for t in TAMPERS])
def test_changes_outside_the_rules_differ_never_a_500(
    client: TestClient, name: str, change: Callable[[dict[str, Any]], dict[str, Any]]
) -> None:
    record, _ = rules_for(client, small())
    assert _replay(client, record, change(record["summary"]))["verdict"] == "differs", name


# Summaries that cannot be stored (canonical JSON refuses non-finite floats) but that the headline
# and the tolerance rules must still survive: the registry is called on whatever it is given.
NON_STORABLE: list[tuple[str, Callable[[dict[str, Any]], dict[str, Any]]]] = [
    ("e_inf", lambda s: _with(s, "e", math.inf)),
    ("period_nan", lambda s: _with(s, "period", math.nan)),
    ("max_position_inf", lambda s: _with(s, f"runs.{_key(s)}.max_position_error", math.inf)),
    ("n_completed_minus_inf", lambda s: _with(s, f"runs.{_key(s)}.n_completed", -math.inf)),
]


def _headline_survives(summary: dict[str, Any], name: str) -> None:
    entry = get_entry(MODEL_ID)
    assert entry is not None
    try:
        direct = entry.headline(summary)
    except (KeyError, TypeError, ValueError, ArithmeticError):  # errors the log turns into a dash
        pass
    else:
        assert isinstance(direct, str), name


@pytest.mark.parametrize(
    ("name", "change"), TAMPERS + NON_STORABLE, ids=[t[0] for t in TAMPERS + NON_STORABLE]
)
def test_headline_and_rules_survive_a_tampered_summary(
    client: TestClient, name: str, change: Callable[[dict[str, Any]], dict[str, Any]]
) -> None:
    record, rules = rules_for(client, small())
    tampered = change(record["summary"])
    _headline_survives(tampered, name)
    entry = get_entry(MODEL_ID)
    assert entry is not None
    # the rules come from the inputs alone, so a tampered summary changes none of them
    again = entry.tolerances(record["inputs"], tampered)
    assert {k: (v.relative, v.absolute) for k, v in again.items()} == {
        k: (v.relative, v.absolute) for k, v in rules.items()
    }, name


@pytest.mark.parametrize(("name", "change"), TAMPERS, ids=[t[0] for t in TAMPERS])
def test_a_tampered_stored_summary_gives_no_500_in_the_log(
    client: TestClient, name: str, change: Callable[[dict[str, Any]], dict[str, Any]]
) -> None:
    record, _ = rules_for(client, small())
    run_id = store_variant(client, record, summary=change(record["summary"]))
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
        {"orbits": 0},
        {"orbits": 2.5},
        {"steps_per_orbit": [7]},
        {"steps_per_orbit": [16, 16]},
        {"methods": ["leapfrog"]},
        {"vy0": 1e6},  # unbound
        {"orbits": 200, "steps_per_orbit": [1000]},  # per-run cap
        {"orbits": 50, "steps_per_orbit": [2000, 1000, 500, 501]},  # total cap
        {"bogus": 1},  # an unknown field
    ],
)
def test_stored_inputs_that_no_longer_validate_are_422(
    client: TestClient, inputs_change: dict[str, Any]
) -> None:
    record, _ = rules_for(client, small())
    run_id = store_variant(client, record, inputs={**record["inputs"], **inputs_change})
    for path in ("replay", "outputs"):
        r = client.post(f"{LOG}/{run_id}/{path}", json={})
        assert r.status_code == 422, (path, r.text)
