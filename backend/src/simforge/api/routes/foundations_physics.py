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
from simforge.foundations.physics.decay import model as decay
from simforge.foundations.physics.decay.schemas import PRESET_NOTES as DECAY_NOTES
from simforge.foundations.physics.decay.schemas import PRESETS as DECAY_PRESETS
from simforge.foundations.physics.decay.schemas import (
    DecayInputs,
    FoundationsDecayRequest,
    FoundationsDecayResponse,
)
from simforge.foundations.physics.graphing import model as graphing
from simforge.foundations.physics.graphing.schemas import PRESET_NOTES as GRAPHING_NOTES
from simforge.foundations.physics.graphing.schemas import PRESETS as GRAPHING_PRESETS
from simforge.foundations.physics.graphing.schemas import (
    FoundationsGraphingRequest,
    FoundationsGraphingResponse,
    GraphingInputs,
)
from simforge.foundations.physics.gravity import model as gravity
from simforge.foundations.physics.gravity.schemas import PRESET_NOTES as GRAVITY_NOTES
from simforge.foundations.physics.gravity.schemas import PRESETS as GRAVITY_PRESETS
from simforge.foundations.physics.gravity.schemas import (
    FoundationsGravityRequest,
    FoundationsGravityResponse,
    LineCurves,
    LineOut,
    OrbitCurves,
    OrbitOut,
)
from simforge.foundations.physics.gravity.schemas import OrbitSamples as GravitySamples
from simforge.foundations.physics.kinematics import model as kinematics
from simforge.foundations.physics.kinematics.schemas import PRESET_NOTES as KINEMATICS_NOTES
from simforge.foundations.physics.kinematics.schemas import PRESETS as KINEMATICS_PRESETS
from simforge.foundations.physics.kinematics.schemas import (
    FoundationsKinematicsRequest,
    FoundationsKinematicsResponse,
    ProjectileCurves,
    ProjectileOut,
)
from simforge.foundations.physics.kinematics.schemas import LineCurves as KinLineCurves
from simforge.foundations.physics.kinematics.schemas import LineOut as KinLineOut
from simforge.foundations.physics.shm import model as shm
from simforge.foundations.physics.shm.schemas import PRESET_NOTES as SHM_NOTES
from simforge.foundations.physics.shm.schemas import PRESETS as SHM_PRESETS
from simforge.foundations.physics.shm.schemas import (
    FoundationsShmRequest,
    FoundationsShmResponse,
    ShmCurves,
    ShmOut,
)
from simforge.foundations.physics.uncertainty import model as uncertainty
from simforge.foundations.physics.uncertainty.schemas import PRESET_NOTES as UNCERTAINTY_NOTES
from simforge.foundations.physics.uncertainty.schemas import PRESETS as UNCERTAINTY_PRESETS
from simforge.foundations.physics.uncertainty.schemas import (
    FoundationsUncertaintyRequest,
    FoundationsUncertaintyResponse,
    UncertaintyInputs,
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


def _gravity_response(
    request: FoundationsGravityRequest, r: gravity.GravityComputation, metadata: RunMetadata
) -> FoundationsGravityResponse:
    return FoundationsGravityResponse(
        model=gravity.MODEL_INFO,
        setup=request.setup,
        units=gravity.UNITS,
        assumptions=gravity.ASSUMPTIONS,
        orbit=None if r.orbit is None else OrbitOut(**r.orbit),
        orbit_curves=None if r.orbit_curves is None else OrbitCurves(**r.orbit_curves),
        samples=None if r.samples is None else GravitySamples(**r.samples),
        line=None if r.line is None else LineOut(**r.line),
        line_curves=None if r.line_curves is None else LineCurves(**r.line_curves),
        checks=r.checks,
        notes=r.notes,
        metadata=metadata,
    )


def _gravity_tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    # sqrt is correctly rounded, but the 4.3 engine uses sin, cos and atan2, which may differ in
    # the last bit between machines (as decision 33): 1e-9 relative, with an absolute floor for
    # the eccentricity, which can be rounding noise at 0.
    reason = "Rounding only; the 4.3 engine's sin, cos and atan2 can differ in the last bit."
    rel = Tolerance(relative=1e-9, absolute=0.0, reason=reason)
    request = FoundationsGravityRequest.model_validate({**inputs, "save_experiment": False})
    orbit = ["speed", "period", "g_orbit", "total_energy", "escape_speed", "change_energy"]
    line = ["null_point", "g_surface_1", "g_surface_2", "potential_at_null"]
    fields = [*orbit, "engine_period"] if request.setup.kind == "circular_orbit" else line
    rules = dict.fromkeys(fields, rel)
    rules["kind"] = Tolerance(relative=0.0, absolute=0.0, reason="A label: compared exactly.")
    if request.setup.kind == "circular_orbit":
        rules["engine_e"] = Tolerance(relative=1e-9, absolute=1e-12, reason=reason)
    return rules


def _gravity_headline(s: dict[str, Any]) -> str:
    if s["kind"] == "circular_orbit":
        return (
            f"circular orbit: v {fmt.sig(s['speed'])} m/s, T {fmt.sig(s['period'])} s, "
            f"E {fmt.sig(s['total_energy'])} J"
        )
    return f"field on a line: null point {fmt.sig(s['null_point'])} m from body 1"


GRAVITY = ModelEntry(
    info=gravity.MODEL_INFO,
    request_type=FoundationsGravityRequest,
    compute=gravity.run,
    inputs=lambda req, _: req.model_dump(exclude={"save_experiment"}),
    summary=lambda r: r.summary,
    respond=_gravity_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: FoundationsGravityRequest.model_validate(
        {**inputs, "save_experiment": False}
    ),
    tolerances=_gravity_tolerances,
    headline=_gravity_headline,
)


@router.get("/gravity/info")
def foundations_gravity_info() -> ModelInfo:
    return gravity.MODEL_INFO


@router.get("/gravity/presets")
def foundations_gravity_presets() -> list[dict[str, Any]]:
    return [{"id": k, "note": GRAVITY_NOTES[k], "request": v} for k, v in GRAVITY_PRESETS.items()]


@router.post("/gravity/simulate")
async def simulate_foundations_gravity(
    request: FoundationsGravityRequest, repo: Repository
) -> FoundationsGravityResponse:
    return await execute(GRAVITY, request, repo, save=request.save_experiment)


def _shm_response(
    request: FoundationsShmRequest, r: shm.ShmComputation, metadata: RunMetadata
) -> FoundationsShmResponse:
    return FoundationsShmResponse(
        model=shm.MODEL_INFO,
        setup=request.setup,
        units=shm.UNITS,
        assumptions=shm.ASSUMPTIONS,
        shm=ShmOut(**r.shm),
        curves=ShmCurves(**r.curves),
        checks=r.checks,
        notes=r.notes,
        metadata=metadata,
    )


def _shm_tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    # sin, cos and the AGM's square roots: libm's sin and cos may differ in the last bit
    # between machines (as decision 33), so 1e-12 relative.
    reason = "Rounding only; sin and cos can differ in the last bit between machines."
    rules = dict.fromkeys(
        [k for k in summary if k != "kind"], Tolerance(relative=1e-12, absolute=0.0, reason=reason)
    )
    rules["kind"] = Tolerance(relative=0.0, absolute=0.0, reason="A label: compared exactly.")
    return rules


def _shm_headline(s: dict[str, Any]) -> str:
    head = f"{s['kind']}: T {fmt.sig(s['period'])} s, v_max {fmt.sig(s['max_speed'])} m/s"
    if "period_exact" in s:
        head += f", exact T {fmt.sig(s['period_exact'])} s"
    return head


SHM = ModelEntry(
    info=shm.MODEL_INFO,
    request_type=FoundationsShmRequest,
    compute=shm.run,
    inputs=lambda req, _: req.model_dump(exclude={"save_experiment"}),
    summary=lambda r: r.summary,
    respond=_shm_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: FoundationsShmRequest.model_validate(
        {**inputs, "save_experiment": False}
    ),
    tolerances=_shm_tolerances,
    headline=_shm_headline,
)


@router.get("/shm/info")
def foundations_shm_info() -> ModelInfo:
    return shm.MODEL_INFO


@router.get("/shm/presets")
def foundations_shm_presets() -> list[dict[str, Any]]:
    return [{"id": k, "note": SHM_NOTES[k], "request": v} for k, v in SHM_PRESETS.items()]


@router.post("/shm/simulate")
async def simulate_foundations_shm(
    request: FoundationsShmRequest, repo: Repository
) -> FoundationsShmResponse:
    return await execute(SHM, request, repo, save=request.save_experiment)


def _kinematics_response(
    request: FoundationsKinematicsRequest,
    r: kinematics.KinematicsComputation,
    metadata: RunMetadata,
) -> FoundationsKinematicsResponse:
    return FoundationsKinematicsResponse(
        model=kinematics.MODEL_INFO,
        setup=request.setup,
        units=kinematics.UNITS,
        assumptions=kinematics.ASSUMPTIONS,
        line=None if r.line is None else KinLineOut(**r.line),
        line_curves=None if r.line_curves is None else KinLineCurves(**r.line_curves),
        projectile=None if r.projectile is None else ProjectileOut(**r.projectile),
        projectile_curves=None
        if r.projectile_curves is None
        else ProjectileCurves(**r.projectile_curves),
        checks=r.checks,
        notes=r.notes,
        metadata=metadata,
    )


def _kinematics_tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    # A line run uses only +, −, × and ÷; a projectile also uses sin, cos, atan2 and hypot, and
    # the drag path exp and a root-finder, which libm may round differently between machines
    # (as decision 33): 1e-12 relative for every number.
    reason = "Rounding only; libm's sin, cos, exp and atan2 can differ in the last bit."
    rules = dict.fromkeys(
        [k for k in summary if k != "kind"], Tolerance(relative=1e-12, absolute=0.0, reason=reason)
    )
    rules["kind"] = Tolerance(relative=0.0, absolute=0.0, reason="A label: compared exactly.")
    # A displacement can be exactly 0 (back where it started): an absolute floor of 1e-12 m.
    for k in ("s_end", "area_under_vt"):
        if k in rules:
            rules[k] = Tolerance(relative=1e-12, absolute=1e-12, reason=reason)
    return rules


def _kinematics_headline(s: dict[str, Any]) -> str:
    if s["kind"] == "line":
        return f"line: v {fmt.sig(s['v_end'])} m/s, s {fmt.sig(s['s_end'])} m at the end"
    return (
        f"projectile: range {fmt.sig(s['range'])} m, flight {fmt.sig(s['time_of_flight'])} s, "
        f"height {fmt.sig(s['max_height'])} m"
    )


KINEMATICS = ModelEntry(
    info=kinematics.MODEL_INFO,
    request_type=FoundationsKinematicsRequest,
    compute=kinematics.run,
    inputs=lambda req, _: req.model_dump(exclude={"save_experiment"}),
    summary=lambda r: r.summary,
    respond=_kinematics_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: FoundationsKinematicsRequest.model_validate(
        {**inputs, "save_experiment": False}
    ),
    tolerances=_kinematics_tolerances,
    headline=_kinematics_headline,
)


@router.get("/kinematics/info")
def foundations_kinematics_info() -> ModelInfo:
    return kinematics.MODEL_INFO


@router.get("/kinematics/presets")
def foundations_kinematics_presets() -> list[dict[str, Any]]:
    return [
        {"id": k, "note": KINEMATICS_NOTES[k], "request": v} for k, v in KINEMATICS_PRESETS.items()
    ]


@router.post("/kinematics/simulate")
async def simulate_foundations_kinematics(
    request: FoundationsKinematicsRequest, repo: Repository
) -> FoundationsKinematicsResponse:
    return await execute(KINEMATICS, request, repo, save=request.save_experiment)


def _decay_response(
    request: FoundationsDecayRequest, r: decay.DecayComputation, metadata: RunMetadata
) -> FoundationsDecayResponse:
    return FoundationsDecayResponse(
        model=decay.MODEL_INFO,
        parameters=DecayInputs.model_validate(request.model_dump(exclude={"save_experiment"})),
        units=decay.UNITS,
        assumptions=decay.ASSUMPTIONS,
        decay=r.decay,
        curves=r.curves,
        checks=r.checks,
        notes=r.notes,
        metadata=metadata,
    )


_DECAY_COUNTS = ("first_run_final",)


def _decay_tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    # The counts are integers from seeded streams: exact on the same NumPy and platform (plan
    # D7). λ uses log, the means and the fit sums and logs of those integers, which libm may
    # round differently in the last bit between machines (as decision 33): 1e-12 relative.
    reason = "Rounding only; libm's log and exp can differ in the last bit."
    rules = dict.fromkeys(
        [k for k in summary if k not in _DECAY_COUNTS],
        Tolerance(relative=1e-12, absolute=0.0, reason=reason),
    )
    for k in _DECAY_COUNTS:
        rules[k] = Tolerance(
            relative=0.0, absolute=0.0, reason="An integer count from a seeded stream."
        )
    return rules


def _decay_headline(s: dict[str, Any]) -> str:
    head = f"λ {fmt.sig(s['decay_constant'])}, mean N at T½ {fmt.sig(s['mean_at_half_life'])}"
    if s.get("half_life_fit") is not None:
        head += f", fitted T½ {fmt.sig(s['half_life_fit'])}"
    return head


DECAY = ModelEntry(
    info=decay.MODEL_INFO,
    request_type=FoundationsDecayRequest,
    compute=decay.run,
    inputs=lambda req, _: req.model_dump(exclude={"save_experiment"}),
    summary=lambda r: r.summary,
    respond=_decay_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: FoundationsDecayRequest.model_validate(
        {**inputs, "save_experiment": False}
    ),
    tolerances=_decay_tolerances,
    headline=_decay_headline,
)


@router.get("/decay/info")
def foundations_decay_info() -> ModelInfo:
    return decay.MODEL_INFO


@router.get("/decay/presets")
def foundations_decay_presets() -> list[dict[str, Any]]:
    return [{"id": k, "note": DECAY_NOTES[k], "request": v} for k, v in DECAY_PRESETS.items()]


@router.post("/decay/simulate")
async def simulate_foundations_decay(
    request: FoundationsDecayRequest, repo: Repository
) -> FoundationsDecayResponse:
    return await execute(DECAY, request, repo, save=request.save_experiment)


def _uncertainty_response(
    request: FoundationsUncertaintyRequest,
    r: uncertainty.UncertaintyComputation,
    metadata: RunMetadata,
) -> FoundationsUncertaintyResponse:
    return FoundationsUncertaintyResponse(
        model=uncertainty.MODEL_INFO,
        parameters=UncertaintyInputs.model_validate(
            request.model_dump(exclude={"save_experiment"})
        ),
        units=uncertainty.UNITS,
        assumptions=uncertainty.ASSUMPTIONS,
        result=r.result,
        checks=r.checks,
        notes=r.notes,
        metadata=metadata,
    )


def _uncertainty_tolerances(
    inputs: dict[str, Any], summary: dict[str, Any]
) -> dict[str, Tolerance]:
    # Plain float arithmetic and a seeded PCG64 sample: identical on the same NumPy and
    # platform. NumPy's normal sampler and power use libm, which may round differently in the
    # last bit between machines (as decision 33), and sums of 10⁶ such values carry it.
    # The absolute term covers a mean near 0 (a ≈ b subtracted): 1e-12 of the run's own scale.
    reason = "Rounding only; libm and summation order can differ in the last bits."
    scale = max(abs(summary["value"]), summary["ib_absolute"], summary["mc_sd"])
    return dict.fromkeys(summary, Tolerance(relative=1e-12, absolute=1e-12 * scale, reason=reason))


def _uncertainty_headline(s: dict[str, Any]) -> str:
    return (
        f"f {fmt.sig(s['value'])} ± {fmt.sig(s['ib_absolute'])} (IB), "
        f"sample sd {fmt.sig(s['mc_sd'])}"
    )


UNCERTAINTY = ModelEntry(
    info=uncertainty.MODEL_INFO,
    request_type=FoundationsUncertaintyRequest,
    compute=uncertainty.run,
    inputs=lambda req, _: req.model_dump(exclude={"save_experiment"}),
    summary=lambda r: r.summary,
    respond=_uncertainty_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: FoundationsUncertaintyRequest.model_validate(
        {**inputs, "save_experiment": False}
    ),
    tolerances=_uncertainty_tolerances,
    headline=_uncertainty_headline,
)


@router.get("/uncertainty/info")
def foundations_uncertainty_info() -> ModelInfo:
    return uncertainty.MODEL_INFO


@router.get("/uncertainty/presets")
def foundations_uncertainty_presets() -> list[dict[str, Any]]:
    return [
        {"id": k, "note": UNCERTAINTY_NOTES[k], "request": v}
        for k, v in UNCERTAINTY_PRESETS.items()
    ]


@router.post("/uncertainty/simulate")
async def simulate_foundations_uncertainty(
    request: FoundationsUncertaintyRequest, repo: Repository
) -> FoundationsUncertaintyResponse:
    return await execute(UNCERTAINTY, request, repo, save=request.save_experiment)


def _graphing_response(
    request: FoundationsGraphingRequest,
    r: graphing.GraphingComputation,
    metadata: RunMetadata,
) -> FoundationsGraphingResponse:
    return FoundationsGraphingResponse(
        model=graphing.MODEL_INFO,
        parameters=GraphingInputs.model_validate(request.model_dump(exclude={"save_experiment"})),
        units=graphing.UNITS,
        assumptions=graphing.ASSUMPTIONS,
        result=r.result,
        checks=r.checks,
        notes=r.notes,
        metadata=metadata,
    )


def _graphing_tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    # Deterministic float arithmetic (sums, products, one square root): identical on the same
    # platform; BLAS dot products may sum in another order elsewhere. The count and the fit
    # flag are exact.
    reason = "Rounding only; summation order can differ in the last bits."
    rules = dict.fromkeys(summary, Tolerance(relative=1e-12, absolute=1e-12, reason=reason))
    for k in ("n_points", "line_fits_all"):
        rules[k] = Tolerance(relative=0.0, absolute=0.0, reason="A count or a yes/no.")
    return rules


def _graphing_headline(s: dict[str, Any]) -> str:
    head = f"gradient {fmt.sig(s['gradient'])} ± {fmt.sig(s['gradient_uncertainty'])}"
    if not s["line_fits_all"]:
        head += " (no line fits every bar)"
    return head


GRAPHING = ModelEntry(
    info=graphing.MODEL_INFO,
    request_type=FoundationsGraphingRequest,
    compute=graphing.run,
    inputs=lambda req, _: req.model_dump(exclude={"save_experiment"}),
    summary=lambda r: r.summary,
    respond=_graphing_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: FoundationsGraphingRequest.model_validate(
        {**inputs, "save_experiment": False}
    ),
    tolerances=_graphing_tolerances,
    headline=_graphing_headline,
)


@router.get("/graphing/info")
def foundations_graphing_info() -> ModelInfo:
    return graphing.MODEL_INFO


@router.get("/graphing/presets")
def foundations_graphing_presets() -> list[dict[str, Any]]:
    return [{"id": k, "note": GRAPHING_NOTES[k], "request": v} for k, v in GRAPHING_PRESETS.items()]


@router.post("/graphing/simulate")
async def simulate_foundations_graphing(
    request: FoundationsGraphingRequest, repo: Repository
) -> FoundationsGraphingResponse:
    return await execute(GRAPHING, request, repo, save=request.save_experiment)
