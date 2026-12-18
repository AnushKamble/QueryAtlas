import { describe, expect, it } from 'vitest';
import { buildFixturePlanForConfig } from '../../../fixtures/plans';
import { buildPlanFlowGraph } from '../planLayout';

describe('buildPlanFlowGraph', () => {
  it('converts normalized PlanNode tree into React Flow nodes and edges', () => {
    const { root } = buildFixturePlanForConfig({
      scenarioId: 'customer-orders-by-date',
      scale: 'large',
      indexProfile: 'baseline',
      parameters: { customer_cohort: 'selective', date_window: 'recent_30d' },
    });

    const { nodes, edges } = buildPlanFlowGraph({
      root,
      collapsedIds: new Set(),
      selectedNodeId: null,
      ancestorIds: new Set(),
      descendantIds: new Set(),
      highlightMode: 'selected_path',
      searchQuery: '',
      direction: 'TB',
      onToggleCollapse: () => {},
    });

    expect(nodes.length).toBe(5);
    expect(edges.length).toBe(4);
    expect(nodes[0].id).toBe('root');
  });

  it('hides descendants when collapsed without mutating underlying PlanNode', () => {
    const { root } = buildFixturePlanForConfig({
      scenarioId: 'customer-orders-by-date',
      scale: 'large',
      indexProfile: 'baseline',
      parameters: { customer_cohort: 'selective', date_window: 'recent_30d' },
    });

    const originalChildrenCount = root.children[0].children.length;

    const { nodes, edges } = buildPlanFlowGraph({
      root,
      collapsedIds: new Set(['root/0']),
      selectedNodeId: null,
      ancestorIds: new Set(),
      descendantIds: new Set(),
      highlightMode: 'selected_path',
      searchQuery: '',
      direction: 'TB',
      onToggleCollapse: () => {},
    });

    expect(nodes.length).toBe(2); // root and root/0 only
    expect(edges.length).toBe(1);
    expect(root.children[0].children.length).toBe(originalChildrenCount);
  });
});
