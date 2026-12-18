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
import { MockPlanScopeApi } from './mockPlanScopeApi';

/**
 * Real HTTP adapter for Antigravity backend integration.
 * Maps PlanScopeApi methods to FastAPI /api/v1/* endpoints.
 */
export class RealPlanScopeApi implements PlanScopeApi {
  private readonly baseUrl: string;

  constructor(baseUrl = '/api/v1') {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  private async requestJson<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
      ...init,
    });
    if (!response.ok) {
      let message = `API request failed (${response.status})`;
      try {
        const err = (await response.json()) as { code?: string; message?: string };
        if (err.code && err.message) {
          message = `${err.code}: ${err.message}`;
        }
      } catch {
        // ignore JSON parse errors
      }
      throw new Error(message);
    }
    return (await response.json()) as T;
  }

  getHealth() {
    return this.requestJson<{ status: 'ok'; version: string; mode: 'mock_fixture' | 'local_postgres_sandbox' }>(
      '/health',
    );
  }

  getSandboxStatus() {
    return this.requestJson<SandboxStatus>('/sandbox/status');
  }

  listScenarios() {
    return this.requestJson<ScenarioSummary[]>('/scenarios');
  }

  getScenario(scenarioId: string) {
    return this.requestJson<ScenarioDetail>(`/scenarios/${encodeURIComponent(scenarioId)}`);
  }

  prepareScenario(scenarioId: string, req: PrepareScenarioRequest) {
    return this.requestJson<PrepareScenarioResponse>(`/scenarios/${encodeURIComponent(scenarioId)}/prepare`, {
      method: 'POST',
      body: JSON.stringify(req),
    });
  }

  runScenario(req: RunRequest) {
    return this.requestJson<RunResponse>('/runs', {
      method: 'POST',
      body: JSON.stringify(req),
    });
  }

  getRun(runId: string) {
    return this.requestJson<RunResponse>(`/runs/${encodeURIComponent(runId)}`);
  }

  listRuns(filters?: {
    scenario_id?: string;
    dataset_scale?: DatasetScale;
    index_profile?: string;
    limit?: number;
  }) {
    const params = new URLSearchParams();
    if (filters?.scenario_id) params.set('scenario_id', filters.scenario_id);
    if (filters?.dataset_scale) params.set('dataset_scale', filters.dataset_scale);
    if (filters?.index_profile) params.set('index_profile', filters.index_profile);
    if (filters?.limit) params.set('limit', String(filters.limit));
    const qs = params.toString();
    return this.requestJson<ExperimentSummary[]>(`/runs${qs ? `?${qs}` : ''}`);
  }

  compareRuns(leftRunId: string, rightRunId: string) {
    return this.requestJson<ComparisonResponse>('/compare', {
      method: 'POST',
      body: JSON.stringify({ left_run_id: leftRunId, right_run_id: rightRunId }),
    });
  }

  resetLabSandbox() {
    return this.requestJson<{ reset: boolean; message: string }>('/sandbox/reset', { method: 'POST' });
  }

  resetDemoHistory() {
    return this.requestJson<{ reset: boolean; message: string }>('/experiments/reset-demo', { method: 'POST' });
  }
}

const useRealApi = import.meta.env.VITE_USE_REAL_API === 'true';

export const planScopeApi: PlanScopeApi = useRealApi
  ? new RealPlanScopeApi(import.meta.env.VITE_API_BASE_URL || '/api/v1')
  : new MockPlanScopeApi();
