"""IB Foundations Maths over HTTP, the modules on the shared kit: Q2 regression, Q3 binomial and
normal distributions, Q4 conditional probability, Q5 expected value and Q6 sampling."""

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
from simforge.foundations.quant.expected_value import model as expected_value
from simforge.foundations.quant.expected_value.schemas import (
    ExpectedValueInputs,
    ExpectedValueRequest,
    ExpectedValueResponse,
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
from simforge.foundations.quant.sampling import model as sampling
from simforge.foundations.quant.sampling.schemas import (
    SamplingInputs,
    SamplingRequest,
    SamplingResponse,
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


def _expected_value_headline(s: dict[str, Any]) -> str:
    if s["fair"]:
        return "A fair game: nobody gains on average"
    result = "wins" if s["gain"] > 0 else "loses"
    return f"The player {result} ${fmt.words(abs(s['gain']))} a game on average"


def _sampling_headline(s: dict[str, Any]) -> str:
    return (
        f"The survey says {fmt.words(s['sample_mean'])} hours; the truth is "
        f"{fmt.words(s['true_mean'])}"
    )


def _sampling_tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    hours = Tolerance(
        relative=1e-12,
        absolute=1e-11,
        reason="The same seed asks the same students; only the rounding of their sums can differ.",
    )
    return {
        "method": LABEL,
        "sample_mean": hours,
        "true_mean": hours,
        "lean": hours,
        "scatter": hours,
    }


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
EXPECTED_VALUE = kit_entry(
    expected_value,
    ExpectedValueRequest,
    ExpectedValueInputs,
    ExpectedValueResponse,
    _expected_value_headline,
    lambda inputs, summary: {
        "*": Tolerance.exact(
            "Exact fractions, each rounded once at the end, and whole counts from a seeded "
            "generator: a replay on any CPU gives the same bits."
        )
    },
)
SAMPLING = kit_entry(
    sampling,
    SamplingRequest,
    SamplingInputs,
    SamplingResponse,
    _sampling_headline,
    _sampling_tolerances,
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


@router.get("/expected-value/info")
def expected_value_info() -> ModelInfo:
    return expected_value.MODEL_INFO


@router.post("/expected-value/simulate")
async def simulate_expected_value(
    request: ExpectedValueRequest, repo: Repository
) -> ExpectedValueResponse:
    return await execute(EXPECTED_VALUE, request, repo, save=request.save_experiment)


@router.get("/sampling/info")
def sampling_info() -> ModelInfo:
    return sampling.MODEL_INFO


@router.post("/sampling/simulate")
async def simulate_sampling(request: SamplingRequest, repo: Repository) -> SamplingResponse:
    return await execute(SAMPLING, request, repo, save=request.save_experiment)
