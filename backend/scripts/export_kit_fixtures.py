"""Write real responses of the kit modules for the frontend's tests.

    uv run python scripts/export_kit_fixtures.py

Each case is a request sent through the API; what the page says about its answer is then tested
in ``frontend/src/lib/foundations/kit``. Ids, times and timings are fixed, so a rerun only
changes the file when a result changes.
"""

import json
import tempfile
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from simforge.config import Settings
from simforge.main import create_app

OUT = Path(__file__).parents[2] / "frontend/src/lib/foundations/kit/fixtures.json"

E = "economy/"
CASES: list[tuple[str, str, dict[str, Any]]] = [
    ("externalities: default", E + "externalities", {}),
    ("externalities: right tax", E + "externalities", {"policy": "tax"}),
    ("externalities: small tax", E + "externalities", {"policy": "tax", "policy_rate": 1}),
    ("externalities: huge tax", E + "externalities", {"policy": "tax", "policy_rate": 9}),
    ("externalities: twice the tax", E + "externalities", {"policy": "tax", "policy_rate": 6}),
    ("externalities: wrong subsidy", E + "externalities", {"policy": "subsidy"}),
    ("externalities: permits", E + "externalities", {"policy": "permits"}),
    (
        "externalities: right permits",
        E + "externalities",
        {"policy": "permits", "permit_quantity": 500},
    ),
    (
        "externalities: loose permits",
        E + "externalities",
        {"policy": "permits", "permit_quantity": 700},
    ),
    ("externalities: help", E + "externalities", {"externality": "positive_consumption"}),
    (
        "externalities: small subsidy",
        E + "externalities",
        {"externality": "positive_production", "policy": "subsidy", "policy_rate": 1},
    ),
    ("ad-as: default", E + "ad-as", {}),
    ("ad-as: bottleneck", E + "ad-as", {"government_change": 150}),
    ("ad-as: to full", E + "ad-as", {"government_change": 400}),
    ("ad-as: from full", E + "ad-as", {"consumption": 770, "government_change": -400}),
    ("ad-as: full", E + "ad-as", {"consumption": 770}),
    (
        "ad-as: costs at full",
        E + "ad-as",
        {"consumption": 770, "government_change": 0, "cost_shock": 5},
    ),
    ("ad-as: less", E + "ad-as", {"government_change": -50}),
    ("ad-as: long run", E + "ad-as", {"supply_model": "neoclassical"}),
    ("ad-as: costs", E + "ad-as", {"government_change": 0, "cost_shock": 10}),
    ("ad-as: nothing", E + "ad-as", {"government_change": 0}),
    ("ad-as: both", E + "ad-as", {"cost_shock": 10}),
    ("exchange-rate: default", E + "exchange-rate", {}),
    ("exchange-rate: imports", E + "exchange-rate", {"demand_shift": 0, "supply_shift": 128}),
    ("exchange-rate: fixed", E + "exchange-rate", {"system": "fixed"}),
    ("exchange-rate: fixed weak", E + "exchange-rate", {"system": "fixed", "demand_shift": -128}),
    ("exchange-rate: nothing", E + "exchange-rate", {"demand_shift": 0}),
    ("trade: default", E + "trade", {}),
    ("trade: tariff", E + "trade", {"policy": "tariff"}),
    ("trade: quota", E + "trade", {"policy": "quota"}),
    ("trade: subsidy", E + "trade", {"policy": "subsidy"}),
    ("trade: exporter", E + "trade", {"world_price": 10}),
    ("trade: exporter subsidy", E + "trade", {"world_price": 10, "policy": "subsidy"}),
    ("trade: no imports", E + "trade", {"policy": "quota", "quota": 0}),
    ("trade: high tariff", E + "trade", {"policy": "tariff", "tariff": 5}),
    ("gdp: default", E + "gdp", {}),
    ("gdp: better off", E + "gdp", {"deflator_2": 100}),
    ("gdp: nothing", E + "gdp", {"nominal_gdp_2": 500, "deflator_2": 100}),
    ("gdp: small prices", E + "gdp", {"nominal_gdp_2": 2000, "deflator_2": 100.5}),
    ("gdp: same people", E + "gdp", {"population_2": 50}),
]


def main() -> None:
    runs = {}
    with (
        tempfile.TemporaryDirectory() as folder,
        TestClient(create_app(Settings(db_path=Path(folder) / "runs.sqlite3"))) as client,
    ):
        for name, path, request in CASES:
            response = client.post(f"/api/v1/foundations/{path}/simulate", json=request)
            assert response.status_code == 200, (name, response.text)
            body = response.json()
            body["metadata"] |= {
                "run_id": name,
                "created_at": "2026-01-01T00:00:00Z",
                "elapsed_ms": 1,
                "python_version": "3.12",
                "platform": "test",
            }
            runs[name] = body
    OUT.write_text(json.dumps(runs, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
