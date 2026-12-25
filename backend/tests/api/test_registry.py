"""The model registry: one entry per model, and stored inputs rebuild the same computation.

The expected values are the records the live endpoints stored, so the test checks that a
replay would ask exactly the question the original run asked (same inputs, same hash).
"""

from __future__ import annotations

import base64
from typing import Any

import pytest
from fastapi.testclient import TestClient

from simforge.api.registry import ENTRIES, get_entry
from simforge.core.reproducibility import input_hash
from simforge.quant.data.recipe import RECIPE_SUPPLIED

UPLOAD = b"a,b,d\n1,x,2024-01-02\n2.5,y,\n,x,2024-03-01\n"

CASES: list[tuple[str, str, dict[str, Any], bytes | None]] = [
    (
        "physics.projectile",
        "/api/v1/physics/projectile/simulate",
        {"parameters": {"drag_coefficient": 0.3, "launch_angle_deg": 30}},
        None,
    ),
    (
        "physics.projectile.integrators",
        "/api/v1/physics/projectile/integrators",
        {"dt_values": [0.1, 0.05, 0.025], "methods": ["rk4", "euler"]},
        None,
    ),
    (
        "physics.projectile.angle_sweep",
        "/api/v1/physics/projectile/angle-sweep",
        {"parameters": {"drag_coefficient": 0.2, "launch_angle_deg": 10}, "n_angles": 31},
        None,
    ),
    (
        "economy.solow",
        "/api/v1/economy/solow/simulate",
        {"policy": {"policy_year": 5, "new_savings_rate": 0.25}, "horizon_years": 40},
        None,
    ),
    (
        "quant.dataset_profile",
        "/api/v1/quant/datasets/profile",
        {
            "source": {"kind": "sample", "sample_id": "messy_survey"},
            "options": {"missing_markers": ["NA"]},
        },
        None,
    ),
    (
        "quant.dataset_profile",
        "/api/v1/quant/datasets/profile",
        {
            "source": {"kind": "upload", "content_base64": base64.b64encode(UPLOAD).decode()},
            "options": {"column_types": [{"column": 0, "type": "categorical"}]},
        },
        UPLOAD,
    ),
    # Appended, not inserted: other tests index the cases above by position.
    (
        "physics.projectile.quadratic_drag",
        "/api/v1/physics/projectile/quadratic-drag/simulate",
        {"parameters": {"drag_constant": 0.02, "launch_angle_deg": 30}},
        None,
    ),
    (
        "physics.projectile.quadratic_angle_sweep",
        "/api/v1/physics/projectile/quadratic-drag/angle-sweep",
        {
            "parameters": {"drag_constant": 0.02, "launch_height": 2.0, "launch_angle_deg": 10},
            "solver": {"method": "RK45"},
            "n_angles": 31,
        },
        None,
    ),
    (
        "physics.oscillator",
        "/api/v1/physics/oscillator/simulate",
        {
            "parameters": {"drive_amplitude": 1.0, "drive_angular_frequency": 4.0},
            "n_samples": 201,
        },
        None,
    ),
    (
        "physics.oscillator.integrators",
        "/api/v1/physics/oscillator/integrators",
        {
            "parameters": {"initial_displacement": 0.05, "initial_velocity": 0.2},
            "dt_values": [0.04, 0.02, 0.01, 0.005],
            "methods": ["velocity_verlet", "euler"],
            "periods": 10,
        },
        None,
    ),
    (
        "physics.oscillator.resonance_sweep",
        "/api/v1/physics/oscillator/resonance-sweep",
        {
            "parameters": {"damping_coefficient": 2.0, "omega_min": 1.0, "omega_max": 10.0},
            "solver": {"method": "RK45"},
            "n_frequencies": 5,
        },
        None,
    ),
    (
        "economy.multiplier",
        "/api/v1/economy/multiplier/simulate",
        {
            "shocks": [
                {
                    "kind": "government_spending",
                    "profile": {"size": 10.0, "start_period": 5, "persistence": 1.0},
                },
                {
                    "kind": "lump_sum_tax",
                    "profile": {"size": -5.0, "start_period": 3, "persistence": 0.5},
                },
            ],
            "horizon": 40,
        },
        None,
    ),
    (
        "economy.ad_as",
        "/api/v1/economy/ad-as/simulate",
        {
            "parameters": {"eta": 1.5, "kappa": 0.4},
            "shocks": [
                {
                    "kind": "monetary",
                    "profile": {"size": 5.0, "start_period": 5, "persistence": 1.0},
                },
                {
                    "kind": "cost_push",
                    "profile": {"size": 2.0, "start_period": 3, "persistence": 0.5},
                },
            ],
            "horizon": 40,
        },
        None,
    ),
    (
        "economy.nk3",
        "/api/v1/economy/nk3/simulate",
        {
            "parameters": {"a": 0.8, "kappa": 0.3, "phi_pi": 1.2, "phi_x": 0.25, "beta": 2.5},
            "shocks": [
                {
                    "kind": "demand",
                    "profile": {"size": 2.0, "start_period": 5, "persistence": 1.0},
                },
                {
                    "kind": "cost_push",
                    "profile": {"size": 1.0, "start_period": 3, "persistence": 0.5},
                },
            ],
            "horizon": 40,
        },
        None,
    ),
    (  # roadmap 3.4: one unit preset shock; a persistent preset with its persistence stored
        "economy.nk3.impulse_responses",
        "/api/v1/economy/nk3/impulse-responses/simulate",
        {
            "parameters": {"a": 0.8, "kappa": 0.3, "phi_pi": 1.2, "phi_x": 0.25, "beta": 2.5},
            "preset": "cost_push.persistent",
            "persistence": 0.6,
            "horizon": 40,
        },
        None,
    ),
    (  # roadmap 3.5: the three fixed sets, one persistent preset with its persistence stored
        "economy.nk3.schools",
        "/api/v1/economy/nk3/schools/simulate",
        {"preset": "demand.persistent", "persistence": 0.7, "horizon": 40},
        None,
    ),
    (  # roadmap 3.6: two random shocks (demand-type and monetary), a stored seed
        "economy.nk3.monte_carlo",
        "/api/v1/economy/nk3/monte-carlo/simulate",
        {
            "parameters": {"a": 0.8, "kappa": 0.3, "phi_pi": 1.2, "phi_x": 0.25, "beta": 2.5},
            "shocks": [
                {"kind": "demand", "persistence": 0.6, "sigma": 1.5},
                {"kind": "monetary", "persistence": 0.3, "sigma": 0.5},
            ],
            "horizon": 30,
            "n_paths": 500,
            "seed": 20261202,
        },
        None,
    ),
    (  # roadmap 3.7: a persistent monetary shock, β in the outcome, and a sweep of a that
        # crosses the stability boundary (gaps)
        "economy.nk3.sensitivity",
        "/api/v1/economy/nk3/sensitivity/simulate",
        {
            "parameters": {"a": 0.8, "kappa": 0.3, "phi_pi": 1.2, "phi_x": 0.15, "beta": 2.5},
            "outcome": "cumulative_unemployment",
            "preset": "monetary.persistent",
            "persistence": 0.4,
            "horizon": 30,
            "delta": 0.2,
            "sweep_parameter": "a",
            "lower": 0.2,
            "upper": 4.0,
            "n_points": 25,
        },
        None,
    ),
    (  # roadmap 4.1: three blocks of unequal mass between two walls, inelastic between blocks
        # and slightly inelastic at the walls; values used by no other test
        "physics.collisions.line",
        "/api/v1/physics/collisions/line/simulate",
        {
            "blocks": [
                {"mass": 1.7, "width": 0.6, "x0": -2.3, "v0": 2.9},
                {"mass": 0.45, "width": 0.35, "x0": 0.4, "v0": -0.7},
                {"mass": 3.1, "width": 0.9, "x0": 2.2, "v0": -1.6},
            ],
            "left_wall": -4.1,
            "right_wall": 5.3,
            "restitution": 0.83,
            "wall_restitution": 0.97,
            "duration": 7.5,
            "max_events": 300,
            "n_samples": 57,
        },
        None,
    ),
    (  # roadmap 4.2: three discs of unequal mass and radius in a box, inelastic between discs
        # and slightly inelastic at the walls; values used by no other test
        "physics.collisions.discs",
        "/api/v1/physics/collisions/discs/simulate",
        {
            "discs": [
                {"mass": 1.3, "radius": 0.35, "x0": 1.1, "y0": 1.7, "vx0": 2.3, "vy0": 0.9},
                {"mass": 0.6, "radius": 0.25, "x0": 3.4, "y0": 2.1, "vx0": -0.8, "vy0": 1.4},
                {"mass": 2.2, "radius": 0.45, "x0": 2.6, "y0": 3.8, "vx0": 0.4, "vy0": -1.9},
            ],
            "box_width": 5.3,
            "box_height": 4.9,
            "restitution": 0.87,
            "wall_restitution": 0.95,
            "duration": 6.5,
            "max_events": 400,
            "n_samples": 61,
        },
        None,
    ),
    (  # roadmap 4.3: an eccentric clockwise orbit of unequal masses, started away from
        # periapsis, over two and a half periods; values used by no other test
        "physics.orbits.two_body",
        "/api/v1/physics/orbits/two-body/simulate",
        {
            "m1": 3.1e24,
            "m2": 7.7e23,
            "x0": 2.3e7,
            "y0": -1.1e7,
            "vx0": -1900.0,
            "vy0": -3500.0,
            "duration": 4.4e5,
            "n_samples": 97,
        },
        None,
    ),
    (  # roadmap 4.4: an unequal-mass, clockwise e ≈ 0.57 orbit started away from periapsis,
        # four methods at two step counts, one of them coarse enough that a method stops early
        "physics.orbits.integrators",
        "/api/v1/physics/orbits/integrators/simulate",
        {
            "m1": 3.1e24,
            "m2": 7.7e23,
            "x0": 2.3e7,
            "y0": -1.1e7,
            "vx0": -1900.0,
            "vy0": -3500.0,
            "orbits": 6,
            "steps_per_orbit": [24, 300],
            "methods": ["euler", "rk4", "symplectic_euler", "velocity_verlet"],
        },
        None,
    ),
    (
        "physics.foundations.collisions",
        "/api/v1/foundations/physics/collisions/simulate",
        {
            "setup": {
                "kind": "collision_1d",
                "m1": 0.7,
                "m2": 2.9,
                "u1": 3.3,
                "u2": -1.9,
                "e": 0.35,
            },
            "contact_time": 0.05,
        },
        None,
    ),
    (  # IB Foundations Q1: an odd-sized set with a tie, an outlier and decimals, transformed
        # by a negative scale; values used by no other test
        "quant.foundations.descriptive",
        "/api/v1/foundations/quant/descriptive/run",
        {"values": [3.7, -1.2, 3.7, 0.4, 19.5, 2.25, 1.1], "scale": -0.5, "shift": 2.5},
        None,
    ),
    (  # Track A, A1: a market with both curves shifted, a surplus price and an inferior good;
        # values used by no other test
        "economy.foundations.market",
        "/api/v1/foundations/economy/market/simulate",
        {
            "demand_intercept": 830.5,
            "demand_slope": 17.3,
            "supply_intercept": -61.25,
            "supply_slope": 41.9,
            "demand_shift": -47.5,
            "supply_shift": 23.75,
            "price_gap": 1.35,
            "price_change_pct": -7.5,
            "income": 1730.0,
            "income_effect": -0.0625,
            "income_change_pct": 12.5,
        },
        None,
    ),
    (
        "physics.foundations.gravity",
        "/api/v1/foundations/physics/gravity/simulate",
        {
            "setup": {
                "kind": "circular_orbit",
                "big_m": 6.42e23,
                "radius": 3.39e6,
                "m": 1.07e16,
                "r": 9.38e6,
                "r_new": 2.35e7,
            }
        },
        None,
    ),
    (
        "physics.foundations.shm",
        "/api/v1/foundations/physics/shm/simulate",
        {"setup": {"kind": "pendulum", "m": 0.35, "length": 2.3, "g": 3.7, "theta0_deg": 23.0}},
        None,
    ),
    (
        "physics.foundations.kinematics",
        "/api/v1/foundations/physics/kinematics/simulate",
        {
            "setup": {
                "kind": "projectile",
                "speed": 17.5,
                "angle_deg": 38.0,
                "height": 2.1,
                "g": 9.81,
                "mass": 0.43,
                "drag_coefficient": 0.02,
            }
        },
        None,
    ),
    (  # roadmap 4.5: a small two-species gas of hard discs, seeded
        "physics.kinetic.gas",
        "/api/v1/physics/kinetic/gas/simulate",
        {
            "species": [{"count": 6, "mass": 6.6e-26}, {"count": 6, "mass": 1.3e-26}],
            "radius": 2.0e-10,
            "box_width": 4.4e-9,
            "box_height": 4.2e-9,
            "temperature": 250.0,
            "start": "equal_speeds",
            "seed": 7,
            "max_events": 10_000,
        },
        None,
    ),
    (
        "quant.data.clean",
        "/api/v1/quant/data/clean",
        {
            "source": {"kind": "sample", "sample_id": "messy_survey"},
            "recipe": {
                "steps": [
                    {"op": "drop_duplicates"},
                    {"op": "set_type", "column": "respondent_id", "type": "numeric"},
                    {"op": "drop_missing", "columns": ["age"]},
                    {"op": "sort", "column": "age", "descending": True},
                ]
            },
        },
        None,
    ),
    (
        "quant.data.explore",
        "/api/v1/quant/data/explore",
        {
            "source": {"kind": "sample", "sample_id": "lab_measurements"},
            "recipe": {"steps": [{"op": "sort", "column": "period_s"}]},
            "columns": ["period_s", "length_cm"],
            "time_column": "date",
        },
        None,
    ),
    (
        "quant.stats.correlation",
        "/api/v1/quant/stats/correlation",
        {
            "source": {"kind": "sample", "sample_id": "lab_measurements"},
            "recipe": {"steps": [{"op": "sort", "column": "period_s"}]},
            "columns": ["period_s", "length_cm", "trial"],
            "confidence": 0.9,
        },
        None,
    ),
    (
        "quant.stats.correlation.coverage",
        "/api/v1/quant/stats/correlation/coverage",
        {"rho": 0.6, "n": 15, "replications": 400, "scenario": "normal", "seed": 77},
        None,
    ),
    (
        "quant.stats.ols",
        "/api/v1/quant/stats/ols",
        {
            "source": {"kind": "sample", "sample_id": "lab_measurements"},
            "recipe": {"steps": [{"op": "sort", "column": "length_cm"}]},
            "response": "period_s",
            "predictors": ["length_cm"],
            "robust": ["HC3", "HC1"],
            "time_column": "date",
        },
        None,
    ),
    (
        "quant.stats.ols.coverage",
        "/api/v1/quant/stats/ols/coverage",
        {"n": 12, "replications": 300, "scenario": "unequal", "seed": 77},
        None,
    ),
    (
        "quant.series.analyse",
        "/api/v1/quant/series/analyse",
        {
            "source": {"kind": "sample", "sample_id": "monthly_season"},
            "column": "value",
            "time_column": "month",
            "transform": "log",
            "period": 12,
            "deterministic": "ct",
        },
        None,
    ),
    (
        "quant.series.forecast",
        "/api/v1/quant/series/forecast",
        {
            "source": {"kind": "sample", "sample_id": "monthly_season"},
            "column": "value",
            "time_column": "month",
            "log": True,
            "period": 12,
            "horizon": 12,
            "origins": 10,
        },
        None,
    ),
    (
        "quant.series.forecast.coverage",
        "/api/v1/quant/series/forecast/coverage",
        {"scenario": "ar1", "n": 40, "horizon": 3, "replications": 300, "seed": 21},
        None,
    ),
    (
        "quant.backtest.run",
        "/api/v1/quant/backtest/run",
        {
            "source": {"kind": "sample", "sample_id": "mean_reverting_prices"},
            "column": "price",
            "time_column": "date",
            "strategy": {"kind": "mean_reversion", "window": 20, "entry": 1.5},
            "direction": "long_short",
            "cost_bps": 5.0,
        },
        None,
    ),
    (
        "quant.backtest.walk_forward",
        "/api/v1/quant/backtest/walk-forward",
        {
            "source": {"kind": "sample", "sample_id": "momentum_prices"},
            "column": "price",
            "time_column": "date",
            "grid": {"kind": "momentum", "lookback": [5, 20, 60]},
            "split": {"kind": "walk_forward", "train": 250, "test": 125},
            "direction": "long_short",
            "cost_bps": 5.0,
            "bootstrap_reps": 200,
        },
        None,
    ),
    (
        "quant.backtest.walk_forward.coverage",
        "/api/v1/quant/backtest/walk-forward/coverage",
        {"scenario": "ar1", "n": 100, "replications": 200, "bootstrap": True},
        None,
    ),
    (
        "quant.backtest.overfit",
        "/api/v1/quant/backtest/overfit",
        {
            "source": {"kind": "sample", "sample_id": "momentum_prices"},
            "column": "price",
            "time_column": "date",
            "grid": {"kind": "momentum", "lookback": [5, 20, 60]},
            "direction": "long_short",
            "cost_bps": 5.0,
            "null_reps": 100,
        },
        None,
    ),
    (
        # IB Foundations P10: values no other test uses (few nuclei, coarse steps, 12 runs).
        "physics.foundations.decay",
        "/api/v1/foundations/physics/decay/simulate",
        {
            "n0": 73,
            "half_life": 4.7,
            "half_lives": 5,
            "steps_per_half_life": 3,
            "runs": 12,
            "seed": 20261214,
        },
        None,
    ),
    (
        # IB Foundations P11 propagation: values no other test uses (divide, uniform, 20k).
        "physics.foundations.uncertainty",
        "/api/v1/foundations/physics/uncertainty/simulate",
        {
            "operation": "divide",
            "a": 7.3,
            "delta_a": 0.4,
            "b": 2.9,
            "delta_b": 0.35,
            "samples": 20000,
            "seed": 20261215,
        },
        None,
    ),
    (
        # IB Foundations P11 graphing: values no other test uses (4 unsorted points).
        "physics.foundations.graphing",
        "/api/v1/foundations/physics/graphing/simulate",
        {
            "points": [
                {"x": 3.5, "y": 11.2, "delta_y": 0.6},
                {"x": 0.5, "y": 1.9, "delta_y": 0.4},
                {"x": 2.0, "y": 6.8, "delta_y": 0.5},
                {"x": 5.0, "y": 15.1, "delta_y": 0.7},
            ]
        },
        None,
    ),
    (  # Track A, E8: unsorted made-up shares with a zero group, a partial transfer;
        # values used by no other test
        "economy.foundations.inequality",
        "/api/v1/foundations/economy/inequality/simulate",
        {
            "income_shares": [31.5, 0.0, 7.25, 18.0, 12.75, 3.5],
            "tax_rate": 0.35,
            "transfer_share": 0.6,
        },
        None,
    ),
    (  # Track A, A3: a binding price floor on a supply line that starts above 0 (c > 0), with
        # Qd below c (the cost kink); values used by no other test
        "economy.foundations.intervention",
        "/api/v1/foundations/economy/intervention/simulate",
        {
            "demand_intercept": 742.5,
            "demand_slope": 23.75,
            "supply_intercept": 61.25,
            "supply_slope": 18.5,
            "intervention": {"kind": "price_floor", "price": 29.5},
        },
        None,
    ),
    (  # a big swing, where the exact and small-angle motions part
        "physics.pendulum",
        "/api/v1/physics/pendulum/simulate",
        {"theta0_deg": 137.5, "length": 1.35, "g": 9.79, "mass": 0.45},
        None,
    ),
    (  # an ion in a reversed field
        "physics.charged_particle",
        "/api/v1/physics/charged-particle/simulate",
        {"charge": -2.0, "mass": 31.98, "speed": 2.75e5, "field": -1.15},
        None,
    ),
    (
        "physics.foundations.springs",
        "/api/v1/foundations/physics/springs/simulate",
        {"situation": "launch", "spring_constant": 73.1, "mass": 0.37, "squeeze": 7.7},
        None,
    ),
    (
        "physics.foundations.fluid",
        "/api/v1/foundations/physics/fluid/simulate",
        {"radius": 0.7, "ball_density": 920, "fluid_density": 1030, "viscosity": 0.31},
        None,
    ),
    (
        "physics.foundations.resistance",
        "/api/v1/foundations/physics/resistance/simulate",
        {"kind": "thermistor", "temperature": 61.3, "measure": "sensor", "voltage": 4.7},
        None,
    ),
    (
        "physics.foundations.background",
        "/api/v1/foundations/physics/background/simulate",
        {"kind": "chain", "time": 7.3, "half_life": 3.1, "daughter_half_life": 8.9, "nuclei": 5300},
        None,
    ),
    (
        "physics.collisions.pi",
        "/api/v1/physics/collisions/pi/simulate",
        {"digits": 4, "speed": 1.7},
        None,
    ),
    (  # from a height, where the fall can pass the launch speed
        "physics.projectile.drag_comparison",
        "/api/v1/physics/projectile/drag-comparison/simulate",
        {"initial_speed": 17.5, "launch_angle_deg": 33.0, "launch_height": 12.0, "drag_share": 0.8},
        None,
    ),
    (  # Track A, E4: a positive consumption externality with a subsidy
        "economy.foundations.externalities",
        "/api/v1/foundations/economy/externalities/simulate",
        {
            "externality": "positive_consumption",
            "external_amount": 2.35,
            "policy": "subsidy",
            "policy_rate": 1.15,
            "supply_intercept": -130.0,
        },
        None,
    ),
    (  # Track A, E5: neoclassical supply, a cost shock and more potential output
        "economy.foundations.ad_as",
        "/api/v1/foundations/economy/ad-as/simulate",
        {
            "supply_model": "neoclassical",
            "investment_change": -35.0,
            "cost_shock": 6.5,
            "potential_change": 12.0,
        },
        None,
    ),
    (  # Track A, E6: a fixed rate under pressure
        "economy.foundations.exchange_rate",
        "/api/v1/foundations/economy/exchange-rate/simulate",
        {"system": "fixed", "demand_shift": -73.0, "supply_shift": 41.0, "export_price": 17.5},
        None,
    ),
    (  # Track A, E7: a binding quota
        "economy.foundations.trade",
        "/api/v1/foundations/economy/trade/simulate",
        {"world_price": 3.7, "policy": "quota", "quota": 215.0},
        None,
    ),
    (  # Track A, E9
        "economy.foundations.gdp",
        "/api/v1/foundations/economy/gdp/simulate",
        {"nominal_gdp_2": 561.0, "deflator_2": 107.3, "population_2": 50.9, "food_rise": 11.5},
        None,
    ),
    (  # Track A, P2
        "physics.foundations.slope",
        "/api/v1/foundations/physics/slope/simulate",
        {
            "mass": 7.3,
            "slope_angle": 27.0,
            "static_friction": 0.21,
            "dynamic_friction": 0.17,
            "push": 4.5,
            "push_angle": 12.0,
        },
        None,
    ),
    (  # Track A, P4
        "physics.foundations.energy",
        "/api/v1/foundations/physics/energy/simulate",
        {
            "shape": "steep_start",
            "height": 3.7,
            "length": 9.1,
            "resistance": 1.35,
            "start_speed": 0.8,
        },
        None,
    ),
    (  # Track A, P6
        "physics.foundations.standing_waves",
        "/api/v1/foundations/physics/standing-waves/simulate",
        {"medium": "closed_pipe", "length": 0.83, "wave_speed": 341.0, "harmonic": 5},
        None,
    ),
    (  # Track A, P6
        "physics.foundations.doppler",
        "/api/v1/foundations/physics/doppler/simulate",
        {"case": "light", "direction": "away", "wavelength": 486.1, "light_speed": 7350.0},
        None,
    ),
    (  # Track A, P7
        "physics.foundations.heating",
        "/api/v1/foundations/physics/heating/simulate",
        {"mass": 0.37, "start_temperature": -11.0, "power": 640.0, "time": 431.0},
        None,
    ),
    (  # Track A, P7
        "physics.foundations.gas_laws",
        "/api/v1/foundations/physics/gas-laws/simulate",
        {
            "keep": "pressure",
            "pressure": 87.0,
            "volume": 3.1,
            "temperature": 281.0,
            "new_volume": 4.7,
        },
        None,
    ),
    (  # Track A, P8
        "physics.foundations.circuits",
        "/api/v1/foundations/physics/circuits/simulate",
        {
            "layout": "parallel",
            "emf": 9.4,
            "internal_resistance": 0.7,
            "resistance_1": 5.1,
            "resistance_2": 8.2,
            "resistance_3": 13.0,
        },
        None,
    ),
    (  # Track A, Q2
        "quant.foundations.regression",
        "/api/v1/foundations/quant/correlation/simulate",
        {"x": [1.3, 2.1, 4.7, 5.2], "y": [7.7, 6.1, 5.3, 2.9], "predict": "x", "known": 4.4},
        None,
    ),
    (  # Track A, Q3
        "quant.foundations.distributions",
        "/api/v1/foundations/quant/distributions/simulate",
        {"trials": 23, "chance": 0.31, "least": 5, "most": 9, "tries": 731, "seed": 77},
        None,
    ),
    (  # Track A, P6
        "physics.foundations.waves",
        "/api/v1/foundations/physics/waves/simulate",
        {
            "kind": "longitudinal",
            "amplitude": 2.3,
            "frequency": 7.1,
            "wave_speed": 3.9,
            "place": 1.9,
        },
        None,
    ),
    (  # Track A, P6: slits wide enough to fade the pattern
        "physics.foundations.interference",
        "/api/v1/foundations/physics/interference/simulate",
        {
            "wavelength": 589.0,
            "slit_gap": 0.31,
            "screen": 1.7,
            "screen_place": -7.9,
            "slit_width": 0.07,
        },
        None,
    ),
    (  # Track A, E10
        "economy.foundations.monetary_policy",
        "/api/v1/foundations/economy/monetary-policy/simulate",
        {
            "policy": "money",
            "money_change": -17.0,
            "supply_model": "neoclassical",
            "starting_rate": 3.7,
        },
        None,
    ),
    (  # Track A, Q4
        "quant.foundations.probability",
        "/api/v1/foundations/quant/probability/simulate",
        {"kind": "three", "share_1": 0.37, "share_2": 0.21, "chance_3": 0.013},
        None,
    ),
    (  # Track A, E11
        "economy.foundations.commons",
        "/api/v1/foundations/economy/commons/simulate",
        {"policy": "tax", "tax": 3700.0, "price": 1730.0, "boat_cost": 9100.0, "growth": 37.0},
        None,
    ),
    (  # Track A, E12
        "economy.foundations.phillips",
        "/api/v1/foundations/economy/phillips/simulate",
        {"natural": 5.3, "unemployment_wanted": 3.9, "slope": 0.7, "expected_inflation": 2.3},
        None,
    ),
    (  # Track A, Q5
        "quant.foundations.expected_value",
        "/api/v1/foundations/quant/expected-value/simulate",
        {"price": 2.7, "chance_1": 0.43, "prize_3": 7.5, "games": 370, "seed": 11},
        None,
    ),
    (  # Track A, Q6
        "quant.foundations.sampling",
        "/api/v1/foundations/quant/sampling/simulate",
        {"method": "stratified", "sample_size": 30, "repeats": 60, "seed": 5},
        None,
    ),
    (  # Track A, P16
        "physics.foundations.charges",
        "/api/v1/foundations/physics/charges/simulate",
        {"charge_1": 3.7, "charge_2": -1.3, "distance": 7.1, "point_x": 2.9, "point_y": -1.7},
        None,
    ),
    (  # Track A, P17
        "physics.foundations.deflection",
        "/api/v1/foundations/physics/deflection/simulate",
        {"particle": "proton", "speed": 0.61, "voltage": 170, "magnetic": 9.3, "length": 4.7},
        None,
    ),
    (
        "physics.three_body.figure_eight",
        "/api/v1/physics/three-body/figure-eight/simulate",
        {"star_mass": 1.7, "size": 2.3, "nudge": 1.5, "mass_ratio": 1.002, "loops": 6},
        None,
    ),
    (  # Track A, E13
        "economy.foundations.fiscal_policy",
        "/api/v1/foundations/economy/fiscal-policy/simulate",
        {
            "rounds": "all",
            "government_change": 37,
            "tax_change": -13,
            "saved": 7,
            "taxed": 23,
            "imported": 19,
            "crowding_out": 31,
            "supply_model": "neoclassical",
        },
        None,
    ),
    (  # Track A, E14
        "economy.foundations.market_power",
        "/api/v1/foundations/economy/market-power/simulate",
        {
            "rule": "cap",
            "price_cap": 12.3,
            "top_price": 21.7,
            "demand_slope": 0.13,
            "first_cost": 3.1,
            "cost_rise": 0.037,
            "fixed_cost": 170,
        },
        None,
    ),
    (  # Track A, Q7
        "quant.foundations.inverse_normal",
        "/api/v1/foundations/quant/inverse-normal/simulate",
        {"side": "middle", "probability": 0.83, "mean": 12.7, "spread": 3.3},
        None,
    ),
    (  # Track A, P18
        "physics.foundations.refraction",
        "/api/v1/foundations/physics/refraction/simulate",
        {"index_1": 1.33, "index_2": 1.71, "angle": 57.3, "wavelength": 533},
        None,
    ),
    (  # Track A, P19
        "physics.foundations.greenhouse",
        "/api/v1/foundations/physics/greenhouse/simulate",
        {
            "solar_constant": 1523,
            "albedo": 0.23,
            "absorbed": 63,
            "start_temperature": 271,
            "water_depth": 37,
        },
        None,
    ),
    (  # Track A, P20
        "physics.foundations.levels",
        "/api/v1/foundations/physics/energy-levels/simulate",
        {"start_level": 7, "end_level": 3},
        None,
    ),
    (  # Track A, P21
        "physics.foundations.gold_foil",
        "/api/v1/foundations/physics/gold-foil/simulate",
        {"energy": 7.7, "offset": 31, "protons": 47, "nucleons": 107},
        None,
    ),
    (  # Track A, P22
        "physics.foundations.fission",
        "/api/v1/foundations/physics/fission/simulate",
        {
            "rods": 31,
            "released": 2.43,
            "escaped": 17,
            "captured": 23,
            "reaction": "xenon_strontium",
            "power": 2700,
            "seed": 7,
        },
        None,
    ),
    (  # Track A, P23
        "physics.foundations.stars",
        "/api/v1/foundations/physics/stars/simulate",
        {"temperature": 9940, "luminosity": 25.4, "parallax": 0.379},
        None,
    ),
    (  # Track A, P24
        "physics.foundations.rotation",
        "/api/v1/foundations/physics/rotation/simulate",
        {
            "shape": "hollow_ball",
            "mass": 3,
            "radius": 0.13,
            "angle": 37,
            "length": 5.3,
            "friction": 0.11,
        },
        None,
    ),
    (  # Track A, P25
        "physics.foundations.relativity",
        "/api/v1/foundations/physics/relativity/simulate",
        {"speed": 0.73, "distance": 11.9, "probe": -0.41},
        None,
    ),
    (  # Track A, P26
        "physics.foundations.thermodynamics",
        "/api/v1/foundations/physics/thermodynamics/simulate",
        {
            "process": "carnot",
            "pressure": 730,
            "volume": 3.7,
            "temperature": 810,
            "cold": 290,
            "expansion": 2.3,
        },
        None,
    ),
    (  # Track A, P27
        "physics.foundations.induction",
        "/api/v1/foundations/physics/induction/simulate",
        {"field": 0.37, "length": 0.7, "speed": -4.1, "resistance": 3.3},
        None,
    ),
    (  # Track A, P28
        "physics.foundations.quantum",
        "/api/v1/foundations/physics/quantum/simulate",
        {"experiment": "compton", "xray": 71, "scattering": 113},
        None,
    ),
]


def test_every_model_served_by_the_api_has_exactly_one_entry() -> None:
    ids = [entry.info.id for entry in ENTRIES]
    assert len(ids) == len(set(ids))
    assert set(ids) == {case[0] for case in CASES}


@pytest.mark.parametrize(("model_id", "url", "body", "dataset"), CASES)
def test_stored_inputs_rebuild_the_same_computation(
    client: TestClient, model_id: str, url: str, body: dict[str, Any], dataset: bytes | None
) -> None:
    run = client.post(url, json={**body, "save_experiment": True}).json()
    record = client.get(f"/api/v1/experiments/{run['metadata']['run_id']}").json()
    assert record["model_id"] == model_id

    entry = get_entry(model_id)
    assert entry is not None
    inputs = record["inputs"]
    if "recipe" in body:  # recipes are not stored (5.1 plan D6): a replay supplies them again
        inputs = {**inputs, RECIPE_SUPPLIED: body["recipe"]}
    request = entry.rebuild(inputs, dataset)
    assert request.save_experiment is False  # a rebuild never writes to the log by itself
    result = entry.compute(request)
    assert entry.inputs(request, result) == record["inputs"]
    assert input_hash(entry.inputs(request, result)) == record["input_hash"]


def test_unknown_model_has_no_entry() -> None:
    assert get_entry("physics.perpetual_motion") is None
