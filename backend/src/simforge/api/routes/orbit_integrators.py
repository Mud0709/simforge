# ruff: noqa: RUF001 (Greek letters and maths symbols are the notation)
"""Long-run integrator comparison on Kepler orbits over HTTP (roadmap 4.4, slice 2).

A route file of its own, since the study is a separate model from 4.3's two-body orbit (plan
slice 2; the phase plan's "panel on /physics/orbits" became a page of its own).
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

from fastapi import APIRouter

from simforge.api.dependencies import Repository
from simforge.api.runs import ModelEntry, Tolerance, execute
from simforge.core import formatting as fmt
from simforge.core.schemas import ModelInfo, RunMetadata
from simforge.physics.orbits import integrator_model as model
from simforge.physics.orbits.integrator_schemas import (
    PRESET_NOTES,
    PRESETS,
    OrbitIntegratorRequest,
    OrbitIntegratorResponse,
    OrbitIntegratorRun,
)
from simforge.physics.orbits.two_body import G

router = APIRouter(prefix="/physics", tags=["physics"])


@dataclass(frozen=True, slots=True)
class _Result:
    computation: model.OrbitIntegratorComputation
    runs: list[OrbitIntegratorRun]


def _compute(request: OrbitIntegratorRequest) -> _Result:
    c = model.run(request)
    return _Result(c, [model.run_out(r) for r in c.runs])


def _response(
    request: OrbitIntegratorRequest, r: _Result, metadata: RunMetadata
) -> OrbitIntegratorResponse:
    el = r.computation.elements
    return OrbitIntegratorResponse(
        model=model.MODEL_INFO,
        m1=request.m1,
        m2=request.m2,
        x0=request.x0,
        y0=request.y0,
        vx0=request.vx0,
        vy0=request.vy0,
        orbits=request.orbits,
        steps_per_orbit=request.steps_per_orbit,
        methods=request.methods,
        units=model.UNITS,
        assumptions=model.ASSUMPTIONS,
        orbit=model.orbit_out(el),
        exact_path=model.exact_path(el),
        frames=model.frames(request.orbits).tolist(),
        exact_planet=model.exact_planet(el, request.orbits),
        runs=r.runs,
        checks=r.computation.checks,
        metadata=metadata,
    )


def _rebuild(inputs: dict[str, Any]) -> OrbitIntegratorRequest:
    return OrbitIntegratorRequest.model_validate({**inputs, "save_experiment": False})


def _tolerances(inputs: dict[str, Any], _summary: dict[str, Any]) -> dict[str, Tolerance]:
    # Rebuilt from the validated inputs, never from the stored summary (a record is data).
    request = _rebuild(inputs)
    mu = G * (request.m1 + request.m2)
    energy = 0.5 * (request.vx0**2 + request.vy0**2) - mu / math.hypot(request.x0, request.y0)
    a = -mu / (2.0 * energy) if energy < 0.0 else math.hypot(request.x0, request.y0)
    reason = (
        "Engineering tolerance, not a proved bound (as 4.3, plan D10): the exact reference uses "
        "sin, cos and atan2, which are not correctly rounded and can differ in the last bit "
        "between machines; 1e-9 relative leaves a wide margin."
    )
    exact = Tolerance.exact(
        "A count or a stop reason: a stop moved by rounding would be a different result, "
        "reported as such."
    )
    invariant = Tolerance(
        relative=1e-9,
        absolute=1e-12,
        reason="Energy, L and eccentricity-vector errors use only the integrated states (+, −, "
        "×, ÷, √ and hypot), so machines differ by rounding only: about ε per node relative to "
        "the invariant's scale; 1e-12 absolute and 1e-9 relative leave a wide margin.",
    )
    return {
        "e": Tolerance(relative=0.0, absolute=1e-9, reason=reason),
        "period": Tolerance(relative=1e-9, absolute=0.0, reason=reason),
        "runs.*.n_completed": exact,
        "runs.*.orbits_completed": exact,
        "runs.*.stop_reason": exact,
        "runs.*.max_position_error": Tolerance(
            relative=1e-9,
            absolute=1e-11 * (1.0 + request.orbits / 10.0) * abs(a),
            reason="The exact reference's own rounding grows to about 1e-11 (1 + orbits/10) of "
            "a (plan R3); a last-bit change in sin or cos moves the error by that much at most.",
        ),
        "runs.*.max_abs_energy_error": invariant,
        "runs.*.max_abs_angular_momentum_error": invariant,
        "runs.*.max_lrl_error": invariant,
    }


def _headline(s: dict[str, Any]) -> str:
    runs = s["runs"]
    if not isinstance(runs, dict):  # a stored summary is data: a shape error, not a 500
        raise TypeError("runs is not an object")
    stopped = sum(1 for r in runs.values() if r["stop_reason"] is not None)
    return fmt.count(len(runs), "run") + f" compared, {stopped} stopped early"


ORBIT_INTEGRATORS = ModelEntry(
    info=model.MODEL_INFO,
    request_type=OrbitIntegratorRequest,
    compute=_compute,
    inputs=lambda req, _: req.model_dump(exclude={"save_experiment"}),
    summary=lambda r: model.summary(r.computation, r.runs),
    respond=_response,
    elapsed_ms=lambda r: r.computation.elapsed_ms,
    rebuild=lambda inputs, _: _rebuild(inputs),
    tolerances=_tolerances,
    headline=_headline,
)


@router.get("/orbits/integrators/info")
def orbit_integrators_info() -> ModelInfo:
    return model.MODEL_INFO


@router.get("/orbits/integrators/presets")
def orbit_integrators_presets() -> list[dict[str, Any]]:
    return [{"id": k, "note": PRESET_NOTES[k], "request": v} for k, v in PRESETS.items()]


@router.post("/orbits/integrators/simulate")
async def simulate_orbit_integrators(
    request: OrbitIntegratorRequest, repo: Repository
) -> OrbitIntegratorResponse:
    return await execute(ORBIT_INTEGRATORS, request, repo, save=request.save_experiment)
