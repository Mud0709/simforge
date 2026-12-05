"""IB Foundations (Track A) Physics modules over HTTP."""

# ruff: noqa: RUF001, RUF003 (maths symbols in notes)

from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from simforge.api.dependencies import Repository
from simforge.api.runs import ModelEntry, Tolerance, execute
from simforge.core import formatting as fmt
from simforge.core.schemas import ModelInfo, RunMetadata
from simforge.foundations.physics.collisions import model as collisions
from simforge.foundations.physics.collisions.schemas import (
    PRESET_NOTES,
    PRESETS,
    BodyOut,
    ForcePulse,
    FoundationsCollisionsRequest,
    FoundationsCollisionsResponse,
    Frames,
)

router = APIRouter(prefix="/foundations/physics", tags=["foundations"])


def _collisions_response(
    request: FoundationsCollisionsRequest,
    r: collisions.CollisionsComputation,
    metadata: RunMetadata,
) -> FoundationsCollisionsResponse:
    return FoundationsCollisionsResponse(
        model=collisions.MODEL_INFO,
        setup=request.setup,
        contact_time=request.contact_time,
        units=collisions.UNITS,
        assumptions=collisions.ASSUMPTIONS,
        bodies=[BodyOut(**b) for b in r.bodies],
        p_before=r.p_before,
        p_after=r.p_after,
        ke_before=r.ke_before,
        ke_after=r.ke_after,
        ke_change=r.ke_change,
        com_velocity=r.com_velocity,
        outcome=r.outcome,
        impulse_magnitude=r.impulse_magnitude,
        pulse=ForcePulse(**r.pulse),
        frames=None if r.frames is None else Frames(**r.frames),
        checks=r.checks,
        notes=r.notes,
        metadata=metadata,
    )


def _collisions_tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    # +, −, ×, ÷, fsum and hypot produce the summary (hypot may differ in the last bit), so a replay
    # on another machine should match bit for bit; 1e-12 relative leaves room for a different
    # evaluation order in a future Python, with an absolute floor for values that sit at 0.
    request = FoundationsCollisionsRequest.model_validate({**inputs, "save_experiment": False})
    s = request.setup.model_dump()
    v = max([abs(x) for k, x in s.items() if k not in ("kind", "m1", "m2", "e")] + [1.0])
    m = s["m1"] + s["m2"]
    reason = "Rounding only (+, −, ×, ÷ and fsum are correctly rounded): a generous 1e-12."

    def tol(scale: float) -> Tolerance:
        return Tolerance(relative=1e-12, absolute=1e-12 * scale, reason=reason)

    label = Tolerance(relative=0.0, absolute=0.0, reason="A label: compared exactly.")
    return {
        "kind": label,
        "outcome": label,
        "v[12][xy]": tol(10.0 * v),
        "ke_before": tol(m * v * v),
        "ke_after": tol(m * v * v),
        "ke_change": tol(m * v * v),
        "impulse_magnitude": tol(m * v),
    }


def _collisions_headline(s: dict[str, Any]) -> str:
    return (
        f"{s['kind']}: v1 ({fmt.sig(s['v1x'])}, {fmt.sig(s['v1y'])}) m/s, "
        f"v2 ({fmt.sig(s['v2x'])}, {fmt.sig(s['v2y'])}) m/s, ΔKE {fmt.sig(s['ke_change'])} J"
    )


COLLISIONS = ModelEntry(
    info=collisions.MODEL_INFO,
    request_type=FoundationsCollisionsRequest,
    compute=collisions.run,
    inputs=lambda req, _: req.model_dump(exclude={"save_experiment"}),
    summary=lambda r: r.summary,
    respond=_collisions_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: FoundationsCollisionsRequest.model_validate(
        {**inputs, "save_experiment": False}
    ),
    tolerances=_collisions_tolerances,
    headline=_collisions_headline,
)


@router.get("/collisions/info")
def foundations_collisions_info() -> ModelInfo:
    return collisions.MODEL_INFO


@router.get("/collisions/presets")
def foundations_collisions_presets() -> list[dict[str, Any]]:
    return [{"id": k, "note": PRESET_NOTES[k], "request": v} for k, v in PRESETS.items()]


@router.post("/collisions/simulate")
async def simulate_foundations_collisions(
    request: FoundationsCollisionsRequest, repo: Repository
) -> FoundationsCollisionsResponse:
    return await execute(COLLISIONS, request, repo, save=request.save_experiment)
