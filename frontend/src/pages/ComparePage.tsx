import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as echarts from 'echarts';
import { AlertTriangle, ArrowLeftRight, ChevronDown, ChevronRight, ExternalLink, Link2 } from 'lucide-react';
import { DemoFixtureBanner } from '../components/ui/DemoFixtureBanner';
import { StatePanel } from '../components/ui/StatePanel';
import { usePreferences } from '../context/PreferencesContext';
import { planScopeApi } from '../services/planScopeApi';
import type { ComparisonResponse, ExperimentSummary } from '../types/planscope';
import { findPlanNodeById, formatCount, formatMs } from '../utils/planSemantics';

const PlanCanvas = lazy(() => import('../components/plan/PlanCanvas').then((m) => ({ default: m.PlanCanvas })));

export function ComparePage() {
  const { leftRunId: paramLeft, rightRunId: paramRight } = useParams<{
    leftRunId?: string;
    rightRunId?: string;
  }>();
  const navigate = useNavigate();
  const { theme } = usePreferences();

  const [runs, setRuns] = useState<ExperimentSummary[]>([]);
  const [leftId, setLeftId] = useState<string>(paramLeft ?? '');
  const [rightId, setRightId] = useState<string>(paramRight ?? '');
  const [comparison, setComparison] = useState<ComparisonResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showSideBySide, setShowSideBySide] = useState(true);
  const [syncSelection, setSyncSelection] = useState(true);
  const [syncZoom, setSyncZoom] = useState(false);
  const [leftSelectedId, setLeftSelectedId] = useState<string | null>(null);
  const [rightSelectedId, setRightSelectedId] = useState<string | null>(null);
  const [sharedViewport, setSharedViewport] = useState<{ x: number; y: number; zoom: number } | null>(null);
  const [matchNotice, setMatchNotice] = useState<string | null>(null);

  const chartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    planScopeApi
      .listRuns()
      .then((list) => {
        setRuns(list);
        if (!paramLeft || !paramRight) {
          const base = list.find((r) => r.index_profile === 'baseline') ?? list[0];
          const variant =
            list.find(
              (r) =>
                r.run_id !== base?.run_id &&
                r.scenario_id === base?.scenario_id &&
                r.index_profile !== 'baseline',
            ) ??
            list[1] ??
            list[0];
          if (base && variant) {
            setLeftId(base.run_id);
            setRightId(variant.run_id);
          }
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load runs.');
        setLoading(false);
      });
  }, [paramLeft, paramRight]);

  useEffect(() => {
    if (paramLeft) setLeftId(paramLeft);
    if (paramRight) setRightId(paramRight);
  }, [paramLeft, paramRight]);

  useEffect(() => {
    if (!leftId || !rightId) return;
    let mounted = true;
    setLoading(true);
    setError(null);
    setLeftSelectedId(null);
    setRightSelectedId(null);
    setMatchNotice(null);

    planScopeApi
      .compareRuns(leftId, rightId)
      .then((res) => {
        if (!mounted) return;
        setComparison(res);
        setLoading(false);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : 'Failed to compare runs.');
        setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [leftId, rightId]);

  useEffect(() => {
    if (!comparison || !chartRef.current) return;
    const textColor = theme === 'dark' ? '#A8B5CA' : '#475569';
    const splitLine = theme === 'dark' ? '#222E47' : '#E2E8F0';

    const chart = echarts.init(chartRef.current);
    chart.setOption({
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: {
        top: 0,
        data: ['Left (Baseline)', 'Right (Variant)'],
        textStyle: { color: textColor, fontSize: 11 },
      },
      grid: { left: 16, right: 16, top: 40, bottom: 20, containLabel: true },
      xAxis: {
        type: 'category',
        data: ['Planning Time (ms)', 'Execution Time (ms)'],
        axisLabel: { color: textColor, fontSize: 11 },
        axisLine: { lineStyle: { color: splitLine } },
      },
      yAxis: {
        type: 'value',
        name: 'ms',
        nameTextStyle: { color: textColor, fontSize: 11 },
        axisLabel: { color: textColor, fontSize: 11 },
        splitLine: { lineStyle: { color: splitLine } },
      },
      series: [
        {
          name: 'Left (Baseline)',
          type: 'bar',
          data: [
            comparison.left_run.metrics.planning_time_ms ?? 0,
            comparison.left_run.metrics.execution_time_ms ?? 0,
          ],
          itemStyle: { color: '#70809B', borderRadius: [5, 5, 0, 0] },
        },
        {
          name: 'Right (Variant)',
          type: 'bar',
          data: [
            comparison.right_run.metrics.planning_time_ms ?? 0,
            comparison.right_run.metrics.execution_time_ms ?? 0,
          ],
          itemStyle: { color: '#38C9E8', borderRadius: [5, 5, 0, 0] },
        },
      ],
    });

    const onResize = () => chart.resize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      chart.dispose();
    };
  }, [comparison, theme]);

  const handleSelectLeftNode = (nodeId: string | null) => {
    setLeftSelectedId(nodeId);
    if (!syncSelection || !comparison || !nodeId) {
      setMatchNotice(null);
      return;
    }
    const pair = comparison.node_matches.find((m) => m.leftNodeId === nodeId);
    if (pair && pair.rightNodeId) {
      setRightSelectedId(pair.rightNodeId);
      setMatchNotice(`Matched "${nodeId}" -> "${pair.rightNodeId}" (${pair.confidence} confidence): ${pair.reason}`);
    } else {
      setRightSelectedId(null);
      setMatchNotice(`No confident counterpart found in right plan for "${nodeId}".`);
    }
  };

  const handleSelectRightNode = (nodeId: string | null) => {
    setRightSelectedId(nodeId);
    if (!syncSelection || !comparison || !nodeId) {
      setMatchNotice(null);
      return;
    }
    const pair = comparison.node_matches.find((m) => m.rightNodeId === nodeId);
    if (pair && pair.leftNodeId) {
      setLeftSelectedId(pair.leftNodeId);
      setMatchNotice(`Matched "${nodeId}" <- "${pair.leftNodeId}" (${pair.confidence} confidence): ${pair.reason}`);
    } else {
      setLeftSelectedId(null);
      setMatchNotice(`No confident counterpart found in left plan for "${nodeId}".`);
    }
  };

  const handleSwap = () => {
    if (!leftId || !rightId) return;
    navigate(`/compare/${rightId}/${leftId}`);
  };

  const leftSelectedNode = useMemo(
    () => (comparison && leftSelectedId ? findPlanNodeById(comparison.left_run.plan.root, leftSelectedId) : null),
    [comparison, leftSelectedId],
  );
  const rightSelectedNode = useMemo(
    () => (comparison && rightSelectedId ? findPlanNodeById(comparison.right_run.plan.root, rightSelectedId) : null),
    [comparison, rightSelectedId],
  );

  const changeCounts = useMemo(() => {
    if (!comparison) return { matched: 0, changed: 0, added: 0, removed: 0 };
    return {
      matched: comparison.node_matches.filter((m) => m.status === 'matched').length,
      changed: comparison.node_matches.filter((m) => m.status === 'changed').length,
      added: comparison.node_matches.filter((m) => m.status === 'added').length,
      removed: comparison.node_matches.filter((m) => m.status === 'removed').length,
    };
  }, [comparison]);

  return (
    <div style={{ maxWidth: 1400, margin: '0 auto', padding: '24px 24px', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 'var(--text-xl)' }}>Comparison Studio</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
            Inspect configuration differences, what changed in the plan structure, and observed metric deltas.
          </p>
        </div>
        <DemoFixtureBanner compact mode={comparison?.left_run.environment.mode} />
      </div>

      {/* Run pair selector */}
      <div
        className="surface-card"
        style={{
          padding: 14,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))',
          gap: 12,
          alignItems: 'end',
        }}
      >
        <div>
          <label htmlFor="left-run-select" style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 4 }}>
            Left Run (Baseline)
          </label>
          <select
            id="left-run-select"
            value={leftId}
            onChange={(e) => navigate(`/compare/${e.target.value}/${rightId}`)}
            style={{
              width: '100%',
              padding: '7px 10px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-default)',
              background: 'var(--bg-input)',
              fontSize: 'var(--text-xs)',
            }}
          >
            {runs.map((r) => (
              <option key={r.run_id} value={r.run_id}>
                {r.scenario_title} · {r.dataset_scale} · {r.index_profile} ({formatMs(r.execution_time_ms)})
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
          <button type="button" className="btn btn-sm" onClick={handleSwap} title="Swap left and right runs">
            <ArrowLeftRight size={14} />
            <span>Swap</span>
          </button>
        </div>

        <div>
          <label htmlFor="right-run-select" style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 4 }}>
            Right Run (Variant)
          </label>
          <select
            id="right-run-select"
            value={rightId}
            onChange={(e) => navigate(`/compare/${leftId}/${e.target.value}`)}
            style={{
              width: '100%',
              padding: '7px 10px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-default)',
              background: 'var(--bg-input)',
              fontSize: 'var(--text-xs)',
            }}
          >
            {runs.map((r) => (
              <option key={r.run_id} value={r.run_id}>
                {r.scenario_title} · {r.dataset_scale} · {r.index_profile} ({formatMs(r.execution_time_ms)})
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <StatePanel variant="loading" title="Comparing runs..." description="Computing structural node correspondence and metric deltas." />
      ) : error || !comparison ? (
        <StatePanel
          variant="error"
          title="Comparison unavailable"
          description={error ?? 'Could not load comparison.'}
          actionLabel="Open Query Lab"
          onAction={() => navigate('/lab')}
        />
      ) : (
        <>
          {/* Comparability & Context Warnings */}
          {comparison.compatibility.warnings.length > 0 && (
            <div
              role="alert"
              data-testid="compare-compatibility-warning"
              style={{
                padding: '10px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--status-caution-dim)',
                border: '1px solid rgba(232, 181, 104, 0.42)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                fontSize: 'var(--text-xs)',
              }}
            >
              <AlertTriangle size={16} style={{ color: 'var(--status-caution)', flexShrink: 0, marginTop: 1 }} />
              <div>
                <strong>Comparability Context Warning:</strong>
                <ul style={{ margin: '4px 0 0 0', paddingLeft: 16 }}>
                  {comparison.compatibility.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Compact Summary: Configuration Differences + Observed Metric Deltas */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: 16 }}>
            <div className="surface-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>Observed Metric Deltas</span>
                <span className="badge" title="Reflects observations from these two selected runs">
                  Single-run observation
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <DeltaStat
                  label="Execution Time Delta"
                  leftVal={formatMs(comparison.left_run.metrics.execution_time_ms)}
                  rightVal={formatMs(comparison.right_run.metrics.execution_time_ms)}
                  deltaLabel={
                    comparison.metric_deltas.execution_time_delta_ms !== null
                      ? `${comparison.metric_deltas.execution_time_delta_ms > 0 ? '+' : ''}${comparison.metric_deltas.execution_time_delta_ms} ms${
                          comparison.metric_deltas.execution_time_delta_pct !== null
                            ? ` (${comparison.metric_deltas.execution_time_delta_pct}%)`
                            : ' (pct n/a)'
                        }`
                      : 'Not provided'
                  }
                />
                <DeltaStat
                  label="Planning Time Delta"
                  leftVal={formatMs(comparison.left_run.metrics.planning_time_ms)}
                  rightVal={formatMs(comparison.right_run.metrics.planning_time_ms)}
                  deltaLabel={
                    comparison.metric_deltas.planning_time_delta_ms !== null
                      ? `${comparison.metric_deltas.planning_time_delta_ms > 0 ? '+' : ''}${comparison.metric_deltas.planning_time_delta_ms} ms`
                      : 'Not provided'
                  }
                />
                <DeltaStat
                  label="Shared Hit Blocks"
                  leftVal={formatCount(comparison.left_run.metrics.shared_hit_blocks)}
                  rightVal={formatCount(comparison.right_run.metrics.shared_hit_blocks)}
                  deltaLabel={
                    comparison.metric_deltas.shared_hit_blocks_delta !== null
                      ? `${comparison.metric_deltas.shared_hit_blocks_delta > 0 ? '+' : ''}${comparison.metric_deltas.shared_hit_blocks_delta.toLocaleString()} blocks`
                      : 'Not provided'
                  }
                />
                <DeltaStat
                  label="Shared Read Blocks"
                  leftVal={formatCount(comparison.left_run.metrics.shared_read_blocks)}
                  rightVal={formatCount(comparison.right_run.metrics.shared_read_blocks)}
                  deltaLabel={
                    comparison.metric_deltas.shared_read_blocks_delta !== null
                      ? `${comparison.metric_deltas.shared_read_blocks_delta > 0 ? '+' : ''}${comparison.metric_deltas.shared_read_blocks_delta.toLocaleString()} blocks`
                      : 'Not provided'
                  }
                />
              </div>
            </div>

            <div className="surface-card" style={{ padding: 16 }}>
              <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, marginBottom: 6 }}>
                Planning vs. Execution Time ({comparison.left_run.isDemoFixture ? 'Demo Fixture, ' : ''}ms)
              </div>
              <div ref={chartRef} style={{ height: 185, width: '100%' }} />
            </div>
          </div>

          {/* PRIMARY VISUAL SECTION: What Changed */}
          <section className="surface-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 'var(--text-md)' }}>What Changed in the Plan</h2>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', marginTop: 2 }}>
                  {comparison.summary_notes.join(' ')}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <span className="badge badge-success">{changeCounts.matched} matched</span>
                <span className="badge badge-caution">{changeCounts.changed} changed</span>
                <span className="badge badge-accent">{changeCounts.added} added</span>
                <span className="badge">{changeCounts.removed} removed</span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {comparison.node_matches.map((m, idx) => (
                <div
                  key={idx}
                  onClick={() => {
                    if (m.leftNodeId) setLeftSelectedId(m.leftNodeId);
                    if (m.rightNodeId) setRightSelectedId(m.rightNodeId);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '9px 12px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: 'var(--text-xs)',
                    flexWrap: 'wrap',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span
                      className={`badge ${
                        m.status === 'matched'
                          ? 'badge-success'
                          : m.status === 'changed'
                            ? 'badge-caution'
                            : 'badge-accent'
                      }`}
                      style={{ textTransform: 'capitalize' }}
                    >
                      {m.status}
                    </span>
                    <span className="mono">
                      {m.leftNodeId ?? '—'} → {m.rightNodeId ?? '—'}
                    </span>
                    <span style={{ color: 'var(--text-secondary)' }}>{m.reason}</span>
                  </div>
                  <span className="badge">Confidence: {m.confidence}</span>
                </div>
              ))}
            </div>
          </section>

          {/* SECONDARY VIEW: Full Side-by-Side Trees */}
          <section className="surface-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowSideBySide((v) => !v)}
                aria-expanded={showSideBySide}
                style={{ fontWeight: 700, fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}
              >
                {showSideBySide ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                <span>Side-by-Side Plan Trees</span>
              </button>

              {showSideBySide && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 'var(--text-xs)', flexWrap: 'wrap' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={syncSelection}
                      onChange={(e) => setSyncSelection(e.target.checked)}
                    />
                    <Link2 size={13} />
                    <span>Synchronize selection</span>
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input type="checkbox" checked={syncZoom} onChange={(e) => setSyncZoom(e.target.checked)} />
                    <span>Synchronize pan/zoom</span>
                  </label>
                </div>
              )}
            </div>

            {matchNotice && (
              <div className="badge badge-accent" style={{ fontSize: 11, alignSelf: 'flex-start' }}>
                {matchNotice}
              </div>
            )}

            {showSideBySide && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: 16 }}>
                <div className="surface-card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', height: 520 }}>
                  <div
                    style={{
                      padding: '8px 12px',
                      borderBottom: '1px solid var(--border-subtle)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 'var(--text-xs)',
                    }}
                  >
                    <div>
                      <strong>Left: </strong>
                      <span className="mono">{comparison.left_run.configuration.index_profile}</span>
                    </div>
                    <Link to={`/lab?runId=${comparison.left_run.run_id}`} className="btn btn-ghost btn-sm">
                      <ExternalLink size={12} />
                      <span>Open in Lab</span>
                    </Link>
                  </div>
                  <div style={{ flex: 1, minHeight: 0 }}>
                    <Suspense fallback={<StatePanel variant="loading" compact title="Loading tree..." description="Preparing canvas." />}>
                      <PlanCanvas
                        root={comparison.left_run.plan.root}
                        selectedNodeId={leftSelectedId}
                        onSelectNode={handleSelectLeftNode}
                        compactToolbar
                        externalViewport={syncZoom ? sharedViewport : null}
                        onViewportChange={syncZoom ? setSharedViewport : undefined}
                      />
                    </Suspense>
                  </div>
                </div>

                <div className="surface-card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', height: 520 }}>
                  <div
                    style={{
                      padding: '8px 12px',
                      borderBottom: '1px solid var(--border-subtle)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 'var(--text-xs)',
                    }}
                  >
                    <div>
                      <strong>Right: </strong>
                      <span className="mono">{comparison.right_run.configuration.index_profile}</span>
                    </div>
                    <Link to={`/lab?runId=${comparison.right_run.run_id}`} className="btn btn-ghost btn-sm">
                      <ExternalLink size={12} />
                      <span>Open in Lab</span>
                    </Link>
                  </div>
                  <div style={{ flex: 1, minHeight: 0 }}>
                    <Suspense fallback={<StatePanel variant="loading" compact title="Loading tree..." description="Preparing canvas." />}>
                      <PlanCanvas
                        root={comparison.right_run.plan.root}
                        selectedNodeId={rightSelectedId}
                        onSelectNode={handleSelectRightNode}
                        compactToolbar
                        externalViewport={syncZoom ? sharedViewport : null}
                        onViewportChange={syncZoom ? setSharedViewport : undefined}
                      />
                    </Suspense>
                  </div>
                </div>
              </div>
            )}

            {(leftSelectedNode || rightSelectedNode) && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))', gap: 12, fontSize: 'var(--text-xs)' }}>
                <div style={{ padding: 10, borderRadius: 'var(--radius-md)', background: 'var(--bg-elevated)' }}>
                  <div style={{ color: 'var(--text-muted)', marginBottom: 4 }}>Left Selected Node</div>
                  {leftSelectedNode ? (
                    <>
                      <div style={{ fontWeight: 600 }}>{leftSelectedNode.nodeType}</div>
                      <div className="mono" style={{ color: 'var(--text-secondary)', marginTop: 2 }}>
                        Rows: {formatCount(leftSelectedNode.actualRows)} (est. {formatCount(leftSelectedNode.planRows)}) ·{' '}
                        {formatMs(leftSelectedNode.actualTotalTimeMs)}
                      </div>
                    </>
                  ) : (
                    <div style={{ color: 'var(--text-muted)' }}>No comparable node selected on left.</div>
                  )}
                </div>

                <div style={{ padding: 10, borderRadius: 'var(--radius-md)', background: 'var(--bg-elevated)' }}>
                  <div style={{ color: 'var(--text-muted)', marginBottom: 4 }}>Right Selected Node</div>
                  {rightSelectedNode ? (
                    <>
                      <div style={{ fontWeight: 600 }}>{rightSelectedNode.nodeType}</div>
                      <div className="mono" style={{ color: 'var(--text-secondary)', marginTop: 2 }}>
                        Rows: {formatCount(rightSelectedNode.actualRows)} (est. {formatCount(rightSelectedNode.planRows)}) ·{' '}
                        {formatMs(rightSelectedNode.actualTotalTimeMs)}
                      </div>
                    </>
                  ) : (
                    <div style={{ color: 'var(--text-muted)' }}>No comparable node selected on right.</div>
                  )}
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function DeltaStat({
  label,
  leftVal,
  rightVal,
  deltaLabel,
}: {
  label: string;
  leftVal: string;
  rightVal: string;
  deltaLabel: string;
}) {
  return (
    <div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{label}</div>
      <div className="mono tabular-nums" style={{ fontSize: 'var(--text-sm)', fontWeight: 700, marginTop: 2 }}>
        {deltaLabel}
      </div>
      <div className="mono tabular-nums" style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
        {leftVal} → {rightVal}
      </div>
    </div>
  );
}
