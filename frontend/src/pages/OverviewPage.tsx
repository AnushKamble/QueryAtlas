import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, CirclePlay, Database, GitCompare, Layers, Play } from 'lucide-react';
import { useConnection } from '../context/ConnectionContext';
import { planScopeApi } from '../services/planScopeApi';
import type { DatasetScale, ExperimentSummary, RunResponse, ScenarioDetail, ScenarioSummary } from '../types/planscope';
import { formatCount, formatMs } from '../utils/planSemantics';
import { StatePanel } from '../components/ui/StatePanel';
import { ContourFigure, PlanFigure } from '../components/plan/AtlasFigures';
import './OverviewPage.css';

export function OverviewPage() {
  const navigate = useNavigate();
  const { phase } = useConnection();
  const [scenarios, setScenarios] = useState<ScenarioSummary[]>([]);
  const [detail, setDetail] = useState<ScenarioDetail | null>(null);
  const [runs, setRuns] = useState<ExperimentSummary[]>([]);
  const [scale, setScale] = useState<DatasetScale>('large');
  const [profile, setProfile] = useState('baseline');
  const [run, setRun] = useState<RunResponse | null>(null);
  const [source, setSource] = useState<'saved' | 'fresh'>('saved');
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [runError, setRunError] = useState('');
  const [reload, setReload] = useState(0);
  const freshRunId = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([
      planScopeApi.listScenarios(),
      planScopeApi.getScenario('customer-orders-by-date'),
      planScopeApi.listRuns({ limit: 100 }),
    ]).then(([s, d, r]) => {
      if (!active) return;
      setScenarios(s);
      setDetail(d);
      setRuns(r);
      setLoading(false);
    }).catch(err => {
      if (!active) return;
      setError(err instanceof Error ? err.message : 'Unable to load the workspace.');
      setLoading(false);
    });
    return () => { active = false; };
  }, [reload]);

  const savedMatch = useMemo(() => runs.find(r =>
    r.scenario_id === 'customer-orders-by-date' && r.dataset_scale === scale && r.index_profile === profile
  ), [runs, scale, profile]);

  useEffect(() => {
    let active = true;
    if (savedMatch && savedMatch.run_id === freshRunId.current) return;
    freshRunId.current = null;
    setRun(null);
    setSource('saved');
    if (savedMatch) {
      planScopeApi.getRun(savedMatch.run_id).then(result => {
        if (active) setRun(result);
      }).catch(() => { if (active) setRun(null); });
    }
    return () => { active = false; };
  }, [savedMatch]);

  async function runExperiment() {
    if (!detail || running) return;
    setRunning(true);
    setRunError('');
    try {
      await planScopeApi.prepareScenario(detail.id, { dataset_scale: scale, index_profile: profile });
      const result = await planScopeApi.runScenario({
        scenario_id: detail.id,
        dataset_scale: scale,
        index_profile: profile,
        parameters: Object.fromEntries(detail.parameters.map(p => [p.key, p.defaultValue])),
      });
      freshRunId.current = result.run_id;
      setRun(result);
      setSource('fresh');
      try {
        setRuns(await planScopeApi.listRuns({ limit: 100 }));
      } catch {
        // The completed experiment remains available when history refresh fails.
      }
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Experiment failed.');
    } finally {
      setRunning(false);
    }
  }

  const labPath = `/lab?scenario=customer-orders-by-date&scale=${scale}&profile=${encodeURIComponent(profile)}`;
  const compare = useMemo(() => {
    const base = runs.find(r => r.scenario_id === 'customer-orders-by-date' && r.dataset_scale === scale && r.index_profile === 'baseline');
    const indexed = runs.find(r => r.scenario_id === 'customer-orders-by-date' && r.dataset_scale === scale && r.index_profile === 'customer_date_index');
    return base && indexed ? `/compare/${base.run_id}/${indexed.run_id}` : '/compare';
  }, [runs, scale]);

  return (
    <div className="atlas-overview">
      <section className="atlas-intro">
        <div className="atlas-intro-copy">
          <div className="atlas-eyebrow"><span className="atlas-index-mark">QA</span> POSTGRESQL FIELD GUIDE <span className="atlas-index-line" /></div>
          <h1>Read the shape<br />of a <em>query.</em></h1>
          <p>Explore how PostgreSQL reads, joins and sorts data. Change a configuration and inspect the plan it produces.</p>
        </div>
        <div className="atlas-intro-art" aria-hidden="true">
          <ContourFigure />
          <span className="atlas-art-label">PLATE 01 / PLAN TOPOGRAPHY</span>
          <span className="atlas-art-cross">+</span>
        </div>
      </section>

      {loading ? <StatePanel variant="loading" title="Loading workspace" description="Preparing the experiment preview." /> :
        error ? <StatePanel variant="error" title="Workspace unavailable" description={error} actionLabel="Retry" onAction={() => setReload(v => v + 1)} /> :
        detail && (
          <section className="atlas-stage" aria-label="Interactive query experiment">
            <div className="atlas-stage-head">
              <div>
                <div className="atlas-eyebrow"><span className="atlas-section-number">01</span> FEATURED EXPERIMENT</div>
                <h2>{detail.title}</h2>
              </div>
              <Link className="atlas-text-link" to={labPath}>Open Query Lab <ArrowUpRight size={16} /></Link>
            </div>
            <div className="atlas-stage-body">
              <div className="atlas-controls">
                <p>{detail.question}</p>
                <fieldset disabled={running}>
                  <legend>Dataset size</legend>
                  <div className="atlas-segments">
                    {detail.supportedScales.map(s => (
                      <button key={s} type="button" aria-pressed={scale === s} onClick={() => { setRunError(''); setScale(s); }}>
                        {detail.scaleDetails[s].shortLabel}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <fieldset disabled={running}>
                  <legend>Index profile</legend>
                  <div className="atlas-profile-list">
                    {detail.indexProfiles.map(p => (
                      <button key={p.id} type="button" aria-pressed={profile === p.id} onClick={() => { setRunError(''); setProfile(p.id); }}>
                        <span className="atlas-radio" />{p.label}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <button className="btn btn-primary atlas-run" type="button" disabled={running || phase === 'unavailable'} onClick={runExperiment}>
                  <Play size={16} /> {running ? 'Running experiment…' : phase === 'sample' ? 'Run sample experiment' : 'Run experiment'}
                </button>
                {runError && <p role="alert" className="atlas-error">{runError}</p>}
              </div>
              <div className="atlas-visual">
                <div className="atlas-visual-head">
                  <span><Layers size={15} /> Execution plan</span>
                  <span className="atlas-source">{run ? run.isDemoFixture ? 'Sample' : source === 'fresh' ? 'Fresh run' : 'Saved run' : 'Awaiting run'}</span>
                </div>
                {run ? (
                  <PlanFigure key={run.run_id} root={run.plan.root} />
                ) : (
                  <div className="atlas-plan-empty">{running ? 'Executing the selected query…' : 'Run this configuration to see its plan.'}</div>
                )}
                {run && <div className="atlas-metrics">
                  <div><small>Execution time</small><strong>{formatMs(run.metrics.execution_time_ms)}</strong></div>
                  <div><small>Shared hits</small><strong>{formatCount(run.metrics.shared_hit_blocks)}</strong></div>
                  <div><small>Shared reads</small><strong>{formatCount(run.metrics.shared_read_blocks)}</strong></div>
                </div>}
              </div>
            </div>
            <div className="atlas-stage-foot">
              <span>Explore the full plan to inspect each operator.</span>
              <Link className="atlas-text-link" to={compare}><GitCompare size={15} /> Compare runs</Link>
            </div>
          </section>
        )}

      <section className="atlas-scenarios">
        <div className="atlas-section-head">
          <div><div className="atlas-eyebrow"><span className="atlas-section-number">02</span> LEARNING LIBRARY</div><h2>Explore a scenario</h2></div>
          <Link className="atlas-text-link" to="/scenarios">All scenarios <ArrowRight size={15} /></Link>
        </div>
        <div className="atlas-scenario-grid">
          {scenarios.map((s, i) => (
            <button className="atlas-scenario-card" type="button" key={s.id} onClick={() => navigate(`/lab?scenario=${s.id}&demo=1`)}>
              <span className="atlas-card-top"><span className="atlas-card-icon">{i === 0 ? <Layers size={19} /> : i === 1 ? <Database size={19} /> : <GitCompare size={19} />}</span><ArrowUpRight size={16} /></span>
              <small>{s.categoryLabel}</small>
              <strong>{s.title}</strong>
              <span>{s.question}</span>
              <span className="atlas-card-action"><CirclePlay size={14} /> Open scenario</span>
            </button>
          ))}
        </div>
      </section>
      <section className="atlas-history">
        <div className="atlas-section-head"><h2>Recent experiments</h2><Link className="atlas-text-link" to="/experiments">View history <ArrowRight size={15} /></Link></div>
        {runs.length ? <div className="atlas-history-list">{runs.slice(0, 4).map(r => (
          <Link key={r.run_id} to={`/lab?runId=${r.run_id}`}>
            <span><strong>{r.scenario_title}</strong><small>{r.dataset_scale} · {r.index_profile}</small></span>
            <span className="mono">{formatMs(r.execution_time_ms)} <ArrowUpRight size={14} /></span>
          </Link>
        ))}</div> : <p>No saved experiments yet.</p>}
      </section>
    </div>
  );
}
