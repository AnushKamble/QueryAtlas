import { describe, expect, it } from 'vitest';
import type { PlanNode } from '../../types/planscope';
import {
  computeEstimateDiscrepancy,
  formatCost,
  formatCount,
  formatMs,
  getAncestorAndDescendantIds,
  matchPlanNodes,
} from '../planSemantics';

function sampleNode(overrides: Partial<PlanNode> = {}): PlanNode {
  return {
    id: 'root',
    parentId: null,
    childIndex: 0,
    nodeType: 'Seq Scan',
    children: [],
    rawFields: {},
    ...overrides,
  };
}

describe('planSemantics', () => {
  it('computes estimate discrepancy and keeps missing fields unavailable', () => {
    const missing = sampleNode({ planRows: undefined, actualRows: 100 });
    expect(computeEstimateDiscrepancy(missing).direction).toBe('unavailable');
    expect(computeEstimateDiscrepancy(missing).label).toBe('Not provided');

    const under = sampleNode({ planRows: 100, actualRows: 850 });
    expect(computeEstimateDiscrepancy(under).direction).toBe('underestimated');
    expect(computeEstimateDiscrepancy(under).ratio).toBeCloseTo(8.5, 1);

    const over = sampleNode({ planRows: 1000, actualRows: 100 });
    expect(computeEstimateDiscrepancy(over).direction).toBe('overestimated');
    expect(computeEstimateDiscrepancy(over).ratio).toBeCloseTo(10, 1);
  });

  it('formats missing metrics as Not provided and cost with cost units', () => {
    expect(formatMs(undefined)).toBe('Not provided');
    expect(formatCount(null)).toBe('Not provided');
    expect(formatCost(undefined)).toBe('Not provided');
    expect(formatCost(125.4)).toContain('cost units');
    expect(formatCost(125.4)).not.toContain('ms');
  });

  it('computes ancestors and descendants accurately', () => {
    const leaf = sampleNode({ id: 'root/0/1', parentId: 'root/0', childIndex: 1, nodeType: 'Seq Scan' });
    const mid = sampleNode({
      id: 'root/0',
      parentId: 'root',
      childIndex: 0,
      nodeType: 'Sort',
      children: [leaf],
    });
    const root = sampleNode({ id: 'root', nodeType: 'Limit', children: [mid] });

    const { ancestors, descendants } = getAncestorAndDescendantIds(root, 'root/0');
    expect(ancestors.has('root')).toBe(true);
    expect(descendants.has('root/0/1')).toBe(true);
  });

  it('matches plan nodes with confidence levels', () => {
    const left = sampleNode({
      id: 'root',
      nodeType: 'Limit',
      children: [
        sampleNode({ id: 'root/0', parentId: 'root', nodeType: 'Sort', children: [
          sampleNode({ id: 'root/0/0', parentId: 'root/0', nodeType: 'Seq Scan', relationName: 'orders' }),
        ] }),
      ],
    });
    const right = sampleNode({
      id: 'root',
      nodeType: 'Limit',
      children: [
        sampleNode({ id: 'root/0', parentId: 'root', nodeType: 'Index Scan', relationName: 'orders' }),
      ],
    });

    const matches = matchPlanNodes(left, right);
    const rootMatch = matches.find((m) => m.leftNodeId === 'root');
    expect(rootMatch?.confidence).toBe('high');
    const scanMatch = matches.find((m) => m.leftNodeId === 'root/0/0');
    expect(scanMatch?.rightNodeId).toBe('root/0');
    expect(scanMatch?.confidence).toBe('tentative');
  });
});
