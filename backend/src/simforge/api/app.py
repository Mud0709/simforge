"""Builds the API: all of it, or only the part that one page needs.

The public site's server is switched off when nobody uses it, and the next visitor waits while it
starts. Nearly all of that is importing the models, so :class:`OnDemand` imports only those
behind the address asked for. Everywhere else :func:`create_app` builds the whole API at once.
"""

from __future__ import annotations

import asyncio
import threading
from collections.abc import AsyncIterator, Iterable
from contextlib import asynccontextmanager
from importlib import import_module
from urllib.parse import parse_qs

from fastapi import APIRouter, Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.types import Receive, Scope, Send

from simforge import __version__
from simforge.api.body_limit import BodySizeLimitMiddleware
from simforge.api.cancellation import CancellationMiddleware
from simforge.api.dependencies import reject_broken_text
from simforge.api.errors import register_error_handlers
from simforge.config import Settings
from simforge.persistence.experiments import BrowserKeptRuns, ExperimentRepository, init_db
from simforge.quant.profiling.limits import MAX_REQUEST_BYTES

API_PREFIX = "/api/v1"

#: Each module of ``simforge.api.routes`` and the addresses it answers. The longest match wins, so
#: ``/physics/collisions/pi`` is not in ``collisions``. The site's pages have the same addresses as
#: their models, except the gas, so :class:`OnDemand` can also get ready for a page.
ROUTES: dict[str, tuple[str, ...]] = {
    "health": ("/health",),
    "physics": ("/physics/projectile",),
    "physics_more": (
        "/physics/charged-particle",
        "/physics/collisions/pi",
        "/physics/pendulum",
        "/physics/projectile/drag-comparison",
        "/physics/three-body",
    ),
    "collisions": ("/physics/collisions",),
    "orbits": ("/physics/orbits",),
    "kinetic": ("/physics/kinetic", "/physics/gas"),
    "orbit_integrators": ("/physics/orbits/integrators",),
    "foundations_physics": tuple(
        f"/foundations/physics/{name}"
        for name in (
            "collisions",
            "decay",
            "graphing",
            "gravity",
            "kinematics",
            "shm",
            "uncertainty",
        )
    ),
    "oscillator": ("/physics/oscillator",),
    "economy": ("/economy",),
    "quant": ("/quant",),
    "foundations_quant": ("/foundations/quant/descriptive",),
    "foundations_economy": tuple(
        f"/foundations/economy/{name}" for name in ("inequality", "intervention", "market")
    ),
    "foundations_economy_kit": ("/foundations/economy",),
    "foundations_physics_kit": ("/foundations/physics",),
    "foundations_quant_kit": ("/foundations/quant",),
    "experiments": ("/experiments",),
}


def module_for(address: str) -> str | None:
    """The routes module that answers ``address`` (without ``/api/v1``), or None."""
    found = [
        (len(start), module)
        for module, starts in ROUTES.items()
        for start in starts
        if address == start or address.startswith(start + "/")
    ]
    return max(found)[1] if found else None


def create_app(settings: Settings | None = None, only: Iterable[str] = ROUTES) -> FastAPI:
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        if settings.run_storage == "server":
            init_db(settings.db_path)
            app.state.experiments = ExperimentRepository(settings.db_path)
        yield

    app = FastAPI(
        title="SimForge API",
        version=__version__,
        description="Validated scientific simulations with explicit assumptions and units.",
        lifespan=lifespan,
    )
    if settings.run_storage == "browser":
        app.state.experiments = BrowserKeptRuns()
    # Starlette runs the last-added middleware first. The size guard is added before CORS so
    # that CORS wraps it, and its 413 response still carries the CORS headers.
    app.add_middleware(BodySizeLimitMiddleware, max_bytes=MAX_REQUEST_BYTES)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
    )
    app.add_middleware(CancellationMiddleware)
    register_error_handlers(app)
    for name in only:
        router: APIRouter = import_module(f"simforge.api.routes.{name}").router
        app.include_router(router, prefix=API_PREFIX, dependencies=[Depends(reject_broken_text)])
    return app


class OnDemand:
    """The same API, importing each routes module when it is first asked for.

    Only for a server that stores no runs: the parts share no run log and get no start-up event.
    ``/health?page=/physics/projectile`` answers once that page's models are ready.
    """

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or Settings()
        if self.settings.run_storage != "browser":
            raise ValueError("OnDemand needs run_storage='browser'")
        self.parts: dict[str, FastAPI] = {}
        self._one_at_a_time = threading.Lock()

    def part(self, name: str) -> FastAPI:
        """The app for one routes module, or the whole API for ``"all"``."""
        with self._one_at_a_time:
            if name not in self.parts:
                only = ROUTES if name == "all" else [name]
                self.parts[name] = create_app(self.settings, only)
            return self.parts[name]

    async def ready(self, name: str) -> FastAPI:
        # In a thread, so that other visitors' requests go on meanwhile.
        app = self.parts.get(name)
        return app if app is not None else await asyncio.to_thread(self.part, name)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "lifespan":
            await receive()
            await send({"type": "lifespan.startup.complete"})
            await receive()
            await send({"type": "lifespan.shutdown.complete"})
            return
        module = module_for(scope["path"].removeprefix(API_PREFIX))
        if module == "health":
            page = parse_qs(scope["query_string"].decode("latin-1")).get("page", [""])[0]
            if wanted := module_for(page):
                await self.ready(wanted)
        # The docs and unknown addresses belong to no module.
        await (await self.ready(module or "all"))(scope, receive, send)
