"""NK sensitivity study (roadmap 3.7, plan D2-D9): a one-at-a-time tornado and a one-parameter
sweep of one outcome, each point one evaluation of the 3.3/3.4 model.

Closed forms (plan R1-R6) are shown beside the computed values where they exist; the per-run
checks compare them with engineering bounds (generous constants, not derived).
"""

# ruff: noqa: RUF001, RUF002, RUF003 (Greek letters and minus signs are the model's notation)

from __future__ import annotations

import math
import time
from dataclasses import dataclass

from simforge.core.cancellation import stop_if_cancelled
from simforge.core.errors import ModelDomainError
from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.economy.nk3 import model as nk3
from simforge.economy.nk3 import simulation as sim
from simforge.economy.nk3.schemas import Nk3Parameters
from simforge.economy.nk3_irf import library
from simforge.economy.nk3_irf import model as irf
from simforge.economy.nk3_irf.schemas import ImpulseRequest
from simforge.economy.nk3_sens.schemas import (
    PARAMETERS,
    Extreme,
    ExtremeSummary,
    SensitivityRequest,
    SensitivitySummary,
    Sweep,
    TornadoRow,
    TornadoSide,
    parameter_bounds,
)
from simforge.numerics.sweep import (
    WorkBudget,
    WorkBudgetExceededError,
    interior_peaks,
    refine_maximum,
)

MODEL_INFO = ModelInfo(
    id="economy.nk3.sensitivity",
    version="1.0.0",
    name="Sensitivity analysis (New Keynesian model)",
    description="How one outcome of the NK model changes when each parameter moves by ±δ "
    "(a tornado chart), and along a sweep of one parameter, with unstable or undefined values "
    "shown as gaps and closed forms beside the computed values where they exist.",
)

U = 2.0**-53  # unit roundoff
WORK_LIMIT = 200_000  # simulated periods per run (plan D6)
MAXITER = 100  # Brent iterations per refinement (plan D5)
HALF_LIFE_EDGE = 1e-8  # 1 - r below this: rounding in r swamps the half-life (plan D3)
TIE = 1e-12  # relative: swings this close are tied (plan D4)

UNSTABLE = "unstable: κaφ_π must lie in (0, 2(1 − aφ_x))"
EDGE = "at the edge of the range"
GAP = "next to a gap"
KEPT = "the grid point beats the refinement"

OUTCOMES: dict[str, tuple[str, str, list[str]]] = {
    # id: (label, unit, inputs it uses)
    "spectral_radius": (
        "Spectral radius ρ(A)", "dimensionless", ["a", "kappa", "phi_pi", "phi_x"]
    ),
    "asymptotic_half_life": (
        "Asymptotic half-life", "periods", ["a", "kappa", "phi_pi", "phi_x", "preset"]
    ),
    "sacrifice_ratio": (
        "Sacrifice ratio",
        "log points of output gap times periods per percentage point of inflation",
        ["a", "kappa", "phi_pi", "phi_x", "preset", "horizon"],
    ),
    "cumulative_output": (
        "Cumulative output gap Σx",
        "log points times periods",
        ["a", "kappa", "phi_pi", "phi_x", "preset", "horizon"],
    ),
    "cumulative_unemployment": (
        "Cumulative unemployment gap Σũ",
        "percentage points times periods",
        ["a", "kappa", "phi_pi", "phi_x", "beta", "preset", "horizon"],
    ),
    "inflation_long_run": (
        "Long-run inflation gap π̃_∞",
        "percentage points per period",
        ["a", "phi_pi", "preset"],
    ),
}  # fmt: skip

CLOSED_FORMS: dict[str, str] = {
    "spectral_radius": "ρ(A) = |T|/2 + √(T²/4 + aφ_x), T = 1 − a(κφ_π + φ_x)",
    "asymptotic_half_life": "ln 2/(−ln r), r = max(ρ(A), ρ_shock)",
    "sacrifice_ratio": "SR = 1/κ (no cost-push after the inflation peak)",
    "inflation_long_run": "π̃_∞ = 1/(aφ_π) (demand, fiscal), −1/φ_π (monetary)",
}


def closed_form(request: SensitivityRequest) -> str | None:
    """The closed form shown beside the values; none for SR after a persistent cost-push."""
    if request.outcome == "sacrifice_ratio" and request.preset == "cost_push.persistent":
        return None
    return CLOSED_FORMS.get(request.outcome)


ASSUMPTIONS: list[Assumption] = [
    *irf.ASSUMPTIONS,
    Assumption(
        id="one_at_a_time",
        statement="Each tornado bar moves one parameter with the others at the base, so "
        "interactions are invisible. After a demand, fiscal or monetary shock, κ and φ_π enter "
        "the output gap and ρ(A) only through c = κaφ_π, so their bars tie for those outcomes; "
        "a cost-push shock breaks the tie.",
    ),
    Assumption(
        id="sweep_grid",
        statement="The sweep evaluates an even grid; extremes between grid points are found by "
        "Brent's method only next to defined neighbours, and never across a gap.",
    ),
]

METHOD_NOTE = (
    "Each point is one run of the Impulse responses page's study (or, for ρ(A), the model's "
    "eigenvalues) after the NK model page's exact stability test; unstable or undefined "
    "points are gaps with their reason. The tornado moves each parameter to (1 − δ) and (1 + "
    "δ) times its base, clamped to its bounds. The sweep's lowest and highest values are "
    "refined with Brent's bounded method (SciPy, at most 100 iterations) on the neighbouring "
    "grid interval."
)


@dataclass(frozen=True)
class Point:
    value: float | None
    reason: str | None
    exact: float | None = None  # the closed form, where the outcome has one
    gap: float | None = None  # SN-C1: |computed - closed form| and its bound
    bound: float | None = None


@dataclass
class SensitivityComputation:
    base_value: float | None
    base_reason: str | None
    tornado: list[TornadoRow]
    sweep: Sweep
    minimum: Extreme
    maximum: Extreme
    interior_peaks: int
    summary: SensitivitySummary
    checks: list[ValidationCheck]
    elapsed_ms: float


def work_cost(request: SensitivityRequest) -> int:
    """Plan D6: (n + 12)·H' + 2·MAXITER·H' simulated periods, H' = 1 for ρ(A)."""
    h = 1 if request.outcome == "spectral_radius" else request.horizon
    return (request.n_points + 12) * h + 2 * MAXITER * h


def _r1(p: Nk3Parameters) -> tuple[float, float]:
    """(ρ(A) by R1, its SN-C1 bound 16u(1 + |T| + aφ_x)), from the parameters directly."""
    t = 1.0 - p.a * (p.kappa * p.phi_pi + p.phi_x)
    q = p.a * p.phi_x
    return abs(t) / 2.0 + math.sqrt(t * t / 4.0 + q), 16.0 * U * (1.0 + abs(t) + q)


def evaluate(p: Nk3Parameters, request: SensitivityRequest) -> Point:
    """The outcome at parameters p (plan D2, D3)."""
    e = nk3.to_economy(p)
    if not sim.is_stable_exact(e):
        return Point(None, UNSTABLE)
    outcome = request.outcome
    radius = max(abs(v) for v in sim.eigenvalues(e))
    if outcome == "spectral_radius":
        rho, bound = _r1(p)
        return Point(radius, None, rho, abs(radius - rho), bound)
    comp = irf.run(
        ImpulseRequest(
            parameters=p,
            preset=request.preset,
            persistence=request.persistence,
            horizon=request.horizon,
            save_experiment=False,
        )
    )
    s = comp.summary
    cost_push = request.preset.startswith("cost_push.")
    if outcome == "asymptotic_half_life":
        rho_s = library.persistence_of(request.preset, request.persistence)
        r_exact, bound = _r1(p)
        r = radius if rho_s == 1.0 else max(radius, rho_s)
        rx = r_exact if rho_s == 1.0 else max(r_exact, rho_s)
        exact = math.log(2.0) / -math.log(rx) if 0.0 < rx < 1.0 else None
        if r == 0.0:
            return Point(None, "r = 0: the response is gone after one period, so no half-life")
        if 1.0 - r < HALF_LIFE_EDGE:
            return Point(None, "too close to the stability boundary to measure (1 − r < 1e-8)")
        return Point(s.asymptotic_half_life, None, exact, abs(radius - r_exact), bound)
    if outcome == "sacrifice_ratio":
        exact = 1.0 / p.kappa if request.preset != "cost_push.persistent" else None
        if s.sacrifice_ratio is None:
            return Point(None, s.sacrifice_ratio_reason, None)
        return Point(s.sacrifice_ratio, None, exact)
    if outcome == "inflation_long_run":
        y = s.inflation_gap.steady_state
        exact = (
            -1.0 / p.phi_pi if request.preset.startswith("monetary.") else 1.0 / (p.a * p.phi_pi)
        )
        return Point(y, None, exact)
    # Cumulative outcomes: R6, Σx = π̃_{H−1}/κ with no cost-push (an identity of the run).
    x = comp.irf.output_gap
    pi_end = float(comp.irf.inflation_gap[-1])
    abs_x = math.fsum(abs(float(v)) for v in x)
    if outcome == "cumulative_output":
        value, scale = s.output_gap.cumulative, 1.0
    else:
        value, scale = s.unemployment_gap.cumulative, -1.0 / p.beta
    if cost_push:
        return Point(value, None)
    identity = scale * pi_end / p.kappa
    bound = 8.0 * request.horizon * U * (abs_x + abs(pi_end) / p.kappa) * abs(scale)
    return Point(value, None, None, abs(value - identity), bound)


def _with(p: Nk3Parameters, name: str, value: float) -> Nk3Parameters:
    return p.model_copy(update={name: value})


def _tornado(
    request: SensitivityRequest, base_value: float | None
) -> tuple[list[TornadoRow], list[Point]]:
    base = request.parameters
    d = request.delta
    # Differences below TIE times this scale are rounding, not sensitivity (plan D4).
    scale = abs(base_value) if base_value is not None else 0.0
    rows: list[TornadoRow] = []
    points: list[Point] = []
    for name in PARAMETERS:
        stop_if_cancelled()
        b = getattr(base, name)
        lo_bound, hi_bound = parameter_bounds(name)
        lo_raw, hi_raw = b * (1.0 - d), b * (1.0 + d)
        lo_v, hi_v = min(max(lo_raw, lo_bound), hi_bound), min(max(hi_raw, lo_bound), hi_bound)
        lo_pt, hi_pt = (
            evaluate(_with(base, name, lo_v), request),
            evaluate(_with(base, name, hi_v), request),
        )
        points += [lo_pt, hi_pt]
        swing = (
            abs(hi_pt.value - lo_pt.value)
            if lo_pt.value is not None and hi_pt.value is not None
            else None
        )
        note = None
        if swing is None:
            note = "leaves the stable or defined region within ±δ"
        elif b == 0.0:
            note = "base value 0: a relative change moves nothing"
        elif (
            base_value is not None
            and not _tied(lo_pt.value, base_value, scale)  # type: ignore[arg-type]
            and not _tied(hi_pt.value, base_value, scale)  # type: ignore[arg-type]
            and (lo_pt.value > base_value) == (hi_pt.value > base_value)  # type: ignore[operator]
        ):
            note = "the outcome turns between them: the swing understates the change"
        rows.append(
            TornadoRow(
                parameter=name,
                base_parameter_value=b,
                low_parameter_value=lo_v,
                high_parameter_value=hi_v,
                low_clamped=lo_v != lo_raw,
                high_clamped=hi_v != hi_raw,
                low=lo_pt.value,
                high=hi_pt.value,
                low_reason=lo_pt.reason,
                high_reason=hi_pt.reason,
                swing=swing,
                rank=0,
                tied=False,
                note=note,
            )
        )
    return _ranked(rows, scale), points


def _tied(a: float, b: float, scale: float) -> bool:
    """Equal to TIE relative, with an absolute floor TIE·scale so rounding-level values near 0
    (e.g. R2's zero swings) count as equal."""
    return abs(a - b) <= TIE * max(abs(a), abs(b), scale)


def _ranked(rows: list[TornadoRow], scale: float) -> list[TornadoRow]:
    """Plan D4: rows with a null side first, then by swing (largest first); tied swings keep
    the fixed parameter order. Ties are grouped by chaining neighbours in sorted order (the
    transitive closure of `_tied`), so the order never depends on the input order."""
    index = {p: i for i, p in enumerate(PARAMETERS)}
    defined = sorted((r for r in rows if r.swing is not None), key=lambda r: -r.swing)  # type: ignore[operator]
    group: dict[str, int] = {}
    size: dict[int, int] = {}
    g = -1
    prev: float | None = None
    for r in defined:
        assert r.swing is not None
        if prev is None or not _tied(prev, r.swing, scale):
            g += 1
        group[r.parameter] = g
        size[g] = size.get(g, 0) + 1
        prev = r.swing
    order = sorted(
        rows,
        key=lambda r: (r.swing is not None, group.get(r.parameter, -1), index[r.parameter]),
    )
    return [
        r.model_copy(
            update={
                "rank": i + 1,
                "tied": r.parameter in group and size[group[r.parameter]] > 1,
            }
        )
        for i, r in enumerate(order)
    ]


def _grid(request: SensitivityRequest) -> list[float]:
    n, lo, hi = request.n_points, request.lower, request.upper
    grid = [lo + i * (hi - lo) / (n - 1) for i in range(n)]
    grid[-1] = hi
    return grid


def _extreme(
    request: SensitivityRequest, grid: list[float], values: list[float | None], sign: float
) -> Extreme:
    """The lowest (sign −1) or highest (sign +1) defined grid value, refined on its neighbour
    interval when it is interior with defined neighbours (plan D5)."""
    defined = [i for i, v in enumerate(values) if v is not None]
    if not defined:
        return Extreme(
            at=None, value=None, grid_index=None, refined=False, reason="no defined point"
        )
    i = max(defined, key=lambda j: (sign * values[j], -j))  # type: ignore[operator]
    v = values[i]
    assert v is not None
    if i == 0 or i == len(grid) - 1:
        return Extreme(at=grid[i], value=v, grid_index=i, refined=False, reason=EDGE)
    if values[i - 1] is None or values[i + 1] is None:
        return Extreme(at=grid[i], value=v, grid_index=i, refined=False, reason=GAP)
    name = request.sweep_parameter

    def objective(z: float) -> float:
        y = evaluate(_with(request.parameters, name, z), request).value
        return -math.inf if y is None else sign * y

    sub = grid[i - 1 : i + 2]
    vals = [sign * values[j] for j in (i - 1, i, i + 1)]  # type: ignore[operator]
    xatol = 1e-6 * (request.upper - request.lower)
    at, f, _ = refine_maximum(objective, sub, vals, xatol, maxiter=MAXITER)
    if at == grid[i]:
        return Extreme(at=at, value=v, grid_index=i, refined=False, reason=KEPT)
    return Extreme(at=at, value=sign * f, grid_index=i, refined=True, reason=None)


def _peaks(values: list[float | None]) -> int:
    """Interior local extremes (peaks and troughs) on each run of consecutive defined points."""
    total = 0
    run_: list[float] = []
    for v in [*values, None]:
        if v is None:
            if len(run_) >= 3:
                total += interior_peaks(run_) + interior_peaks([-y for y in run_])
            run_ = []
        else:
            run_.append(v)
    return total


def _checks(
    request: SensitivityRequest,
    points: list[Point],
    grid: list[float],
    values: list[float | None],
    minimum: Extreme,
    maximum: Extreme,
    base_value: float | None,
    again: float | None,
) -> list[ValidationCheck]:
    checked = [p for p in points if p.gap is not None and p.bound is not None]
    if checked:
        ratio = max(p.gap / p.bound for p in checked)  # type: ignore[operator]
        c1 = ValidationCheck(
            id="SN-C1",
            label="Computed values agree with the closed form",
            value=ratio,
            threshold=1.0,
            passed=ratio <= 1.0,
            kind="numerical_diagnostic",
            note="Largest |computed − closed form| over its engineering rounding bound, at every "
            "defined point of the base, the tornado and the sweep (R1 for ρ(A); R6, "
            "Σx = π̃_{H−1}/κ, for the cumulative outcomes). Pass at or below 1.",
        )
    else:
        c1 = ValidationCheck(
            id="SN-C1",
            label="Computed values agree with the closed form",
            value=0.0,
            threshold=None,
            passed=None,
            kind="informational",
            note="This check is not applicable: this outcome has no closed form checked per "
            "run (the sacrifice ratio and π̃_∞ are checked in the tests).",
        )
    bad = 0
    for ex, sign in ((minimum, -1.0), (maximum, 1.0)):
        if ex.refined and ex.grid_index is not None:
            i = ex.grid_index
            g = values[i]
            inside = ex.at is not None and grid[i - 1] <= ex.at <= grid[i + 1]
            better = ex.value is not None and g is not None and sign * ex.value >= sign * g
            bad += 0 if inside and better else 1
    c2 = ValidationCheck(
        id="SN-C2",
        label="Refined extremes are inside their interval and no worse than the grid",
        value=float(bad),
        threshold=0.0,
        passed=bad == 0,
        kind="numerical_diagnostic",
        note="Count of refined extremes outside their neighbour interval or worse than their "
        "grid point (Brent's bounded method on the grid interval).",
    )
    same = base_value == again
    c3 = ValidationCheck(
        id="SN-C3",
        label="The base value equals a separate run of the base",
        value=0.0
        if same
        else (math.inf if base_value is None or again is None else abs(base_value - again)),
        threshold=0.0,
        passed=same,
        kind="exact_identity",
        note="The tornado's base value against a separate evaluation of the base parameters "
        "(an orchestration identity, compared exactly).",
    )
    return [c1, c2, c3]


def run(request: SensitivityRequest) -> SensitivityComputation:
    start = time.perf_counter()
    try:
        WorkBudget(WORK_LIMIT).charge(work_cost(request))
    except WorkBudgetExceededError as err:
        raise ModelDomainError(
            f"this study would simulate {err.total} periods, above the limit of {err.limit}: "
            "lower the number of points or the horizon"
        ) from err
    nk3._refuse_unstable(nk3.to_economy(request.parameters))
    base = evaluate(request.parameters, request)
    tornado, t_points = _tornado(request, base.value)
    grid = _grid(request)
    s_points = [
        evaluate(_with(request.parameters, request.sweep_parameter, z), request) for z in grid
    ]
    values = [p.value for p in s_points]
    minimum = _extreme(request, grid, values, -1.0)
    maximum = _extreme(request, grid, values, 1.0)
    peaks = _peaks(values)
    again = evaluate(request.parameters, request).value
    checks = _checks(
        request, [base, *t_points, *s_points], grid, values, minimum, maximum, base.value, again
    )
    by_name = {r.parameter: r for r in tornado}
    summary = SensitivitySummary(
        base_value=base.value,
        tornado={
            n: TornadoSide(low=by_name[n].low, high=by_name[n].high, swing=by_name[n].swing)
            for n in PARAMETERS
        },
        minimum=ExtremeSummary(at=minimum.at, value=minimum.value),
        maximum=ExtremeSummary(at=maximum.at, value=maximum.value),
        undefined_points=sum(v is None for v in values),
        interior_peaks=peaks,
    )
    has_exact = closed_form(request) is not None
    sweep = Sweep(
        values=grid,
        outcome=values,
        reasons=[p.reason for p in s_points],
        exact=[p.exact for p in s_points] if has_exact else None,
    )
    return SensitivityComputation(
        base_value=base.value,
        base_reason=base.reason,
        tornado=tornado,
        sweep=sweep,
        minimum=minimum,
        maximum=maximum,
        interior_peaks=peaks,
        summary=summary,
        checks=checks,
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )
