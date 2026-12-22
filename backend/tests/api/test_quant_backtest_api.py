"""Backtest API (roadmap 6.1, slice 2; plan D4, D6, D7-D11): every refusal, the periods-per-year
suggestion, stored data, replay, the per-run checks on the samples, and hand-worked uploads.

Expected values come from hand reasoning on small uploads (closed forms), never from the
model's own output.
"""

from __future__ import annotations

import base64
import datetime as dt
import math
from typing import Any

import pytest
from fastapi.testclient import TestClient

URL = "/api/v1/quant/backtest/run"
LOG = "/api/v1/experiments"
EPS = 2.0**-52
MOMENTUM_1 = {"kind": "momentum", "lookback": 1}
STRATEGIES: list[dict[str, Any]] = [
    {"kind": "buy_and_hold"},
    {"kind": "ma_crossover", "fast": 10, "slow": 50},
    {"kind": "momentum", "lookback": 20},
    {"kind": "mean_reversion", "window": 20, "entry": 1.0},
]
PRICE_SAMPLES = ["momentum_prices", "mean_reverting_prices", "random_walk_prices"]


def dated(values: list[float], step_days: int = 1, start: dt.date = dt.date(1999, 1, 4)) -> bytes:
    """A CSV with secret column names, a date every ``step_days`` days and a label column."""
    rows = "".join(
        f"{start + dt.timedelta(days=step_days * t)},{v!r},lbl{t}\n" for t, v in enumerate(values)
    )
    return ("secret_day,secret_price,secret_label\n" + rows).encode()


def plain(values: list[float]) -> bytes:
    return ("v\n" + "".join(f"{v!r}\n" for v in values)).encode()


def upload(data: bytes, **extra: Any) -> dict[str, Any]:
    body: dict[str, Any] = {
        "source": {"kind": "upload", "content_base64": base64.b64encode(data).decode()},
        "column": "secret_price",
        "time_column": "secret_day",
        "strategy": MOMENTUM_1,
    }
    body.update(extra)
    return body


def bare(values: list[float], **extra: Any) -> dict[str, Any]:
    """An upload without a date column (so periods_per_year is given)."""
    return upload(plain(values), column="v", time_column=None, periods_per_year=252, **extra)


def sample(sample_id: str, **extra: Any) -> dict[str, Any]:
    body: dict[str, Any] = {
        "source": {"kind": "sample", "sample_id": sample_id},
        "column": "price",
        "time_column": "date",
    }
    body.update(extra)
    return body


def ok(client: TestClient, body: dict[str, Any]) -> dict[str, Any]:
    r = client.post(URL, json=body)
    assert r.status_code == 200, r.text
    out: dict[str, Any] = r.json()
    return out


def refused(client: TestClient, body: dict[str, Any] | str) -> str:
    """POST with saving on; assert a 422 and an empty log; return the message text."""
    if isinstance(body, str):
        r = client.post(URL, content=body, headers={"Content-Type": "application/json"})
    else:
        r = client.post(URL, json={**body, "save_experiment": True})
    assert r.status_code == 422, r.text
    assert client.get(LOG).json() == []  # nothing stored for a refused request
    return r.text


RISING = [100.0 + t for t in range(40)]  # P_t = 100 + t, n = 40


# ---------------------------------------------------------------- refusals (plan D7, D4)


def test_prices_at_or_below_zero_are_refused_with_the_count_and_first_row(
    client: TestClient,
) -> None:
    values = list(RISING)
    values[10] = 0.0  # position 10 = data row 11 (1-based, header not counted)
    values[20] = -5.0
    text = refused(client, upload(dated(values)))
    assert "above 0" in text
    assert "2 value(s)" in text
    assert "data row 11" in text
    assert "secret" not in text.replace("'secret_price'", "")  # names only the column asked


def test_fewer_than_30_periods_is_refused(client: TestClient) -> None:
    # Momentum L = 1: f = 1, m = n - f - 2 = n - 3. n = 32 gives 29 periods.
    text = refused(client, bare(RISING[:32]))
    assert "Only 29 period(s)" in text
    assert "at least 30" in text
    # n = 33 gives exactly 30: accepted (the boundary).
    assert ok(client, bare(RISING[:33]))["resolved"]["periods"] == 30
    # MA crossover: f = slow - 1 = 9, so n = 40 gives m = 40 - 9 - 2 = 29.
    ma = {"kind": "ma_crossover", "fast": 2, "slow": 10}
    assert "Only 29 period(s)" in refused(client, bare(RISING, strategy=ma))
    # Mean reversion: f = w - 1 = 7, so n = 40 gives m = 31: accepted.
    mr = {"kind": "mean_reversion", "window": 8, "entry": 1.0}
    assert ok(client, bare(RISING, strategy=mr))["resolved"]["periods"] == 31


def test_no_periods_per_year_without_a_date_column_is_refused(client: TestClient) -> None:
    body = upload(plain(RISING), column="v", time_column=None)
    assert "periods_per_year" in refused(client, body)


@pytest.mark.parametrize(
    "bad",
    [
        {"strategy": {"kind": "ma_crossover", "fast": 20, "slow": 20}},  # fast = slow
        {"strategy": {"kind": "ma_crossover", "fast": 30, "slow": 20}},  # fast > slow
        {"strategy": {"kind": "ma_crossover", "fast": 1, "slow": 20}},
        {"strategy": {"kind": "ma_crossover", "fast": 2, "slow": 1001}},
        {"strategy": {"kind": "momentum", "lookback": 0}},
        {"strategy": {"kind": "momentum", "lookback": 1001}},
        {"strategy": {"kind": "mean_reversion", "window": 4, "entry": 1.0}},
        {"strategy": {"kind": "mean_reversion", "window": 1001, "entry": 1.0}},
        {"strategy": {"kind": "mean_reversion", "window": 20, "entry": 0.2}},
        {"strategy": {"kind": "mean_reversion", "window": 20, "entry": 5.01}},
        {"strategy": {"kind": "mean_reversion", "window": 20}},  # entry required
        # strict integers: a string or a float is not a window
        {"strategy": {"kind": "momentum", "lookback": "20"}},
        {"strategy": {"kind": "momentum", "lookback": 20.0}},
        {"strategy": {"kind": "mean_reversion", "window": 20.0, "entry": 1.0}},
        {"strategy": {"kind": "ma_crossover", "fast": "5", "slow": 20}},
        {"periods_per_year": "252"},
        {"periods_per_year": 252.0},
        {"periods_per_year": 0},
        {"periods_per_year": 100_001},
        {"cost_bps": -0.01},
        {"cost_bps": 500.01},
        {"strategy": {"kind": "pairs"}},  # unknown kind
        {"strategy": {"lookback": 5}},  # no kind
        {"strategy": {"kind": "momentum", "lookback": 5, "extra": 1}},  # extra field
        {"direction": "short_only"},
        {"secret_extra": 1},  # extra top-level field
        {"column": ""},
    ],
)
def test_schema_refusals(client: TestClient, bad: dict[str, Any]) -> None:
    refused(client, upload(dated(RISING), **bad))


@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
@pytest.mark.parametrize("field", ["cost_bps", "entry"])
def test_non_finite_numbers_are_refused(client: TestClient, literal: str, field: str) -> None:
    # JSON has no NaN or Infinity: they are sent as bare tokens, as a lenient client would.
    file = base64.b64encode(dated(RISING)).decode()
    entry = literal if field == "entry" else "1.0"
    cost = literal if field == "cost_bps" else "10"
    raw = (
        f'{{"source": {{"kind": "upload", "content_base64": "{file}"}}, '
        '"column": "secret_price", "time_column": "secret_day", '
        f'"strategy": {{"kind": "mean_reversion", "window": 5, "entry": {entry}}}, '
        f'"cost_bps": {cost}, "save_experiment": true}}'
    )
    refused(client, raw)


def test_cost_bounds_are_inclusive(client: TestClient) -> None:
    # 0 and 500 are inside the stated range 0-500 (D3).
    for cost in (0.0, 500.0):
        assert ok(client, upload(dated(RISING), cost_bps=cost))["settings"]["cost_bps"] == cost


# ---------------------------------------------------------------- periods per year (D7)


@pytest.mark.parametrize("sample_id", ["momentum_prices", "mean_reverting_prices"])
def test_business_day_samples_suggest_252(client: TestClient, sample_id: str) -> None:
    resolved = ok(client, sample(sample_id, strategy=MOMENTUM_1))["resolved"]
    assert (resolved["periods_per_year"], resolved["periods_per_year_source"]) == (252, "dates")


def test_calendar_days_suggest_365(client: TestClient) -> None:
    # random_walk_prices has a date every calendar day: 5 of 7 weekdays (71 %) < 95 %.
    resolved = ok(client, sample("random_walk_prices", strategy=MOMENTUM_1))["resolved"]
    assert (resolved["periods_per_year"], resolved["periods_per_year_source"]) == (365, "dates")


def test_monthly_upload_suggests_12(client: TestClient) -> None:
    # The first of each month: gaps 28-31 days, so the median lies in [30, 31] and
    # 365.25 / median is in [11.8, 12.2], rounding to 12.
    months = [dt.date(1999 + i // 12, i % 12 + 1, 1) for i in range(40)]
    rows = "".join(f"{d},{v!r},x\n" for d, v in zip(months, RISING, strict=True))
    data = ("secret_day,secret_price,secret_label\n" + rows).encode()
    resolved = ok(client, upload(data))["resolved"]
    assert (resolved["periods_per_year"], resolved["periods_per_year_source"]) == (12, "dates")


def test_weekly_upload_suggests_52(client: TestClient) -> None:
    # Every 7 days: 365.25 / 7 = 52.18, rounding to 52.
    resolved = ok(client, upload(dated(RISING, step_days=7)))["resolved"]
    assert (resolved["periods_per_year"], resolved["periods_per_year_source"]) == (52, "dates")


def test_a_given_value_wins(client: TestClient) -> None:
    out = ok(client, sample("momentum_prices", strategy=MOMENTUM_1, periods_per_year=12))
    assert (out["resolved"]["periods_per_year"], out["resolved"]["periods_per_year_source"]) == (
        12,
        "given",
    )
    assert out["settings"]["periods_per_year"] == 12


# ---------------------------------------------------------------- hand-worked uploads


def test_rising_prices_momentum_equals_buy_and_hold_by_hand(client: TestClient) -> None:
    """P_t = 100 + t, t = 0..39; momentum L = 1, long only, cost 0.

    By hand: s_0 = 0 and s_t = +1 for t >= 1 (each price beats the one before), so f = 1 and
    w_t = s_{t-1} is 0 for t <= 1 and +1 from t = 2. The span is t = f + 2 = 3 .. 39
    (m = 37), equity 1 at close f + 1 = 2. Long every period: E_end = P_39 / P_2 = 139 / 102.
    One trade (tau_3 = |w_2 - w_1| = 1). The benchmark (long from close f + 1 = 2) is the same
    closed form (1 - c) P_39 / P_2. Every period's return is positive, so the hit rate is 1 and
    the drawdown is 0.
    """
    out = ok(client, upload(dated(RISING), cost_bps=0.0))
    resolved = out["resolved"]
    assert resolved["n"] == 40
    assert resolved["first_signal"] == 1
    assert resolved["periods"] == 37
    assert resolved["start"]["period"] == 2
    assert resolved["start"]["source_row"] == 3  # position 2 = data row 3
    assert resolved["start"]["date"].startswith("1999-01-06")
    assert resolved["end"]["period"] == 39
    expected = 139 / 102 - 1
    # Tolerance: m = 37 ratios and 37 products, each one rounding of at most eps relative,
    # bounded by gamma(4m + 3) relative on the equity (the plan's bound, D8 iii); the subtraction
    # of 1 then adds at most eps * E_end absolutely. 1e-13 absolute is above that (about 2.4e-14).
    s, b = out["strategy"], out["benchmark"]
    assert math.isclose(s["total_return"], expected, rel_tol=0, abs_tol=1e-13)
    assert math.isclose(b["total_return"], expected, rel_tol=0, abs_tol=1e-13)
    assert s["trades"] == 1
    assert s["exposure"] == 1.0
    assert s["hit_rate"] == 1.0
    # Every equity factor is a rounded ratio > 1, and rounding is monotone, so equity never
    # falls: drawdown exactly 0.
    assert s["max_drawdown"] == 0.0
    assert out["ruined"] is None
    # c* = sum(g) / sum(tau (1 + g)) = sum_{t=3}^{39} 1/(99 + t) / (103/102), about
    # ln(139/102) * 102/103 = 0.31: far above the 500 bps (0.05) range, so not a number.
    assert s["break_even_status"] == "above_range"
    assert s["break_even_bps"] is None


def test_rising_prices_with_cost_pays_it_once(client: TestClient) -> None:
    # Same path at c = 10 bps: one unit traded at close 2, so E_end = (1 - 0.001) * 139 / 102
    # for the strategy and the benchmark alike (D3, D4).
    out = ok(client, upload(dated(RISING), cost_bps=10.0))
    expected = 0.999 * 139 / 102 - 1
    for side in ("strategy", "benchmark"):
        assert math.isclose(out[side]["total_return"], expected, rel_tol=0, abs_tol=1e-13)
    # Turnover per year: one unit over m = 37 periods, times q = 365 (calendar days) per year.
    assert out["resolved"]["periods_per_year"] == 365
    assert math.isclose(out["strategy"]["turnover"], 365 / 37, rel_tol=4 * EPS)


FALL_THEN_DOUBLE = [200.0 - t for t in range(35)] + [332.0, 333.0, 334.0, 335.0, 336.0]
# P_0..P_34 = 200 .. 166 (falling), P_35 = 332 = 2 * P_34, then 333 .. 336. n = 40.


def test_a_short_through_a_doubling_is_ruined_at_that_period(client: TestClient) -> None:
    """Momentum L = 1, long_short: s_t = -1 for 1 <= t <= 34 (falling), so the position held over
    period 35 is w_34 = s_33 = -1. The ratio P_35 / P_34 = 2 exactly, so 1 + g = 1 - (2 - 1) = 0:
    ruin at period 35 (D6), data row 36, date 1999-01-04 + 35 days = 1999-02-08. Equity is 0
    from there, so the total return is exactly -1."""
    out = ok(client, upload(dated(FALL_THEN_DOUBLE), direction="long_short", cost_bps=0.0))
    ruined = out["ruined"]
    assert ruined is not None
    assert ruined["period"] == 35
    assert ruined["source_row"] == 36
    assert ruined["date"].startswith("1999-02-08")
    s = out["strategy"]
    assert s["total_return"] == -1.0
    assert s["break_even_status"] == "ruined"
    assert any("ruined" in note for note in out["notes"])
    plot = out["plot"]
    after = [e for p, e in zip(plot["positions"], plot["equity"], strict=True) if p >= 35]
    assert after
    assert all(e == 0.0 for e in after)
    # The short gained over the fall before: equity at close 34 is above 1.
    before = dict(zip(plot["positions"], plot["equity"], strict=True))
    assert before[34] > 1.0


def test_long_only_never_ruins_and_holds_after_the_jump(client: TestClient) -> None:
    """Same prices, long only: short signals become 0, so the strategy is flat over the fall.
    s_35 = +1 (332 > 166) is traded at close 36 (one-bar delay, D2): w_36 = +1, held over
    periods 37..39, so E_end = P_39 / P_36 = 336 / 333 at cost 0; one trade; exposure 3/37.
    (The jump itself, period 35, is missed: the signal sees it only at its close.)"""
    out = ok(client, upload(dated(FALL_THEN_DOUBLE), direction="long_only", cost_bps=0.0))
    assert out["ruined"] is None
    s = out["strategy"]
    # Three ratios and a few products: within gamma(15) * 1.01 ~ 4e-15 absolute; 1e-14 is above.
    assert math.isclose(s["total_return"], 336 / 333 - 1, rel_tol=0, abs_tol=1e-14)
    assert s["trades"] == 1
    assert math.isclose(s["exposure"], 3 / 37, rel_tol=EPS)
    # The benchmark: long from close 2, so (1 - c) P_39 / P_2 = 336 / 198.
    assert math.isclose(out["benchmark"]["total_return"], 336 / 198 - 1, abs_tol=1e-13, rel_tol=0)


@pytest.mark.parametrize(
    "strategy",
    [
        {"kind": "momentum", "lookback": 1},
        {"kind": "ma_crossover", "fast": 2, "slow": 3},
        {"kind": "mean_reversion", "window": 5, "entry": 0.5},
    ],
)
def test_long_only_cannot_ruin_even_through_extreme_moves(
    client: TestClient, strategy: dict[str, Any]
) -> None:
    # Prices > 0, so a long period earns P_t / P_{t-1} > 0 and a flat one 1: never <= 0 (D6).
    values = [100.0 * (4.0 if t % 3 == 0 else 0.25) ** (t % 2) for t in range(60)]
    out = ok(client, upload(dated(values), strategy=strategy, direction="long_only"))
    assert out["ruined"] is None
    assert all(c["passed"] for c in out["checks"])


def test_buy_and_hold_equals_its_benchmark(client: TestClient) -> None:
    # Buy-and-hold has f = 0 and w = +1 from close 1; the benchmark of f = 0 is long from
    # close f + 1 = 1 too: the same positions, so the same metrics, exactly.
    out = ok(client, sample("random_walk_prices", strategy={"kind": "buy_and_hold"}))
    assert out["strategy"] == out["benchmark"]
    assert out["plot"]["equity"] == out["plot"]["benchmark"]
    assert out["strategy"]["trades"] == 1


# ---------------------------------------------------------------- plot (D10)


def test_plot_includes_the_start_and_is_uncapped_when_short(client: TestClient) -> None:
    out = ok(client, sample("momentum_prices", strategy=MOMENTUM_1))
    plot, f = out["plot"], out["resolved"]["first_signal"]
    # 1000 prices: the span closes f + 1 .. 999 are 998 points, under the cap of 2000.
    assert (plot["k"], plot["cap"]) == (1, 2000)
    assert plot["positions"] == list(range(f + 1, 1000))
    assert plot["equity"][0] == 1.0
    assert plot["benchmark"][0] == 1.0
    assert plot["drawdown"][0] == 0.0


def test_plot_is_capped_every_kth(client: TestClient) -> None:
    # 5000 prices, buy-and-hold (f = 0): the span closes 1 .. 4999 are 4999 points;
    # 5.2's rule gives k = ceil(4999 / 2000) = 3, so positions 1, 4, 7, ..., 4999 (1667 points).
    # Buy-and-hold never changes position after the start, so no change points are added.
    values = [100.0 + (t % 7) for t in range(5000)]
    out = ok(client, bare(values, strategy={"kind": "buy_and_hold"}))
    plot = out["plot"]
    assert (plot["k"], plot["cap"]) == (3, 2000)
    assert plot["positions"] == list(range(1, 5000, 3))
    assert len(plot["equity"]) == len(plot["positions"]) <= plot["cap"]
    assert plot["equity"][0] == 1.0
    assert plot["dates"] is None


# ---------------------------------------------------------------- per-run checks (D8)


@pytest.mark.parametrize("direction", ["long_only", "long_short"])
@pytest.mark.parametrize("strategy", STRATEGIES, ids=lambda s: s["kind"])
@pytest.mark.parametrize("sample_id", PRICE_SAMPLES)
def test_every_check_passes_on_the_samples(
    client: TestClient, sample_id: str, strategy: dict[str, Any], direction: str
) -> None:
    out = ok(client, sample(sample_id, strategy=strategy, direction=direction))
    ids = {c["id"] for c in out["checks"]}
    assert ids == {"no_look_ahead", "cost_identity", "benchmark_closed_form"}
    failed = [c for c in out["checks"] if not c["passed"]]
    assert failed == []
    assert out["model"]["id"] == "quant.backtest.run"
    assert out["strategy"]["label"] == "point_estimate"


# ---------------------------------------------------------------- stored data and replay


def test_a_saved_run_stores_positions_not_names_or_values_and_replays(
    client: TestClient,
) -> None:
    values = [7777.3125 + 13.0 * ((t * 5) % 9) for t in range(40)]
    data = dated(values)
    recipe = {"steps": [{"op": "drop_columns", "columns": ["secret_label"]}]}
    body = upload(
        data,
        recipe=recipe,
        strategy={"kind": "mean_reversion", "window": 5, "entry": 0.75},
        direction="long_short",
        save_experiment=True,
    )
    out = ok(client, body)
    run_id = out["metadata"]["run_id"]
    record = client.get(f"{LOG}/{run_id}").json()
    inputs = record["inputs"]
    # Columns as positions in the cleaned table (label dropped: day 0, price 1).
    assert inputs["column"] == 1
    assert inputs["time_column"] == 0
    # The recipe as its hash and step count only, the settings as sent (nulls stay null).
    assert inputs["recipe"] == {"sha256": out["recipe_sha256"], "steps": 1}
    assert inputs["periods_per_year"] is None
    assert inputs["strategy"] == {"kind": "mean_reversion", "window": 5, "entry": 0.75}
    assert inputs["direction"] == "long_short"
    stored = repr(record)
    for secret in ("secret_day", "secret_price", "secret_label", "lbl", "7777", "1999-"):
        assert secret not in stored, secret
    file = {"content_base64": base64.b64encode(data).decode()}
    replay = client.post(f"{LOG}/{run_id}/replay", json={"dataset": file, "recipe": recipe})
    assert replay.status_code == 200, replay.text
    assert replay.json()["verdict"] == "identical"


@pytest.mark.parametrize("strategy", STRATEGIES, ids=lambda s: s["kind"])
def test_sample_runs_replay_identically(client: TestClient, strategy: dict[str, Any]) -> None:
    body = sample(
        "momentum_prices", strategy=strategy, direction="long_short", save_experiment=True
    )
    out = ok(client, body)
    replay = client.post(f"{LOG}/{out['metadata']['run_id']}/replay", json={})
    assert replay.status_code == 200, replay.text
    assert replay.json()["verdict"] == "identical"


# ---------------------------------------------------------------------------------------------
# Slice 2 review (2026-12-11): extreme prices, intraday spacing, strict floats, thinned plot
# ---------------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("values", "strategy", "direction"),
    [
        # A ratio of consecutive prices beyond the float range (1e200 / 1e-200 = 1e400).
        ([1e-200] * 40 + [1e200] * 40, {"kind": "buy_and_hold"}, "long_only"),
        # Every ratio finite (1e300 or 1e-300), but the compounded equity overflows.
        ([1e150, 1e-150] * 40, MOMENTUM_1, "long_short"),
    ],
)
def test_overflowing_prices_are_refused_not_a_500(
    client: TestClient, values: list[float], strategy: dict[str, Any], direction: str
) -> None:
    r = client.post(URL, json=bare(values, strategy=strategy, direction=direction))
    assert r.status_code == 422
    assert "too large to represent" in r.json()["detail"]


def test_hourly_dates_annualise_by_hours_not_days(client: TestClient) -> None:
    # 60 hourly prices: the median spacing is 1/24 day, so 365.25 x 24 = 8,766 per year.
    start = dt.datetime(2024, 1, 1)
    rows = "".join(f"{(start + dt.timedelta(hours=t)).isoformat()},{100 + t}\n" for t in range(60))
    data = ("secret_day,secret_price\n" + rows).encode()
    r = client.post(URL, json=upload(data))
    assert r.status_code == 200, r.text
    assert r.json()["resolved"]["periods_per_year"] == 8766


@pytest.mark.parametrize(
    "bad", [{"entry": True}, {"entry": "1.5"}], ids=["bool entry", "string entry"]
)
def test_float_fields_are_strict(client: TestClient, bad: dict[str, Any]) -> None:
    strategy = {"kind": "mean_reversion", "window": 5, "entry": 1.5, **bad}
    assert (
        client.post(URL, json=bare([100.0 + t for t in range(60)], strategy=strategy)).status_code
        == 422
    )
    assert (
        client.post(URL, json=bare([100.0 + t for t in range(60)], cost_bps=True)).status_code
        == 422
    )


def test_a_thinned_plot_is_stated(client: TestClient) -> None:
    # 5,000 alternating prices with momentum L = 1: the position flips every close, so the
    # change points (about 5,000) exceed the 2,000 cap and only every k-th close is shown.
    values = [100.0 if t % 2 else 101.0 for t in range(5000)]
    r = client.post(URL, json=bare(values, direction="long_short"))
    assert r.status_code == 200, r.text
    b = r.json()
    assert b["plot"]["thinned"] is True
    assert any("every k-th close (k = 3)" in n for n in b["notes"])


GRID = {"kind": "momentum", "lookback": [1, 2]}
ROUTES: dict[str, dict[str, Any]] = {
    "run": {"strategy": {"kind": "buy_and_hold"}},
    "walk-forward": {"grid": GRID, "split": {"kind": "holdout", "train_share": 0.5}},
    "overfit": {"grid": GRID, "train_share": 0.6, "null_reps": 100},
}


def jump_body(route: str, spike: float) -> dict[str, Any]:
    values = [100.0 + math.sin(i) for i in range(200)]
    values[150] = spike
    body = bare(values)
    del body["strategy"]
    return {**body, **ROUTES[route]}


@pytest.mark.parametrize("route", list(ROUTES))
# From 1e156 the square of the spike's return overflows, from 1e79 its fourth power (kurtosis);
# the last two make the price fall as far instead.
@pytest.mark.parametrize("spike", [1e15, 1e79, 1e120, 1e160, 1e300, 1e-11, 1e-300])
def test_a_price_jump_too_large_for_the_statistics_is_refused(
    client: TestClient, route: str, spike: float
) -> None:
    r = client.post(URL.replace("/run", f"/{route}"), json=jump_body(route, spike))
    assert r.status_code == 422, r.text
    assert "between data rows 150 and 151" in r.json()["detail"]


@pytest.mark.parametrize("route", list(ROUTES))
def test_the_largest_allowed_price_jump_runs(client: TestClient, route: str) -> None:
    # 9e13 is about 9e11 times its neighbours.
    r = client.post(URL.replace("/run", f"/{route}"), json=jump_body(route, 9e13))
    assert r.status_code == 200, r.text


@pytest.mark.parametrize("sign", [1, -1])
def test_compounded_equity_outside_the_float_range_is_refused(
    client: TestClient, sign: int
) -> None:
    # 35 moves of 1e10 up (or down) compound to 1e350 (1e-350): the equity of a holding would
    # overflow, or round to 0 and read as a total loss.
    prices = [float(f"1e{sign * (10 * min(i, 35) - 175)}") for i in range(60)]
    r = client.post(URL, json=bare(prices, strategy={"kind": "buy_and_hold"}))
    assert r.status_code == 422, r.text
    assert "compounded equity leaves the range" in r.json()["detail"]


def test_resampled_paths_that_overflow_still_have_a_drawdown(client: TestClient) -> None:
    # 13 rises of 1e11: the path itself stays finite (1e143), but a bootstrap resample that draws
    # 28 of them passes 1e308. Its drawdown is still between 0 and 1.
    exponents = [-140.0 + 11 * min(13, max(0, (i - 167) // 3)) for i in range(300)]
    values = [10.0**e * (1 + 1e-4 * i) for i, e in enumerate(exponents)]
    body = bare(values)
    del body["strategy"]
    r = client.post(URL.replace("/run", "/walk-forward"), json={**body, **ROUTES["walk-forward"]})
    assert r.status_code == 200, r.text
    low, high = r.json()["uncertainty"]["bootstrap"]["max_drawdown"]
    assert 0.0 <= low <= high <= 1.0
