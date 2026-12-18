from fastapi import APIRouter, Request

from ..scenarios import (
    SCENARIO_REGISTRY,
    get_scenario_config,
    validate_index_profile,
    validate_scale,
)
from ..schemas import PrepareScenarioRequest, PrepareScenarioResponse, ScenarioDetail, ScenarioSummary
from ..seeder import prepare_scenario

router = APIRouter(prefix="/api/v1/scenarios", tags=["scenarios"])


@router.get("", response_model=list[ScenarioSummary])
def list_scenarios() -> list[ScenarioSummary]:
    return [ScenarioSummary(**cfg.detail.model_dump()) for cfg in SCENARIO_REGISTRY.values()]


@router.get("/{scenario_id}", response_model=ScenarioDetail)
def get_scenario(scenario_id: str) -> ScenarioDetail:
    cfg = get_scenario_config(scenario_id)
    return cfg.detail


@router.post("/{scenario_id}/prepare", response_model=PrepareScenarioResponse)
def post_prepare_scenario(
    scenario_id: str,
    req: PrepareScenarioRequest,
    request: Request,
) -> PrepareScenarioResponse:
    cfg = get_scenario_config(scenario_id)
    validate_scale(cfg, req.dataset_scale)
    validate_index_profile(cfg, req.index_profile)

    pools = request.app.state.pools
    settings = request.app.state.settings

    return prepare_scenario(
        pools=pools,
        settings=settings,
        cfg=cfg,
        scale=req.dataset_scale,
        index_profile=req.index_profile,
        seed=req.seed,
        force_reseed=False,
    )
