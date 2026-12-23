"""Notice when the browser gives up on a request, so that its run can stop.

A server only learns that a client has left by reading from the connection again. This
middleware does that in the background once the whole request body has arrived, and sets the
flag that the models' loops check (``simforge.core.cancellation``).
"""

from __future__ import annotations

import asyncio
import threading

from starlette.types import ASGIApp, Message, Receive, Scope, Send

from simforge.core.cancellation import use_flag


class CancellationMiddleware:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        cancelled = threading.Event()
        use_flag(cancelled)
        watcher: asyncio.Task[Message] | None = None

        async def next_message() -> Message:
            message = await receive()
            if message["type"] == "http.disconnect":
                cancelled.set()
            return message

        async def watched_receive() -> Message:
            nonlocal watcher
            if watcher is not None:  # the body has been read: only a disconnect can follow
                return await asyncio.shield(watcher)
            message = await next_message()
            if message["type"] == "http.request" and not message.get("more_body", False):
                watcher = asyncio.create_task(next_message())
            return message

        try:
            await self.app(scope, watched_receive, send)
        finally:
            if watcher is not None:
                watcher.cancel()
                await asyncio.wait({watcher})
