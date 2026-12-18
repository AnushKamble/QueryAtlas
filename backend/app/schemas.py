from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field

DatasetScale = Literal["small", "medium", "large"]
DifficultyLevel = Literal["beginner", "intermediate"]
RunStatus = Literal["completed", "failed", "timeout", "running"]
MatchConfidence = Literal["high", "tentative", "none"]


class PlanNode(BaseModel):
    id: str
    parentId: str | None
    childIndex: int
    nodeType: str
    relationName: str | None = None
    schema_name: str | None = Field(default=None, alias="schema")
    alias: str | None = None
    indexName: str | None = None
    joinType: str | None = None
    scanDirection: str | None = None
    startupCost: float | None = None
    totalCost: float | None = None
    planRows: int | None = None
    planWidth: int | None = None
    actualStartupTimeMs: float | None = None
    actualTotalTimeMs: float | None = None
    actualRows: int | None = None
    actualLoops: int | None = None
    sharedHitBlocks: int | None = None
    sharedReadBlocks: int | None = None
    sharedDirtiedBlocks: int | None = None
    sharedWrittenBlocks: int | None = None
    localHitBlocks: int | None = None
    localReadBlocks: int | None = None
    tempReadBlocks: int | None = None
    tempWrittenBlocks: int | None = None
    rowsRemovedByFilter: int | None = None
    rowsRemovedByJoinFilter: int | None = None
    workersPlanned: int | None = None
    workersLaunched: int | None = None
    children: list[PlanNode] = Field(default_factory=list)
    rawFields: dict[str, Any] = Field(default_factory=dict)

    model_config = {"populate_by_name": True}


class IndexProfileDefinition(BaseModel):
    id: str
    label: str
    description: str
    indexName: str | None = None
    ddlPreview: str | None = None
    isBaseline: bool
    expectedLesson: str


class ScenarioParameterOption(BaseModel):
    value: str
    label: str
    description: str


class ScenarioParameterDef(BaseModel):
    key: str
    label: str
    description: str
    defaultValue: str
    options: list[ScenarioParameterOption]


class DatasetScaleInfo(BaseModel):
    scale: DatasetScale
    label: str
    shortLabel: str
    description: str
    tableRowCounts: dict[str, int]


class ScenarioSchemaColumn(BaseModel):
    name: str
    type: str
    note: str | None = None


class ScenarioSchemaTable(BaseModel):
    name: str
    columns: list[ScenarioSchemaColumn]


class ScenarioSummary(BaseModel):
    id: str
    title: str
    category: Literal["index-selectivity", "selectivity-tradeoff", "joins-aggregation"]
    categoryLabel: str
    question: str
    learningObjective: str
    difficulty: DifficultyLevel
    tables: list[str]
    concepts: list[str]
    supportedScales: list[DatasetScale]
    defaultScale: DatasetScale
    indexProfiles: list[IndexProfileDefinition]
    approximateDurationLabel: str


class ScenarioDetail(ScenarioSummary):
    queryTemplateId: str
    queryTemplateVersion: str
    sqlDisplay: str
    whyThisQuery: str
    whatYouWillLearn: list[str]
    cautions: list[str]
    parameters: list[ScenarioParameterDef]
    scaleDetails: dict[DatasetScale, DatasetScaleInfo]
    schemaTables: list[ScenarioSchemaTable]


class PrepareScenarioRequest(BaseModel):
    dataset_scale: DatasetScale
    index_profile: str
    seed: int | None = None


class PrepareScenarioResponse(BaseModel):
    scenario_id: str
    ready: bool
    dataset_scale: DatasetScale
    index_profile: str
    seed: int
    table_row_counts: dict[str, int]
    analyzed: bool
    isDemoFixture: bool = False


class RunRequest(BaseModel):
    scenario_id: str
    dataset_scale: DatasetScale
    index_profile: str
    seed: int | None = None
    parameters: dict[str, str] = Field(default_factory=dict)
    note: str | None = Field(default=None, max_length=200)


class PlanMetrics(BaseModel):
    planning_time_ms: float | None = None
    execution_time_ms: float | None = None
    trigger_time_ms: float | None = None
    plan_node_count: int
    shared_hit_blocks: int | None = None
    shared_read_blocks: int | None = None
    temp_read_blocks: int | None = None
    temp_written_blocks: int | None = None


class RunDatasetInfo(BaseModel):
    scale: DatasetScale
    seed: int
    generator_version: str
    table_row_counts: dict[str, int]


class RunConfigInfo(BaseModel):
    index_profile: str
    index_profile_label: str


class RunPostgresInfo(BaseModel):
    version: str


class RunQueryInfo(BaseModel):
    template_id: str
    template_version: str
    sql_display: str
    parameters_display: dict[str, str]


class RunPlanPayload(BaseModel):
    root: PlanNode
    raw_available: bool
    raw_explain_json: Any = None
    parser_version: str


class RunEnvironmentInfo(BaseModel):
    mode: Literal["mock_fixture", "local_postgres_sandbox"]
    shared_buffers: str | None = None
    work_mem: str | None = None
    note: str


class RunErrorInfo(BaseModel):
    code: str
    message: str
    details: str | None = None


class RunResponse(BaseModel):
    run_id: str
    status: RunStatus
    created_at: str
    scenario_id: str
    scenario_title: str
    isDemoFixture: bool = False
    fixtureLabel: str | None = None
    note: str | None = None
    dataset: RunDatasetInfo
    configuration: RunConfigInfo
    postgres: RunPostgresInfo
    query: RunQueryInfo
    metrics: PlanMetrics
    plan: RunPlanPayload
    environment: RunEnvironmentInfo
    measurement_notes: list[str] = Field(default_factory=list)
    error: RunErrorInfo | None = None


class ExperimentSummary(BaseModel):
    run_id: str
    scenario_id: str
    scenario_title: str
    created_at: str
    dataset_scale: DatasetScale
    index_profile: str
    index_profile_label: str
    execution_time_ms: float | None = None
    planning_time_ms: float | None = None
    plan_node_count: int
    root_node_type: str
    postgres_version: str
    status: RunStatus
    isDemoFixture: bool = False
    parameters_display: dict[str, str]
    note: str | None = None


class CompareRequest(BaseModel):
    left_run_id: str
    right_run_id: str


class NodeMatchPair(BaseModel):
    leftNodeId: str | None
    rightNodeId: str | None
    confidence: MatchConfidence
    reason: str
    status: Literal["matched", "changed", "added", "removed"]


class ComparisonCompatibility(BaseModel):
    compatible: bool
    controlled_comparable: bool = True
    same_scenario: bool
    same_scale: bool
    same_seed: bool = True
    same_generator_version: bool = True
    same_template_version: bool = True
    same_pg_version: bool
    same_pg_settings: bool = True
    same_parameters: bool
    warnings: list[str]


class ComparisonMetricDeltas(BaseModel):
    execution_time_delta_ms: float | None = None
    execution_time_delta_pct: float | None = None
    planning_time_delta_ms: float | None = None
    plan_node_count_delta: int
    shared_hit_blocks_delta: int | None = None
    shared_read_blocks_delta: int | None = None


class ComparisonResponse(BaseModel):
    left_run: RunResponse
    right_run: RunResponse
    compatibility: ComparisonCompatibility
    metric_deltas: ComparisonMetricDeltas
    node_matches: list[NodeMatchPair]
    summary_notes: list[str]


class HealthResponse(BaseModel):
    status: Literal["ok"]
    version: str
    mode: Literal["mock_fixture", "local_postgres_sandbox"]


class SandboxStatus(BaseModel):
    healthy: bool
    mode: Literal["mock_fixture", "local_postgres_sandbox"]
    postgres_version: str
    api_version: str
    frontend_version: str
    sandbox_ready: bool
    allowed_scales: list[DatasetScale]
    active_seed: int
    generator_version: str
    message: str


class ResetResponse(BaseModel):
    reset: bool
    message: str
