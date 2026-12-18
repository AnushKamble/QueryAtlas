import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  GitCompare,
  Loader2,
  PanelLeft,
  PanelRight,
  Play,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { NodeInspector } from '../components/inspector/NodeInspector';
import { DemoFixtureBanner } from '../components/ui/DemoFixtureBanner';
import { StatePanel } from '../components/ui/StatePanel';
import { planScopeApi } from '../services/planScopeApi';
import type { DatasetScale, RunResponse, ScenarioDetail, ScenarioSummary } from '../types/planscope';
import { findPlanNodeById, flattenPlanTree, formatCount, formatMs } from '../utils/planSemantics';
import './QueryLabPage.css';

const ScenarioSQLViewer = lazy(() =>
  import('../components/editor/ScenarioSQLViewer').then((m) => ({ default: m.ScenarioSQLViewer })),
);
const PlanCanvas = lazy(() => import('../components/plan/PlanCanvas').then((m) => ({ default: m.PlanCanvas })));
const PlanCharts = lazy(() => import('../components/metrics/PlanCharts').then((m) => ({ default: m.PlanCharts })));

type CenterTab = 'plan' | 'metrics' | 'raw';

export function QueryLabPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [scenarios, setScenarios] = useState<ScenarioSummary[]>([]);
  const [scenarioDetail, setScenarioDetail] = useState<ScenarioDetail | null>(null);
  const [loadingScenario, setLoadingScenario] = useState(true);
  const [scenarioError, setScenarioError] = useState<string | null>(null);

  // Selected experiment configuration
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(
    searchParams.get('scenario') || 'customer-orders-by-date',
  );
  const [scale, setScale] = useState<DatasetScale>(
    (searchParams.get('scale') as DatasetScale) || 'large',
  );
  const [indexProfile, setIndexProfile] = useState<string>(
    searchParams.get('profile') || 'baseline',
  );
  const [parameters, setParameters] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');

  // Run state
  const [runPhase, setRunPhase] = useState<'idle' | 'preparing' | 'running' | 'completed' | 'error'>('idle');
  const [runError, setRunError] = useState<string | null>(null);
  const [currentRun, setCurrentRun] = useState<RunResponse | null>(null);
  const [previousRun, setPreviousRun] = useState<RunResponse | null>(null);
  const [lastRunConfigKey, setLastRunConfigKey] = useState<string | null>(null);

  // UI state
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [centerTab, setCenterTab] = useState<CenterTab>('plan');
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [controlsDrawerOpen, setControlsDrawerOpen] = useState(false);
  const [inspectorDrawerOpen, setInspectorDrawerOpen] = useState(false);
  const [showLearnNotes, setShowLearnNotes] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  const currentConfigKey = useMemo(
    () => JSON.stringify({ selectedScenarioId, scale, indexProfile, parameters }),
    [selectedScenarioId, scale, indexProfile, parameters],
  );

  const isStale = Boolean(currentRun && lastRunConfigKey && lastRunConfigKey !== currentConfigKey);

  // Load scenario list once
  useEffect(() => {
    let mounted = true;
    planScopeApi
      .listScenarios()
      .then((list) => {
        if (mounted) setScenarios(list);
      })
      .catch(() => {
        // handled by detail fetch
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Load scenario detail whenever selectedScenarioId changes
  useEffect(() => {
    let mounted = true;
    setLoadingScenario(true);
    setScenarioError(null);

    planScopeApi
      .getScenario(selectedScenarioId)
      .then((detail) => {
        if (!mounted) return;
        setScenarioDetail(detail);

        const defaultParams: Record<string, string> = {};
        for (const p of detail.parameters) {
          defaultParams[p.key] = p.defaultValue;
        }
        setParameters(defaultParams);

        // Ensure valid index profile for scenario
        const validProfile = detail.indexProfiles.some((ip) => ip.id === indexProfile)
          ? indexProfile
          : detail.indexProfiles[0].id;
        setIndexProfile(validProfile);

        setLoadingScenario(false);
      })
      .catch((err) => {
        if (!mounted) return;
        setScenarioError(err instanceof Error ? err.message : 'Failed to load scenario.');
        setLoadingScenario(false);
      });

    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedScenarioId]);

  const executeScenario = useCallback(
    async (overrideConfig?: {
      scenarioId: string;
      scale: DatasetScale;
      indexProfile: string;
      parameters: Record<string, string>;
    }) => {
      if (runPhase === 'preparing' || runPhase === 'running') return;

      const targetScenario = overrideConfig?.scenarioId ?? selectedScenarioId;
      const targetScale = overrideConfig?.scale ?? scale;
      const targetProfile = overrideConfig?.indexProfile ?? indexProfile;
      const targetParams = overrideConfig?.parameters ?? parameters;

      setRunError(null);
      setRunPhase('preparing');

      try {
        await planScopeApi.prepareScenario(targetScenario, {
          dataset_scale: targetScale,
          index_profile: targetProfile,
        });

        setRunPhase('running');
        const result = await planScopeApi.runScenario({
          scenario_id: targetScenario,
          dataset_scale: targetScale,
          index_profile: targetProfile,
          parameters: targetParams,
          note: note.trim() || undefined,
        });

        setCurrentRun((prev) => {
          if (prev && prev.scenario_id === result.scenario_id && prev.run_id !== result.run_id) {
            setPreviousRun(prev);
          }
          return result;
        });
        setLastRunConfigKey(
          JSON.stringify({
            selectedScenarioId: targetScenario,
            scale: targetScale,
            indexProfile: targetProfile,
            parameters: targetParams,
          }),
        );
        setSelectedNodeId(result.plan.root.id);
        setRunPhase('completed');
      } catch (err) {
        setRunPhase('error');
        setRunError(err instanceof Error ? err.message : 'Scenario execution failed.');
      }
    },
    [indexProfile, note, parameters, runPhase, scale, selectedScenarioId],
  );

  // Auto-run if ?demo=1 or ?runId=...
  useEffect(() => {
    const runId = searchParams.get('runId');
    if (runId) {
      planScopeApi
        .getRun(runId)
        .then((run) => {
          setSelectedScenarioId(run.scenario_id);
          setScale(run.dataset.scale);
          setIndexProfile(run.configuration.index_profile);
          setParameters(run.query.parameters_display);
          setCurrentRun(run);
          setLastRunConfigKey(
            JSON.stringify({
              selectedScenarioId: run.scenario_id,
              scale: run.dataset.scale,
              indexProfile: run.configuration.index_profile,
              parameters: run.query.parameters_display,
            }),
          );
          setSelectedNodeId(run.plan.root.id);
          setRunPhase('completed');
        })
        .catch((err) => {
          setRunError(err instanceof Error ? err.message : 'Could not load requested run.');
        });
      return;
    }

    if (searchParams.get('demo') === '1' && scenarioDetail && currentRun === null && runPhase === 'idle') {
      const demoParams: Record<string, string> = {};
      for (const p of scenarioDetail.parameters) {
        demoParams[p.key] = p.defaultValue;
      }
      executeScenario({
        scenarioId: scenarioDetail.id,
        scale,
        indexProfile,
        parameters: demoParams,
      });
    }
  }, [searchParams, scenarioDetail, currentRun, runPhase, executeScenario, scale, indexProfile]);

  // Ctrl/Cmd + Enter to run
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        executeScenario();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [executeScenario]);

  const handleSelectNode = (nodeId: string | null) => {
    setSelectedNodeId(nodeId);
    if (nodeId && window.innerWidth <= 1180) {
      setInspectorDrawerOpen(true);
    }
  };

  const handleScenarioChange = (newId: string) => {
    setSelectedScenarioId(newId);
    setSearchParams({ scenario: newId });
  };

  const handleResetConfig = () => {
    if (!scenarioDetail) return;
    setScale(scenarioDetail.defaultScale);
    setIndexProfile(scenarioDetail.indexProfiles[0].id);
    const defaults: Record<string, string> = {};
    for (const p of scenarioDetail.parameters) {
      defaults[p.key] = p.defaultValue;
    }
    setParameters(defaults);
    setNote('');
  };

  const handleCopyRawJson = async () => {
    if (!currentRun) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(currentRun.plan.raw_explain_json, null, 2));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1600);
    } catch {
      // ignore
    }
  };

  const allNodes = useMemo(
    () => (currentRun ? flattenPlanTree(currentRun.plan.root) : []),
    [currentRun],
  );
  const selectedNode = useMemo(
    () => (currentRun && selectedNodeId ? findPlanNodeById(currentRun.plan.root, selectedNodeId) : null),
    [currentRun, selectedNodeId],
  );

  if (loadingScenario) {
    return (
      <div style={{ padding: 24 }}>
        <StatePanel
          variant="loading"
          title="Loading Query Lab scenario..."
          description="Fetching scenario metadata, schema summary, and allowlisted index profiles."
        />
      </div>
    );
  }

  if (scenarioError || !scenarioDetail) {
    return (
      <div style={{ padding: 24 }}>
        <StatePanel
          variant="error"
          title="Could not load scenario"
          description={scenarioError ?? 'Unknown scenario error.'}
          actionLabel="Retry"
          onAction={() => setSelectedScenarioId('customer-orders-by-date')}
        />
      </div>
    );
  }

  const activeScaleInfo = scenarioDetail.scaleDetails[scale];
  const activeProfile = scenarioDetail.indexProfiles.find((p) => p.id === indexProfile) ?? scenarioDetail.indexProfiles[0];

  const statusChip =
    runPhase === 'preparing'
      ? { label: 'Preparing dataset & index...', cls: 'badge-accent' }
      : runPhase === 'running'
        ? { label: 'Running EXPLAIN ANALYZE...', cls: 'badge-accent' }
        : runPhase === 'error'
          ? { label: 'Run error', cls: 'badge-error' }
          : currentRun
            ? { label: isStale ? 'Previous result (stale)' : 'Complete', cls: isStale ? 'badge-caution' : 'badge-success' }
            : { label: 'Ready', cls: '' };

  return (
    <div className="query-lab-root">
      {/* Workbench header */}
      <div className="lab-header">
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge">{scenarioDetail.categoryLabel}</span>
            <h1 style={{ margin: 0, fontSize: 'var(--text-md)', fontWeight: 700 }}>{scenarioDetail.title}</h1>
            <span className={`badge ${statusChip.cls}`} data-testid="run-status-chip">
              {(runPhase === 'preparing' || runPhase === 'running') && <Loader2 size={11} className="spin" />}
              {statusChip.label}
            </span>
            {currentRun?.isDemoFixture && <DemoFixtureBanner compact />}
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', marginTop: 2 }}>
            {scenarioDetail.learningObjective}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div className="mobile-lab-toggles">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setControlsDrawerOpen((v) => !v)}
              aria-label="Toggle experiment controls"
            >
              <SlidersHorizontal size={13} />
              <span>Controls</span>
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setInspectorDrawerOpen((v) => !v)}
              aria-label="Toggle node inspector"
            >
              <PanelRight size={13} />
              <span>Inspector</span>
            </button>
          </div>

          {previousRun && currentRun && (
            <Link
              to={`/compare/${previousRun.run_id}/${currentRun.run_id}`}
              className="btn btn-sm"
              title="Compare previous run with current run"
            >
              <GitCompare size={13} />
              <span>Compare w/ previous</span>
            </Link>
          )}

          <button type="button" className="btn btn-sm" onClick={handleResetConfig} title="Reset scenario controls">
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => executeScenario()}
            disabled={runPhase === 'preparing' || runPhase === 'running'}
            data-testid="run-scenario-btn"
          >
            {runPhase === 'preparing' || runPhase === 'running' ? (
              <Loader2 size={14} className="spin" />
            ) : (
              <Play size={14} />
            )}
            <span>{runPhase === 'preparing' ? 'Preparing...' : runPhase === 'running' ? 'Running...' : 'Run scenario'}</span>
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => setInspectorOpen((v) => !v)}
            title={inspectorOpen ? 'Collapse right inspector' : 'Expand right inspector'}
            aria-label={inspectorOpen ? 'Collapse right inspector' : 'Expand right inspector'}
            style={{ display: window.innerWidth > 1180 ? 'inline-flex' : 'none' }}
          >
            {inspectorOpen ? <PanelRight size={16} /> : <PanelLeft size={16} />}
          </button>
        </div>
      </div>

      {/* Main 3-column workbench */}
      <div className={`lab-workspace ${!inspectorOpen ? 'inspector-collapsed' : ''}`}>
        {/* Left column: SQL Template Box + Experiment Controls */}
        <aside
          className={`lab-left-rail ${controlsDrawerOpen ? 'drawer-open' : ''}`}
          aria-label="SQL template and experiment controls"
        >
          <Suspense fallback={<div className="control-box" style={{ height: 180 }}>Loading SQL viewer...</div>}>
            <ScenarioSQLViewer
              sql={scenarioDetail.sqlDisplay}
              templateId={scenarioDetail.queryTemplateId}
              whyThisQuery={scenarioDetail.whyThisQuery}
              parametersDisplay={parameters}
              defaultExpanded={true}
              editorHeight={168}
            />
          </Suspense>

          <div className="control-box">
            <div className="control-box-header">
              <span className="control-section-label">1. Scenario</span>
              {controlsDrawerOpen && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setControlsDrawerOpen(false)}>
                  Done
                </button>
              )}
            </div>
            <select
              id="scenario-select"
              aria-label="Scenario"
              value={selectedScenarioId}
              onChange={(e) => handleScenarioChange(e.target.value)}
              style={{
                width: '100%',
                padding: '7px 10px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-default)',
                background: 'var(--bg-input)',
                fontSize: 'var(--text-xs)',
              }}
            >
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowLearnNotes((v) => !v)}
              style={{
                background: 'transparent',
                border: 'none',
                padding: 0,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 'var(--text-xs)',
                color: 'var(--accent-primary)',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              {showLearnNotes ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              <span>What you will learn</span>
            </button>

            {showLearnNotes && (
              <ul
                className="animate-in"
                style={{
                  margin: 0,
                  paddingLeft: 16,
                  fontSize: 'var(--text-xs)',
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                {scenarioDetail.whatYouWillLearn.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            )}
          </div>

          <div className="control-box">
            <div className="control-box-header">
              <span className="control-section-label">2. Dataset Scale</span>
              <span className="badge mono" style={{ fontSize: 10 }}>
                {activeScaleInfo.shortLabel}
              </span>
            </div>
            <div className="segmented-group" role="group" aria-label="Dataset scale">
              {scenarioDetail.supportedScales.map((sc) => {
                const info = scenarioDetail.scaleDetails[sc];
                return (
                  <button
                    key={sc}
                    type="button"
                    className={`segmented-btn ${scale === sc ? 'active' : ''}`}
                    onClick={() => setScale(sc)}
                    aria-pressed={scale === sc}
                  >
                    {info.shortLabel}
                  </button>
                );
              })}
            </div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 3 }}>
              {Object.entries(activeScaleInfo.tableRowCounts).map(([tbl, count]) => (
                <div key={tbl} style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="mono">{tbl}</span>
                  <span className="mono tabular-nums">{count.toLocaleString()} rows</span>
                </div>
              ))}
            </div>
          </div>

          <div className="control-box">
            <div className="control-box-header">
              <span className="control-section-label">3. Index Profile</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {scenarioDetail.indexProfiles.map((prof) => {
                const selected = indexProfile === prof.id;
                return (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() => setIndexProfile(prof.id)}
                    aria-pressed={selected}
                    style={{
                      textAlign: 'left',
                      padding: '8px 10px',
                      borderRadius: 'var(--radius-md)',
                      border: `1px solid ${selected ? 'var(--accent-primary)' : 'var(--border-default)'}`,
                      background: selected ? 'var(--accent-primary-dim)' : 'var(--bg-elevated)',
                      cursor: 'pointer',
                      transition: 'border-color var(--transition-fast), background var(--transition-fast)',
                    }}
                  >
                    <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-primary)' }}>
                      {prof.label}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3 }}>
                      {prof.expectedLesson}
                    </div>
                  </button>
                );
              })}
            </div>
            {activeProfile.ddlPreview && (
              <pre
                className="mono"
                style={{
                  margin: 0,
                  padding: 8,
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: 10.5,
                  color: 'var(--text-secondary)',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                }}
              >
                {activeProfile.ddlPreview}
              </pre>
            )}
          </div>

          {scenarioDetail.parameters.length > 0 && (
            <div className="control-box">
              <div className="control-box-header">
                <span className="control-section-label">4. Parameters</span>
              </div>
              {scenarioDetail.parameters.map((param) => (
                <div key={param.key}>
                  <label
                    htmlFor={`param-${param.key}`}
                    style={{ display: 'block', fontSize: 'var(--text-xs)', fontWeight: 500, marginBottom: 4 }}
                  >
                    {param.label}
                  </label>
                  <select
                    id={`param-${param.key}`}
                    value={parameters[param.key] ?? param.defaultValue}
                    onChange={(e) => setParameters((prev) => ({ ...prev, [param.key]: e.target.value }))}
                    style={{
                      width: '100%',
                      padding: '6px 8px',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-default)',
                      background: 'var(--bg-input)',
                      fontSize: 'var(--text-xs)',
                    }}
                  >
                    {param.options.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}

          <div className="control-box">
            <label htmlFor="experiment-note" className="control-section-label" style={{ display: 'block' }}>
              Experiment Note (optional)
            </label>
            <textarea
              id="experiment-note"
              rows={2}
              maxLength={140}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Testing composite index at 100K..."
              style={{
                width: '100%',
                padding: '6px 8px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-default)',
                background: 'var(--bg-input)',
                fontSize: 'var(--text-xs)',
                resize: 'vertical',
              }}
            />
          </div>
        </aside>

        {/* Center: Dedicated 100% to Plan Tree, Metrics & Charts, Raw JSON */}
        <section className="lab-center" aria-label="Execution plan and metrics">
          <div className="lab-center-scroll">
            {isStale && (
              <div
                role="status"
                data-testid="stale-config-banner"
                className="animate-in"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '9px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--status-caution-dim)',
                  border: '1px solid rgba(251, 191, 36, 0.4)',
                  fontSize: 'var(--text-xs)',
                  flexShrink: 0,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AlertTriangle size={14} style={{ color: 'var(--status-caution)' }} />
                  <span>
                    <strong>Configuration changed</strong> — rerun to refresh plan. Currently showing previous run (
                    <span className="mono">{currentRun?.run_id}</span>).
                  </span>
                </div>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => executeScenario()}>
                  Rerun now
                </button>
              </div>
            )}

            {runPhase === 'error' && runError && (
              <StatePanel
                variant="error"
                compact
                title="Scenario run failed"
                description={runError}
                actionLabel="Retry run"
                onAction={() => executeScenario()}
              />
            )}

            {/* Plan Explorer panel */}
            <div className="surface-card lab-plan-panel">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0 12px',
                  borderBottom: '1px solid var(--border-subtle)',
                  background: 'var(--bg-surface)',
                  flexShrink: 0,
                }}
              >
                <div role="tablist" aria-label="Plan explorer views" style={{ display: 'flex', gap: 4 }}>
                  {(
                    [
                      { id: 'plan', label: 'Plan Tree' },
                      { id: 'metrics', label: 'Metrics & Charts' },
                      { id: 'raw', label: 'Raw JSON' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={centerTab === tab.id}
                      onClick={() => setCenterTab(tab.id)}
                      style={{
                        padding: '10px 12px',
                        border: 'none',
                        borderBottom: `2px solid ${
                          centerTab === tab.id ? 'var(--accent-primary)' : 'transparent'
                        }`,
                        background: 'transparent',
                        color: centerTab === tab.id ? 'var(--text-primary)' : 'var(--text-secondary)',
                        fontSize: 'var(--text-xs)',
                        fontWeight: centerTab === tab.id ? 600 : 500,
                        cursor: 'pointer',
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {currentRun && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--text-xs)' }}>
                    <span className="mono" style={{ color: 'var(--text-muted)' }}>
                      {currentRun.run_id}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => navigate(`/experiments/${currentRun.run_id}`)}
                    >
                      Permalink
                    </button>
                  </div>
                )}
              </div>

              <div style={{ flex: 1, minHeight: 0, overflow: centerTab === 'plan' ? 'hidden' : 'auto' }}>
                {runPhase === 'preparing' || runPhase === 'running' ? (
                  <div style={{ padding: 24 }}>
                    <StatePanel
                      variant="loading"
                      title={
                        runPhase === 'preparing'
                          ? 'Preparing dataset & index profile...'
                          : 'Executing EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)...'
                      }
                      description="Deterministic fixture adapter is generating the normalized execution plan."
                    />
                  </div>
                ) : !currentRun ? (
                  <div style={{ padding: 24 }}>
                    <StatePanel
                      variant="empty"
                      title="Run scenario to generate a plan"
                      description="Choose a dataset scale and index profile on the left, then click Run scenario to inspect the execution tree."
                      actionLabel="Run scenario"
                      onAction={() => executeScenario()}
                    />
                  </div>
                ) : centerTab === 'plan' ? (
                  <Suspense fallback={<div style={{ padding: 24 }}><StatePanel variant="loading" title="Loading plan canvas..." description="Preparing React Flow tree." /></div>}>
                    <PlanCanvas
                      root={currentRun.plan.root}
                      selectedNodeId={selectedNodeId}
                      onSelectNode={handleSelectNode}
                    />
                  </Suspense>
                ) : centerTab === 'metrics' ? (
                  <Suspense fallback={<div style={{ padding: 24 }}><StatePanel variant="loading" title="Loading charts..." description="Preparing ECharts metrics." /></div>}>
                    <PlanCharts root={currentRun.plan.root} />
                  </Suspense>
                ) : (
                  <div style={{ padding: 12 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 8,
                      }}
                    >
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                        Unmodified PostgreSQL EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT JSON) output (Demo Fixture)
                      </span>
                      <button type="button" className="btn btn-sm" onClick={handleCopyRawJson}>
                        {copiedJson ? <Check size={13} /> : <Copy size={13} />}
                        <span>{copiedJson ? 'Copied' : 'Copy JSON'}</span>
                      </button>
                    </div>
                    <pre
                      className="mono"
                      style={{
                        margin: 0,
                        padding: 12,
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-subtle)',
                        fontSize: 11.5,
                        color: 'var(--text-secondary)',
                        overflowX: 'auto',
                      }}
                    >
                      {JSON.stringify(currentRun.plan.raw_explain_json, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Compact bottom summary strip */}
          <div className="lab-summary-strip" data-testid="run-summary-strip">
            {currentRun ? (
              <>
                <span>
                  <span style={{ color: 'var(--text-muted)' }}>Planning: </span>
                  <strong className="mono tabular-nums">{formatMs(currentRun.metrics.planning_time_ms)}</strong>
                </span>
                <span>
                  <span style={{ color: 'var(--text-muted)' }}>Execution: </span>
                  <strong className="mono tabular-nums">{formatMs(currentRun.metrics.execution_time_ms)}</strong>
                </span>
                <span>
                  <span style={{ color: 'var(--text-muted)' }}>Nodes: </span>
                  <strong className="mono tabular-nums">{currentRun.metrics.plan_node_count}</strong>
                </span>
                <span>
                  <span style={{ color: 'var(--text-muted)' }}>Shared Hit / Read: </span>
                  <strong className="mono tabular-nums">
                    {formatCount(currentRun.metrics.shared_hit_blocks)} /{' '}
                    {formatCount(currentRun.metrics.shared_read_blocks)}
                  </strong>
                </span>
                <span>
                  <span style={{ color: 'var(--text-muted)' }}>Profile: </span>
                  <strong>{currentRun.configuration.index_profile}</strong>
                </span>
                {currentRun.measurement_notes[0] && (
                  <span style={{ color: 'var(--accent-secondary)', marginLeft: 'auto' }}>
                    {currentRun.measurement_notes[0]}
                  </span>
                )}
              </>
            ) : (
              <span style={{ color: 'var(--text-muted)' }}>No run executed yet.</span>
            )}
          </div>
        </section>

        {/* Right Node Inspector */}
        {(inspectorOpen || inspectorDrawerOpen) && (
          <aside
            className={`lab-right-inspector ${inspectorDrawerOpen ? 'drawer-open' : ''}`}
            aria-label="Node inspector"
          >
            <NodeInspector
              node={selectedNode}
              allNodes={allNodes}
              onClose={inspectorDrawerOpen ? () => setInspectorDrawerOpen(false) : undefined}
            />
          </aside>
        )}
      </div>
    </div>
  );
}
