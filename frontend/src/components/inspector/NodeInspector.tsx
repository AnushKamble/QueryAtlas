import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Info,
  Layers,
  MousePointerClick,
} from 'lucide-react';
import { findOperatorGuide } from '../../fixtures/learningContent';
import type { PlanNode } from '../../types/planscope';
import {
  computeEstimateDiscrepancy,
  deriveNodeInsights,
  formatCost,
  formatCount,
  formatMs,
} from '../../utils/planSemantics';

interface NodeInspectorProps {
  node: PlanNode | null;
  allNodes: PlanNode[];
  onClose?: () => void;
}

export function NodeInspector({ node, allNodes, onClose }: NodeInspectorProps) {
  const [rawOpen, setRawOpen] = useState(false);

  if (!node) {
    return (
      <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div
          style={{
            padding: '24px 16px',
            borderRadius: 'var(--radius-lg)',
            border: '1px dashed var(--border-default)',
            background: 'var(--bg-elevated)',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <MousePointerClick size={22} style={{ color: 'var(--accent-primary)' }} />
          <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
            Select a plan node to inspect its operation.
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
            Click any operator card in the plan tree or outline to view row estimates, actual timings, buffers, and raw
            PostgreSQL fields.
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Operator Families
          </div>
          <div className="surface-card" style={{ padding: 10, fontSize: 'var(--text-xs)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div>
              <strong style={{ color: 'var(--op-scan)' }}>Scans</strong> — Read rows from tables or indexes (Seq Scan, Index Scan, Bitmap Heap Scan).
            </div>
            <div>
              <strong style={{ color: 'var(--op-join)' }}>Joins</strong> — Combine two input streams (Nested Loop, Hash Join, Merge Join).
            </div>
            <div>
              <strong style={{ color: 'var(--op-sort)' }}>Sort &amp; Aggregate</strong> — Order, group, or bound rows (Sort, Aggregate, Limit).
            </div>
          </div>
        </div>
      </div>
    );
  }

  const guide = findOperatorGuide(node.nodeType);
  const insights = deriveNodeInsights(node, allNodes);
  const discrepancy = computeEstimateDiscrepancy(node);

  const estVal = node.planRows ?? 0;
  const actVal = node.actualRows ?? 0;
  const maxBar = Math.max(estVal, actVal, 1);

  return (
    <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h3 style={{ margin: 0, fontSize: 'var(--text-md)', fontWeight: 700 }}>{node.nodeType}</h3>
            <span className="badge mono" style={{ fontSize: 10 }}>
              {node.id}
            </span>
          </div>
          {(node.relationName || node.indexName) && (
            <div className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', marginTop: 4 }}>
              {node.schema ? `${node.schema}.` : ''}
              {node.relationName ?? ''}
              {node.alias ? ` (${node.alias})` : ''}
              {node.indexName ? ` · index: ${node.indexName}` : ''}
            </div>
          )}
        </div>
        {onClose && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Close
          </button>
        )}
      </div>

      {/* Plain-language explanation */}
      <div
        style={{
          padding: 12,
          borderRadius: 'var(--radius-md)',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-subtle)',
          fontSize: 'var(--text-xs)',
          color: 'var(--text-secondary)',
          lineHeight: 1.55,
        }}
      >
        <div style={{ color: 'var(--text-primary)', fontWeight: 500, marginBottom: 6 }}>
          {guide?.shortSummary ?? `PostgreSQL ${node.nodeType} operator.`}
        </div>
        {guide && (
          <Link
            to={`/learn/operators/${guide.slug}`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              color: 'var(--accent-primary)',
              fontWeight: 500,
            }}
          >
            <BookOpen size={12} />
            <span>View operator guide</span>
          </Link>
        )}
      </div>

      {/* Transparent insights */}
      {insights.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Observed Signals
          </div>
          {insights.map((ins) => (
            <div
              key={ins.kind}
              style={{
                padding: '8px 10px',
                borderRadius: 'var(--radius-md)',
                background: ins.severity === 'caution' ? 'var(--status-caution-dim)' : 'var(--accent-secondary-dim)',
                border: `1px solid ${
                  ins.severity === 'caution' ? 'rgba(233, 181, 102, 0.35)' : 'rgba(88, 199, 217, 0.28)'
                }`,
                fontSize: 'var(--text-xs)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, color: 'var(--text-primary)' }}>
                {ins.severity === 'caution' ? (
                  <AlertTriangle size={13} style={{ color: 'var(--status-caution)' }} />
                ) : (
                  <Info size={13} style={{ color: 'var(--accent-secondary)' }} />
                )}
                <span>{ins.label}</span>
              </div>
              <div style={{ color: 'var(--text-secondary)', marginTop: 3 }}>{ins.explanation}</div>
              {ins.evidenceFormula && (
                <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                  {ins.evidenceFormula}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Estimate vs Actual bar */}
      <div className="surface-card" style={{ padding: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Estimated vs. Actual Rows (per loop)</span>
          <span
            className={`badge ${discrepancy.ratio !== null && discrepancy.ratio >= 4 ? 'badge-caution' : ''}`}
            title={discrepancy.formula}
          >
            {discrepancy.label}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 'var(--text-xs)' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
              <span style={{ color: 'var(--text-secondary)' }}>Estimated (Plan Rows)</span>
              <span className="mono tabular-nums">{formatCount(node.planRows)}</span>
            </div>
            <div style={{ height: 6, borderRadius: 3, background: 'var(--bg-elevated)', overflow: 'hidden' }}>
              <div
                style={{
                  width: node.planRows !== undefined ? `${Math.max(3, (estVal / maxBar) * 100)}%` : '0%',
                  height: '100%',
                  background: 'var(--text-muted)',
                }}
              />
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
              <span style={{ color: 'var(--text-secondary)' }}>Actual Rows (per loop)</span>
              <span className="mono tabular-nums">{formatCount(node.actualRows)}</span>
            </div>
            <div style={{ height: 6, borderRadius: 3, background: 'var(--bg-elevated)', overflow: 'hidden' }}>
              <div
                style={{
                  width: node.actualRows !== undefined ? `${Math.max(3, (actVal / maxBar) * 100)}%` : '0%',
                  height: '100%',
                  background: 'var(--accent-primary)',
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* NodeMetricGrid */}
      <div className="surface-card" style={{ padding: 12 }}>
        <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, marginBottom: 8 }}>Execution &amp; Planner Metrics</div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '8px 12px',
            fontSize: 'var(--text-xs)',
          }}
        >
          <MetricCell label="Actual Loops" value={formatCount(node.actualLoops)} />
          <MetricCell label="Actual Total Time" value={formatMs(node.actualTotalTimeMs)} />
          <MetricCell label="Actual Startup Time" value={formatMs(node.actualStartupTimeMs)} />
          <MetricCell label="Rows Removed by Filter" value={formatCount(node.rowsRemovedByFilter)} />
          <MetricCell label="Startup Cost" value={formatCost(node.startupCost)} />
          <MetricCell label="Total Cost" value={formatCost(node.totalCost)} />
        </div>
      </div>

      {/* Buffer Summary */}
      <div className="surface-card" style={{ padding: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 'var(--text-xs)', fontWeight: 600, marginBottom: 8 }}>
          <Layers size={13} />
          <span>Buffer Activity (8kB blocks)</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 12px', fontSize: 'var(--text-xs)' }}>
          <MetricCell label="Shared Hit Blocks" value={formatCount(node.sharedHitBlocks)} />
          <MetricCell label="Shared Read Blocks" value={formatCount(node.sharedReadBlocks)} />
          <MetricCell label="Temp Read Blocks" value={formatCount(node.tempReadBlocks)} />
          <MetricCell label="Temp Written Blocks" value={formatCount(node.tempWrittenBlocks)} />
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8 }}>
          Note: Parent buffer counts include child activity in PostgreSQL EXPLAIN.
        </div>
      </div>

      {/* Raw node fields */}
      <div className="surface-card" style={{ overflow: 'hidden' }}>
        <button
          type="button"
          onClick={() => setRawOpen((v) => !v)}
          aria-expanded={rawOpen}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '10px 12px',
            background: 'var(--bg-elevated)',
            border: 'none',
            cursor: 'pointer',
            fontSize: 'var(--text-xs)',
            fontWeight: 600,
          }}
        >
          <span>Raw PostgreSQL Node Fields</span>
          {rawOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>
        {rawOpen && (
          <pre
            className="mono"
            style={{
              margin: 0,
              padding: 12,
              fontSize: 11,
              color: 'var(--text-secondary)',
              overflowX: 'auto',
              maxHeight: 240,
              background: 'var(--bg-input)',
            }}
          >
            {JSON.stringify(node.rawFields, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}

function MetricCell({ label, value }: { label: string; value: string }) {
  const isMissing = value === 'Not provided';
  return (
    <div>
      <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>{label}</div>
      <div
        className="mono tabular-nums"
        style={{
          fontWeight: isMissing ? 400 : 600,
          color: isMissing ? 'var(--text-muted)' : 'var(--text-primary)',
          marginTop: 1,
        }}
      >
        {value}
      </div>
    </div>
  );
}
