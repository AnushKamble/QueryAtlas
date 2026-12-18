import { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import { usePreferences } from '../../context/PreferencesContext';
import type { PlanNode } from '../../types/planscope';
import { flattenPlanTree, formatCount, formatMs } from '../../utils/planSemantics';

interface PlanChartsProps {
  root: PlanNode;
}

export function PlanCharts({ root }: PlanChartsProps) {
  const { theme } = usePreferences();
  const nodes = flattenPlanTree(root);
  const estChartRef = useRef<HTMLDivElement>(null);
  const timeChartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!estChartRef.current || !timeChartRef.current) return;

    const textColor = theme === 'dark' ? '#A4B0C0' : '#475569';
    const splitLineColor = theme === 'dark' ? '#222D3D' : '#E2E8F0';
    const labels = nodes.map((n) => `${n.nodeType}${n.relationName ? ` (${n.relationName})` : ''}`);

    const estChart = echarts.init(estChartRef.current);
    estChart.setOption({
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { data: ['Estimated (Plan Rows)', 'Actual Rows (per loop)'], textStyle: { color: textColor, fontSize: 11 } },
      grid: { left: 16, right: 16, top: 36, bottom: 24, containLabel: true },
      xAxis: {
        type: 'category',
        data: labels,
        axisLabel: { color: textColor, fontSize: 10, rotate: labels.length > 4 ? 18 : 0 },
        axisLine: { lineStyle: { color: splitLineColor } },
      },
      yAxis: {
        type: 'value',
        name: 'Rows',
        nameTextStyle: { color: textColor, fontSize: 10 },
        axisLabel: { color: textColor, fontSize: 10 },
        splitLine: { lineStyle: { color: splitLineColor } },
      },
      series: [
        {
          name: 'Estimated (Plan Rows)',
          type: 'bar',
          data: nodes.map((n) => n.planRows ?? null),
          itemStyle: { color: '#748195', borderRadius: [3, 3, 0, 0] },
        },
        {
          name: 'Actual Rows (per loop)',
          type: 'bar',
          data: nodes.map((n) => n.actualRows ?? null),
          itemStyle: { color: '#7C9CFF', borderRadius: [3, 3, 0, 0] },
        },
      ],
    });

    const timeChart = echarts.init(timeChartRef.current);
    timeChart.setOption({
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        valueFormatter: (val: unknown) => (typeof val === 'number' ? `${val.toFixed(3)} ms` : 'Not provided'),
      },
      grid: { left: 16, right: 24, top: 24, bottom: 24, containLabel: true },
      xAxis: {
        type: 'value',
        name: 'ms (inclusive)',
        nameTextStyle: { color: textColor, fontSize: 10 },
        axisLabel: { color: textColor, fontSize: 10 },
        splitLine: { lineStyle: { color: splitLineColor } },
      },
      yAxis: {
        type: 'category',
        data: [...labels].reverse(),
        axisLabel: { color: textColor, fontSize: 10 },
        axisLine: { lineStyle: { color: splitLineColor } },
      },
      series: [
        {
          name: 'Actual Total Time (ms)',
          type: 'bar',
          data: [...nodes].reverse().map((n) => n.actualTotalTimeMs ?? null),
          itemStyle: { color: '#58C7D9', borderRadius: [0, 3, 3, 0] },
        },
      ],
    });

    const onResize = () => {
      estChart.resize();
      timeChart.resize();
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      estChart.dispose();
      timeChart.dispose();
    };
  }, [nodes, theme]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: 14 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
        <div className="surface-card" style={{ padding: 12 }}>
          <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', marginBottom: 4 }}>
            Estimated vs. Actual Rows per Node
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 8 }}>
            Unit: rows per loop (Sample size: {nodes.length} plan nodes, Demo Fixture)
          </div>
          <div ref={estChartRef} style={{ height: 230, width: '100%' }} />
        </div>

        <div className="surface-card" style={{ padding: 12 }}>
          <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', marginBottom: 4 }}>
            Reported Actual Total Time per Node
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 8 }}>
            Unit: milliseconds (inclusive of child nodes)
          </div>
          <div ref={timeChartRef} style={{ height: 230, width: '100%' }} />
        </div>
      </div>

      {/* Accessible data table summary */}
      <div className="surface-card" style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-xs)' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-subtle)', textAlign: 'left', color: 'var(--text-muted)' }}>
              <th style={{ padding: '8px 12px' }}>Path</th>
              <th style={{ padding: '8px 12px' }}>Operator</th>
              <th style={{ padding: '8px 12px' }}>Relation / Index</th>
              <th style={{ padding: '8px 12px', textAlign: 'right' }}>Est. Rows</th>
              <th style={{ padding: '8px 12px', textAlign: 'right' }}>Actual Rows</th>
              <th style={{ padding: '8px 12px', textAlign: 'right' }}>Loops</th>
              <th style={{ padding: '8px 12px', textAlign: 'right' }}>Actual Time</th>
            </tr>
          </thead>
          <tbody>
            {nodes.map((n) => (
              <tr key={n.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td className="mono" style={{ padding: '7px 12px', color: 'var(--text-muted)' }}>
                  {n.id}
                </td>
                <td style={{ padding: '7px 12px', fontWeight: 600 }}>{n.nodeType}</td>
                <td className="mono" style={{ padding: '7px 12px', color: 'var(--text-secondary)' }}>
                  {n.relationName ?? '—'}
                  {n.indexName ? ` (${n.indexName})` : ''}
                </td>
                <td className="mono tabular-nums" style={{ padding: '7px 12px', textAlign: 'right' }}>
                  {formatCount(n.planRows)}
                </td>
                <td className="mono tabular-nums" style={{ padding: '7px 12px', textAlign: 'right' }}>
                  {formatCount(n.actualRows)}
                </td>
                <td className="mono tabular-nums" style={{ padding: '7px 12px', textAlign: 'right' }}>
                  {formatCount(n.actualLoops)}
                </td>
                <td className="mono tabular-nums" style={{ padding: '7px 12px', textAlign: 'right' }}>
                  {formatMs(n.actualTotalTimeMs)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
