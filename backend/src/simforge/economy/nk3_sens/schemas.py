"""Request and response schemas of the NK sensitivity study (roadmap 3.7, plan D2, D4-D8).

Units: each outcome keeps 3.4's unit (periods, log points, percentage points, or a pure number
for the spectral radius and the sacrifice ratio); delta is a relative change. Bounds are limits
on work (plan D6, D8), not claims about realistic values.
"""

# ruff: noqa: RUF001 (Greek letters are the model's notation)

from __future__ import annotations

from typing import Literal, Self

import annotated_types
from pydantic import Field, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.economy.nk3.schemas import Nk3Parameters
from simforge.economy.nk3_irf.schemas import PresetId, check_persistence

Outcome = Literal[
    "spectral_radius",
    "asymptotic_half_life",
    "sacrifice_ratio",
    "cumulative_output",
    "cumulative_unemployment",
    "inflation_long_run",
]
Parameter = Literal["a", "kappa", "phi_pi", "phi_x", "beta"]
PARAMETERS: tuple[Parameter, ...] = ("a", "kappa", "phi_pi", "phi_x", "beta")


def parameter_bounds(name: str) -> tuple[float, float]:
    """(lowest, highest) allowed value of an `Nk3Parameters` field, read from its schema."""
    lo = hi = None
    for m in Nk3Parameters.model_fields[name].metadata:
        if isinstance(m, annotated_types.Ge):
            lo = float(m.ge)  # type: ignore[arg-type]
        elif isinstance(m, annotated_types.Le):
            hi = float(m.le)  # type: ignore[arg-type]
    assert lo is not None
    assert hi is not None
    return lo, hi


class SensitivityRequest(StrictModel):
    parameters: Nk3Parameters = Field(
        default_factory=Nk3Parameters, description="The base: every change is made from here."
    )
    outcome: Outcome = Field(default="asymptotic_half_life", description="The outcome studied.")
    preset: PresetId = Field(
        default="demand.one_off", description="The 3.4 library shock (a unit shock)."
    )
    persistence: float | None = Field(
        default=None,
        ge=0.0,
        allow_inf_nan=False,
        strict=True,
        description="ρ of a persistent preset (3.4's rules); empty otherwise.",
    )
    horizon: int = Field(
        default=40, ge=2, le=400, strict=True, description="Periods H; lags 0..H-1."
    )
    delta: float = Field(
        default=0.1,
        ge=0.01,
        le=0.5,
        allow_inf_nan=False,
        description="δ: the tornado moves each parameter to (1 − δ) and (1 + δ) times its base.",
    )
    sweep_parameter: Parameter = Field(default="kappa", description="The parameter swept.")
    lower: float = Field(default=0.01, allow_inf_nan=False, description="Sweep start.")
    upper: float = Field(default=5.0, allow_inf_nan=False, description="Sweep end.")
    n_points: int = Field(
        default=41, ge=5, le=201, strict=True, description="Evenly spaced sweep points."
    )
    save_experiment: bool = True

    @model_validator(mode="after")
    def _consistent(self) -> Self:
        check_persistence(self.preset, self.persistence)
        lo, hi = parameter_bounds(self.sweep_parameter)
        if not lo <= self.lower < self.upper <= hi:
            raise ValueError(
                f"the sweep of {self.sweep_parameter} must satisfy {lo} ≤ lower < upper ≤ {hi}; "
                f"got lower {self.lower!r}, upper {self.upper!r}"
            )
        if self.outcome == "inflation_long_run" and not self.preset.endswith(".permanent"):
            raise ValueError(
                "inflation_long_run needs a permanent shock: after a temporary shock inflation "
                "returns to target, so the outcome is 0 for every parameter value"
            )
        return self


class TornadoSide(StrictModel):
    low: float | None
    high: float | None
    swing: float | None


class TornadoRow(StrictModel):
    parameter: Parameter
    base_parameter_value: float
    low_parameter_value: float = Field(description="(1 − δ)·base, clamped to the bounds.")
    high_parameter_value: float = Field(description="(1 + δ)·base, clamped to the bounds.")
    low_clamped: bool
    high_clamped: bool
    low: float | None = Field(description="The outcome at the low value (null with a reason).")
    high: float | None
    low_reason: str | None
    high_reason: str | None
    swing: float | None = Field(description="|high − low|; null if either side is.")
    rank: int = Field(description="Display position from 1 (null sides first, then by swing).")
    tied: bool = Field(description="Its swing equals another row's to 1e-12 relative.")
    note: str | None


class Sweep(StrictModel):
    values: list[float] = Field(description="The swept parameter's grid.")
    outcome: list[float | None] = Field(description="Computed outcome; null where undefined.")
    reasons: list[str | None]
    exact: list[float | None] | None = Field(
        description="The closed form at each point where the outcome has one (else null)."
    )


class Extreme(StrictModel):
    at: float | None = Field(description="Parameter value of the extreme (refined or grid).")
    value: float | None
    grid_index: int | None
    refined: bool
    reason: str | None = Field(description="Why the grid point was kept, if it was.")


class ExtremeSummary(StrictModel):
    at: float | None
    value: float | None


class SensitivitySummary(StrictModel):
    base_value: float | None
    tornado: dict[str, TornadoSide] = Field(description="Keyed by parameter, fixed order.")
    minimum: ExtremeSummary
    maximum: ExtremeSummary
    undefined_points: int
    interior_peaks: int


class SensitivityResponse(StrictModel):
    model: ModelInfo
    parameters: Nk3Parameters
    outcome: Outcome
    preset: PresetId
    persistence: float | None
    horizon: int
    delta: float
    sweep_parameter: Parameter
    lower: float
    upper: float
    n_points: int
    outcome_label: str
    outcome_unit: str
    uses: list[str] = Field(description="The inputs this outcome depends on.")
    closed_form: str | None = Field(description="The closed form shown beside the values, if any.")
    units: dict[str, str]
    assumptions: list[Assumption]
    base_value: float | None
    base_reason: str | None
    tornado: list[TornadoRow] = Field(description="In display order (rank 1 first).")
    sweep: Sweep
    minimum: Extreme
    maximum: Extreme
    interior_peaks: int
    summary: SensitivitySummary
    checks: list[ValidationCheck]
    method_note: str
    illustrative_note: str
    metadata: RunMetadata
