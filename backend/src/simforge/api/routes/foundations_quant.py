"""IB Foundations (Track A), Quant Research Lab modules."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from simforge.api.dependencies import Repository
from simforge.api.runs import ModelEntry, Tolerance, execute
from simforge.core import formatting as fmt
from simforge.core.schemas import ModelInfo, RunMetadata
from simforge.foundations.quant.descriptive import model as descriptive
from simforge.foundations.quant.descriptive.schemas import (
    DescriptiveRequest,
    DescriptiveResponse,
)

router = APIRouter(prefix="/foundations/quant", tags=["foundations"])


def _descriptive_response(
    request: DescriptiveRequest, r: descriptive.DescriptiveComputation, metadata: RunMetadata
) -> DescriptiveResponse:
    return DescriptiveResponse(
        model=descriptive.MODEL_INFO,
        units=descriptive.UNITS,
        assumptions=descriptive.ASSUMPTIONS,
        values=request.values,
        n=r.n,
        sorted_values=r.sorted_values,
        mean=r.mean,
        median=r.median,
        modes=r.modes,
        mode_count=r.mode_count,
        min=r.min,
        max=r.max,
        range=r.range,
        ib=r.ib,
        interpolated=r.interpolated,
        class_width=request.class_width,
        grouped=r.grouped,
        scale=request.scale,
        shift=request.shift,
        transformed=r.transformed,
        predicted=r.predicted,
        checks=r.checks,
        method_note=descriptive.METHOD_NOTE,
        metadata=metadata,
    )


def _descriptive_tolerances(_: dict[str, Any], __: dict[str, Any]) -> dict[str, Tolerance]:
    # Each figure is an exact rational rounded once (sigma: a correctly rounded square root of
    # one), with only integer and rational arithmetic before that, so a replay on any platform
    # gives the same bits.
    return {"*": Tolerance.exact("Exact rational arithmetic, rounded once: no platform drift.")}


DESCRIPTIVE = ModelEntry(
    info=descriptive.MODEL_INFO,
    request_type=DescriptiveRequest,
    compute=descriptive.run,
    # The class width is stored only when it was chosen, as runs from before it existed.
    inputs=lambda req, _: req.model_dump(
        include={"values", "scale", "shift", "class_width"}, exclude_none=True
    ),
    summary=lambda r: {
        "n": r.n,
        "mean": r.mean,
        "median": r.median,
        "ib_q1": r.ib.q1,
        "ib_q3": r.ib.q3,
        "ib_standard_deviation": r.ib.standard_deviation,
        "outliers": len(r.ib.outliers),
    },
    respond=_descriptive_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: DescriptiveRequest.model_validate(
        {**inputs, "save_experiment": False}
    ),
    tolerances=_descriptive_tolerances,
    headline=lambda s: (
        f"Mean {fmt.words(s['mean'])}, median {fmt.words(s['median'])}, "
        + fmt.count(s["outliers"], "outlier")
    ),
)


@router.get("/descriptive/info")
def descriptive_info() -> ModelInfo:
    return descriptive.MODEL_INFO


@router.post("/descriptive/run")
async def run_descriptive(request: DescriptiveRequest, repo: Repository) -> DescriptiveResponse:
    return await execute(DESCRIPTIVE, request, repo, save=request.save_experiment)
