"""Kinetic-theory gas of hard discs over HTTP (roadmap 4.5, slice 3)."""

from __future__ import annotations

import math
from typing import Any

from fastapi import APIRouter

from simforge.api.dependencies import Repository
from simforge.api.runs import ModelEntry, Tolerance, execute
from simforge.core import formatting as fmt
from simforge.core.schemas import ModelInfo, RunMetadata
from simforge.physics.kinetic import gas_model as model
from simforge.physics.kinetic.gas_schemas import (
    K_B,
    PRESET_NOTES,
    PRESETS,
    GasBlocks,
    GasFrames,
    GasRequest,
    GasResponse,
    SpeciesOut,
    SpeedHistogram,
)

router = APIRouter(prefix="/physics", tags=["physics"])


def _response(request: GasRequest, c: model.GasComputation, metadata: RunMetadata) -> GasResponse:
    return GasResponse(
        model=model.MODEL_INFO,
        species=request.species,
        radius=request.radius,
        box_width=request.box_width,
        box_height=request.box_height,
        temperature=request.temperature,
        start=request.start,
        seed=request.seed,
        max_events=request.max_events,
        units=model.UNITS,
        assumptions=model.ASSUMPTIONS,
        n=c.n,
        eta=c.eta,
        area=c.area,
        perimeter=c.perimeter,
        ke0=c.ke0,
        ke_end=c.ke_end,
        temperature_measured=c.temperature,
        events=c.events,
        pair_events=c.pair_events,
        simultaneous_events=c.simultaneous_events,
        t_end=c.t_end,
        equilibrated=c.equilibrated,
        t_equilibrated=c.t_equilibrated,
        pair_collisions_per_disc=c.pair_collisions_per_disc,
        z=c.z,
        z_se=c.z_se,
        z_virial=c.z_virial,
        z_henderson=c.z_henderson,
        blocks=GasBlocks(
            t_start=[b[0] for b in c.block_t],
            t_end=[b[1] for b in c.block_t],
            z=c.block_z,
            temperature=c.block_temperature,
        ),
        species_results=[
            SpeciesOut(
                mass=s.mass,
                count=s.count,
                temperature=s.temperature,
                speed_samples=len(s.speed_samples),
                ks_statistic=s.ks_statistic,
                ks_pvalue=s.ks_pvalue,
            )
            for s in c.species
        ],
        histograms=[
            SpeedHistogram(
                edges=h.edges,
                counts=h.counts,
                finite_n=h.finite_n,
                maxwell_boltzmann=h.maxwell_boltzmann,
            )
            for h in c.histograms
        ],
        frames=GasFrames(t=c.frame_t, x=c.frame_x, y=c.frame_y, species=c.disc_species),
        checks=c.checks,
        notes=c.notes,
        metadata=metadata,
    )


def _rebuild(inputs: dict[str, Any]) -> GasRequest:
    return GasRequest.model_validate({**inputs, "save_experiment": False})


def _tolerances(inputs: dict[str, Any], _summary: dict[str, Any]) -> dict[str, Tolerance]:
    # Rebuilt from the validated inputs, never from the stored summary (a record is data).
    request = _rebuild(inputs)
    ke0 = request.n * K_B * request.temperature
    m_min = min(s.mass for s in request.species)
    t_cross = max(request.box_width, request.box_height) / math.sqrt(2.0 * ke0 / m_min)
    reason = (
        "Engineering tolerance, not a proved bound (as 4.2, plan D7): the engine uses only "
        "correctly rounded operations and the seeded PCG64 generator, so a replay is normally "
        "bitwise equal; 1e-9 relative of the run's scale leaves a margin for a library's last "
        "bit (the time averages and the KS p-value use NumPy and SciPy). A code change that "
        "alters the event sequence shows as differing counts (hard discs are chaotic)."
    )

    def scaled(scale: float) -> Tolerance:
        return Tolerance(relative=1e-9, absolute=1e-9 * scale, reason=reason)

    exact = Tolerance.exact("A count or a flag: a different value is a different run.")
    return {
        "n": exact,
        "events": exact,
        "pair_events": exact,
        "simultaneous_events": exact,
        "equilibrated": exact,
        "species.*.samples": exact,
        "eta": scaled(1.0),
        "t_end": scaled(t_cross),
        "ke0": scaled(ke0),
        "ke_end": scaled(ke0),
        "temperature": scaled(request.temperature),
        "z": scaled(1.0),
        "z_se": scaled(1.0),
        "pair_collisions_per_disc": scaled(1.0),
        "species.*.temperature": scaled(request.temperature),
        "species.*.ks_statistic": scaled(1.0),
        "species.*.ks_pvalue": scaled(1.0),
    }


def _headline(s: dict[str, Any]) -> str:
    if s["z"] is None:
        return f"{s['n']} discs, not settled yet"
    return f"{s['n']} discs, {fmt.words(s['z'])} times the ideal gas pressure"


GAS = ModelEntry(
    info=model.MODEL_INFO,
    request_type=GasRequest,
    compute=model.run,
    inputs=lambda req, _: req.model_dump(exclude={"save_experiment"}),
    summary=model.summary,
    respond=_response,
    elapsed_ms=lambda c: c.elapsed_ms,
    rebuild=lambda inputs, _: _rebuild(inputs),
    tolerances=_tolerances,
    headline=_headline,
)


@router.get("/kinetic/gas/info")
def kinetic_gas_info() -> ModelInfo:
    return model.MODEL_INFO


@router.get("/kinetic/gas/presets")
def kinetic_gas_presets() -> list[dict[str, Any]]:
    return [{"id": k, "note": PRESET_NOTES[k], "request": v} for k, v in PRESETS.items()]


@router.post("/kinetic/gas/simulate")
async def simulate_kinetic_gas(request: GasRequest, repo: Repository) -> GasResponse:
    return await execute(GAS, request, repo, save=request.save_experiment)
