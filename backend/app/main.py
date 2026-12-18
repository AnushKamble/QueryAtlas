from __future__ import annotations

import logging
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .db import DatabasePools
from .errors import PlanScopeError, planscope_error_handler, unhandled_error_handler
from .repository import list_runs, save_run
from .routers import health, runs, scenarios
from .runner import execute_safe_scenario_run
from .schemas import RunRequest

logger = logging.getLogger("planscope")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")


def _seed_initial_real_runs(app: FastAPI) -> None:
    """
    If experiment history is empty on first boot, execute 2 real PostgreSQL 16 runs
    (100K baseline + 100K indexed for Customer Orders) so Compare & History work immediately.
    """
    try:
        existing = list_runs(app.state.pools, limit=1)
        if existing:
            return
        logger.info("Seeding initial real PostgreSQL 16 demo runs for Customer Orders (100K)...")
        for profile, note in [
            ("baseline", "Initial PG 16 baseline 100K run"),
            ("customer_date_index", "Initial PG 16 composite index 100K run"),
        ]:
            run = execute_safe_scenario_run(
                pools=app.state.pools,
                settings=app.state.settings,
                req=RunRequest(
                    scenario_id="customer-orders-by-date",
                    dataset_scale="large",
                    index_profile=profile,
                    parameters={"customer_cohort": "selective", "date_window": "recent_30d"},
                    note=note,
                ),
            )
            save_run(app.state.pools, run)
        logger.info("Initial PostgreSQL 16 demo runs seeded successfully.")
    except Exception as exc:
        logger.warning("Skipping initial demo run seeding: %s", type(exc).__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    pools = DatabasePools(settings)
    app.state.settings = settings
    app.state.pools = pools

    pools.open_all()
    _seed_initial_real_runs(app)
    try:
        yield
    finally:
        pools.close_all()


def create_app(use_lifespan: bool = True) -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="PlanScope API",
        version=settings.api_version,
        description="Safe, read-only PostgreSQL query-plan learning workbench API.",
        lifespan=lifespan if use_lifespan else None,
    )

    app.state.settings = settings
    app.state.pools = None

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type"],
    )

    @app.middleware("http")
    async def attach_request_id(request: Request, call_next):
        request.state.request_id = str(uuid.uuid4())
        response = await call_next(request)
        response.headers["X-Request-ID"] = request.state.request_id
        return response

    app.add_exception_handler(PlanScopeError, planscope_error_handler)
    app.add_exception_handler(Exception, unhandled_error_handler)

    app.include_router(health.router)
    app.include_router(scenarios.router)
    app.include_router(runs.router)

    return app


app = create_app()
