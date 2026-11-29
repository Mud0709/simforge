"""Validated request for the Keynesian dynamic multiplier (roadmap 3.1, plan D2, D4).

Propensities are fractions of income (0.8 = 80%); every other quantity is in model units
per period. The bounds keep the multiplier at most 20 (c <= 0.95 gives w >= 0.05) and every
value far from float overflow; they are not claims about which values are realistic.
"""

from __future__ import annotations

from typing import Literal, Self

from pydantic import Field, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.economy.equations import Equation
from simforge.economy.multiplier import simulation as sim
from simforge.economy.shocks import ShockProfile

MAX_SHOCKS = 4
MAX_SHOCK_SIZE = 1e4
MAX_HORIZON = 400

ShockKind = Literal["government_spending", "lump_sum_tax", "private_demand"]


class MultiplierParameters(StrictModel):
    mpc: float = Field(
        default=0.8,
        ge=0.0,
        le=0.95,
        description="c: marginal propensity to consume out of disposable income.",
    )
    tax_rate: float = Field(
        default=0.2, ge=0.0, le=0.6, description="tau: share of income paid in tax."
    )
    import_propensity: float = Field(
        default=0.1, ge=0.0, le=0.6, description="m: share of income spent on imports."
    )
    autonomous_consumption: float = Field(
        default=50.0, ge=0.0, le=1e4, description="C-bar: consumption at zero income."
    )
    investment: float = Field(default=150.0, ge=0.0, le=1e4, description="I-bar.")
    government_spending: float = Field(default=200.0, ge=0.0, le=1e4, description="G-bar.")
    exports: float = Field(default=0.0, ge=-1e4, le=1e4, description="X-bar.")
    lump_sum_tax: float = Field(
        default=0.0, ge=-1e4, le=1e4, description="T-bar (negative = net transfers)."
    )

    @model_validator(mode="after")
    def _economy_is_in_the_model_domain(self) -> Self:
        e = sim.MultiplierEconomy(**self.model_dump())
        induced = self.mpc * (1.0 - self.tax_rate)
        if sim.spending_propensity(e) < 0:
            raise ValueError(
                f"import_propensity m = {self.import_propensity:.6g} is above c(1 - tau) = "
                f"{induced:.6g}: imports come out of induced spending, so lower m or raise c."
            )
        y_star = sim.steady_state_output(e)
        if not y_star > 0:
            a = float(sim.autonomous_path(e, (), 0)[0])
            raise ValueError(
                f"baseline output Y* = A / w = {y_star:.6g} must be above 0 (autonomous "
                f"spending A = {a:.6g}): raise C-bar, I-bar, G-bar or X-bar, or lower T-bar."
            )
        return self


class MultiplierShock(StrictModel):
    kind: ShockKind
    profile: ShockProfile

    @model_validator(mode="after")
    def _size_is_bounded(self) -> Self:
        if abs(self.profile.size) > MAX_SHOCK_SIZE:
            raise ValueError(
                f"shock size {self.profile.size:.6g} is outside -{MAX_SHOCK_SIZE:.0f} to "
                f"{MAX_SHOCK_SIZE:.0f} model units"
            )
        return self


def _default_shocks() -> list[MultiplierShock]:
    profile = ShockProfile(size=10.0, start_period=5, persistence=1.0)
    return [MultiplierShock(kind="government_spending", profile=profile)]


class MultiplierRequest(StrictModel):
    parameters: MultiplierParameters = Field(default_factory=MultiplierParameters)
    shocks: list[MultiplierShock] = Field(default_factory=_default_shocks, max_length=MAX_SHOCKS)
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


class MultiplierSummary(StrictModel):
    multiplier: float = Field(description="k = 1 / w = 1 / (MPS + MPT + MPM).")
    tax_multiplier: float = Field(description="-c / w: long-run dY per unit of lump-sum tax.")
    long_run_deviation: float | None = Field(
        description="dY* from the permanent shocks (closed form); null if none is permanent."
    )
    impact_multiplier: float | None = Field(
        description="dY at the first shock's effective period per unit of that shock alone."
    )
    cumulative_multiplier: float | None = Field(
        description="sum dY / sum dG to the horizon; null unless every shock is to spending."
    )
    final_deviation: float = Field(description="dY_H, the response at the horizon.")


class MultiplierPathResponse(StrictModel):
    """One scenario, periods t = 0..H, in model units per period."""

    output: list[float]
    consumption: list[float]
    investment: list[float]
    government_spending: list[float]
    net_exports: list[float] = Field(description="X - M_t.")
    tax_revenue: list[float] = Field(description="tau Y_t + T_t.")
    budget_balance: list[float] = Field(description="tau Y_t + T_t - G_t (positive = surplus).")


class MultiplierResponse(StrictModel):
    model: ModelInfo
    parameters: MultiplierParameters
    shocks: list[MultiplierShock]
    horizon: int
    units: dict[str, str]
    assumptions: list[Assumption]
    equations: list[Equation]
    periods: list[int]
    baseline: MultiplierPathResponse
    scenario: MultiplierPathResponse
    deviation: list[float] = Field(
        description="dY_t, from its own recurrence dY_t = dA_t + b dY_(t-1) with dY_0 = 0."
    )
    budget_deviation: list[float] = Field(
        description="Scenario minus baseline budget balance, as a difference of the two paths."
    )
    steady_state_output: float = Field(description="Y* = A / w, the baseline at period 0.")
    rounds: list[float] = Field(
        description="The first shock's one-off rounds of spending dA b^j (the other shocks are "
        "not shown); round j falls in period e + j, e = the start period (one later for a tax "
        "change), j = 0..min(H - e, 30); empty without a shock."
    )
    summary: MultiplierSummary
    checks: list[ValidationCheck]
    method_note: str
    illustrative_note: str
    metadata: RunMetadata
