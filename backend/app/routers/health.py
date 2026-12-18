from fastapi import APIRouter, Request

from ..schemas import HealthResponse, ResetResponse, SandboxStatus
from ..seeder import reset_lab_sandbox

router = APIRouter(prefix="/api/v1", tags=["health"])


@router.get("/health", response_model=HealthResponse)
def get_health(request: Request) -> HealthResponse:
    settings = request.app.state.settings
    return HealthResponse(
        status="ok",
        version=settings.api_version,
        mode="local_postgres_sandbox",
    )


@router.get("/sandbox/status", response_model=SandboxStatus)
def get_sandbox_status(request: Request) -> SandboxStatus:
    settings = request.app.state.settings
    pools = request.app.state.pools
    pg_version = "unavailable"
    healthy = False
    sandbox_ready = False

    try:
        with pools.lab_runner_conn() as conn:
            with conn.cursor() as cur:
                cur.execute("SHOW server_version;")
                row = cur.fetchone()
                if row:
                    pg_version = str(next(iter(row.values())))
                healthy = True
                sandbox_ready = True
    except Exception:
        healthy = False
        sandbox_ready = False

    return SandboxStatus(
        healthy=healthy,
        mode="local_postgres_sandbox",
        postgres_version=pg_version,
        api_version=settings.api_version,
        frontend_version=settings.frontend_version,
        sandbox_ready=sandbox_ready,
        allowed_scales=["small", "medium", "large"],
        active_seed=settings.default_seed,
        generator_version=settings.generator_version,
        message=(
            f"Connected to local PostgreSQL {pg_version} sandbox (read-only runner role)."
            if healthy
            else "PostgreSQL sandbox is currently unavailable."
        ),
    )


@router.post("/sandbox/reset", response_model=ResetResponse)
def post_sandbox_reset(request: Request) -> ResetResponse:
    pools = request.app.state.pools
    settings = request.app.state.settings
    reset_lab_sandbox(pools, settings)
    return ResetResponse(
        reset=True,
        message="Lab schema reset and re-seeded deterministically (metadata history preserved).",
    )
