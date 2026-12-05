"""Two-body orbits over HTTP (roadmap 4.3)."""

from __future__ import annotations

import math
from typing import Any

from fastapi import APIRouter

from simforge.api.dependencies import Repository
from simforge.api.runs import ModelEntry, Tolerance, execute
from simforge.core import formatting as fmt
from simforge.core.schemas import ModelInfo, RunMetadata
from simforge.physics.orbits import model
from simforge.physics.orbits.schemas import (
    PRESET_NOTES,
    PRESETS,
    OrbitElementsOut,
    OrbitSamples,
    TwoBodyRequest,
    TwoBodyResponse,
)
from simforge.physics.orbits.two_body import G

router = APIRouter(prefix="/physics", tags=["physics"])


def _response(
    request: TwoBodyRequest, r: model.TwoBodyComputation, metadata: RunMetadata
) -> TwoBodyResponse:
    el = r.elements
    return TwoBodyResponse(
        model=model.MODEL_INFO,
        m1=request.m1,
        m2=request.m2,
        x0=request.x0,
        y0=request.y0,
        vx0=request.vx0,
        vy0=request.vy0,
        duration=request.duration,
        n_samples=request.n_samples,
        units=model.UNITS,
        assumptions=model.ASSUMPTIONS,
        elements=OrbitElementsOut(
            mu=el.mu,
            a=el.a,
            e=el.e,
            e_vec=list(el.e_vec),
            omega=el.omega,
            h=el.h,
            energy=el.energy,
            period=el.period,
            periapsis=el.a * el.one_minus_e,
            apoapsis=el.a * (1.0 + el.e),
            escape_speed0=r.escape_speed0,
            speed0=r.speed0,
            M0=el.M0,
        ),
        third_law_period=2.0 * math.pi * math.sqrt(el.a / el.mu) * el.a,
        periods_in_run=r.periods_in_run,
        periapsis_passages=r.periapsis_passages,
        apoapsis_passages=r.apoapsis_passages,
        few_samples_per_period=r.few_samples_per_period,
        kepler_max_iterations=r.kepler_max_iterations,
        samples=OrbitSamples(
            t=r.samples_t,
            x1=r.x1,
            y1=r.y1,
            x2=r.x2,
            y2=r.y2,
            x=r.x,
            y=r.y,
            vx=r.vx,
            vy=r.vy,
            r=r.r,
            kinetic=r.kinetic,
            potential=r.potential,
            total=r.total,
            areal_velocity=r.areal_velocity,
        ),
        checks=r.checks,
        notes=r.notes,
        metadata=metadata,
    )


def _tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    # Plan O9, rebuilt from the validated inputs (never the stored summary): one rule per field,
    # each with an absolute scale (a component or e can sit at 0).
    request = TwoBodyRequest.model_validate({**inputs, "save_experiment": False})
    mu = G * (request.m1 + request.m2)
    r0 = math.hypot(request.x0, request.y0)
    v2 = request.vx0**2 + request.vy0**2
    energy = 0.5 * v2 - mu / r0
    # A bound orbit (the run succeeded) has energy < 0, so a > 0; guard anyway, a stored
    # record is data.
    a = -mu / (2.0 * energy) if energy < 0.0 else r0
    v_scale = math.sqrt(mu / a) if a > 0.0 else math.sqrt(v2)
    reason = (
        "Engineering tolerance, not a proved bound (plan O9): sin, cos and atan2 are not "
        "correctly rounded and can differ in the last bit between machines, and near e = 0.99 "
        "a last-bit change is amplified about 100 times; 1e-9 of the orbit's scale leaves a wide "
        "margin."
    )

    def rel(scale: float) -> Tolerance:
        return Tolerance(relative=1e-9, absolute=1e-9 * abs(scale), reason=reason)

    count = Tolerance(
        relative=0.0,
        absolute=1.0,
        reason="A passage within 1e-9 of a period of the end may be counted or not (plan O9).",
    )
    return {
        "a": rel(a),
        "e": Tolerance(relative=0.0, absolute=1e-9, reason=reason),
        "period": rel(2.0 * math.pi * math.sqrt(a / mu) * a if a > 0.0 else 0.0),
        "energy": rel(energy),
        "h": rel(r0 * math.sqrt(v2)),
        "x_end": rel(a),
        "y_end": rel(a),
        "vx_end": rel(v_scale),
        "vy_end": rel(v_scale),
        "periapsis_passages": count,
        "apoapsis_passages": count,
    }


def _headline(s: dict[str, Any]) -> str:
    return (
        f"a {fmt.sig(s['a'])} m, e {fmt.sig(s['e'])}, period {fmt.sig(s['period'])} s, "
        f"{s['periapsis_passages']} periapsis passages"
    )


TWO_BODY = ModelEntry(
    info=model.MODEL_INFO,
    request_type=TwoBodyRequest,
    compute=model.run,
    inputs=lambda req, _: req.model_dump(exclude={"save_experiment"}),
    summary=lambda r: r.summary,
    respond=_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: TwoBodyRequest.model_validate({**inputs, "save_experiment": False}),
    tolerances=_tolerances,
    headline=_headline,
)


@router.get("/orbits/two-body/info")
def orbits_two_body_info() -> ModelInfo:
    return model.MODEL_INFO


@router.get("/orbits/two-body/presets")
def orbits_two_body_presets() -> list[dict[str, Any]]:
    return [{"id": k, "note": PRESET_NOTES[k], "request": v} for k, v in PRESETS.items()]


@router.post("/orbits/two-body/simulate")
async def simulate_orbits_two_body(request: TwoBodyRequest, repo: Repository) -> TwoBodyResponse:
    return await execute(TWO_BODY, request, repo, save=request.save_experiment)
