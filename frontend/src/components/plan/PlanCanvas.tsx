import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type NodeTypes,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  ArrowDownUp,
  ArrowLeftRight,
  Expand,
  HelpCircle,
  ListTree,
  Map as MapIcon,
  Minimize2,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type { PlanNode } from '../../types/planscope';
import { flattenPlanTree, formatCount, formatMs, getAncestorAndDescendantIds } from '../../utils/planSemantics';
import { buildPlanFlowGraph, type HighlightMode, type LayoutDirection } from './planLayout';
import { PlanOperatorNode } from './PlanOperatorNode';

const nodeTypes: NodeTypes = {
  planOperator: PlanOperatorNode,
};

interface PlanCanvasProps {
  root: PlanNode;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string | null) => void;
  height?: number | string;
  compactToolbar?: boolean;
  onViewportChange?: (viewport: { x: number; y: number; zoom: number }) => void;
  externalViewport?: { x: number; y: number; zoom: number } | null;
}

function PlanCanvasInner({
  root,
  selectedNodeId,
  onSelectNode,
  height = '100%',
  compactToolbar = false,
  onViewportChange,
  externalViewport,
}: PlanCanvasProps) {
  const { fitView, setViewport } = useReactFlow();
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [direction, setDirection] = useState<LayoutDirection>('TB');
  const [highlightMode, setHighlightMode] = useState<HighlightMode>('selected_path');
  const [searchQuery, setSearchQuery] = useState('');
  const [showMinimap, setShowMinimap] = useState(false);
  const [showLegend, setShowLegend] = useState(false);
  const [showOutline, setShowOutline] = useState(false);

  const allNodes = useMemo(() => flattenPlanTree(root), [root]);

  const handleToggleCollapse = useCallback((nodeId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  }, []);

  const { ancestors, descendants } = useMemo(
    () => getAncestorAndDescendantIds(root, selectedNodeId),
    [root, selectedNodeId],
  );

  const { nodes, edges } = useMemo(
    () =>
      buildPlanFlowGraph({
        root,
        collapsedIds,
        selectedNodeId,
        ancestorIds: ancestors,
        descendantIds: descendants,
        highlightMode,
        searchQuery,
        direction,
        onToggleCollapse: handleToggleCollapse,
      }),
    [
      root,
      collapsedIds,
      selectedNodeId,
      ancestors,
      descendants,
      highlightMode,
      searchQuery,
      direction,
      handleToggleCollapse,
    ],
  );

  // Reset collapsed state and fit view when root plan changes
  useEffect(() => {
    setCollapsedIds(new Set());
    const timer = setTimeout(() => {
      fitView({ nodes: [root, ...root.children].map(({ id }) => ({ id })), padding: 0.12, minZoom: 0.72, maxZoom: 0.9, duration: 0 });
    }, 40);
    return () => clearTimeout(timer);
  }, [root, fitView]);

  // Fit view when direction or collapse changes
  useEffect(() => {
    const timer = setTimeout(() => {
      fitView({ nodes: [root, ...root.children].map(({ id }) => ({ id })), padding: 0.12, minZoom: 0.72, maxZoom: 0.9, duration: 0 });
    }, 40);
    return () => clearTimeout(timer);
  }, [root, direction, collapsedIds, fitView]);

  // Sync external viewport if provided (Compare View)
  useEffect(() => {
    if (externalViewport) {
      setViewport(externalViewport, { duration: 0 });
    }
  }, [externalViewport, setViewport]);

  // Keyboard shortcuts: F to fit, Esc to clear selection
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        fitView({ padding: 0.22, duration: 0 });
      } else if (e.key === 'Escape' && selectedNodeId) {
        onSelectNode(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fitView, onSelectNode, selectedNodeId]);

  const handleExpandAll = () => setCollapsedIds(new Set());
  const handleCollapseChildren = () => {
    const parentIds = allNodes.filter((n) => n.children.length > 0 && n.id !== 'root').map((n) => n.id);
    setCollapsedIds(new Set(parentIds));
  };

  return (
    <div className="atlas-canvas" style={{ display: 'flex', flexDirection: 'column', height, width: '100%', position: 'relative' }}>
      {/* Toolbar */}
      <div className="atlas-canvas-toolbar"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
          padding: '8px 10px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-elevated)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <Search
              size={13}
              style={{ position: 'absolute', left: 8, color: 'var(--text-muted)', pointerEvents: 'none' }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search node or table..."
              aria-label="Search plan nodes"
              style={{
                padding: '4px 26px 4px 26px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-default)',
                background: 'var(--bg-input)',
                fontSize: 'var(--text-xs)',
                width: compactToolbar ? 140 : 176,
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear node search"
                style={{
                  position: 'absolute',
                  right: 5,
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--text-muted)',
                  display: 'flex',
                }}
              >
                <X size={12} />
              </button>
            )}
          </div>

          <select
            value={highlightMode}
            onChange={(e) => setHighlightMode(e.target.value as HighlightMode)}
            aria-label="Highlight mode"
            style={{
              padding: '4px 8px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-default)',
              background: 'var(--bg-input)',
              fontSize: 'var(--text-xs)',
            }}
          >
            <option value="selected_path">View: Structure</option>
            <option value="estimate_mismatch">View: Estimate accuracy</option>
            <option value="loops">View: Repeated operations</option>
            <option value="shared_reads">View: Buffer activity</option>
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setDirection((d) => (d === 'TB' ? 'LR' : 'TB'))}
            title="Toggle tree layout direction"
          >
            {direction === 'TB' ? <ArrowDownUp size={13} /> : <ArrowLeftRight size={13} />}
            <span>{direction === 'TB' ? 'Top-down' : 'Left-right'}</span>
          </button>

          <button
            type="button"
            className="btn btn-sm"
            onClick={collapsedIds.size > 0 ? handleExpandAll : handleCollapseChildren}
            title={collapsedIds.size > 0 ? 'Expand all subtrees' : 'Collapse inner subtrees'}
          >
            {collapsedIds.size > 0 ? <Expand size={13} /> : <Minimize2 size={13} />}
            <span>{collapsedIds.size > 0 ? 'Expand all' : 'Collapse'}</span>
          </button>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => fitView({ padding: 0.22, duration: 0 })}
            title="Fit plan to canvas (F)"
          >
            <RotateCcw size={13} />
            <span>Fit</span>
          </button>

          {selectedNodeId && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onSelectNode(null)}
              title="Clear selection (Esc)"
            >
              <X size={13} />
              <span>Clear</span>
            </button>
          )}

          <button
            type="button"
            className={`btn btn-sm ${showOutline ? 'badge-accent' : ''}`}
            onClick={() => setShowOutline((v) => !v)}
            title="Toggle accessible keyboard node outline"
            aria-pressed={showOutline}
          >
            <ListTree size={13} />
            <span>Outline</span>
          </button>

          {!compactToolbar && (
            <button
              type="button"
              className={`btn btn-sm ${showMinimap ? 'badge-accent' : ''}`}
              onClick={() => setShowMinimap((v) => !v)}
              title="Toggle minimap"
              aria-pressed={showMinimap}
            >
              <MapIcon size={13} />
            </button>
          )}

          <button
            type="button"
            className={`btn btn-sm ${showLegend ? 'badge-accent' : ''}`}
            onClick={() => setShowLegend((v) => !v)}
            title="Legend & how to read this plan"
            aria-pressed={showLegend}
          >
            <HelpCircle size={13} />
            <span>Legend</span>
          </button>
        </div>
      </div>

      {/* Legend popover bar */}
      {showLegend && (
        <div
          style={{
            padding: '10px 14px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 16,
            fontSize: 'var(--text-xs)',
          }}
        >
          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Operator families:</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--op-scan)' }} />
            Scan (Seq, Index, Bitmap)
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--op-join)' }} />
            Join (Nested Loop, Hash Join)
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--op-sort)' }} />
            Sort / Aggregate / Limit
          </span>
          <span style={{ color: 'var(--text-secondary)' }}>
            Tip: Parent node times include child execution time. Click any node to inspect details.
          </span>
        </div>
      )}

      {/* Main Canvas or Accessible Outline */}
      <div style={{ flex: 1, minHeight: 280, position: 'relative', background: 'var(--bg-canvas)' }}>
        {showOutline ? (
          <div
            role="tree"
            aria-label="Execution plan outline"
            style={{ height: '100%', overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 6 }}
          >
            {allNodes.map((n) => {
              const depth = n.id.split('/').length - 1;
              const isSel = n.id === selectedNodeId;
              return (
                <button
                  key={n.id}
                  type="button"
                  role="treeitem"
                  aria-selected={isSel}
                  onClick={() => onSelectNode(n.id)}
                  style={{
                    marginLeft: depth * 20,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-md)',
                    border: `1px solid ${isSel ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                    background: isSel ? 'var(--accent-primary-dim)' : 'var(--bg-surface)',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div>
                    <span style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{n.nodeType}</span>
                    {n.relationName && (
                      <span className="mono" style={{ marginLeft: 8, fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                        on {n.relationName}
                      </span>
                    )}
                    {n.indexName && (
                      <span className="mono" style={{ marginLeft: 6, fontSize: 'var(--text-xs)', color: 'var(--accent-secondary)' }}>
                        using {n.indexName}
                      </span>
                    )}
                  </div>
                  <div className="tabular-nums" style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                    {formatCount(n.actualRows)} rows · {formatCount(n.actualLoops)} loops · {formatMs(n.actualTotalTimeMs)}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodeClick={(_, node) => onSelectNode(node.id)}
            onPaneClick={() => onSelectNode(null)}
            onMoveEnd={(_, viewport) => onViewportChange?.(viewport)}
            fitView
            fitViewOptions={{ padding: 0.22 }}
            minZoom={0.25}
            maxZoom={1.75}
            proOptions={{ hideAttribution: true }}
          >
            <Background color="var(--border-subtle)" gap={18} size={1} />
            <Controls showInteractive={false} />
            {showMinimap && (
              <MiniMap
                pannable
                zoomable
                nodeColor={() => 'var(--accent-primary)'}
                maskColor="rgba(11, 14, 20, 0.68)"
              />
            )}
          </ReactFlow>
        )}
      </div>
    </div>
  );
}

export function PlanCanvas(props: PlanCanvasProps) {
  return (
    <ReactFlowProvider>
      <PlanCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
