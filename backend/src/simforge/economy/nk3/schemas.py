"""Validated request for the three-equation New Keynesian model (roadmap 3.3, plan D3, D5, D7).

Deviation form: the output gap x is in log points (approximately percent), the inflation gap
and the real-rate gap in percentage points per period, the unemployment gap in percentage
points; a, kappa, phi_pi, phi_x and beta are dimensionless. The bounds keep every output far
from float overflow (plan R6); they are not claims about which values are realistic.
Stability (kappa a phi_pi < 2 (1 - a phi_x)) is the model's refusal, not the schema's.
"""

from __future__ import annotations

from typing import Any, Literal, Self

from pydantic import Field, field_validator, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.economy.equations import Equation
from simforge.economy.shocks import ShockProfile

MAX_SHOCKS = 4
MAX_SHOCK_SIZE = 100.0
MAX_HORIZON = 400
# D3 (3.2's cap and reason): a cost-push shock's memory 1 / (1 - rho) is then at most 10
# periods; at rho = 1 the output gap would stay at -s / kappa forever.
MAX_COST_PUSH_PERSISTENCE = 0.9

ShockKind = Literal["demand", "fiscal", "monetary", "cost_push"]


class Nk3Parameters(StrictModel):
    a: float = Field(
        default=1.0,
        ge=0.01,
        le=5.0,
        description="a: how strongly demand falls when the real rate rises (illustrative 1).",
    )
    kappa: float = Field(
        default=0.5,
        ge=0.01,
        le=5.0,
        description="κ: Phillips-curve slope, the extra inflation per log point of output gap "
        "(illustrative 0.5).",
    )
    phi_pi: float = Field(
        default=0.5,
        ge=0.01,
        le=5.0,
        description="φ_π: real-rate response to the inflation gap (0.5, the real-rate form of "
        "Taylor's 1993 coefficient 1.5, from standard textbook accounts, not verified; borrowed, "
        "not calibrated).",
    )
    phi_x: float = Field(
        default=0.5,
        ge=0.0,
        le=5.0,
        description="φ_x: real-rate response to the output gap (0.5, Taylor's 1993 value as given "
        "in standard textbook accounts, not verified; borrowed, not calibrated).",
    )
    beta: float = Field(
        default=2.0,
        ge=0.5,
        le=10.0,
        description="β: Okun coefficient, log points of output gap per percentage point of "
        "unemployment gap (2, a rule of thumb).",
    )

    @field_validator("phi_pi", mode="before")
    @classmethod
    def _phi_pi_positive(cls, v: Any) -> Any:
        if isinstance(v, int | float) and not isinstance(v, bool) and v <= 0:
            raise ValueError(
                "φ_π must be positive: at 0 inflation never returns to target (a unit root)"
            )
        return v


class Nk3Shock(StrictModel):
    kind: ShockKind
    profile: ShockProfile

    @model_validator(mode="after")
    def _within_bounds(self) -> Self:
        if abs(self.profile.size) > MAX_SHOCK_SIZE:
            raise ValueError(
                f"shock size {self.profile.size:.6g} is outside -{MAX_SHOCK_SIZE:.0f} to "
                f"{MAX_SHOCK_SIZE:.0f}"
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


def _default_shocks() -> list[Nk3Shock]:
    profile = ShockProfile(size=1.0, start_period=5, persistence=0.8)
    return [Nk3Shock(kind="demand", profile=profile)]


class Nk3Request(StrictModel):
    parameters: Nk3Parameters = Field(default_factory=Nk3Parameters)
    shocks: list[Nk3Shock] = Field(default_factory=_default_shocks, max_length=MAX_SHOCKS)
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


class Nk3Summary(StrictModel):
    eigenvalues: list[float] = Field(
        description="[λ₁, λ₂] of the state matrix (both real, R2), from the quadratic formula "
        "in floating point (up to rounding); the larger magnitude first."
    )
    spectral_radius: float = Field(
        description="max |λ|: the share of a disturbance left per period in the long run "
        "(a property of the policy and the economy, not of this run's shocks)."
    )
    stability_margin: float = Field(
        description="2(1 - a·φ_x) - κ·a·φ_π, evaluated in floating point: positive in exact "
        "arithmetic for every accepted run (stability is decided in rational arithmetic before "
        "the run); the float value may round to 0 or slightly below near the boundary."
    )
    alternating_mode: bool = Field(
        description="True when an eigenvalue is negative (φ_x > 0, or q = 1 - κ·a·φ_π < 0, "
        "decided in rational arithmetic of the inputs): "
        "part of the response overshoots and changes sign from period to period."
    )
    steady_state_inflation_gap: float = Field(
        description="π̃* = (D_p/a - M_p)/φ_π over the permanent shocks (closed form, R4), in "
        "percentage points; 0 when every shock is temporary (inflation returns to target)."
    )
    steady_state_rate_gap: float = Field(
        description="r̃* = D_p/a over the permanent shocks (closed form, R4), in percentage "
        "points; 0 when every shock is temporary."
    )
    final_output_gap: float = Field(description="x_H, the output gap at the horizon.")
    final_inflation_gap: float = Field(description="π̃_H, the inflation gap at the horizon.")
    final_rate_gap: float = Field(description="r̃_H, the real-rate gap at the horizon.")
    final_unemployment_gap: float = Field(description="ũ_H, the unemployment gap at the horizon.")


class Nk3Response(StrictModel):
    model: ModelInfo
    parameters: Nk3Parameters
    shocks: list[Nk3Shock]
    horizon: int
    units: dict[str, str]
    assumptions: list[Assumption]
    equations: list[Equation]
    periods: list[int]
    output_gap: list[float] = Field(
        description="x_t from its own second-order recurrence in shock increments (D6); the "
        "baseline is x = 0."
    )
    inflation_gap: list[float] = Field(
        description="π̃_t from its own contracting recurrence (D6); the baseline is 0."
    )
    rate_gap: list[float] = Field(
        description="r̃_t = φ_π·π̃_t + φ_x·x_t + m_t (the rule, one evaluation); the baseline is 0."
    )
    unemployment_gap: list[float] = Field(
        description="ũ_t = -x_t/β (Okun, one division); the baseline is 0."
    )
    summary: Nk3Summary
    checks: list[ValidationCheck]
    method_note: str
    illustrative_note: str
    metadata: RunMetadata
