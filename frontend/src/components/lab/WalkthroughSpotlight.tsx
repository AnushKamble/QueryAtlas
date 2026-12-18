import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Play, X } from 'lucide-react';
import type { DatasetScale, PlanNode, RunResponse } from '../../types/planscope';
import { flattenPlanTree, formatCount, formatMs } from '../../utils/planSemantics';

interface WalkthroughStep {
  title: string;
  question: string;
  preferredOperators: string[];
  /** Which UI region to spotlight: 'node' spotlights the matched plan node (fallback: plan panel), 'config' spotlights top config bar, 'summary' spotlights bottom summary strip, 'inspector' spotlights right inspector */
  spotlightTarget: 'node' | 'config' | 'summary' | 'inspector';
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
      spotlightTarget: 'node',
      guidance:
        'Look at the highlighted scan node on orders. Without a composite index, PostgreSQL reads pages sequentially and filters rows.',
      fallbackNote: 'PostgreSQL chose an alternative scan operator here based on table size and statistics.',
    },
    {
      title: 'Step 2 · Check Sorting & Filtering Work',
      question: 'Where does ORDER BY o.created_at DESC happen?',
      preferredOperators: ['Sort', 'Limit'],
      spotlightTarget: 'node',
      guidance:
        'Because rows from a Seq Scan are not ordered by created_at, PostgreSQL inserts a Sort node (top-N heapsort) before LIMIT 25.',
      fallbackNote: 'No explicit Sort node is present — the child stream already satisfied the requested order.',
    },
    {
      title: 'Step 3 · Enable Composite Index & Rerun',
      question: 'What changes when (customer_id, created_at DESC) is indexed?',
      preferredOperators: ['Index Scan'],
      spotlightTarget: 'config',
      guidance:
        'Use the highlighted configuration bar (or click Apply Composite Index & Run below) to rerun at 100K and see if Sort disappears.',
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
      spotlightTarget: 'summary',
      guidance:
        'Look at the highlighted summary strip. A single EXPLAIN ANALYZE run reflects current buffer cache and local load — use Compare for side-by-side diffs.',
      fallbackNote: 'Review top-level Planning Time and Execution Time in the summary strip.',
    },
  ],
  'product-category-selectivity': [
    {
      title: 'Step 1 · Baseline Sequential Scan',
      question: 'How does PostgreSQL scan products without a category index?',
      preferredOperators: ['Seq Scan'],
      spotlightTarget: 'node',
      guidance:
        'With no index on category_id, PostgreSQL scans products sequentially and discards non-matching rows (Rows Removed by Filter).',
      fallbackNote: 'Inspect the highlighted scan node to see rows kept vs removed.',
    },
    {
      title: 'Step 2 · Test Narrow (~2%) Selectivity with Index',
      question: 'How does the planner react when ~2% of rows match?',
      preferredOperators: ['Bitmap Heap Scan', 'Bitmap Index Scan', 'Index Scan'],
      spotlightTarget: 'config',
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
      spotlightTarget: 'config',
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
      spotlightTarget: 'node',
      guidance:
        'Without an index on order_items(order_id), PostgreSQL typically builds a Hash table on the smaller input and probes with the larger table.',
      fallbackNote: 'Inspect the highlighted join node to see which strategy PostgreSQL selected.',
    },
    {
      title: 'Step 2 · Enable Filter & FK Indexes',
      question: 'How do loops and per-loop rows appear with a Nested Loop?',
      preferredOperators: ['Nested Loop', 'Index Scan'],
      spotlightTarget: 'config',
      guidance:
        'Apply the Filter + FK indexes and run for refunded orders (~5%). Look for Actual Loops > 1 on the inner scan.',
      fallbackNote: 'Check Actual Loops on child nodes to see whether repeated inner probes occurred.',
      actionLabel: 'Apply FK Indexes & Run',
      targetProfile: 'join_fk_indexes',
      targetScale: 'large',
      targetParameters: { order_status: 'refunded' },
    },
  ],
};

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface WalkthroughSpotlightProps {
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

export function WalkthroughSpotlight({
  scenarioId,
  currentRun,
  running,
  onSelectNode,
  onRunWithConfig,
  onExit,
}: WalkthroughSpotlightProps) {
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

  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);

  const measureTarget = useCallback(() => {
    let el: HTMLElement | null = null;
    if (step.spotlightTarget === 'config') {
      el = document.querySelector('.lab-config-bar');
    } else if (step.spotlightTarget === 'summary') {
      el = document.querySelector('[data-testid="run-summary-strip"]');
    } else if (step.spotlightTarget === 'inspector') {
      el = document.querySelector('.lab-right-inspector');
    } else if (matchedNode) {
      el =
        document.querySelector(`[data-testid="plan-node-${matchedNode.id}"]`) ??
        document.querySelector('.lab-plan-panel');
    } else {
      el = document.querySelector('.lab-plan-panel');
    }

    if (!el) {
      setTargetRect(null);
      return;
    }

    // If spotlighting a plan node inside React Flow, ensure it's within the visible plan panel bounds
    let rect = el.getBoundingClientRect();
    if (step.spotlightTarget === 'node') {
      const panel = document.querySelector('.lab-plan-panel');
      if (panel) {
        const panelRect = panel.getBoundingClientRect();
        const isOutsidePanel =
          rect.bottom > panelRect.bottom + 20 ||
          rect.top < panelRect.top - 20 ||
          rect.right > panelRect.right + 20 ||
          rect.left < panelRect.left - 20;
        if (isOutsidePanel) {
          rect = panelRect;
        }
      }
    }

    const pad = 6;
    setTargetRect({
      top: Math.max(0, rect.top - pad),
      left: Math.max(0, rect.left - pad),
      width: Math.min(window.innerWidth, rect.width + pad * 2),
      height: Math.min(window.innerHeight, rect.height + pad * 2),
    });
  }, [step.spotlightTarget, matchedNode]);

  useLayoutEffect(() => {
    const raf = requestAnimationFrame(measureTarget);
    const timer = setTimeout(measureTarget, 220);
    window.addEventListener('resize', measureTarget);
    window.addEventListener('scroll', measureTarget, true);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
    };
  }, [measureTarget, safeIdx, currentRun, running]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onExit]);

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

  // Position the tutorial popover neatly near the spotlight without clipping
  const popoverStyle = useMemo<React.CSSProperties>(() => {
    const cardWidth = Math.min(400, window.innerWidth - 24);
    if (!targetRect) {
      return {
        position: 'fixed',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        width: cardWidth,
      };
    }

    const spaceRight = window.innerWidth - (targetRect.left + targetRect.width);
    const spaceLeft = targetRect.left;
    const spaceBelow = window.innerHeight - (targetRect.top + targetRect.height);
    const spaceAbove = targetRect.top;
    const clampedLeft = Math.max(12, Math.min(targetRect.left, window.innerWidth - cardWidth - 12));

    // For tall panels (like the whole plan canvas), place beside it so the entire highlighted region remains visible
    if (targetRect.height > window.innerHeight * 0.45) {
      if (spaceRight >= cardWidth + 24) {
        return {
          position: 'fixed',
          top: Math.max(70, targetRect.top + 16),
          left: targetRect.left + targetRect.width + 14,
          width: cardWidth,
        };
      }
      if (spaceLeft >= cardWidth + 24) {
        return {
          position: 'fixed',
          top: Math.max(70, targetRect.top + 16),
          left: targetRect.left - cardWidth - 14,
          width: cardWidth,
        };
      }
    }

    if (spaceBelow >= 230) {
      return {
        position: 'fixed',
        top: targetRect.top + targetRect.height + 12,
        left: clampedLeft,
        width: cardWidth,
      };
    }
    if (spaceAbove >= 230) {
      return {
        position: 'fixed',
        bottom: window.innerHeight - targetRect.top + 12,
        left: clampedLeft,
        width: cardWidth,
      };
    }
    if (spaceRight >= cardWidth + 24) {
      return {
        position: 'fixed',
        top: Math.max(16, targetRect.top),
        left: targetRect.left + targetRect.width + 14,
        width: cardWidth,
      };
    }
    return {
      position: 'fixed',
      bottom: 16,
      right: 16,
      width: cardWidth,
    };
  }, [targetRect]);

  const shadowColor = 'rgba(5, 8, 18, 0.74)';

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Guided plan walkthrough spotlight"
      style={{ position: 'fixed', inset: 0, zIndex: 70, pointerEvents: 'none' }}
    >
      {/* 4-strip shadowed backdrop around the spotlight cutout so ONLY the highlighted region stays bright & clickable */}
      {targetRect ? (
        <>
          <div
            onClick={onExit}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              height: targetRect.top,
              background: shadowColor,
              pointerEvents: 'auto',
              transition: 'all 180ms ease',
            }}
          />
          <div
            onClick={onExit}
            style={{
              position: 'fixed',
              top: targetRect.top + targetRect.height,
              left: 0,
              right: 0,
              bottom: 0,
              background: shadowColor,
              pointerEvents: 'auto',
              transition: 'all 180ms ease',
            }}
          />
          <div
            onClick={onExit}
            style={{
              position: 'fixed',
              top: targetRect.top,
              left: 0,
              width: targetRect.left,
              height: targetRect.height,
              background: shadowColor,
              pointerEvents: 'auto',
              transition: 'all 180ms ease',
            }}
          />
          <div
            onClick={onExit}
            style={{
              position: 'fixed',
              top: targetRect.top,
              left: targetRect.left + targetRect.width,
              right: 0,
              height: targetRect.height,
              background: shadowColor,
              pointerEvents: 'auto',
              transition: 'all 180ms ease',
            }}
          />
          {/* Crisp spotlight ring */}
          <div
            aria-hidden="true"
            style={{
              position: 'fixed',
              top: targetRect.top,
              left: targetRect.left,
              width: targetRect.width,
              height: targetRect.height,
              borderRadius: 10,
              border: '2px solid var(--accent-primary)',
              boxShadow: '0 0 0 4px var(--accent-primary-dim)',
              animation: 'spotlightGlow 2s ease-in-out infinite',
              pointerEvents: 'none',
              transition: 'all 180ms ease',
            }}
          />
        </>
      ) : (
        <div
          onClick={onExit}
          style={{
            position: 'fixed',
            inset: 0,
            background: shadowColor,
            pointerEvents: 'auto',
          }}
        />
      )}

      {/* Floating Tutorial Step Card */}
      <div
        className="surface-card animate-in"
        style={{
          ...popoverStyle,
          pointerEvents: 'auto',
          padding: '14px 16px',
          borderColor: 'var(--accent-primary)',
          background: 'var(--bg-surface)',
          boxShadow: 'var(--shadow-md)',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          zIndex: 72,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
            <BookOpen size={15} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
            <strong style={{ fontSize: 'var(--text-sm)' }}>{step.title}</strong>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <span className="badge mono" style={{ fontSize: 10.5 }}>
              {safeIdx + 1} / {steps.length}
            </span>
            <button type="button" className="btn btn-ghost btn-icon" onClick={onExit} aria-label="Exit walkthrough">
              <X size={14} />
            </button>
          </div>
        </div>

        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-primary)', fontWeight: 600 }}>
          {step.question}
        </div>

        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
          {expectedWasFound ? step.guidance : `${step.guidance} Note: ${step.fallbackNote}`}
        </div>

        {matchedNode && (
          <div
            style={{
              padding: '7px 10px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-elevated)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
              fontSize: 'var(--text-xs)',
            }}
          >
            <div>
              <span className="badge badge-accent">{matchedNode.nodeType}</span>
              <span className="mono tabular-nums" style={{ marginLeft: 8, color: 'var(--text-secondary)', fontSize: 11 }}>
                {formatCount(matchedNode.actualRows)} rows · {formatCount(matchedNode.actualLoops)} loops ·{' '}
                {formatMs(matchedNode.actualTotalTimeMs)}
              </span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onSelectNode(matchedNode.id)}
            >
              Inspect
            </button>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', paddingTop: 2 }}>
          <div style={{ display: 'flex', gap: 6 }}>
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
          </div>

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
    </div>
  );
}
