"""Seam 3: discs in a box over HTTP (roadmap 4.2, slice 2; plan D3, D7-D10).

Expected numbers are independent of the code under test: closed forms worked from the inputs
(the 90-degree outcome of an equal-mass elastic off-centre hit, the wall reflection of the 30-degree
bounce, Σ m r x v of a single disc, KE and momentum of the start) and invariants read off the
response. Replay rules are plan D9's, bounded here from the stored inputs.

Interface under test (routes under ``/api/v1/physics/collisions/discs``):

* ``POST .../simulate`` takes ``DiscsRequest`` and returns ``DiscsResponse``;
* ``GET .../info`` returns ``MODEL_INFO`` (id ``physics.collisions.discs``);
* ``GET .../presets`` lists ``{id, note, request}`` for the 7 preset ids;
* the registry entry: stored inputs are the request without ``save_experiment``; ``rebuild``;
  ``tolerances`` with exactly one rule per flattened summary field (D9): the counts,
  ``stopped_reason`` and ``collapse_flag`` exact, every value relative 1e-9 with an absolute
  floor of 1e-9 times the run's scale; ``headline`` never raises anything but a shape error
  (``KeyError``, ``TypeError``, ``ValueError``), which the log turns into a dash.

Limits and refusals are in ``test_collisions_discs_limits.py``.
"""

from __future__ import annotations

import fnmatch
import json
import math
from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.api.registry import get_entry
from simforge.physics.collisions.discs_schemas import DiscsRequest
from tests.api.test_replay import flat, replay_url, store_variant
from tests.approx import rel_approx

BASE = "/api/v1/physics/collisions/discs"
URL = f"{BASE}/simulate"
LOG = "/api/v1/experiments"
MODEL_ID = "physics.collisions.discs"
EPS = 2.0**-52  # machine epsilon of float64 (the plan's epsilon)
U = 2.0**-53  # unit roundoff
PRESET_IDS = {
    "ninety_degrees",
    "head_on",
    "wall_bounce",
    "inelastic_pair",
    "wall_jam",
    "break",
    "box_of_eight",
}
INPUT_FIELDS = {
    "discs",
    "box_width",
    "box_height",
    "restitution",
    "wall_restitution",
    "duration",
    "max_events",
    "n_samples",
    "jam_rule",
}
SUMMARY_FIELDS = {
    "events_total",
    "wall_events",
    "jam_events",
    "simultaneous_events",
    "stopped_reason",
    "t_end",
    "v_end",
    "p_end",
    "ke_end",
    "wall_impulse_total",
    "dke_total",
    "collapse_flag",
}
EXACT_FIELDS = {
    "events_total",
    "wall_events",
    "jam_events",
    "simultaneous_events",
    "stopped_reason",
    "collapse_flag",
}
CHECK_IDS = {"CD-C1", "CD-C2", "CD-C3", "CD-C4", "CD-C5"}


def strict(text: str) -> Any:
    return json.loads(text, parse_constant=lambda c: pytest.fail(f"non-finite literal {c}"))


def post(client: TestClient, payload: dict[str, Any]) -> Any:
    r = client.post(URL, json=payload)
    assert r.status_code == 200, r.text
    return strict(r.text)


def disc(
    mass: float, radius: float, x0: float, y0: float, vx0: float, vy0: float
) -> dict[str, float]:
    return {"mass": mass, "radius": radius, "x0": x0, "y0": y0, "vx0": vx0, "vy0": vy0}


def all_checks_pass(out: Any) -> None:
    assert {c["id"] for c in out["checks"]} == CHECK_IDS
    assert [c["id"] for c in out["checks"] if not c["passed"]] == []


def presets(client: TestClient) -> dict[str, Any]:
    r = client.get(f"{BASE}/presets")
    assert r.status_code == 200, r.text
    return {p["id"]: p for p in strict(r.text)}


# --- the default run: complete and labelled -----------------------------------------------------


def test_default_run_is_complete_and_labelled(client: TestClient) -> None:
    out = post(client, {})
    assert out["model"]["id"] == MODEL_ID
    assert out["units"]["position"] == "m"
    assert out["assumptions"], "a run lists its assumptions"
    all_checks_pass(out)
    assert out["metadata"]["run_id"]
    n = len(out["discs"])
    assert len(out["v_end"]) == n
    assert len(out["samples"]["x"]) == n
    assert len(out["samples"]["y"]) == n
    assert len(out["samples"]["vx"]) == n
    assert out["events_total"] >= len(out["events"])
    for k in ("kind", "i", "j", "impulse", "dke", "v_after", "momentum", "simultaneous"):
        assert all(k in ev for ev in out["events"]), k


def test_start_values_against_closed_forms(client: TestClient) -> None:
    # One disc, m = 2 kg at (1, 1) m in an 8 x 5 box (centre (4, 2.5)), v = (1, 2) m/s:
    #   P0 = m v = (2, 4);  KE0 = 1/2 m |v|^2 = 5 J;
    #   L0 = m (rx vy - ry vx) with r = (1 - 4, 1 - 2.5) = (-3, -1.5): 2 (-3*2 + 1.5*1) = -9.
    # Products of a few exactly representable numbers: exact in floating point, so 8 u is ample.
    out = post(
        client,
        {
            "discs": [disc(2.0, 0.5, 1.0, 1.0, 1.0, 2.0)],
            "box_width": 8.0,
            "box_height": 5.0,
            "duration": 0.1,  # no wall is reached
            "save_experiment": False,
        },
    )
    assert out["p0"] == rel_approx([2.0, 4.0], 8 * U)
    assert out["ke0"] == rel_approx(5.0, 8 * U)
    assert out["angular_momentum0"] == rel_approx(-9.0, 8 * U)
    assert out["events_total"] == 0
    assert out["stopped_reason"] == "duration"
    assert out["v_end"] == [[1.0, 2.0]]


# --- physics through the API --------------------------------------------------------------------


def test_ninety_degrees_preset_leaves_at_right_angles_at_30_and_60_degrees(
    client: TestClient,
) -> None:
    # Equal masses, elastic, target at rest, impact parameter beta = sigma/2 = 0.5 (sigma = 1 m):
    # the line of centres at contact makes sin(theta) = beta/sigma = 1/2, theta = 30 deg with the
    # incoming line (+x), n = (cos 30, -sin 30) as the target (y = 2.0) is below the cue (y = 2.5).
    # The target takes the normal part of v = (2, 0): u n with u = 2 cos 30 = sqrt(3), so
    # (3/2, -sqrt(3)/2); the cue keeps the tangential part (1/2, sqrt(3)/2). Perpendicular.
    p = presets(client)["ninety_degrees"]
    out = post(client, {**p["request"], "save_experiment": False})
    first = out["events"][0]  # the pair event, before any wall can be reached
    assert (first["kind"], first["i"], first["j"]) == ("pair", 0, 1)
    cue, target = first["v_after"]
    # Absolute bound: each component comes from about 6 correctly rounded operations on numbers
    # of size at most 2 m/s, each worth at most u*2 after propagation, so 64 eps (1e-14) is an
    # engineering margin of about 10, not a derived bound.
    tol = 64 * EPS
    assert cue == pytest.approx([0.5, math.sqrt(3) / 2], rel=0, abs=tol)
    assert target == pytest.approx([1.5, -math.sqrt(3) / 2], rel=0, abs=tol)
    dot = cue[0] * target[0] + cue[1] * target[1]
    # |v1||v2| = 1 * sqrt(3); the dot product is a sum of two products of size 3/4, so the same
    # 64 eps margin on each component gives at most 2 * 64 eps * 2 m/s of absolute error.
    assert abs(dot) <= 4 * 64 * EPS, dot
    # Elastic: KE kept, 1/2 (1)(2)^2 = 2 J, until the run ends (the discs may meet walls: elastic).
    assert out["ke_end"] == rel_approx(2.0, 1e-9)  # 1e-9: the plan's replay-level rule
    all_checks_pass(out)


def test_wall_bounce_preset_reflects_the_normal_component_at_the_right_wall(
    client: TestClient,
) -> None:
    # One disc (m = 1 kg, R = 0.5 m) at (2, 2), v = (sqrt 3, 1), in a 6 x 6 box, elastic: it meets
    # the right wall when x + R = 6 at t = (6 - 0.5 - 2)/sqrt(3) = 3.5/sqrt(3) = 2.0207 s (the
    # ceiling would be reached at t = 3.5 s, after the run ends at 3 s). The wall reverses vx:
    # impulse on the disc = m (-sqrt 3 - sqrt 3) = (-2 sqrt 3, 0), dKE = 0, v after = (-sqrt 3, 1).
    out = post(client, {**presets(client)["wall_bounce"]["request"], "save_experiment": False})
    assert out["events_total"] == 1
    (ev,) = out["events"]
    assert (ev["kind"], ev["i"], ev["j"]) == ("right", 0, None)
    # 1e-12 relative: a division and a square root, a few u (1e-16), a margin of about 1e4.
    assert ev["t"] == rel_approx(3.5 / math.sqrt(3), 1e-12)
    assert ev["impulse"][0] == rel_approx(-2 * math.sqrt(3), 1e-12)
    assert ev["impulse"][1] == pytest.approx(0.0, abs=1e-12)  # no y component at a side wall
    assert ev["dke"] == pytest.approx(0.0, abs=64 * EPS)  # elastic wall: nothing is lost
    assert ev["v_after"][0] == pytest.approx([-math.sqrt(3), 1.0], rel=0, abs=64 * EPS)
    assert out["wall_events"] == 1


def test_an_inelastic_pair_loses_exactly_half_mu_one_minus_e_squared_u_squared(
    client: TestClient,
) -> None:
    # Head-on pair on y = 2.5: m1 = 1 at x = 1, v = 2; m2 = 2 at x = 4, v = -1; e = 0.8, no walls
    # reached before the first event. Closing speed u = 3, mu = 2/3:
    # dKE = -1/2 (2/3) (1 - 0.64) 9 = -1.08 J; each disc's velocity from the reference formula
    # v1' = v1 - (1 + e) mu u / m1 = 2 - 1.8 * (2/3) * 3 = -1.6; v2' = -1 + 3.6/2 = 0.8.
    out = post(client, {**presets(client)["head_on"]["request"], "save_experiment": False})
    first = out["events"][0]
    assert first["kind"] == "pair"
    assert first["dke"] == rel_approx(-1.08, 1e-12)  # a few roundings of O(1) numbers
    assert first["v_after"][0] == pytest.approx([-1.6, 0.0], rel=0, abs=64 * EPS)
    assert first["v_after"][1] == pytest.approx([0.8, 0.0], rel=0, abs=64 * EPS)
    assert first["momentum"] == pytest.approx([0.0, 0.0], rel=0, abs=64 * EPS)  # 2 - 2 = 0 kg m/s


# --- presets ------------------------------------------------------------------------------------


def test_presets_endpoint_lists_the_seven_ids(client: TestClient) -> None:
    r = client.get(f"{BASE}/presets")
    assert r.status_code == 200, r.text
    listed = strict(r.text)
    assert len(listed) == 7
    assert {p["id"] for p in listed} == PRESET_IDS
    for p in listed:
        assert set(p) >= {"id", "note", "request"}
        assert p["note"].strip()
        DiscsRequest.model_validate({**p["request"], "save_experiment": False})  # a valid request


def test_preset_contents_match_the_plan(client: TestClient) -> None:
    p = presets(client)
    count = {k: len(v["request"]["discs"]) for k, v in p.items()}
    assert count == {
        "ninety_degrees": 2,
        "head_on": 2,
        "wall_bounce": 1,
        "wall_jam": 2,
        "inelastic_pair": 2,
        "break": 7,  # a cue disc and a triangle of 6
        "box_of_eight": 8,
    }
    assert p["head_on"]["request"]["restitution"] == 0.8
    assert p["inelastic_pair"]["request"]["restitution"] == 0.5
    assert p["ninety_degrees"].get("request", {}).get("restitution", 1.0) == 1.0
    assert "touch" in p["break"]["note"].lower()  # the note says why the gaps are there
    assert "statistic" in p["box_of_eight"]["note"].lower()  # labelled a preview


@pytest.mark.parametrize("pid", sorted(PRESET_IDS))
def test_every_preset_simulates_with_all_five_checks_passing(client: TestClient, pid: str) -> None:
    p = presets(client)[pid]
    out = post(client, {**p["request"], "save_experiment": False})
    all_checks_pass(out)
    assert out["model"]["id"] == MODEL_ID
    assert out["events_total"] >= 1, pid


# --- stored runs, replay and the registry (D9) -------------------------------------------------


def test_save_flag_is_not_hashed_and_an_unsaved_run_is_not_stored(client: TestClient) -> None:
    a = post(client, {})
    b = post(client, {"save_experiment": False})
    assert a["metadata"]["input_hash"] == b["metadata"]["input_hash"]
    assert a["events"] == b["events"]  # deterministic: bit-identical floats
    assert a["samples"] == b["samples"]
    assert client.get(f"{LOG}/{b['metadata']['run_id']}").status_code == 404
    assert client.get(f"{LOG}/{a['metadata']['run_id']}").status_code == 200
    c = post(client, {"restitution": 0.5, "save_experiment": False})
    assert c["metadata"]["input_hash"] != a["metadata"]["input_hash"]


def test_run_is_saved_with_its_inputs_and_replays_identically(client: TestClient) -> None:
    p = presets(client)["box_of_eight"]
    run = post(client, p["request"])
    record = client.get(f"{LOG}/{run['metadata']['run_id']}").json()
    assert record["model_id"] == MODEL_ID
    assert set(record["inputs"]) == INPUT_FIELDS
    assert set(flat(record["summary"])) == SUMMARY_FIELDS
    assert record["summary"]["events_total"] == run["events_total"] >= 1
    replay = client.post(replay_url(record["run_id"]), json={}).json()
    assert replay["verdict"] == "identical"
    outputs = client.post(f"{LOG}/{record['run_id']}/outputs", json={}).json()
    assert outputs["digest_match"] is True
    assert outputs["response"]["events"] == run["events"]
    assert outputs["response"]["samples"] == run["samples"]


def test_stored_inputs_rebuild_the_request(client: TestClient) -> None:
    payload = {
        "discs": [
            disc(2.0, 0.5, 1.0, 1.0, 1.5, 0.5),
            disc(1.0, 0.4, 5.0, 3.0, -0.5, 0.0),
            disc(4.0, 0.3, 3.0, 4.0, 0.0, -1.0),
        ],
        "box_width": 8.0,
        "box_height": 6.0,
        "restitution": 0.8,
        "wall_restitution": 0.6,
        "duration": 7.0,
        "max_events": 77,
        "n_samples": 33,
        "jam_rule": "none",
    }
    run = post(client, payload)
    record = client.get(f"{LOG}/{run['metadata']['run_id']}").json()
    entry = get_entry(MODEL_ID)
    assert entry is not None
    request = entry.rebuild(record["inputs"], None)
    assert request.save_experiment is False
    assert request.model_dump(exclude={"save_experiment"}) == payload


REPLAY_CASES: list[dict[str, Any]] = [
    {},  # defaults: a hit, then the walls
    {  # the ninety-degree hit
        "discs": [
            disc(1.0, 0.5, 1.0, 2.5, 2.0, 0.0),
            disc(1.0, 0.5, 4.0, 2.0, 0.0, 0.0),
        ],
        "duration": 2.5,
    },
    {  # a dissipative three-disc run ending on the event cap
        "discs": [
            disc(1.0, 0.5, 1.5, 1.5, 1.0, 0.7),
            disc(2.0, 0.4, 4.5, 2.5, -1.0, 0.3),
            disc(0.5, 0.3, 3.0, 4.0, 0.2, -1.5),
        ],
        "box_width": 7.0,
        "box_height": 6.0,
        "restitution": 0.9,
        "wall_restitution": 0.8,
        "duration": 50.0,
        "max_events": 60,
    },
    {  # eight elastic discs, 600 events
        "discs": [
            disc(1.0, 0.3, 1.5 + 1.5 * (k % 3), 1.5 + 1.5 * (k // 3), 0.9 - 0.2 * k, 0.1 * k - 0.4)
            for k in range(8)
        ],
        "box_width": 6.0,
        "box_height": 6.0,
        "duration": 100.0,
        "max_events": 600,
    },
]


def rules_for(client: TestClient, payload: dict[str, Any]) -> tuple[dict[str, Any], Any]:
    run = post(client, payload)
    record = client.get(f"{LOG}/{run['metadata']['run_id']}").json()
    entry = get_entry(MODEL_ID)
    assert entry is not None
    return record, entry.tolerances(record["inputs"], record["summary"])


def rule(rules: dict[str, Any], field: str) -> Any:
    matching = [p for p in rules if fnmatch.fnmatchcase(field, p)]
    assert len(matching) == 1, (field, matching)
    return rules[matching[0]]


def scale_bounds(inputs: dict[str, Any]) -> dict[str, tuple[float, float]]:
    """(lowest, highest) acceptable run scale per field, from the inputs alone.

    D9's floor is 1e-9 times a scale of the run. Kinetic energy never increases (e, e_w <= 1), so
    every speed is at most V = sqrt(2 KE_0 / m_min), and by Cauchy-Schwarz every sum of m |v| is at
    most sqrt(2 KE_0 sum m) <= sum(m) s_max with s_max the largest initial speed. A scale built
    from the largest velocity *component* c_max (s_max / sqrt 2 <= c_max <= s_max) is as
    acceptable as one built from the largest speed, so the lowest scales below use c_max:
    |P_0,x| <= sum m c_max, c_max itself, and KE_0 = 1/2 sum m |v|^2 <= sum m c_max^2, so
    1/2 KE_0 <= 1/2 sum m c_max^2.
    """
    d = inputs["discs"]
    m = [x["mass"] for x in d]
    comps = [max(abs(x["vx0"]), abs(x["vy0"])) for x in d]
    s_max = max(math.hypot(x["vx0"], x["vy0"]) for x in d)
    c_max = max(comps)
    px = sum(a * x["vx0"] for a, x in zip(m, d, strict=True))
    py = sum(a * x["vy0"] for a, x in zip(m, d, strict=True))
    ke0 = 0.5 * sum(a * (x["vx0"] ** 2 + x["vy0"] ** 2) for a, x in zip(m, d, strict=True))
    v_hi = math.sqrt(2 * ke0 / min(m))
    p_hi = sum(m) * s_max
    ke_hi = 0.5 * sum(m) * s_max**2
    return {
        "t_end": (0.0, inputs["duration"]),
        "v_end": (c_max, v_hi),
        "p_end": (max(abs(px), abs(py)), p_hi),
        "wall_impulse_total": (0.0, 2 * p_hi),  # |P_end - P_0| <= 2 max|P|
        "ke_end": (0.5 * ke0, ke_hi),
        "dke_total": (0.5 * ke0, ke_hi),
    }


@pytest.mark.parametrize("payload", REPLAY_CASES)
def test_every_summary_field_has_exactly_one_d9_rule_and_replays_identically(
    client: TestClient, payload: dict[str, Any]
) -> None:
    record, rules = rules_for(client, payload)
    inputs = record["inputs"]
    fields = flat(record["summary"])
    assert set(fields) == SUMMARY_FIELDS
    for field in fields:
        r = rule(rules, field)
        assert r.reason, field
        assert math.isfinite(r.relative), field
        assert math.isfinite(r.absolute), field
    for field in EXACT_FIELDS:
        assert (rule(rules, field).relative, rule(rules, field).absolute) == (0.0, 0.0), field
    for field, (low, high) in scale_bounds(inputs).items():
        r = rule(rules, field)
        assert r.relative == 1e-9, field
        # The floor is 1e-9 times a scale of the run; the scale lies between the part of the run
        # we can name and the bound above it (4 u / 8 u: a product of a few terms in float).
        assert r.absolute > 0.0, field
        assert 1e-9 * low * (1 - 4 * U) <= r.absolute <= 1e-9 * high * (1 + 8 * U), (
            field,
            r.absolute,
            low,
            high,
        )
    replay = client.post(replay_url(record["run_id"]), json={}).json()
    assert replay["verdict"] == "identical"


def test_the_rules_are_rebuilt_from_inputs_not_from_the_stored_summary(
    client: TestClient,
) -> None:
    record, rules = rules_for(client, {})
    entry = get_entry(MODEL_ID)
    assert entry is not None
    tampered = entry.tolerances(record["inputs"], {"ke_end": 1e30, "v_end": [[1e30, 1e30]]})
    for field in ("t_end", "v_end", "p_end", "ke_end", "dke_total", "wall_impulse_total"):
        assert (rule(tampered, field).relative, rule(tampered, field).absolute) == (
            rule(rules, field).relative,
            rule(rules, field).absolute,
        ), field


def _set(summary: dict[str, Any], path: str, value: Any) -> dict[str, Any]:
    out: dict[str, Any] = json.loads(json.dumps(summary))
    out[path] = value
    return out


def test_a_tiny_change_in_a_value_is_within_tolerance(client: TestClient) -> None:
    record, _ = rules_for(client, {})
    s = record["summary"]
    # 1e-12 relative is far below the plan's 1e-9 relative rule.
    changed = _set(s, "ke_end", s["ke_end"] * (1 + 1e-12))
    run_id = store_variant(client, record, summary=changed, output_digest="0" * 64)
    replay = client.post(replay_url(run_id), json={}).json()
    assert replay["verdict"] == "within_tolerance"
    assert replay["largest_difference"]["field"] == "ke_end"


# Changes a replay must call "differs": outside D9's rules, or not a summary at all. A 500 is a bug.
TAMPERS: list[tuple[str, Callable[[dict[str, Any]], dict[str, Any]]]] = [
    ("events_total", lambda s: _set(s, "events_total", s["events_total"] + 1)),
    ("wall_events", lambda s: _set(s, "wall_events", s["wall_events"] + 1)),
    ("simultaneous", lambda s: _set(s, "simultaneous_events", s["simultaneous_events"] + 1)),
    ("stopped_reason", lambda s: _set(s, "stopped_reason", "event_cap")),
    ("collapse_flag", lambda s: _set(s, "collapse_flag", not s["collapse_flag"])),
    ("t_end", lambda s: _set(s, "t_end", s["t_end"] + 1e-3)),
    ("v_end", lambda s: _set(s, "v_end", [[s["v_end"][0][0] + 1e-3, s["v_end"][0][1]]])),
    ("p_end", lambda s: _set(s, "p_end", [s["p_end"][0] + 1e-3, s["p_end"][1]])),
    ("ke_end_1e-6", lambda s: _set(s, "ke_end", s["ke_end"] * (1 + 1e-6))),
    ("dke_total", lambda s: _set(s, "dke_total", s["dke_total"] + 1e-3)),
    (
        "wall_impulse",
        lambda s: _set(
            s, "wall_impulse_total", [s["wall_impulse_total"][0] + 1e-3, s["wall_impulse_total"][1]]
        ),
    ),
    ("ke_null", lambda s: _set(s, "ke_end", None)),
    ("ke_text", lambda s: _set(s, "ke_end", "lots")),
    ("v_end_text", lambda s: _set(s, "v_end", "fast")),
    ("v_end_short", lambda s: _set(s, "v_end", [])),
    ("v_end_ragged", lambda s: _set(s, "v_end", [[1.0], [2.0, 3.0, 4.0]])),
    ("p_end_null", lambda s: _set(s, "p_end", None)),
    ("p_end_short", lambda s: _set(s, "p_end", [1.0])),
    ("reason_number", lambda s: _set(s, "stopped_reason", 7)),
    ("missing_v_end", lambda s: {k: v for k, v in s.items() if k != "v_end"}),
    ("missing_ke_end", lambda s: {k: v for k, v in s.items() if k != "ke_end"}),
    ("empty", lambda s: {}),
    # Integers beyond float range (security review): float() overflows on them.
    ("ke_end_bigint", lambda s: _set(s, "ke_end", 10**400)),
    ("v_end_bigint", lambda s: _set(s, "v_end", [[10**400, 0], [0, 0]])),
]


@pytest.mark.parametrize(("name", "change"), TAMPERS, ids=[t[0] for t in TAMPERS])
def test_changes_outside_d9_are_differs_never_a_500(
    client: TestClient, name: str, change: Callable[[dict[str, Any]], dict[str, Any]]
) -> None:
    record, _ = rules_for(client, {})
    run_id = store_variant(
        client, record, summary=change(record["summary"]), output_digest="0" * 64
    )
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
        {"restitution": 0.0},  # below the 0.01 floor
        {"restitution": 1.5},
        {"max_events": 0},
        {"max_events": 20_001},
        {"box_width": 0.5},  # smaller than a disc
        {"discs": [disc(1.0, 0.5, 1.0, 2.5, 1.0, 0.0), disc(1.0, 0.5, 1.5, 2.5, 0.0, 0.0)]},
        {"discs": [disc(1.0, 0.5, 0.5, 2.5, 1.0, 0.0)]},  # touching the left wall
        {"discs": []},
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


def test_headline_is_a_non_empty_line(client: TestClient) -> None:
    entry = get_entry(MODEL_ID)
    assert entry is not None
    run = post(client, {})
    record = client.get(f"{LOG}/{run['metadata']['run_id']}").json()
    headline = entry.headline(record["summary"])
    assert isinstance(headline, str)
    assert headline.strip()
    assert "\n" not in headline


def test_info_endpoint(client: TestClient) -> None:
    r = client.get(f"{BASE}/info")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["id"] == MODEL_ID
    assert body["version"]
    assert body["name"]


# --- the resting-contact rule (v1.1.0) --------------------------------------------------------


def test_the_jam_preset_settles_with_one_jam_and_collides_on_without_the_rule(
    client: TestClient,
) -> None:
    request = presets(client)["wall_jam"]["request"]
    on = post(client, request)
    assert on["jam_rule"] == "resting_contact"  # the default
    assert on["jam_events"] == len(on["jams"]) == 1
    jam = on["jams"][0]
    row = on["events"][jam["event"]]
    assert row["kind"] == "jam"
    assert row["j"] is None
    assert {(c["kind"], c["i"], c["j"]) for c in jam["contacts"]} == {
        ("left", 0, None),
        ("pair", 0, 1),
    }
    # The walls' impulse in the table is the wall contact's push, away from the left wall.
    push = next(c["push"] for c in jam["contacts"] if c["kind"] == "left")
    assert push > 0
    assert row["impulse"] == [push, 0.0]
    assert any("resting-contact rule" in n for n in on["notes"])

    off = post(client, {**request, "jam_rule": "none"})
    assert off["jam_events"] == 0
    assert off["jams"] == []
    assert off["events_total"] > 2 * on["events_total"]
    assert {c["id"] for c in off["checks"]} == CHECK_IDS - {"CD-C5"}


def test_an_unknown_jam_rule_is_refused(client: TestClient) -> None:
    r = client.post(URL, json={"jam_rule": "elastic"})
    assert r.status_code == 422
    assert "jam_rule" in r.text


def test_a_run_saved_before_the_rule_stays_readable_but_is_not_rerun(client: TestClient) -> None:
    run = post(client, {"duration": 1.0})
    record = client.get(f"{LOG}/{run['metadata']['run_id']}").json()
    old_inputs = {k: v for k, v in record["inputs"].items() if k != "jam_rule"}
    run_id = store_variant(client, record, model_version="1.0.0", inputs=old_inputs)
    kept = client.get(f"{LOG}/{run_id}")
    assert kept.status_code == 200
    assert "jam_rule" not in kept.json()["inputs"]
    refused = client.post(replay_url(run_id), json={})
    assert refused.status_code == 409
    assert "v1.0.0" in refused.text
    assert "v1.1.0" in refused.text
