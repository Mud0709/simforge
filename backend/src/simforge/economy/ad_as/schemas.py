"""Validated request for the AD-AS model, short and long run (roadmap 3.2, plan D3, D4).

Output gap, price level and shock sizes are in log points from the baseline steady state
(approximately percent for small changes); eta and kappa are dimensionless slopes. The bounds
keep phi = 1 / (1 + eta kappa) in [1/26, 0.999] and every value far from float overflow; they
are not claims about which values are realistic.
"""

from __future__ import annotations

from typing import Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.economy.equations import Equation
from simforge.economy.shocks import ShockProfile

MAX_SHOCKS = 4
MAX_SHOCK_SIZE = 100.0  # log points
MAX_HORIZON = 400
# D4: a cost-push shock's memory 1 / (1 - rho) is then at most 10 periods; at rho = 1 output
# would never return to potential.
MAX_COST_PUSH_PERSISTENCE = 0.9

ShockKind = Literal["demand", "fiscal", "monetary", "cost_push"]


class AdAsParameters(StrictModel):
    eta: float = Field(
        default=1.0,
        ge=0.1,
        le=5.0,
        description="eta: AD slope in real balances (1 = the quantity equation).",
    )
    kappa: float = Field(
        default=0.5,
        ge=0.01,
        le=5.0,
        description="kappa: SRAS slope, the price rise per log point of output gap "
        "(0.5 is illustrative).",
    )


class AdAsShock(StrictModel):
    kind: ShockKind
    profile: ShockProfile

    @model_validator(mode="after")
    def _within_bounds(self) -> Self:
        if abs(self.profile.size) > MAX_SHOCK_SIZE:
            raise ValueError(
                f"shock size {self.profile.size:.6g} is outside -{MAX_SHOCK_SIZE:.0f} to "
                f"{MAX_SHOCK_SIZE:.0f} log points"
            )
        rho = self.profile.persistence
        if self.kind == "cost_push" and rho > MAX_COST_PUSH_PERSISTENCE:
            raise ValueError(
                f"cost-push persistence {rho!r} is above the cap {MAX_COST_PUSH_PERSISTENCE}: "
                "each period of a cost-push shock adds to inflation, so output would take too "
                f"long (forever at 1) to return to potential; use at most "
                f"{MAX_COST_PUSH_PERSISTENCE}"
            )
        return self


def _default_shocks() -> list[AdAsShock]:
    profile = ShockProfile(size=5.0, start_period=5, persistence=1.0)
    return [AdAsShock(kind="monetary", profile=profile)]


class AdAsRequest(StrictModel):
    parameters: AdAsParameters = Field(default_factory=AdAsParameters)
    shocks: list[AdAsShock] = Field(default_factory=_default_shocks, max_length=MAX_SHOCKS)
    horizon: int = Field(
        default=40, ge=1, le=MAX_HORIZON, description="Number of periods simulated (t = 0..H)."
    )
    save_experiment: bool = True

    @model_validator(mode="after")
    def _shocks_inside_horizon(self) -> Self:
        for i, s in enumerate(self.shocks, start=1):
            if s.profile.start_period >= self.horizon:
                raise ValueError(
                    f"shock {i} starts at period {s.profile.start_period}, which must be "
                    f"below the horizon {self.horizon} so its effect is visible"
                )
        return self


class AdAsSummary(StrictModel):
    convergence_factor: float = Field(
        description="phi = 1 / (1 + eta kappa): a property of the adjustment mechanism (the "
        "share of a gap left after one period as expectations catch up), not of this run's "
        "response, which decays at the slower of phi and the shocks' persistence."
    )
    adjustment_half_life: float = Field(
        description="ln 2 / ln(1 + eta kappa) periods: a property of the adjustment mechanism, "
        "not of this run's response, which decays at the slower of phi and the shocks' "
        "persistence."
    )
    long_run_price_change: float = Field(
        description="Dp* = sum of Dm and Dd / eta over the permanent shocks (closed form), in "
        "log points; 0 when every shock is temporary (prices return to the start)."
    )
    impact_output_gap: float = Field(
        description="x at the first-listed shock's start period for that shock alone (closed "
        "form), in log points; 0 without a shock."
    )
    impact_price_change: float = Field(
        description="p at the first-listed shock's start period for that shock alone (closed "
        "form), in log points; 0 without a shock."
    )
    final_output_gap: float = Field(description="x_H, the output gap at the horizon.")
    final_price_change: float = Field(description="p_H, the price level at the horizon.")


class AdAsResponse(StrictModel):
    model: ModelInfo
    parameters: AdAsParameters
    shocks: list[AdAsShock]
    horizon: int
    units: dict[str, str]
    assumptions: list[Assumption]
    equations: list[Equation]
    periods: list[int]
    output_gap: list[float] = Field(
        description="x_t from its own contracting recurrence (D5); the baseline is x = 0 (LRAS)."
    )
    price: list[float] = Field(
        description="p_t from its own contracting recurrence (D5); the baseline is p = 0."
    )
    inflation: list[float] = Field(description="pi_t = p_t - p_(t-1) (one rounding); 0 at t = 0.")
    ad_position: list[float] = Field(
        description="p*_t = m_t + d_t / eta: the price at potential on period t's AD curve."
    )
    sras_position: list[float] = Field(
        description="p_(t-1) + s_t: the price at potential on period t's SRAS curve; 0 at t = 0."
    )
    summary: AdAsSummary
    checks: list[ValidationCheck]
    method_note: str
    illustrative_note: str
    metadata: RunMetadata
