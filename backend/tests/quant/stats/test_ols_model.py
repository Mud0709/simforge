"""The OLS model on cleaned tables (roadmap 5.4): rows used, refusals, labels and nulls.

Expected values are worked by hand from the CSV text or come from the NIST files; the core's
accuracy is tested in test_ols.py and the diagnostics in test_ols_diagnostics.py.
"""

from __future__ import annotations

import base64
import math
from pathlib import Path

import numpy as np
import pydantic
import pytest

from simforge.quant.profiling.parsing import DatasetError
from simforge.quant.profiling.schemas import SampleSource, UploadSource
from simforge.quant.stats.ols_model import run
from simforge.quant.stats.schemas import OlsRequest

# x = 1..5, y = 2, 4, 5, 4, 5 (the hand-worked regression of test_ols.py) plus a row with a
# missing y and a date column in reverse order for Durbin-Watson.
CSV = (
    "day,x,y,z\n"
    "2024-01-05,1,2,7\n"
    "2024-01-04,2,4,7\n"
    "2024-01-03,3,5,7\n"
    "2024-01-02,4,4,7\n"
    "2024-01-01,5,5,7\n"
    "2024-01-06,6,NA,7\n"
)


def request(text: str = CSV, **kw: object) -> OlsRequest:
    source = UploadSource(kind="upload", content_base64=base64.b64encode(text.encode()).decode())
    fields: dict[str, object] = {"source": source, "response": "y", "predictors": ["x"]}
    fields.update(kw)
    return OlsRequest(**fields)  # type: ignore[arg-type]


def test_listwise_rows_and_the_hand_worked_fit() -> None:
    out = run(request(robust=["HC3", "HC0"]))
    assert (out.fit.n_used, out.fit.n_dropped, out.fit.p, out.fit.df) == (5, 1, 2, 3)
    assert out.robust == ["HC0", "HC3"]  # stored in HC0-HC3 order
    slope = out.coefficients[1]
    assert slope.name == "x"
    assert slope.estimate == pytest.approx(0.6, abs=1e-15)
    assert slope.se == pytest.approx(math.sqrt(0.08), rel=1e-14)
    assert [r.type for r in slope.robust] == ["HC0", "HC3"]
    assert slope.robust[0].se == pytest.approx(math.sqrt(0.0344), rel=1e-13)
    assert out.coefficients[0].name == "(intercept)"
    assert out.fit.r2 == pytest.approx(0.6, abs=1e-15)
    assert out.fit.f == pytest.approx(4.5, rel=1e-14)
    assert (out.fit.f_df1, out.fit.f_df2) == (1, 3)
    assert out.residual_plot is not None
    assert out.residual_plot.residuals == pytest.approx([-0.8, 0.6, 1.0, -0.6, -0.2], abs=1e-14)
    assert out.residual_plot.source_rows == [1, 2, 3, 4, 5]
    assert out.residual_plot.x == [1.0, 2.0, 3.0, 4.0, 5.0]
    assert out.durbin_watson is None
    assert all(c.passed for c in out.checks)


def test_durbin_watson_in_time_order() -> None:
    # In date order the residuals are -0.2, -0.6, 1, 0.6, -0.8: differences -0.4, 1.6, -0.4,
    # -1.4; Σ(Δe)² = 0.16 + 2.56 + 0.16 + 1.96 = 4.84; Σe² = 2.4; d = 4.84 / 2.4.
    out = run(request(time_column="day"))
    assert out.durbin_watson is not None
    assert out.durbin_watson.statistic == pytest.approx(4.84 / 2.4, rel=1e-13)
    assert out.durbin_watson.rows_left_out == 0
    assert out.durbin_watson.time_column.index == 0


def test_refusals() -> None:
    with pytest.raises(pydantic.ValidationError, match="response cannot"):
        request(predictors=["y"])
    with pytest.raises(pydantic.ValidationError, match="only once"):
        request(predictors=["x", "x"])
    with pytest.raises(pydantic.ValidationError, match="only once"):
        request(robust=["HC3", "HC3"])
    with pytest.raises(pydantic.ValidationError):
        request(predictors=[f"c{i}" for i in range(11)])
    with pytest.raises(DatasetError, match=r"^z is constant, so it duplicates the intercept"):
        run(request(predictors=["x", "z"]))
    with pytest.raises(DatasetError, match="not numeric"):
        run(request(predictors=["day"]))
    with pytest.raises(DatasetError, match="not a date column"):
        run(request(time_column="x"))
    with pytest.raises(DatasetError, match="more complete rows than coefficients"):
        run(request(text="x,y\n1,2\n2,3\n"))


def test_predictors_adding_to_a_constant_are_explained() -> None:
    text = "a,b,y\n1,0,1\n0,1,2\n1,0,2\n0,1,4\n1,0,5\n"
    with pytest.raises(DatasetError, match="together add up to a constant"):
        run(request(text=text, predictors=["a", "b"]))


def test_combination_is_named() -> None:
    text = "a,b,c,y\n1,1,2,1\n2,3,5,2\n3,2,5,2\n4,5,9,4\n5,4,9,5\n"
    with pytest.raises(DatasetError, match="combination of the other predictors"):
        run(request(text=text, predictors=["a", "b", "c"]))


def test_wampler1_is_a_perfect_fit_with_nulls_not_errors() -> None:
    nist = Path(__file__).parents[1] / "nist" / "Wampler1.dat"
    lines = nist.read_text().replace("\r", "").split("\n")[60:81]
    rows = [line.split() for line in lines if line.strip()]
    xs = [float(r[1]) for r in rows]
    text = "y,x1,x2,x3,x4,x5\n" + "".join(
        f"{r[0]},{x},{x**2},{x**3},{x**4},{x**5}\n" for r, x in zip(rows, xs, strict=True)
    )
    out = run(request(text=text, predictors=["x1", "x2", "x3", "x4", "x5"], robust=["HC3"]))
    assert out.fit.perfect
    assert out.fit.s == 0.0
    assert out.fit.f is None
    assert out.coefficients[1].estimate == pytest.approx(1.0, rel=1e-14)
    assert all(c.t is None and c.interval_low is None for c in out.coefficients)
    assert all(r.interval_low is None for c in out.coefficients for r in c.robust)
    assert out.residual_plot is None
    assert out.qq is None
    assert out.cooks == []
    assert all(t.statistic is None for t in out.tests)
    assert any("exact" in note for note in out.notes)


def test_the_unequal_spread_sample() -> None:
    out = run(
        OlsRequest(
            source=SampleSource(kind="sample", sample_id="unequal_spread"),
            response="y",
            predictors=["x"],
        )
    )
    slope = out.coefficients[1]
    # The data were made with slope 2 and a spread growing with x: the robust error is larger.
    assert slope.estimate is not None
    assert abs(slope.estimate - 2.0) < 0.2
    assert slope.robust[0].se is not None
    assert slope.se is not None
    assert slope.robust[0].se > 2 * slope.se
    bp = next(t for t in out.tests if t.id == "breusch_pagan")
    assert bp.p_value is None or bp.p_value < 1e-6
    assert len(out.cooks) == 10
    assert out.qq is not None
    assert len(out.qq.theoretical) == 200


def test_no_intercept_labels() -> None:
    out = run(request(intercept=False))
    assert out.fit.r2_kind == "uncentred"
    assert out.fit.f is None
    assert any("uncentred" in note for note in out.notes)
    bp = next(t for t in out.tests if t.id == "breusch_pagan")
    assert bp.statistic is None


def test_worst_request_is_bounded() -> None:
    # 10 predictors and every HC type on 50,000 rows (single digits, so the file stays under the
    # 2 MiB upload limit): the plot keeps at most 5,000 points.
    rng = np.random.default_rng(3)
    data = rng.integers(0, 10, size=(50_000, 11))
    text = "y," + ",".join(f"x{i}" for i in range(10)) + "\n"
    text += "\n".join(",".join(str(v) for v in row) for row in data) + "\n"
    out = run(
        request(
            text=text, predictors=[f"x{i}" for i in range(10)], robust=["HC0", "HC1", "HC2", "HC3"]
        )
    )
    assert out.residual_plot is not None
    assert len(out.residual_plot.fitted) == 5000
    assert out.residual_plot.x is None
    assert out.qq is not None
    assert len(out.qq.theoretical) <= 5000
