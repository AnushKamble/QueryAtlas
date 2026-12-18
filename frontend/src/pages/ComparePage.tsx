import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as echarts from 'echarts';
import { AlertTriangle, ArrowLeftRight, ExternalLink, Link2 } from 'lucide-react';
import { PlanCanvas } from '../components/plan/PlanCanvas';
import { DemoFixtureBanner } from '../components/ui/DemoFixtureBanner';
import { StatePanel } from '../components/ui/StatePanel';
import { usePreferences } from '../context/PreferencesContext';
import { planScopeApi } from '../services/planScopeApi';
import type { ComparisonResponse, ExperimentSummary } from '../types/planscope';
import { findPlanNodeById, formatCount, formatMs } from '../utils/planSemantics';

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

  const [syncSelection, setSyncSelection] = useState(true);
  const [syncZoom, setSyncZoom] = useState(false);
  const [leftSelectedId, setLeftSelectedId] = useState<string | null>(null);
  const [rightSelectedId, setRightSelectedId] = useState<string | null>(null);
  const [sharedViewport, setSharedViewport] = useState<{ x: number; y: number; zoom: number } | null>(null);
  const [matchNotice, setMatchNotice] = useState<string | null>(null);

  const chartRef = useRef<HTMLDivElement>(null);

  // Load run list
  useEffect(() => {
    planScopeApi
      .listRuns()
      .then((list) => {
        setRuns(list);
        if (!paramLeft || !paramRight) {
          const base = list.find((r) => r.index_profile === 'baseline') ?? list[0];
          const variant =
            list.find((r) => r.run_id !== base?.run_id && r.scenario_id === base?.scenario_id && r.index_profile !== 'baseline') ??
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

  // Run comparison when IDs are ready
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

  // ECharts comparison bar chart
  useEffect(() => {
    if (!comparison || !chartRef.current) return;
    const textColor = theme === 'dark' ? '#A4B0C0' : '#475569';
    const splitLine = theme === 'dark' ? '#222D3D' : '#E2E8F0';

    const chart = echarts.init(chartRef.current);
    chart.setOption({
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: {
        top: 0,
        data: ['Left (Baseline)', 'Right (Variant)'],
        textStyle: { color: textColor, fontSize: 11 },
      },
      grid: { left: 16, right: 16, top: 44, bottom: 20, containLabel: true },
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
          itemStyle: { color: '#64748b', borderRadius: [5, 5, 0, 0] },
        },
        {
          name: 'Right (Variant)',
          type: 'bar',
          data: [
            comparison.right_run.metrics.planning_time_ms ?? 0,
            comparison.right_run.metrics.execution_time_ms ?? 0,
          ],
          itemStyle: { color: '#38bdf8', borderRadius: [5, 5, 0, 0] },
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
      setMatchNotice(
        `Matched "${nodeId}" -> "${pair.rightNodeId}" (${pair.confidence} confidence): ${pair.reason}`,
      );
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
      setMatchNotice(
        `Matched "${nodeId}" <- "${pair.leftNodeId}" (${pair.confidence} confidence): ${pair.reason}`,
      );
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

  return (
    <div style={{ maxWidth: 1400, margin: '0 auto', padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 'var(--text-xl)' }}>Compare Execution Plans</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
            Compare baseline and indexed runs side-by-side. Structural node matching is labeled with confidence.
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
          gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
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

        <button type="button" className="btn btn-sm" onClick={handleSwap} title="Swap left and right runs">
          <ArrowLeftRight size={14} />
          <span>Swap</span>
        </button>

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
          {/* Compatibility warnings */}
          {comparison.compatibility.warnings.length > 0 && (
            <div
              role="alert"
              data-testid="compare-compatibility-warning"
              style={{
                padding: '10px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--status-caution-dim)',
                border: '1px solid rgba(233, 181, 102, 0.4)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                fontSize: 'var(--text-xs)',
              }}
            >
              <AlertTriangle size={16} style={{ color: 'var(--status-caution)', flexShrink: 0, marginTop: 1 }} />
              <div>
                <strong>Compatibility Warning:</strong>
                <ul style={{ margin: '4px 0 0 0', paddingLeft: 16 }}>
                  {comparison.compatibility.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Metric Deltas + Chart */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
            <div className="surface-card" style={{ padding: 14, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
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
                label="Plan Node Count"
                leftVal={String(comparison.left_run.metrics.plan_node_count)}
                rightVal={String(comparison.right_run.metrics.plan_node_count)}
                deltaLabel={`${comparison.metric_deltas.plan_node_count_delta > 0 ? '+' : ''}${comparison.metric_deltas.plan_node_count_delta} nodes`}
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
            </div>

            <div className="surface-card" style={{ padding: 16 }}>
              <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, marginBottom: 6 }}>
                Planning vs. Execution Time ({comparison.left_run.isDemoFixture ? 'Demo Fixture, ' : ''}ms)
              </div>
              <div ref={chartRef} style={{ height: 220, width: '100%' }} />
            </div>
          </div>

          {/* Sync controls */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 'var(--text-xs)' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={syncSelection}
                  onChange={(e) => setSyncSelection(e.target.checked)}
                />
                <Link2 size={13} />
                <span>Synchronize node selection</span>
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input type="checkbox" checked={syncZoom} onChange={(e) => setSyncZoom(e.target.checked)} />
                <span>Synchronize pan/zoom</span>
              </label>
            </div>

            {matchNotice && (
              <span className="badge badge-accent" style={{ fontSize: 11 }}>
                {matchNotice}
              </span>
            )}
          </div>

          {/* Side-by-side canvases */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: 18 }}>
            <div className="surface-card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', height: 560 }}>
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
                <PlanCanvas
                  root={comparison.left_run.plan.root}
                  selectedNodeId={leftSelectedId}
                  onSelectNode={handleSelectLeftNode}
                  compactToolbar
                  externalViewport={syncZoom ? sharedViewport : null}
                  onViewportChange={syncZoom ? setSharedViewport : undefined}
                />
              </div>
            </div>

            <div className="surface-card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', height: 560 }}>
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
                <PlanCanvas
                  root={comparison.right_run.plan.root}
                  selectedNodeId={rightSelectedId}
                  onSelectNode={handleSelectRightNode}
                  compactToolbar
                  externalViewport={syncZoom ? sharedViewport : null}
                  onViewportChange={syncZoom ? setSharedViewport : undefined}
                />
              </div>
            </div>
          </div>

          {/* Matched node side-by-side detail (when selected) */}
          {(leftSelectedNode || rightSelectedNode) && (
            <div className="surface-card" style={{ padding: 14 }}>
              <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', marginBottom: 8 }}>
                Selected Node Comparison
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12, fontSize: 'var(--text-xs)' }}>
                <div style={{ padding: 10, borderRadius: 'var(--radius-md)', background: 'var(--bg-elevated)' }}>
                  <div style={{ color: 'var(--text-muted)', marginBottom: 4 }}>Left Node</div>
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
                  <div style={{ color: 'var(--text-muted)', marginBottom: 4 }}>Right Node</div>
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
            </div>
          )}

          {/* Plan structural diff list */}
          <div className="surface-card" style={{ padding: 14 }}>
            <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', marginBottom: 8 }}>
              Structural Plan Differences
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {comparison.node_matches.map((m, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-elevated)',
                    fontSize: 'var(--text-xs)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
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
          </div>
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
