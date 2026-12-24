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
P = "physics/"
Q = "quant/"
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
    (
        "ad-as: long run, above",
        E + "ad-as",
        {"supply_model": "neoclassical", "government_change": 400},
    ),
    (
        "ad-as: long run, level",
        E + "ad-as",
        {"supply_model": "neoclassical", "government_change": 270},
    ),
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
    ("slope: default", P + "slope", {}),
    ("slope: rests", P + "slope", {"slope_angle": 15}),
    ("slope: flat", P + "slope", {"slope_angle": 0}),
    ("slope: held", P + "slope", {"push": 30}),
    ("slope: up", P + "slope", {"push": 60}),
    ("slope: weak push", P + "slope", {"push": 5}),
    ("slope: lifts", P + "slope", {"slope_angle": 40, "push": 25, "push_angle": 60}),
    ("slope: tipped", P + "slope", {"slope_angle": 20, "push": 20, "push_angle": 85}),
    ("slope: pushed flat", P + "slope", {"slope_angle": 0, "push": 30}),
    (
        "slope: ice",
        P + "slope",
        {"static_friction": 0, "dynamic_friction": 0},
    ),
    ("energy: default", P + "energy", {}),
    ("energy: smooth", P + "energy", {"resistance": 0}),
    ("energy: rolls back", P + "energy", {"resistance": 6}),
    (
        "energy: stops",
        P + "energy",
        {"shape": "straight", "resistance": 40, "start_speed": 6},
    ),
    ("energy: stuck", P + "energy", {"shape": "straight", "resistance": 10}),
    ("energy: motor", P + "energy", {"situation": "motor"}),
    ("standing-waves: default", P + "standing-waves", {}),
    (
        "standing-waves: closed",
        P + "standing-waves",
        {"medium": "closed_pipe", "length": 0.85, "wave_speed": 340, "harmonic": 1},
    ),
    ("standing-waves: open", P + "standing-waves", {"medium": "open_pipe", "harmonic": 1}),
    ("doppler: default", P + "doppler", {}),
    ("doppler: away", P + "doppler", {"direction": "away"}),
    ("doppler: listener", P + "doppler", {"case": "observer"}),
    ("doppler: light", P + "doppler", {"case": "light", "direction": "away"}),
    ("doppler: still", P + "doppler", {"speed": 0}),
    ("heating: default", P + "heating", {}),
    ("heating: melting", P + "heating", {"time": 100}),
    ("heating: from liquid", P + "heating", {"start_temperature": 20, "time": 60}),
    ("heating: steam", P + "heating", {"start_temperature": 110, "time": 60}),
    ("gas-laws: default", P + "gas-laws", {}),
    ("gas-laws: expand", P + "gas-laws", {"new_volume": 4}),
    ("gas-laws: pressure", P + "gas-laws", {"keep": "pressure", "new_volume": 3}),
    ("gas-laws: cool", P + "gas-laws", {"keep": "pressure"}),
    ("gas-laws: volume", P + "gas-laws", {"keep": "volume"}),
    ("gas-laws: nothing", P + "gas-laws", {"new_volume": 2}),
    ("circuits: default", P + "circuits", {}),
    ("circuits: series", P + "circuits", {"layout": "series", "internal_resistance": 3}),
    (
        "circuits: two equal",
        P + "circuits",
        {"layout": "series", "resistance_1": 6, "resistance_2": 12},
    ),
    ("doppler: fast", P + "doppler", {"speed": 300}),
    ("circuits: parallel", P + "circuits", {"layout": "parallel", "internal_resistance": 0}),
    ("correlation: default", Q + "correlation", {}),
    ("correlation: outside", Q + "correlation", {"known": 20}),
    ("correlation: x from y", Q + "correlation", {"predict": "x", "known": 60}),
    ("correlation: flat", Q + "correlation", {"y": [5] * 8}),
    ("correlation: none", Q + "correlation", {"x": [1, 2, 3, 4], "y": [2, 1, 1, 2], "known": 2}),
    ("correlation: exact", Q + "correlation", {"x": [1, 2, 4], "y": [7, 5, 1], "known": 3}),
    ("correlation: loose", Q + "correlation", {"y": [60, 48, 70, 51, 66, 49, 77, 62]}),
    ("correlation: nearly one", Q + "correlation", {"y": [1.1, 2, 3, 4, 5, 6, 7, 8]}),
    (
        "correlation: tiny",
        Q + "correlation",
        {"y": [2e-9, 1e-9, 3e-9, 5e-9, 4e-9, 7e-9, 6e-9, 8e-9]},
    ),
    (
        "correlation: odd point",
        Q + "correlation",
        {"x": [1, 1, 2, 2, 3, 3, 40], "y": [9, 1, 8, 2, 9, 1, 2], "known": 40},
    ),
    ("distributions: default", Q + "distributions", {}),
    ("distributions: few", Q + "distributions", {"tries": 10}),
    ("distributions: guessing", Q + "distributions", {"chance": 0.25, "least": 5, "most": 10}),
    ("distributions: one count", Q + "distributions", {"least": 1, "most": 1}),
    ("distributions: certain", Q + "distributions", {"chance": 0, "least": 0, "most": 3}),
    ("distributions: normal", Q + "distributions", {"kind": "normal"}),
    ("distributions: tail", Q + "distributions", {"kind": "normal", "low": 300, "high": 400}),
    ("distributions: rare", Q + "distributions", {"least": 10, "most": 10, "tries": 10, "seed": 5}),
    ("distributions: usual", Q + "distributions", {"kind": "normal", "low": 146, "high": 194}),
    ("waves: default", P + "waves", {}),
    ("waves: in step", P + "waves", {"place": 1, "kind": "longitudinal"}),
    ("waves: between", P + "waves", {"place": 0.6}),
    ("waves: source", P + "waves", {"place": 0}),
    ("springs: default", P + "springs", {}),
    ("springs: launch", P + "springs", {"situation": "launch"}),
    ("springs: slack", P + "springs", {"situation": "launch", "squeeze": 0}),
    ("fluid: default", P + "fluid", {}),
    (
        "fluid: rises",
        P + "fluid",
        {"ball_density": 1.2, "fluid_density": 1000, "viscosity": 0.001, "radius": 0.05},
    ),
    ("fluid: floats", P + "fluid", {"ball_density": 1260}),
    ("fluid: too fast", P + "fluid", {"fluid_density": 1000, "viscosity": 0.001}),
    ("resistance: default", P + "resistance", {}),
    ("resistance: thermistor", P + "resistance", {"kind": "thermistor"}),
    ("resistance: room", P + "resistance", {"kind": "thermistor", "temperature": 25}),
    ("resistance: light", P + "resistance", {"kind": "light", "measure": "sensor"}),
    ("background: default", P + "background", {}),
    ("background: none", P + "background", {"background_rate": 0}),
    ("background: tiny", P + "background", {"background_rate": 0.001}),
    ("background: drowned", P + "background", {"source_rate": 40}),
    ("background: chain", P + "background", {"kind": "chain"}),
    ("background: short daughter", P + "background", {"kind": "chain", "daughter_half_life": 0.5}),
    ("interference: default", P + "interference", {}),
    ("interference: dark", P + "interference", {"screen_place": 2.532}),
    ("interference: middle", P + "interference", {"screen_place": 0}),
    ("interference: between", P + "interference", {"screen_place": 1.266}),
    (
        "interference: missing",
        P + "interference",
        {"slit_gap": 0.3, "slit_width": 0.1, "screen_place": 12.66},
    ),
    ("interference: dim", P + "interference", {"slit_width": 0.08, "screen_place": 10.1}),
    ("interference: speakers", P + "interference", {"waves": "sound"}),
    (
        "interference: one speaker",
        P + "interference",
        {"waves": "sound", "speaker_gap": 0.1, "listener": 1},
    ),
    ("interference: loud", P + "interference", {"waves": "sound", "listener": 1.164}),
    ("monetary-policy: default", E + "monetary-policy", {}),
    ("monetary-policy: rise", E + "monetary-policy", {"rate_change": 2}),
    ("monetary-policy: none", E + "monetary-policy", {"rate_change": 0}),
    ("monetary-policy: money", E + "monetary-policy", {"policy": "money"}),
    ("monetary-policy: floor", E + "monetary-policy", {"rate_change": -8}),
    (
        "monetary-policy: trap",
        E + "monetary-policy",
        {"starting_rate": 0, "expected_inflation": 1},
    ),
    ("monetary-policy: worried", E + "monetary-policy", {"confidence": 0}),
    ("monetary-policy: unmoved", E + "monetary-policy", {"confidence": 0, "rate_change": 1}),
    ("monetary-policy: shy", E + "monetary-policy", {"confidence": 40}),
    (
        "monetary-policy: too hot",
        E + "monetary-policy",
        {"supply_model": "neoclassical", "spending": 1100, "rate_change": 1},
    ),
    ("monetary-policy: closes", E + "monetary-policy", {"rate_change": -2.6}),
    ("monetary-policy: full", E + "monetary-policy", {"spending": 1100, "rate_change": 1}),
    ("monetary-policy: spare", E + "monetary-policy", {"spending": 700}),
    ("probability: default", Q + "probability", {}),
    ("probability: common", Q + "probability", {"base": 0.5}),
    ("probability: useless", Q + "probability", {"false_alarm": 0.9}),
    ("probability: table", Q + "probability", {"kind": "table"}),
    (
        "probability: independent",
        Q + "probability",
        {"kind": "table", "both": 15, "only_a": 15, "only_b": 25, "neither": 25},
    ),
    ("probability: less", Q + "probability", {"kind": "table", "both": 5}),
    ("probability: never", Q + "probability", {"kind": "table", "both": 0}),
    ("probability: three", Q + "probability", {"kind": "three"}),
    ("probability: even", Q + "probability", {"base": 0.1, "false_alarm": 0.1}),
    ("probability: rare", Q + "probability", {"base": 0.0001, "false_alarm": 0.0001}),
    ("probability: bad", Q + "probability", {"base": 0.9, "hit": 0.05, "false_alarm": 0.9}),
    (
        "probability: many",
        Q + "probability",
        {"kind": "table", "both": 1800, "only_a": 1200, "only_b": 2200, "neither": 2800},
    ),
    (
        "probability: one unmoved",
        Q + "probability",
        {"kind": "three", "share_2": 0.25, "chance_1": 0.02, "chance_2": 0.01, "chance_3": 0.03},
    ),
    ("probability: shared", Q + "probability", {"kind": "three", "chance_3": 0.03}),
    ("commons: default", E + "commons", {}),
    ("commons: limit", E + "commons", {"policy": "limit"}),
    ("commons: loose", E + "commons", {"policy": "limit", "licences": 30}),
    ("commons: closed", E + "commons", {"policy": "limit", "licences": 0}),
    ("commons: few", E + "commons", {"policy": "limit", "licences": 5}),
    ("commons: many", E + "commons", {"policy": "limit", "licences": 18}),
    ("commons: tax", E + "commons", {"policy": "tax"}),
    ("commons: small tax", E + "commons", {"policy": "tax", "tax": 2000}),
    ("commons: huge tax", E + "commons", {"policy": "tax", "tax": 20000}),
    ("commons: dear boats", E + "commons", {"boat_cost": 25000}),
    ("commons: dear fish", E + "commons", {"price": 8000}),
    ("phillips: default", E + "phillips", {}),
    ("phillips: cut", E + "phillips", {"unemployment_wanted": 7}),
    ("phillips: stay", E + "phillips", {"unemployment_wanted": 5}),
    ("phillips: flat", E + "phillips", {"slope": 0}),
    ("phillips: cost", E + "phillips", {"event": "cost"}),
    ("phillips: cost, same jobs", E + "phillips", {"event": "cost", "unemployment_cost": 5}),
    (
        "phillips: no cost",
        E + "phillips",
        {"event": "cost", "cost_push": 0, "unemployment_cost": 5},
    ),
    ("phillips: falling", E + "phillips", {"unemployment_wanted": 9}),
    ("expected-value: default", Q + "expected-value", {}),
    ("expected-value: fair", Q + "expected-value", {"price": 2.35}),
    ("expected-value: good", Q + "expected-value", {"price": 2}),
    ("expected-value: short", Q + "expected-value", {"games": 10}),
    ("expected-value: free", Q + "expected-value", {"price": 0}),
    ("expected-value: sure", Q + "expected-value", {"chance_1": 0, "chance_2": 1, "chance_3": 0}),
    (
        "expected-value: long shot",
        Q + "expected-value",
        {"chance_1": 0.999, "chance_2": 0, "chance_3": 0, "prize_4": 2000},
    ),
    ("sampling: default", Q + "sampling", {}),
    ("sampling: convenience", Q + "sampling", {"method": "convenience"}),
    ("sampling: quota", Q + "sampling", {"method": "quota"}),
    ("sampling: stratified", Q + "sampling", {"method": "stratified"}),
    ("sampling: systematic", Q + "sampling", {"method": "systematic"}),
    ("sampling: small", Q + "sampling", {"sample_size": 4}),
    ("sampling: large", Q + "sampling", {"sample_size": 500}),
    (
        "sampling: alike",
        Q + "sampling",
        {"difference": 0, "easy_extra": 0, "method": "convenience"},
    ),
    ("sampling: same", Q + "sampling", {"difference": 0, "easy_extra": 0, "spread": 0}),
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
