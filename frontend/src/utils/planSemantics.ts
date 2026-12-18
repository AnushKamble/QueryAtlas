import type { MatchConfidence, NodeMatchPair, PlanInsight, PlanNode } from '../types/planscope';

export type OperatorFamily = 'scan' | 'join' | 'sort_agg' | 'other';

export function getOperatorFamily(nodeType: string): OperatorFamily {
  const t = nodeType.toLowerCase();
  if (t.includes('scan')) return 'scan';
  if (t.includes('join') || t.includes('nested loop')) return 'join';
  if (t.includes('sort') || t.includes('aggregate') || t.includes('limit') || t.includes('group')) {
    return 'sort_agg';
  }
  return 'other';
}

export function flattenPlanTree(root: PlanNode): PlanNode[] {
  const result: PlanNode[] = [];
  function walk(node: PlanNode) {
    result.push(node);
    for (const child of node.children) {
      walk(child);
    }
  }
  walk(root);
  return result;
}

export function findPlanNodeById(root: PlanNode, id: string): PlanNode | null {
  if (root.id === id) return root;
  for (const child of root.children) {
    const found = findPlanNodeById(child, id);
    if (found) return found;
  }
  return null;
}

export function getAncestorAndDescendantIds(
  root: PlanNode,
  selectedId: string | null,
): { ancestors: Set<string>; descendants: Set<string> } {
  const ancestors = new Set<string>();
  const descendants = new Set<string>();
  if (!selectedId) return { ancestors, descendants };

  // Ancestors from path id (e.g. root/0/1 -> root, root/0)
  const parts = selectedId.split('/');
  for (let i = 1; i < parts.length; i++) {
    ancestors.add(parts.slice(0, i).join('/'));
  }

  // Descendants from selected node
  const selected = findPlanNodeById(root, selectedId);
  if (selected) {
    const walk = (n: PlanNode) => {
      for (const c of n.children) {
        descendants.add(c.id);
        walk(c);
      }
    };
    walk(selected);
  }

  return { ancestors, descendants };
}

export interface EstimateDiscrepancy {
  ratio: number | null;
  direction: 'overestimated' | 'underestimated' | 'aligned' | 'unavailable';
  label: string;
  formula: string;
}

/**
 * Computes estimate vs actual row discrepancy using PostgreSQL per-loop semantics.
 * Never coerces missing fields to zero.
 */
export function computeEstimateDiscrepancy(node: PlanNode): EstimateDiscrepancy {
  if (node.planRows === undefined || node.actualRows === undefined) {
    return {
      ratio: null,
      direction: 'unavailable',
      label: 'Not provided',
      formula: 'Requires both Plan Rows and Actual Rows from EXPLAIN ANALYZE.',
    };
  }

  const est = node.planRows;
  const act = node.actualRows;

  if (est === 0 && act === 0) {
    return {
      ratio: 1,
      direction: 'aligned',
      label: '1.0× (both 0)',
      formula: 'Actual Rows (0) == Plan Rows (0)',
    };
  }

  if (est === 0 && act > 0) {
    return {
      ratio: act,
      direction: 'underestimated',
      label: `>${act.toLocaleString()}× actual (est. 0)`,
      formula: 'Actual Rows / max(Plan Rows, 1)',
    };
  }

  if (act === 0 && est > 0) {
    return {
      ratio: est,
      direction: 'overestimated',
      label: `${est.toLocaleString()}× over-estimated (actual 0)`,
      formula: 'Plan Rows / max(Actual Rows, 1)',
    };
  }

  if (act >= est) {
    const ratio = act / est;
    return {
      ratio,
      direction: ratio >= 4 ? 'underestimated' : 'aligned',
      label: `${ratio.toFixed(ratio >= 10 ? 0 : 1)}× actual vs estimate`,
      formula: `Actual Rows (${act.toLocaleString()}) / Plan Rows (${est.toLocaleString()})`,
    };
  } else {
    const ratio = est / act;
    return {
      ratio,
      direction: ratio >= 4 ? 'overestimated' : 'aligned',
      label: `${ratio.toFixed(ratio >= 10 ? 0 : 1)}× estimate vs actual`,
      formula: `Plan Rows (${est.toLocaleString()}) / Actual Rows (${act.toLocaleString()})`,
    };
  }
}

export function deriveNodeInsights(node: PlanNode, allNodes: PlanNode[]): PlanInsight[] {
  const insights: PlanInsight[] = [];

  const disc = computeEstimateDiscrepancy(node);
  if (disc.ratio !== null && disc.ratio >= 4 && disc.direction !== 'aligned') {
    insights.push({
      kind: 'estimate_mismatch',
      severity: 'caution',
      label: `Estimate differs (${disc.label})`,
      explanation:
        'Estimated rows differ substantially from observed rows per loop. This can influence join strategies or scan choices.',
      evidenceFormula: disc.formula,
    });
  }

  if (node.actualLoops !== undefined && node.actualLoops > 1) {
    insights.push({
      kind: 'multiple_loops',
      severity: 'info',
      label: `Executed ${node.actualLoops.toLocaleString()} loops`,
      explanation:
        'This node executed multiple loops. Actual Rows and Actual Total Time are reported per loop by PostgreSQL.',
      evidenceFormula: `Actual Loops = ${node.actualLoops}`,
    });
  }

  if ((node.tempReadBlocks ?? 0) > 0 || (node.tempWrittenBlocks ?? 0) > 0) {
    insights.push({
      kind: 'temp_blocks',
      severity: 'caution',
      label: 'Temporary blocks used',
      explanation:
        'Temporary block I/O occurred (for example, a sort or hash spilling beyond work_mem).',
      evidenceFormula: `Temp Read = ${node.tempReadBlocks ?? 0}, Temp Written = ${node.tempWrittenBlocks ?? 0}`,
    });
  }

  if (node.sharedReadBlocks !== undefined && node.sharedReadBlocks > 0) {
    insights.push({
      kind: 'shared_reads',
      severity: 'info',
      label: `${node.sharedReadBlocks.toLocaleString()} shared blocks read`,
      explanation:
        'Shared blocks were read from storage/OS cache rather than PostgreSQL shared buffers. Parent nodes may include child buffer counts.',
      evidenceFormula: `Shared Read Blocks = ${node.sharedReadBlocks}`,
    });
  }

  // Highest observed total time among nodes that report actualTotalTimeMs
  const timedNodes = allNodes.filter((n) => typeof n.actualTotalTimeMs === 'number');
  if (timedNodes.length > 1 && typeof node.actualTotalTimeMs === 'number') {
    const maxTime = Math.max(...timedNodes.map((n) => n.actualTotalTimeMs ?? 0));
    if (maxTime > 0 && node.actualTotalTimeMs === maxTime) {
      insights.push({
        kind: 'highest_observed_time',
        severity: 'info',
        label: 'Highest observed node time',
        explanation:
          'This node has the highest reported Actual Total Time in the tree. Note that parent node times are inclusive of child nodes.',
        evidenceFormula: `Actual Total Time = ${node.actualTotalTimeMs.toFixed(2)} ms`,
      });
    }
  }

  return insights;
}

/**
 * Heuristic structural matching between two plan trees for Compare view.
 * Labels uncertain matches rather than forcing false precision.
 */
export function matchPlanNodes(leftRoot: PlanNode, rightRoot: PlanNode): NodeMatchPair[] {
  const leftNodes = flattenPlanTree(leftRoot);
  const rightNodes = flattenPlanTree(rightRoot);
  const rightById = new Map(rightNodes.map((n) => [n.id, n]));
  const matchedRightIds = new Set<string>();
  const pairs: NodeMatchPair[] = [];

  for (const left of leftNodes) {
    const exactPathRight = rightById.get(left.id);
    if (exactPathRight && !matchedRightIds.has(exactPathRight.id)) {
      const sameType = exactPathRight.nodeType === left.nodeType;
      const sameRelation = (exactPathRight.relationName ?? '') === (left.relationName ?? '');

      if (sameType && sameRelation) {
        matchedRightIds.add(exactPathRight.id);
        pairs.push({
          leftNodeId: left.id,
          rightNodeId: exactPathRight.id,
          confidence: 'high',
          reason: 'Matched by structural path, operator type, and relation',
          status: 'matched',
        });
        continue;
      }

      if (sameRelation && left.relationName) {
        matchedRightIds.add(exactPathRight.id);
        pairs.push({
          leftNodeId: left.id,
          rightNodeId: exactPathRight.id,
          confidence: 'tentative',
          reason: `Same path and relation (${left.relationName}), operator changed from ${left.nodeType} to ${exactPathRight.nodeType}`,
          status: 'changed',
        });
        continue;
      }
    }

    // Fallback: look for same relation + scan/join family at a different path
    const candidate = rightNodes.find(
      (r) =>
        !matchedRightIds.has(r.id) &&
        left.relationName &&
        r.relationName === left.relationName &&
        getOperatorFamily(r.nodeType) === getOperatorFamily(left.nodeType),
    );

    if (candidate) {
      matchedRightIds.add(candidate.id);
      const confidence: MatchConfidence = candidate.nodeType === left.nodeType ? 'tentative' : 'tentative';
      pairs.push({
        leftNodeId: left.id,
        rightNodeId: candidate.id,
        confidence,
        reason: `Tentative match on relation "${left.relationName}" at different tree position (${left.id} vs ${candidate.id})`,
        status: candidate.nodeType === left.nodeType ? 'matched' : 'changed',
      });
    } else {
      pairs.push({
        leftNodeId: left.id,
        rightNodeId: null,
        confidence: 'none',
        reason: 'No confident counterpart found in right plan',
        status: 'removed',
      });
    }
  }

  for (const right of rightNodes) {
    if (!matchedRightIds.has(right.id)) {
      pairs.push({
        leftNodeId: null,
        rightNodeId: right.id,
        confidence: 'none',
        reason: 'Node appears only in right plan',
        status: 'added',
      });
    }
  }

  return pairs;
}

export function formatMs(val?: number | null): string {
  if (val === undefined || val === null) return 'Not provided';
  if (val < 1) return `${val.toFixed(3)} ms`;
  if (val < 100) return `${val.toFixed(2)} ms`;
  return `${val.toFixed(1)} ms`;
}

export function formatCount(val?: number | null): string {
  if (val === undefined || val === null) return 'Not provided';
  return val.toLocaleString();
}

export function formatCost(val?: number | null): string {
  if (val === undefined || val === null) return 'Not provided';
  return `${val.toLocaleString(undefined, { maximumFractionDigits: 2 })} cost units`;
}
