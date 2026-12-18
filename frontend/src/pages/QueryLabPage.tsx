import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  GitCompare,
  Loader2,
  PanelLeft,
  PanelRight,
  Play,
  RotateCcw,
} from 'lucide-react';
import { NodeInspector } from '../components/inspector/NodeInspector';
import { WalkthroughSpotlight } from '../components/lab/WalkthroughSpotlight';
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
const DatasetScaleExplorer = lazy(() =>
  import('../components/metrics/DatasetScaleExplorer').then((m) => ({ default: m.DatasetScaleExplorer })),
);

type CenterTab = 'plan' | 'metrics' | 'scale' | 'sql' | 'raw';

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

  // Run state (separates prepare errors vs execution errors)
  const [runPhase, setRunPhase] = useState<'idle' | 'preparing' | 'running' | 'completed' | 'error'>('idle');
  const [errorStage, setErrorStage] = useState<'prepare' | 'execute' | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [currentRun, setCurrentRun] = useState<RunResponse | null>(null);
  const [previousRun, setPreviousRun] = useState<RunResponse | null>(null);
  const [lastRunConfigKey, setLastRunConfigKey] = useState<string | null>(null);

  // UI state
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [centerTab, setCenterTab] = useState<CenterTab>('plan');
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorDrawerOpen, setInspectorDrawerOpen] = useState(() => searchParams.get('demo') === '1' && window.innerWidth <= 1100);
  const [walkthroughOpen, setWalkthroughOpen] = useState(searchParams.get('demo') === '1');
  const [copiedJson, setCopiedJson] = useState(false);

  const currentConfigKey = useMemo(
    () => JSON.stringify({ selectedScenarioId, scale, indexProfile, parameters }),
    [selectedScenarioId, scale, indexProfile, parameters],
  );

  const isStale = Boolean(currentRun && lastRunConfigKey && lastRunConfigKey !== currentConfigKey);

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

  useEffect(() => {
    let mounted = true;
    const timer = setTimeout(() => {
      if (!mounted) return;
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
    }, 0);

    return () => {
      mounted = false;
      clearTimeout(timer);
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
      setErrorStage(null);
      setRunPhase('preparing');

      try {
        await planScopeApi.prepareScenario(targetScenario, {
          dataset_scale: targetScale,
          index_profile: targetProfile,
        });
      } catch (err) {
        setRunPhase('error');
        setErrorStage('prepare');
        setRunError(err instanceof Error ? err.message : 'Sandbox preparation failed.');
        return;
      }

      setRunPhase('running');
      try {
        const result = await planScopeApi.runScenario({
          scenario_id: targetScenario,
          dataset_scale: targetScale,
          index_profile: targetProfile,
          parameters: targetParams,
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

        // Preserve node selection only if same path & nodeType exists in new run; otherwise default to root
        setSelectedNodeId((prevId) => {
          if (prevId && currentRun) {
            const oldNode = findPlanNodeById(currentRun.plan.root, prevId);
            const newNode = findPlanNodeById(result.plan.root, prevId);
            if (oldNode && newNode && oldNode.nodeType === newNode.nodeType) {
              return prevId;
            }
          }
          return result.plan.root.id;
        });

        setRunPhase('completed');
      } catch (err) {
        setRunPhase('error');
        setErrorStage('execute');
        setRunError(err instanceof Error ? err.message : 'Query execution failed.');
      }
    },
    [currentRun, indexProfile, parameters, runPhase, scale, selectedScenarioId],
  );

  // Auto-run if ?demo=1 or load saved ?runId=...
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
          setErrorStage('execute');
          setRunPhase('error');
          setRunError(err instanceof Error ? err.message : 'Could not load requested run.');
        });
      return;
    }

    if (searchParams.get('demo') === '1' && scenarioDetail && currentRun === null && runPhase === 'idle') {
      const demoParams: Record<string, string> = {};
      for (const p of scenarioDetail.parameters) {
        demoParams[p.key] = p.defaultValue;
      }
      const timer = setTimeout(() => {
        executeScenario({
          scenarioId: scenarioDetail.id,
          scale,
          indexProfile,
          parameters: demoParams,
        });
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [searchParams, scenarioDetail, currentRun, runPhase, executeScenario, scale, indexProfile]);

  // Open an existing plan when one is available so the canvas is useful immediately.
  useEffect(() => {
    if (!scenarioDetail || scenarioDetail.id !== selectedScenarioId || runPhase !== 'idle' ||
        searchParams.get('runId') || searchParams.get('demo') === '1') return;
    let active = true;
    planScopeApi.listRuns({ scenario_id: selectedScenarioId, dataset_scale: scale, index_profile: indexProfile, limit: 20 })
      .then(async (runs) => {
        const match = runs.find((item) => item.status === 'completed');
        if (!active || !match) return;
        const saved = await planScopeApi.getRun(match.run_id);
        if (!active) return;
        const savedParameters = saved.query.parameters_display;
        setParameters(savedParameters);
        setCurrentRun(saved);
        setSelectedNodeId(saved.plan.root.id);
        setLastRunConfigKey(JSON.stringify({ selectedScenarioId, scale, indexProfile, parameters: savedParameters }));
        setRunPhase('completed');
      }).catch(() => {
        // A missing saved plan leaves the run action available.
      });
    return () => { active = false; };
  }, [scenarioDetail, selectedScenarioId, scale, indexProfile, runPhase, searchParams]);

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
    if (nodeId && window.innerWidth <= 1100) {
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
  const statusChip =
    runPhase === 'preparing'
      ? { label: 'Preparing data & index...', cls: 'badge-accent' }
      : runPhase === 'running'
        ? { label: 'Running EXPLAIN ANALYZE...', cls: 'badge-accent' }
        : runPhase === 'error'
          ? { label: errorStage === 'prepare' ? 'Prepare error' : 'Execution error', cls: 'badge-error' }
          : currentRun
            ? { label: isStale ? 'Previous result (stale)' : 'Complete', cls: isStale ? 'badge-caution' : 'badge-success' }
            : { label: 'Ready', cls: '' };

  return (
    <div className="query-lab-root">
      {/* Compact Workbench Header */}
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
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div className="mobile-lab-toggles">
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

          <button
            type="button"
            className={`btn btn-sm ${walkthroughOpen ? 'badge-accent' : ''}`}
            onClick={() => {
              setWalkthroughOpen((v) => !v);
              setInspectorOpen(true);
              if (window.innerWidth <= 1100) setInspectorDrawerOpen(true);
            }}
            aria-pressed={walkthroughOpen}
          >
            <BookOpen size={13} />
            <span>Walkthrough</span>
          </button>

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
            <span>
              {runPhase === 'preparing' ? 'Preparing...' : runPhase === 'running' ? 'Running...' : 'Run scenario'}
            </span>
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => setInspectorOpen((v) => !v)}
            title={inspectorOpen ? 'Collapse inspector' : 'Expand inspector'}
            aria-label={inspectorOpen ? 'Collapse inspector' : 'Expand inspector'}
            style={{ display: window.innerWidth > 1100 ? 'inline-flex' : 'none' }}
          >
            {inspectorOpen ? <PanelRight size={16} /> : <PanelLeft size={16} />}
          </button>
        </div>
      </div>

      {/* Compact Top Configuration Bar */}
      <div className="lab-config-bar" role="region" aria-label="Experiment configuration">
        <div className="lab-config-field" style={{ flex: '1 1 220px', maxWidth: 280 }}>
          <label htmlFor="scenario-select" className="lab-config-label">
            Scenario
          </label>
          <select
            id="scenario-select"
            className="lab-config-select"
            value={selectedScenarioId}
            onChange={(e) => handleScenarioChange(e.target.value)}
          >
            {scenarios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </div>

        <div className="lab-config-field">
          <span className="lab-config-label">Dataset Scale</span>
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
                  title={info.description}
                >
                  {info.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div className="lab-config-field" style={{ flex: '1 1 240px', maxWidth: 340 }}>
          <label htmlFor="index-profile-select" className="lab-config-label">
            Index Profile
          </label>
          <select
            id="index-profile-select"
            className="lab-config-select"
            value={indexProfile}
            onChange={(e) => setIndexProfile(e.target.value)}
          >
            {scenarioDetail.indexProfiles.map((prof) => (
              <option key={prof.id} value={prof.id}>
                {prof.label}
              </option>
            ))}
          </select>
        </div>

        <details className="lab-advanced">
          <summary>Query parameters</summary>
          <div className="lab-advanced-content">
        {scenarioDetail.parameters.map((param) => (
          <div key={param.key} className="lab-config-field" style={{ flex: '0 1 210px' }}>
            <label htmlFor={`param-${param.key}`} className="lab-config-label">
              {param.label}
            </label>
            <select
              id={`param-${param.key}`}
              className="lab-config-select"
              value={parameters[param.key] ?? param.defaultValue}
              onChange={(e) => setParameters((prev) => ({ ...prev, [param.key]: e.target.value }))}
            >
              {param.options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        ))}
            <div className="lab-table-counts">
              {Object.entries(activeScaleInfo.tableRowCounts)
                .map(([t, c]) => `${t}: ${c.toLocaleString()}`)
                .join(' · ')}
            </div>
          </div>
        </details>
      </div>

      {/* Main Workspace: Large Plan Canvas + Collapsible Inspector */}
      <div className={`lab-workspace ${!inspectorOpen ? 'inspector-collapsed' : ''}`}>
        <section className="lab-center" aria-label="Execution plan explorer">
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
                  padding: '8px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--status-caution-dim)',
                  border: '1px solid rgba(232, 181, 104, 0.4)',
                  fontSize: 'var(--text-xs)',
                  flexShrink: 0,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AlertTriangle size={14} style={{ color: 'var(--status-caution)' }} />
                  <span>
                    <strong>Configuration changed</strong> â€” rerun to refresh plan. Currently showing previous run (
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
                title={errorStage === 'prepare' ? 'Dataset preparation failed' : 'Query execution failed'}
                description={runError}
                actionLabel="Retry run"
                onAction={() => executeScenario()}
              />
            )}

            <div className="surface-card lab-plan-panel">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0 14px',
                  borderBottom: '1px solid var(--border-subtle)',
                  background: 'var(--bg-surface)',
                  flexShrink: 0,
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <div role="tablist" aria-label="Plan explorer views" style={{ display: 'flex', gap: 4 }}>
                  {(
                    [
                      { id: 'plan', label: 'Plan Explorer' },
                      { id: 'metrics', label: 'Performance' },
                      { id: 'scale', label: 'Scale Explorer' },
                      { id: 'sql', label: 'SQL' },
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
                      {currentRun.run_id} · {currentRun.dataset.scale} · {currentRun.configuration.index_profile}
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
                {centerTab === 'scale' ? (
                  <Suspense fallback={<div style={{ padding: 24 }}><StatePanel variant="loading" title="Loading scale explorer..." description="Grouping measured runs across scales." /></div>}>
                    <DatasetScaleExplorer
                      scenario={scenarioDetail}
                      parameters={parameters}
                      activeRunId={currentRun?.run_id}
                      running={runPhase === 'preparing' || runPhase === 'running'}
                      onOpenRun={(runId) => navigate(`/lab?runId=${runId}`)}
                      onRunConfig={(sc, prof) => {
                        setScale(sc);
                        setIndexProfile(prof);
                        executeScenario({
                          scenarioId: selectedScenarioId,
                          scale: sc,
                          indexProfile: prof,
                          parameters,
                        });
                      }}
                    />
                  </Suspense>
                ) : centerTab === 'sql' ? (
                  <div style={{ padding: 16 }}>
                    <Suspense fallback={<StatePanel variant="loading" compact title="Loading SQL viewer..." description="Preparing Monaco editor." />}>
                      <ScenarioSQLViewer
                        sql={scenarioDetail.sqlDisplay}
                        templateId={scenarioDetail.queryTemplateId}
                        whyThisQuery={scenarioDetail.whyThisQuery}
                        parametersDisplay={parameters}
                        defaultExpanded={true}
                        editorHeight={260}
                      />
                    </Suspense>
                  </div>
                ) : runPhase === 'preparing' || runPhase === 'running' ? (
                  <div style={{ padding: 24 }}>
                    <StatePanel
                      variant="loading"
                      title={
                        runPhase === 'preparing'
                          ? 'Preparing dataset & index profile...'
                          : 'Executing EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)...'
                      }
                      description="Executing curated read-only query against PostgreSQL sandbox."
                    />
                  </div>
                ) : !currentRun ? (
                  <div style={{ padding: 24 }}>
                    <StatePanel
                      variant="empty"
                      title="Run scenario to generate a plan"
                      description="Choose a dataset scale and index profile above, then click Run scenario to inspect the execution tree."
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
                  <div style={{ padding: 14 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 8,
                      }}
                    >
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                        Unmodified PostgreSQL EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT JSON) output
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
              onHighlightNode={(id) => {
                setSelectedNodeId(id);
                setCenterTab('plan');
              }}
            />
          </aside>
        )}
      </div>

      {walkthroughOpen && (
        <WalkthroughSpotlight
          key={selectedScenarioId}
          scenarioId={selectedScenarioId}
          currentRun={currentRun}
          running={runPhase === 'preparing' || runPhase === 'running'}
          onSelectNode={(id) => {
            setSelectedNodeId(id);
            setCenterTab('plan');
          }}
          onRunWithConfig={(cfg) => {
            const nextScale = cfg.scale ?? scale;
            const nextProfile = cfg.indexProfile ?? indexProfile;
            const nextParams = cfg.parameters ? { ...parameters, ...cfg.parameters } : parameters;
            setScale(nextScale);
            setIndexProfile(nextProfile);
            setParameters(nextParams);
            executeScenario({
              scenarioId: selectedScenarioId,
              scale: nextScale,
              indexProfile: nextProfile,
              parameters: nextParams,
            });
          }}
          onExit={() => setWalkthroughOpen(false)}
        />
      )}
    </div>
  );
}
