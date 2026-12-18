import { createFixtureRun, INITIAL_DEMO_RUNS } from '../fixtures/plans';
import { getScenarioDetailById, SCENARIO_SUMMARIES } from '../fixtures/scenarios';
import type {
  ComparisonResponse,
  DatasetScale,
  ExperimentSummary,
  PlanScopeApi,
  PrepareScenarioRequest,
  PrepareScenarioResponse,
  RunRequest,
  RunResponse,
  SandboxStatus,
  ScenarioDetail,
  ScenarioSummary,
} from '../types/planscope';
import { matchPlanNodes } from '../utils/planSemantics';

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toExperimentSummary(run: RunResponse): ExperimentSummary {
  return {
    run_id: run.run_id,
    scenario_id: run.scenario_id,
    scenario_title: run.scenario_title,
    created_at: run.created_at,
    dataset_scale: run.dataset.scale,
    index_profile: run.configuration.index_profile,
    index_profile_label: run.configuration.index_profile_label,
    execution_time_ms: run.metrics.execution_time_ms,
    planning_time_ms: run.metrics.planning_time_ms,
    plan_node_count: run.metrics.plan_node_count,
    root_node_type: run.plan.root.nodeType,
    postgres_version: run.postgres.version,
    status: run.status,
    isDemoFixture: run.isDemoFixture,
    parameters_display: run.query.parameters_display,
    note: run.note,
  };
}

export class MockPlanScopeApi implements PlanScopeApi {
  private runs: Map<string, RunResponse> = new Map();
  private runCounter = 1;
  private readonly latencyMs: number;

  constructor(options?: { latencyMs?: number }) {
    this.latencyMs = options?.latencyMs ?? 220;
    this.seedInitialRuns();
  }

  private seedInitialRuns() {
    this.runs.clear();
    for (const run of INITIAL_DEMO_RUNS) {
      this.runs.set(run.run_id, run);
    }
  }

  async getHealth(): Promise<{ status: 'ok'; version: string; mode: 'mock_fixture' | 'local_postgres_sandbox' }> {
    await delay(Math.min(80, this.latencyMs));
    return {
      status: 'ok',
      version: '0.1.0-frontend-mock',
      mode: 'mock_fixture',
    };
  }

  async getSandboxStatus(): Promise<SandboxStatus> {
    await delay(Math.min(100, this.latencyMs));
    return {
      healthy: true,
      mode: 'mock_fixture',
      postgres_version: '16.4 (Demo Fixture)',
      api_version: 'v1 (Mock Adapter)',
      frontend_version: '0.1.0',
      sandbox_ready: true,
      allowed_scales: ['small', 'medium', 'large'],
      active_seed: 20261218,
      generator_version: '1.0.0-fixture',
      message: 'Running against deterministic frontend fixtures (Mock Mode). No live PostgreSQL backend connected.',
    };
  }

  async listScenarios(): Promise<ScenarioSummary[]> {
    await delay(Math.min(120, this.latencyMs));
    return SCENARIO_SUMMARIES;
  }

  async getScenario(scenarioId: string): Promise<ScenarioDetail> {
    await delay(Math.min(100, this.latencyMs));
    const detail = getScenarioDetailById(scenarioId);
    if (!detail) {
      throw new Error(`SCENARIO_NOT_FOUND: Scenario "${scenarioId}" was not found.`);
    }
    return detail;
  }

  async prepareScenario(scenarioId: string, req: PrepareScenarioRequest): Promise<PrepareScenarioResponse> {
    await delay(this.latencyMs);
    const detail = getScenarioDetailById(scenarioId);
    if (!detail) {
      throw new Error(`SCENARIO_NOT_FOUND: Scenario "${scenarioId}" was not found.`);
    }
    const scaleInfo = detail.scaleDetails[req.dataset_scale];
    if (!scaleInfo) {
      throw new Error(`INVALID_DATASET_SCALE: Scale "${req.dataset_scale}" is not supported.`);
    }
    return {
      scenario_id: scenarioId,
      ready: true,
      dataset_scale: req.dataset_scale,
      index_profile: req.index_profile,
      seed: req.seed ?? 20261218,
      table_row_counts: scaleInfo.tableRowCounts,
      analyzed: true,
      isDemoFixture: true,
    };
  }

  async runScenario(req: RunRequest): Promise<RunResponse> {
    await delay(this.latencyMs);
    const detail = getScenarioDetailById(req.scenario_id);
    if (!detail) {
      throw new Error(`SCENARIO_NOT_FOUND: Scenario "${req.scenario_id}" was not found.`);
    }
    const scaleInfo = detail.scaleDetails[req.dataset_scale];
    if (!scaleInfo) {
      throw new Error(`INVALID_DATASET_SCALE: Scale "${req.dataset_scale}" is not supported.`);
    }
    const profile = detail.indexProfiles.find((p) => p.id === req.index_profile);
    if (!profile) {
      throw new Error(`INVALID_INDEX_PROFILE: Profile "${req.index_profile}" is not allowlisted.`);
    }

    const runId = `run-mock-${String(this.runCounter++).padStart(3, '0')}-${req.dataset_scale}`;
    const run = createFixtureRun({
      runId,
      createdAt: new Date().toISOString(),
      scenarioId: detail.id,
      scenarioTitle: detail.title,
      queryTemplateId: detail.queryTemplateId,
      queryTemplateVersion: detail.queryTemplateVersion,
      sqlDisplay: detail.sqlDisplay,
      scale: req.dataset_scale,
      tableRowCounts: scaleInfo.tableRowCounts,
      indexProfile: profile.id,
      indexProfileLabel: profile.label,
      parameters: req.parameters,
      note: req.note,
    });

    this.runs.set(run.run_id, run);
    return run;
  }

  async getRun(runId: string): Promise<RunResponse> {
    await delay(Math.min(100, this.latencyMs));
    const run = this.runs.get(runId);
    if (!run) {
      throw new Error(`RUN_NOT_FOUND: Run "${runId}" was not found.`);
    }
    return run;
  }

  async listRuns(filters?: {
    scenario_id?: string;
    dataset_scale?: DatasetScale;
    index_profile?: string;
    limit?: number;
  }): Promise<ExperimentSummary[]> {
    await delay(Math.min(120, this.latencyMs));
    let items = Array.from(this.runs.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );

    if (filters?.scenario_id) {
      items = items.filter((r) => r.scenario_id === filters.scenario_id);
    }
    if (filters?.dataset_scale) {
      items = items.filter((r) => r.dataset.scale === filters.dataset_scale);
    }
    if (filters?.index_profile) {
      items = items.filter((r) => r.configuration.index_profile === filters.index_profile);
    }
    if (filters?.limit) {
      items = items.slice(0, filters.limit);
    }

    return items.map(toExperimentSummary);
  }

  async compareRuns(leftRunId: string, rightRunId: string): Promise<ComparisonResponse> {
    await delay(this.latencyMs);
    const left = this.runs.get(leftRunId);
    const right = this.runs.get(rightRunId);
    if (!left || !right) {
      throw new Error('RUN_NOT_FOUND: One or both selected runs could not be found.');
    }

    const sameScenario = left.scenario_id === right.scenario_id;
    const sameScale = left.dataset.scale === right.dataset.scale;
    const sameSeed = left.dataset.seed === right.dataset.seed;
    const sameGenVer = left.dataset.generator_version === right.dataset.generator_version;
    const sameTplVer =
      left.query.template_id === right.query.template_id &&
      left.query.template_version === right.query.template_version;
    const samePgVersion = left.postgres.version === right.postgres.version;
    const sameParameters =
      JSON.stringify(left.query.parameters_display) === JSON.stringify(right.query.parameters_display);
    const samePgSettings =
      Boolean(left.environment.shared_buffers && right.environment.shared_buffers) &&
      left.environment.shared_buffers === right.environment.shared_buffers &&
      left.environment.work_mem === right.environment.work_mem;

    const warnings: string[] = [];
    if (!sameScenario) {
      warnings.push('Selected runs belong to different scenarios. Plan comparison is not meaningful.');
    }
    if (!sameScale) {
      warnings.push(
        `Dataset scales differ (${left.dataset.scale} vs ${right.dataset.scale}). Row counts and timings are not directly comparable.`,
      );
    }
    if (!sameSeed) {
      warnings.push(`Dataset seeds differ (${left.dataset.seed} vs ${right.dataset.seed}).`);
    }
    if (!sameGenVer) {
      warnings.push(
        `Generator versions differ (${left.dataset.generator_version} vs ${right.dataset.generator_version}).`,
      );
    }
    if (!sameTplVer) {
      warnings.push(
        `Query template versions differ (${left.query.template_version} vs ${right.query.template_version}).`,
      );
    }
    if (!samePgVersion) {
      warnings.push(`PostgreSQL versions differ (${left.postgres.version} vs ${right.postgres.version}).`);
    }
    if (!samePgSettings) {
      warnings.push('PostgreSQL memory settings differ or are unknown between runs.');
    }
    if (!sameParameters) {
      warnings.push('Query parameter presets differ between the two runs.');
    }

    const leftExec = left.metrics.execution_time_ms;
    const rightExec = right.metrics.execution_time_ms;
    const execDelta =
      leftExec !== null && rightExec !== null ? Number((rightExec - leftExec).toFixed(3)) : null;
    const execPct =
      execDelta !== null && leftExec !== null && leftExec > 0
        ? Number(((execDelta / leftExec) * 100).toFixed(1))
        : null;

    const leftPlan = left.metrics.planning_time_ms;
    const rightPlan = right.metrics.planning_time_ms;
    const planDelta =
      leftPlan !== null && rightPlan !== null ? Number((rightPlan - leftPlan).toFixed(3)) : null;

    const leftHit = left.metrics.shared_hit_blocks;
    const rightHit = right.metrics.shared_hit_blocks;
    const hitDelta = leftHit !== null && rightHit !== null ? rightHit - leftHit : null;

    const leftRead = left.metrics.shared_read_blocks;
    const rightRead = right.metrics.shared_read_blocks;
    const readDelta = leftRead !== null && rightRead !== null ? rightRead - leftRead : null;

    const nodeMatches = matchPlanNodes(left.plan.root, right.plan.root);

    const summaryNotes: string[] = [];
    if (left.plan.root.nodeType !== right.plan.root.nodeType) {
      summaryNotes.push(
        `Root operator changed from ${left.plan.root.nodeType} to ${right.plan.root.nodeType}.`,
      );
    }
    const addedCount = nodeMatches.filter((m) => m.status === 'added').length;
    const removedCount = nodeMatches.filter((m) => m.status === 'removed').length;
    if (addedCount > 0 || removedCount > 0) {
      summaryNotes.push(
        `Plan shape differs (${removedCount} node(s) removed/unmatched on left, ${addedCount} node(s) added/unmatched on right).`,
      );
    }
    if (summaryNotes.length === 0) {
      summaryNotes.push('Both runs share the same top-level plan structure.');
    }

    return {
      left_run: left,
      right_run: right,
      compatibility: {
        compatible: sameScenario && sameScale && sameParameters,
        controlled_comparable:
          sameScenario && sameScale && sameSeed && sameGenVer && sameTplVer && samePgVersion && samePgSettings && sameParameters,
        same_scenario: sameScenario,
        same_scale: sameScale,
        same_seed: sameSeed,
        same_generator_version: sameGenVer,
        same_template_version: sameTplVer,
        same_pg_version: samePgVersion,
        same_pg_settings: samePgSettings,
        same_parameters: sameParameters,
        warnings,
      },
      metric_deltas: {
        execution_time_delta_ms: execDelta,
        execution_time_delta_pct: execPct,
        planning_time_delta_ms: planDelta,
        plan_node_count_delta: right.metrics.plan_node_count - left.metrics.plan_node_count,
        shared_hit_blocks_delta: hitDelta,
        shared_read_blocks_delta: readDelta,
      },
      node_matches: nodeMatches,
      summary_notes: summaryNotes,
    };
  }

  async resetLabSandbox(): Promise<{ reset: boolean; message: string }> {
    await delay(this.latencyMs);
    return {
      reset: true,
      message: 'Mock lab sandbox state reset. Demo fixture seed remains 20261218.',
    };
  }

  async resetDemoHistory(): Promise<{ reset: boolean; message: string }> {
    await delay(this.latencyMs);
    this.seedInitialRuns();
    return {
      reset: true,
      message: 'Experiment history restored to initial 4 deterministic demo runs.',
    };
  }
}
