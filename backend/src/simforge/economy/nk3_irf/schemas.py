"""Request and response schemas of the impulse-response study (roadmap 3.4, plan D2, D6)."""

# ruff: noqa: RUF001 (Greek letters are the model's notation)

from __future__ import annotations

from typing import Literal, Self, get_args

from pydantic import Field, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.economy.equations import Equation
from simforge.economy.nk3.schemas import Nk3Parameters, Nk3Shock
from simforge.economy.nk3_irf import library

PresetId = Literal[
    "demand.one_off",
    "demand.persistent",
    "demand.permanent",
    "fiscal.one_off",
    "fiscal.persistent",
    "fiscal.permanent",
    "monetary.one_off",
    "monetary.persistent",
    "monetary.permanent",
    "cost_push.one_off",
    "cost_push.persistent",
]
assert set(get_args(PresetId)) == set(library.PRESET_IDS)  # one list of ids, checked at import


class ImpulseRequest(StrictModel):
    parameters: Nk3Parameters = Field(default_factory=Nk3Parameters)
    preset: PresetId = Field(
        default="demand.one_off",
        description="A library preset '<kind>.<profile>' (11 ids; no permanent cost-push).",
    )
    persistence: float | None = Field(
        default=None,
        ge=0.0,
        allow_inf_nan=False,
        strict=True,
        description="ρ of a persistent preset (default 0.5; at most 0.9 for cost-push). Leave "
        "empty for one-off and permanent presets.",
    )
    horizon: int = Field(
        default=40, ge=2, le=400, strict=True, description="Periods H; lags 0..H-1."
    )
    save_experiment: bool = True

    @model_validator(mode="after")
    def _persistence_fits_the_preset(self) -> Self:
        check_persistence(self.preset, self.persistence)
        return self


def check_persistence(preset: str, persistence: float | None) -> None:
    """Refuse a persistence that does not fit the preset (D2); shared with 3.5's request."""
    if persistence is None:
        return
    if not preset.endswith(".persistent"):
        raise ValueError(
            f"persistence applies only to persistent presets; {preset} has its own "
            "fixed persistence, so leave persistence empty"
        )
    if preset == "cost_push.persistent":
        cap = library.MAX_COST_PUSH_PERSISTENCE
        if persistence > cap:
            raise ValueError(
                f"cost-push persistence {persistence!r} is above the cap {cap}: use at "
                f"most {cap} (3.3's cap)"
            )
    elif persistence > library.MAX_PERSISTENCE:
        raise ValueError(
            f"persistence {persistence!r} is above {library.MAX_PERSISTENCE}: a "
            "persistent shock must fade visibly (use a permanent preset for rho = 1)"
        )


class SeriesMetrics(StrictModel):
    steady_state: float = Field(description="y_∞, the long-run value (0 for a temporary shock).")
    peak_lag: int = Field(description="j*, the earliest lag of the largest |y_j - y_∞|.")
    peak_value: float = Field(description="y at the peak lag (signed).")
    half_life: int | None = Field(
        description="Lags after the peak until |y - y_∞| stays at or below half the peak "
        "deviation, measured within the horizon; null with a reason otherwise."
    )
    half_life_reason: str | None
    cumulative: float = Field(description="Σ_j y_j over lags 0..H-1, within the horizon.")


class ImpulseSummary(StrictModel):
    output_gap: SeriesMetrics
    inflation_gap: SeriesMetrics
    rate_gap: SeriesMetrics
    unemployment_gap: SeriesMetrics
    asymptotic_half_life: float | None = Field(
        description="ln 2 / (-ln r), r = max(ρ(A), ρ_shock) (ρ(A) for a permanent shock): an "
        "asymptotic decay rate, a property of the parameters; null when r = 0, or when r "
        "rounds to 1 at the stability boundary (decay too slow to state)."
    )
    sacrifice_ratio: float | None = Field(
        description="(-Σ_{(p,q]} x) / (π̃_p - π̃_q), output lost per point of inflation removed "
        "from its peak p to its trough q; null with a reason when no clear disinflation."
    )
    sacrifice_ratio_peak_lag: int | None
    sacrifice_ratio_trough_lag: int | None
    sacrifice_ratio_reason: str | None


class ImpulseResponse(StrictModel):
    model: ModelInfo
    parameters: Nk3Parameters
    preset: PresetId
    # As sent: null when the preset's own (or default) persistence was used; `shock` holds the
    # value actually simulated.
    persistence: float | None
    shock: Nk3Shock
    horizon: int
    units: dict[str, str]
    assumptions: list[Assumption]
    equations: list[Equation]
    lags: list[int]
    output_gap: list[float]
    inflation_gap: list[float]
    rate_gap: list[float]
    unemployment_gap: list[float]
    summary: ImpulseSummary
    sacrifice_ratio_note: str
    checks: list[ValidationCheck]
    method_note: str
    illustrative_note: str
    metadata: RunMetadata
