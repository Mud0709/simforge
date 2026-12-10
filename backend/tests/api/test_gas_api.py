"""Seam 3: the kinetic-theory gas over HTTP (roadmap 4.5, slice 3; plan D2-D7, R2).

Expected numbers are worked by hand from the inputs and written out here, never read back from
the model: the packing fraction eta' = N pi R^2 / (L - 2R)^2 of the plan's reachable-area
convention, the reachable area and perimeter, KE_0 = N k_B T_0 (2-D), the dilute virial form
1 + 2 eta' + 3.128 eta'^2 and Henderson's (1 + eta'^2/8)/(1 - eta')^2. The rest are invariants
read off the response (frames inside the box and never overlapping, the standard error of the 20
block values, histogram counts that are whole numbers of snapshots of all N speeds).

Interface under test (routes under ``/api/v1/physics/kinetic/gas``):

* ``POST .../simulate`` takes ``GasRequest`` and returns ``GasResponse``;
* ``GET .../info`` returns ``MODEL_INFO`` (id ``physics.kinetic.gas``);
* ``GET .../presets`` lists ``{id, note, request}`` for the 4 preset ids;
* the registry entry: stored inputs are the request without ``save_experiment``; ``rebuild``;
  ``tolerances`` with exactly one rule per flattened summary field: counts and flags exact, every
  value relative 1e-9 with an absolute floor; ``headline`` never raises anything but a shape error
  (``KeyError``, ``TypeError``, ``ValueError``, ``ArithmeticError``), which the log turns into a
  dash.

Limits and refusals are in ``test_gas_limits.py``. Statistical results (Z against the references,
the Kolmogorov-Smirnov test) are slice 2's, at fixed seeds; here only their presence and shape.
"""

from __future__ import annotations

import fnmatch
import json
import math
import statistics
from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.api.registry import get_entry
from simforge.physics.kinetic.gas_model import WORK_LIMIT_GAS, work_cost
from simforge.physics.kinetic.gas_schemas import GasRequest
from tests.api.test_replay import flat, replay_url, store_variant
from tests.approx import rel_approx

BASE = "/api/v1/physics/kinetic/gas"
URL = f"{BASE}/simulate"
LOG = "/api/v1/experiments"
MODEL_ID = "physics.kinetic.gas"
K_B = 1.380649e-23  # J/K, exact by the 2019 SI definition
U_KG = 1.66053906660e-27  # kg, atomic mass constant
M_ARGON = 39.948 * U_KG
M_HELIUM = 4.002602 * U_KG
R = 1.88e-10  # m, the model radius the presets use (a model choice, labelled so)
PRESET_IDS = {"argon_dilute", "dense_fluid", "he_ar_mixture", "same_speed"}
INPUT_FIELDS = {
    "species",
    "radius",
    "box_width",
    "box_height",
    "temperature",
    "start",
    "seed",
    "max_events",
}
EXACT_FIELDS = {"n", "events", "pair_events", "simultaneous_events", "equilibrated"}
VALUE_FIELDS = {"eta", "t_end", "ke0", "ke_end", "temperature", "z", "z_se"}
SPECIES_EXACT = {"samples"}
SPECIES_VALUE = {"temperature", "ks_statistic", "ks_pvalue"}


def strict(text: str) -> Any:
    return json.loads(text, parse_constant=lambda c: pytest.fail(f"non-finite literal {c}"))


def request(
    counts: tuple[int, ...] = (10,),
    masses: tuple[float, ...] = (M_ARGON,),
    **changes: Any,
) -> dict[str, Any]:
    """A small valid request: ``counts`` discs of ``masses`` in a 40 R square box, 10,000 events.

    For 10 discs eta' = 10 pi / 38^2 = 0.0218; the starting lattice has gaps of several R.
    """
    return {
        "species": [{"count": c, "mass": m} for c, m in zip(counts, masses, strict=True)],
        "radius": R,
        "box_width": 40.0 * R,
        "box_height": 40.0 * R,
        "temperature": 300.0,
        "start": "maxwell_boltzmann",
        "seed": 7,
        "max_events": 10_000,
        "save_experiment": False,
        **changes,
    }


def mixture(**changes: Any) -> dict[str, Any]:
    return request((6, 4), (M_HELIUM, M_ARGON), **changes)


def post(client: TestClient, payload: dict[str, Any]) -> Any:
    r = client.post(URL, json=payload)
    assert r.status_code == 200, r.text
    return strict(r.text)


def presets(client: TestClient) -> dict[str, Any]:
    r = client.get(f"{BASE}/presets")
    assert r.status_code == 200, r.text
    return {p["id"]: p for p in strict(r.text)}


def check(out: Any, check_id: str) -> Any:
    (found,) = [c for c in out["checks"] if c["id"] == check_id]
    return found


def eta_by_hand(n: int, radius: float, lx: float, ly: float) -> float:
    """Plan D5: eta' = N pi R^2 / A' with A' = (L_x - 2R)(L_y - 2R), the reachable area."""
    return n * math.pi * radius**2 / ((lx - 2 * radius) * (ly - 2 * radius))


# --- info and presets -----------------------------------------------------------------------------


def test_info_endpoint(client: TestClient) -> None:
    r = client.get(f"{BASE}/info")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["id"] == MODEL_ID
    assert body["version"]
    assert body["name"]
    assert body["description"]


def test_presets_endpoint_lists_the_four_ids(client: TestClient) -> None:
    listed = client.get(f"{BASE}/presets")
    assert listed.status_code == 200, listed.text
    body = strict(listed.text)
    assert len(body) == 4
    assert {p["id"] for p in body} == PRESET_IDS
    for p in body:
        assert set(p) >= {"id", "note", "request"}
        assert p["note"].strip()
        GasRequest.model_validate({**p["request"], "save_experiment": False})  # a valid request


def test_preset_contents_match_the_plan(client: TestClient) -> None:
    # Plan D3: argon-like dilute (eta' ~ 0.01), dense fluid (eta' ~ 0.3), helium-argon mixture
    # (two species, equal radius, mass ratio 10), "all the same speed".
    p = presets(client)

    def eta_of(req: dict[str, Any]) -> float:
        n = sum(s["count"] for s in req["species"])
        return eta_by_hand(n, req["radius"], req["box_width"], req["box_height"])

    # 5 % reaches the plan's "approximately"; the presets are built to hit 0.01 and 0.3.
    assert eta_of(p["argon_dilute"]["request"]) == pytest.approx(0.01, rel=0.05)
    assert eta_of(p["dense_fluid"]["request"]) == pytest.approx(0.3, rel=0.05)
    assert len(p["argon_dilute"]["request"]["species"]) == 1
    assert len(p["dense_fluid"]["request"]["species"]) == 1
    assert len(p["same_speed"]["request"]["species"]) == 1
    assert p["same_speed"]["request"]["start"] == "equal_speeds"
    for pid in ("argon_dilute", "dense_fluid", "he_ar_mixture"):
        assert p[pid]["request"]["start"] == "maxwell_boltzmann"
    mix = p["he_ar_mixture"]["request"]["species"]
    assert len(mix) == 2
    heavy, light = max(s["mass"] for s in mix), min(s["mass"] for s in mix)
    assert heavy / light == pytest.approx(39.948 / 4.002602, rel=1e-3)  # 9.98, "mass ratio 10"
    assert light == pytest.approx(M_HELIUM, rel=1e-6)
    assert heavy == pytest.approx(M_ARGON, rel=1e-6)
    for pid, req in ((k, v["request"]) for k, v in p.items()):
        assert req["radius"] == R, pid  # one radius for every disc (D3)
        assert req["temperature"] == 300.0, pid


@pytest.mark.parametrize("pid", sorted(PRESET_IDS))
def test_every_preset_is_within_the_work_budget(client: TestClient, pid: str) -> None:
    req = GasRequest.model_validate({**presets(client)[pid]["request"], "save_experiment": False})
    assert work_cost(req) <= WORK_LIMIT_GAS
    assert 2 <= req.n <= 200


@pytest.mark.parametrize("pid", sorted(PRESET_IDS))
def test_every_preset_runs_with_g1_to_g3_passing(client: TestClient, pid: str) -> None:
    # Each preset's own request, with the events cut to the 10,000 minimum so that four runs take
    # about a second; the full-length run is the worst-request test's job.
    p = presets(client)[pid]
    out = post(client, {**p["request"], "max_events": 10_000, "save_experiment": False})
    assert out["model"]["id"] == MODEL_ID
    for cid in ("G1", "G2", "G3"):
        assert check(out, cid)["passed"] is True, (pid, check(out, cid))
    assert out["events"] == 10_000
    assert out["n"] == sum(s["count"] for s in p["request"]["species"])


# --- a small run: complete, labelled, hand values -------------------------------------------------


def test_the_response_echoes_the_inputs_and_is_labelled(client: TestClient) -> None:
    body = request(seed=11, start="equal_speeds")
    out = post(client, body)
    assert out["model"]["id"] == MODEL_ID
    assert out["species"] == body["species"]
    for key in ("radius", "box_width", "box_height", "temperature", "start", "seed", "max_events"):
        assert out[key] == body[key], key
    assert out["units"]["temperature"] == "K"
    assert out["units"]["mass"] == "kg"
    assert out["assumptions"], "a run lists its assumptions"
    assert out["metadata"]["run_id"]
    assert out["notes"], "the animation note is always present"
    assert out["frames_skip_collisions"] is True


def test_start_values_and_references_against_hand_values(client: TestClient) -> None:
    out = post(client, request())
    # 10 discs, R = 1.88e-10 m, L = 40 R: A' = (38 R)^2, perimeter' = 4 (38 R), eta' = 10 pi / 38^2
    # (R cancels). Floating-point rounding of these few operations is below 1e-15 relative, so
    # 1e-12 is ample.
    eta = 10 * math.pi / 38**2
    assert out["n"] == 10
    assert out["eta"] == rel_approx(eta, 1e-12)
    assert out["area"] == rel_approx((38 * R) ** 2, 1e-12)
    assert out["perimeter"] == rel_approx(4 * 38 * R, 1e-12)
    # KE_0 = N k_B T_0 (two degrees of freedom): the velocities are rescaled to this, to rounding.
    ke0 = 10 * K_B * 300.0
    assert out["ke0"] == rel_approx(ke0, 1e-12)
    assert out["temperature_measured"] == rel_approx(300.0, 1e-12)
    # Plan D5/R2: dilute virial with the cited B3 coefficient, and Henderson (approximate).
    assert out["z_virial"] == rel_approx(1 + 2 * eta + 3.128 * eta**2, 1e-12)
    assert out["z_henderson"] == rel_approx((1 + eta**2 / 8) / (1 - eta) ** 2, 1e-12)


def test_the_counts_and_energy_are_consistent(client: TestClient) -> None:
    out = post(client, request())
    assert out["events"] == 10_000  # an elastic gas in a closed box never runs out of events
    assert 0 < out["pair_events"] < out["events"]
    assert 0 <= out["simultaneous_events"] <= out["events"]
    assert out["t_end"] > 0.0
    assert out["equilibrated"] is True  # about 600 pair collisions per disc against the 10 needed
    assert 0.0 < out["t_equilibrated"] < out["t_end"]
    # Every pair event involves two discs: the mean per disc is 2 pair_events / N (plan D5).
    assert out["pair_collisions_per_disc"] == rel_approx(2 * out["pair_events"] / out["n"], 1e-12)
    # Elastic: KE is conserved to the plan's G1 bound 8 eps (events + 1) KE_0, here ~ 2e-11.
    eps = 2.0**-52
    assert abs(out["ke_end"] - out["ke0"]) <= 8 * eps * (out["events"] + 1) * out["ke0"]


def test_checks_g1_to_g5_are_present_and_g1_to_g3_pass(client: TestClient) -> None:
    out = post(client, request())
    assert [c["id"] for c in out["checks"]] == ["G1", "G2", "G3", "G4", "G5"]
    for cid in ("G1", "G2", "G3"):
        c = check(out, cid)
        assert c["passed"] is True, c
        assert c["value"] <= c["threshold"], c
        assert c["note"].strip()
    g4 = check(out, "G4")  # observed, shown, never pass or fail (plan D6)
    assert g4["kind"] == "informational"
    assert g4["passed"] is None
    assert g4["threshold"] is None
    g5 = check(out, "G5")  # a statistical test, or "not enough samples": never a hard fail here
    assert g5["kind"] == "statistical_test"
    assert g5["note"].strip()


def test_a_mixture_adds_the_equipartition_check(client: TestClient) -> None:
    out = post(client, mixture())
    assert [c["id"] for c in out["checks"]] == ["G1", "G2", "G3", "G4", "G5", "G6"]
    assert check(out, "G6")["kind"] == "statistical_test"
    assert out["n"] == 10
    assert [s["count"] for s in out["species_results"]] == [6, 4]
    assert [s["mass"] for s in out["species_results"]] == [M_HELIUM, M_ARGON]
    assert len(out["blocks"]["temperature"]) == 2


def test_frames_are_inside_the_box_and_do_not_overlap(client: TestClient) -> None:
    out = post(client, mixture())
    f = out["frames"]
    n = out["n"]
    assert 2 <= len(f["t"]) <= 101  # 100 snapshot times and the start (plan D7)
    assert f["t"][0] == 0.0
    assert all(a < b for a, b in zip(f["t"], f["t"][1:], strict=False))
    assert f["t"][-1] <= out["t_end"]
    assert len(f["x"]) == len(f["y"]) == len(f["t"])
    assert len(f["species"]) == n
    assert sorted(f["species"]) == [0] * 6 + [1] * 4  # the counts of each species
    lx, ly = out["box_width"], out["box_height"]
    # Positions are anchors extrapolated in floating point and never corrected (4.2 D5): the
    # rounding is ~1e-16 L per event, so 1e-9 L is a generous slack for a 10,000-event run.
    slack = 1e-9 * lx
    for xs, ys in zip(f["x"], f["y"], strict=True):
        assert len(xs) == len(ys) == n
        assert all(R - slack <= x <= lx - R + slack for x in xs)
        assert all(R - slack <= y <= ly - R + slack for y in ys)
        for i in range(n):
            for j in range(i + 1, n):
                assert math.hypot(xs[i] - xs[j], ys[i] - ys[j]) >= 2 * R - slack


def test_blocks_give_z_and_its_standard_error(client: TestClient) -> None:
    out = post(client, mixture())
    b = out["blocks"]
    assert len(b["t_start"]) == len(b["t_end"]) == len(b["z"]) == 20  # B = 20 blocks (D5)
    assert b["t_start"][0] == pytest.approx(out["t_equilibrated"], rel=1e-12)
    assert b["t_end"][-1] == pytest.approx(out["t_end"], rel=1e-12)
    for k in range(19):  # contiguous blocks, and equal in length (D5: equal time blocks)
        assert b["t_end"][k] == pytest.approx(b["t_start"][k + 1], rel=1e-12)
    lengths = [e - s for s, e in zip(b["t_start"], b["t_end"], strict=True)]
    assert lengths == pytest.approx([lengths[0]] * 20, rel=1e-9)
    # Z is the mean of the 20 block values, its standard error s / sqrt(20) (plan D5); the
    # independent computation uses Python's statistics, the model uses numpy: 1e-9 is ample.
    assert out["z"] == rel_approx(statistics.fmean(b["z"]), 1e-9)
    assert out["z_se"] == rel_approx(statistics.stdev(b["z"]) / math.sqrt(20), 1e-9)
    assert all(z > 0.0 for z in b["z"])
    # Temperature per block, one list per species, 20 values each.
    assert [len(t) for t in b["temperature"]] == [20, 20]
    assert all(t > 0.0 for ts in b["temperature"] for t in ts)
    for res, ts in zip(out["species_results"], b["temperature"], strict=True):
        assert res["temperature"] == rel_approx(statistics.fmean(ts), 1e-9)


def test_histograms_one_per_species_with_40_bins(client: TestClient) -> None:
    out = post(client, mixture())
    h = out["histograms"]
    assert len(h) == 2
    counts_per_snapshot = []
    for hist, n_s in zip(h, (6, 4), strict=True):
        assert len(hist["edges"]) == 41
        assert hist["edges"][0] == 0.0
        assert all(a < b for a, b in zip(hist["edges"], hist["edges"][1:], strict=False))
        for key in ("counts", "finite_n", "maxwell_boltzmann"):
            assert len(hist[key]) == 40, key
        assert all(isinstance(c, int) and c >= 0 for c in hist["counts"])
        total = sum(hist["counts"])
        assert total > 0
        # Each snapshot adds all n_s speeds of the species, so the counts sum to snapshots x n_s;
        # a speed beyond the last edge (4.5 sqrt(kT/m), probability ~ 4e-5 each) is the only way
        # to lose one, and this seed loses none.
        assert total % n_s == 0, (total, n_s)
        counts_per_snapshot.append(total // n_s)
        # Plan D5: snapshots are spaced by at least 5 pair collisions per disc on average, so
        # there are at most 2 pair_events / (5 N) of them (each pair event adds 2 collisions).
        assert total // n_s <= 2 * out["pair_events"] / (5 * out["n"])
        # Both laws are scaled to counts on the bin centres: their sums are the total count to the
        # midpoint rule's error (well below 2 % for a smooth density on 40 bins).
        assert sum(hist["maxwell_boltzmann"]) == pytest.approx(total, rel=0.02)
        assert sum(hist["finite_n"]) == pytest.approx(total, rel=0.02)
        assert all(v >= 0.0 for v in hist["finite_n"] + hist["maxwell_boltzmann"])
    assert counts_per_snapshot[0] == counts_per_snapshot[1]  # the same snapshots for both species


# --- determinism and saving -----------------------------------------------------------------------


def test_same_request_same_answer_and_a_new_seed_changes_it(client: TestClient) -> None:
    a = post(client, request())
    b = post(client, request())
    assert a["frames"] == b["frames"]  # a fixed seed: bit-identical floats
    assert a["z"] == b["z"]
    assert a["histograms"] == b["histograms"]
    assert a["metadata"]["input_hash"] == b["metadata"]["input_hash"]
    c = post(client, request(seed=8))
    assert c["frames"] != a["frames"]
    assert c["metadata"]["input_hash"] != a["metadata"]["input_hash"]


def test_save_flag_is_not_hashed_and_an_unsaved_run_is_not_stored(client: TestClient) -> None:
    a = post(client, request(save_experiment=True))
    b = post(client, request(save_experiment=False))
    assert a["metadata"]["input_hash"] == b["metadata"]["input_hash"]
    assert client.get(f"{LOG}/{b['metadata']['run_id']}").status_code == 404
    assert client.get(f"{LOG}/{a['metadata']['run_id']}").status_code == 200


def test_run_is_saved_with_its_inputs_and_replays_identically(client: TestClient) -> None:
    run = post(client, mixture(save_experiment=True))
    record = client.get(f"{LOG}/{run['metadata']['run_id']}").json()
    assert record["model_id"] == MODEL_ID
    assert set(record["inputs"]) == INPUT_FIELDS
    assert record["summary"]["n"] == run["n"] == 10
    assert record["summary"]["events"] == run["events"]
    replay = client.post(replay_url(record["run_id"]), json={}).json()
    assert replay["verdict"] == "identical"
    assert replay["basis"] == "output_digest"
    outputs = client.post(f"{LOG}/{record['run_id']}/outputs", json={}).json()
    assert outputs["digest_match"] is True
    assert outputs["response"]["frames"] == run["frames"]
    assert outputs["response"]["histograms"] == run["histograms"]
    assert outputs["response"]["z"] == run["z"]


def test_stored_inputs_rebuild_the_request(client: TestClient) -> None:
    payload = {
        "species": [{"count": 3, "mass": M_HELIUM}, {"count": 5, "mass": M_ARGON}],
        "radius": 2.0e-10,
        "box_width": 9.0e-9,
        "box_height": 7.5e-9,
        "temperature": 450.0,
        "start": "equal_speeds",
        "seed": 12345,
        "max_events": 10_000,
    }
    run = post(client, {**payload, "save_experiment": True})
    record = client.get(f"{LOG}/{run['metadata']['run_id']}").json()
    entry = get_entry(MODEL_ID)
    assert entry is not None
    rebuilt = entry.rebuild(record["inputs"], None)
    assert rebuilt.save_experiment is False
    assert rebuilt.model_dump(exclude={"save_experiment"}) == payload


# --- replay rules: exactly one per summary field --------------------------------------------------

REPLAY_CASES: list[dict[str, Any]] = [
    request(),  # one species, Maxwell-Boltzmann start
    mixture(),  # two species
    request(start="equal_speeds", seed=0),  # the relaxing start, seed at its lower bound
    # Two discs at the lowest packing fraction (eta' = 0.001): too few speed samples for the
    # Kolmogorov-Smirnov test, so the ks fields are null (a label, not a failure).
    request((2,), (M_ARGON,), box_width=81.0 * R, box_height=81.0 * R),
]


def expected_summary_fields(n_species: int) -> set[str]:
    fields = EXACT_FIELDS | VALUE_FIELDS | {"pair_collisions_per_disc"}
    for k in range(n_species):
        fields |= {f"species.{k}.{f}" for f in SPECIES_EXACT | SPECIES_VALUE}
    return fields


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


@pytest.mark.parametrize(
    "payload", REPLAY_CASES, ids=["one", "mixture", "equal_speeds", "two_discs"]
)
def test_every_summary_field_has_exactly_one_rule_and_replays_identically(
    client: TestClient, payload: dict[str, Any]
) -> None:
    record, rules = rules_for(client, payload)
    inputs = record["inputs"]
    summary = record["summary"]
    n_species = len(inputs["species"])
    fields = flat(summary)
    assert set(fields) == expected_summary_fields(n_species)
    for field in fields:
        r = rule(rules, field)
        assert r.reason, field
        assert math.isfinite(r.relative), field
        assert math.isfinite(r.absolute), field
    # Counts and flags are exact: a replay of a deterministic engine must reproduce them.
    for field in EXACT_FIELDS | {f"species.{k}.samples" for k in range(n_species)}:
        r = rule(rules, field)
        assert (r.relative, r.absolute) == (0.0, 0.0), field
    # Values: relative 1e-9 (the plan's rule) with an absolute floor.
    for field in VALUE_FIELDS | {
        f"species.{k}.{f}" for k in range(n_species) for f in SPECIES_VALUE
    }:
        assert rule(rules, field).relative == 1e-9, field
    assert 0.0 <= rule(rules, "pair_collisions_per_disc").relative <= 1e-9
    # The floors are small multiples of 1e-9 times a scale we can name from the inputs, so that
    # they never swallow the relative rule: at most 1e-6 of the stored value (1e-6 absolute for the
    # dimensionless statistics) and, for energies and temperatures, positive.
    ke0 = sum(s["count"] for s in inputs["species"]) * K_B * inputs["temperature"]
    for field in ("ke0", "ke_end", "temperature", "t_end"):
        assert 0.0 < rule(rules, field).absolute <= 1e-6 * abs(summary[field]), field
    assert summary["ke0"] == rel_approx(ke0, 1e-12)
    for field in ("eta", "z", "z_se"):
        assert 0.0 <= rule(rules, field).absolute <= 1e-6, field
    for k in range(n_species):
        for field in ("ks_statistic", "ks_pvalue"):
            assert 0.0 <= rule(rules, f"species.{k}.{field}").absolute <= 1e-6, field
        # a species' mean temperature is at most (N / n_s) T_0, since the energy is fixed
        t_cap = sum(s["count"] for s in inputs["species"]) / inputs["species"][k]["count"]
        assert (
            0.0
            < rule(rules, f"species.{k}.temperature").absolute
            <= 1e-6 * t_cap * inputs["temperature"]
        )
    replay = client.post(replay_url(record["run_id"]), json={}).json()
    assert replay["verdict"] == "identical"
    assert replay["environment_matches"] is True


def test_the_rules_are_rebuilt_from_inputs_not_from_the_stored_summary(
    client: TestClient,
) -> None:
    record, rules = rules_for(client, mixture())
    entry = get_entry(MODEL_ID)
    assert entry is not None
    tampered_summaries: list[dict[str, Any]] = [
        {},
        {"ke_end": 1e30, "t_end": 1e30, "z": 1e30, "species": "garbage"},
        {"species": {"0": 5, "1": None, "7": {}}},
    ]
    for tampered in tampered_summaries:
        other = entry.tolerances(record["inputs"], tampered)
        assert set(other) == set(rules)
        for pattern in rules:
            assert (other[pattern].relative, other[pattern].absolute) == (
                rules[pattern].relative,
                rules[pattern].absolute,
            ), (pattern, tampered)


def _set(summary: dict[str, Any], path: str, value: Any) -> dict[str, Any]:
    """A deep copy of ``summary`` with the dotted ``path`` replaced by ``value``."""
    out: dict[str, Any] = json.loads(json.dumps(summary))
    node = out
    *parents, last = path.split(".")
    for key in parents:
        node = node[key]
    node[last] = value
    return out


def test_a_tiny_change_in_a_value_is_within_tolerance(client: TestClient) -> None:
    record, _ = rules_for(client, request())
    s = record["summary"]
    # 1e-12 relative is far below the 1e-9 relative rule (and the floors); 1e-6 is far above it.
    changed = _set(s, "ke_end", s["ke_end"] * (1 + 1e-12))
    run_id = store_variant(client, record, summary=changed, output_digest="0" * 64)
    replay = client.post(replay_url(run_id), json={}).json()
    assert replay["verdict"] == "within_tolerance"
    assert replay["largest_difference"]["field"] == "ke_end"
    z_changed = _set(s, "z", s["z"] * (1 + 1e-12))
    run_id = store_variant(client, record, summary=z_changed, output_digest="0" * 64)
    assert client.post(replay_url(run_id), json={}).json()["verdict"] == "within_tolerance"


# Changes a replay must call "differs": outside the rules, or not a summary at all. A 500 is a bug.
TAMPERS: list[tuple[str, Callable[[dict[str, Any]], dict[str, Any]]]] = [
    ("n", lambda s: _set(s, "n", s["n"] + 1)),
    ("events", lambda s: _set(s, "events", s["events"] + 1)),
    ("pair_events", lambda s: _set(s, "pair_events", s["pair_events"] + 1)),
    ("simultaneous", lambda s: _set(s, "simultaneous_events", s["simultaneous_events"] + 1)),
    ("equilibrated", lambda s: _set(s, "equilibrated", not s["equilibrated"])),
    ("t_end", lambda s: _set(s, "t_end", s["t_end"] * (1 + 1e-6))),
    ("ke_end_1e-6", lambda s: _set(s, "ke_end", s["ke_end"] * (1 + 1e-6))),
    ("ke0_1e-6", lambda s: _set(s, "ke0", s["ke0"] * (1 + 1e-6))),
    ("temperature", lambda s: _set(s, "temperature", s["temperature"] + 1.0)),
    ("eta", lambda s: _set(s, "eta", s["eta"] * 1.01)),
    ("z_1e-6", lambda s: _set(s, "z", s["z"] * (1 + 1e-6))),
    ("z_se_1e-6", lambda s: _set(s, "z_se", s["z_se"] * (1 + 1e-6))),
    ("pair_per_disc", lambda s: _set(s, "pair_collisions_per_disc", 1e6)),
    ("species_temperature", lambda s: _set(s, "species.0.temperature", 1e6)),
    ("species_samples", lambda s: _set(s, "species.0.samples", s["species"]["0"]["samples"] + 1)),
    ("z_text", lambda s: _set(s, "z", "lots")),
    ("z_null", lambda s: _set(s, "z", None)),
    ("z_list", lambda s: _set(s, "z", [1.0, 2.0])),
    ("z_se_text", lambda s: _set(s, "z_se", "small")),
    ("ke_end_text", lambda s: _set(s, "ke_end", "lots")),
    ("equilibrated_text", lambda s: _set(s, "equilibrated", "yes")),
    ("events_text", lambda s: _set(s, "events", "many")),
    ("species_text", lambda s: _set(s, "species", "argon")),
    ("species_null", lambda s: _set(s, "species", None)),
    ("species_list", lambda s: _set(s, "species", [{"temperature": 1.0}])),
    ("species_empty", lambda s: _set(s, "species", {})),
    ("species_entry_number", lambda s: _set(s, "species", {"0": 5, "1": 6})),
    ("species_entry_null", lambda s: _set(s, "species", {"0": None, "1": None})),
    ("species_temp_text", lambda s: _set(s, "species.0.temperature", "hot")),
    ("species_ks_text", lambda s: _set(s, "species.0.ks_pvalue", "p")),
    ("species_ks_number", lambda s: _set(s, "species.0.ks_statistic", 0.123456)),
    ("missing_z", lambda s: {k: v for k, v in s.items() if k != "z"}),
    ("missing_ke_end", lambda s: {k: v for k, v in s.items() if k != "ke_end"}),
    ("missing_species", lambda s: {k: v for k, v in s.items() if k != "species"}),
    ("extra_field", lambda s: {**s, "retired": 1.0}),
    ("empty", lambda s: {}),
    # Integers beyond float range (security review of 4.2): float() overflows on them.
    ("ke_end_bigint", lambda s: _set(s, "ke_end", 10**400)),
    ("z_bigint", lambda s: _set(s, "z", 10**400)),
    ("species_temp_bigint", lambda s: _set(s, "species.0.temperature", 10**400)),
]


@pytest.mark.parametrize(("name", "change"), TAMPERS, ids=[t[0] for t in TAMPERS])
def test_changes_outside_the_rules_are_differs_never_a_500(
    client: TestClient, name: str, change: Callable[[dict[str, Any]], dict[str, Any]]
) -> None:
    record = _record(client)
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
    record = _record(client)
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
        {"species": []},
        {"species": [{"count": 1, "mass": M_ARGON}]},  # a single disc: N below 2
        {"species": [{"count": 150, "mass": M_ARGON}, {"count": 51, "mass": M_ARGON}]},  # N = 201
        {"species": [{"count": 5, "mass": 1e-26}, {"count": 5, "mass": 1.1e-24}]},  # ratio 110
        {"max_events": 9_999},  # below the 10,000 floor
        {"max_events": 500_001},
        {"temperature": 0.5},
        {"radius": 0.0},
        {"box_width": 1.0e-4},  # above the 1e-5 m bound
    ],
)
def test_stored_inputs_that_no_longer_validate_are_422(
    client: TestClient, inputs_change: dict[str, Any]
) -> None:
    record, _ = rules_for(client, request())
    run_id = store_variant(client, record, inputs={**record["inputs"], **inputs_change})
    for path in ("replay", "outputs"):
        r = client.post(f"{LOG}/{run_id}/{path}", json={})
        assert r.status_code == 422, (path, r.text)


def test_headline_is_a_non_empty_line(client: TestClient) -> None:
    entry = get_entry(MODEL_ID)
    assert entry is not None
    run = post(client, request(save_experiment=True))
    record = client.get(f"{LOG}/{run['metadata']['run_id']}").json()
    headline = entry.headline(record["summary"])
    assert isinstance(headline, str)
    assert headline.strip()
    assert "\n" not in headline


_RECORD: dict[str, Any] = {}


def _record(client: TestClient) -> dict[str, Any]:
    """A saved two-species run, made once (a run takes about 0.3 s and 80 tests read it); the
    tamper tests store variants of it under new ids in their own database."""
    if not _RECORD:
        _RECORD.update(rules_for(client, mixture())[0])
    return dict(_RECORD)
