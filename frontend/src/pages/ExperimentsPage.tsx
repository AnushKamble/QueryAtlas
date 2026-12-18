import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, GitCompare, Search } from 'lucide-react';
import { NodeInspector } from '../components/inspector/NodeInspector';
import { PlanCanvas } from '../components/plan/PlanCanvas';
import { DemoFixtureBanner } from '../components/ui/DemoFixtureBanner';
import { StatePanel } from '../components/ui/StatePanel';
import { planScopeApi } from '../services/planScopeApi';
import type { ExperimentSummary, RunResponse } from '../types/planscope';
import { findPlanNodeById, flattenPlanTree, formatCount, formatMs } from '../utils/planSemantics';

export function ExperimentsPage() {
  const { runId } = useParams<{ runId?: string }>();
  if (runId) {
    return <ExperimentDetailView runId={runId} />;
  }
  return <ExperimentHistoryListView />;
}

function ExperimentHistoryListView() {
  const navigate = useNavigate();
  const [runs, setRuns] = useState<ExperimentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [scaleFilter, setScaleFilter] = useState('all');

  const fetchRuns = () => {
    setLoading(true);
    setError(null);
    planScopeApi
      .listRuns()
      .then((list) => {
        setRuns(list);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load experiment history.');
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchRuns();
  }, []);

  const filtered = useMemo(() => {
    return runs.filter((r) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        r.scenario_title.toLowerCase().includes(q) ||
        r.run_id.toLowerCase().includes(q) ||
        r.index_profile.toLowerCase().includes(q);
      const matchesScale = scaleFilter === 'all' || r.dataset_scale === scaleFilter;
      return matchesSearch && matchesScale;
    });
  }, [runs, search, scaleFilter]);

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 'var(--text-xl)' }}>Experiment History</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
            Reproducible execution runs with recorded scenario, dataset scale, index profile, and PostgreSQL version.
          </p>
        </div>
        <DemoFixtureBanner compact />
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 340 }}>
          <Search
            size={14}
            style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by scenario, run ID, or index..."
            aria-label="Search experiment runs"
            style={{
              width: '100%',
              padding: '7px 10px 7px 30px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-default)',
              background: 'var(--bg-input)',
              fontSize: 'var(--text-sm)',
            }}
          />
        </div>

        <select
          value={scaleFilter}
          onChange={(e) => setScaleFilter(e.target.value)}
          aria-label="Filter by dataset scale"
          style={{
            padding: '7px 10px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-default)',
            background: 'var(--bg-input)',
            fontSize: 'var(--text-sm)',
          }}
        >
          <option value="all">All scales</option>
          <option value="small">Small (1K)</option>
          <option value="medium">Medium (10K)</option>
          <option value="large">Large (100K)</option>
        </select>
      </div>

      {loading ? (
        <StatePanel variant="loading" title="Loading experiment history..." description="Fetching saved runs." />
      ) : error ? (
        <StatePanel variant="error" title="Could not load history" description={error} actionLabel="Retry" onAction={fetchRuns} />
      ) : filtered.length === 0 ? (
        <StatePanel
          variant="empty"
          title="No matching runs found"
          description="Run a scenario in Query Lab or clear your filters."
          actionLabel="Open Query Lab"
          onAction={() => navigate('/lab')}
        />
      ) : (
        <div className="surface-card" style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-xs)' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)', textAlign: 'left', color: 'var(--text-muted)' }}>
                <th style={{ padding: '10px 14px' }}>Scenario</th>
                <th style={{ padding: '10px 14px' }}>Scale</th>
                <th style={{ padding: '10px 14px' }}>Index Profile</th>
                <th style={{ padding: '10px 14px' }}>Root Node</th>
                <th style={{ padding: '10px 14px', textAlign: 'right' }}>Nodes</th>
                <th style={{ padding: '10px 14px', textAlign: 'right' }}>Exec Time</th>
                <th style={{ padding: '10px 14px' }}>PostgreSQL</th>
                <th style={{ padding: '10px 14px', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((run) => (
                <tr key={run.run_id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '10px 14px' }}>
                    <div style={{ fontWeight: 600 }}>{run.scenario_title}</div>
                    <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {run.run_id}
                    </div>
                  </td>
                  <td className="mono" style={{ padding: '10px 14px' }}>
                    {run.dataset_scale}
                  </td>
                  <td className="mono" style={{ padding: '10px 14px', color: 'var(--text-secondary)' }}>
                    {run.index_profile}
                  </td>
                  <td style={{ padding: '10px 14px' }}>
                    <span className="badge">{run.root_node_type}</span>
                  </td>
                  <td className="mono tabular-nums" style={{ padding: '10px 14px', textAlign: 'right' }}>
                    {run.plan_node_count}
                  </td>
                  <td className="mono tabular-nums" style={{ padding: '10px 14px', textAlign: 'right' }}>
                    {formatMs(run.execution_time_ms)}
                  </td>
                  <td style={{ padding: '10px 14px', color: 'var(--text-secondary)' }}>{run.postgres_version}</td>
                  <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: 6 }}>
                      <Link to={`/experiments/${run.run_id}`} className="btn btn-sm">
                        Inspect
                      </Link>
                      <Link to={`/lab?runId=${run.run_id}`} className="btn btn-sm btn-ghost" title="Reopen in Query Lab">
                        <ExternalLink size={13} />
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ExperimentDetailView({ runId }: { runId: string }) {
  const navigate = useNavigate();
  const [run, setRun] = useState<RunResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>('root');

  useEffect(() => {
    setLoading(true);
    setError(null);
    planScopeApi
      .getRun(runId)
      .then((res) => {
        setRun(res);
        setSelectedNodeId(res.plan.root.id);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Run not found.');
        setLoading(false);
      });
  }, [runId]);

  if (loading) {
    return (
      <div style={{ padding: 24 }}>
        <StatePanel variant="loading" title="Loading run artifact..." description="Fetching normalized plan and metadata." />
      </div>
    );
  }

  if (error || !run) {
    return (
      <div style={{ padding: 24 }}>
        <StatePanel
          variant="error"
          title="Run not found"
          description={error ?? 'Unknown error.'}
          actionLabel="Back to history"
          onAction={() => navigate('/experiments')}
        />
      </div>
    );
  }

  const allNodes = flattenPlanTree(run.plan.root);
  const selectedNode = selectedNodeId ? findPlanNodeById(run.plan.root, selectedNodeId) : null;

  return (
    <div style={{ maxWidth: 1320, margin: '0 auto', padding: '20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Link to="/experiments" className="btn btn-ghost btn-sm">
            <ArrowLeft size={14} />
            <span>History</span>
          </Link>
          <h1 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>{run.scenario_title}</h1>
          <span className="badge mono">{run.run_id}</span>
          {run.isDemoFixture && <DemoFixtureBanner compact />}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Link to={`/compare`} className="btn btn-sm">
            <GitCompare size={13} />
            <span>Compare</span>
          </Link>
          <Link to={`/lab?runId=${run.run_id}`} className="btn btn-sm btn-primary">
            <ExternalLink size={13} />
            <span>Reopen in Query Lab</span>
          </Link>
        </div>
      </div>

      {/* Metadata strip */}
      <div className="surface-card" style={{ padding: '10px 14px', display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 'var(--text-xs)' }}>
        <span>
          <span style={{ color: 'var(--text-muted)' }}>Scale: </span>
          <strong className="mono">{run.dataset.scale}</strong>
        </span>
        <span>
          <span style={{ color: 'var(--text-muted)' }}>Index Profile: </span>
          <strong className="mono">{run.configuration.index_profile}</strong>
        </span>
        <span>
          <span style={{ color: 'var(--text-muted)' }}>Planning: </span>
          <strong className="mono tabular-nums">{formatMs(run.metrics.planning_time_ms)}</strong>
        </span>
        <span>
          <span style={{ color: 'var(--text-muted)' }}>Execution: </span>
          <strong className="mono tabular-nums">{formatMs(run.metrics.execution_time_ms)}</strong>
        </span>
        <span>
          <span style={{ color: 'var(--text-muted)' }}>Shared Hit / Read: </span>
          <strong className="mono tabular-nums">
            {formatCount(run.metrics.shared_hit_blocks)} / {formatCount(run.metrics.shared_read_blocks)}
          </strong>
        </span>
        <span>
          <span style={{ color: 'var(--text-muted)' }}>Seed: </span>
          <strong className="mono">{run.dataset.seed}</strong>
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: 14, minHeight: 500 }}>
        <div className="surface-card" style={{ overflow: 'hidden', height: 520 }}>
          <PlanCanvas root={run.plan.root} selectedNodeId={selectedNodeId} onSelectNode={setSelectedNodeId} />
        </div>
        <div className="surface-card" style={{ overflowY: 'auto', maxHeight: 520 }}>
          <NodeInspector node={selectedNode} allNodes={allNodes} />
        </div>
      </div>
    </div>
  );
}
