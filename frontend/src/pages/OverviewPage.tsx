import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Compass,
  Database,
  GitCompare,
  Layers,
  Loader2,
  Play,
  Sparkles,
} from 'lucide-react';
import { DemoFixtureBanner } from '../components/ui/DemoFixtureBanner';
import { StatePanel } from '../components/ui/StatePanel';
import { useConnection } from '../context/ConnectionContext';
import { planScopeApi } from '../services/planScopeApi';
import type {
  DatasetScale,
  ExperimentSummary,
  PlanNode,
  RunResponse,
  ScenarioDetail,
  ScenarioSummary,
} from '../types/planscope';
import { flattenPlanTree, formatCount, formatMs, getOperatorFamily } from '../utils/planSemantics';

function MiniPlanTree({ root }: { root: PlanNode }) {
  const nodes = useMemo(() => flattenPlanTree(root).slice(0, 8), [root]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
      {nodes.map((n) => {
        const depth = Math.min(3, n.id.split('/').length - 1);
        const family = getOperatorFamily(n.nodeType);
        const borderColor =
          family === 'scan'
            ? 'var(--op-scan)'
            : family === 'join'
              ? 'var(--op-join)'
              : family === 'sort_agg'
                ? 'var(--op-sort)'
                : 'var(--op-other)';
        return (
          <div
            key={n.id}
            style={{
              marginLeft: depth * 16,
              padding: '8px 11px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-default)',
              borderLeft: `3px solid ${borderColor}`,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              fontSize: 'var(--text-xs)',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{n.nodeType}</div>
              {(n.relationName || n.indexName) && (
                <div
                  className="mono"
                  style={{
                    fontSize: 10.5,
                    color: 'var(--text-secondary)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {n.relationName ?? ''}
                  {n.indexName ? ` · ${n.indexName}` : ''}
                </div>
              )}
            </div>
            <div className="mono tabular-nums" style={{ color: 'var(--text-secondary)', fontSize: 11, flexShrink: 0 }}>
              {formatCount(n.actualRows)} rows · {formatMs(n.actualTotalTimeMs)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ScenarioConceptDiagram({ category }: { category: ScenarioSummary['category'] }) {
  if (category === 'index-selectivity') {
    return (
      <svg viewBox="0 0 240 54" width="100%" height="54" aria-hidden="true">
        <rect x="4" y="10" width="66" height="32" rx="6" fill="var(--bg-elevated)" stroke="var(--op-scan)" />
        <text x="37" y="30" textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontFamily="monospace">
          B-Tree Index
        </text>
        <line x1="70" y1="26" x2="96" y2="26" stroke="var(--accent-primary)" strokeWidth="1.5" />
        <rect x="96" y="10" width="68" height="32" rx="6" fill="var(--bg-elevated)" stroke="var(--op-sort)" />
        <text x="130" y="30" textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontFamily="monospace">
          Ordered Scan
        </text>
        <line x1="164" y1="26" x2="188" y2="26" stroke="var(--accent-primary)" strokeWidth="1.5" />
        <rect x="188" y="10" width="48" height="32" rx="6" fill="var(--bg-elevated)" stroke="var(--status-success)" />
        <text x="212" y="30" textAnchor="middle" fill="var(--status-success)" fontSize="10" fontFamily="monospace">
          LIMIT 25
        </text>
      </svg>
    );
  }
  if (category === 'selectivity-tradeoff') {
    return (
      <svg viewBox="0 0 240 54" width="100%" height="54" aria-hidden="true">
        <rect x="4" y="10" width="104" height="32" rx="6" fill="var(--bg-elevated)" stroke="var(--op-scan)" />
        <rect x="8" y="14" width="6" height="24" rx="2" fill="var(--status-success)" />
        <text x="60" y="30" textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontFamily="monospace">
          Narrow (~2%)
        </text>
        <rect x="120" y="10" width="116" height="32" rx="6" fill="var(--bg-elevated)" stroke="var(--status-caution)" />
        <rect x="124" y="14" width="48" height="24" rx="2" fill="var(--status-caution)" opacity="0.45" />
        <text x="180" y="30" textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontFamily="monospace">
          Broad (~45%)
        </text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 240 54" width="100%" height="54" aria-hidden="true">
      <rect x="4" y="8" width="64" height="20" rx="5" fill="var(--bg-elevated)" stroke="var(--op-scan)" />
      <text x="36" y="21" textAnchor="middle" fill="var(--text-primary)" fontSize="9.5" fontFamily="monospace">
        orders
      </text>
      <rect x="4" y="31" width="64" height="20" rx="5" fill="var(--bg-elevated)" stroke="var(--op-scan)" />
      <text x="36" y="44" textAnchor="middle" fill="var(--text-primary)" fontSize="9.5" fontFamily="monospace">
        order_items
      </text>
      <line x1="68" y1="18" x2="98" y2="27" stroke="var(--op-join)" strokeWidth="1.5" />
      <line x1="68" y1="41" x2="98" y2="27" stroke="var(--op-join)" strokeWidth="1.5" />
      <rect x="98" y="12" width="64" height="30" rx="6" fill="var(--bg-elevated)" stroke="var(--op-join)" />
      <text x="130" y="30" textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontFamily="monospace">
        Join (Loops)
      </text>
      <line x1="162" y1="27" x2="184" y2="27" stroke="var(--op-sort)" strokeWidth="1.5" />
      <rect x="184" y="12" width="52" height="30" rx="6" fill="var(--bg-elevated)" stroke="var(--op-sort)" />
      <text x="210" y="30" textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontFamily="monospace">
        Group
      </text>
    </svg>
  );
}

export function OverviewPage() {
  const navigate = useNavigate();
  const { phase, sandboxStatus } = useConnection();
  const [scenarios, setScenarios] = useState<ScenarioSummary[]>([]);
  const [featuredDetail, setFeaturedDetail] = useState<ScenarioDetail | null>(null);
  const [recentRuns, setRecentRuns] = useState<ExperimentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Interactive overview experiment controls (default: Customer Orders, large, baseline)
  const [scale, setScale] = useState<DatasetScale>('large');
  const [indexProfile, setIndexProfile] = useState<string>('baseline');
  const [activeRun, setActiveRun] = useState<RunResponse | null>(null);
  const [artifactSource, setArtifactSource] = useState<'saved' | 'fresh' | 'none'>('none');
  const [runningLive, setRunningLive] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);

  const loadData = useCallback(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      planScopeApi.listScenarios(),
      planScopeApi.getScenario('customer-orders-by-date'),
      planScopeApi.listRuns({ limit: 12 }),
    ])
      .then(async ([sc, detail, runs]) => {
        setScenarios(sc);
        setFeaturedDetail(detail);
        setRecentRuns(runs);
        setLoading(false);

        const match = runs.find(
          (r) =>
            r.scenario_id === 'customer-orders-by-date' &&
            r.dataset_scale === 'large' &&
            r.index_profile === 'baseline',
        );
        if (match) {
          const full = await planScopeApi.getRun(match.run_id);
          setActiveRun(full);
          setArtifactSource('saved');
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load QueryAtlas overview.');
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    const timer = setTimeout(loadData, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  // When user changes scale or index profile, look up matching saved artifact without inventing results
  const handleSelectConfig = async (nextScale: DatasetScale, nextProfile: string) => {
    setScale(nextScale);
    setIndexProfile(nextProfile);
    setRunError(null);
    const match = recentRuns.find(
      (r) =>
        r.scenario_id === 'customer-orders-by-date' &&
        r.dataset_scale === nextScale &&
        r.index_profile === nextProfile,
    );
    if (match) {
      try {
        const full = await planScopeApi.getRun(match.run_id);
        setActiveRun(full);
        setArtifactSource('saved');
      } catch {
        setActiveRun(null);
        setArtifactSource('none');
      }
    } else {
      setActiveRun(null);
      setArtifactSource('none');
    }
  };

  const handleRunLive = async () => {
    if (!featuredDetail || runningLive) return;
    setRunningLive(true);
    setRunError(null);
    try {
      const result = await planScopeApi.runScenario({
        scenario_id: featuredDetail.id,
        dataset_scale: scale,
        index_profile: indexProfile,
        parameters: { customer_cohort: 'selective', date_window: 'recent_30d' },
      });
      setActiveRun(result);
      setArtifactSource('fresh');
      const updatedRuns = await planScopeApi.listRuns({ limit: 12 });
      setRecentRuns(updatedRuns);
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Experiment execution failed.');
    } finally {
      setRunningLive(false);
    }
  };

  const comparePair = useMemo(() => {
    const base = recentRuns.find((r) => r.scenario_id === 'customer-orders-by-date' && r.index_profile === 'baseline');
    const idx = recentRuns.find(
      (r) => r.scenario_id === 'customer-orders-by-date' && r.index_profile === 'customer_date_index',
    );
    if (base && idx) return `/compare/${base.run_id}/${idx.run_id}`;
    return '/compare';
  }, [recentRuns]);

  return (
    <div style={{ maxWidth: 1280, margin: '0 auto', padding: '24px 24px', display: 'flex', flexDirection: 'column', gap: 24 }}>
      <DemoFixtureBanner mode={sandboxStatus?.mode} />

      {/* Heading & Primary CTA */}
      <section style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 16 }}>
        <div style={{ maxWidth: 680 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <span className="badge badge-accent">QueryAtlas · PostgreSQL Query-Plan Workbench</span>
            <span className="badge">
              {phase === 'live'
                ? `PostgreSQL ${sandboxStatus?.postgres_version ?? '16'}`
                : phase === 'sample'
                  ? 'Sample Mode'
                  : 'Sandbox'}
            </span>
          </div>
          <h1 style={{ margin: '0 0 8px 0', fontSize: 'var(--text-2xl)', lineHeight: 1.18, letterSpacing: '-0.02em' }}>
            See how PostgreSQL actually executes a query.
          </h1>
          <p style={{ margin: 0, fontSize: 'var(--text-base)', color: 'var(--text-secondary)' }}>
            Run curated queries against an isolated PostgreSQL sandbox, inspect the returned execution plan tree, and
            compare what changes when dataset scale or indexes change.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate(`/lab?scenario=customer-orders-by-date&scale=${scale}&profile=${indexProfile}&demo=1`)}
          >
            <Play size={15} />
            <span>Start interactive experiment</span>
          </button>
          <Link to="/scenarios" className="btn">
            <Compass size={15} />
            <span>Browse scenarios</span>
          </Link>
        </div>
      </section>

      {loading ? (
        <StatePanel
          variant="loading"
          title="Loading interactive experiment..."
          description="Fetching scenario metadata and saved PostgreSQL runs."
        />
      ) : error ? (
        <StatePanel
          variant="error"
          title="Unable to load QueryAtlas overview"
          description={error}
          actionLabel="Retry"
          onAction={loadData}
        />
      ) : (
        <>
          {/* Substantial Interactive Experiment Panel */}
          {featuredDetail && (
            <section className="surface-card" style={{ padding: 20 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                  paddingBottom: 14,
                  marginBottom: 16,
                  borderBottom: '1px solid var(--border-subtle)',
                }}
              >
                <div>
                  <div style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--accent-primary)', textTransform: 'uppercase' }}>
                    Interactive Experiment Preview
                  </div>
                  <h2 style={{ margin: '2px 0 0 0', fontSize: 'var(--text-lg)' }}>{featuredDetail.title}</h2>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Link to={comparePair} className="btn btn-sm">
                    <GitCompare size={13} />
                    <span>Compare configurations</span>
                  </Link>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() =>
                      navigate(`/lab?scenario=${featuredDetail.id}&scale=${scale}&profile=${indexProfile}`)
                    }
                  >
                    <span>Open in Query Lab</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))',
                  gap: 20,
                  alignItems: 'start',
                }}
              >
                {/* Left: Question & Controls */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-primary)', fontWeight: 500 }}>
                    {featuredDetail.question}
                  </p>

                  <div>
                    <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                      DATASET SCALE
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                      {featuredDetail.supportedScales.map((sc) => (
                        <button
                          key={sc}
                          type="button"
                          className={`btn btn-sm ${scale === sc ? 'btn-primary' : ''}`}
                          onClick={() => handleSelectConfig(sc, indexProfile)}
                          aria-pressed={scale === sc}
                        >
                          {featuredDetail.scaleDetails[sc].shortLabel}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                      INDEX PROFILE
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {featuredDetail.indexProfiles.map((prof) => (
                        <button
                          key={prof.id}
                          type="button"
                          onClick={() => handleSelectConfig(scale, prof.id)}
                          aria-pressed={indexProfile === prof.id}
                          style={{
                            textAlign: 'left',
                            padding: '8px 10px',
                            borderRadius: 'var(--radius-md)',
                            border: `1px solid ${indexProfile === prof.id ? 'var(--accent-primary)' : 'var(--border-default)'}`,
                            background: indexProfile === prof.id ? 'var(--accent-primary-dim)' : 'var(--bg-elevated)',
                            cursor: 'pointer',
                            fontSize: 'var(--text-xs)',
                          }}
                        >
                          <div style={{ fontWeight: 600 }}>{prof.label}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleRunLive}
                    disabled={runningLive}
                  >
                    {runningLive ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
                    <span>{runningLive ? 'Running in PostgreSQL...' : 'Run live experiment'}</span>
                  </button>
                </div>

                {/* Center: Readable Miniature Plan */}
                <div
                  style={{
                    background: 'var(--bg-canvas)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    padding: 14,
                    minHeight: 240,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--text-xs)' }}>
                    <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>Execution Plan Tree</span>
                    {activeRun ? (
                      <span className={`badge ${activeRun.isDemoFixture ? 'badge-caution' : 'badge-success'}`}>
                        {activeRun.isDemoFixture
                          ? 'Sample fixture'
                          : artifactSource === 'fresh'
                            ? 'Freshly executed'
                            : 'Saved run'}
                      </span>
                    ) : (
                      <span className="badge">Not yet run</span>
                    )}
                  </div>

                  {runError ? (
                    <StatePanel
                      variant="error"
                      compact
                      title="Execution failed"
                      description={runError}
                      actionLabel="Retry"
                      onAction={handleRunLive}
                    />
                  ) : activeRun ? (
                    <MiniPlanTree root={activeRun.plan.root} />
                  ) : (
                    <StatePanel
                      variant="empty"
                      compact
                      title="No saved run for this configuration"
                      description="Click Run live experiment to execute this scenario against PostgreSQL."
                      actionLabel="Run live experiment"
                      onAction={handleRunLive}
                    />
                  )}
                </div>

                {/* Right: Execution Metrics & Explanation */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="surface-card" style={{ padding: 14, background: 'var(--bg-elevated)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                      <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Observed Measurements</span>
                      {activeRun && (
                        <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {activeRun.run_id}
                        </span>
                      )}
                    </div>
                    {activeRun ? (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 'var(--text-xs)' }}>
                        <div>
                          <div style={{ color: 'var(--text-muted)' }}>Execution Time</div>
                          <div className="mono tabular-nums" style={{ fontSize: 'var(--text-md)', fontWeight: 700 }}>
                            {formatMs(activeRun.metrics.execution_time_ms)}
                          </div>
                        </div>
                        <div>
                          <div style={{ color: 'var(--text-muted)' }}>Planning Time</div>
                          <div className="mono tabular-nums" style={{ fontSize: 'var(--text-md)', fontWeight: 700 }}>
                            {formatMs(activeRun.metrics.planning_time_ms)}
                          </div>
                        </div>
                        <div>
                          <div style={{ color: 'var(--text-muted)' }}>Shared Hit Blocks</div>
                          <div className="mono tabular-nums" style={{ fontWeight: 600 }}>
                            {formatCount(activeRun.metrics.shared_hit_blocks)}
                          </div>
                        </div>
                        <div>
                          <div style={{ color: 'var(--text-muted)' }}>Shared Read Blocks</div>
                          <div className="mono tabular-nums" style={{ fontWeight: 600 }}>
                            {formatCount(activeRun.metrics.shared_read_blocks)}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                        Run this configuration to observe real execution time and buffer blocks.
                      </div>
                    )}
                  </div>

                  <div
                    style={{
                      padding: 12,
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--accent-primary-dim)',
                      border: '1px solid var(--accent-primary-border)',
                      fontSize: 'var(--text-xs)',
                      lineHeight: 1.55,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, marginBottom: 4 }}>
                      <Sparkles size={13} style={{ color: 'var(--accent-primary)' }} />
                      <span>What to notice</span>
                    </div>
                    <div style={{ color: 'var(--text-secondary)' }}>
                      {indexProfile === 'baseline'
                        ? 'Without a composite index on (customer_id, created_at DESC), PostgreSQL often scans orders and runs a Sort node before LIMIT 25.'
                        : 'Adding an index does not guarantee it will be chosen: on small tables (1K rows), PostgreSQL may still prefer a Sequential Scan.'}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Scenario Showcase with Distinct Conceptual Diagrams */}
          <section>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>Curated Scenarios</h2>
              <Link to="/scenarios" style={{ fontSize: 'var(--text-xs)', color: 'var(--accent-primary)' }}>
                View all scenarios →
              </Link>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: 14 }}>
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
                    <p style={{ margin: '0 0 10px 0', fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                      {sc.question}
                    </p>
                    <div
                      style={{
                        padding: '6px 8px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-canvas)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <ScenarioConceptDiagram category={sc.category} />
                    </div>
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
              ))}
            </div>
          </section>

          {/* Recent Experiments */}
          <section>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 'var(--text-lg)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <Layers size={17} style={{ color: 'var(--accent-secondary)' }} />
                <span>Recent Experiments</span>
              </h2>
              <Link to="/experiments" style={{ fontSize: 'var(--text-xs)', color: 'var(--accent-primary)' }}>
                View full history →
              </Link>
            </div>
            {recentRuns.length === 0 ? (
              <StatePanel
                variant="empty"
                compact
                title="No experiments recorded yet"
                description="Run the interactive experiment above or open Query Lab."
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
                    {recentRuns.slice(0, 5).map((run) => (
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
                            <Database size={12} />
                            <span>Inspect</span>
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
