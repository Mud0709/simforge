"""Taxes, subsidies and price controls (Track A, A3) over HTTP: contract, refusals, record.

Expected numbers are the plan's hand-worked table (Qd = 1000 - 50P, Qs = -200 + 100P; P* 8,
Q* 600), independent of the code under test; every value is exact in floats, so the HTTP
round trip must reproduce it exactly. Replay and the registry are covered for every model by
test_replay.py and test_registry.py.
"""

from __future__ import annotations

import json
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.approx import rel_approx

BASE = "/api/v1/foundations/economy/intervention"
URL = f"{BASE}/simulate"


def strict(text: str) -> Any:
    return json.loads(text, parse_constant=lambda c: pytest.fail(f"non-finite literal {c}"))


def check_passed(c: dict[str, Any]) -> bool | None:
    if "status" in c:
        return {"pass": True, "fail": False}.get(c["status"])
    return c["passed"]


def test_default_run_and_its_record(client: TestClient) -> None:
    r = client.post(URL, json={"save_experiment": True})
    assert r.status_code == 200
    body = strict(r.text)
    assert body["model"]["id"] == "economy.foundations.intervention"
    after = body["after"]
    assert (after["consumer_price"], after["producer_price"]) == (10.0, 7.0)
    assert after["quantity_traded"] == 500.0
    assert after["government_balance"] == 1500.0
    assert after["deadweight_loss"] == 150.0
    assert body["before"]["total_welfare"] == 5400.0
    assert body["binding"] is True
    assert body["allocation"] == "under"
    assert body["floor_loss"] is None
    # (Pc - P*)/t = 2/3: one rounded division of exact values, within 1u; 4u leaves room
    # for another order of evaluation.
    assert body["incidence"]["consumer_share"] == rel_approx(2 / 3, 4 * 2.0**-53)
    assert body["parameters"]["intervention"] == {
        "kind": "tax",
        "per_unit": 3.0,
        "levied_on": "sellers",
    }
    assert "save_experiment" not in body["parameters"]
    assert body["checks"]
    assert all(check_passed(c) is True for c in body["checks"])
    record = client.get(f"/api/v1/experiments/{body['metadata']['run_id']}").json()
    assert record["model_id"] == "economy.foundations.intervention"
    assert record["inputs"]["intervention"]["kind"] == "tax"
    assert "save_experiment" not in record["inputs"]
    listed = client.get("/api/v1/experiments", params={"lab": "economy"}).json()
    assert body["metadata"]["run_id"] in json.dumps(listed)


def test_info(client: TestClient) -> None:
    info = client.get(f"{BASE}/info").json()
    assert info["id"] == "economy.foundations.intervention"
    assert info["version"] == "1.0.0"


ROWS = [
    # intervention, (Pc, Pp, traded, government balance, DWL)
    ({"kind": "subsidy", "per_unit": 3.0, "levied_on": "sellers"}, (6, 9, 700, -2100, 150)),
    ({"kind": "price_ceiling", "price": 6.0}, (6, 6, 400, 0, 600)),
    ({"kind": "price_floor", "price": 10.0}, (10, 10, 500, -3000, 2700)),
]


@pytest.mark.parametrize(("iv", "want"), ROWS)
def test_the_other_table_rows(
    client: TestClient, iv: dict[str, Any], want: tuple[int, ...]
) -> None:
    body = strict(client.post(URL, json={"intervention": iv}).text)
    a = body["after"]
    got = (a["consumer_price"], a["producer_price"], a["quantity_traded"],
           a["government_balance"], a["deadweight_loss"])  # fmt: skip
    assert got == tuple(float(v) for v in want)
    assert all(check_passed(c) is True for c in body["checks"])


def test_floor_reports_its_two_losses(client: TestClient) -> None:
    body = strict(client.post(URL, json={"intervention": ROWS[2][0]}).text)
    assert body["floor_loss"] == {"lost_consumption": 150.0, "wasted_production": 2550.0}
    assert body["incidence"] is None


def test_a_ceiling_above_the_equilibrium_does_not_bind(client: TestClient) -> None:
    body = strict(client.post(URL, json={"intervention": {"kind": "price_ceiling",
                                                          "price": 9.0}}).text)  # fmt: skip
    assert body["binding"] is False
    assert body["allocation"] == "none"
    assert body["after"] == body["before"]


@pytest.mark.parametrize("kind", ["tax", "subsidy"])
def test_levied_on_buyers_gives_the_same_numbers(client: TestClient, kind: str) -> None:
    # On the defaults both sides solve to the same exact floats (P = 10/7 or 6/9).
    def after(side: str) -> dict[str, Any]:
        iv = {"kind": kind, "per_unit": 3.0, "levied_on": side}
        return strict(client.post(URL, json={"intervention": iv}).text)["after"]

    assert after("buyers") == after("sellers")


@pytest.mark.parametrize(
    ("iv", "fragments"),
    [
        # The limit each rule implies on the defaults: tax < (8 - 2)*150/50 = 18,
        # subsidy < 8*150/100 = 12, ceiling > the supply start price 2, floor < choke 20.
        ({"kind": "tax", "per_unit": 20.0, "levied_on": "sellers"}, ("tax", "18")),
        ({"kind": "subsidy", "per_unit": 15.0, "levied_on": "buyers"}, ("subsidy", "12")),
        ({"kind": "price_ceiling", "price": 1.0}, ("ceiling", "2")),
        ({"kind": "price_floor", "price": 25.0}, ("floor", "20")),
    ],
)
def test_domain_refusals_say_what_to_change(
    client: TestClient, iv: dict[str, Any], fragments: tuple[str, str]
) -> None:
    r = client.post(URL, json={"intervention": iv})
    assert r.status_code == 422
    text = r.text.lower()
    assert all(f in text for f in fragments), r.text


@pytest.mark.parametrize(
    ("bad", "fragment"),
    [
        ({"intervention": {"kind": "quota", "per_unit": 1.0}}, "kind"),
        ({"intervention": {"kind": "tax", "per_unit": 0.0, "levied_on": "sellers"}}, "greater"),
        ({"intervention": {"kind": "price_floor", "price": 2e6}}, "less than"),
        ({"demand_slope": 0}, "greater than or equal"),
        ({"extra": 1}, "Extra inputs"),
    ],
)
def test_schema_refusals(client: TestClient, bad: dict[str, Any], fragment: str) -> None:
    r = client.post(URL, json=bad)
    assert r.status_code == 422
    assert fragment in r.text


@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity", "1e999"])
@pytest.mark.parametrize(
    "template",
    [
        '{{"demand_intercept": {x}}}',
        '{{"intervention": {{"kind": "tax", "per_unit": {x}, "levied_on": "sellers"}}}}',
        '{{"intervention": {{"kind": "price_ceiling", "price": {x}}}}}',
    ],
)
def test_non_finite_numbers_are_refused(client: TestClient, literal: str, template: str) -> None:
    r = client.post(
        URL,
        content=template.format(x=literal),
        headers={"content-type": "application/json"},
    )
    assert r.status_code == 422
