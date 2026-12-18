// Typed API contracts and normalized PostgreSQL plan types for PlanScope.
// Aligned with 07_API_AND_POSTGRES_EXECUTION_SPECIFICATION.md and 08_PLAN_PARSER_AND_METRIC_SEMANTICS.md.

export type DatasetScale = 'small' | 'medium' | 'large';

export type DifficultyLevel = 'beginner' | 'intermediate';

export type RunStatus = 'completed' | 'failed' | 'timeout' | 'running';

export type MatchConfidence = 'high' | 'tentative' | 'none';

export type PlanInsightKind =
  | 'estimate_mismatch'
  | 'multiple_loops'
  | 'temp_blocks'
  | 'shared_reads'
  | 'highest_observed_time';

export interface PlanInsight {
  kind: PlanInsightKind;
  severity: 'info' | 'caution';
  label: string;
  explanation: string;
  evidenceFormula?: string;
}

export interface PlanNode {
  id: string; // stable path within this run, e.g. "root", "root/0", "root/0/1"
  parentId: string | null;
  childIndex: number;
  nodeType: string;
  relationName?: string;
  schema?: string;
  alias?: string;
  indexName?: string;
  joinType?: string;
  scanDirection?: string;
  startupCost?: number;
  totalCost?: number;
  planRows?: number;
  planWidth?: number;
  actualStartupTimeMs?: number;
  actualTotalTimeMs?: number;
  actualRows?: number;
  actualLoops?: number;
  sharedHitBlocks?: number;
  sharedReadBlocks?: number;
  sharedDirtiedBlocks?: number;
  sharedWrittenBlocks?: number;
  localHitBlocks?: number;
  localReadBlocks?: number;
  tempReadBlocks?: number;
  tempWrittenBlocks?: number;
  rowsRemovedByFilter?: number;
  rowsRemovedByJoinFilter?: number;
  workersPlanned?: number;
  workersLaunched?: number;
  children: PlanNode[];
  rawFields: Record<string, unknown>;
}

export interface IndexProfileDefinition {
  id: string;
  label: string;
  description: string;
  indexName?: string;
  ddlPreview?: string;
  isBaseline: boolean;
  expectedLesson: string;
}

export interface ScenarioParameterOption {
  value: string;
  label: string;
  description: string;
}

export interface ScenarioParameterDef {
  key: string;
  label: string;
  description: string;
  defaultValue: string;
  options: ScenarioParameterOption[];
}

export interface DatasetScaleInfo {
  scale: DatasetScale;
  label: string;
  shortLabel: string;
  description: string;
  tableRowCounts: Record<string, number>;
}

export interface ScenarioSummary {
  id: string;
  title: string;
  category: 'index-selectivity' | 'selectivity-tradeoff' | 'joins-aggregation';
  categoryLabel: string;
  question: string;
  learningObjective: string;
  difficulty: DifficultyLevel;
  tables: string[];
  concepts: string[];
  supportedScales: DatasetScale[];
  defaultScale: DatasetScale;
  indexProfiles: IndexProfileDefinition[];
  approximateDurationLabel: string;
}

export interface ScenarioSchemaTable {
  name: string;
  columns: { name: string; type: string; note?: string }[];
}

export interface ScenarioDetail extends ScenarioSummary {
  queryTemplateId: string;
  queryTemplateVersion: string;
  sqlDisplay: string;
  whyThisQuery: string;
  whatYouWillLearn: string[];
  cautions: string[];
  parameters: ScenarioParameterDef[];
  scaleDetails: Record<DatasetScale, DatasetScaleInfo>;
  schemaTables: ScenarioSchemaTable[];
}

export interface PrepareScenarioRequest {
  dataset_scale: DatasetScale;
  index_profile: string;
  seed?: number;
}

export interface PrepareScenarioResponse {
  scenario_id: string;
  ready: boolean;
  dataset_scale: DatasetScale;
  index_profile: string;
  seed: number;
  table_row_counts: Record<string, number>;
  analyzed: boolean;
  isDemoFixture: boolean;
}

export interface RunRequest {
  scenario_id: string;
  dataset_scale: DatasetScale;
  index_profile: string;
  seed?: number;
  parameters: Record<string, string>;
  note?: string;
}

export interface PlanMetrics {
  planning_time_ms: number | null;
  execution_time_ms: number | null;
  trigger_time_ms?: number | null;
  plan_node_count: number;
  shared_hit_blocks: number | null;
  shared_read_blocks: number | null;
  temp_read_blocks?: number | null;
  temp_written_blocks?: number | null;
}

export interface RunResponse {
  run_id: string;
  status: RunStatus;
  created_at: string;
  scenario_id: string;
  scenario_title: string;
  isDemoFixture: boolean;
  fixtureLabel?: string;
  note?: string;
  dataset: {
    scale: DatasetScale;
    seed: number;
    generator_version: string;
    table_row_counts: Record<string, number>;
  };
  configuration: {
    index_profile: string;
    index_profile_label: string;
  };
  postgres: {
    version: string;
  };
  query: {
    template_id: string;
    template_version: string;
    sql_display: string;
    parameters_display: Record<string, string>;
  };
  metrics: PlanMetrics;
  plan: {
    root: PlanNode;
    raw_available: boolean;
    raw_explain_json?: unknown;
    parser_version: string;
  };
  environment: {
    mode: 'mock_fixture' | 'local_postgres_sandbox';
    shared_buffers?: string;
    work_mem?: string;
    note: string;
  };
  measurement_notes: string[];
  error?: {
    code: string;
    message: string;
    details?: string;
  };
}

export interface ExperimentSummary {
  run_id: string;
  scenario_id: string;
  scenario_title: string;
  created_at: string;
  dataset_scale: DatasetScale;
  index_profile: string;
  index_profile_label: string;
  execution_time_ms: number | null;
  planning_time_ms: number | null;
  plan_node_count: number;
  root_node_type: string;
  postgres_version: string;
  status: RunStatus;
  isDemoFixture: boolean;
  parameters_display: Record<string, string>;
  note?: string;
}

export interface NodeMatchPair {
  leftNodeId: string | null;
  rightNodeId: string | null;
  confidence: MatchConfidence;
  reason: string;
  status: 'matched' | 'changed' | 'added' | 'removed';
}

export interface ComparisonResponse {
  left_run: RunResponse;
  right_run: RunResponse;
  compatibility: {
    compatible: boolean;
    controlled_comparable?: boolean;
    same_scenario: boolean;
    same_scale: boolean;
    same_seed?: boolean;
    same_generator_version?: boolean;
    same_template_version?: boolean;
    same_pg_version: boolean;
    same_pg_settings?: boolean;
    same_parameters: boolean;
    warnings: string[];
  };
  metric_deltas: {
    execution_time_delta_ms: number | null;
    execution_time_delta_pct: number | null;
    planning_time_delta_ms: number | null;
    plan_node_count_delta: number;
    shared_hit_blocks_delta: number | null;
    shared_read_blocks_delta: number | null;
  };
  node_matches: NodeMatchPair[];
  summary_notes: string[];
}

export interface SandboxStatus {
  healthy: boolean;
  mode: 'mock_fixture' | 'local_postgres_sandbox';
  postgres_version: string;
  api_version: string;
  frontend_version: string;
  sandbox_ready: boolean;
  allowed_scales: DatasetScale[];
  active_seed: number;
  generator_version: string;
  message: string;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: string;
  request_id: string;
}

export interface PlanScopeApi {
  getHealth(): Promise<{ status: 'ok'; version: string; mode: 'mock_fixture' | 'local_postgres_sandbox' }>;
  getSandboxStatus(): Promise<SandboxStatus>;
  listScenarios(): Promise<ScenarioSummary[]>;
  getScenario(scenarioId: string): Promise<ScenarioDetail>;
  prepareScenario(scenarioId: string, req: PrepareScenarioRequest): Promise<PrepareScenarioResponse>;
  runScenario(req: RunRequest): Promise<RunResponse>;
  getRun(runId: string): Promise<RunResponse>;
  listRuns(filters?: {
    scenario_id?: string;
    dataset_scale?: DatasetScale;
    index_profile?: string;
    limit?: number;
  }): Promise<ExperimentSummary[]>;
  compareRuns(leftRunId: string, rightRunId: string): Promise<ComparisonResponse>;
  resetLabSandbox(): Promise<{ reset: boolean; message: string }>;
  resetDemoHistory(): Promise<{ reset: boolean; message: string }>;
}
