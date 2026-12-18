import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Database, Play, Search } from 'lucide-react';
import { DemoFixtureBanner } from '../components/ui/DemoFixtureBanner';
import { StatePanel } from '../components/ui/StatePanel';
import { planScopeApi } from '../services/planScopeApi';
import type { ScenarioDetail, ScenarioSummary } from '../types/planscope';

export function ScenariosPage() {
  const { scenarioId } = useParams<{ scenarioId?: string }>();
  if (scenarioId) {
    return <ScenarioDetailView scenarioId={scenarioId} />;
  }
  return <ScenarioListView />;
}

function ScenarioListView() {
  const navigate = useNavigate();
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
    fetchScenarios();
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
    <div style={{ maxWidth: 1160, margin: '0 auto', padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 'var(--text-xl)' }}>Scenario Library</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
            Curated, read-only PostgreSQL experiments designed to teach one planner concept at a time.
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
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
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
                    <span>Schema &amp; SQL</span>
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
