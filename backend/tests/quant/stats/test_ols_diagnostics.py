"""OLS diagnostics (roadmap 5.4) against independent references.

References (plan ROADMAP_5_4_PLAN.md, 4 and 5): Cook's distance by its definition (leave-one-out
refits by NumPy's SVD least squares, a different algorithm from the code's QR), and statsmodels
0.15 as a second, independent implementation of HC0-HC3, Koenker's Breusch-Pagan, Jarque-Bera,
Durbin-Watson and Cook's distance. statsmodels is a dev dependency used only here.
"""

from __future__ import annotations

import numpy as np
import pytest
import statsmodels.api as sm
from scipy import stats
from statsmodels.stats.diagnostic import het_breuschpagan
from statsmodels.stats.stattools import durbin_watson as sm_dw
from statsmodels.stats.stattools import jarque_bera as sm_jb

from simforge.quant.stats.diagnostics import (
    blom_positions,
    breusch_pagan,
    cooks_distance,
    durbin_watson,
    every_kth_sorted,
    jarque_bera,
    standardised_residuals,
    top_cooks,
)
from simforge.quant.stats.ols import fit, t_pvalue

REL = 1e-10  # two independent double-precision implementations of well-conditioned formulas


def unequal_data(n: int = 200, seed: int = 20261210) -> tuple[np.ndarray, np.ndarray]:
    rng = np.random.default_rng(seed)
    x = np.column_stack([rng.lognormal(0.0, 0.7, n), rng.normal(size=n)])
    y = 1.0 + 2.0 * x[:, 0] - 0.5 * x[:, 1] + rng.normal(size=n) * x[:, 0]
    return x, y


def test_cooks_distance_equals_leave_one_out_refits() -> None:
    rng = np.random.default_rng(7)
    x = rng.normal(size=(20, 2))
    y = 0.5 + x @ np.array([1.0, -2.0]) + rng.normal(size=20)
    f = fit(x, y, True)
    cooks = cooks_distance(f, standardised_residuals(f))
    design = np.column_stack([np.ones(20), x])
    full, *_ = np.linalg.lstsq(design, y, rcond=None)
    s2 = float(np.sum((y - design @ full) ** 2)) / (20 - 3)
    for i in range(20):
        keep = np.arange(20) != i
        b_i, *_ = np.linalg.lstsq(design[keep], y[keep], rcond=None)
        expected = float(np.sum((design @ full - design @ b_i) ** 2)) / (3 * s2)
        assert cooks[i] == pytest.approx(expected, rel=1e-9)


def test_against_statsmodels() -> None:
    x, y = unequal_data()
    f = fit(x, y, True)
    design = sm.add_constant(x)
    for hc in ("HC0", "HC1", "HC2", "HC3"):
        res = sm.OLS(y, design).fit(cov_type=hc, use_t=True)
        assert f.hc_se[hc] == pytest.approx(list(res.bse), rel=REL)
        ours = [t_pvalue(t, f.df) for t in f.hc_t[hc]]
        assert ours == pytest.approx(list(res.pvalues), rel=1e-8)
    plain = sm.OLS(y, design).fit()
    assert f.se == pytest.approx(list(plain.bse), rel=REL)
    assert f.f == pytest.approx(plain.fvalue, rel=REL)
    assert f.f_p == pytest.approx(plain.f_pvalue, rel=1e-8)
    assert f.r2 == pytest.approx(plain.rsquared, rel=REL)
    assert f.adj_r2 == pytest.approx(plain.rsquared_adj, rel=REL)
    # Koenker's studentised Breusch-Pagan (statsmodels' default, robust=True).
    lm, lm_p, _, _ = het_breuschpagan(plain.resid, design)
    bp = breusch_pagan(x, f)
    assert bp.statistic == pytest.approx(lm, rel=1e-9)
    assert bp.p_value == pytest.approx(lm_p, rel=1e-8)
    assert bp.df == 2
    jb, jb_p, _, _ = sm_jb(plain.resid)
    ours_jb = jarque_bera(f)
    assert ours_jb.statistic == pytest.approx(jb, rel=1e-9)
    assert ours_jb.p_value == pytest.approx(jb_p, rel=1e-8)
    assert durbin_watson(f.resid_scaled) == pytest.approx(sm_dw(plain.resid), rel=REL)
    influence = plain.get_influence()
    assert cooks_distance(f, standardised_residuals(f)) == pytest.approx(
        list(influence.cooks_distance[0]), rel=1e-9
    )
    assert standardised_residuals(f) == pytest.approx(
        list(influence.resid_studentized_internal), rel=1e-9
    )


def test_top_cooks_orders_by_size_then_row() -> None:
    rows = np.array([10, 11, 12, 13], dtype=np.int64)
    assert top_cooks([0.5, None, 0.5, 0.9], rows, k=2) == [(13, 0.9), (10, 0.5)]


def test_perfect_fit_and_zero_spread_give_nulls() -> None:
    x = np.array([1.0, 2.0, 3.0, 4.0])
    exact = fit(x[:, None], 1.0 + 2.0 * x, True)
    assert exact.perfect
    assert jarque_bera(exact).statistic is None
    assert breusch_pagan(x[:, None], exact).statistic is None
    assert all(r is None for r in standardised_residuals(exact))
    # No intercept: x = -1, 0, 1 and y = x + 5 leave e = 5, 5, 5: no spread about the mean.
    xs = np.array([-1.0, 0.0, 1.0])
    flat = fit(xs[:, None], xs + 5.0, False)
    assert flat.resid_scaled == pytest.approx([flat.resid_scaled[0]] * 3, rel=1e-15)
    jb = jarque_bera(flat)
    assert jb.statistic is None
    assert jb.note is not None
    assert breusch_pagan(xs[:, None], flat).statistic is None  # no intercept


def test_constant_squared_residuals_null_breusch_pagan() -> None:
    # Residuals +-1 alternate exactly, so e² is constant: Koenker's auxiliary R² is 0/0.
    x = np.array([0.0, 0.0, 1.0, 1.0])
    y = np.array([1.0, -1.0, 3.0, 1.0])  # fitted 0 and 2, e = 1, -1, 1, -1
    f = fit(x[:, None], y, True)
    assert breusch_pagan(x[:, None], f).statistic is None


def test_durbin_watson_by_hand() -> None:
    # e = 1, -1, 1, -1: Σ(Δe)² = 3·4 = 12, Σe² = 4, d = 3 (negative lag-1 correlation).
    assert durbin_watson(np.array([1.0, -1.0, 1.0, -1.0])) == pytest.approx(3.0, rel=1e-15)
    assert durbin_watson(np.zeros(3)) is None


def test_blom_positions_and_subset() -> None:
    # (i - 0.375)/(m + 0.25) for m = 3: 0.1923, 0.5, 0.8077; the middle quantile is 0.
    q = blom_positions(3)
    assert q[1] == 0.0
    assert q[0] == pytest.approx(stats.norm.ppf(0.625 / 3.25), rel=1e-15)
    assert q[2] == pytest.approx(-q[0], rel=1e-15)
    assert list(every_kth_sorted(5, 10)) == [0, 1, 2, 3, 4]
    # m = 10,001, cap 5,000: k = ceil(10,000 / 4,999) = 3; 0, 3, ..., 9,999 is 3,334 positions,
    # and the last (10,000) is appended: 3,335.
    picks = every_kth_sorted(10_001, 5_000)
    assert picks[0] == 0
    assert picks[-1] == 10_000
    assert len(picks) == 3_335
