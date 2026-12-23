"""Stopping a run nobody is waiting for any more.

Python cannot stop a thread from outside, so a long loop asks from time to time whether its
request is still wanted. The API sets the flag when the browser closes the connection (see
``simforge.api.cancellation``). Without one, as in the tests and scripts that call a model
directly, the question costs one lookup and the answer is always "carry on". The check only
reads a flag, so it cannot change a number.
"""

from __future__ import annotations

import threading
from contextvars import ContextVar

_cancelled: ContextVar[threading.Event | None] = ContextVar("simforge_cancelled", default=None)


class RunCancelledError(Exception):
    """The request this run belongs to was cancelled. Nothing has been saved."""


def use_flag(flag: threading.Event) -> None:
    """Make ``flag`` the one that this request's loops ask about (worker threads inherit it)."""
    _cancelled.set(flag)


def stop_if_cancelled() -> None:
    """Raise :class:`RunCancelledError` if the request has been cancelled."""
    flag = _cancelled.get()
    if flag is not None and flag.is_set():
        raise RunCancelledError
