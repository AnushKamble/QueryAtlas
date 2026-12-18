import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as echarts from 'echarts';
import { ExternalLink, Play, RefreshCw } from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext';
import { planScopeApi } from '../../services/planScopeApi';
import type { DatasetScale, ExperimentSummary, ScenarioDetail } from '../../types/planscope';
import { formatMs } from '../../utils/planSemantics';
import { StatePanel } from '../ui/StatePanel';

interface DatasetScaleExplorerProps {
  scenario: ScenarioDetail;
  parameters: Record<string, string>;
  activeRunId?: string | null;
  running: boolean;
  onOpenRun: (runId: string) => void;
  onRunConfig: (scale: DatasetScale, indexProfile: string) => void;
}

const SCALES: { key: DatasetScale; label: string }[] = [
  { key: 'small', label: '1K (small)' },
  { key: 'medium', label: '10K (medium)' },
  { key: 'large', label: '100K (large)' },
];

function computeMedian(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? Number(((s[mid - 1] + s[mid]) / 2).toFixed(3)) : s[mid];
}

export function DatasetScaleExplorer({
  scenario,
  parameters,
  activeRunId,
  running,
  onOpenRun,
  onRunConfig,
}: DatasetScaleExplorerProps) {
  const { theme } = usePreferences();
  const [runs, setRuns] = useState<ExperimentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  const loadRuns = useCallback(() => {
    setLoading(true);
    setError(null);
    planScopeApi
      .listRuns({ scenario_id: scenario.id, limit: 100 })
      .then((list) => {
        setRuns(list);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load runs for scale explorer.');
        setLoading(false);
      });
  }, [scenario.id]);

  useEffect(() => {
    const t = setTimeout(loadRuns, 0);
    return () => clearTimeout(t);
  }, [loadRuns, activeRunId]);

  const paramKey = JSON.stringify(parameters);

  // Filter runs matching current scenario + parameter preset so series are controlled
  const matchingRuns = useMemo(() => {
    return runs.filter((r) => JSON.stringify(r.parameters_display) === paramKey);
  }, [runs, paramKey]);

  const baselineProfile = scenario.indexProfiles.find((p) => p.isBaseline) ?? scenario.indexProfiles[0];
  const indexedProfile = scenario.indexProfiles.find((p) => !p.isBaseline) ?? scenario.indexProfiles[0];

  const seriesData = useMemo(() => {
    const profiles = [baselineProfile, ...(indexedProfile.id !== baselineProfile.id ? [indexedProfile] : [])];
    return profiles.map((prof) => {
      const points = SCALES.map((sc) => {
        const group = matchingRuns.filter(
          (r) =>
            r.dataset_scale === sc.key &&
            r.index_profile === prof.id &&
            r.execution_time_ms !== null,
        );
        const times = group.map((r) => r.execution_time_ms as number);
        return {
          scale: sc.key,
          scaleLabel: sc.label,
          medianMs: computeMedian(times),
          sampleCount: group.length,
          latestRun: group[0] ?? null,
        };
      });
      return { profile: prof, points };
    });
  }, [baselineProfile, indexedProfile, matchingRuns]);

  useEffect(() => {
    if (loading || error || !chartRef.current) return;
    const textColor = theme === 'dark' ? '#A8B5CA' : '#475569';
    const splitLine = theme === 'dark' ? '#222E47' : '#E2E8F0';
    const colors = ['#70809B', '#38C9E8'];

    const chart = echarts.init(chartRef.current);
    chart.setOption({
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        valueFormatter: (val: unknown) => (typeof val === 'number' ? `${val} ms (median)` : 'Not measured'),
      },
      legend: {
        top: 0,
        data: seriesData.map((s) => s.profile.label),
        textStyle: { color: textColor, fontSize: 11 },
      },
      grid: { left: 16, right: 20, top: 44, bottom: 24, containLabel: true },
      xAxis: {
        type: 'category',
        data: SCALES.map((s) => s.label),
        axisLabel: { color: textColor, fontSize: 11 },
        axisLine: { lineStyle: { color: splitLine } },
      },
      yAxis: {
        type: 'value',
        name: 'Median Exec (ms)',
        nameTextStyle: { color: textColor, fontSize: 10.5 },
        axisLabel: { color: textColor, fontSize: 10.5 },
        splitLine: { lineStyle: { color: splitLine } },
      },
      series: seriesData.map((s, idx) => ({
        name: s.profile.label,
        type: 'line',
        connectNulls: false, // Missing measurements remain missing; never interpolate
        symbolSize: 9,
        data: s.points.map((pt) => pt.medianMs),
        itemStyle: { color: colors[idx % colors.length] },
        lineStyle: { width: 2.4 },
      })),
    });

    const onResize = () => chart.resize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      chart.dispose();
    };
  }, [seriesData, loading, error, theme]);

  if (loading) {
    return (
      <div style={{ padding: 20 }}>
        <StatePanel variant="loading" compact title="Loading scale measurements..." description="Grouping saved runs by scale and index profile." />
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: 20 }}>
        <StatePanel variant="error" compact title="Scale explorer unavailable" description={error} actionLabel="Retry" onAction={loadRuns} />
      </div>
    );
  }

  return (
    <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 'var(--text-md)' }}>Measured Dataset Scale Explorer</h3>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', marginTop: 2 }}>
            Plots median measured execution time across 1K, 10K, and 100K scales for the current parameter preset.
            Missing points are not interpolated.
          </div>
        </div>
        <button type="button" className="btn btn-sm" onClick={loadRuns}>
          <RefreshCw size={12} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="surface-card" style={{ padding: 14 }}>
        <div ref={chartRef} style={{ height: 270, width: '100%' }} />
      </div>

      {/* Accessible table alternative + Run missing scale actions */}
      <div className="surface-card" style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-xs)' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-subtle)', textAlign: 'left', color: 'var(--text-muted)' }}>
              <th style={{ padding: '9px 12px' }}>Index Profile</th>
              <th style={{ padding: '9px 12px' }}>Scale</th>
              <th style={{ padding: '9px 12px', textAlign: 'right' }}>Samples</th>
              <th style={{ padding: '9px 12px', textAlign: 'right' }}>Median Exec Time</th>
              <th style={{ padding: '9px 12px', textAlign: 'right' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {seriesData.flatMap((s) =>
              s.points.map((pt) => (
                <tr key={`${s.profile.id}-${pt.scale}`} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '8px 12px', fontWeight: 500 }}>{s.profile.label}</td>
                  <td className="mono" style={{ padding: '8px 12px' }}>
                    {pt.scaleLabel}
                  </td>
                  <td className="mono tabular-nums" style={{ padding: '8px 12px', textAlign: 'right' }}>
                    {pt.sampleCount}
                  </td>
                  <td className="mono tabular-nums" style={{ padding: '8px 12px', textAlign: 'right' }}>
                    {pt.medianMs !== null ? formatMs(pt.medianMs) : 'Not measured'}
                  </td>
                  <td style={{ padding: '8px 12px', textAlign: 'right' }}>
                    {pt.latestRun ? (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onOpenRun(pt.latestRun!.run_id)}
                      >
                        <ExternalLink size={12} />
                        <span>Open plan</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={running}
                        onClick={() => onRunConfig(pt.scale, s.profile.id)}
                      >
                        <Play size={12} />
                        <span>Run missing scale</span>
                      </button>
                    )}
                  </td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
