"""Seam 3: the long-run integrator comparison over HTTP (roadmap 4.4, slice 2; plan D2, D3, D6-D10).

Expected numbers are independent of the code under test: closed forms worked from the inputs
(vis-viva at periapsis, a = -mu/(2 eps), Kepler's third law T = 2 pi sqrt(a^3/mu), the conic
r (1 + e cos theta) = a (1 - e^2) for an orbit whose periapsis is on +x), identities on the
response (max over all nodes >= max over the orbit ends, h = T/N_o, t_k = k T) and the physics
of plan R1/R2/R4 (labelled proved or observed where each is asserted). ``G`` is written out
here (CODATA 2018), not imported.

Interface under test (routes under ``/api/v1/physics/orbits/integrators``):

* ``POST .../simulate`` takes ``OrbitIntegratorRequest`` and returns ``OrbitIntegratorResponse``;
  runs are ordered methods outer, steps_per_orbit inner, in request order;
* ``GET .../info`` returns ``MODEL_INFO`` (id ``physics.orbits.integrators``, version 1.0.0);
* ``GET .../presets`` lists ``{id, note, request}`` for earth_sun, equal_binary, eccentric_0_7;
* the registry entry: stored inputs are the request without ``save_experiment``; summary
  ``{e, period, runs: {"<method>@<N_o>": {n_completed, orbits_completed, stop_reason,
  max_position_error, max_abs_energy_error, max_abs_angular_momentum_error, max_lrl_error}}}``
  with exactly one tolerance rule per field (plan D10, R3).

Replay, refusals, caps and the worst request are in ``test_orbit_integrators_limits.py``.
"""

from __future__ import annotations

import fnmatch
import json
import math
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.api.registry import get_entry
from simforge.physics.orbits.integrator_schemas import OrbitIntegratorRequest
from tests.api.test_replay import flat
from tests.approx import rel_approx

BASE = "/api/v1/physics/orbits/integrators"
URL = f"{BASE}/simulate"
LOG = "/api/v1/experiments"
MODEL_ID = "physics.orbits.integrators"
G = 6.67430e-11  # m^3 kg^-1 s^-2, CODATA 2018 (written out: independent of the code)
AU = 149_597_870_700.0  # m, exact (IAU 2012)
M_SUN = 1.9884e30  # kg
M_EARTH = 5.9722e24  # kg
EPS = 2.0**-52  # machine epsilon of float64
METHODS = ["euler", "rk4", "symplectic_euler", "velocity_verlet"]
SYMPLECTIC = {"symplectic_euler", "velocity_verlet"}
GROWTH_QUANTITIES = ["position", "energy", "angular_momentum", "lrl"]
PRESET_IDS = {"earth_sun", "equal_binary", "eccentric_0_7"}
ORBIT_FIELDS = ("m1", "m2", "x0", "y0", "vx0", "vy0")
RUN_FIELDS = {
    "n_completed",
    "orbits_completed",
    "stop_reason",
    "max_position_error",
    "max_abs_energy_error",
    "max_abs_angular_momentum_error",
    "max_lrl_error",
}
MAX_FIELDS = {
    "max_position_error": "position_error",
    "max_abs_energy_error": "energy_error",
    "max_abs_angular_momentum_error": "angular_momentum_error",
    "max_lrl_error": "lrl_error",
}
END_SERIES = (
    "t",
    "position_error",
    "along_track_error",
    "radial_error",
    "phase_error",
    "energy_error",
    "angular_momentum_error",
    "lrl_error",
)


# --- helpers: closed forms from the inputs ------------------------------------------------------


def at_periapsis(
    m1: float,
    m2: float,
    a: float,
    e: float,
    *,
    orbits: int = 5,
    steps: list[int] | None = None,
    methods: list[str] | None = None,
    save: bool = False,
) -> dict[str, Any]:
    """A request starting at periapsis of (a, e) on +x, moving along +y.

    r_p = a (1 - e) and, by vis-viva v^2 = mu (2/r - 1/a) at r_p,
    v_p = sqrt(mu (1 + e)/(a (1 - e))).
    """
    mu = G * (m1 + m2)
    return {
        "m1": m1,
        "m2": m2,
        "x0": a * (1.0 - e),
        "y0": 0.0,
        "vx0": 0.0,
        "vy0": math.sqrt(mu * (1.0 + e) / (a * (1.0 - e))),
        "orbits": orbits,
        "steps_per_orbit": steps if steps is not None else [64, 128],
        "methods": methods if methods is not None else list(METHODS),
        "save_experiment": save,
    }


def earth(**changes: Any) -> dict[str, Any]:
    """The Earth round the Sun (a = 1 au, e = 0.0167), 5 orbits at 64 and 128 steps: 3,840 steps."""
    return {**at_periapsis(M_SUN, M_EARTH, AU, 0.0167), **changes}


def binary(**changes: Any) -> dict[str, Any]:
    """Two suns, a = 1 au, e = 0.5: the stops and the conic are easier to see than at e = 0.0167."""
    return {**at_periapsis(M_SUN, M_SUN, AU, 0.5), **changes}


def closed_form(body: dict[str, Any]) -> dict[str, float]:
    """eps = v^2/2 - mu/r, a = -mu/(2 eps), T = 2 pi sqrt(a^3/mu), L = x vy - y vx,
    e = sqrt(1 + 2 eps L^2/mu^2) (the conic's eccentricity from energy and angular momentum)."""
    mu = G * (body["m1"] + body["m2"])
    r = math.hypot(body["x0"], body["y0"])
    eps = 0.5 * (body["vx0"] ** 2 + body["vy0"] ** 2) - mu / r
    a = -mu / (2.0 * eps)
    ang = body["x0"] * body["vy0"] - body["y0"] * body["vx0"]
    e = math.sqrt(max(0.0, 1.0 + 2.0 * eps * ang * ang / (mu * mu)))
    return {
        "mu": mu,
        "r0": r,
        "energy": eps,
        "a": a,
        "e": e,
        "L": ang,
        "period": 2.0 * math.pi * math.sqrt(a**3 / mu),
    }


def strict(text: str) -> Any:
    return json.loads(text, parse_constant=lambda c: pytest.fail(f"non-finite literal {c}"))


def post(client: TestClient, payload: dict[str, Any]) -> Any:
    r = client.post(URL, json=payload)
    assert r.status_code == 200, r.text
    return strict(r.text)


def run_of(out: Any, method: str, n_o: int) -> Any:
    found = [r for r in out["runs"] if r["method"] == method and r["steps_per_orbit"] == n_o]
    assert len(found) == 1, (method, n_o)
    return found[0]


def presets(client: TestClient) -> dict[str, Any]:
    r = client.get(f"{BASE}/presets")
    assert r.status_code == 200, r.text
    return {p["id"]: p for p in strict(r.text)}


# --- 1. info and presets ------------------------------------------------------------------------


def test_info_endpoint(client: TestClient) -> None:
    r = client.get(f"{BASE}/info")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["id"] == MODEL_ID
    assert body["version"] == "1.0.0"
    assert body["name"].strip()


def test_presets_list_the_three_with_a_note_and_a_valid_request(client: TestClient) -> None:
    p = presets(client)
    assert set(p) == PRESET_IDS
    for pid, item in p.items():
        assert item["note"].strip(), pid
        assert set(ORBIT_FIELDS) <= set(item["request"]), pid
        OrbitIntegratorRequest.model_validate(item["request"])  # validates as sent


# Expected a (m) and e of each preset (plan D11; 4.3's sources for the first two). eccentric_0_7
# is built at a = 1 au, e = 0.7. e is checked absolutely: rounding of the start state is
# amplified by kappa = (1 + e)/(1 - e) <= 5.7 here, so 1e-9 is far above it.
PRESET_EXPECTED = {
    "earth_sun": (1.000001 * AU, 0.0167),
    "equal_binary": (None, 0.5),
    "eccentric_0_7": (AU, 0.7),
}


@pytest.mark.parametrize("pid", sorted(PRESET_IDS))
def test_every_preset_posts_successfully_and_matches_its_orbit(
    client: TestClient, pid: str
) -> None:
    request = presets(client)[pid]["request"]
    out = post(client, {**request, "save_experiment": False})
    a_expected, e_expected = PRESET_EXPECTED[pid]
    cf = closed_form({k: request[k] for k in ORBIT_FIELDS})
    assert out["orbit"]["e"] == pytest.approx(e_expected, abs=1e-9), pid
    if a_expected is not None:
        # a from the closed form: relative rounding of a few eps times kappa
        assert out["orbit"]["a"] == rel_approx(a_expected, 1e-9), pid
    assert out["orbit"]["period"] == rel_approx(cf["period"], 1e-10), pid
    assert len(out["runs"]) == len(out["methods"]) * len(out["steps_per_orbit"])


# --- 2. the response: shape, echo, order, closed forms -----------------------------------------


def test_runs_are_methods_outer_steps_inner_in_request_order(client: TestClient) -> None:
    methods = ["velocity_verlet", "euler", "rk4"]
    steps = [128, 64]
    out = post(client, earth(orbits=2, steps_per_orbit=steps, methods=methods))
    assert [(r["method"], r["steps_per_orbit"]) for r in out["runs"]] == [
        (m, n) for m in methods for n in steps
    ]
    assert out["methods"] == methods
    assert out["steps_per_orbit"] == steps
    assert out["orbits"] == 2


def test_the_inputs_are_echoed_and_the_orbit_matches_the_closed_forms(client: TestClient) -> None:
    body = binary()
    out = post(client, body)
    assert out["model"]["id"] == MODEL_ID
    assert out["model"]["version"] == "1.0.0"
    for k in ORBIT_FIELDS:
        assert out[k] == body[k], k
    cf = closed_form(body)
    o = out["orbit"]
    # Every value is a closed form of the same start state: rounding of a few eps, amplified by
    # kappa = (1 + e)/(1 - e) = 3 at e = 0.5 in a and e. 1e-12 is a thousand times that.
    assert o["mu"] == rel_approx(cf["mu"], 1e-14)
    assert o["a"] == rel_approx(AU, 1e-12)
    assert o["e"] == pytest.approx(0.5, abs=1e-12)
    assert o["period"] == rel_approx(cf["period"], 1e-12)
    assert o["energy"] == rel_approx(-cf["mu"] / (2.0 * AU), 1e-12)
    assert o["h"] == rel_approx(cf["L"], 1e-14)
    assert o["periapsis"] == rel_approx(AU * 0.5, 1e-12)
    assert o["apoapsis"] == rel_approx(AU * 1.5, 1e-12)
    assert out["units"]
    assert out["assumptions"]
    assert out["metadata"]["run_id"]


def test_each_run_uses_h_equal_to_period_over_steps_and_counts_its_steps(
    client: TestClient,
) -> None:
    body = earth()
    out = post(client, body)
    period = closed_form(body)["period"]
    for r in out["runs"]:
        n_o = r["steps_per_orbit"]
        # h is one division of the model's own T: within one rounding of T/N_o
        assert r["h"] == rel_approx(out["orbit"]["period"] / n_o, 2 * EPS)
        # and of the independent closed form (kappa ~ 1 at e = 0.0167: 1e-12 is generous)
        assert r["h"] == rel_approx(period / n_o, 1e-12)
        assert r["n_steps"] == body["orbits"] * n_o
        # e = 0.0167 at 64 or more steps per orbit: no method stops in 5 orbits (measured 4.4
        # slice 1: Euler at 100 steps on a circle keeps E < 0 for 10 orbits)
        assert r["stop_reason"] is None, r["method"]
        assert r["n_completed"] == r["n_steps"]
        assert r["orbits_completed"] == body["orbits"]


def test_orbit_ends_are_at_whole_periods(client: TestClient) -> None:
    body = earth()
    out = post(client, body)
    period = closed_form(body)["period"]
    for r in out["runs"]:
        ends = r["orbit_ends"]
        k_max = r["orbits_completed"]
        assert ends["orbit"] == list(range(k_max + 1)), r["method"]
        for name in END_SERIES:
            assert len(ends[name]) == k_max + 1, (r["method"], name)
        assert ends["t"][0] == 0.0
        for k in range(1, k_max + 1):
            # t = (k N_o) h with h = T/N_o: a few roundings of T, 1e-12 relative is generous
            assert ends["t"][k] == rel_approx(k * period, 1e-12), (r["method"], k)


def test_errors_at_t0_are_zero_to_rounding(client: TestClient) -> None:
    out = post(client, binary())
    a = out["orbit"]["a"]
    for r in out["runs"]:
        ends = r["orbit_ends"]
        # IC1's bound (1e-10 relative) on the reference at t = 0; the state is the input itself
        assert ends["position_error"][0] <= 1e-10 * a, r["method"]
        # The integrated invariants at node 0 are of the input state; the scaled differences of
        # values computed from one state are rounding only (1e-12 is thousands of eps)
        for name in ("energy_error", "angular_momentum_error", "lrl_error"):
            assert abs(ends[name][0]) <= 1e-12, (r["method"], name)


def test_magnitudes_are_finite_and_non_negative(client: TestClient) -> None:
    out = post(client, binary(steps_per_orbit=[16, 64]))
    for r in out["runs"]:
        for f in MAX_FIELDS:
            assert math.isfinite(r[f]), (r["method"], f)
            assert r[f] >= 0.0, (r["method"], f)
        for name in ("position_error", "lrl_error"):
            assert all(math.isfinite(x) and x >= 0.0 for x in r["orbit_ends"][name])
        for name in END_SERIES:
            assert all(math.isfinite(x) for x in r["orbit_ends"][name]), name


def test_max_fields_are_at_least_the_orbit_end_values(client: TestClient) -> None:
    # The max_* fields are maxima over every kept node, the orbit ends are a subset of the nodes.
    out = post(client, binary(steps_per_orbit=[64, 128]))
    for r in out["runs"]:
        for field, series in MAX_FIELDS.items():
            ends = r["orbit_ends"][series]
            assert r[field] >= max(abs(x) for x in ends), (r["method"], field)


def test_energy_envelope_is_bounded_ordered_and_covers_the_max(client: TestClient) -> None:
    out = post(client, earth(orbits=10, steps_per_orbit=[100, 1000]))
    for r in out["runs"]:
        env = r["energy_envelope"]
        n = len(env["lo"])
        assert 1 <= n <= 200, (r["method"], n)  # plan D8: 200 bins at most
        assert len(env["hi"]) == len(env["t_start"]) == len(env["t_end"]) == n
        assert all(lo <= hi for lo, hi in zip(env["lo"], env["hi"], strict=True))
        assert all(s <= e for s, e in zip(env["t_start"], env["t_end"], strict=True))
        assert all(env["t_end"][i] <= env["t_start"][i + 1] for i in range(n - 1)), (
            "bins overlap or are out of order"
        )
        assert env["t_start"][0] == 0.0
        assert env["t_end"][-1] == rel_approx(r["n_completed"] * r["h"], 1e-12)
        # The bins cover every kept node, so the largest |energy error| over the envelope is the
        # largest over all kept nodes.
        assert (
            max(max(abs(x) for x in env["lo"]), max(abs(x) for x in env["hi"]))
            == r["max_abs_energy_error"]
        ), r["method"]


def test_last_orbit_path_is_decimated_and_near_the_orbit(client: TestClient) -> None:
    out = post(client, binary(steps_per_orbit=[64, 1000]))
    rp, ra = out["orbit"]["periapsis"], out["orbit"]["apoapsis"]
    for r in out["runs"]:
        path = r["last_orbit_path"]
        assert 1 <= len(path["x"]) <= 200, (r["method"], len(path["x"]))
        assert len(path["x"]) == len(path["y"])
        if r["stop_reason"] is None:
            # Each point is an integrated node, within max_position_error of a point on the exact
            # ellipse (triangle inequality), so rp - err <= r <= ra + err; 1e-9 relative slack
            # covers the rounding of r and the bounds.
            err = r["max_position_error"]
            for x, y in zip(path["x"], path["y"], strict=True):
                rad = math.hypot(x, y)
                assert rp - err - 1e-9 * ra <= rad <= ra + err + 1e-9 * ra, r["method"]


def test_exact_path_has_200_points_on_the_ellipse(client: TestClient) -> None:
    body = binary(orbits=1, steps_per_orbit=[64], methods=["velocity_verlet"])
    out = post(client, body)
    path = out["exact_path"]
    assert len(path["x"]) == len(path["y"]) == 200
    # Periapsis on +x (the start), so the conic is r (1 + e cos theta) = p, p = a (1 - e^2), with
    # theta = atan2(y, x). Tolerance: the reference's own rounding is about 1e-12 relative after
    # one orbit (plan R3); its stated allowance is 1e-11 (1 + orbits/10), here 1.1e-11.
    e = 0.5
    p = AU * (1.0 - e * e)
    for x, y in zip(path["x"], path["y"], strict=True):
        rad = math.hypot(x, y)
        theta = math.atan2(y, x)
        assert rad * (1.0 + e * math.cos(theta)) == rel_approx(p, 1.1e-11)
    # The 200 points span the orbit: both sides of the major axis, and both apsides within the
    # sampling (one period in 199 gaps: dM <= 2 pi/199, r within 1e-2 of r_p and 1e-3 of r_a).
    assert min(path["y"]) < 0.0 < max(path["y"])
    radii = [math.hypot(x, y) for x, y in zip(path["x"], path["y"], strict=True)]
    assert min(radii) <= 0.5 * AU * (1 + 1e-2)
    assert max(radii) >= 1.5 * AU * (1 - 1e-3)


def test_growth_fits_name_the_four_quantities_and_are_labelled_observed(
    client: TestClient,
) -> None:
    out = post(client, binary(steps_per_orbit=[8, 64]))
    for r in out["runs"]:
        g = r["growth"]
        assert [x["quantity"] for x in g] == GROWTH_QUANTITIES, r["method"]
        for fit in g:
            assert fit["label"] == "observed (fitted)"
            assert 0 <= fit["n_points"] <= r["orbits_completed"]
            assert (fit["slope"] is None) == (fit["n_points"] < 3), (r["method"], fit)
            if fit["slope"] is not None:
                assert math.isfinite(fit["slope"])
                assert fit["r_squared"] is not None
                assert -1e-12 <= fit["r_squared"] <= 1.0 + 1e-12


def test_checks_are_labelled_and_none_fails_on_an_easy_orbit(client: TestClient) -> None:
    out = post(client, earth())
    ids = [c["id"] for c in out["checks"]]
    for expected in ("IC1", "IC3", "IC4", "IC5"):
        assert expected in ids, expected
    for m in SYMPLECTIC:
        for n_o in (64, 128):
            assert f"IC2_{m}_{n_o}" in ids
    assert [c["id"] for c in out["checks"] if c["passed"] is False] == []


# --- 3. stopped runs (plan D7) ------------------------------------------------------------------


def test_a_coarse_eccentric_run_stops_and_keeps_what_it_completed(client: TestClient) -> None:
    # Measured on the slice 1 core (not guessed): at e = 0.5 and 8 steps per orbit every method
    # stops by escape within 10 orbits (RK4 after 1 orbit, the others in the first).
    body = binary(orbits=10, steps_per_orbit=[8])
    out = post(client, body)
    for r in out["runs"]:
        assert r["stop_reason"] in {"escape", "close_encounter", "diverged"}, r["method"]
        assert r["orbits_completed"] < body["orbits"]
        assert r["n_completed"] < r["n_steps"] == 80
        assert len(r["orbit_ends"]["orbit"]) == r["orbits_completed"] + 1
        assert r["orbit_ends"]["orbit"] == list(range(r["orbits_completed"] + 1))
        # a full orbit is 8 steps, so orbits_completed = floor(n_completed / 8)
        assert r["orbits_completed"] == r["n_completed"] // 8
        for fit in r["growth"]:
            assert fit["slope"] is None  # fewer than 3 orbit ends
        for f in MAX_FIELDS:
            assert math.isfinite(r[f])
            assert r[f] >= 0.0
        assert len(r["last_orbit_path"]["x"]) <= 200
        assert len(r["energy_envelope"]["lo"]) <= 200


def test_rk4_at_8_steps_on_e_0_5_stops_by_escape(client: TestClient) -> None:
    out = post(client, binary(orbits=10, steps_per_orbit=[8], methods=["rk4"]))
    r = out["runs"][0]
    assert r["stop_reason"] == "escape"
    assert r["orbits_completed"] < 10
    # escape: the last kept node is still bound, so its energy error is below +1 (E_n < 0)
    assert r["orbit_ends"]["energy_error"][-1] < 1.0


# --- 4. independent physics on the response (plan R1, R2, R4) ----------------------------------


def test_symplectic_angular_momentum_stays_within_the_rounding_allowance(
    client: TestClient,
) -> None:
    # R1 (proved): symplectic Euler and velocity Verlet keep L = x vy - y vx exactly in real
    # arithmetic; the drift is rounding only. Allowance 1e2 eps sqrt(n) (plan Tolerances, a
    # random-walk allowance; reviewers measured 27-79 eps at N_o = 1000).
    out = post(client, binary(orbits=10, steps_per_orbit=[64, 1000], methods=sorted(SYMPLECTIC)))
    for r in out["runs"]:
        assert r["stop_reason"] is None, r
        allowance = 1e2 * EPS * math.sqrt(r["n_completed"])
        assert r["max_abs_angular_momentum_error"] <= allowance, (r["method"], r["steps_per_orbit"])


def test_euler_gains_energy_and_angular_momentum_every_orbit(client: TestClient) -> None:
    # R2 (proved per step): L_{n+1} = L_n + h^2 (v x a), and v x a > 0 on an anticlockwise orbit,
    # so Euler's L error is positive and grows; its energy grows like t (R4, observed short-time).
    body = earth(orbits=10, steps_per_orbit=[100], methods=["euler"])
    r = post(client, body)["runs"][0]
    assert r["stop_reason"] is None
    e_err = r["orbit_ends"]["energy_error"]
    l_err = r["orbit_ends"]["angular_momentum_error"]
    for k in range(1, len(e_err)):
        assert e_err[k] > e_err[k - 1], k  # observed in these runs (slice 1: 0.35, 0.44, ...)
        assert l_err[k] > l_err[k - 1], k
        assert e_err[k] > 0.0
        assert l_err[k] > 0.0


def test_rk4_energy_drift_is_linear_in_time(client: TestClient) -> None:
    # R4 (observed): RK4's energy error drifts secularly, like t. At N_o = 100 on a near circle
    # the slice 1 core measured 1.71e-7 per orbit to 3 figures for 10 orbits; 5 % allows for the
    # small oscillation within an orbit.
    body = earth(orbits=10, steps_per_orbit=[100], methods=["rk4"])
    r = post(client, body)["runs"][0]
    e_err = r["orbit_ends"]["energy_error"]
    for k in range(2, 11):
        assert e_err[k] / e_err[1] == pytest.approx(k, rel=0.05), k


def test_symplectic_energy_error_stays_far_below_eulers(client: TestClient) -> None:
    # R4 (observed in these runs, not proved here): the symplectic methods' energy error stays
    # bounded while Euler's grows. The slice 1 core measured the max over all nodes at 10 orbits,
    # 100 steps: Euler 0.67, symplectic Euler 4.4e-3, velocity Verlet 7.0e-5. A factor 20 keeps a
    # margin of 7 on the closer pair.
    out = post(client, earth(orbits=10, steps_per_orbit=[100]))
    euler = run_of(out, "euler", 100)["max_abs_energy_error"]
    for m in SYMPLECTIC:
        assert run_of(out, m, 100)["max_abs_energy_error"] * 20 < euler, m


def test_more_steps_give_a_smaller_position_error_for_verlet(client: TestClient) -> None:
    # Second order: 8 times more steps cuts the error by about 64; at least 10 is asked (observed).
    out = post(client, binary(orbits=2, steps_per_orbit=[128, 1024], methods=["velocity_verlet"]))
    coarse = run_of(out, "velocity_verlet", 128)["max_position_error"]
    fine = run_of(out, "velocity_verlet", 1024)["max_position_error"]
    assert fine * 10 < coarse


# --- 5. registry: stored inputs, summary, tolerance rules (plan D10) ---------------------------


def record_of(client: TestClient, payload: dict[str, Any]) -> tuple[Any, dict[str, Any]]:
    out = post(client, {**payload, "save_experiment": True})
    record = client.get(f"{LOG}/{out['metadata']['run_id']}").json()
    return out, record


def rule(rules: dict[str, Any], field: str) -> Any:
    matching = [p for p in rules if fnmatch.fnmatchcase(field, p)]
    assert len(matching) == 1, (field, matching)
    return rules[matching[0]]


SUMMARY_CASES = [
    earth(),
    binary(orbits=10, steps_per_orbit=[8, 64]),  # stopped runs among them
]


@pytest.mark.parametrize("payload", SUMMARY_CASES)
def test_stored_inputs_and_summary_have_the_planned_shape(
    client: TestClient, payload: dict[str, Any]
) -> None:
    out, record = record_of(client, payload)
    assert record["model_id"] == MODEL_ID
    expected_inputs = {k: v for k, v in payload.items() if k != "save_experiment"}
    assert record["inputs"] == expected_inputs
    s = record["summary"]
    assert set(s) == {"e", "period", "runs"}
    assert s["e"] == out["orbit"]["e"]
    assert s["period"] == out["orbit"]["period"]
    keys = [f"{r['method']}@{r['steps_per_orbit']}" for r in out["runs"]]
    assert set(s["runs"]) == set(keys)
    for r, key in zip(out["runs"], keys, strict=True):
        assert set(s["runs"][key]) == RUN_FIELDS, key
        for f in RUN_FIELDS:
            assert s["runs"][key][f] == r[f], (key, f)


@pytest.mark.parametrize("payload", SUMMARY_CASES)
def test_every_summary_field_has_exactly_one_rule(
    client: TestClient, payload: dict[str, Any]
) -> None:
    _, record = record_of(client, payload)
    entry = get_entry(MODEL_ID)
    assert entry is not None
    rules = entry.tolerances(record["inputs"], record["summary"])
    fields = flat(record["summary"])
    for field in fields:
        r = rule(rules, field)
        assert r.reason, field
        assert math.isfinite(r.relative), field
        assert math.isfinite(r.absolute), field
    for pattern in rules:  # no dead rule
        assert any(fnmatch.fnmatchcase(f, pattern) for f in fields), pattern
    a = closed_form(record["inputs"])["a"]
    orbits = record["inputs"]["orbits"]
    # the rule's a is the same closed form up to a few roundings times kappa <= 3: 1e-12 is ample
    tight = 1e-12
    assert (rule(rules, "e").relative, rule(rules, "e").absolute) == (0.0, 1e-9)
    assert rule(rules, "period").relative == 1e-9
    for key in record["summary"]["runs"]:
        p = f"runs.{key}."
        for f in ("n_completed", "orbits_completed", "stop_reason"):
            assert (rule(rules, p + f).relative, rule(rules, p + f).absolute) == (0.0, 0.0), f
        pos = rule(rules, p + "max_position_error")
        assert pos.relative == 1e-9
        # plan R3: the reference's own allowance, 1e-11 (1 + orbits/10) of the orbit's size a
        assert pos.absolute == rel_approx(1e-11 * (1 + orbits / 10) * a, tight)
        for f in ("max_abs_energy_error", "max_abs_angular_momentum_error", "max_lrl_error"):
            r = rule(rules, p + f)
            assert (r.relative, r.absolute) == (1e-9, 1e-12), f


def test_the_rules_are_rebuilt_from_inputs_not_from_the_stored_summary(
    client: TestClient,
) -> None:
    _, record = record_of(client, earth())
    entry = get_entry(MODEL_ID)
    assert entry is not None
    rules = entry.tolerances(record["inputs"], record["summary"])
    fields = flat(record["summary"])
    tampered_summary = {
        "e": "x",
        "period": 10**400,
        "runs": {k: {"max_position_error": 1e300} for k in record["summary"]["runs"]},
    }
    tampered = entry.tolerances(record["inputs"], tampered_summary)
    for field in fields:
        assert (rule(tampered, field).relative, rule(tampered, field).absolute) == (
            rule(rules, field).relative,
            rule(rules, field).absolute,
        ), field


def test_headline_is_a_non_empty_line(client: TestClient) -> None:
    _, record = record_of(client, earth())
    entry = get_entry(MODEL_ID)
    assert entry is not None
    headline = entry.headline(record["summary"])
    assert isinstance(headline, str)
    assert headline.strip()
    assert "\n" not in headline
    assert record["headline"] == headline


def test_energy_growth_is_fitted_on_each_orbits_largest_error(client: TestClient) -> None:
    # Review fix (4.4): a symplectic method's energy error swings within every orbit and is
    # near its smallest at the orbit end, so a fit on orbit-end values alone mistook the
    # band's tiny end values for growth. The fit now uses each orbit's largest |error|.
    # Reference (independent of the code): backward error analysis (Hairer, Lubich and
    # Wanner, Geometric Numerical Integration, ch. IX) predicts no secular energy drift for
    # a symplectic method, so the per-orbit maximum stays near one level (slope near 0);
    # RK4 is not symplectic and its small per-step energy errors add up, so its error grows
    # linearly in t (slope near 1). Euler is left out: at 100 steps per orbit its error is
    # already of order 1 after one orbit and saturates, so no clean power law is expected.
    # The bounds 0.3 and 0.7 leave room for start-up transients over 40 orbits; they decide
    # the two behaviours apart.
    out = post(client, earth(orbits=40, steps_per_orbit=[100]))
    slope = {
        r["method"]: next(g["slope"] for g in r["growth"] if g["quantity"] == "energy")
        for r in out["runs"]
    }
    for m in SYMPLECTIC:
        assert slope[m] is not None, m
        assert abs(slope[m]) < 0.3, (m, slope[m])
    assert slope["rk4"] is not None
    assert slope["rk4"] > 0.7, slope["rk4"]
