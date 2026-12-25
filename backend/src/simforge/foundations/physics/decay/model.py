"""One run of IB module P10: radioactive decay as a random process (IB Physics E.3).

Pure computation: no HTTP, no database. R independent seeded runs of N₀ nuclei stepped with
binomial survival (:mod:`core`), the expected curve and pointwise band, the mean activity over
each step, three half-life estimates and the per-run checks (plan D8,
docs/plans/TRACK_A_P10_PLAN.md). Statistical checks state their false-alarm rate.
"""

# ruff: noqa: RUF001, RUF002 (Greek letters and maths symbols are the model's notation)

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from typing import Any

import numpy as np

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.foundations.physics.decay import core
from simforge.foundations.physics.decay.schemas import (
    DecayCurves,
    DecayInputs,
    DecayOut,
    HalfLifeEstimate,
)

MODEL_INFO = ModelInfo(
    id="physics.foundations.decay",
    version="1.0.0",
    name="IB Foundations: radioactive decay",
    description="N₀ nuclei each decaying at random with half-life T½: several random runs "
    "beside the expected curve N₀·2^(−t/T½), the spread from run to run, the activity, and "
    "half-lives estimated from the random data the way IB students read them off graphs.",
)

UNITS: dict[str, str] = {
    "time": "time units (the page's example is seconds)",
    "count": "nuclei",
    "activity": "decays per time unit (becquerel when the time unit is the second)",
    "decay_constant": "per time unit",
}

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="independent_nuclei",
        statement="Every nucleus decays independently with the same constant probability per "
        "unit time; nothing (temperature, chemistry, the other nuclei) changes it. The model "
        "shows decay is random; it cannot show that it is spontaneous.",
    ),
    Assumption(
        id="single_step",
        statement="A decayed nucleus is gone: no daughter products, no decay chains, no "
        "background radiation and no detector (activity, not count rate).",
    ),
    Assumption(
        id="seeded",
        statement="Runs use a recorded seed (one PCG64 stream per run), so the same inputs give "
        "the same runs on the same NumPy version and platform.",
    ),
]

MAX_DRAWN = 20  # runs returned for drawing (plan D9)
ALPHA = 1e-6  # each statistical check's false-alarm rate (plan D8)
EXACT_REL = 1e-12  # relative rounding allowance for float formulas shown beside exact counts


@dataclass(frozen=True)
class DecayComputation:
    decay: DecayOut
    curves: DecayCurves
    checks: list[ValidationCheck]
    notes: list[str]
    summary: dict[str, Any]
    elapsed_ms: float


def survivors_check(check_id: str, total: int, trials: int, q: float) -> ValidationCheck:
    """Total survivors over all runs against its exact Binomial(trials, q) law (plan D8)."""
    from scipy.stats import binom  # slow to load, and only this needs it

    lo = float(binom.ppf(ALPHA / 2, trials, q))
    hi = float(binom.isf(ALPHA / 2, trials, q))
    where = "one half-life" if check_id == "survivors_at_half_life" else "the end"
    label = f"Total left at {where} fits Binomial(R·N₀, {q:.6g})"
    if lo <= 0 and hi >= trials:
        return ValidationCheck(
            id=check_id,
            label=label,
            value=float(total),
            threshold=None,
            passed=None,
            kind="informational",
            note=f"The exact central 1 − 10⁻⁶ interval is the whole range [0, {trials}], so this "
            "check cannot fail here and tests nothing.",
        )
    outside = max(lo - total, total - hi, 0.0)
    return ValidationCheck(
        id=check_id,
        label=label,
        value=outside,
        threshold=0.0,
        passed=lo <= total <= hi,
        kind="statistical_test",
        note=f"Statistical check: {total} left against the exact interval [{lo:.0f}, {hi:.0f}] "
        "of Binomial(R·N₀, q) (independent runs add; thinning makes N binomial at every grid "
        "time). A correct model fails it with probability at most 10⁻⁶. The value is how many "
        "nuclei the total lies outside the interval (0 inside).",
    )


def spread_check(counts_at_half_life: np.ndarray, n0: int) -> ValidationCheck:
    """Σ(Nᵢ − N₀/2)²/(N₀/4) against χ²_R (approximate; plan D8 S3)."""
    r = len(counts_at_half_life)
    dev = counts_at_half_life.astype(float) - n0 / 2
    stat = float(np.sum(dev * dev) / (n0 / 4))
    from scipy.stats import chi2

    lo = float(chi2.ppf(ALPHA / 2, r))
    hi = float(chi2.isf(ALPHA / 2, r))
    outside = max(lo - stat, stat - hi, 0.0)
    return ValidationCheck(
        id="spread_at_half_life",
        label="Spread of the runs at one half-life fits the binomial variance N₀/4",
        value=outside,
        threshold=0.0,
        passed=lo <= stat <= hi,
        kind="statistical_test",
        note=f"Statistical check (normal approximation): Σ(Nᵢ − N₀/2)²/(N₀/4) = {stat:.6g} "
        f"against the χ²_{r} quantiles [{lo:.6g}, {hi:.6g}] (known mean: R degrees of freedom). "
        "False-alarm rate about 10⁻⁶ (near the edge the exact lower tail reaches about "
        "8 × 10⁻⁷, at R = 10, N₀ = 41). Too alike fails as well as too spread out. The value "
        "is how far the statistic lies outside the interval (0 inside).",
    )


def _spread_info(reason: str) -> ValidationCheck:
    return ValidationCheck(
        id="spread_at_half_life",
        label="Spread of the runs at one half-life fits the binomial variance N₀/4",
        value=0.0,
        threshold=None,
        passed=None,
        kind="informational",
        note=f"Not tested: {reason} (the χ² form needs R ≥ 10 and N₀/4 ≥ 10).",
    )


def bookkeeping_check(n: np.ndarray, decays: np.ndarray) -> ValidationCheck:
    """Every run's per-step decays are its count drops and add up to N₀ − N_end."""
    by_step = int(np.max(np.abs(decays + np.diff(n, axis=1)))) if decays.size else 0
    total = int(np.max(np.abs(decays.sum(axis=1) - (n[:, 0] - n[:, -1])))) if n.size else 0
    err = max(by_step, total)
    return ValidationCheck(
        id="decays_add_up",
        label="Decays add up: N₀ − N_end for every run",
        value=float(err),
        threshold=0.0,
        passed=err == 0,
        kind="exact_identity",
        note="Bookkeeping (true by construction, exact integers): each step's decays are the "
        "drop in N, and they add to N₀ − N_end in every run.",
    )


def run(inputs: DecayInputs) -> DecayComputation:
    start = time.perf_counter()
    n0, t_half = inputs.n0, inputs.half_life
    h, s, r = inputs.half_lives, inputs.steps_per_half_life, inputs.runs
    n_steps = h * s
    p = core.survival_per_step(s)
    lam = math.log(2.0) / t_half
    dt = t_half / s
    factor = (1.0 - p) / (lam * dt)

    n = core.simulate(n0, h, s, r, inputs.seed)
    decays = -np.diff(n, axis=1)
    t_all = [k * dt for k in range(n_steps + 1)]
    q_all = np.array([2.0 ** (-k / s) for k in range(n_steps + 1)])
    expected_all = n0 * q_all
    mean_all = n.mean(axis=0)
    lo_all, hi_all = core.band(n0, q_all)

    idx = core.display_indices(n_steps)
    act_idx = [k for k in idx if k < n_steps]
    drawn = min(r, MAX_DRAWN)
    curves = {
        "t": [t_all[k] for k in idx],
        "expected": [float(expected_all[k]) for k in idx],
        "band_low": [float(lo_all[k]) for k in idx],
        "band_high": [float(hi_all[k]) for k in idx],
        "mean": [float(mean_all[k]) for k in idx],
        "runs": [[int(n[j, k]) for k in idx] for j in range(drawn)],
        "activity_t": [(k + 0.5) * dt for k in act_idx],
        "activity_first_run": [float(decays[0, k]) / dt for k in act_idx],
        "activity_expected": [float(expected_all[k]) * (1.0 - p) / dt for k in act_idx],
    }

    half = n0 / 2
    est_first = core.first_crossing(t_all, n[0].tolist(), half)
    est_mean = core.first_crossing(t_all, mean_all.tolist(), half)
    est_fit = core.log_fit_half_life(t_all, mean_all.tolist(), (r * expected_all).tolist())
    estimates = [
        {
            "method": "first_run",
            "value": est_first,
            "note": "Read off run 1's graph: the first time N ≤ N₀/2, interpolated between grid "
            "points (SL method; resolution Δt). Random error of either sign; joining grid "
            "points with straight lines on a curving graph tends to read it a little late, "
            "most with few steps per half-life."
            if est_first is not None
            else "Run 1 never fell to N₀/2 in this time (possible by chance with few nuclei).",
        },
        {
            "method": "mean",
            "value": est_mean,
            "note": "The same on the mean of all runs: less random noise, plus the small error "
            "of interpolating an exponential with a straight line."
            if est_mean is not None
            else "The mean never fell to N₀/2 in this time.",
        },
        {
            "method": "log_fit",
            "value": est_fit,
            "note": "AHL: the gradient of ln N against t is −λ, so T½ = ln 2/λ. Weighted least "
            "squares on ln(mean N) at the times where at least 100 nuclei are expected in total "
            "(chosen from the inputs, not the data); taking the log of a random count biases it "
            "by at most about 0.005 in ln N (about 0.5 % in N)."
            if est_fit is not None
            else (
                "Too few grid times for a straight-line fit of ln N (use more half-lives or steps)."
                if n_steps < 2
                else "Too few times with at least 100 nuclei expected in total (use more nuclei "
                "or runs) for a straight-line fit of ln N."
            ),
        },
    ]

    checks = [bookkeeping_check(n, decays)]
    checks.append(survivors_check("survivors_at_half_life", int(n[:, s].sum()), r * n0, 0.5))
    if h > 1:
        checks.append(
            survivors_check("survivors_at_end", int(n[:, -1].sum()), r * n0, float(q_all[-1]))
        )
    if r < 10:
        checks.append(_spread_info(f"only {r} run{'s' if r != 1 else ''}"))
    elif n0 / 4 < 10:
        checks.append(_spread_info(f"N₀/4 = {n0 / 4:g} is below 10"))
    else:
        checks.append(spread_check(n[:, s], n0))

    notes = [
        "The band is pointwise: at each time separately at least 95 % of runs lie inside it, "
        "so a whole run often leaves it somewhere.",
        f"Activity here is the mean over each step (decays in the step ÷ Δt). At the start of a "
        f"step it is {factor:.4g} × λN; with more steps per half-life it approaches λN (AHL).",
    ]
    if r > MAX_DRAWN:
        notes.append(f"Only the first {MAX_DRAWN} of the {r} runs are drawn; the mean uses all.")

    decay = {
        "decay_constant": lam,
        "dt": dt,
        "survival_per_step": p,
        "step_activity_factor": factor,
        "expected_at_half_life": n0 / 2,
        "mean_at_half_life": float(mean_all[s]),
        "expected_final": float(expected_all[-1]),
        "mean_final": float(mean_all[-1]),
        "first_run_final": int(n[0, -1]),
        "runs_drawn": drawn,
        "estimates": estimates,
    }
    summary = {
        "decay_constant": lam,
        "mean_at_half_life": float(mean_all[s]),
        "mean_final": float(mean_all[-1]),
        "first_run_final": int(n[0, -1]),
        "half_life_first_run": est_first,
        "half_life_mean": est_mean,
        "half_life_fit": est_fit,
    }
    return DecayComputation(
        decay=DecayOut(**{**decay, "estimates": [HalfLifeEstimate(**e) for e in estimates]}),
        curves=DecayCurves(**curves),
        checks=checks,
        notes=notes,
        summary=summary,
        elapsed_ms=(time.perf_counter() - start) * 1000.0,
    )
