from fastapi import APIRouter, Query, Request

from ..compare import build_comparison
from ..repository import clear_run_history, get_run_by_id, list_runs, save_run
from ..runner import execute_safe_scenario_run
from ..scenarios import get_scenario_config, resolve_bound_parameters, validate_index_profile, validate_scale
from ..schemas import (
    CompareRequest,
    ComparisonResponse,
    DatasetScale,
    ExperimentSummary,
    ResetResponse,
    RunRequest,
    RunResponse,
)

router = APIRouter(prefix="/api/v1", tags=["runs"])


@router.post("/runs", response_model=RunResponse)
def post_run_scenario(req: RunRequest, request: Request) -> RunResponse:
    cfg = get_scenario_config(req.scenario_id)
    validate_scale(cfg, req.dataset_scale)
    validate_index_profile(cfg, req.index_profile)
    resolve_bound_parameters(cfg, req.parameters)

    pools = request.app.state.pools
    settings = request.app.state.settings
    run = execute_safe_scenario_run(pools=pools, settings=settings, req=req)
    save_run(pools=pools, run=run)
    return run


@router.get("/runs/{run_id}", response_model=RunResponse)
def get_run(run_id: str, request: Request) -> RunResponse:
    pools = request.app.state.pools
    return get_run_by_id(pools=pools, run_id=run_id)


@router.get("/runs", response_model=list[ExperimentSummary])
def get_runs(
    request: Request,
    scenario_id: str | None = None,
    dataset_scale: DatasetScale | None = None,
    index_profile: str | None = None,
    limit: int = Query(default=50, ge=1, le=100),
) -> list[ExperimentSummary]:
    pools = request.app.state.pools
    return list_runs(
        pools=pools,
        scenario_id=scenario_id,
        dataset_scale=dataset_scale,
        index_profile=index_profile,
        limit=limit,
    )


@router.post("/compare", response_model=ComparisonResponse)
def post_compare_runs(req: CompareRequest, request: Request) -> ComparisonResponse:
    pools = request.app.state.pools
    left = get_run_by_id(pools=pools, run_id=req.left_run_id)
    right = get_run_by_id(pools=pools, run_id=req.right_run_id)
    return build_comparison(left, right)


@router.post("/experiments/reset-demo", response_model=ResetResponse)
def post_reset_demo_history(request: Request) -> ResetResponse:
    pools = request.app.state.pools
    deleted = clear_run_history(pools)
    return ResetResponse(
        reset=True,
        message=f"Cleared {deleted} persisted run(s) from experiment history.",
    )
