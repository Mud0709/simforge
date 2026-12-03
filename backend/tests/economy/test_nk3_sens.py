"""Sensitivity of the NK model: tornado, one-parameter sweep, extremes, checks (roadmap 3.7,
slice 1; plan docs/plans/ROADMAP_3_7_PLAN.md, D2-D6, D9, R1-R6).

Every expected number is independent of the code under test:

* **Closed forms** (plan R1-R6), evaluated in ``Decimal`` at 50 digits or in ``Fraction``:
  R1 rho(A) = |T|/2 + sqrt(T^2/4 + a phi_x), T = 1 - a (kappa phi_pi + phi_x), cross-checked
  here against 3.3's eigenvalue route (``decimal_eigenvalues``); R3 pi_inf = 1/(a phi_pi) or
  -1/phi_pi, checked against the ``Fraction``-iterated inflation path converging; R5
  ln 2 / (-ln max(rho(A), rho_shock)); R6 sum x_j = pi_(H-1)/kappa (no cost-push).
* **Fraction iteration** of the 3.3 structural equations x_t = -a r_(t-1) + d_t,
  pi_t = pi_(t-1) + kappa x_t + s_t, r_t = phi_pi pi_t + phi_x x_t + m_t, u = -x/beta
  (``tests/economy/test_nk3.py``), with 3.4's unit library shocks: cumulative outputs, R4, the
  sacrifice ratio and its null decision (``sr_reference`` of ``test_nk3_irf.py``).
* **Exact decisions**: stability 0 < kappa a phi_pi < 2 (1 - a phi_x) in rationals of the
  floats actually used; the grid lower + i (upper - lower)/(n - 1) and p (1 +- delta) in
  ``Fraction``, then clamped to the schema bounds written here.
* **Invariants of the reported numbers** (ordering, ties, summary, extremes) recomputed here
  from the plan's rules, and **mutants** that the references must reject.

Tolerances are the rounding bounds already justified in 3.3 and 3.4's tests (``eigen_tol``,
``asymptotic_tol``, ``irf_bounds``, ``sr_reference``, ``steady_tols``) plus the extra
roundings named at each use. References are evaluated at the float parameter value the run
reports (that value is itself checked against its exact definition), never at the code's
outcome.

Interface the builder must implement (``simforge.economy.nk3_sens.model``):

* ``MODEL_INFO`` (id ``economy.nk3.sensitivity``, version ``1.0.0``); ``WORK_LIMIT = 200_000``;
  ``MAXITER = 100``; ``work_cost(request) -> int`` = (n_points + 12) H' + 2 MAXITER H', H' = 1
  for ``spectral_radius`` and the horizon otherwise.
* ``run(request) -> SensitivityComputation`` with ``base_value``, ``base_reason``, ``tornado``
  (``TornadoRow`` list in display order), ``sweep`` (``Sweep``), ``minimum``, ``maximum``
  (``Extreme``), ``interior_peaks``, ``summary`` (``SensitivitySummary``), ``checks`` (ids
  SN-C1, SN-C2, SN-C3), ``elapsed_ms``. ``ModelDomainError`` for an unstable base (3.3's
  message) and, before any work, for ``work_cost > WORK_LIMIT`` (read at call time).
* Reasons: unstable points start with "unstable"; a half-life with 1 - r < 1e-8 is null with
  "too close to the stability boundary to measure"; extremes kept on the grid say "at the
  edge of the range" or "next to a gap". A check that does not apply has ``passed`` not False
  and "not applicable" in its note.
* SN-C3's separate 3.4 run is ``simforge.economy.nk3_irf.model.run`` called through the module
  attribute (so a planted mismatch can be injected); ``interior_peaks`` counts strict interior
  maxima and minima on each run of consecutive defined points.
"""

from __future__ import annotations

import dataclasses
import itertools
import math
from collections.abc import Callable, Sequence
from decimal import Decimal, localcontext
from fractions import Fraction
from types import SimpleNamespace
from typing import Any, NamedTuple

import pytest

from simforge.core.errors import ModelDomainError
from simforge.economy.nk3 import simulation as sim
from simforge.economy.nk3.schemas import Nk3Parameters
from simforge.economy.nk3_irf import model as irf_model
from simforge.economy.nk3_irf import study as irf_study
from simforge.economy.nk3_sens import model
from simforge.economy.nk3_sens.schemas import SensitivityRequest
from tests.economy.test_nk3 import Params, U, decimal_eigenvalues, eigen_tol, exact_params, gamma
from tests.economy.test_nk3_irf import (
    asymptotic_tol,
    decimal_half_life,
    exact_irf,
    irf_bounds,
    kind_of,
    rho_of,
    sr_reference,
    steady_tols,
)

NAMES = ("a", "kappa", "phi_pi", "phi_x", "beta")  # D4's fixed order
# Nk3Parameters' bounds (3.3 schema), written here rather than read from the code.
BOUNDS = {"a": (0.01, 5.0), "kappa": (0.01, 5.0), "phi_pi": (0.01, 5.0)}
BOUNDS |= {"phi_x": (0.0, 5.0), "beta": (0.5, 10.0)}
# Asymmetric, non-unit base (plan "Tolerances"): swaps of phi_pi and phi_x, a dropped from T,
# u = -x and low/high swapped all change the numbers visibly.
P0 = {"a": 0.8, "kappa": 0.3, "phi_pi": 1.2, "phi_x": 0.15, "beta": 2.5}
DEF = {"a": 1.0, "kappa": 0.5, "phi_pi": 0.5, "phi_x": 0.5, "beta": 2.0}  # 3.3's defaults
SQRT_EPS = math.sqrt(2.0**-52)
EDGE = "at the edge of the range"
GAP = "next to a gap"
CUTOFF = "too close to the stability boundary to measure"
NA = "not applicable"
Point = dict[str, float]


class Case(NamedTuple):
    outcome: str
    preset: str
    persistence: float | None
    horizon: int


def make(base: Point = P0, **kw: Any) -> SensitivityRequest:
    return SensitivityRequest(parameters=Nk3Parameters(**base), save_experiment=False, **kw)


def case_of(r: SensitivityRequest) -> Case:
    return Case(r.outcome, r.preset, r.persistence, r.horizon)


def params_of(d: Point) -> Params:
    return (d["a"], d["kappa"], d["phi_pi"], d["phi_x"])


def moved(d: Point, name: str, value: float) -> Point:
    return {**d, name: value}


def base_of(r: SensitivityRequest) -> Point:
    return {n: float(getattr(r.parameters, n)) for n in NAMES}


def stable(d: Point) -> bool:
    """3.3 R2, decided in rationals of the floats actually used."""
    a, kappa, phi_pi, phi_x = exact_params(params_of(d))
    return 0 < kappa * a * phi_pi < 2 * (1 - a * phi_x)


def dec(v: Fraction) -> Decimal:
    return Decimal(v.numerator) / Decimal(v.denominator)


def r1(d: Point) -> Decimal:
    """Plan R1 at 50 digits: |T|/2 + sqrt(T^2/4 + a phi_x), T = 1 - a (kappa phi_pi + phi_x)."""
    a, kappa, phi_pi, phi_x = exact_params(params_of(d))
    t_ = 1 - a * (kappa * phi_pi + phi_x)
    with localcontext() as ctx:
        ctx.prec = 50
        t, g = dec(t_), dec(a * phi_x)
        return abs(t) / 2 + (t * t / 4 + g).sqrt()


# --- The reference outcome at one parameter point -------------------------------------------


class Ref(NamedTuple):
    value: Any  # Decimal or Fraction; None when the point is null
    tol: float  # absolute
    kind: str | None  # why null: "unstable", "cutoff" or "undefined"


def half_life_ref(case: Case, d: Point) -> Ref:
    """R5: r = max(rho(A), rho_shock) (rho(A) for a permanent shock, as 3.4); null at r = 0 and
    when 1 - r < 1e-8 (D3). The cut-off is decided only with a margin: 1 - r must sit more than
    4 eigen_tol + 1e-16 away from 1e-8, so float rounding of r cannot move the decision."""
    rad = r1(d)
    rho = Decimal(rho_of(case.preset, case.persistence))
    r = rad if rho == 1 else max(rad, rho)
    r_tol = 0.0 if (r == rho and rho != 1) else eigen_tol(params_of(d))  # rho is an exact input
    if r == 0:
        return Ref(None, 0.0, "undefined")
    assert abs(float(1 - r) - 1e-8) > 4 * r_tol + 1e-16, ("cut-off undecidable here", d)
    if 1 - r < Decimal("1e-8"):
        return Ref(None, 0.0, "cutoff")
    value = decimal_half_life(r)
    return Ref(value, asymptotic_tol(float(value), float(r), r_tol), None)


def cumulative_ref(case: Case, d: Point, series: str) -> Ref:
    """Sum over lags 0..H-1 of the Fraction IRF. Tolerance: the per-lag float bounds of 3.4
    (``irf_bounds``, already twice 3.3's first-order E^x, E^u) summed, plus the float sum's own
    rounding, gamma_(H-1) sum |y|, taken at 2 gamma_H (twice, covering |y_hat| vs |y|)."""
    p = params_of(d)
    y = exact_irf(p, case.preset, case.persistence, case.horizon, d["beta"])[series]
    b = irf_bounds(p, case.preset, case.persistence, case.horizon, d["beta"])[series]
    mag = sum(abs(float(v)) for v in y)
    return Ref(sum(y, Fraction(0)), float(sum(b)) + 2 * gamma(case.horizon) * mag, None)


def reference(case: Case, d: Point) -> Ref:
    if not stable(d):
        return Ref(None, 0.0, "unstable")
    o, p = case.outcome, params_of(d)
    if o == "spectral_radius":
        return Ref(r1(d), eigen_tol(p), None)  # 3.3's proved bound on the eigenvalues
    if o == "asymptotic_half_life":
        return half_life_ref(case, d)
    if o == "cumulative_output":
        return cumulative_ref(case, d, "output_gap")
    if o == "cumulative_unemployment":
        return cumulative_ref(case, d, "unemployment_gap")
    if o == "sacrifice_ratio":
        sr, tol, p_margin, q_margin = sr_reference(p, case.preset, case.persistence, case.horizon)
        if sr.value is None:
            return Ref(None, 0.0, "undefined")
        # Precondition: the peak and trough lags beat every rival by more than their bounds,
        # so the float run picks the same window (3.4's rule); a failure is a finding.
        assert p_margin > 0, ("SR window not decidable", d)
        assert q_margin > 0, ("SR window not decidable", d)
        return Ref(sr.value, tol, None)
    assert o == "inflation_long_run"
    a, _, phi_pi, _ = exact_params(p)
    value = -1 / phi_pi if kind_of(case.preset) == "monetary" else 1 / (a * phi_pi)  # R3
    return Ref(value, steady_tols(p, case.preset)[0], None)  # 3.3's bound, at twice


def distance(got: float, ref: Any) -> float:
    return float(abs(Fraction(got) - Fraction(ref)))


def point_failures(case: Case, d: Point, value: float | None, reason: str | None) -> list[Any]:
    ref = reference(case, d)
    out: list[Any] = []
    if ref.value is None:
        if value is not None:
            out.append(("should be null", d, value, ref.kind))
        if not (isinstance(reason, str) and reason.strip()):
            out.append(("null without a reason", d))
        elif ref.kind == "unstable" and not reason.startswith("unstable"):
            out.append(("unstable reason", d, reason))
        elif ref.kind == "cutoff" and CUTOFF not in reason:
            out.append(("cut-off reason", d, reason))
    elif value is None:
        out.append(("should be defined", d, reason))
    elif distance(value, ref.value) > ref.tol:
        out.append(("value", d, value, float(ref.value), ref.tol))
    return out


# --- Parameter values: the grid and the tornado's moved values ------------------------------


def grid_failures(r: SensitivityRequest, values: Sequence[float]) -> list[Any]:
    """D5's points lower + i (upper - lower)/(n - 1), exact in Fraction. A float evaluation
    rounds the difference, the division (or product) and the sum: at most ~3u of
    max(|lower|, |upper|); 8u admits np.linspace's different association."""
    n, lo, up = r.n_points, Fraction(r.lower), Fraction(r.upper)
    tol = 8 * U * max(abs(r.lower), abs(r.upper))
    out: list[Any] = []
    if len(values) != n:
        return [("length", len(values), n)]
    for i, v in enumerate(values):
        if float(abs(Fraction(v) - (lo + i * (up - lo) / (n - 1)))) > tol:
            out.append(("grid value", i, v))
    if values[0] != r.lower:
        out.append(("first point is not lower", values[0]))
    if not all(r.lower <= v <= r.upper for v in values):
        out.append(("grid leaves [lower, upper]", values))
    if not all(x < y for x, y in itertools.pairwise(values)):
        out.append(("grid not increasing", values))
    return out


def moved_value(name: str, p: float, delta: float, sign: int) -> tuple[Fraction, bool]:
    """p (1 + sign delta) exactly, clamped to the bounds; precondition: not within 4u of one."""
    exact = Fraction(p) * (1 + sign * Fraction(delta))
    lo, hi = (Fraction(b) for b in BOUNDS[name])
    for b in (lo, hi):
        assert exact == b or abs(exact - b) > 4 * U * abs(b), ("too close to a bound", name)
    return min(max(exact, lo), hi), not lo <= exact <= hi


def row_failures(case: Case, base: Point, delta: float, row: Any) -> list[Any]:
    """One tornado row against D4: moved values (two roundings, 1 - delta and the product, so
    4u relative at twice), clamping, both sides' outcomes, and the swing."""
    name, p = row.parameter, base[row.parameter]
    out: list[Any] = []
    if row.base_parameter_value != p:
        out.append(("base parameter", name))
    refs = {}
    for side, sign in (("low", -1), ("high", 1)):
        exact, clamped = moved_value(name, p, delta, sign)
        pv = getattr(row, f"{side}_parameter_value")
        if getattr(row, f"{side}_clamped") is not clamped:
            out.append(("clamped flag", name, side))
        if clamped and pv != float(exact):
            out.append(("clamped value is not the bound", name, side, pv))
        if float(abs(Fraction(pv) - exact)) > 4 * U * float(abs(exact)):
            out.append(("moved value", name, side, pv))
        d = moved(base, name, pv)
        refs[side] = reference(case, d)
        value, reason = getattr(row, side), getattr(row, f"{side}_reason")
        out += [(side, name, *f) for f in point_failures(case, d, value, reason)]
    lo_ref, hi_ref = refs["low"], refs["high"]
    if row.low is None or row.high is None:
        if row.swing is not None:
            out.append(("swing of a null side", name))
    elif row.swing is None or abs(row.swing - abs(row.high - row.low)) > U * abs(row.swing):
        out.append(("swing is not |high - low| (one rounding)", name, row.swing))
    elif lo_ref.value is not None and hi_ref.value is not None:
        exact_swing = abs(Fraction(hi_ref.value) - Fraction(lo_ref.value))
        if distance(row.swing, exact_swing) > lo_ref.tol + hi_ref.tol + U * row.swing:
            out.append(("swing against the references", name, row.swing))
    return out


# --- Ordering, ties, summary, extremes (invariants recomputed from the plan's rules) --------


def rel_gap(x: float, y: float) -> float:
    big = max(abs(x), abs(y))
    return 0.0 if big == 0.0 else abs(x - y) / big


def order_failures(rows: Sequence[Any], scale: float = 0.0) -> list[Any]:
    """D4: ranks 1..5 in list order; null-side rows first; then swing, largest first; swings
    within 1e-12 relative (with an absolute floor of 1e-12 times the base value, ``scale``, so
    rounding-level swings near 0 count as equal) are tied and keep the fixed order. Ties are
    asserted only away from the threshold (<= 1e-13 or >= 1e-11 relative), so the exact form of
    the rule cannot flip a verdict."""
    out: list[Any] = []
    if [r.rank for r in rows] != list(range(1, len(rows) + 1)):
        out.append(("ranks", [r.rank for r in rows]))
    if sorted(r.parameter for r in rows) != sorted(NAMES):
        out.append(("rows", [r.parameter for r in rows]))
    nulls = [r.swing is None for r in rows]
    if nulls != sorted(nulls, reverse=True):
        out.append(("null rows not first", [r.parameter for r in rows]))
    swings = [r.swing for r in rows if r.swing is not None]
    defined = [r for r in rows if r.swing is not None]

    def rel_gap(x: float, y: float) -> float:
        big = max(abs(x), abs(y), scale)
        return 0.0 if big == 0.0 else abs(x - y) / big

    for x, y in itertools.pairwise(defined):
        if y.swing - x.swing > 1e-12 * max(abs(x.swing), abs(y.swing), scale):
            out.append(("not largest first", x.parameter, y.parameter))
        if rel_gap(x.swing, y.swing) <= 1e-13 and NAMES.index(x.parameter) > NAMES.index(
            y.parameter
        ):
            out.append(("tie breaks the fixed order", x.parameter, y.parameter))
    for r in defined:
        gaps = [rel_gap(r.swing, s) for s in swings]
        gaps.remove(0.0)  # its own swing
        if gaps and min(gaps) <= 1e-13 and r.tied is not True:
            out.append(("should be tied", r.parameter))
        if (not gaps or min(gaps) >= 1e-11) and r.tied is not False:
            out.append(("should not be tied", r.parameter))
    return out


def ref_peaks(values: Sequence[float | None]) -> int:
    """Strict interior maxima and minima summed over each run of consecutive defined points
    (D5: "interior local extremes")."""
    total, run = 0, []
    for v in [*values, None]:
        if v is None:
            total += sum(
                1
                for j in range(1, len(run) - 1)
                if run[j - 1] < run[j] > run[j + 1] or run[j - 1] > run[j] < run[j + 1]
            )
            run = []
        else:
            run.append(v)
    return total


def summary_failures(comp: Any) -> list[Any]:
    s, out = comp.summary, []
    if s.base_value != comp.base_value:
        out.append("base_value")
    if list(s.tornado) != list(NAMES):
        out.append(("tornado keys", list(s.tornado)))
    for row in comp.tornado:
        side = s.tornado.get(row.parameter)
        if side is None or (side.low, side.high, side.swing) != (row.low, row.high, row.swing):
            out.append(("tornado", row.parameter))
    for name in ("minimum", "maximum"):
        e, es = getattr(comp, name), getattr(s, name)
        if (es.at, es.value) != (e.at, e.value):
            out.append(name)
    if s.undefined_points != sum(v is None for v in comp.sweep.outcome):
        out.append("undefined_points")
    peaks = ref_peaks(comp.sweep.outcome)
    if (s.interior_peaks, comp.interior_peaks) != (peaks, peaks):
        out.append(("interior_peaks", s.interior_peaks, comp.interior_peaks, peaks))
    return out


def extreme_failures(case: Case, r: SensitivityRequest, comp: Any) -> list[Any]:
    """D5: grid extreme of the defined values; refined only when interior with both neighbours
    defined (then inside the neighbour interval and no worse, SN-C2's rule), else kept with
    its reason. A refined value must be the outcome at its own ``at`` (reference there)."""
    xs, ys = comp.sweep.values, comp.sweep.outcome
    defined = [(i, y) for i, y in enumerate(ys) if y is not None]
    base = base_of(r)
    out: list[Any] = []
    for name, pick, sign in (("minimum", min, 1), ("maximum", max, -1)):
        e = getattr(comp, name)
        if not defined:
            if (e.at, e.value, e.grid_index, e.refined) != (None, None, None, False):
                out.append((name, "should be empty"))
            continue
        best = pick(y for _, y in defined)
        i = e.grid_index
        if i is None or ys[i] != best:
            out.append((name, "grid index", i))
            continue
        eligible = 0 < i < len(ys) - 1 and ys[i - 1] is not None and ys[i + 1] is not None
        if not eligible:
            if e.refined or e.at != xs[i] or e.value != ys[i]:
                out.append((name, "kept grid point", e))
            at_edge = i in (0, len(ys) - 1)
            gap = (i > 0 and ys[i - 1] is None) or (i < len(ys) - 1 and ys[i + 1] is None)
            allowed = {EDGE, GAP} if at_edge and gap else {EDGE} if at_edge else {GAP}
            if e.reason not in allowed:
                out.append((name, "reason", e.reason, allowed))
            continue
        if not xs[i - 1] <= e.at <= xs[i + 1]:
            out.append((name, "outside the neighbour interval", e.at))
        if sign * (e.value - ys[i]) > 0:
            out.append((name, "worse than its grid point", e.value, ys[i]))
        d = moved(base, r.sweep_parameter, e.at)
        out += [(name, *f) for f in point_failures(case, d, e.value, None)]
    return out


def applicable(case: Case) -> bool:
    """D9: SN-C1 has a closed form for rho(A), the half-life and (no cost-push) R6."""
    if case.outcome in ("spectral_radius", "asymptotic_half_life"):
        return True
    return case.outcome.startswith("cumulative") and kind_of(case.preset) != "cost_push"


def checks_of(comp: Any) -> dict[str, Any]:
    return {c.id: c for c in comp.checks}


def check_failures(case: Case, comp: Any) -> list[Any]:
    checks, out = checks_of(comp), []
    if not {"SN-C1", "SN-C2", "SN-C3"} <= set(checks):
        return [("check ids", sorted(checks))]
    c1 = checks["SN-C1"]
    if applicable(case):
        if c1.passed is not True:
            out.append(("SN-C1", c1))
    elif c1.passed is False or NA not in c1.note:
        out.append(("SN-C1 should be not applicable", c1))
    if checks["SN-C2"].passed is False:
        out.append(("SN-C2", checks["SN-C2"]))
    if checks["SN-C3"].passed is not True:
        out.append(("SN-C3", checks["SN-C3"]))
    return out


def exact_column_failures(case: Case, r: SensitivityRequest, comp: Any) -> list[Any]:
    """The closed form beside the values (Sweep.exact) where one exists: R1, R5, R3, R2."""
    if case.outcome == "sacrifice_ratio":
        return sr_exact_column_failures(case, r, comp)
    if case.outcome not in ("spectral_radius", "asymptotic_half_life", "inflation_long_run"):
        return []
    exact = comp.sweep.exact
    if exact is None or len(exact) != r.n_points:
        return [("closed form missing", exact)]
    base, out = base_of(r), []
    for x, v in zip(comp.sweep.values, exact, strict=True):
        ref = reference(case, moved(base, r.sweep_parameter, x))
        if ref.value is None:
            if ref.kind == "unstable" and v is not None:
                out.append(("closed form at an unstable point", x))
        elif v is None or distance(v, ref.value) > ref.tol:
            out.append(("closed form", x, v))
    return out


def sr_exact_column_failures(case: Case, r: SensitivityRequest, comp: Any) -> list[Any]:
    """R2: SR = 1/κ beside every defined value; no closed form after a persistent cost-push."""
    exact = comp.sweep.exact
    if case.preset == "cost_push.persistent":
        return [] if exact is None else [("closed form where R2 does not apply", exact)]
    if exact is None or len(exact) != r.n_points:
        return [("closed form missing", exact)]
    base, out = base_of(r), []
    for x, v, y in zip(comp.sweep.values, exact, comp.sweep.outcome, strict=True):
        if y is None:
            continue
        kappa = exact_params(params_of(moved(base, r.sweep_parameter, x)))[1]
        # One correctly rounded division: within one ulp of the exact 1/κ (4u is generous).
        if v is None or abs(Fraction(v) - 1 / kappa) > 4 * U * (1 / kappa):
            out.append(("closed form R2", x, v))
    return out


def all_failures(r: SensitivityRequest, comp: Any) -> list[Any]:
    case, base = case_of(r), base_of(r)
    out = point_failures(case, base, comp.base_value, comp.base_reason)
    for row in comp.tornado:
        out += row_failures(case, base, r.delta, row)
    out += order_failures(comp.tornado, abs(comp.base_value or 0.0))
    out += grid_failures(r, comp.sweep.values)
    if len(comp.sweep.outcome) != r.n_points or len(comp.sweep.reasons) != r.n_points:
        out.append("sweep lengths")
    else:
        for x, v, why in zip(
            comp.sweep.values, comp.sweep.outcome, comp.sweep.reasons, strict=True
        ):
            out += [
                ("grid", *f)
                for f in point_failures(case, moved(base, r.sweep_parameter, x), v, why)
            ]
    out += summary_failures(comp)
    out += extreme_failures(case, r, comp)
    out += check_failures(case, comp)
    out += exact_column_failures(case, r, comp)
    return out


# --- The model's identity and budget (D6) ---------------------------------------------------


def test_model_info() -> None:
    assert model.MODEL_INFO.id == "economy.nk3.sensitivity"
    assert model.MODEL_INFO.version == "1.0.0"


@pytest.mark.parametrize(
    ("kw", "cost"),
    [
        ({}, (41 + 12) * 40 + 2 * 100 * 40),  # defaults: half-life, H = 40, 41 points
        ({"outcome": "spectral_radius", "horizon": 400, "n_points": 201}, 213 + 200),  # H' = 1
        ({"outcome": "cumulative_output", "horizon": 400, "n_points": 201}, 165_200),  # D6 max
        ({"outcome": "sacrifice_ratio", "horizon": 2, "n_points": 5}, 17 * 2 + 400),
    ],
)
def test_work_cost_is_d6s_formula(kw: dict[str, Any], cost: int) -> None:
    assert (model.WORK_LIMIT, model.MAXITER) == (200_000, 100)
    assert model.work_cost(make(DEF, **kw)) == cost
    assert cost <= model.WORK_LIMIT  # the schema bounds keep every request under the limit


def forbid_work(monkeypatch: pytest.MonkeyPatch) -> None:
    def no(*_: Any, **__: Any) -> Any:
        raise AssertionError("work was done before the budget check")

    for mod, name in [
        (irf_model, "run"),
        (irf_study, "impulse_responses"),
        (irf_study, "asymptotic_half_life"),
        (sim, "eigenvalues"),
        (sim, "simulate_gap"),
        (sim, "simulate_inflation"),
    ]:
        monkeypatch.setattr(mod, name, no)


@pytest.mark.parametrize(
    "outcome", ["spectral_radius", "asymptotic_half_life", "cumulative_output"]
)
def test_the_budget_refuses_before_any_work(monkeypatch: pytest.MonkeyPatch, outcome: str) -> None:
    r = make(P0, outcome=outcome)
    monkeypatch.setattr(model, "WORK_LIMIT", model.work_cost(r) - 1)  # D6: an injected limit
    forbid_work(monkeypatch)
    with pytest.raises(ModelDomainError) as info:
        model.run(r)
    assert str(info.value).strip()


def test_the_budget_admits_a_cost_equal_to_the_limit(monkeypatch: pytest.MonkeyPatch) -> None:
    r = make(P0, outcome="spectral_radius", n_points=5, lower=0.1, upper=1.0)
    monkeypatch.setattr(model, "WORK_LIMIT", model.work_cost(r))
    assert model.run(r).base_value is not None


def test_an_unstable_base_is_refused_with_the_nk3_message() -> None:
    with pytest.raises(ModelDomainError) as info:
        model.run(make({**DEF, "phi_pi": 2.0}))  # kappa a phi_pi = 1 = 2 (1 - a phi_x)
    assert str(info.value).startswith("unstable"), str(info.value)


# --- The references themselves (independent of the model) ----------------------------------


R1_SETS: list[Point] = [P0, DEF, {**P0, "phi_x": 0.0}, {**P0, "kappa": 1.5}, {**P0, "a": 2.0}]


@pytest.mark.parametrize("d", R1_SETS)
def test_r1_agrees_with_the_eigenvalue_route(d: Point) -> None:
    # Two independent 50-digit routes (plan R1 and 3.3's (T + sqrt(T^2 - 4D))/2): they agree
    # to far below any float tolerance (1e-40 << u).
    a, kappa, phi_pi, _ = exact_params(params_of(d))
    with localcontext() as ctx:
        ctx.prec = 50  # abs() and - round to the context: keep all 50 digits
        lam = max(abs(v) for v in decimal_eigenvalues(params_of(d)))
        assert abs(r1(d) - lam) < Decimal("1e-40")
        if d["phi_x"] == 0.0:  # R1 at phi_x = 0: rho = |1 - c|
            assert abs(r1(d) - dec(abs(1 - kappa * a * phi_pi))) < Decimal("1e-40")


def test_r1_minimum_over_kappa_is_at_kappa_star_with_value_sqrt_a_phi_x() -> None:
    # R1: rho falls in c while T > 0 and rises while T < 0; at kappa* T = 0 and rho = sqrt(a phi_x).
    a, _, phi_pi, phi_x = (Fraction(P0[n]) for n in ("a", "kappa", "phi_pi", "phi_x"))
    k_star = (1 - a * phi_x) / (a * phi_pi)
    with localcontext() as ctx:
        ctx.prec = 50
        assert abs(r1({**P0, "kappa": float(k_star)}) - dec(a * phi_x).sqrt()) < Decimal("1e-15")
    assert stable({**P0, "kappa": float(k_star)})  # always inside the stable range
    for k in (0.5, 0.8, 0.9):
        assert r1({**P0, "kappa": k}) > r1({**P0, "kappa": k + 0.01})  # T > 0: falling
    for k in (0.95, 1.2, 1.7):
        assert r1({**P0, "kappa": k}) < r1({**P0, "kappa": k + 0.01})  # T < 0: rising


@pytest.mark.parametrize("preset", ["demand.one_off", "monetary.persistent", "fiscal.permanent"])
@pytest.mark.parametrize("d", [P0, DEF, {**P0, "phi_x": 0.0}])
def test_r6_cumulative_output_telescopes_to_inflation_left_at_the_horizon(
    d: Point, preset: str
) -> None:
    # No cost-push: pi_t - pi_(t-1) = kappa x_t from pi_(-1) = 0, so sum x = pi_(H-1)/kappa,
    # exactly (Fraction, tolerance 0).
    ref = exact_irf(params_of(d), preset, None, 30, d["beta"])
    assert sum(ref["output_gap"], Fraction(0)) == ref["inflation_gap"][-1] / Fraction(d["kappa"])


@pytest.mark.parametrize("preset", ["demand.permanent", "fiscal.permanent"])
def test_r3_is_the_limit_of_the_fraction_iterated_inflation(preset: str) -> None:
    # The closed form 1/(a phi_pi) is checked against the structural equations, not assumed:
    # at P0, rho(A) ~ 0.75, so after 150 periods the deviation is ~ 0.75^150 ~ 1e-19.
    a, _, phi_pi, _ = exact_params(params_of(P0))
    pi = exact_irf(params_of(P0), preset, None, 150, P0["beta"])["inflation_gap"]
    target = 1 / (a * phi_pi)
    assert abs(pi[-1] - target) < Fraction(1, 10**15)
    assert abs(pi[-1] - target) < abs(pi[-40] - target)  # converging, not merely close
    m = exact_irf(params_of(P0), "monetary.permanent", None, 150, P0["beta"])["inflation_gap"]
    assert abs(m[-1] + 1 / phi_pi) < Fraction(1, 10**15)  # R3 for a monetary shift


# --- Mutants: the references must reject them (plan slice 1 check 3) -----------------------


def float_r1(t: float, g: float) -> float:
    return abs(t) / 2 + math.sqrt(t * t / 4 + g)


def radius_correct(d: Point) -> float:
    return float_r1(1 - d["a"] * (d["kappa"] * d["phi_pi"] + d["phi_x"]), d["a"] * d["phi_x"])


def radius_swapped(d: Point) -> float:  # phi_pi and phi_x swapped in T
    return float_r1(1 - d["a"] * (d["kappa"] * d["phi_x"] + d["phi_pi"]), d["a"] * d["phi_x"])


def radius_no_a(d: Point) -> float:  # a dropped from T
    return float_r1(1 - (d["kappa"] * d["phi_pi"] + d["phi_x"]), d["a"] * d["phi_x"])


RADIUS_POINTS = [moved(P0, n, P0[n] * f) for n in NAMES for f in (0.9, 1.0, 1.1)]
RHO_CASE = Case("spectral_radius", "demand.one_off", None, 40)


def radius_failures(fn: Callable[[Point], float]) -> list[Any]:
    return [f for d in RADIUS_POINTS for f in point_failures(RHO_CASE, d, fn(d), None)]


def test_a_correct_float_r1_passes_the_radius_reference() -> None:
    assert radius_failures(radius_correct) == []


@pytest.mark.parametrize("mutant", [radius_swapped, radius_no_a])
def test_t_mutants_fail_the_radius_reference(mutant: Callable[[Point], float]) -> None:
    assert radius_failures(mutant), mutant.__name__


def test_unemployment_as_minus_x_fails_the_r4_reference() -> None:
    case = Case("cumulative_unemployment", "demand.persistent", None, 24)
    x = exact_irf(params_of(P0), case.preset, None, 24, P0["beta"])["output_gap"]
    right = float(-sum(x, Fraction(0)) / Fraction(P0["beta"]))
    assert point_failures(case, P0, right, None) == []
    assert point_failures(case, P0, float(-sum(x, Fraction(0))), None)  # u = -x (beta dropped)


def reference_row(case: Case, base: Point, name: str, delta: float) -> SimpleNamespace:
    """A row built from the references alone (the shape of ``TornadoRow``)."""
    sides: dict[str, Any] = {}
    for side, sign in (("low", -1), ("high", 1)):
        exact, clamped = moved_value(name, base[name], delta, sign)
        pv = float(exact)
        ref = reference(case, moved(base, name, pv))
        sides |= {f"{side}_parameter_value": pv, f"{side}_clamped": clamped}
        sides |= {side: None if ref.value is None else float(ref.value), f"{side}_reason": None}
    lo, hi = sides["low"], sides["high"]
    swing = None if lo is None or hi is None else abs(hi - lo)
    return SimpleNamespace(parameter=name, base_parameter_value=base[name], swing=swing, **sides)


@pytest.mark.parametrize("name", ["a", "kappa", "phi_pi", "phi_x"])
def test_swapped_tornado_sides_fail_the_row_reference(name: str) -> None:
    row = reference_row(RHO_CASE, P0, name, 0.1)
    assert row_failures(RHO_CASE, P0, 0.1, row) == []
    swapped = SimpleNamespace(**{**vars(row), "low": row.high, "high": row.low})
    assert row_failures(RHO_CASE, P0, 0.1, swapped), name


# --- Whole runs against every reference (plan slice 1 check 1) ------------------------------

RUNS: list[tuple[str, Point, dict[str, Any]]] = [
    # rho(A) across the stability boundary (kappa > 1.8333 unstable at P0).
    (
        "rho_kappa_across_boundary",
        P0,
        {"outcome": "spectral_radius", "lower": 0.01, "upper": 2.5, "n_points": 21},
    ),
    # phi_x = 0: rho = |1 - c|, minimum 0 at phi_pi = 1/(kappa a) inside the range.
    (
        "rho_phi_x_zero",
        {**P0, "phi_x": 0.0},
        {
            "outcome": "spectral_radius",
            "sweep_parameter": "phi_pi",
            "lower": 0.05,
            "upper": 5.0,
            "n_points": 21,
        },
    ),
    ("half_life_across_boundary", P0, {"lower": 0.01, "upper": 2.5, "n_points": 21}),
    # R5 flat: rho_shock = 0.9 dominates rho(A) <= 0.81 over the whole phi_x range.
    (
        "half_life_shock_dominates",
        P0,
        {
            "preset": "cost_push.persistent",
            "persistence": 0.9,
            "sweep_parameter": "phi_x",
            "lower": 0.0,
            "upper": 0.5,
            "n_points": 11,
        },
    ),
    (
        "half_life_permanent",
        P0,
        {
            "preset": "monetary.permanent",
            "sweep_parameter": "a",
            "lower": 0.2,
            "upper": 2.5,
            "n_points": 11,
        },
    ),
    (
        "cum_output_demand",
        P0,
        {
            "outcome": "cumulative_output",
            "horizon": 24,
            "sweep_parameter": "a",
            "lower": 0.3,
            "upper": 2.0,
            "n_points": 11,
        },
    ),
    (
        "cum_output_cost_push",
        P0,
        {
            "outcome": "cumulative_output",
            "preset": "cost_push.one_off",
            "horizon": 24,
            "n_points": 9,
            "lower": 0.05,
            "upper": 2.0,
        },
    ),
    (
        "cum_unemployment_monetary",
        P0,
        {
            "outcome": "cumulative_unemployment",
            "preset": "monetary.persistent",
            "persistence": 0.7,
            "horizon": 24,
            "sweep_parameter": "beta",
            "lower": 0.5,
            "upper": 10.0,
            "n_points": 11,
        },
    ),
    (
        "sr_demand_one_off",
        P0,
        {"outcome": "sacrifice_ratio", "horizon": 20, "lower": 0.1, "upper": 1.5, "n_points": 8},
    ),
    (
        "sr_cost_push_persistent",
        P0,
        {
            "outcome": "sacrifice_ratio",
            "preset": "cost_push.persistent",
            "persistence": 0.5,
            "horizon": 20,
            "sweep_parameter": "a",
            "lower": 0.5,
            "upper": 1.2,
            "n_points": 6,
        },
    ),
    (
        "sr_demand_permanent_null",
        P0,
        {
            "outcome": "sacrifice_ratio",
            "preset": "demand.permanent",
            "horizon": 20,
            "lower": 0.1,
            "upper": 1.5,
            "n_points": 5,
        },
    ),
    (
        "pi_inf_demand",
        P0,
        {
            "outcome": "inflation_long_run",
            "preset": "demand.permanent",
            "sweep_parameter": "phi_pi",
            "lower": 0.2,
            "upper": 3.0,
            "n_points": 11,
        },
    ),
    (
        "pi_inf_monetary",
        P0,
        {
            "outcome": "inflation_long_run",
            "preset": "monetary.permanent",
            "sweep_parameter": "phi_pi",
            "lower": 0.2,
            "upper": 3.0,
            "n_points": 11,
        },
    ),
]


@pytest.mark.parametrize(("base", "kw"), [(b, k) for _, b, k in RUNS], ids=[i for i, _, _ in RUNS])
def test_every_point_of_the_run_matches_its_reference(base: Point, kw: dict[str, Any]) -> None:
    r = make(base, **kw)
    comp = model.run(r)
    assert all_failures(r, comp) == []


def test_the_r5_flat_run_has_zero_swings_and_a_flat_sweep() -> None:
    # rho_shock = 0.9 is an exact input and dominates: every point is ln 2/(-ln 0.9) computed
    # from the same float r = 0.9, so the values are bit-identical and the swings exactly 0.
    comp = model.run(
        make(
            P0,
            preset="cost_push.persistent",
            persistence=0.9,
            sweep_parameter="phi_x",
            lower=0.0,
            upper=0.5,
            n_points=11,
        )
    )
    assert all(row.swing == 0.0 for row in comp.tornado)
    assert len(set(comp.sweep.outcome)) == 1


def test_r4_only_beta_moves_unemployment_beyond_output() -> None:
    # R4: cumulative u = -cumulative x / beta. x ignores beta (3.3's IS and PC), so the output
    # tornado's beta row is bit-identical on both sides (swing exactly 0); the unemployment
    # beta row is -S/(beta (1 +- delta)), checked against the Fraction sum S.
    kw: dict[str, Any] = {"preset": "demand.persistent", "horizon": 24, "n_points": 5}
    out = model.run(make(P0, outcome="cumulative_output", **kw))
    une = model.run(make(P0, outcome="cumulative_unemployment", **kw))
    rows_x = {row.parameter: row for row in out.tornado}
    rows_u = {row.parameter: row for row in une.tornado}
    assert rows_x["beta"].swing == 0.0
    assert rows_x["beta"].low == rows_x["beta"].high == out.base_value
    s = sum(exact_irf(params_of(P0), "demand.persistent", None, 24, 2.5)["output_gap"], Fraction(0))
    case = Case("cumulative_unemployment", "demand.persistent", None, 24)
    for side in ("low", "high"):
        b = getattr(rows_u["beta"], f"{side}_parameter_value")
        ref = reference(case, moved(P0, "beta", b))
        assert ref.value == -s / Fraction(b)  # R4 in Fraction
        assert distance(getattr(rows_u["beta"], side), ref.value) <= ref.tol
    assert rows_u["beta"].swing > 0.0
    # The run-level identity u = -x/beta: within the two bases' bounds (x's divided by beta)
    # plus the division's rounding.
    assert out.base_value is not None
    assert une.base_value is not None
    case_x = Case("cumulative_output", "demand.persistent", None, 24)
    tol = reference(case, P0).tol + reference(case_x, P0).tol / 2.5 + 2 * U * abs(une.base_value)
    assert abs(une.base_value + out.base_value / 2.5) <= tol


def test_r2_sacrifice_ratio_tornado_moves_only_kappa() -> None:
    # R2: SR = 1/kappa where 3.4 proves it (demand one-off, no cost-push after the peak), so the
    # a, phi_pi, phi_x and beta swings are 0 up to the two sides' rounding bounds, and kappa's
    # low and high are 1/(kappa (1 -+ delta)).
    r = make(P0, outcome="sacrifice_ratio", horizon=20, n_points=5)
    comp = model.run(r)
    case = case_of(r)
    assert all_failures(r, comp) == []
    rows = {row.parameter: row for row in comp.tornado}
    for name in ("a", "phi_pi", "phi_x", "beta"):
        row = rows[name]
        tol = sum(
            reference(case, moved(P0, name, getattr(row, f"{s}_parameter_value"))).tol
            for s in ("low", "high")
        )
        assert row.swing is not None, name
        assert row.swing <= tol, name
    k = rows["kappa"]
    for side in ("low", "high"):
        pv = getattr(k, f"{side}_parameter_value")
        assert reference(case, moved(P0, "kappa", pv)).value == 1 / Fraction(pv)  # R2, exact
    assert comp.tornado[0].parameter == "kappa"  # the only visible bar


def test_r3_long_run_inflation_ignores_kappa_phi_x_and_beta() -> None:
    # pi_inf = 1/(a phi_pi): kappa, phi_x and beta do not enter, so their sides are the same
    # float and the swings exactly 0; a and phi_pi move it.
    comp = model.run(make(P0, outcome="inflation_long_run", preset="fiscal.permanent", n_points=5))
    rows = {row.parameter: row for row in comp.tornado}
    for name in ("kappa", "phi_x", "beta"):
        assert rows[name].swing == 0.0, name
    for name in ("a", "phi_pi"):
        assert rows[name].swing is not None, name
        assert rows[name].swing > 0.0, name


def test_inflation_long_run_with_a_temporary_shock_is_refused_by_the_schema() -> None:
    with pytest.raises(ValueError, match="permanent"):
        make(P0, outcome="inflation_long_run", preset="demand.one_off")


# --- The default study (D2, D4, D5) ---------------------------------------------------------


def test_the_default_study_ties_kappa_and_phi_pi_and_finds_kappa_star_one() -> None:
    r = make(DEF)
    comp = model.run(r)
    assert all_failures(r, comp) == []
    case = case_of(r)
    # Display order from the references: kappa and phi_pi tie (they enter only through c),
    # then a, phi_x and beta (0). Each reference swing is separated from the next by far
    # more than both bounds (asserted), so the order is decided by the references.
    rows = {row.parameter: row for row in comp.tornado}
    ref_swing: dict[str, float] = {}
    tol: dict[str, float] = {}
    for name in NAMES:
        lo, hi = (
            reference(case, moved(DEF, name, getattr(rows[name], f"{s}_parameter_value")))
            for s in ("low", "high")
        )
        ref_swing[name] = float(abs(Fraction(hi.value) - Fraction(lo.value)))
        tol[name] = lo.tol + hi.tol
    expected = ["kappa", "phi_pi", "a", "phi_x", "beta"]
    # kappa and phi_pi tie (they enter only as c = kappa a phi_pi): equal within the bounds.
    assert abs(ref_swing["kappa"] - ref_swing["phi_pi"]) <= tol["kappa"] + tol["phi_pi"]
    for x, y in itertools.pairwise(expected[1:]):
        assert ref_swing[x] - ref_swing[y] > 10 * (tol[x] + tol[y]), (x, y)
    assert [row.parameter for row in comp.tornado] == expected
    assert rows["kappa"].tied is True
    assert rows["phi_pi"].tied is True
    assert rows["a"].tied is False
    assert rows["phi_x"].tied is False
    assert rows["beta"].swing == 0.0  # beta does not enter the half-life (bit-identical sides)
    # D5: 25 of the 41 points have kappa >= 2 (unstable at the defaults), decided exactly.
    assert (
        comp.summary.undefined_points
        == sum(not stable(moved(DEF, "kappa", x)) for x in comp.sweep.values)
        == 25
    )
    # R1/R5: the minimum is at kappa* = (1 - a phi_x)/(a phi_pi) = 1 (Brent's stopping rule,
    # plan "Tolerances": |at - kappa*| <= 2 (xatol + sqrt(eps) |kappa*|) + 1e-9).
    xatol = 1e-6 * (5.0 - 0.01)
    assert comp.minimum.refined is True
    assert comp.minimum.at is not None
    assert abs(comp.minimum.at - 1.0) <= 2 * (xatol + SQRT_EPS * 1.0) + 1e-9
    # The longest half-life is at the lower edge (rho ~ 0.998 at kappa = 0.01), kept there.
    assert (comp.maximum.grid_index, comp.maximum.refined, comp.maximum.reason) == (0, False, EDGE)
    assert comp.maximum.at == 0.01


def test_the_refinement_finds_kappa_star_of_the_spectral_radius() -> None:
    # P0: kappa* = (1 - 0.12)/0.96 = 0.91666..., inside [0.01, 1.7]; rho(kappa*) = sqrt(0.12).
    r = make(P0, outcome="spectral_radius", lower=0.01, upper=1.7, n_points=41)
    comp = model.run(r)
    assert all_failures(r, comp) == []
    a, _, phi_pi, phi_x = (Fraction(P0[n]) for n in ("a", "kappa", "phi_pi", "phi_x"))
    k_star = (1 - a * phi_x) / (a * phi_pi)
    xatol = 1e-6 * (1.7 - 0.01)
    m = comp.minimum
    assert m.refined is True
    assert m.reason is None
    assert m.at is not None
    assert m.value is not None
    # Brent's stopping rule (an engineering bound; plan "Tolerances").
    assert abs(Fraction(m.at) - k_star) <= 2 * (xatol + SQRT_EPS * float(k_star)) + 1e-9
    # rho is Lipschitz in kappa with constant a phi_pi (|d rho / d T| <= 1, dT/dkappa = -a phi_pi),
    # so the refined value is within a phi_pi |at - kappa*| of sqrt(a phi_x), plus R1's bound.
    with localcontext() as ctx:
        ctx.prec = 50
        floor = dec(a * phi_x).sqrt()
    lip = float(a * phi_pi) * float(abs(Fraction(m.at) - k_star))
    assert float(Decimal(m.value) - floor) <= lip + eigen_tol(params_of(moved(P0, "kappa", m.at)))
    assert float(floor - Decimal(m.value)) <= eigen_tol(params_of(moved(P0, "kappa", m.at)))
    # The largest rho is at kappa = 0.01 (T ~ 0.87, rho ~ 0.99), on the edge.
    assert (comp.maximum.grid_index, comp.maximum.refined, comp.maximum.reason) == (0, False, EDGE)
    assert checks_of(comp)["SN-C2"].passed is True
    assert comp.interior_peaks == 1  # a single interior minimum, no interior maximum


def test_a_gap_keeps_the_grid_extreme_next_to_it_with_its_reason() -> None:
    # Defaults, kappa on [1, 5]: the half-life rises on [1, 2) (T < 0: rho grows with c) and
    # kappa >= 2 is unstable, so the largest defined value is the last point before the gap.
    r = make(DEF, lower=1.0, upper=5.0, n_points=41)
    comp = model.run(r)
    assert all_failures(r, comp) == []
    i = comp.maximum.grid_index
    assert i is not None
    assert comp.sweep.outcome[i + 1] is None
    assert not stable(moved(DEF, "kappa", comp.sweep.values[i + 1]))
    assert (comp.maximum.refined, comp.maximum.reason) == (False, GAP)
    assert comp.maximum.at == comp.sweep.values[i]
    assert (comp.minimum.grid_index, comp.minimum.reason) == (0, EDGE)


def test_a_sweep_ending_just_inside_the_boundary_passes_sn_c1() -> None:
    # kappa = 2 - 1e-12 is exactly stable but 1 - rho ~ 1e-13 < 1e-8: the half-life there is
    # null with D3's reason (decided by R1 in Decimal with a margin), and SN-C1 still passes.
    upper = 2.0 - 1e-12
    r = make(DEF, lower=1.0, upper=upper, n_points=5)
    assert stable(moved(DEF, "kappa", upper))
    assert 1 - r1(moved(DEF, "kappa", upper)) < Decimal("1e-10")
    comp = model.run(r)
    assert all_failures(r, comp) == []
    assert comp.sweep.outcome[-1] is None
    assert CUTOFF in (comp.sweep.reasons[-1] or "")
    assert all(v is not None for v in comp.sweep.outcome[:-1])
    assert checks_of(comp)["SN-C1"].passed is True
    assert (comp.maximum.grid_index, comp.maximum.reason) == (3, GAP)


def test_a_sweep_with_no_defined_point_keeps_the_extreme_fields_empty() -> None:
    r = make(DEF, lower=2.5, upper=5.0, n_points=6)  # kappa > 2 everywhere: all unstable
    comp = model.run(r)
    assert all_failures(r, comp) == []
    assert comp.sweep.outcome == [None] * 6
    for e in (comp.minimum, comp.maximum):
        assert (e.at, e.value, e.grid_index, e.refined) == (None, None, None, False)
    s = comp.summary
    assert (s.minimum.at, s.minimum.value, s.maximum.at, s.maximum.value) == (None,) * 4
    assert (s.undefined_points, s.interior_peaks) == (6, 0)


# --- Tornado rules (D4; plan slice 1 check 2) -----------------------------------------------


def test_clamping_to_the_schema_bounds_is_stated() -> None:
    # kappa (1 - 0.1) = 0.00945 < 0.01; phi_pi (1.1) = 5.28 > 5; beta (1.1) = 10.45 > 10.
    base = {"a": 0.8, "kappa": 0.0105, "phi_pi": 4.8, "phi_x": 0.15, "beta": 9.5}
    r = make(base, outcome="spectral_radius", n_points=5)
    comp = model.run(r)
    assert all_failures(r, comp) == []
    rows = {row.parameter: row for row in comp.tornado}
    assert (rows["kappa"].low_clamped, rows["kappa"].low_parameter_value) == (True, 0.01)
    assert (rows["phi_pi"].high_clamped, rows["phi_pi"].high_parameter_value) == (True, 5.0)
    assert (rows["beta"].high_clamped, rows["beta"].high_parameter_value) == (True, 10.0)
    assert not rows["a"].low_clamped
    assert not rows["a"].high_clamped
    assert not rows["kappa"].high_clamped
    assert not rows["phi_pi"].low_clamped


def test_rows_with_an_unstable_side_come_first_with_the_label() -> None:
    # kappa = 1.5, delta = 0.25: c = 1.44 < 1.76; a, kappa or phi_pi times 1.25 gives c = 1.8,
    # above 2 (1 - a phi_x) (1.7 for a, 1.76 otherwise): unstable. phi_x and beta stay stable.
    base = {**P0, "kappa": 1.5}
    r = make(base, outcome="spectral_radius", delta=0.25, n_points=5, lower=0.1, upper=1.0)
    comp = model.run(r)
    assert all_failures(r, comp) == []
    first = comp.tornado[:3]
    assert {row.parameter for row in first} == {"a", "kappa", "phi_pi"}
    for row in first:
        assert row.high is None, row.parameter
        assert row.swing is None, row.parameter
        assert (row.high_reason or "").startswith("unstable"), row.parameter
        assert "leaves the stable or defined region" in (row.note or ""), row.parameter
    assert [row.parameter for row in comp.tornado[3:]] == ["phi_x", "beta"]


def test_a_zero_base_value_row_says_a_relative_change_moves_nothing() -> None:
    r = make({**P0, "phi_x": 0.0}, outcome="spectral_radius", n_points=5)
    comp = model.run(r)
    assert all_failures(r, comp) == []
    row = next(row for row in comp.tornado if row.parameter == "phi_x")
    assert (row.low_parameter_value, row.high_parameter_value) == (0.0, 0.0)
    assert row.low == row.high == comp.base_value
    assert row.swing == 0.0
    assert "base value 0: a relative change moves nothing" in (row.note or "")


def test_the_turning_point_note_follows_the_references() -> None:
    # Base kappa = kappa* (T = 0 at the corner of rho): kappa, phi_pi and a move rho up on both
    # sides; phi_x moves it down then up; beta not at all. The note is expected exactly where
    # both reference sides lie strictly on the same side of the base by more than the bounds.
    k_star = float((1 - Fraction(0.8) * Fraction(0.15)) / (Fraction(0.8) * Fraction(1.2)))
    base = {**P0, "kappa": k_star}
    r = make(base, outcome="spectral_radius", n_points=5, lower=0.1, upper=1.5)
    comp = model.run(r)
    assert all_failures(r, comp) == []
    case, b0 = case_of(r), reference(case_of(r), base)
    turning = set()
    for row in comp.tornado:
        lo, hi = (
            reference(case, moved(base, row.parameter, getattr(row, f"{s}_parameter_value")))
            for s in ("low", "high")
        )
        dl = float(Fraction(lo.value) - Fraction(b0.value))
        dh = float(Fraction(hi.value) - Fraction(b0.value))
        margin = lo.tol + hi.tol + 2 * b0.tol
        if dl * dh > 0 and min(abs(dl), abs(dh)) > margin:
            turning.add(row.parameter)
            assert "the outcome turns between them" in (row.note or ""), row.parameter
        elif row.swing == 0.0 or (dl * dh < 0 and min(abs(dl), abs(dh)) > margin):
            assert "turns" not in (row.note or ""), row.parameter
    assert turning == {"a", "kappa", "phi_pi"}


# --- Per-run checks (D9) --------------------------------------------------------------------


def test_sn_c3_flags_a_planted_mismatch(monkeypatch: pytest.MonkeyPatch) -> None:
    # The first 3.4 run of the base returns a half-life 1e-6 relative too large. Whether the
    # base value or SN-C3's separate run comes first, exactly one of the two is perturbed, so
    # the orchestration identity (compared exactly) must fail.
    r = make(DEF)
    real = irf_model.run
    planted: list[bool] = []

    def run(request: Any, *args: Any, **kwargs: Any) -> Any:
        out = real(request, *args, **kwargs)
        if planted or request.parameters != r.parameters:
            return out
        planted.append(True)
        hl = out.summary.asymptotic_half_life
        summary = out.summary.model_copy(update={"asymptotic_half_life": hl * (1 + 1e-6)})
        return dataclasses.replace(out, summary=summary)

    assert checks_of(model.run(r))["SN-C3"].passed is True
    monkeypatch.setattr(irf_model, "run", run)
    comp = model.run(r)
    assert planted, "SN-C3 must use a separate economy.nk3.impulse_responses run"
    assert checks_of(comp)["SN-C3"].passed is False


@pytest.mark.parametrize("fault", ["outside", "worse"])
def test_sn_c2_flags_a_planted_faulty_refinement(
    monkeypatch: pytest.MonkeyPatch, fault: str
) -> None:
    # The shared refine_maximum never returns such a point (it keeps the grid point unless the
    # refinement is at least as good, and Brent's bounded method stays in its interval), so
    # SN-C2 guards against a future regression; here a faulty refinement is planted to show it
    # can fail. "outside": a point past the neighbour interval with the grid value; "worse": a
    # point inside the interval whose value is worse than the grid point's by 1 (in the
    # maximised sense).
    def faulty(
        objective: Any, grid: Sequence[float], values: Sequence[float], xatol: float, **kw: Any
    ) -> tuple[float, float, int]:
        if fault == "outside":
            return grid[2] + (grid[2] - grid[0]), values[1], 1
        return (grid[0] + grid[1]) / 2, values[1] - 1.0, 1

    r = make(DEF)
    assert checks_of(model.run(r))["SN-C2"].passed is True
    monkeypatch.setattr(model, "refine_maximum", faulty)
    assert checks_of(model.run(r))["SN-C2"].passed is False


@pytest.mark.parametrize("perm", list(itertools.permutations(range(3))))
def test_near_equal_swings_rank_the_same_whatever_the_input_order(perm: tuple[int, ...]) -> None:
    # Swings s, s(1 + 0.8e-12), s(1 + 1.6e-12): neighbours are within TIE = 1e-12 relative but
    # the ends are not, so a pairwise comparator is not transitive. Plan D4: tied rows keep the
    # fixed parameter order, so all three form one tied group in the order a, kappa, phi_pi,
    # whatever order they arrive in (the β row, swing 0, comes last and is not tied).
    from simforge.economy.nk3_sens.schemas import TornadoRow

    s = 0.5
    swings = {"a": s, "kappa": s * (1 + 0.8e-12), "phi_pi": s * (1 + 1.6e-12), "beta": 0.0}

    def row(p: str) -> TornadoRow:
        return TornadoRow(
            parameter=p,  # type: ignore[arg-type]
            base_parameter_value=1.0,
            low_parameter_value=0.9,
            high_parameter_value=1.1,
            low_clamped=False,
            high_clamped=False,
            low=0.0,
            high=swings[p],
            low_reason=None,
            high_reason=None,
            swing=swings[p],
            rank=0,
            tied=False,
            note=None,
        )

    three = ["a", "kappa", "phi_pi"]
    ranked = model._ranked([row(three[i]) for i in perm] + [row("beta")], scale=1.0)
    assert [r.parameter for r in ranked] == ["a", "kappa", "phi_pi", "beta"]
    assert [r.tied for r in ranked] == [True, True, True, False]
