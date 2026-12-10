"""Input limits of the kinetic-theory gas over HTTP (roadmap 4.5, slice 3 acceptance 1 and 2; plan
D2-D4; ARCHITECTURE decision 14): a result or a refusal, never a 500.

Every bound refuses with a strict-JSON 422 that names the field (in ``loc`` or in the message) and
the bound (compared with the plan's literal), and nothing is stored: non-finite values (sent as raw
JSON text), unknown fields, wrong types, every ``GasRequest`` bound, N = 1 and N = 201, a mass
ratio above 100, a packing fraction eta' outside [0.001, 0.4], a box under 10 diameters. The work
budget (``max_events x N``, D2) refuses at the API, before the engine runs, both at the real limit
and at an injected smaller one. A body over the request cap is refused with 413. Values at the
bounds are accepted: with a real run where it is cheap, and otherwise by the request reaching the
work budget (an injected limit of 1 unit, with the engine replaced by a function that fails), which
proves it passed every schema and model check without paying for the run.

The worst valid request (N = 200 on a dense-ish lattice, work exactly at the limit) completes; its
time and response size are printed (``pytest -s``) and bounded by ceilings: 30 s and 2 MB.

A starting lattice that does not fit (the schema's last guard, D4) cannot be reached from valid
fields: a search over N = 2..200, box widths 20..120 radii and eta' from 0.3 to 0.4 found none,
because eta' <= 0.4 leaves every lattice at least 0.8 R of gap. So there is no HTTP test for it.
"""

from __future__ import annotations

import copy
import json
import math
import re
import time
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.physics.kinetic import gas_model
from simforge.physics.kinetic.gas_model import WORK_LIMIT_GAS
from simforge.physics.kinetic.gas_schemas import GasRequest
from simforge.quant.profiling.limits import MAX_REQUEST_BYTES
from tests.api.test_multiplier_limits import message, numbers_in

URL = "/api/v1/physics/kinetic/gas/simulate"
LOG = "/api/v1/experiments"
U_KG = 1.66053906660e-27
M_ARGON = 39.948 * U_KG
R = 1.88e-10
NON_FINITE = ["NaN", "Infinity", "-Infinity"]
WORST_SECONDS = 30.0  # plan D2 aims for 10 s on the CI machine; 30 s leaves a factor of three
WORST_BYTES = 2_000_000  # the plan's acceptance: "the size is under 2 MB"


def valid(
    counts: tuple[int, ...] = (10,),
    masses: tuple[float, ...] = (M_ARGON,),
    radius: float = R,
    box: float = 40.0,
    **changes: Any,
) -> dict[str, Any]:
    """A valid request: ``counts`` discs in a square box of ``box`` radii, 10,000 events.

    With 10 discs and a 40 R box eta' = 10 pi / 38^2 = 0.0218.
    """
    return {
        "species": [{"count": c, "mass": m} for c, m in zip(counts, masses, strict=True)],
        "radius": radius,
        "box_width": box * radius,
        "box_height": box * radius,
        "temperature": 300.0,
        "start": "maxwell_boltzmann",
        "seed": 3,
        "max_events": 10_000,
        **changes,
    }


def per_event(n: int, eta: float) -> float:
    """The work model written out (gas_model's comment): 20 + N (1 + q), q = r/(1 + r),
    r = 1.3 sqrt(N eta')."""
    r = 1.3 * math.sqrt(n * eta)
    return 20 + n * (1 + r / (1 + r))


def eta_of(body: dict[str, Any]) -> float:
    n = sum(s["count"] for s in body["species"])
    rad = body["radius"]
    return n * math.pi * rad**2 / ((body["box_width"] - 2 * rad) * (body["box_height"] - 2 * rad))


def cost_of(body: dict[str, Any]) -> int:
    n = sum(s["count"] for s in body["species"])
    return math.ceil(body["max_events"] * per_event(n, eta_of(body)))


def box_for(n: int, eta: float, radius: float = R) -> float:
    """Side of the square box with packing fraction eta' (hand-worked from eta' = N pi R^2/A')."""
    return 2.0 * radius + radius * math.sqrt(n * math.pi / eta)


def at_eta(n: int, eta: float) -> dict[str, Any]:
    side = box_for(n, eta)
    return valid(counts=(n,), box_width=side, box_height=side)


def post_text(client: TestClient, text: str) -> Any:
    return client.post(URL, content=text, headers={"Content-Type": "application/json"})


def refused(client: TestClient, body: dict[str, Any] | str) -> Any:
    """POST with saving on; assert a strict-JSON 422 and an empty log; return the response."""
    if isinstance(body, str):
        r = post_text(client, body)
    else:
        r = client.post(URL, json={"save_experiment": True, **body})
    assert r.status_code == 422, r.text
    json.loads(r.text, parse_constant=lambda c: pytest.fail(f"non-finite literal {c}"))
    assert client.get(LOG).json() == [], "a refused run was stored"
    return r


def names_field(r: Any, field: str) -> bool:
    detail = r.json()["detail"]
    if isinstance(detail, str):
        return field in detail
    return any(field in (str(x) for x in d.get("loc", ())) or field in d["msg"] for d in detail)


def names_number(msg: str, target: float, rel: float = 1e-12) -> bool:
    """``msg`` writes ``target`` (thousands separators allowed), sign ignored."""
    plain = re.sub(r"(?<=\d),(?=\d{3})", "", msg)
    return any(math.isclose(abs(x), abs(target), rel_tol=rel) for x in numbers_in(plain))


def words_in(r: Any, *words: str) -> bool:
    """The message mentions at least one of ``words`` (a useful message says what to change)."""
    msg = message(r).lower()
    return any(w in msg for w in words)


def finite_body(r: Any) -> Any:
    assert r.status_code == 200, r.text
    return json.loads(r.text, parse_constant=lambda c: pytest.fail(f"non-finite {c}"))


def accepted(client: TestClient, body: dict[str, Any]) -> Any:
    return finite_body(client.post(URL, json={"save_experiment": False, **body}))


def raw_text(body: dict[str, Any], path: tuple[Any, ...], literal: str) -> str:
    """The body as JSON text with the value at ``path`` replaced by a raw literal (NaN, ...)."""
    b = copy.deepcopy(body)
    node = b
    for key in path[:-1]:
        node = node[key]
    node[path[-1]] = "@@literal@@"
    return json.dumps(b).replace('"@@literal@@"', literal)


# --- non-finite numbers, unknown fields, wrong types ----------------------------------------------


@pytest.mark.parametrize("field", ["radius", "box_width", "box_height", "temperature"])
@pytest.mark.parametrize("literal", NON_FINITE)
def test_non_finite_run_value_is_refused_and_named(
    client: TestClient, field: str, literal: str
) -> None:
    assert names_field(refused(client, raw_text(valid(), (field,), literal)), field)


@pytest.mark.parametrize("field", ["seed", "max_events"])
@pytest.mark.parametrize("literal", NON_FINITE)
def test_non_finite_integer_is_refused_and_named(
    client: TestClient, field: str, literal: str
) -> None:
    assert names_field(refused(client, raw_text(valid(), (field,), literal)), field)


@pytest.mark.parametrize("field", ["mass", "count"])
@pytest.mark.parametrize("literal", NON_FINITE)
def test_non_finite_species_value_is_refused_and_named(
    client: TestClient, field: str, literal: str
) -> None:
    text = raw_text(valid(counts=(5, 5), masses=(M_ARGON, M_ARGON)), ("species", 1, field), literal)
    assert names_field(refused(client, text), field)


@pytest.mark.parametrize(
    ("body", "field"),
    [
        ({"unknown": 1}, "unknown"),
        ({"pad": "x"}, "pad"),
        ({"species": [{"count": 5, "mass": M_ARGON, "colour": "red"}]}, "colour"),
        ({"species": "argon"}, "species"),
        ({"species": {"count": 5, "mass": M_ARGON}}, "species"),
        ({"species": [1.0, 2.0]}, "species"),
        ({"species": None}, "species"),
        ({"species": [{"count": 5}]}, "mass"),  # missing fields
        ({"species": [{"mass": M_ARGON}]}, "count"),
        ({"species": [{"count": 5.5, "mass": M_ARGON}]}, "count"),
        ({"species": [{"count": "5", "mass": M_ARGON}]}, "count"),
        ({"species": [{"count": True, "mass": M_ARGON}]}, "count"),
        ({"species": [{"count": None, "mass": M_ARGON}]}, "count"),
        ({"species": [{"count": 5, "mass": "heavy"}]}, "mass"),
        ({"species": [{"count": 5, "mass": [M_ARGON]}]}, "mass"),
        ({"species": [{"count": 5, "mass": None}]}, "mass"),
        ({"radius": "big"}, "radius"),
        ({"radius": None}, "radius"),
        ({"box_width": "wide"}, "box_width"),
        ({"box_height": None}, "box_height"),
        ({"temperature": "hot"}, "temperature"),
        ({"temperature": None}, "temperature"),
        ({"start": "gaussian"}, "start"),
        ({"start": None}, "start"),
        ({"start": 1}, "start"),
        ({"seed": 1.5}, "seed"),
        ({"seed": "1"}, "seed"),
        ({"seed": True}, "seed"),
        ({"seed": None}, "seed"),
        ({"max_events": 10_000.5}, "max_events"),
        ({"max_events": "10000"}, "max_events"),
        ({"max_events": True}, "max_events"),
        ({"max_events": None}, "max_events"),
        ({"save_experiment": "maybe"}, "save_experiment"),
    ],
)
def test_unknown_fields_and_wrong_types_are_refused_and_named(
    client: TestClient, body: dict[str, Any], field: str
) -> None:
    assert names_field(refused(client, {**valid(), **body}), field)


def test_an_unknown_start_names_the_two_choices(client: TestClient) -> None:
    msg = message(refused(client, valid(start="gaussian")))
    assert "equal_speeds" in msg
    assert "maxwell_boltzmann" in msg


def test_a_body_that_is_not_json_or_not_an_object_is_refused(client: TestClient) -> None:
    for text in ["", "{", "[]", "null", '"gas"', "42"]:
        r = post_text(client, text)
        assert r.status_code == 422, (text, r.text)
    assert client.get(LOG).json() == []


# --- every bound of GasRequest: outside is refused naming the bound -------------------------------

# (field named in the message, a request that is one step outside, the bound it must name)
OUTSIDE: list[tuple[str, dict[str, Any], float]] = [
    ("count", valid(counts=(0,)), 1),
    ("count", valid(counts=(201,)), 200),
    ("mass", valid(masses=(9.9e-28,)), 1e-27),
    ("mass", valid(masses=(1.1e-20,)), 1e-20),
    ("radius", valid(radius=9.9e-12), 1e-11),
    ("radius", valid(radius=1.1e-8), 1e-8),
    ("box_width", valid(box_width=9.9e-11), 1e-10),
    ("box_width", valid(box_width=1.1e-5), 1e-5),
    ("box_height", valid(box_height=9.9e-11), 1e-10),
    ("box_height", valid(box_height=1.1e-5), 1e-5),
    ("temperature", valid(temperature=0.99), 1.0),
    ("temperature", valid(temperature=100_001.0), 1e5),
    ("seed", valid(seed=-1), 0),
    ("seed", valid(seed=2**32), 2**32 - 1),
    ("max_events", valid(max_events=9_999), 10_000),
    ("max_events", valid(max_events=500_001), 500_000),
    ("species", {**valid(), "species": []}, 1),
    (
        "species",
        {**valid(), "species": [{"count": 3, "mass": M_ARGON}] * 3},
        2,
    ),
]


@pytest.mark.parametrize(
    ("field", "body", "bound"),
    OUTSIDE,
    ids=[f"{f}-{i}" for i, (f, _, _) in enumerate(OUTSIDE)],
)
def test_a_value_outside_its_bound_is_refused_naming_the_field_and_the_bound(
    client: TestClient, field: str, body: dict[str, Any], bound: float
) -> None:
    r = refused(client, body)
    assert names_field(r, field), r.text
    assert names_number(message(r), bound), message(r)


# At the bound: a real run where it is cheap (finite numbers, checks G1-G3 pass), because the
# extremes of mass, temperature and radius are where overflow or underflow would show.
AT_BOUND: list[tuple[str, dict[str, Any]]] = [
    ("mass_min", valid(masses=(1e-27,))),
    ("mass_max", valid(masses=(1e-20,))),
    ("radius_min", valid(radius=1e-11)),
    ("radius_max", valid(radius=1e-8)),
    ("temperature_min", valid(temperature=1.0)),
    ("temperature_max", valid(temperature=1e5)),
    ("seed_min", valid(seed=0)),
    ("seed_max", valid(seed=2**32 - 1)),
    ("max_events_min", valid(max_events=10_000)),
    ("count_min_n2", valid(counts=(2,))),
    ("two_species_n2", valid(counts=(1, 1), masses=(M_ARGON, M_ARGON))),
]


@pytest.mark.parametrize(("name", "body"), AT_BOUND, ids=[a for a, _ in AT_BOUND])
def test_values_at_their_bounds_are_accepted_with_finite_outputs(
    client: TestClient, name: str, body: dict[str, Any]
) -> None:
    out = accepted(client, body)
    assert out["events"] == body["max_events"], name
    for cid in ("G1", "G2", "G3"):
        (c,) = [c for c in out["checks"] if c["id"] == cid]
        assert c["passed"] is True, (name, c)


def forbidden(*args: Any, **kwargs: Any) -> Any:
    raise AssertionError("the engine ran although the budget should have refused the run")


@pytest.fixture
def budget_probe(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> Any:
    """A function that proves a request passes every schema and model check without running it.

    The work limit is set to 1 and the engine to a function that fails: a request that is valid
    reaches the budget and is refused there, naming its cost; one that is not is refused earlier.
    """
    monkeypatch.setattr(gas_model, "WORK_LIMIT_GAS", 1)
    monkeypatch.setattr(gas_model, "GasEngine", forbidden)

    def probe(body: dict[str, Any]) -> None:
        r = client.post(URL, json={"save_experiment": False, **body})
        assert r.status_code == 422, r.text
        msg = message(r)
        assert "work" in msg.lower(), msg  # the budget's message, not a validation one
        assert names_number(msg, cost_of({"max_events": 10_000, **body}), rel=1e-9), msg

    return probe


def test_the_largest_and_smallest_values_reach_the_budget(budget_probe: Any) -> None:
    # The values that a real run would be too slow for, or that need a different box.
    budget_probe(valid(max_events=500_000))
    budget_probe(valid(counts=(200,), box=50.0))  # N = 200 in one species
    budget_probe(valid(counts=(100, 100), masses=(M_ARGON, M_ARGON), box=50.0))
    budget_probe(valid(counts=(200,), radius=1e-8, box=50.0))
    # a box near the largest that still has eta' >= 0.001 (N = 200, R = 1e-8): 7.5e-6 m. (A box of
    # the 1e-5 m bound itself would need eta' = 6.3e-4 for N = 200, R = 1e-8: it is refused, so
    # the bound is not reachable by a valid request; that is a property of the bounds together.)
    budget_probe(valid(counts=(200,), radius=1e-8, box_width=7.5e-6, box_height=7.5e-6))


# --- N, the mass ratio, eta', the box (the model's own refusals) ----------------------------------


def test_a_single_disc_is_refused_naming_the_lower_bound(client: TestClient) -> None:
    r = refused(client, valid(counts=(1,)))
    msg = message(r)
    assert names_number(msg, 2), msg
    assert names_number(msg, 200), msg
    assert words_in(r, "count", "disc"), msg


@pytest.mark.parametrize(
    "counts",
    [(101, 100), (150, 51), (200, 1), (200, 200)],
    ids=lambda c: f"N={sum(c)}",
)
def test_more_than_200_discs_in_all_is_refused_naming_the_bound(
    client: TestClient, counts: tuple[int, ...]
) -> None:
    r = refused(client, valid(counts=counts, masses=(M_ARGON, M_ARGON), box=60.0))
    msg = message(r)
    assert names_number(msg, sum(counts)), msg  # the total it found
    assert names_number(msg, 200), msg  # the bound
    assert words_in(r, "count", "disc"), msg  # what to change


def test_a_mass_ratio_above_100_is_refused_naming_the_bound(client: TestClient) -> None:
    r = refused(client, valid(counts=(5, 5), masses=(1e-26, 1.01e-24)))  # ratio 101
    msg = message(r)
    assert names_number(msg, 100), msg
    assert names_number(msg, 101, rel=1e-3), msg
    assert words_in(r, "mass"), msg


def test_the_order_of_the_masses_does_not_matter_for_the_ratio(client: TestClient) -> None:
    refused(client, valid(counts=(5, 5), masses=(1.01e-24, 1e-26)))


def test_a_mass_ratio_just_below_100_is_accepted(budget_probe: Any) -> None:
    budget_probe(valid(counts=(5, 5), masses=(1e-26, 0.999e-24)))
    budget_probe(valid(counts=(5, 5), masses=(0.999e-24, 1e-26)))


@pytest.mark.parametrize("eta", [0.00099, 0.0005])
def test_eta_below_the_minimum_is_refused_naming_the_value_and_the_bounds(
    client: TestClient, eta: float
) -> None:
    r = refused(client, at_eta(10, eta))
    msg = message(r)
    assert names_number(msg, eta, rel=1e-3), msg  # eta' as found, to 4 significant figures
    assert names_number(msg, 0.001), msg
    assert names_number(msg, 0.4), msg
    assert words_in(r, "box", "radius", "count"), msg  # what to change


@pytest.mark.parametrize("eta", [0.404, 0.5, 0.7])
def test_eta_above_the_maximum_is_refused_naming_the_value_and_the_bounds(
    client: TestClient, eta: float
) -> None:
    r = refused(client, at_eta(100, eta))  # N = 100 keeps the box above 10 diameters
    msg = message(r)
    assert names_number(msg, eta, rel=1e-3), msg
    assert names_number(msg, 0.4), msg
    assert words_in(r, "box", "radius", "count"), msg


def test_eta_just_inside_the_bounds_is_accepted(budget_probe: Any) -> None:
    budget_probe(at_eta(10, 0.00101))
    budget_probe(at_eta(100, 0.396))
    budget_probe(at_eta(10, 0.0218))


def test_eta_uses_the_reachable_area_not_the_box_area(client: TestClient) -> None:
    # Plan D5: A' = (L - 2R)^2, smaller than L^2. With N = 100, R and a box of side
    # L = 2R + R sqrt(100 pi / 0.4) the reachable-area eta' is 0.4 (accepted), while the full
    # box-area convention would give 100 pi R^2 / L^2 = 0.35, so a request at 0.404 on the
    # reachable-area convention is refused even though the box-area value is 0.35.
    side = box_for(100, 0.404)
    assert 100 * math.pi * R**2 / side**2 < 0.4  # under the limit on the wrong convention
    r = refused(client, valid(counts=(100,), box_width=side, box_height=side))
    assert names_number(message(r), 0.404, rel=1e-3), message(r)


@pytest.mark.parametrize("side", ["box_width", "box_height"])
def test_a_box_under_10_diameters_is_refused_naming_the_side(client: TestClient, side: str) -> None:
    body: dict[str, Any] = {**valid(counts=(2,)), side: 19.0 * R}
    r = refused(client, body)
    msg = message(r)
    assert words_in(r, "width" if side == "box_width" else "height"), msg
    assert words_in(r, "diameter"), msg
    assert words_in(r, "larger", "smaller"), msg  # what to change


def test_a_box_of_just_over_10_diameters_is_accepted(budget_probe: Any) -> None:
    budget_probe(valid(counts=(2,), box_width=20.001 * R, box_height=60 * R))
    budget_probe(valid(counts=(2,), box_width=60 * R, box_height=20.001 * R))


# --- the work budget (D2): refused at the API, before the engine runs -----------------------------


@pytest.fixture
def no_work(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(gas_model, "GasEngine", forbidden)


def test_the_real_limit_refuses_an_over_limit_request_quickly_with_no_work_done(
    client: TestClient, no_work: None
) -> None:
    # The smallest N that 500,000 events take over the limit.
    n = next(
        k
        for k in range(2, 201)
        if cost_of(valid(counts=(k,), max_events=500_000, box=50.0)) > WORK_LIMIT_GAS
    )
    body = valid(counts=(n,), max_events=500_000, box=50.0)
    cost = cost_of(body)
    assert cost > WORK_LIMIT_GAS
    start = time.perf_counter()
    r = refused(client, body)
    seconds = time.perf_counter() - start
    msg = message(r)
    assert names_number(msg, cost), msg
    assert names_number(msg, WORK_LIMIT_GAS), msg
    assert "max_events" in msg, msg  # what to change
    assert seconds < 5.0, seconds  # a refusal, not a run: generous for a slow runner


def test_one_event_over_the_limit_is_refused_and_the_message_says_how_many_fit(
    client: TestClient, no_work: None
) -> None:
    # N = 200 in a 50 R box: the cost passes the limit one event above floor(limit / per event).
    fit = math.floor(WORK_LIMIT_GAS / per_event(200, eta_of(valid(counts=(200,), box=50.0))))
    assert 10_000 <= fit < 500_000
    body = valid(counts=(200,), max_events=fit + 1, box=50.0)
    msg = message(refused(client, body))
    assert names_number(msg, cost_of(body), rel=1e-9), msg
    assert names_number(msg, fit), msg  # the largest max_events that fits


def test_the_largest_event_count_that_fits_is_within_the_budget() -> None:
    base = valid(counts=(200,), box=50.0)
    fit = math.floor(WORK_LIMIT_GAS / per_event(200, eta_of(base)))
    request = GasRequest.model_validate({**base, "max_events": fit})
    assert gas_model.work_cost(request) == cost_of({**base, "max_events": fit}) <= WORK_LIMIT_GAS


def test_an_injected_smaller_limit_refuses_before_the_engine_runs(
    client: TestClient, monkeypatch: pytest.MonkeyPatch, no_work: None
) -> None:
    body = valid()  # N = 10, 10,000 events
    cost = cost_of(body)
    monkeypatch.setattr(gas_model, "WORK_LIMIT_GAS", cost - 1)  # one unit short
    r = refused(client, body)
    msg = message(r)
    assert names_number(msg, cost), msg  # the cost asked
    assert names_number(msg, cost - 1), msg  # the limit
    assert "max_events" in msg, msg


def test_a_request_exactly_at_the_injected_limit_is_accepted(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(gas_model, "WORK_LIMIT_GAS", cost_of(valid()))
    out = accepted(client, valid())
    assert out["events"] == 10_000


# --- the worst valid request (D2, acceptance 2) ---------------------------------------------------


def worst_request() -> dict[str, Any]:
    """N = 200 argon-like discs at the densest packing (eta' = 0.4, the largest cost per event),
    with as many events as the limit allows."""
    side = box_for(200, 0.4)
    return valid(
        counts=(200,),
        box_width=side,
        box_height=side,
        max_events=math.floor(WORK_LIMIT_GAS / per_event(200, 0.4)),
        save_experiment=False,
    )


# no_cover: wall-clock test; coverage tracing roughly doubles pure-Python time, so the time limit
# is checked on untraced code, as the server runs it. The limit itself is unchanged.
@pytest.mark.no_cover
def test_the_worst_valid_request_completes_within_the_time_and_size_ceilings(
    client: TestClient,
) -> None:
    body = worst_request()
    assert cost_of(body) <= WORK_LIMIT_GAS < cost_of({**body, "max_events": body["max_events"] + 1})
    assert 10_000 <= body["max_events"] <= 500_000
    start = time.perf_counter()
    r = client.post(URL, json=body)
    seconds = time.perf_counter() - start
    out = finite_body(r)
    size = len(r.content)
    print(f"\nworst valid request: {seconds:.2f} s, {size} bytes ({size / 1e6:.2f} MB)")
    assert out["n"] == 200
    assert out["events"] == body["max_events"]
    assert out["eta"] == pytest.approx(0.4, rel=1e-9)
    assert [c["passed"] for c in out["checks"] if c["id"] in ("G1", "G2", "G3")] == [True] * 3
    assert 2 <= len(out["frames"]["t"]) <= 101
    assert all(len(xs) == 200 for xs in out["frames"]["x"])
    assert all(len(ys) == 200 for ys in out["frames"]["y"])
    assert len(out["histograms"]) == 1
    assert seconds < WORST_SECONDS, seconds
    assert size < WORST_BYTES, size


# --- request size (ARCHITECTURE decision 14) ------------------------------------------------------


def test_body_over_the_request_cap_is_refused_before_it_is_read(client: TestClient) -> None:
    over = b'{"max_events": 10000, "pad": "' + b"x" * MAX_REQUEST_BYTES + b'"}'
    assert len(over) > MAX_REQUEST_BYTES
    r = client.post(URL, content=over, headers={"Content-Type": "application/json"})
    assert r.status_code == 413
    assert client.get(LOG).json() == []
