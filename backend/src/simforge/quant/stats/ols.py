"""Ordinary least squares by QR with one refinement step (roadmap 5.4).

Pure functions on NumPy arrays holding the complete rows (response and every predictor valid).

Method (plan ROADMAP_5_4_PLAN.md, "Solving"): every column of X and y is multiplied by an exact
power of two so that entries are at most about 1 (norms by ``scipy.linalg.norm``, which does not
overflow); Householder QR with column pivoting (LAPACK ``dgeqp3``); b from R b = Qᵀy; then one
refinement step with an exactly computed residual (Dekker's two-product with Veltkamp splitting,
each row summed by ``math.fsum``). The normal equations XᵀX are never formed. Everything
scale-free (t, p, R², F, leverage, residual shapes) is computed on the scaled values; only the
coefficients, standard errors and s are unscaled, by exact multiplications by powers of two.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np
import numpy.typing as npt
from scipy import linalg, stats

FloatArray = npt.NDArray[np.float64]
EPS = 2.0**-52
LEVERAGE_ONE = 1.0 - 1e-8  # a leverage at or above this counts as 1 (the row is fitted exactly)
HC_TYPES = ("HC0", "HC1", "HC2", "HC3")
# A spread of squares at most (8ε)²·Σy² is rounding, not data: decimal inputs on an exact line
# measured at most 2.2·ε²·Σy² (3,000 random lines, n up to 20,000), so 8ε leaves a margin of 29.
ROUNDING = 8.0 * EPS
_SPLIT = 134217729.0  # 2^27 + 1, Veltkamp's splitter for doubles


class RankError(ValueError):
    """A design column is (nearly) a combination of the others. ``column`` indexes X's columns
    (0 = the intercept when there is one); ``constant`` says the column is constant. With an
    intercept, column 0 means the predictors together add up to a constant."""

    def __init__(self, column: int, constant: bool) -> None:
        super().__init__(f"column {column} is not determined")
        self.column = column
        self.constant = constant


@dataclass(frozen=True)
class OlsFit:
    n: int
    p: int
    df: int
    intercept: bool
    constant_predictor: bool  # no intercept, but a predictor is constant (acts as one)
    beta: list[float | None]  # unscaled; None if unscaling overflowed
    se: list[float | None]  # classical
    t: list[float | None]  # scale-free; None at a perfect fit
    hc_se: dict[str, list[float | None]]  # unscaled, per HC type
    hc_t: dict[str, list[float | None]]
    s: float | None  # residual standard deviation, unscaled
    perfect: bool
    hc_rounding: frozenset[str]  # HC types with a coefficient whose variance is only rounding
    r2: float | None
    r2_kind: str  # "centred" or "uncentred"
    adj_r2: float | None
    f: float | None
    f_p: float | None
    kappa: float
    leverage: FloatArray
    leverage_ones: int
    resid_scaled: FloatArray  # residuals in scaled units (shapes only; unscale by 1/y_scale)
    fitted_scaled: FloatArray
    y_scale: float
    normal_eq: float  # max |Xⱼᵀe| / (‖Xⱼ‖‖y‖) on scaled values, in units of ε·κ (0 if y = 0)


def _pow2_scale(biggest: float) -> float:
    """2^-e with 2^(e-1) <= biggest < 2^e, so biggest * scale lies in [0.5, 1); 1 for 0."""
    if biggest == 0.0 or not math.isfinite(biggest):
        return 1.0
    e = math.frexp(biggest)[1]
    return math.ldexp(1.0, max(-1022, min(1023, -e)))


def _split(a: FloatArray) -> tuple[FloatArray, FloatArray]:
    c = _SPLIT * a
    hi = c - (c - a)
    return hi, a - hi


def exact_residual(x: FloatArray, y: FloatArray, b: FloatArray) -> FloatArray:
    """y - X b with every product exact (Dekker) and each row summed by ``math.fsum``.

    Exact while |x|, |b| are well below 1e300 and products above about 2^-969 (the caller scales
    entries to at most about 1, so a lost bit is an absolute error below 1e-300)."""
    a = -x
    bb = np.broadcast_to(b, x.shape)
    prod = a * bb
    ah, al = _split(a)
    bh, bl = _split(np.ascontiguousarray(bb))
    err = ((ah * bh - prod) + ah * bl + al * bh) + al * bl
    terms = np.column_stack([y, prod, err])
    return np.array([math.fsum(row) for row in terms.tolist()], dtype=np.float64)


def _refined_rows(x: FloatArray, m: FloatArray) -> FloatArray:
    """The rows of M = (XᵀX)⁻¹Xᵀ, refined: M X = I holds for the true M, so M + (I - M X) M
    removes the error that grows with the condition number (I - M X computed exactly)."""
    for _ in range(2):
        gap = np.array(
            [exact_residual(x.T, e, row) for e, row in zip(np.eye(len(m)), m, strict=True)]
        )
        m = m + gap @ m
    return m


def _unscale(value: float, factor: float) -> float | None:
    out = value * factor
    return out if math.isfinite(out) else None


def fit(predictors: FloatArray, y: FloatArray, intercept: bool) -> OlsFit:
    """Least squares of y on the predictors (n x k), with an intercept column first if asked."""
    n = len(y)
    x = np.column_stack([np.ones(n), predictors]) if intercept else np.asarray(predictors)
    p = x.shape[1]
    if n <= p:
        raise ValueError("needs more complete rows than coefficients")
    cx = np.array([_pow2_scale(float(linalg.norm(x[:, j]))) for j in range(p)])
    cy = _pow2_scale(float(np.max(np.abs(y)))) if n else 1.0
    xs = x * cx
    ys = y * cy

    q, r, perm = linalg.qr(xs, mode="economic", pivoting=True)
    diag = np.abs(np.diag(r))
    tol = max(n, p) * EPS * diag[0] if p else 0.0
    for k in range(p):
        if diag[k] <= tol:
            if intercept:
                # Pivoting often leaves the intercept for last: name a constant predictor first,
                # and report column 0 (not constant) when predictors only add up to a constant.
                for j in range(1, p):
                    if np.all(x[:, j] == x[0, j]):
                        raise RankError(j, True)
            col = int(perm[k])
            if intercept and col == 0:
                raise RankError(0, False)
            column = x[:, col]
            raise RankError(col, bool(np.all(column == column[0])))

    def solve(rhs: FloatArray) -> FloatArray:
        bs = linalg.solve_triangular(r, q.T @ rhs)
        out = np.empty(p)
        out[perm] = bs
        return out

    b = solve(ys)
    resid = exact_residual(xs, ys, b)
    if np.all(np.isfinite(resid)):
        b = b + solve(resid)
        resid = exact_residual(xs, ys, b)
    fitted = ys - resid

    df = n - p
    rss = math.fsum((resid * resid).tolist())
    sumy2 = math.fsum((ys * ys).tolist())
    perfect = rss <= ROUNDING**2 * sumy2
    if perfect:
        rss = 0.0
    s2 = rss / df

    sv = linalg.svdvals(r)
    kappa = float(sv[0] / sv[-1])
    rinv = linalg.solve_triangular(r, np.eye(p))
    m = np.empty((p, n))
    m[perm] = rinv @ q.T  # rows: (XᵀX)⁻¹Xᵀ in the original column order
    var_unit = np.sum(m * m, axis=1)  # diag of (XᵀX)⁻¹ in scaled units
    leverage = np.sum(q * q, axis=1)
    ones = leverage >= LEVERAGE_ONE

    with np.errstate(over="ignore"):  # an infinite factor becomes None in _unscale
        factor = cx / cy  # beta = b_scaled * cx / cy
    beta = [_unscale(float(b[j]), float(factor[j])) for j in range(p)]
    se_scaled = np.sqrt(s2 * var_unit)
    se = [_unscale(float(se_scaled[j]), float(factor[j])) for j in range(p)]
    t: list[float | None] = (
        [None] * p if perfect else [float(b[j] / se_scaled[j]) for j in range(p)]
    )

    e2 = np.zeros(n) if perfect else resid * resid
    one_minus_h = 1.0 - leverage
    weights: dict[str, FloatArray | None] = {
        "HC0": e2,
        "HC2": None if ones.any() else e2 / one_minus_h,
        "HC3": None if ones.any() else e2 / (one_minus_h * one_minus_h),
    }
    known: list[bool] = []
    hc_se: dict[str, list[float | None]] = {}
    hc_t: dict[str, list[float | None]] = {}
    hc0_scaled: FloatArray | None = None
    # A coefficient whose rows are all fitted exactly (a group with equal y values) has a robust
    # variance of 0, but its residuals come out as rounding noise. noise_j is the SE that rounding
    # alone can produce: residuals wrong by u_i = 8 eps (|y_i| + |x_i|.|b|), and entries of the
    # projection row m_j wrong by 8 eps ||m_j||. At or below it the SE says nothing: None.
    # The computed m_j is worse than that by up to the condition number, so an SE inside the
    # wider band is judged again with rows refined to 8 eps ||m_j|| (``_refined_rows``).
    u2 = (ROUNDING * (np.abs(ys) + np.abs(xs) @ np.abs(b))) ** 2
    refined: FloatArray | None = None
    hc_rounding: set[str] = set()
    for name in HC_TYPES:
        if name == "HC1":
            assert hc0_scaled is not None
            se_hc: FloatArray | None = hc0_scaled * math.sqrt(n / df)
        else:
            w = weights[name]
            se_hc = None if w is None else np.sqrt((m * m) @ w)
        if name == "HC0":
            hc0_scaled = se_hc
        if se_hc is None:
            hc_se[name] = [None] * p
            hc_t[name] = [None] * p
            continue
        if perfect:
            hc_se[name] = [0.0] * p
            hc_t[name] = [None] * p
            continue
        if name != "HC1":  # HC1 is a multiple of HC0
            w = weights[name]
            assert w is not None
            slack = u2 / one_minus_h ** {"HC0": 0, "HC2": 1, "HC3": 2}[name]
            spread = ROUNDING**2 * var_unit * math.fsum(w.tolist())
            wide = np.sqrt((m * m) @ slack + kappa**2 * spread)
            known = [bool(v) for v in se_hc > wide]
            if not all(known):
                if refined is None:
                    refined = _refined_rows(xs, m)
                sharp = np.sqrt((refined * refined) @ w)
                floor = np.sqrt((refined * refined) @ slack + spread)
                known = [k or bool(sharp[j] > floor[j]) for j, k in enumerate(known)]
        if not all(known):
            hc_rounding.add(name)
        hc_se[name] = [
            _unscale(float(se_hc[j]), float(factor[j])) if known[j] else None for j in range(p)
        ]
        hc_t[name] = [float(b[j] / se_hc[j]) if known[j] else None for j in range(p)]

    constant_predictor = not intercept and any(bool(np.all(x[:, j] == x[0, j])) for j in range(p))
    if intercept:
        mean = math.fsum(ys.tolist()) / n
        dev = ys - mean
        dev = dev - math.fsum(dev.tolist()) / n
        tss = math.fsum((dev * dev).tolist())
        kind = "centred"
        i = 1
    else:
        tss = sumy2
        kind = "uncentred"
        i = 0
    # A response whose spread is at rounding level (relative to Σy²) is constant: R² undefined.
    constant_response = tss <= ROUNDING**2 * sumy2
    r2 = None if constant_response else 1.0 - rss / tss
    adj = None if r2 is None else 1.0 - (1.0 - r2) * (n - i) / df
    f = f_p = None
    if intercept and p >= 2 and not perfect and not constant_response:
        f = ((tss - rss) / (p - 1)) / s2
        f_p = float(stats.f.sf(f, p - 1, df))

    ynorm = float(linalg.norm(ys))
    normal_eq = 0.0
    if ynorm > 0.0:
        xte = np.abs(xs.T @ resid)
        colnorm = np.array([float(linalg.norm(xs[:, j])) for j in range(p)])
        normal_eq = float(np.max(xte / (colnorm * ynorm))) / (EPS * kappa)

    s_scaled = math.sqrt(s2)
    return OlsFit(
        n=n,
        p=p,
        df=df,
        intercept=intercept,
        constant_predictor=constant_predictor,
        beta=beta,
        se=se,
        t=t,
        hc_se=hc_se,
        hc_t=hc_t,
        s=_unscale(s_scaled, 1.0 / cy),
        perfect=perfect,
        hc_rounding=frozenset(hc_rounding),
        r2=r2,
        r2_kind=kind,
        adj_r2=adj,
        f=f,
        f_p=f_p,
        kappa=kappa,
        leverage=leverage,
        leverage_ones=int(ones.sum()),
        resid_scaled=resid,
        fitted_scaled=fitted,
        y_scale=cy,
        normal_eq=normal_eq,
    )


def t_pvalue(t: float | None, df: int) -> float | None:
    """Two-sided p for 'coefficient = 0' from Student's t on df degrees of freedom."""
    if t is None or not math.isfinite(t):
        return None
    return float(min(1.0, 2.0 * stats.t.sf(abs(t), df)))


def t_interval(
    beta: float | None, se: float | None, df: int, confidence: float
) -> tuple[float, float] | None:
    if beta is None or se is None:
        return None
    half = float(stats.t.ppf(0.5 + confidence / 2, df)) * se
    low, high = beta - half, beta + half
    if not (math.isfinite(low) and math.isfinite(high)):
        return None
    return (low, high)
