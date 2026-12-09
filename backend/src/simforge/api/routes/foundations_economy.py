"""IB Foundations (Track A) Economics modules over HTTP: A1, the market lab (E1 + E2)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from simforge.api.dependencies import Repository
from simforge.api.runs import ModelEntry, Tolerance, execute
from simforge.core import formatting as fmt
from simforge.core.schemas import ModelInfo, RunMetadata
from simforge.economy.equations import ILLUSTRATIVE_NOTE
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
    ped = "undefined" if s["ped_ib"] is None else fmt.sig(s["ped_ib"], 3)
    return (
        f"P* {fmt.sig(s['equilibrium_price_before'], 4)} → "
        f"{fmt.sig(s['equilibrium_price_after'], 4)}, Q* "
        f"{fmt.sig(s['equilibrium_quantity_before'], 4)} → "
        f"{fmt.sig(s['equilibrium_quantity_after'], 4)}, PED {ped}"
    )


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
