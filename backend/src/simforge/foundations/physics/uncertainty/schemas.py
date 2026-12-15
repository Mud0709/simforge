"""Request and response schemas of IB module P11, part 1: propagating uncertainties.

Two measured quantities a ± Δa and b ± Δb, one operation. The quantities carry no unit: the
result is in whatever unit the operation gives. The bounds are chosen limits, not physics
(plan D2, docs/plans/TRACK_A_P11_PLAN.md).
"""

# ruff: noqa: RUF001 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

from typing import Any, Literal

from pydantic import Field, model_validator

from simforge.core.schemas import Assumption, ModelInfo, RunMetadata, StrictModel, ValidationCheck
from simforge.foundations.physics.inputs import FoundationsInput

MAX_SEED = 2**53 - 1  # JavaScript's largest safe integer (the same value as the seeded models)
MAX_VALUE = 1e12  # largest |a|, |b| and Δ (plan D2)
MIN_DELTA = 1e-30  # smallest Δ: keeps the variance and fourth moment far from underflow
MIN_FRACTIONAL = 1e-6  # Δ ≥ 1e-6·|value|: below that the samples quantise in floating point
MAX_FRACTIONAL = 0.5  # multiply, divide, power: the function stays monotonic, moments finite
MAX_FRACTIONAL_NORMAL = 0.2  # normal multiply and power: keeps the variance test near its rate
MIN_POSITIVE = 1e-12  # smallest a (and b for divide) where a > 0 is required: a⁻⁴ ≤ 1e48

Operation = Literal["add", "subtract", "multiply", "divide", "power"]
ErrorShape = Literal["uniform", "normal"]

SYMBOL: dict[str, str] = {
    "add": "a + b",
    "subtract": "a − b",
    "multiply": "a × b",
    "divide": "a ÷ b",
    "power": "aⁿ",
}


class UncertaintyInputs(FoundationsInput):
    """The run's inputs (echoed in the response; the request adds save_experiment)."""

    operation: Operation = Field(default="multiply", description="What to do with a and b.")
    a: float = Field(
        strict=True, default=10.0, ge=-MAX_VALUE, le=MAX_VALUE, description="Measured value a."
    )
    delta_a: float = Field(
        strict=True,
        default=0.1,
        ge=MIN_DELTA,
        le=MAX_VALUE,
        description="Absolute uncertainty Δa (the half-width of the range a ± Δa).",
    )
    b: float = Field(
        strict=True,
        default=5.0,
        ge=-MAX_VALUE,
        le=MAX_VALUE,
        description="Measured value b (not used by power, still checked).",
    )
    delta_b: float = Field(
        strict=True, default=0.2, ge=MIN_DELTA, le=MAX_VALUE, description="Absolute uncertainty Δb."
    )
    exponent: float = Field(
        strict=True,
        default=2.0,
        ge=-4.0,
        le=4.0,
        description="n for power (aⁿ); not 0. Ignored otherwise.",
    )
    error_shape: ErrorShape = Field(
        default="uniform",
        description="uniform: every value in a ± Δa equally likely; normal: Δa is one standard "
        "deviation. Used only by the Monte Carlo sample (beyond the IB syllabus).",
    )
    samples: int = Field(
        default=100_000,
        ge=10_000,
        le=1_000_000,
        strict=True,
        description="Monte Carlo sample size M (10⁶ is about 16 MB of arrays, on purpose).",
    )
    seed: int = Field(
        default=12345,
        ge=0,
        le=MAX_SEED,
        strict=True,
        description="Seed of one PCG64 stream: the same seed gives the same sample.",
    )

    @model_validator(mode="after")
    def _consistent(self) -> UncertaintyInputs:
        op = self.operation
        if op == "power" and self.exponent == 0:
            raise ValueError("exponent n = 0 gives a⁰ = 1 with no uncertainty: choose n ≠ 0")
        if op == "power" and abs(self.exponent) * self.delta_a < MIN_FRACTIONAL * abs(self.a):
            raise ValueError(
                f"|n|·Δa/a = {abs(self.exponent) * self.delta_a / abs(self.a):.3g} is below one "
                "part per million: aⁿ barely changes, and its spread rounds away; use a larger "
                "|n| or Δa"
            )
        for name, value, delta in (("a", self.a, self.delta_a), ("b", self.b, self.delta_b)):
            if delta < MIN_FRACTIONAL * abs(value):
                raise ValueError(
                    f"Δ{name} = {delta:.3g} is below one part per million of |{name}| = "
                    f"{abs(value):.3g}: use Δ{name} ≥ {MIN_FRACTIONAL * abs(value):.3g} (smaller "
                    "uncertainties round away in the arithmetic)"
                )
        positive = [("a", self.a, self.delta_a)]
        if op in ("multiply", "divide"):
            positive.append(("b", self.b, self.delta_b))
        if op in ("multiply", "divide", "power"):
            for name, value, delta in positive:
                if value < MIN_POSITIVE:
                    raise ValueError(
                        f"{op} needs {name} > 0 (at least {MIN_POSITIVE:g}): the IB rule uses "
                        f"fractional uncertainties, and measured sizes are positive"
                    )
                if delta > MAX_FRACTIONAL * value:
                    raise ValueError(
                        f"Δ{name}/{name} = {delta / value:.3g} is over {MAX_FRACTIONAL:g}: for "
                        f"{op}, keep each fractional uncertainty at most 50 %"
                    )
                if self.error_shape == "normal" and delta > MAX_FRACTIONAL_NORMAL * value:
                    raise ValueError(
                        f"Δ{name}/{name} = {delta / value:.3g} is over {MAX_FRACTIONAL_NORMAL:g} "
                        "for a normal error shape: the variance check is unreliable there; use "
                        "at most 20 % or the uniform shape"
                    )
        if self.error_shape == "normal":
            if op == "divide":
                raise ValueError(
                    "a normal error shape cannot be used with divide: when b is normal, 1/b has "
                    "no mean, so no standard deviation exists; use the uniform shape"
                )
            if op == "power" and (self.exponent < 0 or self.exponent != int(self.exponent)):
                raise ValueError(
                    "a normal error shape needs a whole positive exponent: for a negative or "
                    "fractional n, aⁿ of a normal a has no defined mean; use the uniform shape"
                )
        return self


class FoundationsUncertaintyRequest(UncertaintyInputs):
    save_experiment: bool = True


PRESETS: dict[str, dict[str, Any]] = {
    "rectangle_area": {
        "operation": "multiply",
        "a": 12.0,
        "delta_a": 0.1,
        "b": 5.0,
        "delta_b": 0.1,
    },
    "nearly_equal_difference": {
        "operation": "subtract",
        "a": 10.5,
        "delta_a": 0.1,
        "b": 10.0,
        "delta_b": 0.1,
    },
    "period_squared": {"operation": "power", "a": 1.52, "delta_a": 0.05, "exponent": 2.0},
}

PRESET_NOTES: dict[str, str] = {
    "rectangle_area": "Area of a rectangle, (12.0 ± 0.1) cm × (5.0 ± 0.1) cm: fractional "
    "uncertainties add (made-up example values).",
    "nearly_equal_difference": "(10.5 ± 0.1) − (10.0 ± 0.1): the uncertainties still ADD when "
    "the values are subtracted, so a small difference has a large percentage uncertainty.",
    "period_squared": "T² for a pendulum period T = (1.52 ± 0.05) s: squaring doubles the "
    "fractional uncertainty (made-up example value).",
}


class Histogram(StrictModel):
    edges: list[float] = Field(description="41 bin edges over the sample's range.")
    counts: list[int] = Field(description="40 bin counts.")


class UncertaintyOut(StrictModel):
    value: float = Field(description="f at the measured values: the central result.")
    fractional_a: float | None = Field(description="Δa/|a| (None when a = 0).")
    fractional_b: float | None = Field(description="Δb/|b| (None for power or when b = 0).")
    ib_absolute: float = Field(description="Δf by the IB rule.")
    ib_fractional: float | None = Field(description="Δf/|f| by the IB rule (None when f = 0).")
    exact_min: float = Field(description="Smallest f over the box a ± Δa, b ± Δb (a corner).")
    exact_max: float = Field(description="Largest f over the box (a corner).")
    exact_deviation: float = Field(
        description="max(f_max − f, f − f_min): the true worst case about the central value."
    )
    ib_gap: float = Field(
        description="exact_deviation − ib_absolute: 0 for sums; the neglected second-order "
        "term for products, quotients and powers."
    )
    sigma_a: float = Field(description="Standard deviation of a: Δa/√3 (uniform) or Δa (normal).")
    sigma_b: float = Field(description="Standard deviation of b, the same way.")
    quadrature_sd: float = Field(
        description="First-order spread √((∂f/∂a·σa)² + (∂f/∂b·σb)²): an approximation."
    )
    exact_mean: float = Field(description="Mean of f by Gauss quadrature.")
    exact_sd: float = Field(description="Standard deviation of f by Gauss quadrature.")
    mc_mean: float = Field(description="Mean of the Monte Carlo sample.")
    mc_sd: float = Field(description="Standard deviation of the sample (ddof 1).")
    mc_min: float
    mc_max: float
    mc_max_deviation: float = Field(
        description="The sample's largest distance from the central value f."
    )
    histogram: Histogram


class FoundationsUncertaintyResponse(StrictModel):
    model: ModelInfo
    parameters: UncertaintyInputs = Field(description="The inputs, echoed.")
    units: dict[str, str]
    assumptions: list[Assumption]
    result: UncertaintyOut
    checks: list[ValidationCheck]
    notes: list[str]
    metadata: RunMetadata
