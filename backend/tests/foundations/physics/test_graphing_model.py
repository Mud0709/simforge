"""IB module P11, part 2 (graphing with error bars): the model against independent references.

References: numpy.polyfit (least squares), textbook standard-error formulas written out in the
test, and scipy.optimize.linprog for the steepest and shallowest lines through every bar (a
linear program in (m, c): y_i - dy_i <= m x_i + c <= y_i + dy_i). The fallback lines of the
infeasible case are worked by hand.
"""

from __future__ import annotations

import math
from typing import Any

import numpy as np
import pytest
from pydantic import ValidationError
from scipy.optimize import linprog

from simforge.foundations.physics.graphing import model
from simforge.foundations.physics.graphing.schemas import PRESETS, GraphingInputs, GraphPoint
from tests.approx import rel_approx

HAND = [(1.0, 2.1), (2.0, 3.9), (3.0, 6.2), (4.0, 7.8), (5.0, 10.1)]


def _inputs(rows: list[tuple[float, float, float]]) -> GraphingInputs:
    return GraphingInputs.model_validate(
        {"points": [{"x": x, "y": y, "delta_y": d} for x, y, d in rows]}
    )


def _hand_inputs(dy: float = 0.3) -> GraphingInputs:
    return _inputs([(x, y, dy) for x, y in HAND])


def _arrays(inp: GraphingInputs) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    return (
        np.array([p.x for p in inp.points]),
        np.array([p.y for p in inp.points]),
        np.array([p.delta_y for p in inp.points]),
    )


def _lp(x: np.ndarray, y: np.ndarray, dy: np.ndarray, sign: float) -> Any:
    """linprog over (m, c): minimise sign*m (sign = -1 maximises m)."""
    a = np.vstack([np.column_stack([x, np.ones_like(x)]), -np.column_stack([x, np.ones_like(x)])])
    b = np.concatenate([y + dy, -(y - dy)])
    return linprog([sign, 0.0], A_ub=a, b_ub=b, bounds=[(None, None), (None, None)], method="highs")


def _close(a: float, b: float, scale: float, rel: float = 1e-7) -> bool:
    # linprog (HiGHS) is accurate to about 1e-9 in its default feasibility tolerance; 1e-7 of
    # the size of the numbers leaves two orders of margin without hiding a wrong vertex.
    return abs(a - b) <= rel * scale


def _assert_matches_lp(inp: GraphingInputs) -> None:
    x, y, dy = _arrays(inp)
    res = model.run(inp).result
    hi, lo = _lp(x, y, dy, -1.0), _lp(x, y, dy, 1.0)
    assert hi.status == 0
    assert lo.status == 0
    assert res.line_fits_all is True
    assert res.max_line is not None
    assert res.min_line is not None
    m_hi, c_hi = float(hi.x[0]), float(hi.x[1])
    m_lo, c_lo = float(lo.x[0]), float(lo.x[1])
    ms = max(abs(m_hi), abs(m_lo), 1.0)
    cs = max(abs(c_hi), abs(c_lo), float(np.max(np.abs(y))), 1.0)
    assert _close(res.max_line.gradient, m_hi, ms), (res.max_line, m_hi)
    assert _close(res.min_line.gradient, m_lo, ms), (res.min_line, m_lo)
    assert _close(res.max_line.intercept, c_hi, cs), (res.max_line, c_hi)
    assert _close(res.min_line.intercept, c_lo, cs), (res.min_line, c_lo)


def _random_feasible(seed: int) -> GraphingInputs:
    rng = np.random.default_rng(seed)
    n = int(rng.integers(3, 51))
    # integer x on a short range: unsorted, with repeats; force at least 2 distinct values
    x = rng.integers(0, max(3, n // 2), size=n).astype(float)
    x[0], x[1] = 0.0, 1.0
    m0, c0 = float(rng.uniform(-5, 5)), float(rng.uniform(-5, 5))
    dy = rng.uniform(0.05, 1.0, size=n)
    # points scatter inside their own bars about a true line, so that line is feasible
    y = m0 * x + c0 + rng.uniform(-0.8, 0.8, size=n) * dy
    return _inputs(list(zip(x.tolist(), y.tolist(), dy.tolist(), strict=True)))


# ---------------------------------------------------------------- least squares


def test_hand_example_least_squares() -> None:
    # Hand: x-bar = 3, y-bar = 6.02, Sxy = 19.9, Sxx = 10  ->  m = 1.99, c = 6.02 - 5.97 = 0.05.
    ls = model.run(_hand_inputs()).result.least_squares
    assert ls.gradient == pytest.approx(1.99, rel=1e-12)  # exact decimals, rounding only
    assert ls.intercept == pytest.approx(0.05, abs=1e-12)  # 0.05 is small: absolute floor


@pytest.mark.parametrize("seed", range(6))
def test_least_squares_matches_polyfit(seed: int) -> None:
    inp = _random_feasible(seed)
    x, y, _ = _arrays(inp)
    m, c = np.polyfit(x, y, 1)
    ls = model.run(inp).result.least_squares
    # Two different closed-form/QR routes on well-conditioned data (x of order 10): they agree to
    # about 1e-13; 1e-9 of the size of the numbers is generous but still catches a wrong formula.
    scale = max(abs(m), 1.0)
    assert abs(ls.gradient - m) <= 1e-9 * scale
    assert abs(ls.intercept - c) <= 1e-9 * max(abs(c), float(np.max(np.abs(y))), 1.0)


def test_standard_errors_follow_the_textbook_formulas() -> None:
    inp = _hand_inputs()
    x, y, _ = _arrays(inp)
    n = x.size
    m, c = np.polyfit(x, y, 1)
    ss_res = float(np.sum((y - (m * x + c)) ** 2))
    sxx = float(np.sum((x - x.mean()) ** 2))
    se_m = math.sqrt(ss_res / (n - 2) / sxx)
    se_c = math.sqrt(ss_res / (n - 2) * (1 / n + x.mean() ** 2 / sxx))
    res = model.run(inp).result
    # Same formulas in different arithmetic order: agreement to a few ulps; 1e-9 is ample.
    assert res.gradient_se == rel_approx(se_m, 1e-9)
    assert res.intercept_se == rel_approx(se_c, 1e-9)
    # hand: Sxx = 10, residuals 0.06,... give ss_res = 0.1 ... computed independently here
    assert res.gradient_se > 0
    assert res.intercept_se > 0


@pytest.mark.parametrize("seed", [3, 11])
def test_standard_errors_random(seed: int) -> None:
    inp = _random_feasible(seed)
    x, y, _ = _arrays(inp)
    n = x.size
    if n < 3:
        pytest.skip("n < 3")
    m, c = np.polyfit(x, y, 1)
    ss_res = float(np.sum((y - (m * x + c)) ** 2))
    sxx = float(np.sum((x - x.mean()) ** 2))
    res = model.run(inp).result
    assert res.gradient_se == rel_approx(math.sqrt(ss_res / (n - 2) / sxx), 1e-7)
    assert res.intercept_se == rel_approx(
        math.sqrt(ss_res / (n - 2) * (1 / n + x.mean() ** 2 / sxx)), 1e-7
    )


# ---------------------------------------------------------------- extreme lines vs linprog


def test_hand_example_extremes_match_linprog() -> None:
    _assert_matches_lp(_hand_inputs())
    res = model.run(_hand_inputs()).result
    assert res.max_line is not None
    assert res.min_line is not None
    assert res.max_line.gradient > 1.99 > res.min_line.gradient  # LS line fits, so lies between


@pytest.mark.parametrize("seed", range(20))
def test_random_feasible_sets_match_linprog(seed: int) -> None:
    _assert_matches_lp(_random_feasible(100 + seed))


@pytest.mark.parametrize("seed", range(8))
def test_uncertainty_conventions_and_ls_fit_flag(seed: int) -> None:
    inp = _random_feasible(200 + seed)
    x, y, dy = _arrays(inp)
    res = model.run(inp).result
    assert res.max_line is not None
    assert res.min_line is not None
    m_hi, m_lo = res.max_line.gradient, res.min_line.gradient
    m_ls = res.least_squares.gradient
    assert m_hi >= m_lo
    # These are the same arithmetic as the model on its own outputs: 1e-12 relative.
    assert res.gradient_uncertainty == pytest.approx((m_hi - m_lo) / 2, rel=1e-12, abs=1e-300)
    assert res.gradient_uncertainty_largest_gap == pytest.approx(
        max(abs(m_hi - m_ls), abs(m_ls - m_lo)), rel=1e-12, abs=1e-300
    )
    assert res.intercept_uncertainty == pytest.approx(
        abs(res.max_line.intercept - res.min_line.intercept) / 2, rel=1e-12, abs=1e-300
    )
    m, c = np.polyfit(x, y, 1)
    margin = float(np.max(np.abs(m * x + c - y) - dy))
    if abs(margin) > 1e-6:  # avoid the knife edge where the allowance decides
        assert res.ls_fits_all is (margin < 0)


def test_hand_example_conventions_numbers() -> None:
    res = model.run(_hand_inputs()).result
    assert res.max_line is not None
    assert res.min_line is not None
    assert res.gradient_uncertainty == rel_approx(
        (res.max_line.gradient - res.min_line.gradient) / 2, 1e-12
    )
    assert res.gradient_uncertainty_largest_gap >= res.gradient_uncertainty - 1e-12
    assert res.ls_fits_all is True  # residuals of the hand data are all below 0.3


# ---------------------------------------------------------------- infeasible data


def test_no_line_fits_preset_uses_hand_fallback() -> None:
    inp = GraphingInputs.model_validate(PRESETS["no_line_fits"])
    x, y, dy = _arrays(inp)
    assert _lp(x, y, dy, -1.0).status == 2  # linprog: infeasible
    res = model.run(inp).result
    assert res.line_fits_all is False
    assert res.max_line is None
    assert res.min_line is None
    assert res.fallback_max is not None
    assert res.fallback_min is not None
    # By hand: first bar (1, 2.0 +- 0.1), last bar (5, 9.9 +- 0.1), run = 4.
    # max: bottom of first (1.9) to top of last (10.0): m = 8.1/4 = 2.025, c = 1.9 - 2.025.
    # min: top of first (2.1) to bottom of last (9.8): m = 7.7/4 = 1.925, c = 2.1 - 1.925.
    assert res.fallback_max.gradient == rel_approx(2.025, 1e-12)
    assert res.fallback_max.intercept == rel_approx(-0.125, 1e-12)
    assert res.fallback_min.gradient == rel_approx(1.925, 1e-12)
    assert res.fallback_min.intercept == rel_approx(0.175, 1e-12)
    # exact decimals; only rounding of the subtractions: 1e-12 relative
    assert res.gradient_uncertainty == rel_approx(0.05, 1e-9)
    assert res.intercept_uncertainty == rel_approx(0.15, 1e-9)
    assert res.ls_fits_all is False


def test_fallback_is_independent_of_input_order() -> None:
    rows = [
        (x, y, d["delta_y"])
        for (x, y), d in zip(
            [(p["x"], p["y"]) for p in PRESETS["no_line_fits"]["points"]],
            PRESETS["no_line_fits"]["points"],
            strict=True,
        )
    ]
    a = model.run(_inputs(rows)).result
    b = model.run(_inputs(rows[::-1])).result
    assert a.fallback_max == b.fallback_max
    assert a.fallback_min == b.fallback_min


@pytest.mark.parametrize("seed", range(5))
def test_random_infeasible_sets(seed: int) -> None:
    rng = np.random.default_rng(300 + seed)
    n = int(rng.integers(3, 20))
    x = rng.permutation(np.arange(n, dtype=float))  # unsorted, distinct
    # a parabola with tiny bars: three or more distinct points are never collinear
    y = float(rng.uniform(5, 10)) * x**2 + float(rng.uniform(-3, 3)) * x
    dy = np.full(n, 0.01)
    inp = _inputs(list(zip(x.tolist(), y.tolist(), dy.tolist(), strict=True)))
    assert _lp(x, y, dy, -1.0).status == 2  # linprog confirms infeasible
    res = model.run(inp).result
    assert res.line_fits_all is False
    assert res.max_line is None
    assert res.min_line is None
    assert res.fallback_max is not None
    assert res.fallback_min is not None
    first, last = int(np.argmin(x)), int(np.argmax(x))
    run = x[last] - x[first]
    m_hi = ((y[last] + dy[last]) - (y[first] - dy[first])) / run
    m_lo = ((y[last] - dy[last]) - (y[first] + dy[first])) / run
    assert res.fallback_max.gradient == rel_approx(float(m_hi), 1e-10)  # a few ulps: 1e-10 safe
    assert res.fallback_min.gradient == rel_approx(float(m_lo), 1e-10)
    assert res.fallback_max.intercept == pytest.approx(
        float(y[first] - dy[first] - m_hi * x[first]), rel=1e-10, abs=1e-9
    )  # abs floor: the intercept can be ~0 by cancellation (1e-9 against y of order 1e2)
    assert res.gradient_uncertainty == rel_approx(float((m_hi - m_lo) / 2), 1e-9)


# ---------------------------------------------------------------- edge cases


def test_three_points_and_fifty_points() -> None:
    _assert_matches_lp(_inputs([(0.0, 0.0, 0.5), (1.0, 1.2, 0.5), (2.0, 1.9, 0.5)]))
    n = 50
    x = np.linspace(0, 10, n)
    y = 2 * x + 1 + 0.1 * np.sin(np.arange(n))
    _assert_matches_lp(_inputs([(a, b, 0.3) for a, b in zip(x.tolist(), y.tolist(), strict=True)]))


def test_two_repeated_x_and_one_other() -> None:
    # Two bars at x = 1 and one at x = 2: only two distinct x values.
    rows = [(1.0, 1.0, 0.5), (1.0, 1.2, 0.5), (2.0, 2.0, 0.5)]
    _assert_matches_lp(_inputs(rows))
    _assert_matches_lp(_inputs([rows[2], rows[0], rows[1]]))  # unsorted
    # Hand: at x = 1 the common range is [0.7, 1.5]; at x = 2 it is [1.5, 2.5];
    # max m = (2.5 - 0.7)/1 = 1.8, min m = (1.5 - 1.5)/1 = 0.
    res = model.run(_inputs(rows)).result
    assert res.max_line is not None
    assert res.min_line is not None
    assert res.max_line.gradient == rel_approx(1.8, 1e-12)
    assert res.min_line.gradient == pytest.approx(0.0, abs=1e-12)  # exact 0 expected: abs only


@pytest.mark.parametrize(
    "rows",
    [
        [(2.0, 1.0, 0.1), (2.0, 2.0, 0.1), (2.0, 3.0, 0.1)],  # all x equal
        [(0.0, 1.0, 0.1), (0.0, 2.0, 0.1), (0.0, 3.0, 0.1)],  # all x equal, zero
        [(1e6, 1.0, 0.1), (1e6 + 1e-4, 2.0, 0.1), (1e6, 3.0, 0.1)],  # spread 1e-4 < 1e-9 * 1e6
        [(1.0, 1.0, 0.1), (2.0, 2.0, 0.1)],  # two points
        [(1.0, 1.0, 0.0), (2.0, 2.0, 0.1), (3.0, 3.0, 0.1)],  # dy = 0
        [(1.0, 1.0, -0.1), (2.0, 2.0, 0.1), (3.0, 3.0, 0.1)],  # dy < 0
        [(1.0, 1.0, 0.1), (2.0, 2.0, 0.1), (3.0, 3.0, 2e12)],  # dy above limit
        [(5e-324, 1.0, 0.1), (2.0, 2.0, 0.1), (3.0, 3.0, 0.1)],  # subnormal x
        [(1.0, 5e-324, 0.1), (2.0, 2.0, 0.1), (3.0, 3.0, 0.1)],  # subnormal y
        [(1.0, 1.0, 1e-310), (2.0, 2.0, 0.1), (3.0, 3.0, 0.1)],  # subnormal dy
        [(1.0, 1.0, 0.1), (2.0, 2.0, 0.1), (2e12, 3.0, 0.1)],  # x above limit
    ],
)
def test_invalid_data_is_refused(rows: list[tuple[float, float, float]]) -> None:
    with pytest.raises(ValidationError):
        _inputs(rows)


def test_spread_just_inside_the_limit_is_accepted() -> None:
    # spread 2e-3 >= 1e-9 * 1e6 = 1e-3
    _inputs([(1e6, 1.0, 0.1), (1e6 + 2e-3, 2.0, 0.1), (1e6, 3.0, 0.1)])


def test_count_limits() -> None:
    ok = [(float(i), float(i), 0.1) for i in range(51)]
    _inputs(ok[:50])
    with pytest.raises(ValidationError):
        _inputs(ok)  # 51
    with pytest.raises(ValidationError):
        _inputs(ok[:2])


@pytest.mark.parametrize("bad", [float("nan"), float("inf"), float("-inf")])
@pytest.mark.parametrize("field", ["x", "y", "delta_y"])
def test_non_finite_values_are_refused(bad: float, field: str) -> None:
    pts = [{"x": 1.0, "y": 1.0, "delta_y": 0.1}, {"x": 2.0, "y": 2.0, "delta_y": 0.1}]
    pts.append({"x": 3.0, "y": 3.0, "delta_y": 0.1, field: bad})
    with pytest.raises(ValidationError):
        GraphingInputs.model_validate({"points": pts})


# SUSPECTED CODE GAP: StrictModel is not strict about types, so pydantic's lax mode turns True into
# 1.0 (no Foundations model refuses booleans today). The plan lists booleans as refused.
@pytest.mark.parametrize("field", ["x", "y", "delta_y"])
def test_booleans_are_refused(field: str) -> None:
    pts: list[dict[str, Any]] = [
        {"x": 1.0, "y": 1.0, "delta_y": 0.1},
        {"x": 2.0, "y": 2.0, "delta_y": 0.1},
        {"x": 3.0, "y": 3.0, "delta_y": 0.1, field: True},
    ]
    with pytest.raises(ValidationError):
        GraphingInputs.model_validate({"points": pts})


def test_values_near_1e12_on_a_line_still_fit() -> None:
    # x spread 4000 >= 1e-9 * 1e12 = 1e3. y = x / 2 exactly in floating point; bars 1e-3.
    rows = [(1e12 - 1000.0 * k, 5e11 - 500.0 * k, 1e-3) for k in range(5)]
    res = model.run(_inputs(rows))
    assert res.result.line_fits_all is True
    assert res.result.least_squares.gradient == rel_approx(0.5, 1e-9)  # QR-free closed form
    assert all(c.passed is not False for c in res.checks), res.checks


# ---------------------------------------------------------------- per-run checks


@pytest.mark.parametrize("name", list(PRESETS))
def test_every_decided_check_passes_on_presets(name: str) -> None:
    comp = model.run(GraphingInputs.model_validate(PRESETS[name]))
    by_id = {c.id: c for c in comp.checks}
    assert set(by_id) == {"least_squares_residuals", "extreme_lines_fit", "least_squares_between"}
    assert all(c.passed is not False for c in comp.checks), comp.checks
    assert by_id["least_squares_residuals"].passed is True
    if name == "no_line_fits":
        assert by_id["extreme_lines_fit"].passed is None
        assert by_id["least_squares_between"].passed is None
    else:
        assert by_id["extreme_lines_fit"].passed is True


def test_residual_check_can_fail() -> None:
    x, y, _ = _arrays(_hand_inputs())
    m, c = np.polyfit(x, y, 1)
    good = y - (m * x + c)
    assert model.residual_check(x, y, good).passed is True
    assert model.residual_check(x, y, good + 0.1).passed is False  # sum no longer 0
    assert model.residual_check(x, y, good + 0.05 * (x - x.mean())).passed is False  # not ⟂ x


def test_lines_check_can_fail() -> None:
    x, y, dy = _arrays(_hand_inputs())
    assert model.lines_check(x, y, dy, [(1.99, 0.05)]).passed is True
    assert model.lines_check(x, y, dy, [(1.99, 0.05), (5.0, 0.0)]).passed is False
    assert model.lines_check(x, y, dy, []).passed is None


def test_order_check_can_fail() -> None:
    assert model.order_check(1.5, 2.0, 2.5, True).passed is True
    assert model.order_check(2.2, 2.0, 2.5, True).passed is False  # LS below the minimum
    assert model.order_check(1.5, 2.8, 2.5, True).passed is False  # LS above the maximum
    assert model.order_check(2.2, 2.0, 2.5, False).passed is None  # informational when LS misses


# ---------------------------------------------------------------- pendulum (observed)


def test_pendulum_preset_gives_a_sensible_g() -> None:
    # OBSERVED on made-up data (not a validation of the model): T^2 = (4 pi^2 / g) L, so
    # g = 4 pi^2 / m. The preset was invented near g = 9.81, so a range of 9.4 to 10.3 is
    # expected; this checks the plumbing reads like physics, not the model's correctness.
    res = model.run(GraphingInputs.model_validate(PRESETS["pendulum_linearised"])).result
    g = 4 * math.pi**2 / res.least_squares.gradient
    assert 9.4 < g < 10.3, g
    assert res.line_fits_all is True


# --- Regressions from the whole-step review (2026-12-15) -----------------------------------


def test_far_from_origin_infeasible_data_is_not_reported_as_fitting() -> None:
    # The three points rise by exactly 1000 per 1e3 in x except the last, which is 0.5 high:
    # any line through bars 1 and 2 (±0.01) reaches 2000 ± 0.03 at x₃, so it misses bar 3
    # (2000.5 ± 0.01) by at least 0.46. A slack of 1e-9·|m·x| (about 900 at x = 9e11) once
    # hid that.
    pts = [
        GraphPoint(x=9e11, y=0.0, delta_y=0.01),
        GraphPoint(x=9e11 + 1e3, y=1000.0, delta_y=0.01),
        GraphPoint(x=9e11 + 2e3, y=2000.5, delta_y=0.01),
    ]
    assert model.run(GraphingInputs(points=pts)).result.line_fits_all is False


def test_years_as_x_do_not_fail_the_residual_check() -> None:
    # x = 2000..2010 with a gentle noisy trend: the least-squares identities hold, so every
    # check that can fail passes (a false failure in 86 of 200 sets before x was centred).
    rng = np.random.default_rng(20261215)
    for _ in range(50):
        pts = [
            GraphPoint(x=float(x), y=float(0.3 * (x - 2000) + 1 + rng.normal(0, 0.1)), delta_y=0.2)
            for x in range(2000, 2011)
        ]
        checks = model.run(GraphingInputs(points=pts)).checks
        assert all(c.passed is not False for c in checks)


def test_a_vanishing_x_spread_is_refused() -> None:
    # Sxx underflows to 0 for an x spread near 1e-160; spreads below 1e-100 are refused.
    with pytest.raises(ValidationError):
        GraphingInputs(points=[GraphPoint(x=k * 1e-160, y=float(k), delta_y=0.1) for k in range(3)])
