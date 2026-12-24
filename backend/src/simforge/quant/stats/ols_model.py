"""Ordinary least squares on a cleaned table, model ``quant.stats.ols`` (roadmap 5.4).

Loads the 5.1 cleaned table, keeps the rows where the response and every predictor are valid
(listwise complete), fits by QR (``ols.py``) and adds residual diagnostics
(``diagnostics.py``). Every inferential number carries its label: the classical errors are exact
under the classical assumptions, the HC errors and the diagnostic tests asymptotic.
"""

from __future__ import annotations

import math
import time
from dataclasses import dataclass

import numpy as np
import numpy.typing as npt

from simforge.core.schemas import Assumption, ModelInfo, ValidationCheck
from simforge.quant.data.clean import show
from simforge.quant.data.explore import every_kth
from simforge.quant.data.explore_model import _position, choose_columns
from simforge.quant.data.order import time_order
from simforge.quant.data.recipe import recipe_sha256
from simforge.quant.data.table import load_table
from simforge.quant.profiling.parsing import DatasetError
from simforge.quant.profiling.schemas import DatasetIdentity, ParseOptions
from simforge.quant.stats import diagnostics as dg
from simforge.quant.stats.correlation import P_FLOOR
from simforge.quant.stats.ols import EPS, OlsFit, RankError, fit, t_interval, t_pvalue
from simforge.quant.stats.schemas import (
    CookRow,
    DiagnosticTest,
    DurbinWatson,
    HcType,
    OlsCoefficient,
    OlsColumn,
    OlsFitSummary,
    OlsRequest,
    QQPlot,
    ResidualPlot,
    RobustEstimate,
)

FloatArray = npt.NDArray[np.float64]
PLOT_CAP = 5000
KAPPA_NOTE = 1e6
NORMAL_EQ_LIMIT = 10.0  # in units of ε·κ (plan D4)

MODEL_INFO = ModelInfo(
    id="quant.stats.ols",
    version="1.0.0",
    name="Linear regression (OLS)",
    description="Least-squares fit of one numeric column on up to 10 others, by QR: "
    "coefficients with classical and robust standard errors, intervals, R² and residual "
    "diagnostics, each labelled by its assumptions.",
)

ASSUMPTIONS: list[Assumption] = [
    Assumption(
        id="classical",
        statement="The classical standard errors, t intervals, p-values and F test are exact "
        "if the linear model is correct (no curve or variable left out that matters) and the "
        "errors are independent, normal and of equal variance. None of this is checked; the "
        "diagnostics speak to it.",
    ),
    Assumption(
        id="robust",
        statement="Robust (HC) standard errors drop the equal-variance assumption; they are "
        "asymptotic (good for large n) and use Student's t on n - p degrees of freedom by "
        "convention. HC3 behaves best in small samples (see the coverage simulation).",
    ),
    Assumption(
        id="independent_rows",
        statement="Every p-value and interval assumes the rows are independent. Rows in time "
        "order usually are not; Durbin-Watson hints at it, and the Series page is "
        "made for such data.",
    ),
    Assumption(
        id="meaning",
        statement="A coefficient is the change in the fitted response per unit of its "
        "predictor with the other predictors held fixed. It describes the data, not a cause, "
        "and is trusted only inside the range of the data.",
    ),
    Assumption(
        id="listwise",
        statement="Only rows where the response and every predictor are valid are used.",
    ),
]

METHOD_NOTE = (
    "Columns scaled by exact powers of two; Householder QR with column pivoting; one refinement "
    "step with an exactly computed residual. Classical covariance s²(XᵀX)⁻¹ = s²R⁻¹R⁻ᵀ; HC0-HC3 "
    "from R⁻¹Qᵀ and the leverages. Tested against all 11 NIST StRD linear regression files, "
    "exact rational least squares, a regression worked by hand and statsmodels."
)

PERFECT_NOTE = (
    "The fit is exact to rounding: there is no scatter left to measure, so no interval or test."
)


@dataclass(frozen=True, slots=True)
class OlsComputation:
    dataset: DatasetIdentity
    options: ParseOptions
    recipe_sha256: str
    recipe_steps: int
    n_rows: int
    response: OlsColumn
    predictors: list[OlsColumn]
    intercept: bool
    confidence: float
    robust: list[HcType]
    coefficients: list[OlsCoefficient]
    fit: OlsFitSummary
    residual_plot: ResidualPlot | None
    qq: QQPlot | None
    cooks: list[CookRow]
    high_leverage: int
    tests: list[DiagnosticTest]
    durbin_watson: DurbinWatson | None
    notes: list[str]
    checks: list[ValidationCheck]
    time_position: int | None
    elapsed_ms: float


def _p(p: float | None) -> tuple[float | None, float | None]:
    if p is not None and p < P_FLOOR:
        return None, P_FLOOR
    return p, None


def _rank_message(err: RankError, names: list[str], intercept: bool) -> str:
    """names are the design's columns in order (the intercept first when there is one)."""
    if err.constant and intercept:
        return f"{show(names[err.column])} is constant, so it duplicates the intercept."
    if intercept and err.column == 0:
        return (
            "The predictors together add up to a constant (such as a dummy for every category, "
            "or shares that sum to 1), so they duplicate the intercept. Remove one of them."
        )
    return (
        f"{show(names[err.column])} is a combination of the other predictors, so its "
        "coefficient is not determined. Remove it or another of them."
    )


def _coefficients(
    f: OlsFit, names: list[str], robust: list[HcType], confidence: float
) -> list[OlsCoefficient]:
    out: list[OlsCoefficient] = []
    for j, name in enumerate(names):
        p, below = _p(t_pvalue(f.t[j], f.df))
        interval = None if f.perfect else t_interval(f.beta[j], f.se[j], f.df, confidence)
        rows: list[RobustEstimate] = []
        for hc in robust:
            se = f.hc_se[hc][j]
            t = f.hc_t[hc][j]
            hp, hbelow = _p(t_pvalue(t, f.df))
            hint = None if f.perfect else t_interval(f.beta[j], se, f.df, confidence)
            rows.append(
                RobustEstimate(
                    type=hc,
                    se=se,
                    t=t,
                    p_value=hp,
                    p_below=hbelow,
                    interval_low=None if hint is None else hint[0],
                    interval_high=None if hint is None else hint[1],
                )
            )
        out.append(
            OlsCoefficient(
                name=name,
                estimate=f.beta[j],
                se=f.se[j],
                t=f.t[j],
                p_value=p,
                p_below=below,
                interval_low=None if interval is None else interval[0],
                interval_high=None if interval is None else interval[1],
                robust=rows,
            )
        )
    return out


def _notes(f: OlsFit, robust: list[HcType]) -> list[str]:
    notes: list[str] = []
    if f.perfect:
        notes.append(PERFECT_NOTE)
    if f.r2 is None:
        notes.append("The response does not vary, so R² is undefined.")
    if f.kappa >= KAPPA_NOTE:
        notes.append(
            f"The predictors are nearly collinear (condition number {f.kappa:.2g}): at least "
            f"{math.log10(f.kappa):.0f} digits of the coefficients are at risk (up to twice "
            "that when the residuals are large), and small changes in the data can move them a "
            "lot."
        )
    if f.leverage_ones:
        notes.append(
            f"{f.leverage_ones} row(s) have leverage 1: the fit passes exactly through them, so "
            "their standardised residuals and Cook's distances are undefined"
            + (" and HC2 and HC3 are not shown." if {"HC2", "HC3"} & set(robust) else ".")
        )
    if f.hc_rounding & set(robust):
        notes.append(
            "A robust standard error is shown as undefined where it cannot be told apart from "
            "rounding error. This happens when every row that decides the coefficient is fitted "
            "exactly (for example a group whose response values are all equal), so t, p and the "
            "interval would be meaningless."
        )
    if f.kappa * EPS > 1e-9 and {"HC2", "HC3"} & set(robust) and not f.leverage_ones:
        notes.append(
            "With this condition number, HC2 and HC3 are unreliable for rows with leverage "
            "close to 1."
        )
    if f.constant_predictor:
        notes.append(
            "There is no intercept, but a predictor is constant and acts as one. R² is still the "
            "uncentred kind, and the F and Breusch-Pagan tests stay off."
        )
    if not f.intercept:
        notes.append(
            "Without an intercept R² is uncentred (1 - RSS/Σy²): it is not comparable with the "
            "usual R², and the F test is not shown."
        )
    if any(v is None for v in f.beta):
        notes.append("A coefficient is too large or small to show as a number (overflow).")
    return notes


def _test(id_: str, name: str, t: dg.Test) -> DiagnosticTest:
    p, below = _p(t.p_value)
    return DiagnosticTest(
        id=id_,
        name=name,
        statistic=t.statistic,
        df=t.df,
        p_value=p,
        p_below=below,
        note=t.note,
    )


def run(request: OlsRequest) -> OlsComputation:
    start = time.perf_counter()
    identity, table = load_table(request.source, request.options, request.recipe)
    if not table.rows:
        raise DatasetError("The cleaned table has no rows: the recipe removed them all.")
    positions = choose_columns(table, [request.response, *request.predictors])
    names = [table.header[i] for i in positions]
    data = [table.numeric(name) for name in names]
    complete = np.logical_and.reduce([valid for _, valid in data])
    rows = np.flatnonzero(complete)
    n = len(rows)
    p = len(request.predictors) + int(request.intercept)
    if n <= p:
        raise DatasetError(
            f"The fit needs more complete rows than coefficients: {n} complete row(s) for "
            f"{p} coefficient(s)."
        )
    y = data[0][0][rows]
    x = np.column_stack([values[rows] for values, _ in data[1:]])
    design_names = (["(intercept)"] if request.intercept else []) + names[1:]
    try:
        f = fit(x, y, request.intercept)
    except RankError as err:
        raise DatasetError(_rank_message(err, design_names, request.intercept)) from err

    time_position: int | None = None
    dw: DurbinWatson | None = None
    if request.time_column is not None:
        time_position = _position(table, request.time_column)
        if table.typing(request.time_column).type != "date":
            raise DatasetError(f"Column {show(request.time_column)!r} is not a date column.")
        dates, date_valid = table.dates(request.time_column)
        order = time_order(dates[rows], date_valid[rows])
        statistic = None if f.perfect else dg.durbin_watson(f.resid_scaled[order])
        dw = DurbinWatson(
            statistic=statistic,
            time_column=OlsColumn(index=time_position, name=request.time_column),
            rows_left_out=int(n - len(order)),
        )

    standardised = dg.standardised_residuals(f)
    cooks = dg.cooks_distance(f, standardised)
    source_rows = np.array([table.source_rows[i] for i in rows], dtype=np.int64)
    top = dg.top_cooks(cooks, source_rows)
    lev = {int(r): float(h) for r, h in zip(source_rows.tolist(), f.leverage.tolist(), strict=True)}

    residual_plot: ResidualPlot | None = None
    qq: QQPlot | None = None
    if not f.perfect:
        shown, k = every_kth(np.ones(n, dtype=bool), PLOT_CAP)
        inv = 1.0 / f.y_scale
        residual_plot = ResidualPlot(
            k=k,
            cap=PLOT_CAP,
            source_rows=[int(source_rows[i]) for i in shown],
            fitted=[float(f.fitted_scaled[i] * inv) for i in shown],
            residuals=[float(f.resid_scaled[i] * inv) for i in shown],
            x=[float(x[i, 0]) for i in shown] if x.shape[1] == 1 else None,
            y=[float(y[i]) for i in shown],
        )
        valid_r = np.sort(np.array([r for r in standardised if r is not None], dtype=np.float64))
        theoretical = dg.blom_positions(len(valid_r))
        picks = dg.every_kth_sorted(len(valid_r), PLOT_CAP)
        qq = QQPlot(
            theoretical=[float(theoretical[i]) for i in picks],
            standardised=[float(valid_r[i]) for i in picks],
            left_out=n - len(valid_r),
        )

    tests = [
        _test("breusch_pagan", "Breusch-Pagan (Koenker)", dg.breusch_pagan(x, f)),
        _test("jarque_bera", "Jarque-Bera", dg.jarque_bera(f)),
    ]
    f_p, f_below = _p(f.f_p)
    summary = OlsFitSummary(
        n_used=n,
        n_dropped=len(table.rows) - n,
        p=f.p,
        df=f.df,
        r2=f.r2,
        r2_kind=f.r2_kind,
        adj_r2=f.adj_r2,
        f=f.f,
        f_df1=f.p - 1 if f.f is not None else None,
        f_df2=f.df if f.f is not None else None,
        f_p=f_p,
        f_p_below=f_below,
        s=f.s,
        kappa=f.kappa,
        perfect=f.perfect,
        leverage_ones=f.leverage_ones,
        constant_predictor=f.constant_predictor,
    )
    lev_sum = math.fsum(f.leverage.tolist())
    lev_bad = abs(lev_sum - f.p) / f.p
    checks = [
        ValidationCheck(
            id="normal_equations",
            label="The normal equations hold at the solution (Xᵀe ≈ 0)",
            value=f.normal_eq,
            threshold=NORMAL_EQ_LIMIT,
            passed=f.normal_eq <= NORMAL_EQ_LIMIT,
            kind="numerical_diagnostic",
            note="max |Xⱼᵀe| / (‖Xⱼ‖‖y‖) on the scaled values, in units of ε·κ (κ the "
            "condition number). Normalised by ‖y‖ because ‖e‖ can be 0.",
        ),
        ValidationCheck(
            id="leverages_consistent",
            label="Leverages lie in [0, 1] and sum to p",
            value=lev_bad,
            threshold=1e-8,
            passed=lev_bad <= 1e-8
            and bool(np.all(f.leverage >= 0.0))
            and bool(np.all(f.leverage <= 1.0 + 1e-12)),
            kind="numerical_diagnostic",
            note="The leverages are the diagonal of a projection onto p dimensions, so their "
            f"sum is p = {f.p} exactly in real arithmetic; shown is the relative difference.",
        ),
    ]
    return OlsComputation(
        dataset=identity,
        options=request.options,
        recipe_sha256=recipe_sha256(request.recipe),
        recipe_steps=len(request.recipe.steps),
        n_rows=len(table.rows),
        response=OlsColumn(index=positions[0], name=names[0]),
        predictors=[
            OlsColumn(index=i, name=nm) for i, nm in zip(positions[1:], names[1:], strict=True)
        ],
        intercept=request.intercept,
        confidence=request.confidence,
        robust=list(request.robust),
        coefficients=_coefficients(f, design_names, list(request.robust), request.confidence),
        fit=summary,
        residual_plot=residual_plot,
        qq=qq,
        cooks=[CookRow(row=r, distance=d, leverage=lev[r]) for r, d in top],
        high_leverage=int(np.sum(f.leverage > 2.0 * f.p / n)),
        tests=tests,
        durbin_watson=dw,
        notes=_notes(f, list(request.robust)),
        checks=checks,
        time_position=time_position,
        elapsed_ms=(time.perf_counter() - start) * 1e3,
    )
