import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Crosshair,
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
  onHighlightNode?: (nodeId: string) => void;
}

export function NodeInspector({ node, allNodes, onClose, onHighlightNode }: NodeInspectorProps) {
  const [rawOpen, setRawOpen] = useState(false);

  if (!node) {
    return (
      <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div
          style={{
            padding: '24px 16px',
            borderRadius: 'var(--radius-lg)',
            border: '1px dashed var(--border-default)',
            background: 'var(--bg-surface)',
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
            Click any operator card in the plan tree or outline to inspect what it does, observed evidence, rows &amp;
            loops, buffers, and raw PostgreSQL fields.
          </div>
        </div>

        <div className="surface-card" style={{ padding: 12, fontSize: 'var(--text-xs)', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Operator Families
          </div>
          <div>
            <strong style={{ color: 'var(--op-scan)' }}>Scans</strong> — Read rows from tables or indexes (Seq Scan can be appropriate for broad filters).
          </div>
          <div>
            <strong style={{ color: 'var(--op-join)' }}>Joins</strong> — Combine two input streams (Nested Loop, Hash Join, Merge Join).
          </div>
          <div>
            <strong style={{ color: 'var(--op-sort)' }}>Sort / Aggregate / Limit</strong> — Order, group, or bound rows.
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
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontSize: 'var(--text-md)', fontWeight: 700 }}>{node.nodeType}</h3>
            <span className="badge mono" style={{ fontSize: 10 }}>
              {node.id}
            </span>
          </div>
          {(node.relationName || node.indexName) && (
            <div
              className="mono"
              title={`${node.schema ? `${node.schema}.` : ''}${node.relationName ?? ''}${node.indexName ? ` · ${node.indexName}` : ''}`}
              style={{
                fontSize: 'var(--text-xs)',
                color: 'var(--text-secondary)',
                marginTop: 4,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {node.schema ? `${node.schema}.` : ''}
              {node.relationName ?? ''}
              {node.alias ? ` (${node.alias})` : ''}
              {node.indexName ? ` · ${node.indexName}` : ''}
            </div>
          )}
        </div>
        {onClose && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Close
          </button>
        )}
      </div>

      {/* 1. What it does */}
      <div className="surface-card" style={{ padding: 12, fontSize: 'var(--text-xs)', lineHeight: 1.55 }}>
        <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--accent-primary)', textTransform: 'uppercase', marginBottom: 6 }}>
          What it does
        </div>
        <div style={{ color: 'var(--text-primary)', marginBottom: 6 }}>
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
            <span>Open operator guide</span>
          </Link>
        )}
      </div>

      {/* 2. Observed evidence */}
      <div className="surface-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--accent-secondary)', textTransform: 'uppercase' }}>
          Observed evidence
        </div>
        {insights.length === 0 ? (
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
            No notable estimate discrepancies, multi-loop multipliers, or temp block spills observed on this node.
          </div>
        ) : (
          insights.map((ins) => (
            <div
              key={ins.kind}
              style={{
                padding: '8px 10px',
                borderRadius: 'var(--radius-md)',
                background: ins.severity === 'caution' ? 'var(--status-caution-dim)' : 'var(--accent-secondary-dim)',
                border: `1px solid ${
                  ins.severity === 'caution' ? 'rgba(232, 181, 104, 0.35)' : 'rgba(56, 201, 232, 0.28)'
                }`,
                fontSize: 'var(--text-xs)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, color: 'var(--text-primary)' }}>
                  {ins.severity === 'caution' ? (
                    <AlertTriangle size={13} style={{ color: 'var(--status-caution)' }} />
                  ) : (
                    <Info size={13} style={{ color: 'var(--accent-secondary)' }} />
                  )}
                  <span>{ins.label}</span>
                </div>
                {onHighlightNode && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '2px 6px', fontSize: 10.5 }}
                    onClick={() => onHighlightNode(node.id)}
                  >
                    <Crosshair size={11} />
                    <span>Highlight</span>
                  </button>
                )}
              </div>
              <div style={{ color: 'var(--text-secondary)', marginTop: 3 }}>{ins.explanation}</div>
              {ins.evidenceFormula && (
                <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 4 }}>
                  Source: {ins.evidenceFormula}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* 3. Rows & loops */}
      <div className="surface-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Rows &amp; loops
          </span>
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
                  width: node.planRows !== undefined ? `${estVal === 0 ? 0 : Math.max(4, (estVal / maxBar) * 100)}%` : '0%',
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
                  width: node.actualRows !== undefined ? `${actVal === 0 ? 0 : Math.max(4, (actVal / maxBar) * 100)}%` : '0%',
                  height: '100%',
                  background: 'var(--accent-primary)',
                }}
              />
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '8px 12px',
            fontSize: 'var(--text-xs)',
            paddingTop: 6,
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <MetricCell label="Actual Loops" value={formatCount(node.actualLoops)} />
          <MetricCell label="Actual Total Time" value={formatMs(node.actualTotalTimeMs)} />
          <MetricCell label="Actual Startup Time" value={formatMs(node.actualStartupTimeMs)} />
          <MetricCell label="Rows Removed by Filter" value={formatCount(node.rowsRemovedByFilter)} />
          <MetricCell label="Startup Cost" value={formatCost(node.startupCost)} />
          <MetricCell label="Total Cost" value={formatCost(node.totalCost)} />
        </div>
        <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
          Actual rows and times are per loop; parent Actual Total Time includes child nodes.
        </div>
      </div>

      {/* 4. Buffers */}
      <div className="surface-card" style={{ padding: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 8 }}>
          <Layers size={13} />
          <span>Buffers (8kB blocks)</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 12px', fontSize: 'var(--text-xs)' }}>
          <MetricCell label="Shared Hit Blocks" value={formatCount(node.sharedHitBlocks)} />
          <MetricCell label="Shared Read Blocks" value={formatCount(node.sharedReadBlocks)} />
          <MetricCell label="Temp Read Blocks" value={formatCount(node.tempReadBlocks)} />
          <MetricCell label="Temp Written Blocks" value={formatCount(node.tempWrittenBlocks)} />
        </div>
        <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 8 }}>
          Shared hits came from PG shared buffers; shared reads came from OS cache/storage. Parent nodes include child counts.
        </div>
      </div>

      {/* 5. Raw fields */}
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
          <span>Raw fields (PostgreSQL JSON)</span>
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
