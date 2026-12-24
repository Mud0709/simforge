"""IB Foundations Maths over HTTP, the modules on the shared kit: Q2 regression, Q3 binomial and
normal distributions, Q4 conditional probability."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from simforge.api.dependencies import Repository
from simforge.api.routes.foundations_kit import LABEL, kit_entry
from simforge.api.runs import Tolerance, execute
from simforge.core import formatting as fmt
from simforge.core.schemas import ModelInfo
from simforge.foundations.quant.distributions import model as distributions
from simforge.foundations.quant.distributions.schemas import (
    DistributionsInputs,
    DistributionsRequest,
    DistributionsResponse,
)
from simforge.foundations.quant.probability import model as probability
from simforge.foundations.quant.probability.schemas import (
    ProbabilityInputs,
    ProbabilityRequest,
    ProbabilityResponse,
)
from simforge.foundations.quant.regression import model as regression
from simforge.foundations.quant.regression.schemas import (
    FoundationsRegressionInputs,
    FoundationsRegressionRequest,
    FoundationsRegressionResponse,
)

router = APIRouter(prefix="/foundations/quant", tags=["foundations"])


def _regression_headline(s: dict[str, Any]) -> str:
    link = "r undefined" if s["r"] is None else f"r = {fmt.words(s['r'])}"
    return f"Predicts {s['predict']} = {fmt.words(s['prediction'])} ({link})"


def _distributions_headline(s: dict[str, Any]) -> str:
    return (
        f"{fmt.words(100 * s['share'])}% of the tries landed in the range, against an exact chance "
        f"of {fmt.words(100 * s['probability'])}%"
    )


def _probability_headline(s: dict[str, Any]) -> str:
    before, after = fmt.words(100 * s["p_a"]), fmt.words(100 * s["a_given_b"])
    return f"The clue moves the chance from {before}% to {after}%"


def _distributions_tolerances(
    inputs: dict[str, Any], summary: dict[str, Any]
) -> dict[str, Tolerance]:
    chance = Tolerance(
        relative=1e-11,
        absolute=1e-14,
        reason="A library's probability functions can differ in the last digits between versions.",
    )
    size = abs(inputs["mean"]) + inputs["spread"] if inputs["kind"] == "normal" else 0.0
    average = Tolerance(
        relative=1e-12,
        absolute=1e-12 * size,
        reason="The same seed draws the same tries; only the rounding of their sums can differ.",
    )
    return {
        "kind": LABEL,
        "landed": LABEL,
        "share": LABEL,
        "probability": chance,
        "sample_mean": average,
        "sample_standard_deviation": average,
    }


FOUNDATIONS_REGRESSION = kit_entry(
    regression,
    FoundationsRegressionRequest,
    FoundationsRegressionInputs,
    FoundationsRegressionResponse,
    _regression_headline,
    lambda inputs, summary: {
        "*": Tolerance.exact(
            "Exact fractions, each rounded once at the end, and one square root, which IEEE 754 "
            "also rounds correctly: a replay on any CPU gives the same bits."
        )
    },
)
PROBABILITY = kit_entry(
    probability,
    ProbabilityRequest,
    ProbabilityInputs,
    ProbabilityResponse,
    _probability_headline,
    lambda inputs, summary: {
        "*": Tolerance.exact(
            "Exact fractions, each rounded once at the end: a replay on any CPU gives the same "
            "bits."
        )
    },
)
DISTRIBUTIONS = kit_entry(
    distributions,
    DistributionsRequest,
    DistributionsInputs,
    DistributionsResponse,
    _distributions_headline,
    _distributions_tolerances,
)


@router.get("/correlation/info")
def correlation_info() -> ModelInfo:
    return regression.MODEL_INFO


@router.post("/correlation/simulate")
async def simulate_correlation(
    request: FoundationsRegressionRequest, repo: Repository
) -> FoundationsRegressionResponse:
    return await execute(FOUNDATIONS_REGRESSION, request, repo, save=request.save_experiment)


@router.get("/distributions/info")
def distributions_info() -> ModelInfo:
    return distributions.MODEL_INFO


@router.post("/distributions/simulate")
async def simulate_distributions(
    request: DistributionsRequest, repo: Repository
) -> DistributionsResponse:
    return await execute(DISTRIBUTIONS, request, repo, save=request.save_experiment)


@router.get("/probability/info")
def probability_info() -> ModelInfo:
    return probability.MODEL_INFO


@router.post("/probability/simulate")
async def simulate_probability(
    request: ProbabilityRequest, repo: Repository
) -> ProbabilityResponse:
    return await execute(PROBABILITY, request, repo, save=request.save_experiment)
