import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, Compass, Database, FlaskConical, GitCompare, Play } from 'lucide-react';
import { DemoFixtureBanner } from '../components/ui/DemoFixtureBanner';
import { StatePanel } from '../components/ui/StatePanel';
import { planScopeApi } from '../services/planScopeApi';
import type { ExperimentSummary, SandboxStatus, ScenarioSummary } from '../types/planscope';
import { formatMs } from '../utils/planSemantics';

export function OverviewPage() {
  const navigate = useNavigate();
  const [scenarios, setScenarios] = useState<ScenarioSummary[]>([]);
  const [recentRuns, setRecentRuns] = useState<ExperimentSummary[]>([]);
  const [sandbox, setSandbox] = useState<SandboxStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = () => {
    setLoading(true);
    setError(null);
    Promise.all([planScopeApi.listScenarios(), planScopeApi.listRuns({ limit: 4 }), planScopeApi.getSandboxStatus()])
      .then(([sc, runs, sb]) => {
        setScenarios(sc);
        setRecentRuns(runs);
        setSandbox(sb);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load overview data.');
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, []);

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 22 }}>
      <DemoFixtureBanner mode={sandbox?.mode} />

      {/* Compact Hero */}
      <section
        className="surface-card"
        style={{
          padding: '24px 26px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: 24,
          alignItems: 'center',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="badge badge-accent">PostgreSQL Query-Plan Workbench</span>
            <span className="badge">{sandbox?.postgres_version ?? 'PostgreSQL 16'}</span>
          </div>
          <h1 style={{ margin: 0, fontSize: 'var(--text-2xl)', lineHeight: 1.2, letterSpacing: '-0.02em' }}>
            See how PostgreSQL chooses a query plan.
          </h1>
          <p style={{ margin: 0, fontSize: 'var(--text-base)', color: 'var(--text-secondary)', maxWidth: 560 }}>
            Run a controlled scenario, inspect the execution tree, and compare what changes when dataset scale,
            selectivity, or indexes change.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate('/lab?scenario=customer-orders-by-date&scale=large&profile=baseline&demo=1')}
            >
              <Play size={15} />
              <span>Start guided experiment</span>
            </button>
            <Link to="/scenarios" className="btn">
              <Compass size={15} />
              <span>Browse scenarios</span>
            </Link>
            <Link to="/compare" className="btn btn-ghost">
              <GitCompare size={15} />
              <span>Compare demo runs</span>
            </Link>
          </div>
        </div>

        {/* Compact sample plan preview */}
        <div
          style={{
            background: 'var(--bg-canvas)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--text-xs)' }}>
            <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>Sample Plan Flow (Customer Orders · 100K)</span>
            <span className="badge">Example</span>
          </div>
          {[
            { op: 'Limit', detail: '25 rows · 0.14 ms', color: 'var(--op-sort)', indent: 0 },
            { op: 'Nested Loop', detail: 'Inner join · 0.13 ms', color: 'var(--op-join)', indent: 14 },
            { op: 'Index Scan', detail: 'idx_orders_customer_created_desc · 0.09 ms', color: 'var(--op-scan)', indent: 28 },
          ].map((node) => (
            <div
              key={node.op}
              style={{
                marginLeft: node.indent,
                padding: '7px 10px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-default)',
                borderLeft: `3px solid ${node.color}`,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                fontSize: 'var(--text-xs)',
              }}
            >
              <span style={{ fontWeight: 600 }}>{node.op}</span>
              <span className="mono" style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                {node.detail}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Compact status strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 12,
        }}
      >
        <div className="surface-card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <FlaskConical size={18} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Curated Scenarios</div>
            <div style={{ fontWeight: 600 }}>{scenarios.length || 3} interactive lessons</div>
          </div>
        </div>
        <div className="surface-card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <Database size={18} style={{ color: 'var(--accent-secondary)' }} />
          <div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Supported Scales</div>
            <div style={{ fontWeight: 600 }}>1K · 10K · 100K rows</div>
          </div>
        </div>
        <div className="surface-card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <BookOpen size={18} style={{ color: 'var(--status-success)' }} />
          <div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Sandbox Mode</div>
            <div style={{ fontWeight: 600 }}>
              {sandbox?.mode === 'local_postgres_sandbox' ? 'Local PG 16 Ready' : 'Deterministic Mock Mode'}
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <StatePanel
          variant="loading"
          title="Loading scenarios and recent experiments..."
          description="Preparing curated scenario cards."
        />
      ) : error ? (
        <StatePanel
          variant="error"
          title="Unable to load overview"
          description={error}
          actionLabel="Retry"
          onAction={loadData}
        />
      ) : (
        <>
          {/* Three scenario cards */}
          <section>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>Curated Scenarios</h2>
              <Link to="/scenarios" style={{ fontSize: 'var(--text-xs)', color: 'var(--accent-primary)' }}>
                View all scenarios →
              </Link>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: 14,
              }}
            >
              {scenarios.map((sc) => (
                <div
                  key={sc.id}
                  className="surface-card"
                  style={{ padding: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                      <span className="badge badge-accent">{sc.categoryLabel}</span>
                      <span className="badge" style={{ textTransform: 'capitalize' }}>
                        {sc.difficulty}
                      </span>
                    </div>
                    <h3 style={{ margin: '0 0 6px 0', fontSize: 'var(--text-md)' }}>{sc.title}</h3>
                    <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                      {sc.question}
                    </p>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                      {sc.tables.map((t) => (
                        <span key={t} className="badge mono">
                          {t}
                        </span>
                      ))}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        style={{ flex: 1 }}
                        onClick={() => navigate(`/lab?scenario=${sc.id}&demo=1`)}
                      >
                        <span>Open in Query Lab</span>
                        <ArrowRight size={13} />
                      </button>
                      <Link to={`/scenarios/${sc.id}`} className="btn btn-sm">
                        Details
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Recent experiments */}
          <section>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>Recent Demo Experiments</h2>
              <Link to="/experiments" style={{ fontSize: 'var(--text-xs)', color: 'var(--accent-primary)' }}>
                View history →
              </Link>
            </div>
            {recentRuns.length === 0 ? (
              <StatePanel
                variant="empty"
                compact
                title="No experiments recorded yet"
                description="Launch a scenario in Query Lab to create your first run."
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
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Exec Time</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentRuns.map((run) => (
                      <tr key={run.run_id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '10px 14px', fontWeight: 600 }}>{run.scenario_title}</td>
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
                          {formatMs(run.execution_time_ms)}
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                          <Link to={`/experiments/${run.run_id}`} className="btn btn-sm">
                            Inspect
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
