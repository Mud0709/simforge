"""One run of IB module P11, part 1: propagating measurement uncertainties (IB Tool 3).

Pure computation: no HTTP, no database. The IB rule with its steps, the exact worst case over
the box of possible values, the first-order quadrature spread, a seeded Monte Carlo sample and
the per-run checks (plan D4-D8, docs/plans/TRACK_A_P11_PLAN.md). Statistical checks state their
false-alarm rate, which is approximate here.
"""

# ruff: noqa: RUF001 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from typing import Any

import numpy as np

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.foundations.physics.uncertainty import core
from simforge.foundations.physics.uncertainty.schemas import (
    SYMBOL,
    Histogram,
    UncertaintyInputs,
    UncertaintyOut,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.uncertainty",
    version="1.0.0",
    name="IB Foundations: propagating uncertainties",
    description="Two measurements a ± Δa and b ± Δb combined by +, −, ×, ÷ or a power: the IB "
    "rule step by step, the true worst case over every possible pair of values, and a random "
    "sample showing the typical spread.",
)

UNITS: dict[str, str] = {
    "a": "any unit (the page's examples name theirs)",
    "b": "any unit",
    "result": "the unit the operation gives (for example cm² for cm × cm)",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="range_reading",
        statement="a ± Δa means the true value lies between a − Δa and a + Δa. The IB rule and "
        "the worst case use only that range; the Monte Carlo sample also needs a shape for "
        "the errors (uniform or normal), which the IB does not specify.",
    ),
    Assumption(
        id="independent",
        statement="The errors in a and b are independent of each other.",
    ),
    Assumption(
        id="seeded",
        statement="The sample uses a recorded seed (one PCG64 stream), so the same inputs give "
        "the same sample on the same NumPy version and platform.",
    ),
]

Z_LIMIT = 5.0  # |z| ≤ 5: two-sided 5.7e-7 each under the normal approximation (plan D8)
ULPS = 8.0  # rounding allowance, in units of the scale's last bit (plan D8)
EPS = float(np.finfo(float).eps)


@dataclass(frozen=True)
class UncertaintyComputation:
    result: UncertaintyOut
    checks: list[ValidationCheck]
    notes: list[str]
    summary: dict[str, Any]
    elapsed_ms: float


def _scale(op: str, inputs: UncertaintyInputs, f_min: float, f_max: float) -> float:
    """Size of the numbers the arithmetic handled: never |f|, which a subtraction of nearly
    equal values drives to 0 (plan D8)."""
    size = abs(inputs.a) + abs(inputs.b) + inputs.delta_a + inputs.delta_b
    return max(size, abs(f_min), abs(f_max))


def box_check(
    shape: str, values: np.ndarray, f_min: float, f_max: float, scale: float
) -> ValidationCheck:
    label = "Every sampled value lies inside the worst-case range"
    if shape != "uniform":
        return ValidationCheck(
            id="inside_worst_case",
            label=label,
            value=float(np.mean((values < f_min) | (values > f_max))),
            threshold=None,
            passed=None,
            kind="informational",
            note="Normal errors reach beyond ± Δ (about 32 % of single values do), so the "
            "worst-case range need not hold every sample. The value is the fraction outside.",
        )
    outside = max(f_min - float(values.min()), float(values.max()) - f_max, 0.0)
    allowance = ULPS * EPS * scale
    return ValidationCheck(
        id="inside_worst_case",
        label=label,
        value=outside,
        threshold=allowance,
        passed=outside <= allowance,
        kind="exact_identity",
        note="Uniform errors stay inside a ± Δa and b ± Δb, so every f lies between the corner "
        "values (f is monotonic in each variable on the box). The value is how far the sample "
        "reaches outside, against an allowance of 8 units in the last place of the scale.",
    )


def rule_check(op: str, ib_absolute: float, deviation: float, scale: float) -> ValidationCheck:
    gap = deviation - ib_absolute
    if op in ("add", "subtract"):
        allowance = ULPS * EPS * scale
        return ValidationCheck(
            id="ib_rule_exact_for_sums",
            label="For sums and differences the IB rule is the exact worst case",
            value=abs(gap),
            threshold=allowance,
            passed=abs(gap) <= allowance,
            kind="numerical_diagnostic",
            note="(a ± Δa) ± (b ± Δb) reaches exactly Δa + Δb from the central value. The value "
            "is the difference, against 8 units in the last place of the scale.",
        )
    return ValidationCheck(
        id="ib_rule_exact_for_sums",
        label="How far the true worst case exceeds the IB rule",
        value=gap,
        threshold=None,
        passed=None,
        kind="informational",
        note="For products, quotients and powers the IB rule is first order: it leaves out "
        "terms such as Δa·Δb, so the true worst case is a little larger. The value is that gap.",
    )


def z_check(check_id: str, label: str, z: float, what: str) -> ValidationCheck:
    return ValidationCheck(
        id=check_id,
        label=label,
        value=abs(z),
        threshold=Z_LIMIT,
        passed=abs(z) <= Z_LIMIT,
        kind="statistical_test",
        note=f"Statistical check: the sample {what} against its value computed by Gauss "
        "quadrature, as a z-score (normal approximation for large M). A correct model fails "
        "it with probability about 6 × 10⁻⁷; the true rate is somewhat higher for skewed "
        "results at small M (calibrated by simulation, plan D8).",
    )


def run(inputs: UncertaintyInputs) -> UncertaintyComputation:
    started = time.perf_counter()
    op, a, da, b, db = inputs.operation, inputs.a, inputs.delta_a, inputs.b, inputs.delta_b
    n, shape, m = inputs.exponent, inputs.error_shape, inputs.samples

    value = core.central(op, a, b, n)
    rule = core.ib_rule(op, a, da, b, db, n)
    f_min, f_max = core.corners(op, a, da, b, db, n)
    deviation = max(f_max - value, value - f_min)
    sa, sb = core.sigmas(shape, da, db)
    if op == "power":
        sb = 0.0
    q_sd = core.quadrature_sd(op, a, b, n, sa, sb)
    mom = core.moments(op, a, da, b, db, n, shape)

    values = core.sample(op, a, da, b, db, n, shape, m, inputs.seed)
    mc_mean = float(values.mean())
    mc_var = float(values.var(ddof=1))
    counts, edges = np.histogram(values, bins=40)

    scale = _scale(op, inputs, f_min, f_max)
    z_mean = (mc_mean - mom.mean) / math.sqrt(mom.variance / m)
    z_var = (mc_var - mom.variance) / math.sqrt(max(mom.fourth - mom.variance**2, 0.0) / m)
    checks = [
        box_check(shape, values, f_min, f_max, scale),
        rule_check(op, rule.absolute, deviation, scale),
        z_check("sample_mean", "The sample mean fits the exact mean", z_mean, "mean"),
        z_check(
            "sample_variance", "The sample variance fits the exact variance", z_var, "variance"
        ),
    ]

    result = UncertaintyOut(
        value=value,
        fractional_a=rule.fractional_a,
        fractional_b=rule.fractional_b,
        ib_absolute=rule.absolute,
        ib_fractional=rule.fractional,
        exact_min=f_min,
        exact_max=f_max,
        exact_deviation=deviation,
        ib_gap=deviation - rule.absolute,
        sigma_a=sa,
        sigma_b=sb,
        quadrature_sd=q_sd,
        exact_mean=mom.mean,
        exact_sd=math.sqrt(mom.variance),
        mc_mean=mc_mean,
        mc_sd=math.sqrt(mc_var),
        mc_min=float(values.min()),
        mc_max=float(values.max()),
        mc_max_deviation=float(np.max(np.abs(values - value))),
        histogram=Histogram(edges=[float(e) for e in edges], counts=[int(c) for c in counts]),
    )
    notes = [
        f"{SYMBOL[op]}: the IB rule is a first-order estimate of the worst case (exact for sums "
        "and differences, slightly under it for products, quotients and powers).",
        "The quadrature spread and the Monte Carlo sample answer a different question, the "
        "typical spread, and are beyond the IB syllabus.",
    ]
    if op == "power":
        notes.append("Power uses a only: b and Δb are ignored.")
    summary: dict[str, Any] = {
        "value": value,
        "ib_absolute": rule.absolute,
        "exact_deviation": deviation,
        "quadrature_sd": q_sd,
        "mc_mean": mc_mean,
        "mc_sd": result.mc_sd,
    }
    return UncertaintyComputation(
        result=result,
        checks=checks,
        notes=notes,
        summary=summary,
        elapsed_ms=(time.perf_counter() - started) * 1000.0,
    )
