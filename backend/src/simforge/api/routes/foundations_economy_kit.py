"""IB Foundations Economics over HTTP: E4 externalities, E5 AD-AS, E6 exchange rates, E7 trade,
E9 measuring GDP and inflation, E10 monetary policy, E11 common pool resources and E12 the Phillips
curve."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from simforge.api.dependencies import Repository
from simforge.api.routes.foundations_kit import kit_entry
from simforge.api.runs import Tolerance, execute
from simforge.core import formatting as fmt
from simforge.core.schemas import ModelInfo
from simforge.foundations.economy.ad_as import model as ad_as
from simforge.foundations.economy.ad_as.schemas import (
    FoundationsAdAsInputs,
    FoundationsAdAsRequest,
    FoundationsAdAsResponse,
)
from simforge.foundations.economy.commons import model as commons
from simforge.foundations.economy.commons.schemas import (
    CommonsInputs,
    CommonsRequest,
    CommonsResponse,
)
from simforge.foundations.economy.exchange_rate import model as exchange_rate
from simforge.foundations.economy.exchange_rate.schemas import (
    ExchangeRateInputs,
    ExchangeRateRequest,
    ExchangeRateResponse,
)
from simforge.foundations.economy.externalities import model as externalities
from simforge.foundations.economy.externalities.schemas import (
    ExternalitiesInputs,
    ExternalitiesRequest,
    ExternalitiesResponse,
)
from simforge.foundations.economy.fiscal_policy import model as fiscal_policy
from simforge.foundations.economy.fiscal_policy.schemas import (
    FiscalPolicyInputs,
    FiscalPolicyRequest,
    FiscalPolicyResponse,
)
from simforge.foundations.economy.gdp import model as gdp
from simforge.foundations.economy.gdp.schemas import GdpInputs, GdpRequest, GdpResponse
from simforge.foundations.economy.market_power import model as market_power
from simforge.foundations.economy.market_power.schemas import (
    MarketPowerInputs,
    MarketPowerRequest,
    MarketPowerResponse,
)
from simforge.foundations.economy.monetary_policy import model as monetary_policy
from simforge.foundations.economy.monetary_policy.schemas import (
    MonetaryPolicyInputs,
    MonetaryPolicyRequest,
    MonetaryPolicyResponse,
)
from simforge.foundations.economy.phillips import model as phillips
from simforge.foundations.economy.phillips.schemas import (
    PhillipsInputs,
    PhillipsRequest,
    PhillipsResponse,
)
from simforge.foundations.economy.trade import model as trade
from simforge.foundations.economy.trade.schemas import TradeInputs, TradeRequest, TradeResponse

router = APIRouter(prefix="/foundations/economy", tags=["foundations"])


def _externalities_headline(s: dict[str, Any]) -> str:
    made, best = fmt.words(s["quantity_after"]), fmt.words(s["best_quantity"])
    return f"{made} units made; {best} would be best for everyone"


def _ad_as_headline(s: dict[str, Any]) -> str:
    output = fmt.moved(s["output_before"], s["output_after"])
    return f"Output {output}; prices {fmt.moved(s['price_level_before'], s['price_level_after'])}"


def _exchange_rate_headline(s: dict[str, Any]) -> str:
    if s["system"] == "fixed":
        return f"Rate held at {fmt.words(s['rate_after'], 4)} dollars per pound"
    moved = fmt.moved(s["rate_before"], s["rate_after"])
    return f"The pound {moved} dollars"


def _trade_headline(s: dict[str, Any]) -> str:
    n = s["imports_after"]
    kind = "imported" if n >= 0 else "exported"
    return f"{fmt.words(abs(n))} units {kind} at {fmt.words(s['price_after'])} each"


def _gdp_headline(s: dict[str, Any]) -> str:
    g = 100 * s["real_growth_per_person"]
    return f"Real GDP per person {fmt.ends(g, '% higher', '% lower', 'unchanged')}".replace(
        " %", "%"
    )


def _monetary_policy_headline(s: dict[str, Any]) -> str:
    rate = fmt.moved(s["interest_rate_before"], s["interest_rate_after"])
    return f"Interest rate {rate}%; output {fmt.moved(s['output_before'], s['output_after'])}"


def _commons_headline(s: dict[str, Any]) -> str:
    boats, best = fmt.words(s["boats"]), fmt.words(s["best_boats"])
    return f"{boats} boats and {fmt.words(s['fish'])} t of fish; {best} boats would be best"


def _phillips_headline(s: dict[str, Any]) -> str:
    then = fmt.words(s["inflation_long"])
    return (
        f"Unemployment {fmt.words(s['unemployment_short'])}%, inflation "
        f"{fmt.moved(s['inflation_before'], s['inflation_short'])}%, {then}% in the long run"
    )


EXTERNALITIES = kit_entry(
    externalities,
    ExternalitiesRequest,
    ExternalitiesInputs,
    ExternalitiesResponse,
    _externalities_headline,
)
FOUNDATIONS_AD_AS = kit_entry(
    ad_as, FoundationsAdAsRequest, FoundationsAdAsInputs, FoundationsAdAsResponse, _ad_as_headline
)
EXCHANGE_RATE = kit_entry(
    exchange_rate,
    ExchangeRateRequest,
    ExchangeRateInputs,
    ExchangeRateResponse,
    _exchange_rate_headline,
)
TRADE = kit_entry(trade, TradeRequest, TradeInputs, TradeResponse, _trade_headline)
MONETARY_POLICY = kit_entry(
    monetary_policy,
    MonetaryPolicyRequest,
    MonetaryPolicyInputs,
    MonetaryPolicyResponse,
    _monetary_policy_headline,
)
COMMONS = kit_entry(commons, CommonsRequest, CommonsInputs, CommonsResponse, _commons_headline)
PHILLIPS = kit_entry(
    phillips, PhillipsRequest, PhillipsInputs, PhillipsResponse, _phillips_headline
)
GDP = kit_entry(gdp, GdpRequest, GdpInputs, GdpResponse, _gdp_headline)


def _fiscal_policy_headline(s: dict[str, Any]) -> str:
    output = fmt.moved(s["output_before"], s["output_after"])
    return f"Output {output}; budget {fmt.moved(s['budget_before'], s['budget_after'])}"


FISCAL_POLICY = kit_entry(
    fiscal_policy,
    FiscalPolicyRequest,
    FiscalPolicyInputs,
    FiscalPolicyResponse,
    _fiscal_policy_headline,
)


def _market_power_headline(s: dict[str, Any]) -> str:
    if s["quantity"] == 0:
        return f"Makes nothing at a price of {fmt.words(s['price'])}"
    kind = {"abnormal": "abnormal profit", "normal": "normal profit", "loss": "loss"}
    amount = "" if s["profit_kind"] == "normal" else f" of {fmt.words(abs(s['profit']))}"
    made, price = fmt.words(s["quantity"]), fmt.words(s["price"])
    return f"{made} units at {price} each: {kind[s['profit_kind']]}{amount}"


MARKET_POWER = kit_entry(
    market_power,
    MarketPowerRequest,
    MarketPowerInputs,
    MarketPowerResponse,
    _market_power_headline,
    lambda inputs, summary: {
        "*": Tolerance.exact(
            "Only + - * / and square roots, which IEEE 754 rounds correctly: a replay on any "
            "CPU gives the same bits."
        )
    },
)


@router.get("/externalities/info")
def externalities_info() -> ModelInfo:
    return externalities.MODEL_INFO


@router.post("/externalities/simulate")
async def simulate_externalities(
    request: ExternalitiesRequest, repo: Repository
) -> ExternalitiesResponse:
    return await execute(EXTERNALITIES, request, repo, save=request.save_experiment)


@router.get("/ad-as/info")
def ad_as_info() -> ModelInfo:
    return ad_as.MODEL_INFO


@router.post("/ad-as/simulate")
async def simulate_foundations_ad_as(
    request: FoundationsAdAsRequest, repo: Repository
) -> FoundationsAdAsResponse:
    return await execute(FOUNDATIONS_AD_AS, request, repo, save=request.save_experiment)


@router.get("/exchange-rate/info")
def exchange_rate_info() -> ModelInfo:
    return exchange_rate.MODEL_INFO


@router.post("/exchange-rate/simulate")
async def simulate_exchange_rate(
    request: ExchangeRateRequest, repo: Repository
) -> ExchangeRateResponse:
    return await execute(EXCHANGE_RATE, request, repo, save=request.save_experiment)


@router.get("/trade/info")
def trade_info() -> ModelInfo:
    return trade.MODEL_INFO


@router.post("/trade/simulate")
async def simulate_trade(request: TradeRequest, repo: Repository) -> TradeResponse:
    return await execute(TRADE, request, repo, save=request.save_experiment)


@router.get("/gdp/info")
def gdp_info() -> ModelInfo:
    return gdp.MODEL_INFO


@router.post("/gdp/simulate")
async def simulate_gdp(request: GdpRequest, repo: Repository) -> GdpResponse:
    return await execute(GDP, request, repo, save=request.save_experiment)


@router.get("/monetary-policy/info")
def monetary_policy_info() -> ModelInfo:
    return monetary_policy.MODEL_INFO


@router.post("/monetary-policy/simulate")
async def simulate_monetary_policy(
    request: MonetaryPolicyRequest, repo: Repository
) -> MonetaryPolicyResponse:
    return await execute(MONETARY_POLICY, request, repo, save=request.save_experiment)


@router.get("/commons/info")
def commons_info() -> ModelInfo:
    return commons.MODEL_INFO


@router.post("/commons/simulate")
async def simulate_commons(request: CommonsRequest, repo: Repository) -> CommonsResponse:
    return await execute(COMMONS, request, repo, save=request.save_experiment)


@router.get("/phillips/info")
def phillips_info() -> ModelInfo:
    return phillips.MODEL_INFO


@router.post("/phillips/simulate")
async def simulate_phillips(request: PhillipsRequest, repo: Repository) -> PhillipsResponse:
    return await execute(PHILLIPS, request, repo, save=request.save_experiment)


@router.get("/fiscal-policy/info")
def fiscal_policy_info() -> ModelInfo:
    return fiscal_policy.MODEL_INFO


@router.post("/fiscal-policy/simulate")
async def simulate_fiscal_policy(
    request: FiscalPolicyRequest, repo: Repository
) -> FiscalPolicyResponse:
    return await execute(FISCAL_POLICY, request, repo, save=request.save_experiment)


@router.get("/market-power/info")
def market_power_info() -> ModelInfo:
    return market_power.MODEL_INFO


@router.post("/market-power/simulate")
async def simulate_market_power(
    request: MarketPowerRequest, repo: Repository
) -> MarketPowerResponse:
    return await execute(MARKET_POWER, request, repo, save=request.save_experiment)
