import { useMemo, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Play, X } from 'lucide-react';
import type { DatasetScale, PlanNode, RunResponse } from '../../types/planscope';
import { flattenPlanTree, formatCount, formatMs } from '../../utils/planSemantics';

interface WalkthroughStep {
  title: string;
  question: string;
  preferredOperators: string[];
  guidance: string;
  fallbackNote: string;
  actionLabel?: string;
  targetProfile?: string;
  targetScale?: DatasetScale;
  targetParameters?: Record<string, string>;
}

const SCENARIO_WALKTHROUGHS: Record<string, WalkthroughStep[]> = {
  'customer-orders-by-date': [
    {
      title: 'Step 1 · Inspect the Baseline Access Path',
      question: 'How does PostgreSQL find orders for one customer without a secondary index?',
      preferredOperators: ['Seq Scan', 'Index Scan', 'Index Only Scan'],
      guidance:
        'Look at the scan on orders. Without a composite index, PostgreSQL reads all pages of orders and filters rows sequentially.',
      fallbackNote: 'PostgreSQL chose an alternative scan operator here based on table size and statistics.',
    },
    {
      title: 'Step 2 · Check Sorting & Filtering Work',
      question: 'Where does ORDER BY o.created_at DESC happen?',
      preferredOperators: ['Sort', 'Limit'],
      guidance:
        'Because rows from a Seq Scan are not ordered by created_at, PostgreSQL inserts a Sort node (top-N heapsort) before LIMIT 25.',
      fallbackNote: 'No explicit Sort node is present — the child stream already satisfied the requested order.',
    },
    {
      title: 'Step 3 · Enable Composite Index & Rerun',
      question: 'What changes when (customer_id, created_at DESC) is indexed?',
      preferredOperators: ['Index Scan'],
      guidance:
        'Enable the composite index profile and rerun the same 100K scenario. Observe whether the explicit Sort node disappears.',
      fallbackNote:
        'If the table is small (1K rows), PostgreSQL may still choose Seq Scan because sequential reads cost less than index traversal.',
      actionLabel: 'Apply Composite Index & Run',
      targetProfile: 'customer_date_index',
      targetScale: 'large',
    },
    {
      title: 'Step 4 · Interpret Observed Timings Honestly',
      question: 'What does a single timing measurement tell us?',
      preferredOperators: ['Limit'],
      guidance:
        'A single EXPLAIN ANALYZE execution reflects current buffer cache and local load. Use Compare or repeated runs before drawing general conclusions.',
      fallbackNote: 'Review top-level Planning Time and Execution Time in the summary strip.',
    },
  ],
  'product-category-selectivity': [
    {
      title: 'Step 1 · Baseline Sequential Scan',
      question: 'How does PostgreSQL scan products without a category index?',
      preferredOperators: ['Seq Scan'],
      guidance:
        'With no index on category_id, PostgreSQL scans products sequentially and discards non-matching rows (Rows Removed by Filter).',
      fallbackNote: 'Inspect the primary scan node to see rows kept vs removed.',
    },
    {
      title: 'Step 2 · Test Narrow (~2%) Selectivity with Index',
      question: 'How does the planner react when ~2% of rows match?',
      preferredOperators: ['Bitmap Heap Scan', 'Bitmap Index Scan', 'Index Scan'],
      guidance:
        'Enable products(category_id) with the Narrow preset and run. PostgreSQL often uses a Bitmap Index Scan + Bitmap Heap Scan.',
      fallbackNote: 'Observed operator depends on current statistics and table scale.',
      actionLabel: 'Run Narrow + Category Index',
      targetProfile: 'category_index',
      targetScale: 'large',
      targetParameters: { selectivity_preset: 'narrow' },
    },
    {
      title: 'Step 3 · Test Broad (~45%) Selectivity with Index',
      question: 'Does PostgreSQL still use the index when ~45% of rows match?',
      preferredOperators: ['Seq Scan', 'Bitmap Heap Scan'],
      guidance:
        'Switch to Broad (~45%) with the same index enabled. Sequential I/O can be cheaper than fetching nearly half the heap via an index.',
      fallbackNote: 'Compare Actual Rows and Shared Hit/Read Blocks against the narrow run.',
      actionLabel: 'Run Broad + Category Index',
      targetProfile: 'category_index',
      targetScale: 'large',
      targetParameters: { selectivity_preset: 'broad' },
    },
  ],
  'order-summary-join': [
    {
      title: 'Step 1 · Inspect Baseline Join Strategy',
      question: 'How does PostgreSQL join orders and order_items without FK indexes?',
      preferredOperators: ['Hash Join', 'Hash'],
      guidance:
        'Without an index on order_items(order_id), PostgreSQL typically builds a Hash table on the smaller input and probes with the larger table.',
      fallbackNote: 'Inspect the join node to see which strategy PostgreSQL selected.',
    },
    {
      title: 'Step 2 · Enable Filter & FK Indexes',
      question: 'How do loops and per-loop rows appear with a Nested Loop?',
      preferredOperators: ['Nested Loop', 'Index Scan'],
      guidance:
        'Apply the Filter + FK indexes and run for refunded orders (~5%). Look for Actual Loops > 1 on the inner scan — Actual Rows is reported per loop.',
      fallbackNote: 'Check Actual Loops on child nodes to see whether repeated inner probes occurred.',
      actionLabel: 'Apply FK Indexes & Run',
      targetProfile: 'join_fk_indexes',
      targetScale: 'large',
      targetParameters: { order_status: 'refunded' },
    },
  ],
};

interface GuidedWalkthroughBarProps {
  scenarioId: string;
  currentRun: RunResponse | null;
  running: boolean;
  onSelectNode: (nodeId: string) => void;
  onRunWithConfig: (cfg: {
    scale?: DatasetScale;
    indexProfile?: string;
    parameters?: Record<string, string>;
  }) => void;
  onExit: () => void;
}

export function GuidedWalkthroughBar({
  scenarioId,
  currentRun,
  running,
  onSelectNode,
  onRunWithConfig,
  onExit,
}: GuidedWalkthroughBarProps) {
  const steps = SCENARIO_WALKTHROUGHS[scenarioId] ?? SCENARIO_WALKTHROUGHS['customer-orders-by-date'];
  const [stepIdx, setStepIdx] = useState(0);
  const safeIdx = Math.min(stepIdx, steps.length - 1);
  const step = steps[safeIdx];

  const matchedNode: PlanNode | null = useMemo(() => {
    if (!currentRun) return null;
    const all = flattenPlanTree(currentRun.plan.root);
    for (const op of step.preferredOperators) {
      const found = all.find((n) => n.nodeType === op);
      if (found) return found;
    }
    return currentRun.plan.root;
  }, [currentRun, step.preferredOperators]);

  const expectedWasFound =
    matchedNode !== null && step.preferredOperators.includes(matchedNode.nodeType);

  const handleGoStep = (nextIdx: number) => {
    setStepIdx(nextIdx);
    if (currentRun) {
      const nextStep = steps[nextIdx];
      const all = flattenPlanTree(currentRun.plan.root);
      const found =
        nextStep.preferredOperators.map((op) => all.find((n) => n.nodeType === op)).find(Boolean) ??
        currentRun.plan.root;
      onSelectNode(found.id);
    }
  };

  return (
    <div
      className="surface-card animate-in"
      role="region"
      aria-label="Guided plan walkthrough"
      style={{
        padding: '12px 16px',
        borderColor: 'var(--accent-primary-border)',
        background: 'var(--bg-surface)',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        flexShrink: 0,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <BookOpen size={15} style={{ color: 'var(--accent-primary)' }} />
          <strong style={{ fontSize: 'var(--text-sm)' }}>{step.title}</strong>
          <span className="badge mono" style={{ fontSize: 10.5 }}>
            {safeIdx + 1} / {steps.length}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="btn btn-sm"
            disabled={safeIdx === 0}
            onClick={() => handleGoStep(safeIdx - 1)}
          >
            <ChevronLeft size={13} />
            <span>Previous</span>
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={safeIdx === steps.length - 1}
            onClick={() => handleGoStep(safeIdx + 1)}
          >
            <span>Next</span>
            <ChevronRight size={13} />
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onExit}>
            <X size={13} />
            <span>Exit</span>
          </button>
        </div>
      </div>

      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-primary)', fontWeight: 500 }}>
        {step.question}
      </div>

      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
        {expectedWasFound ? step.guidance : `${step.guidance} Note: ${step.fallbackNote}`}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        {matchedNode ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--text-xs)' }}>
            <span className="badge badge-accent">
              Observed: {matchedNode.nodeType} ({matchedNode.id})
            </span>
            <span className="mono tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              {formatCount(matchedNode.actualRows)} rows · {formatCount(matchedNode.actualLoops)} loops ·{' '}
              {formatMs(matchedNode.actualTotalTimeMs)}
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onSelectNode(matchedNode.id)}
            >
              Focus node
            </button>
          </div>
        ) : (
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
            Run the scenario to observe live node evidence for this step.
          </span>
        )}

        {step.actionLabel && (
          <button
            type="button"
            className="btn btn-sm btn-primary"
            disabled={running}
            onClick={() =>
              onRunWithConfig({
                scale: step.targetScale,
                indexProfile: step.targetProfile,
                parameters: step.targetParameters,
              })
            }
          >
            <Play size={12} />
            <span>{step.actionLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
}
