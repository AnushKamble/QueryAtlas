import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import {
  AlertCircle,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  Cpu,
  Database,
  GitMerge,
  Repeat,
} from 'lucide-react';
import { formatCount, formatMs, getOperatorFamily } from '../../utils/planSemantics';
import type { PlanFlowNodeData } from './planLayout';
import './PlanOperatorNode.css';

export const PlanOperatorNode = memo(function PlanOperatorNode({ data }: NodeProps) {
  const nodeData = data as PlanFlowNodeData;
  const {
    planNode,
    rootTotalTimeMs,
    insights,
    isSelected,
    isHighlighted,
    isDimmed,
    isSearchMatch,
    isCollapsed,
    hasChildren,
    direction,
  } = nodeData;

  const family = getOperatorFamily(planNode.nodeType);
  const subtitleParts: string[] = [];
  if (planNode.relationName) subtitleParts.push(planNode.relationName);
  if (planNode.indexName) subtitleParts.push(planNode.indexName);
  const subtitle = subtitleParts.join(' · ');

  const targetPos = direction === 'TB' ? Position.Top : Position.Left;
  const sourcePos = direction === 'TB' ? Position.Bottom : Position.Right;

  const topInsights = insights.slice(0, 2);

  const timeSharePct =
    rootTotalTimeMs && typeof planNode.actualTotalTimeMs === 'number'
      ? Math.min(100, Math.max(2, (planNode.actualTotalTimeMs / rootTotalTimeMs) * 100))
      : 0;

  const FamilyIcon =
    family === 'scan'
      ? Database
      : family === 'join'
        ? GitMerge
        : family === 'sort_agg'
          ? ArrowUpDown
          : Cpu;

  return (
    <div
      className={[
        'plan-node',
        isSelected ? 'selected' : '',
        isHighlighted ? 'highlighted' : '',
        isDimmed ? 'dimmed' : '',
        isSearchMatch ? 'search-match' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-family={family}
      data-testid={`plan-node-${planNode.id}`}
    >
      <Handle type="target" position={targetPos} style={{ opacity: 0, pointerEvents: 'none' }} />

      <div className="plan-node-top-strip">
        <div className="plan-node-title-row">
          <span className="plan-node-family-icon" aria-hidden="true">
            <FamilyIcon size={12} />
          </span>
          <div className="plan-node-title" title={planNode.nodeType}>
            {planNode.nodeType}
          </div>
        </div>

        {hasChildren && (
          <button
            type="button"
            className="plan-node-collapse-btn"
            onClick={(e) => {
              e.stopPropagation();
              nodeData.onToggleCollapse(planNode.id);
            }}
            aria-label={isCollapsed ? `Expand ${planNode.nodeType}` : `Collapse ${planNode.nodeType}`}
            title={isCollapsed ? 'Expand subtree' : 'Collapse subtree'}
          >
            {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
          </button>
        )}
      </div>

      <div className="plan-node-body">
        {subtitle && (
          <div className="plan-node-subtitle" title={subtitle}>
            {subtitle}
          </div>
        )}

        <div className="plan-node-metrics">
          <div>
            <div className="plan-node-metric-label">Rows</div>
            <div className="plan-node-metric-val">
              {planNode.actualRows !== undefined ? formatCount(planNode.actualRows) : '—'}
            </div>
          </div>
          <div>
            <div className="plan-node-metric-label">Loops</div>
            <div className="plan-node-metric-val">
              {planNode.actualLoops !== undefined ? formatCount(planNode.actualLoops) : '—'}
            </div>
          </div>
          <div>
            <div className="plan-node-metric-label">Time</div>
            <div className="plan-node-metric-val">
              {planNode.actualTotalTimeMs !== undefined ? formatMs(planNode.actualTotalTimeMs) : '—'}
            </div>
          </div>
        </div>

        {topInsights.length > 0 && (
          <div className="plan-node-chips">
            {topInsights.map((ins) => (
              <span key={ins.kind} className={`plan-node-chip ${ins.severity}`}>
                {ins.kind === 'multiple_loops' ? <Repeat size={10} /> : <AlertCircle size={10} />}
                <span>
                  {ins.kind === 'estimate_mismatch'
                    ? 'Est. diff'
                    : ins.kind === 'multiple_loops'
                      ? `${planNode.actualLoops}× loops`
                      : ins.kind === 'highest_observed_time'
                        ? 'Top time'
                        : ins.kind === 'shared_reads'
                          ? 'Disk/OS read'
                          : 'Temp I/O'}
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      {timeSharePct > 0 && (
        <div
          className="plan-node-timebar-track"
          title={`Reported inclusive time: ${timeSharePct.toFixed(0)}% of root node time`}
        >
          <div className="plan-node-timebar-fill" style={{ width: `${timeSharePct}%` }} />
        </div>
      )}

      <Handle type="source" position={sourcePos} style={{ opacity: 0, pointerEvents: 'none' }} />
    </div>
  );
});
