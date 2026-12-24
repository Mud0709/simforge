"""A run whose browser has left stops early and is never saved.

The app is driven through the ASGI interface itself, so the moment of the disconnect is exact:
the test sends the body, waits until the model is running, and then hangs up.
"""

import asyncio
import json
import threading
from contextvars import copy_context
from pathlib import Path
from typing import Any

import pytest

from simforge.api.runs import CLIENT_CLOSED_REQUEST
from simforge.config import Settings
from simforge.core.cancellation import RunCancelledError, stop_if_cancelled, use_flag
from simforge.main import create_app
from simforge.numerics.sweep import WorkBudget
from simforge.physics.kinetic import engine_gas

GAS = "/api/v1/physics/kinetic/gas/simulate"
SOLOW = "/api/v1/economy/solow/simulate"


async def _post(app: Any, path: str, body: bytes, hang_up: asyncio.Event | None) -> list[Any]:
    """POST ``body``; the client leaves when ``hang_up`` is set (None: it never leaves)."""
    sent: list[Any] = []
    parts = [{"type": "http.request", "body": body, "more_body": False}]

    async def receive() -> Any:
        if parts:
            return parts.pop(0)
        await (hang_up or asyncio.Event()).wait()
        return {"type": "http.disconnect"}

    async def send(message: Any) -> None:
        sent.append(message)

    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "POST",
        "path": path,
        "raw_path": path.encode(),
        "root_path": "",
        "scheme": "http",
        "query_string": b"",
        "headers": [(b"content-type", b"application/json"), (b"host", b"test")],
        "client": ("test", 1),
        "server": ("test", 80),
    }
    await app(scope, receive, send)
    return sent


def _saved(app: Any) -> int:
    return len(app.state.experiments.list(limit=50, offset=0))


def test_a_run_stops_and_is_not_saved_when_the_client_leaves(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    steps = 0
    running = threading.Event()
    real_step = engine_gas.GasEngine.step

    def counted(self: Any) -> Any:
        nonlocal steps
        steps += 1
        running.set()
        return real_step(self)

    monkeypatch.setattr(engine_gas.GasEngine, "step", counted)

    async def scenario() -> tuple[list[Any], int, int]:
        app = create_app(Settings(db_path=tmp_path / "log.sqlite3"))
        async with app.router.lifespan_context(app):
            hang_up = asyncio.Event()
            run = asyncio.create_task(_post(app, GAS, b"{}", hang_up))
            await asyncio.to_thread(running.wait, 30)
            hang_up.set()
            sent = await run
            return sent, steps, _saved(app)

    sent, stopped_after, saved = asyncio.run(scenario())
    assert sent[0]["status"] == CLIENT_CLOSED_REQUEST
    assert saved == 0
    # The default gas run takes 150,000 events; a stop that only happened at the end would too.
    assert stopped_after < 150_000


def test_a_run_nobody_leaves_is_answered_and_saved(tmp_path: Path) -> None:
    async def scenario() -> tuple[list[Any], int]:
        app = create_app(Settings(db_path=tmp_path / "log.sqlite3"))
        async with app.router.lifespan_context(app):
            sent = await _post(app, SOLOW, b"{}", None)
            return sent, _saved(app)

    sent, saved = asyncio.run(scenario())
    assert sent[0]["status"] == 200
    body = b"".join(m.get("body", b"") for m in sent[1:])
    assert json.loads(body)["metadata"]["experiment_saved"] is True
    assert saved == 1


def test_one_cancelled_request_leaves_the_others_alone() -> None:
    cancelled, wanted = threading.Event(), threading.Event()
    cancelled.set()
    first, second = copy_context(), copy_context()
    first.run(use_flag, cancelled)
    second.run(use_flag, wanted)
    with pytest.raises(RunCancelledError):
        first.run(stop_if_cancelled)
    second.run(stop_if_cancelled)
    stop_if_cancelled()  # no request at all: scripts and tests that call a model directly


def test_a_sweep_notices_at_its_next_charge() -> None:
    flag = threading.Event()

    def sweep() -> None:
        use_flag(flag)
        budget = WorkBudget(10)
        budget.charge(1)
        flag.set()
        with pytest.raises(RunCancelledError):
            budget.charge(1)

    copy_context().run(sweep)
