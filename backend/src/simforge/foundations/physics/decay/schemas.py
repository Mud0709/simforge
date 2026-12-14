"""Request and response schemas of IB module P10, radioactive decay as a random process.

Times are in "time units" (the page's example is seconds); activities are decays per time unit.
The bounds are chosen limits, not physics (plan D1, docs/plans/TRACK_A_P10_PLAN.md).
"""

# ruff: noqa: RUF001 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

from typing import Any

from pydantic import Field, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.foundations.physics.inputs import FoundationsInput

MAX_SEED = 2**53 - 1  # JavaScript's largest safe integer (the same value as the seeded models)
WORK_LIMIT = 100_000  # binomial draws R·H·s (plan D1)


class DecayInputs(FoundationsInput):
    """The run's inputs (echoed in the response; the request adds save_experiment)."""

    n0: int = Field(
        default=1000, ge=1, le=1_000_000, strict=True, description="N₀: nuclei at t = 0."
    )
    half_life: float = Field(
        default=10.0,
        ge=1e-6,
        le=1e12,
        description="Half-life T½, in time units (the example unit is seconds).",
    )
    half_lives: int = Field(
        default=6, ge=1, le=20, strict=True, description="H: how many half-lives to run for."
    )
    steps_per_half_life: int = Field(
        default=10,
        ge=1,
        le=200,
        strict=True,
        description="s: time steps per half-life (Δt = T½/s). It changes how finely the curve "
        "is drawn and how activity is averaged, not the law of N at a grid time.",
    )
    runs: int = Field(
        default=20, ge=1, le=200, strict=True, description="R: independent runs (samples)."
    )
    seed: int = Field(
        default=12345,
        ge=0,
        le=MAX_SEED,
        strict=True,
        description="Seed of SeedSequence(seed).spawn(R), one PCG64 stream per run; the same "
        "seed gives the same runs, and run 1 does not change with R.",
    )

    @model_validator(mode="after")
    def _work_limit(self) -> DecayInputs:
        work = self.runs * self.half_lives * self.steps_per_half_life
        if work > WORK_LIMIT:
            raise ValueError(
                f"runs × half-lives × steps per half-life = {work:,} is over the limit of "
                f"{WORK_LIMIT:,}: use fewer runs, half-lives or steps per half-life"
            )
        return self


class FoundationsDecayRequest(DecayInputs):
    save_experiment: bool = True


PRESETS: dict[str, dict[str, Any]] = {
    "few_nuclei": {"n0": 50},
    "many_nuclei": {"n0": 100_000},
    "one_step_per_half_life": {"steps_per_half_life": 1},
}

PRESET_NOTES: dict[str, str] = {
    "few_nuclei": "50 nuclei: the runs are lumpy and spread widely around the curve.",
    "many_nuclei": "100,000 nuclei: each run is almost the smooth exponential.",
    "one_step_per_half_life": "One step per half-life: a coarse curve, but N at each whole "
    "half-life follows exactly the same law.",
}


class HalfLifeEstimate(StrictModel):
    method: str = Field(description="first_run, mean or log_fit.")
    value: float | None = Field(description="The estimated half-life, in time units.")
    note: str = Field(description="How it is obtained, its error sources, or why it is null.")


class DecayCurves(StrictModel):
    """At most 201 display points (plan D9); checks and estimates use the full grid."""

    t: list[float] = Field(description="Display times, in time units.")
    expected: list[float] = Field(description="N₀·2^(−t/T½), the expected number left.")
    band_low: list[float] = Field(
        description="2.5 % quantile of Binomial(N₀, 2^(−t/T½)): pointwise, one time at a time."
    )
    band_high: list[float] = Field(description="97.5 % quantile, pointwise.")
    mean: list[float] = Field(description="Mean of N over all R runs.")
    runs: list[list[int]] = Field(description="N(t) of the first min(R, 20) runs.")
    activity_t: list[float] = Field(description="Mid-step times of the display activity points.")
    activity_first_run: list[float] = Field(
        description="Mean activity over a step for run 1: decays in the step ÷ Δt."
    )
    activity_expected: list[float] = Field(
        description="Its expectation, N₀·2^(−t_k/T½)·(1 − p)/Δt, per time unit."
    )


class DecayOut(StrictModel):
    decay_constant: float = Field(description="λ = ln 2/T½, per time unit (AHL).")
    dt: float = Field(description="Δt = T½/s, in time units.")
    survival_per_step: float = Field(description="p = 2^(−1/s), the chance to survive a step.")
    step_activity_factor: float = Field(
        description="(1 − p)/(λΔt): the step-mean activity over λN at the start of the step."
    )
    expected_at_half_life: float = Field(description="N₀/2.")
    mean_at_half_life: float = Field(description="Mean of N at t = T½ over the R runs.")
    expected_final: float = Field(description="N₀·2^(−H).")
    mean_final: float = Field(description="Mean of N at the end over the R runs.")
    first_run_final: int = Field(description="Run 1's N at the end.")
    runs_drawn: int = Field(description="min(R, 20).")
    estimates: list[HalfLifeEstimate]


class FoundationsDecayResponse(StrictModel):
    model: ModelInfo
    parameters: DecayInputs = Field(description="The inputs, echoed.")
    units: dict[str, str]
    assumptions: list[Assumption]
    decay: DecayOut
    curves: DecayCurves
    checks: list[ValidationCheck]
    notes: list[str]
    metadata: RunMetadata
