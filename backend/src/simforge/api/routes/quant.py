from __future__ import annotations

import base64
from typing import Any

from fastapi import APIRouter

from simforge.api.dependencies import Repository
from simforge.api.runs import ModelEntry, Tolerance, execute
from simforge.core import formatting as fmt
from simforge.core.schemas import RunMetadata
from simforge.quant.backtest import model as backtesting
from simforge.quant.backtest import overfit_model as overfitting
from simforge.quant.backtest import sharpe_coverage_model as sharpe_covering
from simforge.quant.backtest import walk_forward_model as walking
from simforge.quant.backtest.schemas import (
    BacktestRequest,
    BacktestResponse,
    OverfitRequest,
    OverfitResponse,
    SharpeCoverageRequest,
    SharpeCoverageResponse,
    WalkForwardRequest,
    WalkForwardResponse,
)
from simforge.quant.data import explore_model as exploring
from simforge.quant.data import model as cleaning
from simforge.quant.data.recipe import RECIPE_SUPPLIED
from simforge.quant.data.schemas import (
    CleanRequest,
    CleanResponse,
    ExploreRequest,
    ExploreResponse,
)
from simforge.quant.data.table import load_table
from simforge.quant.profiling import model as profiling
from simforge.quant.profiling.schemas import (
    ProfileRequest,
    ProfileResponse,
    SampleInfo,
)
from simforge.quant.series import forecast_coverage_model as forecast_covering
from simforge.quant.series import forecast_model as forecasting
from simforge.quant.series import model as analysing
from simforge.quant.series.schemas import (
    ForecastCoverageRequest,
    ForecastCoverageResponse,
    ForecastRequest,
    ForecastResponse,
    SeriesRequest,
    SeriesResponse,
)
from simforge.quant.stats import correlation_model as correlating
from simforge.quant.stats import coverage_model as covering
from simforge.quant.stats import ols_coverage_model as ols_covering
from simforge.quant.stats import ols_model as regressing
from simforge.quant.stats.first_intervals import FirstIntervals
from simforge.quant.stats.schemas import (
    CorrelationRequest,
    CorrelationResponse,
    CoverageRequest,
    CoverageResponse,
    IntervalTrack,
    OlsCoverageRequest,
    OlsCoverageResponse,
    OlsRequest,
    OlsResponse,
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


_RULE_WORDS = {
    "buy_and_hold": "Buy and hold",
    "ma_crossover": "Moving averages",
    "momentum": "Momentum",
    "mean_reversion": "Mean reversion",
}


def _rule_words(rule: str) -> str:
    return _RULE_WORDS.get(rule, rule.replace("_", " "))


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
        f"{fmt.count(s['rows'], 'row')}, {fmt.count(s['columns'], 'column')}, "
        + fmt.count(s["missing_cells"], "missing cell")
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
        f"{s['rows']:,} of {fmt.count(s['rows_in'], 'row')} left, "
        + fmt.count(s["cells_changed"], "gap")
        + " filled"
    ),
)


@router.post("/data/clean")
async def clean_dataset(request: CleanRequest, repo: Repository) -> CleanResponse:
    return await execute(DATA_CLEAN, request, repo, save=request.save_experiment)


# --- Exploration (roadmap 5.2) ---------------------------------------------------------------


def _explore_inputs(_: ExploreRequest, result: exploring.ExploreComputation) -> dict[str, Any]:
    # Columns are stored as positions in the cleaned table, never names, which are file
    # content (plan, slice 2); the empty choice is stored as the columns it resolved to.
    return {
        "dataset": {"sha256": result.dataset.sha256, "byte_size": result.dataset.byte_size},
        "options": result.options.model_dump(mode="json"),
        "recipe": {"sha256": result.recipe_sha256, "steps": result.recipe_steps},
        "columns": result.positions,
        "time_column": result.time_position,
    }


def _explore_summary(result: exploring.ExploreComputation) -> dict[str, Any]:
    return {
        "source": result.dataset.source,
        "sample_id": result.dataset.sample_id,
        "rows": result.n_rows,
        "columns": len(result.columns),
        "complete_rows": result.scatter.n_complete,
        "shown_every_k": result.scatter.k,
        "time_rows_left_out": None if result.time is None else result.time.rows_left_out,
        "gaps": None if result.time is None else result.time.gaps_total,
    }


def _explore_response(
    request: ExploreRequest, result: exploring.ExploreComputation, metadata: RunMetadata
) -> ExploreResponse:
    return ExploreResponse(
        model=exploring.MODEL_INFO,
        dataset=result.dataset,
        options=result.options,
        recipe_sha256=result.recipe_sha256,
        recipe_steps=result.recipe_steps,
        n_rows=result.n_rows,
        columns=result.columns,
        scatter=result.scatter,
        time=result.time,
        assumptions=exploring.ASSUMPTIONS,
        checks=result.checks,
        method_note=exploring.METHOD_NOTE,
        metadata=metadata,
    )


def _explore_rebuild(inputs: dict[str, Any], dataset: bytes | None) -> ExploreRequest:
    """An explore request from stored inputs: the file and recipe as for a cleaning run, then
    the stored positions mapped back to the cleaned table's names."""
    clean = _clean_rebuild(inputs, dataset)
    _, table = load_table(clean.source, clean.options, clean.recipe)
    header = table.header
    positions: list[int] = inputs["columns"]
    time_position: int | None = inputs["time_column"]
    extra = [] if time_position is None else [time_position]
    if any(not 0 <= i < len(header) for i in [*positions, *extra]):
        raise LookupError("the stored column positions do not fit the cleaned table")
    return ExploreRequest.model_validate(
        {
            "source": clean.source.model_dump(mode="json"),
            "options": inputs["options"],
            "recipe": clean.recipe.model_dump(mode="json"),
            "columns": [header[i] for i in positions],
            "time_column": None if time_position is None else header[time_position],
            "save_experiment": False,
        }
    )


DATA_EXPLORE = ModelEntry(
    info=exploring.MODEL_INFO,
    request_type=ExploreRequest,
    compute=exploring.run,
    inputs=_explore_inputs,
    summary=_explore_summary,
    respond=_explore_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=_explore_rebuild,
    # The stored summary holds counts only (statistics stay in the response), so any change
    # is a real change.
    tolerances=lambda inputs, summary: {
        "*": Tolerance.exact("Counts: exact, by definition of the shown subset and the gaps.")
    },
    replay_needs_file=lambda inputs: (
        profiling.sample_with_hash(inputs["dataset"]["sha256"]) is None
    ),
    replay_needs_recipe=lambda inputs: inputs["recipe"]["steps"] != 0,
    headline=lambda s: (
        f"{fmt.count(s['columns'], 'column')}, "
        f"{s['complete_rows']:,} of {fmt.count(s['rows'], 'row')} complete"
    ),
)


@router.post("/data/explore")
async def explore_dataset(request: ExploreRequest, repo: Repository) -> ExploreResponse:
    return await execute(DATA_EXPLORE, request, repo, save=request.save_experiment)


# --- Correlation (roadmap 5.3) ---------------------------------------------------------------


def _correlation_inputs(
    _: CorrelationRequest, result: correlating.CorrelationComputation
) -> dict[str, Any]:
    # As exploration: columns as positions in the cleaned table, never names.
    return {
        "dataset": {"sha256": result.dataset.sha256, "byte_size": result.dataset.byte_size},
        "options": result.options.model_dump(mode="json"),
        "recipe": {"sha256": result.recipe_sha256, "steps": result.recipe_steps},
        "columns": result.positions,
        "confidence": result.confidence,
    }


def _correlation_summary(result: correlating.CorrelationComputation) -> dict[str, Any]:
    return {
        "source": result.dataset.source,
        "sample_id": result.dataset.sample_id,
        "rows": result.n_rows,
        "columns": len(result.columns),
        "pairs": len(result.pairs),
        "pairs_with_pearson": sum(p.pearson.value is not None for p in result.pairs),
        "clipped": result.clipped,
    }


def _correlation_response(
    request: CorrelationRequest, result: correlating.CorrelationComputation, metadata: RunMetadata
) -> CorrelationResponse:
    return CorrelationResponse(
        model=correlating.MODEL_INFO,
        dataset=result.dataset,
        options=result.options,
        recipe_sha256=result.recipe_sha256,
        recipe_steps=result.recipe_steps,
        n_rows=result.n_rows,
        confidence=result.confidence,
        columns=result.columns,
        pairs=result.pairs,
        many_tests_note=correlating.many_tests_note(len(result.pairs)),
        assumptions=correlating.ASSUMPTIONS,
        checks=result.checks,
        method_note=correlating.METHOD_NOTE,
        metadata=metadata,
    )


def _correlation_rebuild(inputs: dict[str, Any], dataset: bytes | None) -> CorrelationRequest:
    """As exploration: the file and recipe as for a cleaning run, then positions to names."""
    clean = _clean_rebuild(inputs, dataset)
    _, table = load_table(clean.source, clean.options, clean.recipe)
    positions: list[int] = inputs["columns"]
    if any(not 0 <= i < len(table.header) for i in positions):
        raise LookupError("the stored column positions do not fit the cleaned table")
    return CorrelationRequest.model_validate(
        {
            "source": clean.source.model_dump(mode="json"),
            "options": inputs["options"],
            "recipe": clean.recipe.model_dump(mode="json"),
            "columns": [table.header[i] for i in positions],
            "confidence": inputs["confidence"],
            "save_experiment": False,
        }
    )


STATS_CORRELATION = ModelEntry(
    info=correlating.MODEL_INFO,
    request_type=CorrelationRequest,
    compute=correlating.run,
    inputs=_correlation_inputs,
    summary=_correlation_summary,
    respond=_correlation_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=_correlation_rebuild,
    # Counts only in the stored summary; coefficients stay in the response (and its digest).
    tolerances=lambda inputs, summary: {
        "*": Tolerance.exact("Counts: exact, by definition of the pairs and rows used.")
    },
    replay_needs_file=lambda inputs: (
        profiling.sample_with_hash(inputs["dataset"]["sha256"]) is None
    ),
    replay_needs_recipe=lambda inputs: inputs["recipe"]["steps"] != 0,
    headline=lambda s: (
        f"{fmt.count(s['columns'], 'column')} compared over {fmt.count(s['rows'], 'row')}"
    ),
)


@router.post("/stats/correlation")
async def correlation(request: CorrelationRequest, repo: Repository) -> CorrelationResponse:
    return await execute(STATS_CORRELATION, request, repo, save=request.save_experiment)


def _tracks(first: list[FirstIntervals]) -> list[IntervalTrack]:
    return [
        IntervalTrack(method=f.method, truth=f.truth, low=f.low, high=f.high, contains=f.contains)
        for f in first
    ]


def _coverage_inputs(request: CoverageRequest, _: covering.CoverageComputation) -> dict[str, Any]:
    return request.model_dump(mode="json", exclude={"save_experiment"})


def _coverage_summary(result: covering.CoverageComputation) -> dict[str, Any]:
    return {
        "pearson_hits": result.pearson.hits,
        "spearman_hits": None if result.spearman is None else result.spearman.hits,
        "replications": result.request.replications,
    }


def _coverage_response(
    request: CoverageRequest, result: covering.CoverageComputation, metadata: RunMetadata
) -> CoverageResponse:
    return CoverageResponse(
        model=covering.MODEL_INFO,
        rho=request.rho,
        n=request.n,
        replications=request.replications,
        confidence=request.confidence,
        scenario=request.scenario,
        seed=request.seed,
        pearson=result.pearson,
        exact_pearson_coverage=result.exact,
        spearman=result.spearman,
        perfect_spearman=result.result.perfect_spearman,
        first_intervals=_tracks(result.result.first),
        assumptions=covering.ASSUMPTIONS,
        checks=result.checks,
        method_note=covering.METHOD_NOTE,
        metadata=metadata,
    )


STATS_CORRELATION_COVERAGE = ModelEntry(
    info=covering.MODEL_INFO,
    request_type=CoverageRequest,
    compute=covering.run,
    inputs=_coverage_inputs,
    summary=_coverage_summary,
    respond=_coverage_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, dataset: CoverageRequest.model_validate(
        {**inputs, "save_experiment": False}
    ),
    # Seeded counts: the same seed gives the same draws, so any change is a real change.
    tolerances=lambda inputs, summary: {
        "*": Tolerance.exact("Seeded counts: exact for the same NumPy generator.")
    },
    headline=lambda s: (
        f"{s['pearson_hits']:,} of {s['replications']:,} intervals caught the true value"
    ),
)


@router.post("/stats/correlation/coverage")
async def correlation_coverage(request: CoverageRequest, repo: Repository) -> CoverageResponse:
    return await execute(STATS_CORRELATION_COVERAGE, request, repo, save=request.save_experiment)


# --- OLS (roadmap 5.4) --------------------------------------------------------------------------


def _ols_inputs(_: OlsRequest, result: regressing.OlsComputation) -> dict[str, Any]:
    # As exploration: columns as positions in the cleaned table, never names.
    return {
        "dataset": {"sha256": result.dataset.sha256, "byte_size": result.dataset.byte_size},
        "options": result.options.model_dump(mode="json"),
        "recipe": {"sha256": result.recipe_sha256, "steps": result.recipe_steps},
        "response": result.response.index,
        "predictors": [c.index for c in result.predictors],
        "intercept": result.intercept,
        "confidence": result.confidence,
        "robust": list(result.robust),
        "time_column": result.time_position,
    }


def _ols_summary(result: regressing.OlsComputation) -> dict[str, Any]:
    return {
        "source": result.dataset.source,
        "sample_id": result.dataset.sample_id,
        "rows": result.n_rows,
        "rows_used": result.fit.n_used,
        "coefficients": result.fit.p,
        "perfect": result.fit.perfect,
    }


def _ols_response(
    request: OlsRequest, result: regressing.OlsComputation, metadata: RunMetadata
) -> OlsResponse:
    return OlsResponse(
        model=regressing.MODEL_INFO,
        dataset=result.dataset,
        options=result.options,
        recipe_sha256=result.recipe_sha256,
        recipe_steps=result.recipe_steps,
        n_rows=result.n_rows,
        response=result.response,
        predictors=result.predictors,
        intercept=result.intercept,
        confidence=result.confidence,
        robust=result.robust,
        coefficients=result.coefficients,
        fit=result.fit,
        residual_plot=result.residual_plot,
        qq=result.qq,
        cooks=result.cooks,
        high_leverage=result.high_leverage,
        tests=result.tests,
        durbin_watson=result.durbin_watson,
        notes=result.notes,
        assumptions=regressing.ASSUMPTIONS,
        checks=result.checks,
        method_note=regressing.METHOD_NOTE,
        metadata=metadata,
    )


def _ols_rebuild(inputs: dict[str, Any], dataset: bytes | None) -> OlsRequest:
    """As exploration: the file and recipe as for a cleaning run, then positions to names."""
    clean = _clean_rebuild(inputs, dataset)
    _, table = load_table(clean.source, clean.options, clean.recipe)
    header = table.header
    response: int = inputs["response"]
    predictors: list[int] = inputs["predictors"]
    time_position: int | None = inputs["time_column"]
    extra = [] if time_position is None else [time_position]
    if any(not 0 <= i < len(header) for i in [response, *predictors, *extra]):
        raise LookupError("the stored column positions do not fit the cleaned table")
    return OlsRequest.model_validate(
        {
            "source": clean.source.model_dump(mode="json"),
            "options": inputs["options"],
            "recipe": clean.recipe.model_dump(mode="json"),
            "response": header[response],
            "predictors": [header[i] for i in predictors],
            "intercept": inputs["intercept"],
            "confidence": inputs["confidence"],
            "robust": inputs["robust"],
            "time_column": None if time_position is None else header[time_position],
            "save_experiment": False,
        }
    )


STATS_OLS = ModelEntry(
    info=regressing.MODEL_INFO,
    request_type=OlsRequest,
    compute=regressing.run,
    inputs=_ols_inputs,
    summary=_ols_summary,
    respond=_ols_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=_ols_rebuild,
    # Counts only in the stored summary; coefficients stay in the response (and its digest).
    tolerances=lambda inputs, summary: {
        "*": Tolerance.exact("Counts: exact, by definition of the rows and coefficients used.")
    },
    replay_needs_file=lambda inputs: (
        profiling.sample_with_hash(inputs["dataset"]["sha256"]) is None
    ),
    replay_needs_recipe=lambda inputs: inputs["recipe"]["steps"] != 0,
    headline=lambda s: f"Line fitted to {s['rows_used']:,} of {fmt.count(s['rows'], 'row')}",
)


@router.post("/stats/ols")
async def ols(request: OlsRequest, repo: Repository) -> OlsResponse:
    return await execute(STATS_OLS, request, repo, save=request.save_experiment)


def _ols_coverage_inputs(
    request: OlsCoverageRequest, _: ols_covering.OlsCoverageComputation
) -> dict[str, Any]:
    return request.model_dump(mode="json", exclude={"save_experiment"})


def _ols_coverage_summary(result: ols_covering.OlsCoverageComputation) -> dict[str, Any]:
    return {
        "classical_hits": result.result.hits["classical"],
        "hc3_hits": result.result.hits["HC3"],
        "replications": result.request.replications,
    }


def _ols_coverage_response(
    request: OlsCoverageRequest,
    result: ols_covering.OlsCoverageComputation,
    metadata: RunMetadata,
) -> OlsCoverageResponse:
    r = result.result
    return OlsCoverageResponse(
        model=ols_covering.MODEL_INFO,
        n=request.n,
        replications=request.replications,
        confidence=request.confidence,
        scenario=request.scenario,
        seed=request.seed,
        true_slope=2.0,
        counts=result.counts,
        first_intervals=_tracks(r.first),
        nominal_band_low=result.band[0],
        nominal_band_high=result.band[1],
        max_leverage=r.max_leverage,
        x_min=r.x_min,
        x_max=r.x_max,
        slope_mean=r.slope_mean,
        slope_sd=r.slope_sd,
        assumptions=ols_covering.ASSUMPTIONS,
        checks=result.checks,
        method_note=ols_covering.METHOD_NOTE,
        metadata=metadata,
    )


STATS_OLS_COVERAGE = ModelEntry(
    info=ols_covering.MODEL_INFO,
    request_type=OlsCoverageRequest,
    compute=ols_covering.run,
    inputs=_ols_coverage_inputs,
    summary=_ols_coverage_summary,
    respond=_ols_coverage_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, dataset: OlsCoverageRequest.model_validate(
        {**inputs, "save_experiment": False}
    ),
    # Seeded counts: the same seed gives the same draws, so any change is a real change.
    tolerances=lambda inputs, summary: {
        "*": Tolerance.exact("Seeded counts: exact for the same NumPy generator.")
    },
    headline=lambda s: (
        f"{s['classical_hits']:,} of {s['replications']:,} usual error bars caught the true "
        f"slope, and {s['hc3_hits']:,} robust ones"
    ),
)


@router.post("/stats/ols/coverage")
async def ols_coverage(request: OlsCoverageRequest, repo: Repository) -> OlsCoverageResponse:
    return await execute(STATS_OLS_COVERAGE, request, repo, save=request.save_experiment)


# --- Time series (roadmap 5.5) ------------------------------------------------------------------


def _series_inputs(_: SeriesRequest, result: analysing.SeriesComputation) -> dict[str, Any]:
    # Columns as positions in the cleaned table, never names; the other settings as sent, so
    # nulls (the defaults that depend on n) stay null and replay chooses them again.
    return {
        "dataset": {"sha256": result.dataset.sha256, "byte_size": result.dataset.byte_size},
        "options": result.options.model_dump(mode="json"),
        "recipe": {"sha256": result.recipe_sha256, "steps": result.recipe_steps},
        "column": result.column.index,
        "time_column": None if result.time_column is None else result.time_column.index,
        "transform": result.transform,
        **result.settings.model_dump(mode="json"),
    }


def _series_summary(result: analysing.SeriesComputation) -> dict[str, Any]:
    tests = result.stationarity
    return {
        "source": result.dataset.source,
        "sample_id": result.dataset.sample_id,
        "rows": result.n_rows,
        "n": result.summary.n,
        "lags": result.summary.lags,
        "ljung_box_h": result.ljung_box.h,
        "adf_ran": tests.adf is not None and tests.adf.statistic is not None,
        "kpss_ran": tests.kpss is not None and tests.kpss.statistic is not None,
        "stl_ran": result.decomposed,
        "statsmodels_version": result.statsmodels_version,
    }


def _series_response(
    request: SeriesRequest, result: analysing.SeriesComputation, metadata: RunMetadata
) -> SeriesResponse:
    return SeriesResponse(
        model=analysing.MODEL_INFO,
        dataset=result.dataset,
        options=result.options,
        recipe_sha256=result.recipe_sha256,
        recipe_steps=result.recipe_steps,
        n_rows=result.n_rows,
        column=result.column,
        time_column=result.time_column,
        transform=result.transform,
        settings=result.settings,
        summary=result.summary,
        plot=result.plot,
        autocorrelation=result.autocorrelation,
        ljung_box=result.ljung_box,
        stationarity=result.stationarity,
        decomposed=result.decomposed,
        statsmodels_version=result.statsmodels_version,
        pandas_version=result.pandas_version,
        notes=result.notes,
        assumptions=analysing.ASSUMPTIONS,
        checks=result.checks,
        method_note=analysing.METHOD_NOTE,
        metadata=metadata,
    )


def _series_rebuild(inputs: dict[str, Any], dataset: bytes | None) -> SeriesRequest:
    """As regression: the file and recipe as for a cleaning run, then positions to names."""
    clean = _clean_rebuild(inputs, dataset)
    _, table = load_table(clean.source, clean.options, clean.recipe)
    header = table.header
    column: int = inputs["column"]
    time_position: int | None = inputs["time_column"]
    extra = [] if time_position is None else [time_position]
    if any(not 0 <= i < len(header) for i in [column, *extra]):
        raise LookupError("the stored column positions do not fit the cleaned table")
    return SeriesRequest.model_validate(
        {
            "source": clean.source.model_dump(mode="json"),
            "options": inputs["options"],
            "recipe": clean.recipe.model_dump(mode="json"),
            "column": header[column],
            "time_column": None if time_position is None else header[time_position],
            "transform": inputs["transform"],
            "window": inputs["window"],
            "annualise": inputs["annualise"],
            "lags": inputs["lags"],
            "period": inputs["period"],
            "stl_robust": inputs["stl_robust"],
            "deterministic": inputs["deterministic"],
            "save_experiment": False,
        }
    )


SERIES_ANALYSE = ModelEntry(
    info=analysing.MODEL_INFO,
    request_type=SeriesRequest,
    compute=analysing.run,
    inputs=_series_inputs,
    summary=_series_summary,
    respond=_series_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=_series_rebuild,
    # Counts, flags and the statsmodels version only; a different version shows as a mismatch,
    # since ADF, KPSS and STL come from it.
    tolerances=lambda inputs, summary: {
        "*": Tolerance.exact(
            "Counts and flags: exact by definition; the statsmodels version must match."
        )
    },
    replay_needs_file=lambda inputs: (
        profiling.sample_with_hash(inputs["dataset"]["sha256"]) is None
    ),
    replay_needs_recipe=lambda inputs: inputs["recipe"]["steps"] != 0,
    headline=lambda s: f"{fmt.count(s['n'], 'value')} checked",
)


@router.post("/series/analyse")
async def series_analyse(request: SeriesRequest, repo: Repository) -> SeriesResponse:
    return await execute(SERIES_ANALYSE, request, repo, save=request.save_experiment)


# --- Forecasting (roadmap 5.6) ------------------------------------------------------------------


def _forecast_inputs(_: ForecastRequest, result: forecasting.ForecastComputation) -> dict[str, Any]:
    # As 5.5: columns as positions, the settings as sent (nulls stay null for replay).
    return {
        "dataset": {"sha256": result.dataset.sha256, "byte_size": result.dataset.byte_size},
        "options": result.options.model_dump(mode="json"),
        "recipe": {"sha256": result.recipe_sha256, "steps": result.recipe_steps},
        "column": result.column.index,
        "time_column": None if result.time_column is None else result.time_column.index,
        **result.settings.model_dump(mode="json"),
    }


def _forecast_summary(result: forecasting.ForecastComputation) -> dict[str, Any]:
    r = result.resolved
    return {
        "source": result.dataset.source,
        "sample_id": result.dataset.sample_id,
        "rows": result.n_rows,
        "t": r.t,
        "horizon": r.horizon,
        "methods": list(r.methods),
        "origins_used": r.origins_used,
        "initial": r.initial,
        "ar_order": None if result.ar is None else result.ar.order,
    }


def _forecast_response(
    request: ForecastRequest, result: forecasting.ForecastComputation, metadata: RunMetadata
) -> ForecastResponse:
    return ForecastResponse(
        model=forecasting.MODEL_INFO,
        dataset=result.dataset,
        options=result.options,
        recipe_sha256=result.recipe_sha256,
        recipe_steps=result.recipe_steps,
        n_rows=result.n_rows,
        column=result.column,
        time_column=result.time_column,
        settings=result.settings,
        resolved=result.resolved,
        plot=result.plot,
        forecasts=result.forecasts,
        ar=result.ar,
        evaluation=result.evaluation,
        notes=result.notes,
        assumptions=forecasting.ASSUMPTIONS,
        checks=result.checks,
        method_note=forecasting.METHOD_NOTE,
        metadata=metadata,
    )


def _forecast_rebuild(inputs: dict[str, Any], dataset: bytes | None) -> ForecastRequest:
    """As 5.5: the file and recipe as for a cleaning run, then positions to names."""
    clean = _clean_rebuild(inputs, dataset)
    _, table = load_table(clean.source, clean.options, clean.recipe)
    header = table.header
    column: int = inputs["column"]
    time_position: int | None = inputs["time_column"]
    extra = [] if time_position is None else [time_position]
    if any(not 0 <= i < len(header) for i in [column, *extra]):
        raise LookupError("the stored column positions do not fit the cleaned table")
    return ForecastRequest.model_validate(
        {
            "source": clean.source.model_dump(mode="json"),
            "options": inputs["options"],
            "recipe": clean.recipe.model_dump(mode="json"),
            "column": header[column],
            "time_column": None if time_position is None else header[time_position],
            "log": inputs["log"],
            "horizon": inputs["horizon"],
            "period": inputs["period"],
            "methods": inputs["methods"],
            "ar_order": inputs["ar_order"],
            "origins": inputs["origins"],
            "initial": inputs["initial"],
            "save_experiment": False,
        }
    )


SERIES_FORECAST = ModelEntry(
    info=forecasting.MODEL_INFO,
    request_type=ForecastRequest,
    compute=forecasting.run,
    inputs=_forecast_inputs,
    summary=_forecast_summary,
    respond=_forecast_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=_forecast_rebuild,
    # Counts, the resolved settings and the chosen order only: exact for the same inputs.
    tolerances=lambda inputs, summary: {
        "*": Tolerance.exact("Counts and resolved settings: exact by definition.")
    },
    replay_needs_file=lambda inputs: (
        profiling.sample_with_hash(inputs["dataset"]["sha256"]) is None
    ),
    replay_needs_recipe=lambda inputs: inputs["recipe"]["steps"] != 0,
    headline=lambda s: (
        f"{fmt.count(len(s['methods']), 'method')}, {fmt.count(s['horizon'], 'step')} ahead"
    ),
)


@router.post("/series/forecast")
async def series_forecast(request: ForecastRequest, repo: Repository) -> ForecastResponse:
    return await execute(SERIES_FORECAST, request, repo, save=request.save_experiment)


def _forecast_coverage_response(
    request: ForecastCoverageRequest,
    result: forecast_covering.ForecastCoverageComputation,
    metadata: RunMetadata,
) -> ForecastCoverageResponse:
    return ForecastCoverageResponse(
        model=forecast_covering.MODEL_INFO,
        scenario=request.scenario,
        n=request.n,
        horizon=request.horizon,
        replications=request.replications,
        level=request.level,
        seed=request.seed,
        rows=result.rows,
        first_intervals=_tracks(result.first),
        assumptions=forecast_covering.ASSUMPTIONS,
        checks=result.checks,
        method_note=forecast_covering.METHOD_NOTE,
        metadata=metadata,
    )


SERIES_FORECAST_COVERAGE = ModelEntry(
    info=forecast_covering.MODEL_INFO,
    request_type=ForecastCoverageRequest,
    compute=forecast_covering.run,
    inputs=lambda request, _: request.model_dump(mode="json", exclude={"save_experiment"}),
    summary=lambda result: {
        **{f"{r.row}_hits": r.hits for r in result.rows},
        "replications": result.request.replications,
    },
    respond=_forecast_coverage_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, dataset: ForecastCoverageRequest.model_validate(
        {**inputs, "save_experiment": False}
    ),
    # Seeded counts: the same seed gives the same draws, so any change is a real change.
    tolerances=lambda inputs, summary: {
        "*": Tolerance.exact("Seeded counts: exact for the same NumPy generator.")
    },
    headline=lambda s: f"{s['replications']:,} made-up forecasts checked",
)


@router.post("/series/forecast/coverage")
async def series_forecast_coverage(
    request: ForecastCoverageRequest, repo: Repository
) -> ForecastCoverageResponse:
    return await execute(SERIES_FORECAST_COVERAGE, request, repo, save=request.save_experiment)


def _backtest_inputs(_: BacktestRequest, result: backtesting.BacktestComputation) -> dict[str, Any]:
    # As 5.5-5.6: columns as positions, the settings as sent (nulls stay null for replay).
    return {
        "dataset": {"sha256": result.dataset.sha256, "byte_size": result.dataset.byte_size},
        "options": result.options.model_dump(mode="json"),
        "recipe": {"sha256": result.recipe_sha256, "steps": result.recipe_steps},
        "column": result.column.index,
        "time_column": None if result.time_column is None else result.time_column.index,
        **result.settings.model_dump(mode="json"),
    }


def _backtest_summary(result: backtesting.BacktestComputation) -> dict[str, Any]:
    s, b = result.strategy, result.benchmark
    return {
        "source": result.dataset.source,
        "sample_id": result.dataset.sample_id,
        "rows": result.n_rows,
        "strategy": result.settings.strategy.kind,
        "direction": result.settings.direction,
        "periods": result.resolved.periods,
        "periods_per_year": result.resolved.periods_per_year,
        "trades": s.trades,
        "total_return": s.total_return,
        "sharpe": s.sharpe,
        "max_drawdown": s.max_drawdown,
        "break_even_status": s.break_even_status,
        "benchmark_total_return": b.total_return,
        "ruined": result.ruined is not None,
    }


def _backtest_response(
    request: BacktestRequest, result: backtesting.BacktestComputation, metadata: RunMetadata
) -> BacktestResponse:
    return BacktestResponse(
        model=backtesting.MODEL_INFO,
        dataset=result.dataset,
        options=result.options,
        recipe_sha256=result.recipe_sha256,
        recipe_steps=result.recipe_steps,
        n_rows=result.n_rows,
        column=result.column,
        time_column=result.time_column,
        settings=result.settings,
        resolved=result.resolved,
        strategy=result.strategy,
        benchmark=result.benchmark,
        ruined=result.ruined,
        plot=result.plot,
        notes=result.notes,
        assumptions=backtesting.ASSUMPTIONS,
        checks=result.checks,
        method_note=backtesting.METHOD_NOTE,
        metadata=metadata,
    )


def _backtest_rebuild(inputs: dict[str, Any], dataset: bytes | None) -> BacktestRequest:
    """As 5.5: the file and recipe as for a cleaning run, then positions to names."""
    clean = _clean_rebuild(inputs, dataset)
    _, table = load_table(clean.source, clean.options, clean.recipe)
    header = table.header
    column: int = inputs["column"]
    time_position: int | None = inputs["time_column"]
    extra = [] if time_position is None else [time_position]
    if any(not 0 <= i < len(header) for i in [column, *extra]):
        raise LookupError("the stored column positions do not fit the cleaned table")
    return BacktestRequest.model_validate(
        {
            "source": clean.source.model_dump(mode="json"),
            "options": inputs["options"],
            "recipe": clean.recipe.model_dump(mode="json"),
            "column": header[column],
            "time_column": None if time_position is None else header[time_position],
            "strategy": inputs["strategy"],
            "direction": inputs["direction"],
            "cost_bps": inputs["cost_bps"],
            "periods_per_year": inputs["periods_per_year"],
            "save_experiment": False,
        }
    )


def _backtest_tolerances(_: dict[str, Any], __: dict[str, Any]) -> dict[str, Tolerance]:
    exact = Tolerance.exact("A count, a label or a flag: a different value is a different run.")
    close = Tolerance(
        relative=1e-9,
        absolute=1e-12,
        reason="Engineering tolerance, not a proved bound: each metric is a chain of rounded "
        "operations over at most 50,000 periods (about 1e-16 relative each, so about 1e-11 "
        "accumulated); 1e-9 leaves a wide margin for a different CPU's summation order. Signals "
        "and counts must match exactly.",
    )
    counts = (
        "source",
        "sample_id",
        "rows",
        "strategy",
        "direction",
        "periods",
        "periods_per_year",
        "trades",
        "break_even_status",
        "ruined",
    )
    metrics = ("total_return", "sharpe", "max_drawdown", "benchmark_total_return")
    return {**dict.fromkeys(counts, exact), **dict.fromkeys(metrics, close)}


BACKTEST_RUN = ModelEntry(
    info=backtesting.MODEL_INFO,
    request_type=BacktestRequest,
    compute=backtesting.run,
    inputs=_backtest_inputs,
    summary=_backtest_summary,
    respond=_backtest_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=_backtest_rebuild,
    tolerances=_backtest_tolerances,
    replay_needs_file=lambda inputs: (
        profiling.sample_with_hash(inputs["dataset"]["sha256"]) is None
    ),
    replay_needs_recipe=lambda inputs: inputs["recipe"]["steps"] != 0,
    headline=lambda s: (
        f"{_rule_words(s['strategy'])}, {fmt.count(s['trades'], 'trade')}"
        + (", lost everything" if s["ruined"] else "")
    ),
)


@router.post("/backtest/run")
async def backtest_run(request: BacktestRequest, repo: Repository) -> BacktestResponse:
    return await execute(BACKTEST_RUN, request, repo, save=request.save_experiment)


def _walk_forward_inputs(
    _: WalkForwardRequest, result: walking.WalkForwardComputation
) -> dict[str, Any]:
    # As 6.1: columns as positions, the settings as sent (nulls stay null for replay).
    return {
        "dataset": {"sha256": result.dataset.sha256, "byte_size": result.dataset.byte_size},
        "options": result.options.model_dump(mode="json"),
        "recipe": {"sha256": result.recipe_sha256, "steps": result.recipe_steps},
        "column": result.column.index,
        "time_column": None if result.time_column is None else result.time_column.index,
        **result.settings.model_dump(mode="json"),
    }


def _walk_forward_summary(result: walking.WalkForwardComputation) -> dict[str, Any]:
    o, b, u = result.out_of_sample, result.benchmark, result.uncertainty
    boot = u.bootstrap.sharpe
    return {
        "source": result.dataset.source,
        "sample_id": result.dataset.sample_id,
        "rows": result.n_rows,
        "rule": result.settings.grid.kind,
        "split": result.settings.split.kind,
        "direction": result.settings.direction,
        "configurations": result.resolved.configurations,
        "folds": result.resolved.folds,
        "chosen": [f.chosen for f in result.folds],
        "periods": result.resolved.periods,
        "periods_per_year": result.resolved.periods_per_year,
        "block": result.resolved.block,
        "trades": o.trades,
        "total_return": o.total_return,
        "sharpe": o.sharpe,
        "benchmark_total_return": b.total_return,
        "lo_se": u.lo_se,
        "bootstrap_sharpe_low": None if boot is None else boot[0],
        "bootstrap_sharpe_high": None if boot is None else boot[1],
        "ruined": result.ruined is not None,
    }


def _walk_forward_response(
    request: WalkForwardRequest, result: walking.WalkForwardComputation, metadata: RunMetadata
) -> WalkForwardResponse:
    return WalkForwardResponse(
        model=walking.MODEL_INFO,
        dataset=result.dataset,
        options=result.options,
        recipe_sha256=result.recipe_sha256,
        recipe_steps=result.recipe_steps,
        n_rows=result.n_rows,
        column=result.column,
        time_column=result.time_column,
        settings=result.settings,
        resolved=result.resolved,
        configurations=result.configurations,
        folds=result.folds,
        out_of_sample=result.out_of_sample,
        benchmark=result.benchmark,
        uncertainty=result.uncertainty,
        ruined=result.ruined,
        plot=result.plot,
        notes=result.notes,
        assumptions=walking.ASSUMPTIONS,
        checks=result.checks,
        method_note=walking.METHOD_NOTE,
        metadata=metadata,
    )


def _walk_forward_rebuild(inputs: dict[str, Any], dataset: bytes | None) -> WalkForwardRequest:
    """As 6.1: the file and recipe as for a cleaning run, then positions to names."""
    clean = _clean_rebuild(inputs, dataset)
    _, table = load_table(clean.source, clean.options, clean.recipe)
    header = table.header
    column: int = inputs["column"]
    time_position: int | None = inputs["time_column"]
    extra = [] if time_position is None else [time_position]
    if any(not 0 <= i < len(header) for i in [column, *extra]):
        raise LookupError("the stored column positions do not fit the cleaned table")
    keys = ("grid", "split", "direction", "cost_bps", "periods_per_year", "bootstrap_reps")
    return WalkForwardRequest.model_validate(
        {
            "source": clean.source.model_dump(mode="json"),
            "options": inputs["options"],
            "recipe": clean.recipe.model_dump(mode="json"),
            "column": header[column],
            "time_column": None if time_position is None else header[time_position],
            **{k: inputs[k] for k in keys},
            "block": inputs["block"],
            "seed": inputs["seed"],
            "save_experiment": False,
        }
    )


def _walk_forward_tolerances(_: dict[str, Any], __: dict[str, Any]) -> dict[str, Tolerance]:
    exact = Tolerance.exact(
        "A count, a label, a flag or a chosen setting: a different value is a different run."
    )
    close = Tolerance(
        relative=1e-9,
        absolute=1e-12,
        reason="Engineering tolerance, not a proved bound, as 6.1: chains of rounded "
        "operations over at most 50,000 periods (about 1e-11 accumulated); the bootstrap "
        "draws are the same for the same seed and NumPy, so its interval ends differ only by "
        "such rounding. Choices and counts must match exactly.",
    )
    counts = (
        "source",
        "sample_id",
        "rows",
        "rule",
        "split",
        "direction",
        "configurations",
        "folds",
        "chosen*",  # the list and each of its entries (one per fold)
        "periods",
        "periods_per_year",
        "block",
        "trades",
        "ruined",
    )
    metrics = (
        "total_return",
        "sharpe",
        "benchmark_total_return",
        "lo_se",
        "bootstrap_sharpe_low",
        "bootstrap_sharpe_high",
    )
    return {**dict.fromkeys(counts, exact), **dict.fromkeys(metrics, close)}


BACKTEST_WALK_FORWARD = ModelEntry(
    info=walking.MODEL_INFO,
    request_type=WalkForwardRequest,
    compute=walking.run,
    inputs=_walk_forward_inputs,
    summary=_walk_forward_summary,
    respond=_walk_forward_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=_walk_forward_rebuild,
    tolerances=_walk_forward_tolerances,
    replay_needs_file=lambda inputs: (
        profiling.sample_with_hash(inputs["dataset"]["sha256"]) is None
    ),
    replay_needs_recipe=lambda inputs: inputs["recipe"]["steps"] != 0,
    headline=lambda s: (
        f"{_rule_words(s['rule'])}, tested on {fmt.count(s['periods'], 'unseen period')}"
        + (", lost everything" if s["ruined"] else "")
    ),
)


@router.post("/backtest/walk-forward")
async def backtest_walk_forward(
    request: WalkForwardRequest, repo: Repository
) -> WalkForwardResponse:
    return await execute(BACKTEST_WALK_FORWARD, request, repo, save=request.save_experiment)


def _sharpe_coverage_response(
    request: SharpeCoverageRequest,
    result: sharpe_covering.SharpeCoverageComputation,
    metadata: RunMetadata,
) -> SharpeCoverageResponse:
    return SharpeCoverageResponse(
        model=sharpe_covering.MODEL_INFO,
        scenario=request.scenario,
        sharpe=request.sharpe,
        n=request.n,
        replications=request.replications,
        bootstrap=request.bootstrap,
        bootstrap_reps=request.bootstrap_reps,
        block=result.block,
        seed=request.seed,
        rows=result.rows,
        first_intervals=_tracks(result.first),
        assumptions=sharpe_covering.ASSUMPTIONS,
        checks=result.checks,
        method_note=sharpe_covering.METHOD_NOTE,
        metadata=metadata,
    )


BACKTEST_SHARPE_COVERAGE = ModelEntry(
    info=sharpe_covering.MODEL_INFO,
    request_type=SharpeCoverageRequest,
    compute=sharpe_covering.run,
    inputs=lambda request, _: request.model_dump(mode="json", exclude={"save_experiment"}),
    summary=lambda result: {
        **{f"{r.row}_hits": r.hits for r in result.rows},
        "replications": result.request.replications,
    },
    respond=_sharpe_coverage_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, dataset: SharpeCoverageRequest.model_validate(
        {**inputs, "save_experiment": False}
    ),
    # Seeded counts: the same seed gives the same draws, so any change is a real change.
    tolerances=lambda inputs, summary: {
        "*": Tolerance.exact("Seeded counts: exact for the same NumPy generator.")
    },
    headline=lambda s: f"{s['replications']:,} made-up price series checked",
)


@router.post("/backtest/walk-forward/coverage")
async def backtest_walk_forward_coverage(
    request: SharpeCoverageRequest, repo: Repository
) -> SharpeCoverageResponse:
    return await execute(BACKTEST_SHARPE_COVERAGE, request, repo, save=request.save_experiment)


def _overfit_inputs(_: OverfitRequest, result: overfitting.OverfitComputation) -> dict[str, Any]:
    # As 6.1-6.2: columns as positions, the settings as sent (nulls stay null for replay).
    return {
        "dataset": {"sha256": result.dataset.sha256, "byte_size": result.dataset.byte_size},
        "options": result.options.model_dump(mode="json"),
        "recipe": {"sha256": result.recipe_sha256, "steps": result.recipe_steps},
        "column": result.column.index,
        "time_column": None if result.time_column is None else result.time_column.index,
        **result.settings.model_dump(mode="json"),
    }


def _overfit_summary(result: overfitting.OverfitComputation) -> dict[str, Any]:
    b, d = result.best, result.deflated
    return {
        "source": result.dataset.source,
        "sample_id": result.dataset.sample_id,
        "rows": result.n_rows,
        "rule": result.settings.grid.kind,
        "direction": result.settings.direction,
        "train_share": result.settings.train_share,
        "settings": result.resolved.trials,
        "periods_per_year": result.resolved.periods_per_year,
        "null_reps": result.null.reps,
        "seed": result.null.seed,
        "best": b.index,
        "best_out_of_sample_rank": b.out_of_sample_rank,
        "in_sample_sharpe": b.in_sample_sharpe,
        "out_of_sample_sharpe": b.out_of_sample_sharpe,
        "rank_correlation": result.degradation.rank_correlation,
        "null_exceed": result.null.exceed,
        "p_value": result.null.p_value,
        "psr": d.psr,
        "dsr": d.dsr,
    }


def _overfit_response(
    request: OverfitRequest, result: overfitting.OverfitComputation, metadata: RunMetadata
) -> OverfitResponse:
    return OverfitResponse(
        model=overfitting.MODEL_INFO,
        dataset=result.dataset,
        options=result.options,
        recipe_sha256=result.recipe_sha256,
        recipe_steps=result.recipe_steps,
        n_rows=result.n_rows,
        column=result.column,
        time_column=result.time_column,
        settings=result.settings,
        resolved=result.resolved,
        configurations=result.configurations,
        rows=result.rows,
        best=result.best,
        degradation=result.degradation,
        noise=result.noise,
        null=result.null,
        deflated=result.deflated,
        notes=result.notes,
        assumptions=overfitting.ASSUMPTIONS,
        checks=result.checks,
        method_note=overfitting.METHOD_NOTE,
        metadata=metadata,
    )


def _overfit_rebuild(inputs: dict[str, Any], dataset: bytes | None) -> OverfitRequest:
    """As 6.1: the file and recipe as for a cleaning run, then positions to names."""
    clean = _clean_rebuild(inputs, dataset)
    _, table = load_table(clean.source, clean.options, clean.recipe)
    header = table.header
    column: int = inputs["column"]
    time_position: int | None = inputs["time_column"]
    extra = [] if time_position is None else [time_position]
    if any(not 0 <= i < len(header) for i in [column, *extra]):
        raise LookupError("the stored column positions do not fit the cleaned table")
    keys = ("grid", "train_share", "direction", "cost_bps", "periods_per_year", "null_reps")
    return OverfitRequest.model_validate(
        {
            "source": clean.source.model_dump(mode="json"),
            "options": inputs["options"],
            "recipe": clean.recipe.model_dump(mode="json"),
            "column": header[column],
            "time_column": None if time_position is None else header[time_position],
            **{k: inputs[k] for k in keys},
            "seed": inputs["seed"],
            "save_experiment": False,
        }
    )


def _overfit_tolerances(_: dict[str, Any], __: dict[str, Any]) -> dict[str, Tolerance]:
    exact = Tolerance.exact(
        "A count, a label, a setting, a rank or a seeded shuffle count: a different value is a "
        "different run. Near-ties are the one way another machine could differ: two settings' "
        "Sharpe ratios within rounding (the best and the ranks), or a shuffle's best within "
        "rounding of the observed value (the count and p)."
    )
    close = Tolerance(
        relative=1e-9,
        absolute=1e-12,
        reason="Engineering tolerance, not a proved bound, as 6.1-6.2: chains of rounded "
        "operations over at most 50,000 periods (about 1e-11 accumulated).",
    )
    counts = (
        "source",
        "sample_id",
        "rows",
        "rule",
        "direction",
        "train_share",
        "settings",
        "periods_per_year",
        "null_reps",
        "seed",
        "best",
        "best_out_of_sample_rank",
        "null_exceed",
        "p_value",
    )
    values = (
        "in_sample_sharpe",
        "out_of_sample_sharpe",
        "rank_correlation",
        "psr",
        "dsr",
    )
    return {**dict.fromkeys(counts, exact), **dict.fromkeys(values, close)}


BACKTEST_OVERFIT = ModelEntry(
    info=overfitting.MODEL_INFO,
    request_type=OverfitRequest,
    compute=overfitting.run,
    inputs=_overfit_inputs,
    summary=_overfit_summary,
    respond=_overfit_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=_overfit_rebuild,
    tolerances=_overfit_tolerances,
    replay_needs_file=lambda inputs: (
        profiling.sample_with_hash(inputs["dataset"]["sha256"]) is None
    ),
    replay_needs_recipe=lambda inputs: inputs["recipe"]["steps"] != 0,
    headline=lambda s: (
        f"{_rule_words(s['rule'])}, best of {fmt.count(s['settings'], 'setting')}"
        + (
            ""
            if s["best_out_of_sample_rank"] is None
            else f", number {s['best_out_of_sample_rank']} on unseen data"
        )
    ),
)


@router.post("/backtest/overfit")
async def backtest_overfit(request: OverfitRequest, repo: Repository) -> OverfitResponse:
    return await execute(BACKTEST_OVERFIT, request, repo, save=request.save_experiment)
