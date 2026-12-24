"""FastAPI application factory.

Run locally with ``uv run uvicorn simforge.main:app --reload``.
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from simforge import __version__
from simforge.api.body_limit import BodySizeLimitMiddleware
from simforge.api.cancellation import CancellationMiddleware
from simforge.api.dependencies import reject_broken_text
from simforge.api.errors import register_error_handlers
from simforge.api.routes import (
    collisions,
    economy,
    experiments,
    foundations_economy,
    foundations_economy_kit,
    foundations_physics,
    foundations_physics_kit,
    foundations_quant,
    foundations_quant_kit,
    health,
    kinetic,
    orbit_integrators,
    orbits,
    oscillator,
    physics,
    physics_more,
    quant,
)
from simforge.config import Settings
from simforge.persistence.experiments import BrowserKeptRuns, ExperimentRepository, init_db
from simforge.quant.profiling.limits import MAX_REQUEST_BYTES

API_PREFIX = "/api/v1"


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        if settings.run_storage == "browser":
            app.state.experiments = BrowserKeptRuns()
        else:
            init_db(settings.db_path)
            app.state.experiments = ExperimentRepository(settings.db_path)
        yield

    app = FastAPI(
        title="SimForge API",
        version=__version__,
        description="Validated scientific simulations with explicit assumptions and units.",
        lifespan=lifespan,
    )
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
    for router in (
        health.router,
        physics.router,
        physics_more.router,
        collisions.router,
        orbits.router,
        kinetic.router,
        orbit_integrators.router,
        foundations_physics.router,
        oscillator.router,
        economy.router,
        quant.router,
        foundations_quant.router,
        foundations_economy.router,
        foundations_economy_kit.router,
        foundations_physics_kit.router,
        foundations_quant_kit.router,
        experiments.router,
    ):
        app.include_router(router, prefix=API_PREFIX, dependencies=[Depends(reject_broken_text)])
    return app


app = create_app()
