import type { Edge, Node } from '@xyflow/react';
import type { PlanInsight, PlanNode } from '../../types/planscope';
import { computeEstimateDiscrepancy, deriveNodeInsights, flattenPlanTree } from '../../utils/planSemantics';

export type LayoutDirection = 'TB' | 'LR';
export type HighlightMode = 'selected_path' | 'estimate_mismatch' | 'loops' | 'shared_reads';

export interface PlanFlowNodeData extends Record<string, unknown> {
  planNode: PlanNode;
  rootTotalTimeMs: number | null;
  insights: PlanInsight[];
  isSelected: boolean;
  isHighlighted: boolean;
  isDimmed: boolean;
  isSearchMatch: boolean;
  isCollapsed: boolean;
  hasChildren: boolean;
  direction: LayoutDirection;
  onToggleCollapse: (nodeId: string) => void;
}

const NODE_WIDTH = 268;
const NODE_HEIGHT = 128;
const H_GAP = 48;
const V_GAP = 72;

interface LayoutTreeItem {
  planNode: PlanNode;
  children: LayoutTreeItem[];
  subtreeSpan: number;
  x: number;
  y: number;
}

function buildVisibleTree(node: PlanNode, collapsedIds: Set<string>): LayoutTreeItem {
  const isCollapsed = collapsedIds.has(node.id);
  const children = isCollapsed ? [] : node.children.map((c) => buildVisibleTree(c, collapsedIds));
  return {
    planNode: node,
    children,
    subtreeSpan: 0,
    x: 0,
    y: 0,
  };
}

function computeSpans(item: LayoutTreeItem, direction: LayoutDirection): number {
  const unit = direction === 'TB' ? NODE_WIDTH + H_GAP : NODE_HEIGHT + V_GAP;
  if (item.children.length === 0) {
    item.subtreeSpan = unit;
    return unit;
  }
  const sum = item.children.reduce((acc, c) => acc + computeSpans(c, direction), 0);
  item.subtreeSpan = Math.max(unit, sum);
  return item.subtreeSpan;
}

function assignCoords(
  item: LayoutTreeItem,
  depth: number,
  offsetStart: number,
  direction: LayoutDirection,
) {
  const unit = direction === 'TB' ? NODE_WIDTH + H_GAP : NODE_HEIGHT + V_GAP;
  const depthStep = direction === 'TB' ? NODE_HEIGHT + V_GAP : NODE_WIDTH + H_GAP + 24;

  const centerOffset = offsetStart + item.subtreeSpan / 2 - unit / 2;

  if (direction === 'TB') {
    item.x = centerOffset;
    item.y = depth * depthStep;
  } else {
    item.x = depth * depthStep;
    item.y = centerOffset;
  }

  let cursor = offsetStart;
  for (const child of item.children) {
    assignCoords(child, depth + 1, cursor, direction);
    cursor += child.subtreeSpan;
  }
}

export function buildPlanFlowGraph(options: {
  root: PlanNode;
  collapsedIds: Set<string>;
  selectedNodeId: string | null;
  ancestorIds: Set<string>;
  descendantIds: Set<string>;
  highlightMode: HighlightMode;
  searchQuery: string;
  direction: LayoutDirection;
  onToggleCollapse: (nodeId: string) => void;
}): { nodes: Node<PlanFlowNodeData>[]; edges: Edge[] } {
  const allNodes = flattenPlanTree(options.root);
  const visibleTree = buildVisibleTree(options.root, options.collapsedIds);
  computeSpans(visibleTree, options.direction);
  assignCoords(visibleTree, 0, 0, options.direction);

  const q = options.searchQuery.trim().toLowerCase();
  const hasSearch = q.length > 0;

  const nodes: Node<PlanFlowNodeData>[] = [];
  const edges: Edge[] = [];

  const rootTotalTimeMs =
    typeof options.root.actualTotalTimeMs === 'number' && options.root.actualTotalTimeMs > 0
      ? options.root.actualTotalTimeMs
      : null;

  function walk(item: LayoutTreeItem) {
    const pn = item.planNode;
    const insights = deriveNodeInsights(pn, allNodes);
    const isSelected = pn.id === options.selectedNodeId;
    const onSelectedPath =
      isSelected || options.ancestorIds.has(pn.id) || options.descendantIds.has(pn.id);

    const disc = computeEstimateDiscrepancy(pn);
    const matchesHighlightMode =
      options.highlightMode === 'selected_path'
        ? onSelectedPath
        : options.highlightMode === 'estimate_mismatch'
          ? disc.ratio !== null && disc.ratio >= 4 && disc.direction !== 'aligned'
          : options.highlightMode === 'loops'
            ? (pn.actualLoops ?? 1) > 1
            : (pn.sharedReadBlocks ?? 0) > 0;

    const searchText = `${pn.nodeType} ${pn.relationName ?? ''} ${pn.indexName ?? ''} ${pn.alias ?? ''}`.toLowerCase();
    const isSearchMatch = hasSearch && searchText.includes(q);

    const hasMetricForMode =
      options.highlightMode === 'selected_path'
        ? true
        : options.highlightMode === 'estimate_mismatch'
          ? pn.planRows !== undefined && pn.actualRows !== undefined
          : options.highlightMode === 'loops'
            ? pn.actualLoops !== undefined
            : pn.sharedReadBlocks !== undefined || pn.sharedHitBlocks !== undefined;

    const anyDimContext =
      (options.highlightMode === 'selected_path' && options.selectedNodeId !== null && !onSelectedPath) ||
      (options.highlightMode !== 'selected_path' && hasMetricForMode && !matchesHighlightMode) ||
      (hasSearch && !isSearchMatch);

    nodes.push({
      id: pn.id,
      type: 'planOperator',
      position: { x: item.x, y: item.y },
      data: {
        planNode: pn,
        rootTotalTimeMs,
        insights,
        isSelected,
        isHighlighted: matchesHighlightMode,
        isDimmed: anyDimContext,
        isSearchMatch,
        isCollapsed: options.collapsedIds.has(pn.id),
        hasChildren: pn.children.length > 0,
        direction: options.direction,
        onToggleCollapse: options.onToggleCollapse,
      },
      draggable: false,
      selectable: true,
    });

    for (const child of item.children) {
      const childOnPath =
        options.selectedNodeId !== null &&
        (onSelectedPath &&
          (child.planNode.id === options.selectedNodeId ||
            options.ancestorIds.has(child.planNode.id) ||
            options.descendantIds.has(child.planNode.id)));

      edges.push({
        id: `${pn.id}->${child.planNode.id}`,
        source: pn.id,
        target: child.planNode.id,
        type: 'smoothstep',
        animated: Boolean(childOnPath),
        style: {
          stroke: childOnPath ? 'var(--accent-primary)' : 'var(--border-strong)',
          strokeWidth: childOnPath ? 2.4 : 1.5,
          opacity: options.selectedNodeId && !childOnPath ? 0.32 : 0.92,
        },
      });
      walk(child);
    }
  }

  walk(visibleTree);
  return { nodes, edges };
}
