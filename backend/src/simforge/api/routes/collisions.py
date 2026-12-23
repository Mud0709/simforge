"""Collisions over HTTP: on a line (roadmap 4.1) and discs in a box (roadmap 4.2)."""

from __future__ import annotations

import math
from typing import Any

from fastapi import APIRouter

from simforge.api.dependencies import Repository
from simforge.api.runs import ModelEntry, Tolerance, execute
from simforge.core import formatting as fmt
from simforge.core.schemas import ModelInfo, RunMetadata
from simforge.physics.collisions import discs_model, model
from simforge.physics.collisions.discs_schemas import PRESET_NOTES as DISCS_PRESET_NOTES
from simforge.physics.collisions.discs_schemas import PRESETS as DISCS_PRESETS
from simforge.physics.collisions.discs_schemas import (
    DiscEventRow,
    DiscSamples,
    DiscsRequest,
    DiscsResponse,
    JamContactRow,
    JamRow,
)
from simforge.physics.collisions.schemas import (
    PRESET_NOTES,
    PRESETS,
    EventRow,
    LineRequest,
    LineResponse,
    Samples,
)

router = APIRouter(prefix="/physics", tags=["physics"])


def _response(
    request: LineRequest, r: model.LineComputation, metadata: RunMetadata
) -> LineResponse:
    return LineResponse(
        model=model.MODEL_INFO,
        blocks=request.blocks,
        left_wall=request.left_wall,
        right_wall=request.right_wall,
        restitution=request.restitution,
        wall_restitution=request.wall_restitution,
        duration=request.duration,
        max_events=request.max_events,
        n_samples=request.n_samples,
        units=model.UNITS,
        assumptions=model.ASSUMPTIONS,
        events=[
            EventRow(
                t=ev.t,
                kind=ev.kind,
                i=ev.i,
                impulse=ev.impulse,
                dke=ev.dke,
                v_after=list(ev.v_after),
                momentum=ev.momentum,
                simultaneous=ev.simultaneous,
            )
            for ev in r.events
        ],
        events_total=r.events_total,
        wall_events=r.wall_events,
        simultaneous_events=r.simultaneous_events,
        stopped_reason=r.stopped_reason,
        t_end=r.t_end,
        collapse_flag=r.collapse_flag,
        frames_skip_collisions=r.frames_skip_collisions,
        samples=Samples(t=r.samples_t, x=r.samples_x, v=r.samples_v),
        p0=r.p0,
        p_end=r.p_end,
        v_end=list(r.summary["v_end"]),
        ke0=r.ke0,
        ke_end=r.ke_end,
        wall_impulse_total=r.wall_impulse_total,
        dke_total=r.dke_total,
        checks=r.checks,
        notes=r.notes,
        metadata=metadata,
    )


def _tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    # Plan D8, rebuilt from the validated inputs (never the stored summary): one rule per field.
    request = LineRequest.model_validate({**inputs, "save_experiment": False})
    blocks = request.blocks
    v_max = max(abs(b.v0) for b in blocks)
    p_scale = sum(b.mass for b in blocks) * v_max
    ke_scale = 0.5 * sum(b.mass for b in blocks) * v_max * v_max
    reason = (
        "Engineering tolerance, not a proved bound (plan D8): each value comes from a chain of "
        "rounded operations (about 1e-16 relative each); 1e-9 of the run's scale leaves a wide "
        "margin. A last-bit change can reorder a near-simultaneous pair, and then the replay "
        "honestly says the counts differ."
    )

    def scaled(scale: float) -> Tolerance:
        return Tolerance(relative=1e-9, absolute=1e-9 * scale, reason=reason)

    exact = Tolerance.exact("A count, a reason or a flag: a different value is a different run.")
    return {
        "events_total": exact,
        "wall_events": exact,
        "simultaneous_events": exact,
        "stopped_reason": exact,
        "collapse_flag": exact,
        "t_end": scaled(request.duration),
        "v_end*": scaled(v_max),
        "p_end": scaled(p_scale),
        "wall_impulse_total": scaled(2.0 * p_scale),
        "ke_end": scaled(ke_scale),
        "dke_total": scaled(ke_scale),
    }


def _headline(s: dict[str, Any]) -> str:
    walls = s["wall_events"]
    return fmt.count(s["events_total"], "collision") + (f", {walls} with walls" if walls else "")


LINE = ModelEntry(
    info=model.MODEL_INFO,
    request_type=LineRequest,
    compute=model.run,
    inputs=lambda req, _: req.model_dump(exclude={"save_experiment"}),
    summary=lambda r: r.summary,
    respond=_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: LineRequest.model_validate({**inputs, "save_experiment": False}),
    tolerances=_tolerances,
    headline=_headline,
)


@router.get("/collisions/line/info")
def collisions_line_info() -> ModelInfo:
    return model.MODEL_INFO


@router.get("/collisions/line/presets")
def collisions_line_presets() -> list[dict[str, Any]]:
    return [{"id": k, "note": PRESET_NOTES[k], "request": v} for k, v in PRESETS.items()]


@router.post("/collisions/line/simulate")
async def simulate_collisions_line(request: LineRequest, repo: Repository) -> LineResponse:
    return await execute(LINE, request, repo, save=request.save_experiment)


# Roadmap 4.2: discs in a box (plan D8-D9), the same rules as the line model.


def _discs_response(
    request: DiscsRequest, r: discs_model.DiscsComputation, metadata: RunMetadata
) -> DiscsResponse:
    return DiscsResponse(
        model=discs_model.MODEL_INFO,
        discs=request.discs,
        box_width=request.box_width,
        box_height=request.box_height,
        restitution=request.restitution,
        wall_restitution=request.wall_restitution,
        duration=request.duration,
        max_events=request.max_events,
        n_samples=request.n_samples,
        jam_rule=request.jam_rule,
        units=discs_model.UNITS,
        assumptions=discs_model.ASSUMPTIONS,
        events=[
            DiscEventRow(
                t=ev.t,
                kind=ev.kind,
                i=ev.i,
                j=ev.j,
                impulse=list(ev.impulse),
                dke=ev.dke,
                v_after=[list(q) for q in ev.v_after],
                momentum=list(ev.momentum),
                simultaneous=ev.simultaneous,
            )
            for ev in r.events
        ],
        events_total=r.events_total,
        wall_events=r.wall_events,
        jam_events=len(r.jams),
        jams=[
            JamRow(
                event=jam.event,
                t=jam.t,
                contacts=[
                    JamContactRow(kind=c.kind, i=c.i, j=c.j, push=c.push, separating=c.separating)
                    for c in jam.contacts
                ],
            )
            for jam in r.jams
        ],
        simultaneous_events=r.simultaneous_events,
        stopped_reason=r.stopped_reason,
        t_end=r.t_end,
        collapse_flag=r.collapse_flag,
        frames_skip_collisions=r.frames_skip_collisions,
        samples=DiscSamples(
            t=r.samples_t, x=r.samples_x, y=r.samples_y, vx=r.samples_vx, vy=r.samples_vy
        ),
        p0=r.p0,
        p_end=r.p_end,
        v_end=r.v_end,
        ke0=r.ke0,
        ke_end=r.ke_end,
        angular_momentum0=r.angular_momentum0,
        wall_impulse_total=r.wall_impulse_total,
        dke_total=r.dke_total,
        checks=r.checks,
        notes=r.notes,
        metadata=metadata,
    )


def _discs_tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    # Plan D9, rebuilt from the validated inputs (never the stored summary): one rule per field.
    request = DiscsRequest.model_validate({**inputs, "save_experiment": False})
    discs = request.discs
    v_max = max(math.hypot(d.vx0, d.vy0) for d in discs)
    mass = sum(d.mass for d in discs)
    p_scale = mass * v_max
    ke_scale = 0.5 * mass * v_max * v_max
    reason = (
        "Engineering tolerance, not a proved bound (plan D9): each value comes from a chain of "
        "rounded operations (about 1e-16 relative each); 1e-9 of the run's scale leaves a wide "
        "margin. The engine uses only correctly rounded operations, so a replay on any machine "
        "is normally bitwise equal; a different event sequence after a code change honestly "
        "shows as differing counts (2-D collisions are chaotic)."
    )

    def scaled(scale: float) -> Tolerance:
        return Tolerance(relative=1e-9, absolute=1e-9 * scale, reason=reason)

    exact = Tolerance.exact("A count, a reason or a flag: a different value is a different run.")
    return {
        "events_total": exact,
        "wall_events": exact,
        "jam_events": exact,
        "simultaneous_events": exact,
        "stopped_reason": exact,
        "collapse_flag": exact,
        "t_end": scaled(request.duration),
        "v_end*": scaled(v_max),
        "p_end*": scaled(p_scale),
        "wall_impulse_total*": scaled(2.0 * p_scale),
        "ke_end": scaled(ke_scale),
        "dke_total": scaled(ke_scale),
    }


DISCS = ModelEntry(
    info=discs_model.MODEL_INFO,
    request_type=DiscsRequest,
    compute=discs_model.run,
    inputs=lambda req, _: req.model_dump(exclude={"save_experiment"}),
    summary=lambda r: r.summary,
    respond=_discs_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: DiscsRequest.model_validate({**inputs, "save_experiment": False}),
    tolerances=_discs_tolerances,
    headline=_headline,
)


@router.get("/collisions/discs/info")
def collisions_discs_info() -> ModelInfo:
    return discs_model.MODEL_INFO


@router.get("/collisions/discs/presets")
def collisions_discs_presets() -> list[dict[str, Any]]:
    return [
        {"id": k, "note": DISCS_PRESET_NOTES[k], "request": v} for k, v in DISCS_PRESETS.items()
    ]


@router.post("/collisions/discs/simulate")
async def simulate_collisions_discs(request: DiscsRequest, repo: Repository) -> DiscsResponse:
    return await execute(DISCS, request, repo, save=request.save_experiment)
