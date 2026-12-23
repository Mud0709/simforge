from __future__ import annotations

import math
from typing import Any

import numpy as np
from fastapi import APIRouter

from simforge.api.dependencies import Repository
from simforge.api.runs import ModelEntry, Tolerance, execute
from simforge.core import formatting as fmt
from simforge.core.schemas import ModelInfo, RunMetadata
from simforge.economy.ad_as import model as ad_as
from simforge.economy.ad_as import simulation as asim
from simforge.economy.ad_as.schemas import AdAsRequest, AdAsResponse
from simforge.economy.equations import ILLUSTRATIVE_NOTE
from simforge.economy.multiplier import model as multiplier
from simforge.economy.multiplier import simulation as msim
from simforge.economy.multiplier.schemas import (
    MultiplierPathResponse,
    MultiplierRequest,
    MultiplierResponse,
)
from simforge.economy.nk3 import model as nk3
from simforge.economy.nk3 import simulation as nsim
from simforge.economy.nk3.schemas import Nk3Request, Nk3Response
from simforge.economy.nk3_irf import library as irf_library
from simforge.economy.nk3_irf import model as irf
from simforge.economy.nk3_irf.schemas import ImpulseRequest, ImpulseResponse
from simforge.economy.nk3_mc import model as mc
from simforge.economy.nk3_mc import simulation as mcsim
from simforge.economy.nk3_mc.schemas import MonteCarloRequest, MonteCarloResponse
from simforge.economy.nk3_schools import model as schools
from simforge.economy.nk3_schools import sets as school_sets
from simforge.economy.nk3_schools.schemas import SchoolResult, SchoolsRequest, SchoolsResponse
from simforge.economy.nk3_sens import model as sens
from simforge.economy.nk3_sens.schemas import SensitivityRequest, SensitivityResponse
from simforge.economy.shocks import shock_path
from simforge.economy.solow import model as solow
from simforge.economy.solow import simulation as sim
from simforge.economy.solow.schemas import SolowParameters, SolowRequest, SolowResponse

router = APIRouter(prefix="/economy", tags=["economy"])


def _solow_response(
    request: SolowRequest, result: solow.SolowComputation, metadata: RunMetadata
) -> SolowResponse:
    return SolowResponse(
        model=solow.MODEL_INFO,
        parameters=request.parameters,
        policy=request.policy,
        horizon_years=request.horizon_years,
        units=solow.UNITS,
        assumptions=solow.ASSUMPTIONS,
        years=list(range(request.horizon_years + 1)),
        baseline=solow.path_response(result.baseline),
        scenario=solow.path_response(result.scenario),
        baseline_steady_state=result.baseline_steady_state,
        scenario_steady_state=result.scenario_steady_state,
        golden_rule=result.golden_rule,
        convergence=result.convergence,
        initial_capital=result.initial_capital,
        checks=result.checks,
        method_note=solow.METHOD_NOTE,
        metadata=metadata,
    )


_U = 2.0**-53  # unit roundoff


def _solow_tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    # The empirical rounding bounds in SCIENTIFIC_VALIDATION.md (held on the documented grid)
    # bound each run's error; two runs can differ by at most twice that.
    p = SolowParameters.model_validate(inputs["parameters"])
    alpha = p.capital_share
    gap = sim.convergence_gap(solow.to_economy(p))
    k_star = Tolerance(
        relative=2 * 8 * _U * (1 / (1 - alpha) + 2),
        absolute=0.0,
        reason="Twice the empirical bound on k*'s rounding error, 8u*(1/(1-alpha) + 2) "
        "(SCIENTIFIC_VALIDATION.md, economy.solow).",
    )
    return {
        "baseline_steady_state_capital": k_star,
        "scenario_steady_state_capital": k_star,
        "golden_rule_savings_rate": Tolerance.exact("Equal to alpha, copied from the inputs."),
        "half_life_years": Tolerance(
            relative=1e-12,
            absolute=0.0,
            reason="A closed form, ln 0.5 / log1p(-(1-rho)), with 1-rho computed directly: a few "
            "rounding errors; 1e-12 relative is the margin.",
        ),
        "final_capital": Tolerance(
            relative=2 * 64 * _U / gap,
            absolute=0.0,
            reason="Twice the empirical bound on a path's rounding error, 64u/(1-rho) "
            "(SCIENTIFIC_VALIDATION.md, economy.solow).",
        ),
    }


SOLOW = ModelEntry(
    info=solow.MODEL_INFO,
    request_type=SolowRequest,
    compute=solow.run,
    inputs=lambda req, _: req.model_dump(include={"parameters", "policy", "horizon_years"}),
    summary=lambda r: {
        "baseline_steady_state_capital": r.baseline_steady_state.capital,
        "scenario_steady_state_capital": r.scenario_steady_state.capital,
        "golden_rule_savings_rate": r.golden_rule.savings_rate,
        "half_life_years": r.convergence.half_life_years,
        "final_capital": float(r.scenario.capital[-1]),
    },
    respond=_solow_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: SolowRequest.model_validate({**inputs, "save_experiment": False}),
    tolerances=_solow_tolerances,
    headline=lambda s: (
        "Long-run capital "
        + fmt.moved(s["baseline_steady_state_capital"], s["scenario_steady_state_capital"])
    ),
)


@router.get("/solow/info")
def solow_info() -> ModelInfo:
    return solow.MODEL_INFO


@router.post("/solow/simulate")
async def simulate_solow(request: SolowRequest, repo: Repository) -> SolowResponse:
    return await execute(SOLOW, request, repo, save=request.save_experiment)


def _paths(p: multiplier.MultiplierPaths) -> MultiplierPathResponse:
    return MultiplierPathResponse(
        output=p.output.tolist(),
        consumption=p.consumption.tolist(),
        investment=p.investment.tolist(),
        government_spending=p.government_spending.tolist(),
        net_exports=p.net_exports.tolist(),
        tax_revenue=p.tax_revenue.tolist(),
        budget_balance=p.budget_balance.tolist(),
    )


def _multiplier_response(
    request: MultiplierRequest, result: multiplier.MultiplierComputation, metadata: RunMetadata
) -> MultiplierResponse:
    return MultiplierResponse(
        model=multiplier.MODEL_INFO,
        parameters=request.parameters,
        shocks=request.shocks,
        horizon=request.horizon,
        units=multiplier.UNITS,
        assumptions=multiplier.ASSUMPTIONS,
        equations=multiplier.EQUATIONS,
        periods=list(range(request.horizon + 1)),
        baseline=_paths(result.baseline),
        scenario=_paths(result.scenario),
        deviation=result.deviation.tolist(),
        budget_deviation=(result.scenario.budget_balance - result.baseline.budget_balance).tolist(),
        steady_state_output=result.steady_state,
        rounds=result.rounds.tolist(),
        summary=result.summary,
        checks=result.checks,
        method_note=multiplier.METHOD_NOTE,
        illustrative_note=ILLUSTRATIVE_NOTE,
        metadata=metadata,
    )


def _gamma(k: int) -> float:
    return k * _U / (1 - k * _U)


def _multiplier_tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    # Plan D9 and "Tolerances": each value's first-order rounding bound, doubled (two runs on
    # different CPUs can each be off by up to the bound). A null value is compared exactly.
    request = MultiplierRequest.model_validate({**inputs, "save_experiment": False})
    e = multiplier.to_economy(request.parameters)
    w = msim.withdrawal_rate(e)
    bound = multiplier.deviation_bound(request)
    horizon = request.horizon
    null = Tolerance.exact("Null (no shock of the needed kind): compared exactly.")
    closed = Tolerance(
        relative=1e-12,
        absolute=0.0,
        reason="A closed form of the inputs (w by a direct sum, gamma_5, then one product and "
        "one division): a few roundings; 1e-12 relative is the margin (plan D9).",
    )

    long_run = null
    if summary["long_run_deviation"] is not None:
        terms = sum(
            abs(s.profile.size) * (e.mpc if s.kind == msim.TAX else 1.0) / w
            for s in request.shocks
            if s.profile.persistence == 1.0
        )
        long_run = Tolerance(
            relative=0.0,
            absolute=2 * _gamma(8) * terms,
            reason="Twice gamma_8 of sum |a/w| (or |c dT/w|) over the permanent shocks: w's "
            "gamma_5, one product, one division and the sum (plan D9).",
        )

    impact = null
    if summary["impact_multiplier"] is not None:
        impact = Tolerance(
            relative=2 * _gamma(8),
            absolute=0.0,
            reason="dY at the first shock's effective period is its single component (E^D at "
            "n = 0 is gamma_7 of it), divided by its size (one more rounding); doubled.",
        )

    cumulative = null
    paths = [shock_path(s.profile, horizon) for s in request.shocks]
    spent = abs(float(sum(np.sum(p) for p in paths)))
    # spent == 0 means the model reports null; a stored number there is compared exactly.
    if summary["cumulative_multiplier"] is not None and spent > 0:
        deviation = msim.simulate_deviation(
            e, [(s.kind, s.profile) for s in request.shocks], horizon
        )
        spent_abs = float(sum(np.sum(np.abs(p)) for p in paths))
        cumulative = Tolerance(
            relative=2 * (_gamma(horizon + 5) * spent_abs / spent + _U),
            absolute=2
            * (float(np.sum(bound)) + _gamma(horizon + 1) * float(np.sum(np.abs(deviation))))
            / spent,
            reason="Twice the first-order bound on sum dY / sum dG: sum_t E^D_t plus the sum's "
            "gamma_(H+1) sum |dY| over |sum dG|, and the spending sum's own rounding "
            "(gamma_(H+5) relative to sum |dG|) and the division (plan D9).",
        )

    return {
        "multiplier": closed,
        "tax_multiplier": closed,
        "long_run_deviation": long_run,
        "impact_multiplier": impact,
        "cumulative_multiplier": cumulative,
        "final_deviation": Tolerance(
            relative=0.0,
            absolute=2 * float(bound[-1]),
            reason='Twice the first-order deviation bound E^D_H of the plan\'s "Tolerances" '
            "(the bound per-run check C3 uses); 0 (exact) when there is no shock.",
        ),
    }


def _multiplier_headline(s: dict[str, Any]) -> str:
    end = s["long_run_deviation"]
    head = f"Multiplier {fmt.words(s['multiplier'])}"
    if end is None:  # no permanent shock
        return head
    return f"{head}, output ends {fmt.ends(end, 'higher', 'lower', 'where it started')}"


MULTIPLIER = ModelEntry(
    info=multiplier.MODEL_INFO,
    request_type=MultiplierRequest,
    compute=multiplier.run,
    inputs=lambda req, _: req.model_dump(include={"parameters", "shocks", "horizon"}),
    summary=lambda r: r.summary.model_dump(),
    respond=_multiplier_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: MultiplierRequest.model_validate(
        {**inputs, "save_experiment": False}
    ),
    tolerances=_multiplier_tolerances,
    headline=_multiplier_headline,
)


@router.get("/multiplier/info")
def multiplier_info() -> ModelInfo:
    return multiplier.MODEL_INFO


@router.post("/multiplier/simulate")
async def simulate_multiplier(request: MultiplierRequest, repo: Repository) -> MultiplierResponse:
    return await execute(MULTIPLIER, request, repo, save=request.save_experiment)


def _ad_as_response(
    request: AdAsRequest, result: ad_as.AdAsComputation, metadata: RunMetadata
) -> AdAsResponse:
    return AdAsResponse(
        model=ad_as.MODEL_INFO,
        parameters=request.parameters,
        shocks=request.shocks,
        horizon=request.horizon,
        units=ad_as.UNITS,
        assumptions=ad_as.ASSUMPTIONS,
        equations=ad_as.EQUATIONS,
        periods=list(range(request.horizon + 1)),
        output_gap=result.output_gap.tolist(),
        price=result.price.tolist(),
        inflation=result.inflation.tolist(),
        ad_position=result.ad_position.tolist(),
        sras_position=result.sras_position.tolist(),
        summary=result.summary,
        checks=result.checks,
        method_note=ad_as.METHOD_NOTE,
        illustrative_note=ILLUSTRATIVE_NOTE,
        metadata=metadata,
    )


def _ad_as_tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    # Plan D9: each value's first-order rounding bound, doubled (two runs on different CPUs can
    # each be off by up to the bound). Every rule comes from the validated inputs, never the
    # stored summary, so a malformed stored summary gives a verdict, not a server error.
    request = AdAsRequest.model_validate({**inputs, "save_experiment": False})
    e = ad_as.to_economy(request.parameters)
    e_x, e_p = ad_as.path_bounds(request)
    closed = Tolerance(
        relative=1e-12,
        absolute=0.0,
        reason="A closed form of eta and kappa (a few roundings, and log/log1p within a few "
        "ulp: an assumption about the platform's libm); 1e-12 relative is the margin (plan D9).",
    )
    terms = sum(
        abs(s.profile.size if s.kind == asim.MONETARY else s.profile.size / e.eta)
        for s in request.shocks
        if s.profile.persistence == 1.0 and s.kind != asim.COST_PUSH
    )
    long_run = Tolerance(
        relative=0.0,
        absolute=2 * _gamma(4) * terms,
        reason="Twice gamma_4 of sum |Dm| or |Dd/eta| over the permanent shocks (one division, "
        "up to 3 additions); 0 (exact) when every shock is temporary (plan D9).",
    )
    impact = Tolerance(
        relative=2 * _gamma(6) if request.shocks else 0.0,
        absolute=0.0,
        reason="Twice gamma_6: phi's gamma_3, the coefficient's 1-2 roundings and one product "
        "(plan D9); 0 without a shock, compared exactly.",
    )

    def final(bound: float, name: str) -> Tolerance:
        return Tolerance(
            relative=0.0,
            absolute=2 * bound,
            reason=f'Twice the first-order path bound {name}_H of the plan\'s "Tolerances" '
            "(the bound per-run checks C2 and C3 use); 0 (exact) without a shock (plan D9).",
        )

    return {
        "convergence_factor": closed,
        "adjustment_half_life": closed,
        "long_run_price_change": long_run,
        "impact_output_gap": impact,
        "impact_price_change": impact,
        "final_output_gap": final(float(e_x[-1]), "E^x"),
        "final_price_change": final(float(e_p[-1]), "E^p"),
    }


AD_AS = ModelEntry(
    info=ad_as.MODEL_INFO,
    request_type=AdAsRequest,
    compute=ad_as.run,
    inputs=lambda req, _: req.model_dump(include={"parameters", "shocks", "horizon"}),
    summary=lambda r: r.summary.model_dump(),
    respond=_ad_as_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: AdAsRequest.model_validate({**inputs, "save_experiment": False}),
    tolerances=_ad_as_tolerances,
    headline=lambda s: (
        "Prices end "
        + fmt.ends(s["long_run_price_change"], "higher", "lower", "where they started")
    ),
)


@router.get("/ad-as/info")
def ad_as_info() -> ModelInfo:
    return ad_as.MODEL_INFO


@router.post("/ad-as/simulate")
async def simulate_ad_as(request: AdAsRequest, repo: Repository) -> AdAsResponse:
    return await execute(AD_AS, request, repo, save=request.save_experiment)


def _nk3_response(
    request: Nk3Request, result: nk3.Nk3Computation, metadata: RunMetadata
) -> Nk3Response:
    return Nk3Response(
        model=nk3.MODEL_INFO,
        parameters=request.parameters,
        shocks=request.shocks,
        horizon=request.horizon,
        units=nk3.UNITS,
        assumptions=nk3.ASSUMPTIONS,
        equations=nk3.EQUATIONS,
        periods=list(range(request.horizon + 1)),
        output_gap=result.output_gap.tolist(),
        inflation_gap=result.inflation_gap.tolist(),
        rate_gap=result.rate_gap.tolist(),
        unemployment_gap=result.unemployment_gap.tolist(),
        summary=result.summary,
        checks=result.checks,
        method_note=nk3.METHOD_NOTE,
        illustrative_note=ILLUSTRATIVE_NOTE,
        metadata=metadata,
    )


def _nk3_tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    # Plan D10: each value's first-order rounding bound, doubled (two runs on different CPUs can
    # each be off by up to the bound). Every rule comes from the validated inputs, never the
    # stored summary, so a malformed stored summary gives a verdict, not a server error. The
    # stability refusal is not repeated here: an unstable stored run is refused (422) before
    # the rules are asked for.
    request = Nk3Request.model_validate({**inputs, "save_experiment": False})
    e = nk3.to_economy(request.parameters)
    shocks = [(s.kind, s.profile) for s in request.shocks]
    t, _, _ = nsim.coefficients(e)
    kap, ax = (e.kappa * e.a) * e.phi_pi, e.a * e.phi_x
    delta_t = _gamma(3) * (1 + kap + ax)  # T's absolute rounding bound (plan "Tolerances")
    eigen = Tolerance(
        relative=0.0,
        absolute=2 * _gamma(10) * (abs(t) + math.sqrt(t * t + 4 * ax)) + 2 * delta_t,
        reason="2 gamma_10 (|T| + sqrt(T^2 + 4 a phi_x)) + 2 delta_T absolute: the quadratic "
        "formula's roundings and T's absolute error, which holds when T cancels (plan D10).",
    )
    margin = Tolerance(
        relative=0.0,
        absolute=2 * _gamma(3) * (2 + 2 * ax + kap),
        reason="Twice gamma_3 of |2| + |2 a phi_x| + |kappa a phi_pi|: at most 3 roundings on "
        "each term of 2 (1 - a phi_x) - kappa a phi_pi (plan D10).",
    )
    d_terms = (
        sum(
            abs(s.profile.size)
            for s in request.shocks
            if s.profile.persistence == 1.0 and s.kind in (nsim.DEMAND, nsim.FISCAL)
        )
        / e.a
    )
    m_terms = sum(
        abs(s.profile.size)
        for s in request.shocks
        if s.profile.persistence == 1.0 and s.kind == nsim.MONETARY
    )
    rate_star = Tolerance(
        relative=0.0,
        absolute=2 * _gamma(4) * d_terms,
        reason="Twice gamma_4 of sum |D_p| / a (up to 3 additions, one division); 0 (exact) "
        "when no demand or fiscal shock is permanent (plan D10).",
    )
    inflation_star = Tolerance(
        relative=0.0,
        absolute=2 * _gamma(6) * (d_terms + m_terms) / e.phi_pi,
        reason="Twice gamma_6 of (sum |D_p| / a + sum |M_p|) / phi_pi: r*'s 4 roundings, the "
        "subtraction and the division; 0 (exact) when every shock is temporary (plan D10).",
    )

    x = nsim.simulate_gap(e, shocks, request.horizon)
    pi = nsim.simulate_inflation(e, shocks, request.horizon)
    e_x, e_pi = nk3.path_bounds(request, x, pi)
    ex_h, epi_h, x_h, pi_h = float(e_x[-1]), float(e_pi[-1]), abs(x[-1]), abs(pi[-1])
    m_paths = [shock_path(p, request.horizon)[-1] for k, p in shocks if k == nsim.MONETARY]
    s_min = min((p.start_period for _, p in shocks), default=request.horizon + 1)
    n = max(request.horizon - s_min, 0)
    live = 1.0 if shocks else 0.0  # no shock: every series is exactly 0
    # The rule r = phi_pi pi + phi_x x + m and Okun u = -x / beta at H, as in C2's E^r_t (the
    # sum of k monetary paths adds k - 1 roundings to their n):
    e_r = (
        e.phi_pi * epi_h
        + e.phi_x * ex_h
        + _gamma(3) * (e.phi_pi * pi_h + e.phi_x * x_h + abs(float(sum(m_paths))))
        + _gamma(n + max(len(m_paths) - 1, 0)) * float(sum(abs(m) for m in m_paths))
        + 4 * nk3.MU * live
    )
    e_u = (ex_h + _gamma(1) * x_h) / e.beta + nk3.MU * live

    def final(bound: float, name: str) -> Tolerance:
        return Tolerance(
            relative=0.0,
            absolute=2 * bound,
            reason=f'Twice the first-order path bound {name}_H (plan "Tolerances", the bounds '
            "the per-run checks use); 0 (exact) without a shock (plan D10).",
        )

    return {
        "eigenvalues*": eigen,
        "spectral_radius": eigen,
        "stability_margin": margin,
        "alternating_mode": Tolerance.exact("A yes/no fact of the inputs: compared exactly."),
        "steady_state_inflation_gap": inflation_star,
        "steady_state_rate_gap": rate_star,
        "final_output_gap": final(ex_h, "E^x"),
        "final_inflation_gap": final(epi_h, "E^pi"),
        "final_rate_gap": final(e_r, "E^r"),
        "final_unemployment_gap": final(e_u, "E^u"),
    }


def _nk3_headline(s: dict[str, Any]) -> str:
    gap = s["steady_state_inflation_gap"]
    if fmt.words(gap) == "0":
        return "Inflation returns to its target"
    return f"Inflation ends {fmt.ends(gap, 'points above target', 'points below target', '')}"


NK3 = ModelEntry(
    info=nk3.MODEL_INFO,
    request_type=Nk3Request,
    compute=nk3.run,
    inputs=lambda req, _: req.model_dump(include={"parameters", "shocks", "horizon"}),
    summary=lambda r: r.summary.model_dump(),
    respond=_nk3_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: Nk3Request.model_validate({**inputs, "save_experiment": False}),
    tolerances=_nk3_tolerances,
    headline=_nk3_headline,
)


@router.get("/nk3/info")
def nk3_info() -> ModelInfo:
    return nk3.MODEL_INFO


@router.post("/nk3/simulate")
async def simulate_nk3(request: Nk3Request, repo: Repository) -> Nk3Response:
    return await execute(NK3, request, repo, save=request.save_experiment)


def _irf_response(
    request: ImpulseRequest, result: irf.ImpulseComputation, metadata: RunMetadata
) -> ImpulseResponse:
    r = result.irf
    return ImpulseResponse(
        model=irf.MODEL_INFO,
        parameters=request.parameters,
        preset=request.preset,
        persistence=request.persistence,
        shock=result.shock,
        horizon=request.horizon,
        units=irf.UNITS,
        assumptions=irf.ASSUMPTIONS,
        equations=irf.EQUATIONS,
        lags=list(range(request.horizon)),
        output_gap=r.output_gap.tolist(),
        inflation_gap=r.inflation_gap.tolist(),
        rate_gap=r.rate_gap.tolist(),
        unemployment_gap=r.unemployment_gap.tolist(),
        summary=result.summary,
        sacrifice_ratio_note=result.sacrifice_ratio_note,
        checks=result.checks,
        method_note=irf.METHOD_NOTE,
        illustrative_note=ILLUSTRATIVE_NOTE,
        metadata=metadata,
    )


def _irf_tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    # Plan D7: each value's first-order rounding bound, doubled, rebuilt from the validated
    # inputs (never the stored summary); integer lags and reasons compared exactly.
    request = ImpulseRequest.model_validate({**inputs, "save_experiment": False})
    req = irf.nk3_request(request)
    e = nk3.to_economy(req.parameters)
    shocks = [(s.kind, s.profile) for s in req.shocks]
    x = nsim.simulate_gap(e, shocks, req.horizon)
    pi = nsim.simulate_inflation(e, shocks, req.horizon)
    bounds = {k: v[1:] for k, v in irf.series_bounds(req, x, pi).items()}
    result = irf.run(request)
    rho = req.shocks[0].profile.persistence
    kind = req.shocks[0].kind
    d_terms = 1.0 / e.a if rho == 1.0 and kind in (nsim.DEMAND, nsim.FISCAL) else 0.0
    m_terms = 1.0 if rho == 1.0 and kind == nsim.MONETARY else 0.0
    exact = Tolerance.exact("An integer lag, a reason or a zero: compared exactly (plan D7).")
    rules: dict[str, Tolerance] = {
        "*.peak_lag": exact,
        "*.half_life": exact,
        "*.half_life_reason": exact,
        "sacrifice_ratio_peak_lag": exact,
        "sacrifice_ratio_trough_lag": exact,
        "sacrifice_ratio_reason": exact,
        "output_gap.steady_state": exact,
        "unemployment_gap.steady_state": exact,
        "rate_gap.steady_state": Tolerance(
            relative=0.0,
            absolute=2 * _gamma(4) * d_terms,
            reason="Twice gamma_4 of D_p / a, as economy.nk3's r* rule; 0 for a temporary or "
            "monetary shock.",
        ),
        "inflation_gap.steady_state": Tolerance(
            relative=0.0,
            absolute=2 * _gamma(6) * (d_terms + m_terms) / e.phi_pi,
            reason="Twice gamma_6 of (D_p / a + M_p) / phi_pi, as economy.nk3's pi* rule; 0 for "
            "a temporary shock.",
        ),
    }
    for name in irf.SERIES:
        y = np.abs(getattr(result.irf, name))
        b = bounds[name]
        rules[f"{name}.peak_value"] = Tolerance(
            relative=0.0,
            absolute=2 * float(np.max(b)),
            reason="Twice the largest first-order path bound of the series (the bounds the "
            "per-run checks use), which covers the value at any peak lag.",
        )
        rules[f"{name}.cumulative"] = Tolerance(
            relative=0.0,
            absolute=2 * (float(np.sum(b)) + _gamma(request.horizon) * float(np.sum(y))),
            reason="Twice (sum of the path bounds + gamma_H times the sum of |y|): each term's "
            "error plus H - 1 additions.",
        )
    rules["asymptotic_half_life"] = Tolerance(
        relative=0.0,
        absolute=2 * irf.asymptotic_tolerance(e, request.preset, request.persistence),
        reason="Twice ln 2 / (r ln^2 r) times the eigenvalue bound of r, plus gamma_4 of the "
        "value; 0 when r = 0 or r is the exact input rho.",
    )
    s = result.summary
    sr_abs = 0.0
    if s.sacrifice_ratio is not None:
        p_, q_ = s.sacrifice_ratio_peak_lag, s.sacrifice_ratio_trough_lag
        assert p_ is not None
        assert q_ is not None
        xs, ps = result.irf.output_gap, result.irf.inflation_gap
        num = -float(np.sum(xs[p_ + 1 : q_ + 1]))
        den = float(ps[p_] - ps[q_])
        n_b = float(np.sum(bounds["output_gap"][p_ + 1 : q_ + 1])) + _gamma(q_ - p_) * float(
            np.sum(np.abs(xs[p_ + 1 : q_ + 1]))
        )
        d_b = float(bounds["inflation_gap"][p_] + bounds["inflation_gap"][q_]) + _gamma(1) * abs(
            den
        )
        sr_abs = 2 * (n_b / den + abs(num) * d_b / den**2 + _gamma(1) * abs(num / den))
    rules["sacrifice_ratio"] = Tolerance(
        relative=0.0,
        absolute=sr_abs,
        reason="Twice the first-order quotient bound |dN|/D + |N| |dD| / D^2 (plus the "
        "division), dN and dD from the path bounds; exact when the ratio is null.",
    )
    return rules


def _irf_headline(s: dict[str, Any]) -> str:
    return f"Output moves by about {fmt.words(s['output_gap']['peak_value'])}% at most"


IRF = ModelEntry(
    info=irf.MODEL_INFO,
    request_type=ImpulseRequest,
    compute=irf.run,
    inputs=lambda req, _: req.model_dump(
        include={"parameters", "preset", "persistence", "horizon"}
    ),
    summary=lambda r: r.summary.model_dump(),
    respond=_irf_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: ImpulseRequest.model_validate({**inputs, "save_experiment": False}),
    tolerances=_irf_tolerances,
    headline=_irf_headline,
)


@router.get("/nk3/impulse-responses/info")
def nk3_irf_info() -> ModelInfo:
    return irf.MODEL_INFO


@router.get("/nk3/impulse-responses/library")
def nk3_irf_library() -> list[dict[str, str]]:
    return [
        {
            "id": p.id,
            "kind": p.kind,
            "profile": p.profile,
            "name": p.name,
            "description": p.description,
        }
        for p in irf_library.presets()
    ]


@router.post("/nk3/impulse-responses/simulate")
async def simulate_nk3_irf(request: ImpulseRequest, repo: Repository) -> ImpulseResponse:
    return await execute(IRF, request, repo, save=request.save_experiment)


def _schools_response(
    request: SchoolsRequest, result: schools.SchoolsComputation, metadata: RunMetadata
) -> SchoolsResponse:
    first = result.results[0].computation
    return SchoolsResponse(
        model=schools.MODEL_INFO,
        preset=request.preset,
        persistence=request.persistence,
        shock=first.shock,
        horizon=request.horizon,
        lags=list(range(request.horizon)),
        units=schools.UNITS,
        assumptions=schools.ASSUMPTIONS,
        equations=schools.EQUATIONS,
        schools=[
            SchoolResult(
                id=r.school.id,
                name=r.school.name,
                assumes=list(r.school.assumes),
                policy_views=r.school.policy_views,
                parameters=r.school.parameters,
                output_gap=r.computation.irf.output_gap.tolist(),
                inflation_gap=r.computation.irf.inflation_gap.tolist(),
                rate_gap=r.computation.irf.rate_gap.tolist(),
                unemployment_gap=r.computation.irf.unemployment_gap.tolist(),
                summary=r.computation.summary,
                sacrifice_ratio_note=r.computation.sacrifice_ratio_note,
                checks=r.computation.checks,
            )
            for r in result.results
        ],
        framing_note=schools.FRAMING_NOTE,
        method_note=schools.METHOD_NOTE,
        illustrative_note=ILLUSTRATIVE_NOTE,
        metadata=metadata,
    )


def _schools_tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    # Plan D7: 3.4's rules for each set's own study, prefixed with the set id; no new bounds.
    request = SchoolsRequest.model_validate({**inputs, "save_experiment": False})
    rules: dict[str, Tolerance] = {}
    for s in school_sets.SETS:
        sub = schools.impulse_request(request, s)
        sub_inputs = sub.model_dump(include={"parameters", "preset", "persistence", "horizon"})
        for pattern, rule in _irf_tolerances(sub_inputs, summary.get(s.id, {})).items():
            rules[f"{s.id}.{pattern}"] = rule
    return rules


def _schools_headline(s: dict[str, Any]) -> str:
    # Inflation: the schools differ most in how fast prices react, and output can tie.
    peaks = {k: abs(v["inflation_gap"]["peak_value"]) for k, v in s.items()}
    most = max(peaks, key=lambda k: peaks[k]).replace("_", " ").title()
    return f"{len(peaks)} schools compared; inflation moves most in the {most} one"


SCHOOLS = ModelEntry(
    info=schools.MODEL_INFO,
    request_type=SchoolsRequest,
    compute=schools.run,
    inputs=lambda req, _: req.model_dump(include={"preset", "persistence", "horizon"}),
    summary=lambda r: {x.school.id: x.computation.summary.model_dump() for x in r.results},
    respond=_schools_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: SchoolsRequest.model_validate({**inputs, "save_experiment": False}),
    tolerances=_schools_tolerances,
    headline=_schools_headline,
)


@router.get("/nk3/schools/info")
def nk3_schools_info() -> ModelInfo:
    return schools.MODEL_INFO


@router.get("/nk3/schools/sets")
def nk3_schools_sets() -> list[dict[str, Any]]:
    return [
        {
            "id": s.id,
            "name": s.name,
            "assumes": list(s.assumes),
            "policy_views": s.policy_views,
            "parameters": s.parameters.model_dump(),
        }
        for s in school_sets.SETS
    ]


@router.post("/nk3/schools/simulate")
async def simulate_nk3_schools(request: SchoolsRequest, repo: Repository) -> SchoolsResponse:
    return await execute(SCHOOLS, request, repo, save=request.save_experiment)


def _mc_response(
    request: MonteCarloRequest, result: mc.MonteCarloComputation, metadata: RunMetadata
) -> MonteCarloResponse:
    return MonteCarloResponse(
        model=mc.MODEL_INFO,
        parameters=request.parameters,
        shocks=request.shocks,
        horizon=request.horizon,
        n_paths=request.n_paths,
        seed=request.seed,
        generator=mc.GENERATOR,
        draw_order=mc.DRAW_ORDER,
        numpy_version=np.__version__,
        periods=list(range(1, request.horizon + 1)),
        units=mc.UNITS,
        assumptions=mc.ASSUMPTIONS,
        equations=mc.EQUATIONS,
        series=result.bands,
        sample_paths=result.sample_paths,
        summary=result.summary,
        checks=result.checks,
        method_note=mc.METHOD_NOTE,
        illustrative_note=ILLUSTRATIVE_NOTE,
        metadata=metadata,
    )


def _mc_tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    # Plan D7: exact for the Python-float exact sd and the integer counts; an engineering
    # tolerance (not a proved bound) for the drawn statistics, rebuilt from the stored inputs.
    request = MonteCarloRequest.model_validate({**inputs, "save_experiment": False})
    e = nk3.to_economy(request.parameters)
    exact_sd = mcsim.exact_sd(e, mc.to_shocks(request), request.horizon)
    exact = Tolerance.exact(
        "Deterministic: Python-float Σ_t with math.fsum, or an integer count (plan D7)."
    )
    rules: dict[str, Tolerance] = {"n_paths": exact}
    for name in mcsim.SERIES:
        sd = exact_sd[name][-1]
        drawn = Tolerance(
            relative=0.0,
            absolute=1e-9 * sd,
            reason="Engineering tolerance, not a proved bound (plan D7): 1e-9 of the exact sd "
            "absorbs last-bit changes in a few C-library-dependent normal draws (about 1e-16 "
            "of the sd), while different draws move these statistics by about sd/sqrt(N), "
            "at least 7e-3 of the sd, so a real change still differs.",
        )
        for field in ("mc_mean", "mc_sd", "mc_q05", "mc_q50", "mc_q95"):
            rules[f"{name}.{field}"] = drawn
        rules[f"{name}.exact_sd"] = exact
        # Exact by plan D7: a count flips only if a path sits within an ulp of a band edge after a
        # last-bit change in a draw; that case is accepted and documented, not tolerated here.
        rules[f"{name}.coverage_90_count"] = exact
    return rules


def _mc_headline(s: dict[str, Any]) -> str:
    spread = fmt.words(s["output_gap"]["mc_sd"])
    return f"Output usually within {spread}% of normal, over {s['n_paths']:,} runs"


MONTE_CARLO = ModelEntry(
    info=mc.MODEL_INFO,
    request_type=MonteCarloRequest,
    compute=mc.run,
    inputs=lambda req, _: req.model_dump(
        include={"parameters", "shocks", "horizon", "n_paths", "seed"}
    ),
    summary=lambda r: r.summary.model_dump(),
    respond=_mc_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: MonteCarloRequest.model_validate(
        {**inputs, "save_experiment": False}
    ),
    tolerances=_mc_tolerances,
    headline=_mc_headline,
)


@router.get("/nk3/monte-carlo/info")
def nk3_mc_info() -> ModelInfo:
    return mc.MODEL_INFO


@router.post("/nk3/monte-carlo/simulate")
async def simulate_nk3_mc(request: MonteCarloRequest, repo: Repository) -> MonteCarloResponse:
    return await execute(MONTE_CARLO, request, repo, save=request.save_experiment)


def _sens_response(
    request: SensitivityRequest, result: sens.SensitivityComputation, metadata: RunMetadata
) -> SensitivityResponse:
    label, unit, uses = sens.OUTCOMES[request.outcome]
    return SensitivityResponse(
        model=sens.MODEL_INFO,
        parameters=request.parameters,
        outcome=request.outcome,
        preset=request.preset,
        persistence=request.persistence,
        horizon=request.horizon,
        delta=request.delta,
        sweep_parameter=request.sweep_parameter,
        lower=request.lower,
        upper=request.upper,
        n_points=request.n_points,
        outcome_label=label,
        outcome_unit=unit,
        uses=uses,
        closed_form=sens.closed_form(request),
        units=irf.UNITS,
        assumptions=sens.ASSUMPTIONS,
        base_value=result.base_value,
        base_reason=result.base_reason,
        tornado=result.tornado,
        sweep=result.sweep,
        minimum=result.minimum,
        maximum=result.maximum,
        interior_peaks=result.interior_peaks,
        summary=result.summary,
        checks=result.checks,
        method_note=sens.METHOD_NOTE,
        illustrative_note=ILLUSTRATIVE_NOTE,
        metadata=metadata,
    )


def _sens_tolerances(inputs: dict[str, Any], summary: dict[str, Any]) -> dict[str, Tolerance]:
    # Plan D7, rebuilt from the validated inputs (never the stored summary): one rule per field.
    request = SensitivityRequest.model_validate({**inputs, "save_experiment": False})
    result = sens.run(request)
    s = result.summary
    values = [s.base_value, s.minimum.value, s.maximum.value]
    for side in s.tornado.values():
        values += [side.low, side.high]
    scale = max((abs(v) for v in values if v is not None), default=0.0)
    value = Tolerance(
        relative=1e-9,
        absolute=1e-9 * scale,
        reason="Engineering tolerance, not a proved bound (plan D7): each value is one model "
        "run whose rounding is about 1e-15 relative; the floor of 1e-9 of the largest outcome "
        "keeps values that are 0 up to rounding from reporting a difference.",
    )
    span = max(abs(request.lower), abs(request.upper))
    at = Tolerance(
        relative=0.0,
        absolute=2.0 * (1e-6 * (request.upper - request.lower) + math.sqrt(2.0**-52) * span),
        reason="Engineering tolerance, not a proved bound (plan D7): SciPy's bounded Brent stops "
        "within sqrt(eps)|x| + xatol/3, and a last-bit change in the objective can move its path.",
    )
    exact = Tolerance.exact("An integer count (plan D7).")
    rules: dict[str, Tolerance] = {
        "undefined_points": exact,
        "interior_peaks": exact,
        "minimum.at": at,
        "maximum.at": at,
        "base_value": value,
        "minimum.value": value,
        "maximum.value": value,
    }
    for field in ("low", "high", "swing"):
        rules[f"tornado.*.{field}"] = value
    return rules


_SETTING_WORDS = {
    "a": "How spending reacts to interest rates",
    "kappa": "How prices react to output",
    "phi_pi": "How the bank reacts to inflation",
    "phi_x": "How the bank reacts to output",
    "beta": "How unemployment reacts to output",
}


def _sens_headline(s: dict[str, Any]) -> str:
    swings = {k: v["swing"] for k, v in s["tornado"].items() if v["swing"] is not None}
    if not swings:
        return "No setting could be compared"
    top = max(swings, key=lambda k: swings[k])
    return f"{_SETTING_WORDS.get(top, top)} matters most"


SENSITIVITY = ModelEntry(
    info=sens.MODEL_INFO,
    request_type=SensitivityRequest,
    compute=sens.run,
    inputs=lambda req, _: req.model_dump(exclude={"save_experiment"}),
    summary=lambda r: r.summary.model_dump(),
    respond=_sens_response,
    elapsed_ms=lambda r: r.elapsed_ms,
    rebuild=lambda inputs, _: SensitivityRequest.model_validate(
        {**inputs, "save_experiment": False}
    ),
    tolerances=_sens_tolerances,
    headline=_sens_headline,
)


@router.get("/nk3/sensitivity/info")
def nk3_sens_info() -> ModelInfo:
    return sens.MODEL_INFO


@router.post("/nk3/sensitivity/simulate")
async def simulate_nk3_sens(request: SensitivityRequest, repo: Repository) -> SensitivityResponse:
    return await execute(SENSITIVITY, request, repo, save=request.save_experiment)
