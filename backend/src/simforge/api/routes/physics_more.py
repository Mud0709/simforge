"""The pendulum, the charged particle, the drag comparison, the π collisions and the
three stars on a figure eight over HTTP."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from simforge.api.dependencies import Repository
from simforge.api.runs import ModelEntry, Tolerance, execute
from simforge.core import formatting as fmt
from simforge.core.schemas import ModelInfo, RunMetadata, StrictModel
from simforge.physics.charged import model as charged
from simforge.physics.charged import schemas as charged_schemas
from simforge.physics.charged.schemas import ChargedRequest, ChargedResponse
from simforge.physics.collisions import pi_model, pi_schemas
from simforge.physics.collisions.pi_schemas import PiRequest, PiResponse
from simforge.physics.pendulum import model as pendulum
from simforge.physics.pendulum import schemas as pendulum_schemas
from simforge.physics.pendulum.schemas import PendulumRequest, PendulumResponse
from simforge.physics.projectile import comparison, comparison_schemas
from simforge.physics.projectile.comparison_schemas import (
    DragComparisonRequest,
    DragComparisonResponse,
)
from simforge.physics.three_body import model as three_body
from simforge.physics.three_body import schemas as three_body_schemas
from simforge.physics.three_body.schemas import FigureEightRequest, FigureEightResponse

router = APIRouter(prefix="/physics", tags=["physics"])


def _presets(module: Any) -> list[dict[str, Any]]:
    return [
        {"id": k, "note": module.PRESET_NOTES[k], "request": v} for k, v in module.PRESETS.items()
    ]


def _rebuild[R: StrictModel](request_type: type[R]) -> Any:
    return lambda inputs, _: request_type.model_validate({**inputs, "save_experiment": False})


def _inputs(request: StrictModel, _: Any) -> dict[str, Any]:
    return request.model_dump(exclude={"save_experiment"})


def _formula(scale: float = 0.0) -> Tolerance:
    return Tolerance(
        relative=1e-12,
        absolute=1e-12 * scale,
        reason="Engineering tolerance, not a proved bound: a few formula steps, each rounded at "
        "about 1e-16; library functions can differ in the last bits between machines.",
    )


# --- The pendulum ---------------------------------------------------------------------------


def _pendulum_response(
    r: PendulumRequest, c: pendulum.PendulumComputation, metadata: RunMetadata
) -> PendulumResponse:
    return PendulumResponse(
        **_inputs(r, None),
        model=pendulum.MODEL_INFO,
        units=pendulum.UNITS,
        assumptions=pendulum.ASSUMPTIONS,
        pendulum=c.pendulum,
        curves=c.curves,
        period_curve=c.period_curve,
        checks=c.checks,
        metadata=metadata,
    )


def _pendulum_tolerances(inputs: dict[str, Any], _: dict[str, Any]) -> dict[str, Tolerance]:
    weight = inputs["mass"] * inputs["g"]
    # At 90° the force at release is 0 up to rounding of the weight, so its scale is the weight.
    rules = {f: _formula() for f in pendulum_schemas.PendulumOut.model_fields}
    return {**rules, "rod_force_release": _formula(weight)}


PENDULUM = ModelEntry(
    info=pendulum.MODEL_INFO,
    request_type=PendulumRequest,
    compute=pendulum.run,
    inputs=_inputs,
    summary=lambda c: c.summary,
    respond=_pendulum_response,
    elapsed_ms=lambda c: c.elapsed_ms,
    rebuild=_rebuild(PendulumRequest),
    tolerances=_pendulum_tolerances,
    headline=lambda s: (
        f"One swing takes {fmt.words(s['period'])} s, "
        f"{fmt.words(s['period_ratio'])} times the small-swing time"
    ),
)


@router.get("/pendulum/info")
def pendulum_info() -> ModelInfo:
    return pendulum.MODEL_INFO


@router.get("/pendulum/presets")
def pendulum_presets() -> list[dict[str, Any]]:
    return _presets(pendulum_schemas)


@router.post("/pendulum/simulate")
async def simulate_pendulum(request: PendulumRequest, repo: Repository) -> PendulumResponse:
    return await execute(PENDULUM, request, repo, save=request.save_experiment)


# --- The charged particle -------------------------------------------------------------------


def _charged_response(
    r: ChargedRequest, c: charged.ChargedComputation, metadata: RunMetadata
) -> ChargedResponse:
    return ChargedResponse(
        **_inputs(r, None),
        model=charged.MODEL_INFO,
        units=charged.UNITS,
        assumptions=charged.ASSUMPTIONS,
        motion=c.motion,
        curves=c.curves,
        speed_curve=c.speed_curve,
        checks=c.checks,
        metadata=metadata,
    )


CHARGED = ModelEntry(
    info=charged.MODEL_INFO,
    request_type=ChargedRequest,
    compute=charged.run,
    inputs=_inputs,
    summary=lambda c: c.summary,
    respond=_charged_response,
    elapsed_ms=lambda c: c.elapsed_ms,
    rebuild=_rebuild(ChargedRequest),
    tolerances=lambda _i, _s: {
        **{f: _formula() for f in charged_schemas.ChargedOut.model_fields},
        "direction": Tolerance.exact("A direction: another one is a different motion."),
    },
    headline=lambda s: f"A circle of radius {fmt.words(s['radius'])} m, {s['direction']}",
)


@router.get("/charged-particle/info")
def charged_info() -> ModelInfo:
    return charged.MODEL_INFO


@router.get("/charged-particle/presets")
def charged_presets() -> list[dict[str, Any]]:
    return _presets(charged_schemas)


@router.post("/charged-particle/simulate")
async def simulate_charged(request: ChargedRequest, repo: Repository) -> ChargedResponse:
    return await execute(CHARGED, request, repo, save=request.save_experiment)


# --- The π collisions -----------------------------------------------------------------------


def _pi_response(r: PiRequest, c: pi_model.PiComputation, metadata: RunMetadata) -> PiResponse:
    return PiResponse(
        **_inputs(r, None),
        model=pi_model.MODEL_INFO,
        units=pi_model.UNITS,
        assumptions=pi_model.ASSUMPTIONS,
        mass_ratio=c.mass_ratio,
        small_width=pi_model.SMALL_W,
        big_width=pi_model.BIG_W,
        collisions=c.collisions,
        wall_collisions=c.wall_collisions,
        block_collisions=c.collisions - c.wall_collisions,
        formula=c.formula,
        pi_digits=c.pi_digits,
        last_collision=c.last_collision,
        closest=c.closest,
        v_small_end=c.v_end[0],
        v_big_end=c.v_end[1],
        frames=c.frames,
        circle=c.circle,
        checks=c.checks,
        metadata=metadata,
    )


def _pi_tolerances(inputs: dict[str, Any], _: dict[str, Any]) -> dict[str, Tolerance]:
    count = Tolerance.exact("A count: a different one is a different run.")
    chain = Tolerance(
        relative=1e-8,
        absolute=1e-8 * inputs["speed"] * 10.0 ** (inputs["digits"] - 1),
        reason="Engineering tolerance, not a proved bound: up to 31,415 collisions, each rounded "
        "at about 1e-16 of the fastest speed.",
    )
    return {
        "collisions": count,
        "wall_collisions": count,
        "formula": count,
        "last_collision": chain,
        "v_*_end": chain,
    }


PI = ModelEntry(
    info=pi_model.MODEL_INFO,
    request_type=PiRequest,
    compute=pi_model.run,
    inputs=_inputs,
    summary=lambda c: c.summary,
    respond=_pi_response,
    elapsed_ms=lambda c: c.elapsed_ms,
    rebuild=_rebuild(PiRequest),
    tolerances=_pi_tolerances,
    headline=lambda s: fmt.count(s["collisions"], "collision"),
)


@router.get("/collisions/pi/info")
def pi_info() -> ModelInfo:
    return pi_model.MODEL_INFO


@router.get("/collisions/pi/presets")
def pi_presets() -> list[dict[str, Any]]:
    return _presets(pi_schemas)


@router.post("/collisions/pi/simulate")
async def simulate_pi(request: PiRequest, repo: Repository) -> PiResponse:
    return await execute(PI, request, repo, save=request.save_experiment)


# --- Two kinds of drag ----------------------------------------------------------------------


def _comparison_response(
    r: DragComparisonRequest, c: comparison.DragComparison, metadata: RunMetadata
) -> DragComparisonResponse:
    return DragComparisonResponse(
        **_inputs(r, None),
        model=comparison.MODEL_INFO,
        units=comparison.UNITS,
        assumptions=comparison.ASSUMPTIONS,
        flights=c.flights,
        angles=comparison.ANGLES.tolist(),
        force_curve=c.force_curve,
        checks=c.checks,
        metadata=metadata,
    )


def _comparison_tolerances(_: dict[str, Any], s: dict[str, Any]) -> dict[str, Tolerance]:
    solver = Tolerance(
        relative=1e-8,
        absolute=0.0,
        reason="Engineering tolerance, not a proved bound: 100 times the solver's rtol of 1e-10.",
    )
    angle = Tolerance(
        relative=0.0,
        absolute=0.01,
        reason="The range is flat at its peak, so the best angle is only found to about 0.001°; "
        "ten times that is allowed.",
    )
    fields = ("range", "flight_time", "max_height", "impact_speed")
    return {"*.best_angle_deg": angle, **{f"*.{f}": solver for f in fields}}


COMPARISON = ModelEntry(
    info=comparison.MODEL_INFO,
    request_type=DragComparisonRequest,
    compute=comparison.run,
    inputs=_inputs,
    summary=lambda c: c.summary,
    respond=_comparison_response,
    elapsed_ms=lambda c: c.elapsed_ms,
    rebuild=_rebuild(DragComparisonRequest),
    tolerances=_comparison_tolerances,
    headline=lambda s: (
        f"{fmt.words(s['none']['range'])} m with no air, "
        f"{fmt.words(s['quadratic']['range'])} m with quadratic drag, "
        f"{fmt.words(s['linear']['range'])} m with linear"
    ),
)


@router.get("/projectile/drag-comparison/info")
def comparison_info() -> ModelInfo:
    return comparison.MODEL_INFO


@router.get("/projectile/drag-comparison/presets")
def comparison_presets() -> list[dict[str, Any]]:
    return _presets(comparison_schemas)


@router.post("/projectile/drag-comparison/simulate")
async def simulate_comparison(
    request: DragComparisonRequest, repo: Repository
) -> DragComparisonResponse:
    return await execute(COMPARISON, request, repo, save=request.save_experiment)


# --- Three stars on a figure eight ----------------------------------------------------------


def _eight_response(
    r: FigureEightRequest, c: three_body.FigureEightComputation, metadata: RunMetadata
) -> FigureEightResponse:
    return FigureEightResponse(
        **_inputs(r, None),
        model=three_body.MODEL_INFO,
        units=three_body.UNITS,
        assumptions=three_body.ASSUMPTIONS,
        motion=c.motion,
        curves=c.curves,
        checks=c.checks,
        metadata=metadata,
    )


def _eight_tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    exact = "A count or a word: another one is a different motion."
    sample = 1.0 / three_body.SAMPLES_PER_LOOP
    where = (
        "Two solutions 100 times apart in accuracy agree to 0.1% of the size over the whole run, "
        "far more than rounding on another machine moves one of them. "
    )
    return {
        "period": _formula(),
        "ending": Tolerance.exact(exact),
        "kept_the_eight": Tolerance.exact(exact),
        "loops_on_the_eight": Tolerance.exact(exact),
        "turned": Tolerance(
            relative=0.0,
            absolute=0.2,
            reason=where + "0.1% of the size is under 0.1 degrees; "
            "0.2 degrees leaves room for the fit.",
        ),
        **{
            f: Tolerance(
                relative=0.0,
                absolute=1.5 * sample * scale,
                reason="A run that ends early may end one sample sooner or later.",
            )
            for f, scale in (("followed", summary["period"]), ("loops_followed", 1.0))
        },
        **{
            f: Tolerance(
                relative=0.02,
                absolute=0.0,
                reason=where + "Read at the solver's own steps, which may fall elsewhere: 2% is "
                "an engineering allowance.",
            )
            for f in ("closest", "top_speed")
        },
    }


def _eight_headline(s: dict[str, Any]) -> str:
    if s["kept_the_eight"]:
        return f"Kept to the figure eight for {fmt.count(s['loops_on_the_eight'], 'loop')}"
    if s["loops_on_the_eight"] == 0:
        return "Left the figure eight within the first loop"
    return f"Left the figure eight after {fmt.count(s['loops_on_the_eight'], 'loop')}"


FIGURE_EIGHT = ModelEntry(
    info=three_body.MODEL_INFO,
    request_type=FigureEightRequest,
    compute=three_body.run,
    inputs=_inputs,
    summary=lambda c: c.summary,
    respond=_eight_response,
    elapsed_ms=lambda c: c.elapsed_ms,
    rebuild=_rebuild(FigureEightRequest),
    tolerances=_eight_tolerances,
    headline=_eight_headline,
)


@router.get("/three-body/figure-eight/info")
def figure_eight_info() -> ModelInfo:
    return three_body.MODEL_INFO


@router.get("/three-body/figure-eight/presets")
def figure_eight_presets() -> list[dict[str, Any]]:
    return _presets(three_body_schemas)


@router.post("/three-body/figure-eight/simulate")
async def simulate_figure_eight(
    request: FigureEightRequest, repo: Repository
) -> FigureEightResponse:
    return await execute(FIGURE_EIGHT, request, repo, save=request.save_experiment)
