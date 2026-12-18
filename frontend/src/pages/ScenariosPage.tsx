import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Database, Loader2, Play, Search } from 'lucide-react';
import { DemoFixtureBanner } from '../components/ui/DemoFixtureBanner';
import { StatePanel } from '../components/ui/StatePanel';
import { useConnection } from '../context/ConnectionContext';
import { planScopeApi } from '../services/planScopeApi';
import type { RunResponse, ScenarioDetail, ScenarioSummary } from '../types/planscope';
import { flattenPlanTree, formatCount, formatMs } from '../utils/planSemantics';

function ScenarioCardDiagram({ category }: { category: ScenarioSummary['category'] }) {
  if (category === 'index-selectivity') {
    return (
      <svg viewBox="0 0 260 56" width="100%" height="56" aria-hidden="true">
        <rect x="4" y="10" width="72" height="34" rx="6" fill="var(--bg-elevated)" stroke="var(--op-scan)" />
        <text x="40" y="31" textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontFamily="monospace">
          B-Tree Index
        </text>
        <line x1="76" y1="27" x2="100" y2="27" stroke="var(--accent-primary)" strokeWidth="1.5" />
        <rect x="100" y="10" width="80" height="34" rx="6" fill="var(--bg-elevated)" stroke="var(--op-sort)" />
        <text x="140" y="31" textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontFamily="monospace">
          Ordered Scan
        </text>
        <line x1="180" y1="27" x2="202" y2="27" stroke="var(--accent-primary)" strokeWidth="1.5" />
        <rect x="202" y="10" width="54" height="34" rx="6" fill="var(--bg-elevated)" stroke="var(--status-success)" />
        <text x="229" y="31" textAnchor="middle" fill="var(--status-success)" fontSize="10" fontFamily="monospace">
          LIMIT 25
        </text>
      </svg>
    );
  }
  if (category === 'selectivity-tradeoff') {
    return (
      <svg viewBox="0 0 260 56" width="100%" height="56" aria-hidden="true">
        <rect x="4" y="10" width="114" height="34" rx="6" fill="var(--bg-elevated)" stroke="var(--op-scan)" />
        <rect x="8" y="15" width="7" height="24" rx="2" fill="var(--status-success)" />
        <text x="66" y="31" textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontFamily="monospace">
          Narrow (~2%)
        </text>
        <rect x="128" y="10" width="128" height="34" rx="6" fill="var(--bg-elevated)" stroke="var(--status-caution)" />
        <rect x="132" y="15" width="52" height="24" rx="2" fill="var(--status-caution)" opacity="0.45" />
        <text x="218" y="31" textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontFamily="monospace">
          Broad (~45%)
        </text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 260 56" width="100%" height="56" aria-hidden="true">
      <rect x="4" y="8" width="72" height="20" rx="5" fill="var(--bg-elevated)" stroke="var(--op-scan)" />
      <text x="40" y="21" textAnchor="middle" fill="var(--text-primary)" fontSize="9.5" fontFamily="monospace">
        orders
      </text>
      <rect x="4" y="31" width="72" height="20" rx="5" fill="var(--bg-elevated)" stroke="var(--op-scan)" />
      <text x="40" y="44" textAnchor="middle" fill="var(--text-primary)" fontSize="9.5" fontFamily="monospace">
        order_items
      </text>
      <line x1="76" y1="18" x2="108" y2="28" stroke="var(--op-join)" strokeWidth="1.5" />
      <line x1="76" y1="41" x2="108" y2="28" stroke="var(--op-join)" strokeWidth="1.5" />
      <rect x="108" y="12" width="74" height="32" rx="6" fill="var(--bg-elevated)" stroke="var(--op-join)" />
      <text x="145" y="31" textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontFamily="monospace">
        Join (Loops)
      </text>
      <line x1="182" y1="28" x2="202" y2="28" stroke="var(--op-sort)" strokeWidth="1.5" />
      <rect x="202" y="12" width="54" height="32" rx="6" fill="var(--bg-elevated)" stroke="var(--op-sort)" />
      <text x="229" y="31" textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontFamily="monospace">
        Group
      </text>
    </svg>
  );
}

function SelectivityPlayground({ detail }: { detail: ScenarioDetail }) {
  const [preset, setPreset] = useState<'narrow' | 'broad'>('narrow');
  const [profile, setProfile] = useState<string>('category_index');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runResult, setRunResult] = useState<RunResponse | null>(null);

  const matchCount = preset === 'narrow' ? 2 : 45;
  const cells = Array.from({ length: 100 }, (_, i) => i < matchCount);

  const handleRunPlayground = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await planScopeApi.runScenario({
        scenario_id: detail.id,
        dataset_scale: 'large',
        index_profile: profile,
        parameters: { selectivity_preset: preset },
      });
      setRunResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Playground run failed.');
    } finally {
      setRunning(false);
    }
  };

  const scanNode = useMemo(() => {
    if (!runResult) return null;
    const all = flattenPlanTree(runResult.plan.root);
    return all.find((n) => n.nodeType.toLowerCase().includes('scan')) ?? runResult.plan.root;
  }, [runResult]);

  return (
    <section className="surface-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 'var(--text-md)' }}>Selectivity Playground (100K Products)</h2>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', marginTop: 2 }}>
            Explore how predicate selectivity influences PostgreSQL scan choice. Neither scan type is guaranteed.
          </div>
        </div>
        <span className="badge badge-accent">Conceptual Distribution + Live Execution</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: 16 }}>
        {/* Conceptual 100-cell table population */}
        <div style={{ padding: 12, borderRadius: 'var(--radius-md)', background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)', marginBottom: 8 }}>
            <span style={{ fontWeight: 600 }}>Conceptual Table Slice ({matchCount}% matching)</span>
            <span className="mono" style={{ color: 'var(--text-muted)' }}>
              {preset === 'narrow' ? '~2,000 / 100,000' : '~45,000 / 100,000'}
            </span>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(20, 1fr)',
              gap: 3,
            }}
            aria-label={`Conceptual illustration showing ${matchCount} percent matching rows`}
          >
            {cells.map((matched, i) => (
              <div
                key={i}
                style={{
                  height: 10,
                  borderRadius: 2,
                  background: matched
                    ? preset === 'narrow'
                      ? 'var(--status-success)'
                      : 'var(--status-caution)'
                    : 'var(--bg-elevated)',
                }}
              />
            ))}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8 }}>
            Conceptual illustration of category skew in <span className="mono">lab.products</span>. Broad matches (~45%)
            often make a Sequential Scan faster than random index fetches.
          </div>
        </div>

        {/* Controls & Observed Planner Choice */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div>
              <label htmlFor="pg-preset" style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                Selectivity Preset
              </label>
              <select
                id="pg-preset"
                value={preset}
                onChange={(e) => setPreset(e.target.value as 'narrow' | 'broad')}
                style={{
                  width: '100%',
                  padding: '6px 8px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-default)',
                  background: 'var(--bg-input)',
                  fontSize: 'var(--text-xs)',
                }}
              >
                <option value="narrow">Narrow (~2%)</option>
                <option value="broad">Broad (~45%)</option>
              </select>
            </div>
            <div>
              <label htmlFor="pg-profile" style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                Index Profile
              </label>
              <select
                id="pg-profile"
                value={profile}
                onChange={(e) => setProfile(e.target.value)}
                style={{
                  width: '100%',
                  padding: '6px 8px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-default)',
                  background: 'var(--bg-input)',
                  fontSize: 'var(--text-xs)',
                }}
              >
                {detail.indexProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button type="button" className="btn btn-primary btn-sm" onClick={handleRunPlayground} disabled={running}>
            {running ? <Loader2 size={13} className="spin" /> : <Play size={13} />}
            <span>{running ? 'Running in PostgreSQL...' : 'Run selectivity test (100K)'}</span>
          </button>

          {error && (
            <StatePanel variant="error" compact title="Run failed" description={error} actionLabel="Retry" onAction={handleRunPlayground} />
          )}

          {runResult && scanNode && (
            <div style={{ padding: 10, borderRadius: 'var(--radius-md)', background: 'var(--bg-elevated)', fontSize: 'var(--text-xs)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <strong>Planner chose: {scanNode.nodeType}</strong>
                <span className="mono">{formatMs(runResult.metrics.execution_time_ms)}</span>
              </div>
              <div className="mono" style={{ color: 'var(--text-secondary)', fontSize: 11 }}>
                Rows: {formatCount(scanNode.actualRows)} · Shared Hit: {formatCount(runResult.metrics.shared_hit_blocks)} ·
                Run: {runResult.run_id}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function ScenariosPage() {
  const { scenarioId } = useParams<{ scenarioId?: string }>();
  if (scenarioId) {
    return <ScenarioDetailView scenarioId={scenarioId} />;
  }
  return <ScenarioListView />;
}

function ScenarioListView() {
  const navigate = useNavigate();
  const { sandboxStatus } = useConnection();
  const [scenarios, setScenarios] = useState<ScenarioSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [conceptFilter, setConceptFilter] = useState('all');

  const fetchScenarios = () => {
    setLoading(true);
    setError(null);
    planScopeApi
      .listScenarios()
      .then((list) => {
        setScenarios(list);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load scenarios.');
        setLoading(false);
      });
  };

  useEffect(() => {
    const t = setTimeout(fetchScenarios, 0);
    return () => clearTimeout(t);
  }, []);

  const filtered = useMemo(() => {
    return scenarios.filter((sc) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        sc.title.toLowerCase().includes(q) ||
        sc.question.toLowerCase().includes(q) ||
        sc.concepts.some((c) => c.toLowerCase().includes(q));
      const matchesConcept =
        conceptFilter === 'all' ||
        sc.category.includes(conceptFilter) ||
        sc.concepts.some((c) => c.toLowerCase().includes(conceptFilter));
      return matchesSearch && matchesConcept;
    });
  }, [scenarios, search, conceptFilter]);

  return (
    <div style={{ maxWidth: 1180, margin: '0 auto', padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 'var(--text-xl)' }}>Scenario Library</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
            Curated, read-only PostgreSQL experiments designed to teach one planner concept at a time.
          </p>
        </div>
        <DemoFixtureBanner compact mode={sandboxStatus?.mode} />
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
            placeholder="Search scenarios or concepts..."
            aria-label="Search scenarios"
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
          value={conceptFilter}
          onChange={(e) => setConceptFilter(e.target.value)}
          aria-label="Filter by concept"
          style={{
            padding: '7px 10px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-default)',
            background: 'var(--bg-input)',
            fontSize: 'var(--text-sm)',
          }}
        >
          <option value="all">All concepts</option>
          <option value="index">Index &amp; Ordering</option>
          <option value="selectivity">Selectivity</option>
          <option value="join">Joins &amp; Aggregation</option>
          <option value="estimate">Row Estimates</option>
        </select>
      </div>

      {loading ? (
        <StatePanel variant="loading" title="Loading scenarios..." description="Fetching curated scenario catalog." />
      ) : error ? (
        <StatePanel variant="error" title="Could not load scenarios" description={error} actionLabel="Retry" onAction={fetchScenarios} />
      ) : filtered.length === 0 ? (
        <StatePanel
          variant="empty"
          title="No scenarios match your filter"
          description="Try clearing your search or concept filter."
          actionLabel="Clear filters"
          onAction={() => {
            setSearch('');
            setConceptFilter('all');
          }}
        />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(310px, 100%), 1fr))', gap: 16 }}>
          {filtered.map((sc) => (
            <article
              key={sc.id}
              className="surface-card"
              style={{ padding: 18, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
                  <span className="badge badge-accent">{sc.categoryLabel}</span>
                  <span className="badge" style={{ textTransform: 'capitalize' }}>
                    {sc.difficulty}
                  </span>
                </div>
                <h2 style={{ margin: '0 0 6px 0', fontSize: 'var(--text-md)' }}>{sc.title}</h2>
                <p style={{ margin: '0 0 10px 0', fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>
                  {sc.question}
                </p>
                <div
                  style={{
                    padding: '6px 8px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-canvas)',
                    border: '1px solid var(--border-subtle)',
                    marginBottom: 10,
                  }}
                >
                  <ScenarioCardDiagram category={sc.category} />
                </div>
                <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                  {sc.learningObjective}
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {sc.concepts.map((c) => (
                    <span key={c} className="badge">
                      {c}
                    </span>
                  ))}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                  <span>Tables: {sc.tables.join(', ')}</span>
                  <span>{sc.approximateDurationLabel}</span>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => navigate(`/lab?scenario=${sc.id}&demo=1`)}
                  >
                    <Play size={13} />
                    <span>Explore scenario</span>
                  </button>
                  <Link to={`/scenarios/${sc.id}`} className="btn btn-sm">
                    <span>{sc.id === 'product-category-selectivity' ? 'Playground & SQL' : 'Schema & SQL'}</span>
                    <ArrowRight size={13} />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function ScenarioDetailView({ scenarioId }: { scenarioId: string }) {
  const navigate = useNavigate();
  const [detail, setDetail] = useState<ScenarioDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setLoading(true);
      setError(null);
      planScopeApi
        .getScenario(scenarioId)
        .then((d) => {
          setDetail(d);
          setLoading(false);
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : 'Scenario not found.');
          setLoading(false);
        });
    }, 0);
    return () => clearTimeout(t);
  }, [scenarioId]);

  if (loading) {
    return (
      <div style={{ padding: 24 }}>
        <StatePanel variant="loading" title="Loading scenario details..." description="Fetching schema and query template." />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div style={{ padding: 24 }}>
        <StatePanel
          variant="error"
          title="Scenario not found"
          description={error ?? 'Unknown error.'}
          actionLabel="Back to scenarios"
          onAction={() => navigate('/scenarios')}
        />
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1040, margin: '0 auto', padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <Link to="/scenarios" className="btn btn-ghost btn-sm">
          <ArrowLeft size={14} />
          <span>Back to Scenario Library</span>
        </Link>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => navigate(`/lab?scenario=${detail.id}&demo=1`)}
        >
          <Play size={14} />
          <span>Launch in Query Lab</span>
        </button>
      </div>

      <div className="surface-card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
          <span className="badge badge-accent">{detail.categoryLabel}</span>
          <span className="badge" style={{ textTransform: 'capitalize' }}>
            {detail.difficulty}
          </span>
        </div>
        <h1 style={{ margin: '0 0 8px 0', fontSize: 'var(--text-xl)' }}>{detail.title}</h1>
        <p style={{ margin: '0 0 8px 0', color: 'var(--text-primary)', fontWeight: 500 }}>{detail.question}</p>
        <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>{detail.whyThisQuery}</p>
      </div>

      {detail.id === 'product-category-selectivity' && <SelectivityPlayground detail={detail} />}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
        <div className="surface-card" style={{ padding: 16 }}>
          <h2 style={{ margin: '0 0 10px 0', fontSize: 'var(--text-md)' }}>What You Will Learn</h2>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {detail.whatYouWillLearn.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="surface-card" style={{ padding: 16 }}>
          <h2 style={{ margin: '0 0 10px 0', fontSize: 'var(--text-md)' }}>Planner Cautions</h2>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {detail.cautions.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="surface-card" style={{ padding: 16 }}>
        <h2 style={{ margin: '0 0 10px 0', fontSize: 'var(--text-md)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Database size={16} />
          <span>Lab Schema Tables</span>
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
          {detail.schemaTables.map((tbl) => (
            <div key={tbl.name} style={{ padding: 12, borderRadius: 'var(--radius-md)', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
              <div className="mono" style={{ fontWeight: 600, fontSize: 'var(--text-sm)', marginBottom: 8 }}>
                {tbl.name}
              </div>
              {tbl.columns.map((col) => (
                <div key={col.name} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)', padding: '3px 0' }}>
                  <span className="mono">{col.name}</span>
                  <span className="mono" style={{ color: 'var(--text-muted)' }}>
                    {col.type}
                    {col.note ? ` · ${col.note}` : ''}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="surface-card" style={{ padding: 16 }}>
        <h2 style={{ margin: '0 0 10px 0', fontSize: 'var(--text-md)' }}>Fixed Query Template</h2>
        <pre
          className="mono"
          style={{
            margin: 0,
            padding: 12,
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-input)',
            border: '1px solid var(--border-subtle)',
            fontSize: 12,
            overflowX: 'auto',
            color: 'var(--text-secondary)',
          }}
        >
          {detail.sqlDisplay}
        </pre>
      </div>
    </div>
  );
}
