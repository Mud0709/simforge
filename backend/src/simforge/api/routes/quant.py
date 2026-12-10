from __future__ import annotations

import base64
from typing import Any

from fastapi import APIRouter

from simforge.api.dependencies import Repository
from simforge.api.runs import ModelEntry, Tolerance, execute
from simforge.core.schemas import RunMetadata
from simforge.quant.data import model as cleaning
from simforge.quant.data.recipe import RECIPE_SUPPLIED
from simforge.quant.data.schemas import CleanRequest, CleanResponse
from simforge.quant.profiling import model as profiling
from simforge.quant.profiling.schemas import (
    ProfileRequest,
    ProfileResponse,
    SampleInfo,
)

router = APIRouter(prefix="/quant", tags=["quant"])


def _profile_inputs(_: ProfileRequest, result: profiling.ProfileComputation) -> dict[str, Any]:
    # Identity of the computation: the file's bytes (by hash and size) and every option.
    # No rows, file name or column names: overrides use positions; markers are typed settings.
    return {
        "dataset": {"sha256": result.dataset.sha256, "byte_size": result.dataset.byte_size},
        "options": result.options.model_dump(mode="json"),
    }


def _profile_summary(result: profiling.ProfileComputation) -> dict[str, Any]:
    return {
        "source": result.dataset.source,
        "sample_id": result.dataset.sample_id,
        "rows": len(result.table.rows),
        "columns": len(result.table.header),
        "missing_cells": result.missing_cells,
        "duplicate_rows": result.duplicates.duplicate_rows,
        "mixed_columns": sum(1 for c in result.columns if profiling.is_mixed(c)),
    }


def _profile_response(
    request: ProfileRequest, result: profiling.ProfileComputation, metadata: RunMetadata
) -> ProfileResponse:
    return ProfileResponse(
        model=profiling.MODEL_INFO,
        dataset=result.dataset,
        options=result.options,
        n_rows=len(result.table.rows),
        n_columns=len(result.table.header),
        blank_lines_skipped=result.table.blank_lines_skipped,
        missing_cells=result.missing_cells,
        duplicates=result.duplicates,
        columns=result.columns,
        preview=result.preview,
        assumptions=profiling.ASSUMPTIONS,
        checks=result.checks,
        method_note=profiling.METHOD_NOTE,
        metadata=metadata,
    )


def _profile_rebuild(inputs: dict[str, Any], dataset: bytes | None) -> ProfileRequest:
    """A profile request from stored inputs. A bundled sample is found by its hash; an
    uploaded file was never stored, so its bytes must be supplied again."""
    if dataset is not None:
        source: dict[str, Any] = {
            "kind": "upload",
            "content_base64": base64.b64encode(dataset).decode("ascii"),
        }
    else:
        sample_id = profiling.sample_with_hash(inputs["dataset"]["sha256"])
        if sample_id is None:
            raise LookupError("this run profiled an uploaded file; supply the same file again")
        source = {"kind": "sample", "sample_id": sample_id}
    return ProfileRequest.model_validate(
        {"source": source, "options": inputs["options"], "save_experiment": False}
    )


DATASET_PROFILE = ModelEntry(
    info=profiling.MODEL_INFO,
    request_type=ProfileRequest,
    compute=profiling.run,
    inputs=_profile_inputs,
    summary=_profile_summary,
    respond=_profile_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=_profile_rebuild,
    # Every stored value is a count or a label: a profile involves no floating-point result
    # in its summary, so any change is a real change.
    tolerances=lambda inputs, summary: {
        "*": Tolerance.exact("Counts and labels: exact, by definition of a profile.")
    },
    # A bundled sample is found again by its hash; an uploaded file must be supplied.
    replay_needs_file=lambda inputs: (
        profiling.sample_with_hash(inputs["dataset"]["sha256"]) is None
    ),
    headline=lambda s: (
        f"{s['rows']} rows \N{MULTIPLICATION SIGN} {s['columns']} columns, "
        f"{s['missing_cells']} missing cells, {s['duplicate_rows']} duplicate rows"
    ),
)


@router.get("/datasets/samples")
def list_samples() -> list[SampleInfo]:
    return [info for _, info in profiling.SAMPLES.values()]


@router.post("/datasets/profile")
async def profile_dataset(request: ProfileRequest, repo: Repository) -> ProfileResponse:
    return await execute(DATASET_PROFILE, request, repo, save=request.save_experiment)


# --- Cleaning recipes (roadmap 5.1) ---------------------------------------------------------


def _clean_inputs(_: CleanRequest, result: cleaning.CleanComputation) -> dict[str, Any]:
    # The recipe names columns and holds values from the file, so only its hash and length
    # are stored, as with the file itself (plan D6).
    return {
        "dataset": {"sha256": result.dataset.sha256, "byte_size": result.dataset.byte_size},
        "options": result.options.model_dump(mode="json"),
        "recipe": {"sha256": result.recipe_sha256, "steps": result.recipe_steps},
    }


def _clean_summary(result: cleaning.CleanComputation) -> dict[str, Any]:
    return {
        "source": result.dataset.source,
        "sample_id": result.dataset.sample_id,
        "rows_in": result.n_rows_in,
        "rows": len(result.table.rows),
        "columns": len(result.table.header),
        "missing_cells": result.description.missing_cells,
        "duplicate_rows": result.description.duplicates.duplicate_rows,
        "cells_changed": sum(s.cells_changed for s in result.table.log),
    }


def _clean_response(
    request: CleanRequest, result: cleaning.CleanComputation, metadata: RunMetadata
) -> CleanResponse:
    d = result.description
    return CleanResponse(
        model=cleaning.MODEL_INFO,
        dataset=result.dataset,
        options=result.options,
        recipe_sha256=result.recipe_sha256,
        recipe_log=cleaning.step_logs(result.table),
        n_rows_in=result.n_rows_in,
        n_rows=len(result.table.rows),
        n_columns=len(result.table.header),
        missing_cells=d.missing_cells,
        duplicates=d.duplicates,
        columns=d.columns,
        preview=d.preview,
        preview_source_rows=result.preview_source_rows,
        assumptions=cleaning.ASSUMPTIONS,
        checks=result.checks,
        method_note=cleaning.METHOD_NOTE,
        metadata=metadata,
    )


def _clean_rebuild(inputs: dict[str, Any], dataset: bytes | None) -> CleanRequest:
    """A clean request from stored inputs. The file and a recipe with steps were never
    stored: the file comes back as ``dataset`` and the recipe as ``inputs["recipe_supplied"]``,
    both checked against their stored SHA-256 by ``api/rerun.py`` before this is called."""
    profile = _profile_rebuild(inputs, dataset)
    stored = inputs["recipe"]
    supplied = inputs.get(RECIPE_SUPPLIED)
    if supplied is None:
        if stored["steps"] != 0:
            raise LookupError(
                "this run used a cleaning recipe, which is not stored; supply the same recipe again"
            )
        supplied = {"steps": []}
    return CleanRequest.model_validate(
        {
            "source": profile.source.model_dump(mode="json"),
            "options": inputs["options"],
            "recipe": supplied,
            "save_experiment": False,
        }
    )


DATA_CLEAN = ModelEntry(
    info=cleaning.MODEL_INFO,
    request_type=CleanRequest,
    compute=cleaning.run,
    inputs=_clean_inputs,
    summary=_clean_summary,
    respond=_clean_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=_clean_rebuild,
    tolerances=lambda inputs, summary: {
        "*": Tolerance.exact("Counts and labels: exact, by definition of a cleaned table.")
    },
    replay_needs_file=lambda inputs: (
        profiling.sample_with_hash(inputs["dataset"]["sha256"]) is None
    ),
    replay_needs_recipe=lambda inputs: inputs["recipe"]["steps"] != 0,
    headline=lambda s: (
        f"{s['rows_in']} \N{RIGHTWARDS ARROW} {s['rows']} rows \N{MULTIPLICATION SIGN} "
        f"{s['columns']} columns, {s['cells_changed']} cells filled"
    ),
)


@router.post("/data/clean")
async def clean_dataset(request: CleanRequest, repo: Repository) -> CleanResponse:
    return await execute(DATA_CLEAN, request, repo, save=request.save_experiment)
