"""IB Foundations (Track A) Economics modules over HTTP: A1, the market lab (E1 + E2), A3,
taxes, subsidies and price controls (E3), and E8, the inequality lab (Lorenz curve and Gini
coefficient)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from simforge.api.dependencies import Repository
from simforge.api.runs import ModelEntry, Tolerance, execute
from simforge.core import formatting as fmt
from simforge.core.schemas import ModelInfo, RunMetadata
from simforge.economy.equations import ILLUSTRATIVE_NOTE
from simforge.foundations.economy.inequality import model as inequality
from simforge.foundations.economy.inequality.schemas import (
    PRESET_NOTES as INEQUALITY_NOTES,
)
from simforge.foundations.economy.inequality.schemas import (
    PRESETS as INEQUALITY_PRESETS,
)
from simforge.foundations.economy.inequality.schemas import (
    InequalityInputs,
    InequalityRequest,
    InequalityResponse,
)
from simforge.foundations.economy.intervention import model as intervention
from simforge.foundations.economy.intervention.schemas import (
    InterventionInputs,
    InterventionRequest,
    InterventionResponse,
)
from simforge.foundations.economy.market import model as market
from simforge.foundations.economy.market.schemas import (
    MarketInputs,
    MarketRequest,
    MarketResponse,
)

router = APIRouter(prefix="/foundations/economy", tags=["foundations"])

_INPUT_FIELDS = set(MarketInputs.model_fields)


def _market_response(
    request: MarketRequest, r: market.MarketComputation, metadata: RunMetadata
) -> MarketResponse:
    return MarketResponse(
        model=market.MODEL_INFO,
        parameters=MarketInputs.model_validate(request.model_dump(include=_INPUT_FIELDS)),
        units=market.UNITS,
        assumptions=market.ASSUMPTIONS,
        equations=market.EQUATIONS,
        before=r.before,
        after=r.after,
        at_price=r.at_price,
        demand_elasticity=r.demand_elasticity,
        demand_elasticity_note=r.demand_elasticity_note,
        income_elasticity=r.income_elasticity,
        income_elasticity_note=r.income_elasticity_note,
        supply_elasticity=r.supply_elasticity,
        supply_elasticity_note=r.supply_elasticity_note,
        diagram=r.diagram,
        summary=r.summary,
        checks=r.checks,
        method_note=market.METHOD_NOTE,
        illustrative_note=ILLUSTRATIVE_NOTE,
        metadata=metadata,
    )


def _market_tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    # Plan D7: the model uses only + - * /, min and max on Python floats, each correctly rounded
    # by IEEE 754 in a fixed order, so every CPU gives the same bits; a null is compared exactly.
    exact = Tolerance.exact(
        "Closed forms of + - * /, min and max on floats in a fixed order: IEEE 754 rounds each "
        "operation correctly, so a replay on any CPU gives the same bits (plan D7)."
    )
    return {"*": exact}


def _market_headline(s: dict[str, Any]) -> str:
    return "Price " + fmt.moved(s["equilibrium_price_before"], s["equilibrium_price_after"])


MARKET = ModelEntry(
    info=market.MODEL_INFO,
    request_type=MarketRequest,
    compute=market.run,
    inputs=lambda req, _: req.model_dump(exclude={"save_experiment"}),
    summary=lambda r: r.summary.model_dump(),
    respond=_market_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: MarketRequest.model_validate({**inputs, "save_experiment": False}),
    tolerances=_market_tolerances,
    headline=_market_headline,
)


@router.get("/market/info")
def market_info() -> ModelInfo:
    return market.MODEL_INFO


@router.post("/market/simulate")
async def simulate_market(request: MarketRequest, repo: Repository) -> MarketResponse:
    return await execute(MARKET, request, repo, save=request.save_experiment)


_INTERVENTION_FIELDS = set(InterventionInputs.model_fields)


def _intervention_response(
    request: InterventionRequest, r: intervention.InterventionComputation, metadata: RunMetadata
) -> InterventionResponse:
    return InterventionResponse(
        model=intervention.MODEL_INFO,
        parameters=InterventionInputs.model_validate(
            request.model_dump(include=_INTERVENTION_FIELDS)
        ),
        units=intervention.UNITS,
        assumptions=intervention.ASSUMPTIONS,
        equations=intervention.EQUATIONS,
        before=r.before,
        after=r.after,
        binding=r.binding,
        allocation=r.allocation,
        incidence=r.incidence,
        floor_loss=r.floor_loss,
        diagram=r.diagram,
        summary=r.summary,
        checks=r.checks,
        method_note=intervention.METHOD_NOTE,
        illustrative_note=ILLUSTRATIVE_NOTE,
        metadata=metadata,
    )


def _intervention_tolerances(
    inputs: dict[str, Any], summary: dict[str, Any]
) -> dict[str, Tolerance]:
    # Plan D8: + - * /, min and max on Python floats in a fixed order, so every CPU gives the
    # same bits; a null is compared exactly.
    exact = Tolerance.exact(
        "Closed forms of + - * /, min and max on floats in a fixed order: IEEE 754 rounds each "
        "operation correctly, so a replay on any CPU gives the same bits (plan D8)."
    )
    return {"*": exact}


_KIND_WORDS = {
    "tax": "Tax",
    "percentage_tax": "Percentage tax",
    "subsidy": "Subsidy",
    "price_ceiling": "Price ceiling",
    "price_floor": "Price floor",
    "minimum_wage": "Minimum wage",
}


def _intervention_headline(s: dict[str, Any]) -> str:
    word = _KIND_WORDS.get(s["kind"], s["kind"])
    buyers, sellers = fmt.words(s["consumer_price"]), fmt.words(s["producer_price"])
    wage = s["kind"] == "minimum_wage"
    if not s["binding"]:
        return f"{word} has no effect: the {'wage' if wage else 'price'} stays at {buyers}"
    if wage:
        return f"{word}: {fmt.words(s['quantity_traded'])} hired at {buyers}"
    if buyers == sellers:
        return f"{word}: {fmt.words(s['quantity_traded'])} sold at {buyers}"
    return f"{word}: buyers pay {buyers}, sellers get {sellers}"


INTERVENTION = ModelEntry(
    info=intervention.MODEL_INFO,
    request_type=InterventionRequest,
    compute=intervention.run,
    inputs=lambda req, _: req.model_dump(exclude={"save_experiment"}),
    summary=lambda r: r.summary.model_dump(),
    respond=_intervention_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: InterventionRequest.model_validate(
        {**inputs, "save_experiment": False}
    ),
    tolerances=_intervention_tolerances,
    headline=_intervention_headline,
)


@router.get("/intervention/info")
def intervention_info() -> ModelInfo:
    return intervention.MODEL_INFO


@router.post("/intervention/simulate")
async def simulate_intervention(
    request: InterventionRequest, repo: Repository
) -> InterventionResponse:
    return await execute(INTERVENTION, request, repo, save=request.save_experiment)


_INEQUALITY_FIELDS = set(InequalityInputs.model_fields)


def _inequality_response(
    request: InequalityRequest, r: inequality.InequalityComputation, metadata: RunMetadata
) -> InequalityResponse:
    return InequalityResponse(
        model=inequality.MODEL_INFO,
        parameters=InequalityInputs.model_validate(request.model_dump(include=_INEQUALITY_FIELDS)),
        units=inequality.UNITS,
        assumptions=inequality.ASSUMPTIONS,
        equations=inequality.EQUATIONS,
        groups=r.groups,
        lorenz=r.lorenz,
        gini_before=r.gini_before,
        gini_after=r.gini_after,
        gini_after_closed_form=r.gini_after_closed_form,
        area_a_before=r.area_a_before,
        area_b_before=r.area_b_before,
        max_gini=r.max_gini,
        tax_revenue=r.tax_revenue,
        transfer_per_group=r.transfer_per_group,
        sorted_note=r.sorted_note,
        rate_note=r.rate_note,
        shares_change=r.shares_change,
        policy_note=r.policy_note,
        summary=r.summary,
        checks=r.checks,
        method_note=inequality.METHOD_NOTE,
        illustrative_note=ILLUSTRATIVE_NOTE,
        metadata=metadata,
    )


def _inequality_tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    # Plan D6: only + - * /, abs and sorting on floats in a fixed order, each correctly rounded
    # by IEEE 754, so every CPU gives the same bits; a null is compared exactly.
    exact = Tolerance.exact(
        "Closed forms of + - * / and abs on floats in a fixed order, after sorting: IEEE 754 "
        "rounds each operation correctly, so a replay on any CPU gives the same bits (plan D6)."
    )
    return {"*": exact}


def _inequality_headline(s: dict[str, Any]) -> str:
    return "Gini coefficient " + fmt.moved(s["gini_before"], s["gini_after"])


INEQUALITY = ModelEntry(
    info=inequality.MODEL_INFO,
    request_type=InequalityRequest,
    compute=inequality.run,
    # Without bands the key is left out, as in runs from before they existed.
    inputs=lambda req, _: req.model_dump(exclude={"save_experiment"}, exclude_none=True),
    summary=lambda r: r.summary.model_dump(),
    respond=_inequality_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: InequalityRequest.model_validate(
        {**inputs, "save_experiment": False}
    ),
    tolerances=_inequality_tolerances,
    headline=_inequality_headline,
)


@router.get("/inequality/info")
def inequality_info() -> ModelInfo:
    return inequality.MODEL_INFO


@router.get("/inequality/presets")
def inequality_presets() -> list[dict[str, Any]]:
    return [
        {"id": k, "note": INEQUALITY_NOTES[k], "request": v} for k, v in INEQUALITY_PRESETS.items()
    ]


@router.post("/inequality/simulate")
async def simulate_inequality(request: InequalityRequest, repo: Repository) -> InequalityResponse:
    return await execute(INEQUALITY, request, repo, save=request.save_experiment)
