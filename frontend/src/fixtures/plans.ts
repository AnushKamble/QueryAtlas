import type { DatasetScale, PlanNode, RunResponse } from '../types/planscope';

function makeNode(partial: Omit<PlanNode, 'children' | 'rawFields'> & { children?: PlanNode[]; rawFields?: Record<string, unknown> }): PlanNode {
  const children = partial.children ?? [];
  const rawFields: Record<string, unknown> = partial.rawFields ?? {
    'Node Type': partial.nodeType,
    ...(partial.relationName ? { 'Relation Name': partial.relationName } : {}),
    ...(partial.schema ? { Schema: partial.schema } : {}),
    ...(partial.alias ? { Alias: partial.alias } : {}),
    ...(partial.indexName ? { 'Index Name': partial.indexName } : {}),
    ...(partial.joinType ? { 'Join Type': partial.joinType } : {}),
    ...(partial.scanDirection ? { 'Scan Direction': partial.scanDirection } : {}),
    ...(partial.startupCost !== undefined ? { 'Startup Cost': partial.startupCost } : {}),
    ...(partial.totalCost !== undefined ? { 'Total Cost': partial.totalCost } : {}),
    ...(partial.planRows !== undefined ? { 'Plan Rows': partial.planRows } : {}),
    ...(partial.planWidth !== undefined ? { 'Plan Width': partial.planWidth } : {}),
    ...(partial.actualStartupTimeMs !== undefined ? { 'Actual Startup Time': partial.actualStartupTimeMs } : {}),
    ...(partial.actualTotalTimeMs !== undefined ? { 'Actual Total Time': partial.actualTotalTimeMs } : {}),
    ...(partial.actualRows !== undefined ? { 'Actual Rows': partial.actualRows } : {}),
    ...(partial.actualLoops !== undefined ? { 'Actual Loops': partial.actualLoops } : {}),
    ...(partial.sharedHitBlocks !== undefined ? { 'Shared Hit Blocks': partial.sharedHitBlocks } : {}),
    ...(partial.sharedReadBlocks !== undefined ? { 'Shared Read Blocks': partial.sharedReadBlocks } : {}),
    ...(partial.tempReadBlocks !== undefined ? { 'Temp Read Blocks': partial.tempReadBlocks } : {}),
    ...(partial.tempWrittenBlocks !== undefined ? { 'Temp Written Blocks': partial.tempWrittenBlocks } : {}),
    ...(partial.rowsRemovedByFilter !== undefined ? { 'Rows Removed by Filter': partial.rowsRemovedByFilter } : {}),
  };

  return {
    ...partial,
    children,
    rawFields,
  };
}

function scaleFactor(scale: DatasetScale): number {
  if (scale === 'small') return 0.01;
  if (scale === 'medium') return 0.1;
  return 1;
}

function countNodes(node: PlanNode): number {
  return 1 + node.children.reduce((acc, c) => acc + countNodes(c), 0);
}

function buildRawExplain(root: PlanNode, planningTimeMs: number, executionTimeMs: number) {
  function toRaw(n: PlanNode): Record<string, unknown> {
    return {
      ...n.rawFields,
      ...(n.children.length > 0 ? { Plans: n.children.map(toRaw) } : {}),
    };
  }
  return [
    {
      Plan: toRaw(root),
      Planning: {
        'Shared Hit Blocks': root.sharedHitBlocks ?? 0,
        'Shared Read Blocks': 0,
      },
      'Planning Time': planningTimeMs,
      Triggers: [],
      'Execution Time': executionTimeMs,
    },
  ];
}

export function buildFixturePlanForConfig(params: {
  scenarioId: string;
  scale: DatasetScale;
  indexProfile: string;
  parameters: Record<string, string>;
}): {
  root: PlanNode;
  planningTimeMs: number;
  executionTimeMs: number;
  sharedHitBlocks: number | null;
  sharedReadBlocks: number | null;
  tempReadBlocks: number | null;
  tempWrittenBlocks: number | null;
  measurementNotes: string[];
  rawExplainJson: unknown;
} {
  const f = scaleFactor(params.scale);
  const { scenarioId, scale, indexProfile, parameters } = params;

  // SCENARIO A: customer-orders-by-date
  if (scenarioId === 'customer-orders-by-date') {
    const isIndexed = indexProfile === 'customer_date_index';
    const isHeavy = parameters.customer_cohort === 'heavy';
    const isBroadWindow = parameters.date_window === 'recent_180d';

    // On small scale (1K orders), PG often chooses Seq Scan even if index exists
    if (!isIndexed || scale === 'small') {
      const totalOrders = Math.round(100000 * f);
      const matchedOrders = isHeavy
        ? Math.max(12, Math.round((isBroadWindow ? 1150 : 420) * f))
        : Math.max(3, Math.round((isBroadWindow ? 38 : 19) * f));
      const estOrders = Math.max(2, Math.round(matchedOrders * (isHeavy ? 0.25 : 0.85)));
      const seqTime = Number((0.18 + 14.4 * f).toFixed(3));
      const sortTime = Number((seqTime + 0.12 + (isHeavy ? 0.8 * f : 0.05)).toFixed(3));
      const joinTime = Number((sortTime + 0.04).toFixed(3));
      const limitTime = Number((joinTime + 0.01).toFixed(3));
      const sharedHit = Math.max(8, Math.round(932 * f));
      const sharedRead = scale === 'large' ? 142 : 0;

      const root = makeNode({
        id: 'root',
        parentId: null,
        childIndex: 0,
        nodeType: 'Limit',
        startupCost: Number((1840.2 * f + 1.2).toFixed(2)),
        totalCost: Number((1840.26 * f + 1.25).toFixed(2)),
        planRows: Math.min(25, estOrders),
        planWidth: 44,
        actualStartupTimeMs: Number((sortTime - 0.02).toFixed(3)),
        actualTotalTimeMs: limitTime,
        actualRows: Math.min(25, matchedOrders),
        actualLoops: 1,
        sharedHitBlocks: sharedHit + 4,
        sharedReadBlocks: sharedRead,
        children: [
          makeNode({
            id: 'root/0',
            parentId: 'root',
            childIndex: 0,
            nodeType: 'Nested Loop',
            joinType: 'Inner',
            startupCost: Number((1840.2 * f + 1.2).toFixed(2)),
            totalCost: Number((1840.31 * f + 1.3).toFixed(2)),
            planRows: estOrders,
            planWidth: 44,
            actualStartupTimeMs: Number((sortTime - 0.02).toFixed(3)),
            actualTotalTimeMs: joinTime,
            actualRows: Math.min(25, matchedOrders),
            actualLoops: 1,
            sharedHitBlocks: sharedHit + 4,
            sharedReadBlocks: sharedRead,
            children: [
              makeNode({
                id: 'root/0/0',
                parentId: 'root/0',
                childIndex: 0,
                nodeType: 'Index Only Scan',
                relationName: 'customers',
                schema: 'lab',
                alias: 'c',
                indexName: 'customers_pkey',
                scanDirection: 'Forward',
                startupCost: 0.28,
                totalCost: 4.3,
                planRows: 1,
                planWidth: 8,
                actualStartupTimeMs: 0.014,
                actualTotalTimeMs: 0.016,
                actualRows: 1,
                actualLoops: 1,
                sharedHitBlocks: 3,
                sharedReadBlocks: 0,
              }),
              makeNode({
                id: 'root/0/1',
                parentId: 'root/0',
                childIndex: 1,
                nodeType: 'Sort',
                startupCost: Number((1835.9 * f + 0.8).toFixed(2)),
                totalCost: Number((1836.0 * f + 0.85).toFixed(2)),
                planRows: estOrders,
                planWidth: 44,
                actualStartupTimeMs: Number((sortTime - 0.04).toFixed(3)),
                actualTotalTimeMs: sortTime,
                actualRows: matchedOrders,
                actualLoops: 1,
                sharedHitBlocks: sharedHit,
                sharedReadBlocks: sharedRead,
                rawFields: {
                  'Node Type': 'Sort',
                  'Sort Key': ['o.created_at DESC'],
                  'Sort Method': 'top-N heapsort',
                  'Sort Space Used': 26,
                  'Sort Space Type': 'Memory',
                  'Startup Cost': Number((1835.9 * f + 0.8).toFixed(2)),
                  'Total Cost': Number((1836.0 * f + 0.85).toFixed(2)),
                  'Plan Rows': estOrders,
                  'Actual Startup Time': Number((sortTime - 0.04).toFixed(3)),
                  'Actual Total Time': sortTime,
                  'Actual Rows': matchedOrders,
                  'Actual Loops': 1,
                  'Shared Hit Blocks': sharedHit,
                  'Shared Read Blocks': sharedRead,
                },
                children: [
                  makeNode({
                    id: 'root/0/1/0',
                    parentId: 'root/0/1',
                    childIndex: 0,
                    nodeType: 'Seq Scan',
                    relationName: 'orders',
                    schema: 'lab',
                    alias: 'o',
                    startupCost: 0.0,
                    totalCost: Number((1830.0 * f + 0.5).toFixed(2)),
                    planRows: estOrders,
                    planWidth: 44,
                    actualStartupTimeMs: 0.025,
                    actualTotalTimeMs: seqTime,
                    actualRows: matchedOrders,
                    actualLoops: 1,
                    sharedHitBlocks: sharedHit,
                    sharedReadBlocks: sharedRead,
                    rowsRemovedByFilter: totalOrders - matchedOrders,
                    rawFields: {
                      'Node Type': 'Seq Scan',
                      'Relation Name': 'orders',
                      Schema: 'lab',
                      Alias: 'o',
                      Filter: '(customer_id = $1 AND created_at >= $2)',
                      'Rows Removed by Filter': totalOrders - matchedOrders,
                      'Startup Cost': 0.0,
                      'Total Cost': Number((1830.0 * f + 0.5).toFixed(2)),
                      'Plan Rows': estOrders,
                      'Actual Startup Time': 0.025,
                      'Actual Total Time': seqTime,
                      'Actual Rows': matchedOrders,
                      'Actual Loops': 1,
                      'Shared Hit Blocks': sharedHit,
                      'Shared Read Blocks': sharedRead,
                    },
                  }),
                ],
              }),
            ],
          }),
        ],
      });

      const notes = [
        'Demo fixture values represent a deterministic example captured from PostgreSQL 16 semantics.',
      ];
      if (isIndexed && scale === 'small') {
        notes.push(
          'At 1,000 rows, the planner chose Seq Scan despite the composite index because reading a handful of heap pages sequentially is cheaper than index traversal.',
        );
      }
      if (isHeavy) {
        notes.push(
          'High-volume customer cohort demonstrates an estimate-vs-actual discrepancy on orders because per-customer skew differs from average table selectivity.',
        );
      }

      return {
        root,
        planningTimeMs: 0.24,
        executionTimeMs: Number((limitTime + 0.06).toFixed(3)),
        sharedHitBlocks: sharedHit + 4,
        sharedReadBlocks: sharedRead,
        tempReadBlocks: 0,
        tempWrittenBlocks: 0,
        measurementNotes: notes,
        rawExplainJson: buildRawExplain(root, 0.24, Number((limitTime + 0.06).toFixed(3))),
      };
    } else {
      // Indexed plan on medium/large: Index Scan on idx_orders_customer_created_desc, no Sort node!
      const matched = Math.min(25, isHeavy ? 25 : 19);
      const est = isHeavy ? 25 : 16;
      const idxTime = Number((0.045 + 0.09 * f + (isHeavy ? 0.06 : 0)).toFixed(3));
      const joinTime = Number((idxTime + 0.032).toFixed(3));
      const limitTime = Number((joinTime + 0.008).toFixed(3));
      const sharedHit = isHeavy ? 28 : 19;

      const root = makeNode({
        id: 'root',
        parentId: null,
        childIndex: 0,
        nodeType: 'Limit',
        startupCost: 0.71,
        totalCost: Number((28.4 * (isHeavy ? 1.4 : 1)).toFixed(2)),
        planRows: matched,
        planWidth: 44,
        actualStartupTimeMs: 0.038,
        actualTotalTimeMs: limitTime,
        actualRows: matched,
        actualLoops: 1,
        sharedHitBlocks: sharedHit + 3,
        sharedReadBlocks: 0,
        children: [
          makeNode({
            id: 'root/0',
            parentId: 'root',
            childIndex: 0,
            nodeType: 'Nested Loop',
            joinType: 'Inner',
            startupCost: 0.71,
            totalCost: 32.15,
            planRows: est,
            planWidth: 44,
            actualStartupTimeMs: 0.036,
            actualTotalTimeMs: joinTime,
            actualRows: matched,
            actualLoops: 1,
            sharedHitBlocks: sharedHit + 3,
            sharedReadBlocks: 0,
            children: [
              makeNode({
                id: 'root/0/0',
                parentId: 'root/0',
                childIndex: 0,
                nodeType: 'Index Only Scan',
                relationName: 'customers',
                schema: 'lab',
                alias: 'c',
                indexName: 'customers_pkey',
                scanDirection: 'Forward',
                startupCost: 0.28,
                totalCost: 4.3,
                planRows: 1,
                planWidth: 8,
                actualStartupTimeMs: 0.012,
                actualTotalTimeMs: 0.014,
                actualRows: 1,
                actualLoops: 1,
                sharedHitBlocks: 3,
                sharedReadBlocks: 0,
              }),
              makeNode({
                id: 'root/0/1',
                parentId: 'root/0',
                childIndex: 1,
                nodeType: 'Index Scan',
                relationName: 'orders',
                schema: 'lab',
                alias: 'o',
                indexName: 'idx_orders_customer_created_desc',
                scanDirection: 'Forward',
                startupCost: 0.43,
                totalCost: 27.8,
                planRows: est,
                planWidth: 44,
                actualStartupTimeMs: 0.021,
                actualTotalTimeMs: idxTime,
                actualRows: matched,
                actualLoops: 1,
                sharedHitBlocks: sharedHit,
                sharedReadBlocks: 0,
                rawFields: {
                  'Node Type': 'Index Scan',
                  'Scan Direction': 'Forward',
                  'Index Name': 'idx_orders_customer_created_desc',
                  'Relation Name': 'orders',
                  Schema: 'lab',
                  Alias: 'o',
                  'Index Cond': '(customer_id = $1 AND created_at >= $2)',
                  'Startup Cost': 0.43,
                  'Total Cost': 27.8,
                  'Plan Rows': est,
                  'Actual Startup Time': 0.021,
                  'Actual Total Time': idxTime,
                  'Actual Rows': matched,
                  'Actual Loops': 1,
                  'Shared Hit Blocks': sharedHit,
                  'Shared Read Blocks': 0,
                },
              }),
            ],
          }),
        ],
      });

      return {
        root,
        planningTimeMs: 0.31,
        executionTimeMs: Number((limitTime + 0.04).toFixed(3)),
        sharedHitBlocks: sharedHit + 3,
        sharedReadBlocks: 0,
        tempReadBlocks: 0,
        tempWrittenBlocks: 0,
        measurementNotes: [
          'Demo fixture: composite index (customer_id, created_at DESC) satisfied both the filter and ORDER BY, removing the explicit Sort node.',
        ],
        rawExplainJson: buildRawExplain(root, 0.31, Number((limitTime + 0.04).toFixed(3))),
      };
    }
  }

  // SCENARIO B: product-category-selectivity
  if (scenarioId === 'product-category-selectivity') {
    const isIndexed = indexProfile === 'category_index';
    const isBroad = parameters.selectivity_preset === 'broad';
    const totalProducts = Math.round(100000 * f);
    const matchingRows = isBroad ? Math.round(45000 * f) : Math.round(2000 * f);

    // Broad selectivity OR baseline OR small scale -> Seq Scan + Sort + Limit
    if (!isIndexed || isBroad || scale === 'small') {
      const seqTime = Number((0.14 + 11.2 * f).toFixed(3));
      const sortTime = Number((seqTime + (isBroad ? 3.8 * f : 0.45 * f) + 0.06).toFixed(3));
      const limitTime = Number((sortTime + 0.015).toFixed(3));
      const sharedHit = Math.max(6, Math.round(638 * f));

      const root = makeNode({
        id: 'root',
        parentId: null,
        childIndex: 0,
        nodeType: 'Limit',
        startupCost: Number((1920.0 * f + 1.1).toFixed(2)),
        totalCost: Number((1920.25 * f + 1.15).toFixed(2)),
        planRows: Math.min(100, matchingRows),
        planWidth: 24,
        actualStartupTimeMs: Number((sortTime - 0.02).toFixed(3)),
        actualTotalTimeMs: limitTime,
        actualRows: Math.min(100, matchingRows),
        actualLoops: 1,
        sharedHitBlocks: sharedHit,
        sharedReadBlocks: 0,
        children: [
          makeNode({
            id: 'root/0',
            parentId: 'root',
            childIndex: 0,
            nodeType: 'Sort',
            startupCost: Number((1920.0 * f + 1.1).toFixed(2)),
            totalCost: Number((1965.0 * f + 1.3).toFixed(2)),
            planRows: matchingRows,
            planWidth: 24,
            actualStartupTimeMs: Number((sortTime - 0.03).toFixed(3)),
            actualTotalTimeMs: sortTime,
            actualRows: Math.min(100, matchingRows),
            actualLoops: 1,
            sharedHitBlocks: sharedHit,
            sharedReadBlocks: 0,
            rawFields: {
              'Node Type': 'Sort',
              'Sort Key': ['price_cents DESC'],
              'Sort Method': 'top-N heapsort',
              'Sort Space Used': 31,
              'Sort Space Type': 'Memory',
              'Startup Cost': Number((1920.0 * f + 1.1).toFixed(2)),
              'Total Cost': Number((1965.0 * f + 1.3).toFixed(2)),
              'Plan Rows': matchingRows,
              'Actual Startup Time': Number((sortTime - 0.03).toFixed(3)),
              'Actual Total Time': sortTime,
              'Actual Rows': Math.min(100, matchingRows),
              'Actual Loops': 1,
              'Shared Hit Blocks': sharedHit,
              'Shared Read Blocks': 0,
            },
            children: [
              makeNode({
                id: 'root/0/0',
                parentId: 'root/0',
                childIndex: 0,
                nodeType: 'Seq Scan',
                relationName: 'products',
                schema: 'lab',
                alias: 'p',
                startupCost: 0.0,
                totalCost: Number((1790.0 * f + 0.5).toFixed(2)),
                planRows: matchingRows,
                planWidth: 24,
                actualStartupTimeMs: 0.018,
                actualTotalTimeMs: seqTime,
                actualRows: matchingRows,
                actualLoops: 1,
                sharedHitBlocks: sharedHit,
                sharedReadBlocks: 0,
                rowsRemovedByFilter: totalProducts - matchingRows,
                rawFields: {
                  'Node Type': 'Seq Scan',
                  'Relation Name': 'products',
                  Schema: 'lab',
                  Alias: 'p',
                  Filter: '(category_id = $1 AND price_cents >= $2)',
                  'Rows Removed by Filter': totalProducts - matchingRows,
                  'Startup Cost': 0.0,
                  'Total Cost': Number((1790.0 * f + 0.5).toFixed(2)),
                  'Plan Rows': matchingRows,
                  'Actual Startup Time': 0.018,
                  'Actual Total Time': seqTime,
                  'Actual Rows': matchingRows,
                  'Actual Loops': 1,
                  'Shared Hit Blocks': sharedHit,
                  'Shared Read Blocks': 0,
                },
              }),
            ],
          }),
        ],
      });

      const notes = [
        'Demo fixture values represent a deterministic example.',
      ];
      if (isIndexed && isBroad) {
        notes.push(
          'Even with idx_products_category_id present, PostgreSQL chose Seq Scan because ~45% of rows matched — sequential page reads beat random index heap fetches.',
        );
      }

      return {
        root,
        planningTimeMs: 0.19,
        executionTimeMs: Number((limitTime + 0.05).toFixed(3)),
        sharedHitBlocks: sharedHit,
        sharedReadBlocks: 0,
        tempReadBlocks: 0,
        tempWrittenBlocks: 0,
        measurementNotes: notes,
        rawExplainJson: buildRawExplain(root, 0.19, Number((limitTime + 0.05).toFixed(3))),
      };
    } else {
      // Indexed + Narrow + medium/large -> Bitmap Heap Scan + Bitmap Index Scan
      const bitmapIdxTime = Number((0.18 + 0.34 * f).toFixed(3));
      const bitmapHeapTime = Number((bitmapIdxTime + 0.45 + 1.1 * f).toFixed(3));
      const sortTime = Number((bitmapHeapTime + 0.28 + 0.35 * f).toFixed(3));
      const limitTime = Number((sortTime + 0.015).toFixed(3));
      const sharedHit = Math.max(8, Math.round(112 * f));

      const root = makeNode({
        id: 'root',
        parentId: null,
        childIndex: 0,
        nodeType: 'Limit',
        startupCost: Number((420.0 * f + 2.1).toFixed(2)),
        totalCost: Number((420.25 * f + 2.15).toFixed(2)),
        planRows: 100,
        planWidth: 24,
        actualStartupTimeMs: Number((sortTime - 0.02).toFixed(3)),
        actualTotalTimeMs: limitTime,
        actualRows: 100,
        actualLoops: 1,
        sharedHitBlocks: sharedHit,
        sharedReadBlocks: 0,
        children: [
          makeNode({
            id: 'root/0',
            parentId: 'root',
            childIndex: 0,
            nodeType: 'Sort',
            startupCost: Number((420.0 * f + 2.1).toFixed(2)),
            totalCost: Number((425.0 * f + 2.3).toFixed(2)),
            planRows: matchingRows,
            planWidth: 24,
            actualStartupTimeMs: Number((sortTime - 0.03).toFixed(3)),
            actualTotalTimeMs: sortTime,
            actualRows: 100,
            actualLoops: 1,
            sharedHitBlocks: sharedHit,
            sharedReadBlocks: 0,
            children: [
              makeNode({
                id: 'root/0/0',
                parentId: 'root/0',
                childIndex: 0,
                nodeType: 'Bitmap Heap Scan',
                relationName: 'products',
                schema: 'lab',
                alias: 'p',
                startupCost: Number((22.0 * f + 0.8).toFixed(2)),
                totalCost: Number((390.0 * f + 1.5).toFixed(2)),
                planRows: matchingRows,
                planWidth: 24,
                actualStartupTimeMs: Number((bitmapIdxTime + 0.05).toFixed(3)),
                actualTotalTimeMs: bitmapHeapTime,
                actualRows: matchingRows,
                actualLoops: 1,
                sharedHitBlocks: sharedHit,
                sharedReadBlocks: 0,
                rowsRemovedByFilter: Math.round(matchingRows * 0.12),
                children: [
                  makeNode({
                    id: 'root/0/0/0',
                    parentId: 'root/0/0',
                    childIndex: 0,
                    nodeType: 'Bitmap Index Scan',
                    indexName: 'idx_products_category_id',
                    startupCost: 0.0,
                    totalCost: Number((21.5 * f + 0.6).toFixed(2)),
                    planRows: Math.round(matchingRows * 1.12),
                    actualStartupTimeMs: 0.028,
                    actualTotalTimeMs: bitmapIdxTime,
                    actualRows: Math.round(matchingRows * 1.12),
                    actualLoops: 1,
                    sharedHitBlocks: Math.max(2, Math.round(8 * f)),
                    sharedReadBlocks: 0,
                  }),
                ],
              }),
            ],
          }),
        ],
      });

      return {
        root,
        planningTimeMs: 0.22,
        executionTimeMs: Number((limitTime + 0.04).toFixed(3)),
        sharedHitBlocks: sharedHit,
        sharedReadBlocks: 0,
        tempReadBlocks: 0,
        tempWrittenBlocks: 0,
        measurementNotes: [
          'Demo fixture: for the narrow ~2% category slice, PostgreSQL used Bitmap Index Scan + Bitmap Heap Scan to read only matching heap pages.',
        ],
        rawExplainJson: buildRawExplain(root, 0.22, Number((limitTime + 0.04).toFixed(3))),
      };
    }
  }

  // SCENARIO C: order-summary-join
  const isIndexed = indexProfile === 'join_fk_indexes';
  const isRefunded = parameters.order_status !== 'completed';

  if (!isIndexed || !isRefunded || scale === 'small') {
    // Hash Join + Seq Scans + HashAggregate + Sort
    const ordersMatched = Math.round((isRefunded ? 5000 : 75000) * f);
    const itemsMatched = Math.round(ordersMatched * 3.2);
    const totalOrders = Math.round(100000 * f);
    const totalItems = Math.round(320000 * f);
    const seqOrdersTime = Number((0.4 + 13.8 * f).toFixed(3));
    const seqItemsTime = Number((0.6 + 24.5 * f).toFixed(3));
    const hashJoinTime = Number((seqOrdersTime + seqItemsTime + 6.2 * f).toFixed(3));
    const aggTime = Number((hashJoinTime + 4.1 * f + 0.2).toFixed(3));
    const sortTime = Number((aggTime + 0.12).toFixed(3));
    const sharedHit = Math.max(24, Math.round(4180 * f));
    const sharedRead = scale === 'large' ? 420 : 0;

    const root = makeNode({
      id: 'root',
      parentId: null,
      childIndex: 0,
      nodeType: 'Sort',
      startupCost: Number((8450 * f + 12).toFixed(2)),
      totalCost: Number((8452 * f + 12.2).toFixed(2)),
      planRows: 12,
      planWidth: 32,
      actualStartupTimeMs: Number((aggTime + 0.05).toFixed(3)),
      actualTotalTimeMs: sortTime,
      actualRows: 12,
      actualLoops: 1,
      sharedHitBlocks: sharedHit,
      sharedReadBlocks: sharedRead,
      children: [
        makeNode({
          id: 'root/0',
          parentId: 'root',
          childIndex: 0,
          nodeType: 'Aggregate',
          startupCost: Number((8440 * f + 11).toFixed(2)),
          totalCost: Number((8445 * f + 11.5).toFixed(2)),
          planRows: 12,
          planWidth: 32,
          actualStartupTimeMs: Number((hashJoinTime + 0.8).toFixed(3)),
          actualTotalTimeMs: aggTime,
          actualRows: 12,
          actualLoops: 1,
          sharedHitBlocks: sharedHit,
          sharedReadBlocks: sharedRead,
          children: [
            makeNode({
              id: 'root/0/0',
              parentId: 'root/0',
              childIndex: 0,
              nodeType: 'Hash Join',
              joinType: 'Inner',
              startupCost: Number((2150 * f + 4).toFixed(2)),
              totalCost: Number((7920 * f + 8).toFixed(2)),
              planRows: Math.round(itemsMatched * 0.7),
              planWidth: 20,
              actualStartupTimeMs: Number((seqOrdersTime + 1.2).toFixed(3)),
              actualTotalTimeMs: hashJoinTime,
              actualRows: itemsMatched,
              actualLoops: 1,
              sharedHitBlocks: sharedHit,
              sharedReadBlocks: sharedRead,
              children: [
                makeNode({
                  id: 'root/0/0/0',
                  parentId: 'root/0/0',
                  childIndex: 0,
                  nodeType: 'Seq Scan',
                  relationName: 'order_items',
                  schema: 'lab',
                  alias: 'oi',
                  startupCost: 0.0,
                  totalCost: Number((4620 * f + 2).toFixed(2)),
                  planRows: totalItems,
                  planWidth: 16,
                  actualStartupTimeMs: 0.022,
                  actualTotalTimeMs: seqItemsTime,
                  actualRows: totalItems,
                  actualLoops: 1,
                  sharedHitBlocks: Math.round(sharedHit * 0.7),
                  sharedReadBlocks: Math.round(sharedRead * 0.8),
                }),
                makeNode({
                  id: 'root/0/0/1',
                  parentId: 'root/0/0',
                  childIndex: 1,
                  nodeType: 'Hash',
                  startupCost: Number((1980 * f + 2).toFixed(2)),
                  totalCost: Number((1980 * f + 2).toFixed(2)),
                  planRows: Math.round(ordersMatched * 0.5),
                  planWidth: 8,
                  actualStartupTimeMs: Number((seqOrdersTime + 0.9).toFixed(3)),
                  actualTotalTimeMs: Number((seqOrdersTime + 0.95).toFixed(3)),
                  actualRows: ordersMatched,
                  actualLoops: 1,
                  sharedHitBlocks: Math.round(sharedHit * 0.25),
                  sharedReadBlocks: Math.round(sharedRead * 0.2),
                  children: [
                    makeNode({
                      id: 'root/0/0/1/0',
                      parentId: 'root/0/0/1',
                      childIndex: 0,
                      nodeType: 'Seq Scan',
                      relationName: 'orders',
                      schema: 'lab',
                      alias: 'o',
                      startupCost: 0.0,
                      totalCost: Number((1890 * f + 1).toFixed(2)),
                      planRows: Math.round(ordersMatched * 0.5),
                      planWidth: 8,
                      actualStartupTimeMs: 0.019,
                      actualTotalTimeMs: seqOrdersTime,
                      actualRows: ordersMatched,
                      actualLoops: 1,
                      sharedHitBlocks: Math.round(sharedHit * 0.25),
                      sharedReadBlocks: Math.round(sharedRead * 0.2),
                      rowsRemovedByFilter: totalOrders - ordersMatched,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    });

    return {
      root,
      planningTimeMs: 0.48,
      executionTimeMs: Number((sortTime + 0.14).toFixed(3)),
      sharedHitBlocks: sharedHit,
      sharedReadBlocks: sharedRead,
      tempReadBlocks: 0,
      tempWrittenBlocks: 0,
      measurementNotes: [
        'Demo fixture: Hash Join builds an in-memory hash table on filtered orders and probes with order_items.',
      ],
      rawExplainJson: buildRawExplain(root, 0.48, Number((sortTime + 0.14).toFixed(3))),
    };
  } else {
    // Indexed + Refunded + medium/large -> Nested Loop with loops > 1 and Index Scan on order_items
    const ordersMatched = Math.round(5000 * f);
    const itemsPerLoop = 3;
    const outerIdxTime = Number((0.45 + 1.8 * f).toFixed(3));
    const innerIdxPerLoopMs = 0.004;
    const nlTime = Number((outerIdxTime + ordersMatched * innerIdxPerLoopMs + 0.4).toFixed(3));
    const aggTime = Number((nlTime + 0.9 * f + 0.15).toFixed(3));
    const sortTime = Number((aggTime + 0.08).toFixed(3));
    const sharedHit = Math.max(40, Math.round(1820 * f));

    const root = makeNode({
      id: 'root',
      parentId: null,
      childIndex: 0,
      nodeType: 'Sort',
      startupCost: Number((2620 * f + 8).toFixed(2)),
      totalCost: Number((2622 * f + 8.1).toFixed(2)),
      planRows: 12,
      planWidth: 32,
      actualStartupTimeMs: Number((aggTime + 0.03).toFixed(3)),
      actualTotalTimeMs: sortTime,
      actualRows: 12,
      actualLoops: 1,
      sharedHitBlocks: sharedHit,
      sharedReadBlocks: 0,
      children: [
        makeNode({
          id: 'root/0',
          parentId: 'root',
          childIndex: 0,
          nodeType: 'Aggregate',
          startupCost: Number((2610 * f + 7.5).toFixed(2)),
          totalCost: Number((2615 * f + 7.8).toFixed(2)),
          planRows: 12,
          planWidth: 32,
          actualStartupTimeMs: Number((nlTime + 0.4).toFixed(3)),
          actualTotalTimeMs: aggTime,
          actualRows: 12,
          actualLoops: 1,
          sharedHitBlocks: sharedHit,
          sharedReadBlocks: 0,
          children: [
            makeNode({
              id: 'root/0/0',
              parentId: 'root/0',
              childIndex: 0,
              nodeType: 'Nested Loop',
              joinType: 'Inner',
              startupCost: 0.85,
              totalCost: Number((2490 * f + 6).toFixed(2)),
              planRows: Math.round(ordersMatched * 3.1),
              planWidth: 20,
              actualStartupTimeMs: 0.042,
              actualTotalTimeMs: nlTime,
              actualRows: ordersMatched * itemsPerLoop,
              actualLoops: 1,
              sharedHitBlocks: sharedHit,
              sharedReadBlocks: 0,
              children: [
                makeNode({
                  id: 'root/0/0/0',
                  parentId: 'root/0/0',
                  childIndex: 0,
                  nodeType: 'Index Scan',
                  relationName: 'orders',
                  schema: 'lab',
                  alias: 'o',
                  indexName: 'idx_orders_status_created',
                  scanDirection: 'Forward',
                  startupCost: 0.42,
                  totalCost: Number((310 * f + 2).toFixed(2)),
                  planRows: Math.round(ordersMatched * 0.2), // intentional 5x underestimate for learning!
                  planWidth: 8,
                  actualStartupTimeMs: 0.024,
                  actualTotalTimeMs: outerIdxTime,
                  actualRows: ordersMatched,
                  actualLoops: 1,
                  sharedHitBlocks: Math.max(12, Math.round(320 * f)),
                  sharedReadBlocks: 0,
                }),
                makeNode({
                  id: 'root/0/0/1',
                  parentId: 'root/0/0',
                  childIndex: 1,
                  nodeType: 'Index Scan',
                  relationName: 'order_items',
                  schema: 'lab',
                  alias: 'oi',
                  indexName: 'idx_order_items_order_id',
                  scanDirection: 'Forward',
                  startupCost: 0.43,
                  totalCost: 0.58,
                  planRows: 3,
                  planWidth: 16,
                  actualStartupTimeMs: 0.002,
                  actualTotalTimeMs: innerIdxPerLoopMs,
                  actualRows: itemsPerLoop,
                  actualLoops: ordersMatched,
                  sharedHitBlocks: Math.max(24, Math.round(1500 * f)),
                  sharedReadBlocks: 0,
                }),
              ],
            }),
          ],
        }),
      ],
    });

    return {
      root,
      planningTimeMs: 0.52,
      executionTimeMs: Number((sortTime + 0.09).toFixed(3)),
      sharedHitBlocks: sharedHit,
      sharedReadBlocks: 0,
      tempReadBlocks: 0,
      tempWrittenBlocks: 0,
      measurementNotes: [
        `Demo fixture: Nested Loop executed the inner Index Scan on order_items ${ordersMatched.toLocaleString()} loops (3 rows per loop).`,
        'Notice the 5× row estimate discrepancy on orders (status, created_at) — this is a key learning signal.',
      ],
      rawExplainJson: buildRawExplain(root, 0.52, Number((sortTime + 0.09).toFixed(3))),
    };
  }
}

export function createFixtureRun(params: {
  runId: string;
  createdAt: string;
  scenarioId: string;
  scenarioTitle: string;
  queryTemplateId: string;
  queryTemplateVersion: string;
  sqlDisplay: string;
  scale: DatasetScale;
  tableRowCounts: Record<string, number>;
  indexProfile: string;
  indexProfileLabel: string;
  parameters: Record<string, string>;
  note?: string;
}): RunResponse {
  const built = buildFixturePlanForConfig({
    scenarioId: params.scenarioId,
    scale: params.scale,
    indexProfile: params.indexProfile,
    parameters: params.parameters,
  });

  return {
    run_id: params.runId,
    status: 'completed',
    created_at: params.createdAt,
    scenario_id: params.scenarioId,
    scenario_title: params.scenarioTitle,
    isDemoFixture: true,
    fixtureLabel: 'DEMO FIXTURE (Mock Mode)',
    note: params.note,
    dataset: {
      scale: params.scale,
      seed: 20261218,
      generator_version: '1.0.0-fixture',
      table_row_counts: params.tableRowCounts,
    },
    configuration: {
      index_profile: params.indexProfile,
      index_profile_label: params.indexProfileLabel,
    },
    postgres: {
      version: '16.4 (Demo Fixture)',
    },
    query: {
      template_id: params.queryTemplateId,
      template_version: params.queryTemplateVersion,
      sql_display: params.sqlDisplay,
      parameters_display: params.parameters,
    },
    metrics: {
      planning_time_ms: built.planningTimeMs,
      execution_time_ms: built.executionTimeMs,
      plan_node_count: countNodes(built.root),
      shared_hit_blocks: built.sharedHitBlocks,
      shared_read_blocks: built.sharedReadBlocks,
      temp_read_blocks: built.tempReadBlocks,
      temp_written_blocks: built.tempWrittenBlocks,
    },
    plan: {
      root: built.root,
      raw_available: true,
      raw_explain_json: built.rawExplainJson,
      parser_version: '1.0.0',
    },
    environment: {
      mode: 'mock_fixture',
      shared_buffers: '128MB (fixture)',
      work_mem: '4MB (fixture)',
      note: 'Deterministic frontend fixture. No live PostgreSQL connection is active in Mock Mode.',
    },
    measurement_notes: built.measurementNotes,
  };
}

export const INITIAL_DEMO_RUNS: RunResponse[] = [
  createFixtureRun({
    runId: 'run-demo-cust-baseline-100k',
    createdAt: '2026-12-18T08:10:00Z',
    scenarioId: 'customer-orders-by-date',
    scenarioTitle: 'Selective Customer Order Lookup',
    queryTemplateId: 'customer_orders_v1',
    queryTemplateVersion: '1.0.0',
    sqlDisplay: `-- Curated server-side template: customer_orders_v1\nSELECT o.order_id, o.customer_id, o.status, o.total_cents, o.created_at\nFROM lab.orders AS o\nJOIN lab.customers AS c ON c.customer_id = o.customer_id\nWHERE o.customer_id = :customer_id AND o.created_at >= :window_start\nORDER BY o.created_at DESC LIMIT 25;`,
    scale: 'large',
    tableRowCounts: { orders: 100000, customers: 5000 },
    indexProfile: 'baseline',
    indexProfileLabel: 'Baseline (No optional index)',
    parameters: { customer_cohort: 'selective', date_window: 'recent_30d' },
    note: 'Baseline 100K run before adding composite index',
  }),
  createFixtureRun({
    runId: 'run-demo-cust-indexed-100k',
    createdAt: '2026-12-18T08:12:00Z',
    scenarioId: 'customer-orders-by-date',
    scenarioTitle: 'Selective Customer Order Lookup',
    queryTemplateId: 'customer_orders_v1',
    queryTemplateVersion: '1.0.0',
    sqlDisplay: `-- Curated server-side template: customer_orders_v1\nSELECT o.order_id, o.customer_id, o.status, o.total_cents, o.created_at\nFROM lab.orders AS o\nJOIN lab.customers AS c ON c.customer_id = o.customer_id\nWHERE o.customer_id = :customer_id AND o.created_at >= :window_start\nORDER BY o.created_at DESC LIMIT 25;`,
    scale: 'large',
    tableRowCounts: { orders: 100000, customers: 5000 },
    indexProfile: 'customer_date_index',
    indexProfileLabel: 'Composite Index: orders(customer_id, created_at DESC)',
    parameters: { customer_cohort: 'selective', date_window: 'recent_30d' },
    note: 'With composite index on (customer_id, created_at DESC)',
  }),
  createFixtureRun({
    runId: 'run-demo-cat-broad-100k',
    createdAt: '2026-12-18T08:15:00Z',
    scenarioId: 'product-category-selectivity',
    scenarioTitle: 'Product Category Selectivity',
    queryTemplateId: 'products_category_v1',
    queryTemplateVersion: '1.0.0',
    sqlDisplay: `-- Curated server-side template: products_category_v1\nSELECT p.product_id, p.category_id, p.price_cents, p.created_at\nFROM lab.products AS p\nWHERE p.category_id = :category_id AND p.price_cents >= :min_price_cents\nORDER BY p.price_cents DESC LIMIT 100;`,
    scale: 'large',
    tableRowCounts: { products: 100000 },
    indexProfile: 'category_index',
    indexProfileLabel: 'B-tree Index: products(category_id)',
    parameters: { selectivity_preset: 'broad' },
    note: 'Broad category (~45%) — planner still prefers Seq Scan',
  }),
  createFixtureRun({
    runId: 'run-demo-join-indexed-100k',
    createdAt: '2026-12-18T08:18:00Z',
    scenarioId: 'order-summary-join',
    scenarioTitle: 'Order Summary Join & Aggregation',
    queryTemplateId: 'order_summary_join_v1',
    queryTemplateVersion: '1.0.0',
    sqlDisplay: `-- Curated server-side template: order_summary_join_v1\nSELECT p.category_id, COUNT(DISTINCT o.order_id) AS order_count, SUM(oi.quantity) AS total_units, SUM(oi.quantity * oi.unit_price_cents) AS gross_cents\nFROM lab.orders AS o\nJOIN lab.order_items AS oi ON oi.order_id = o.order_id\nJOIN lab.products AS p ON p.product_id = oi.product_id\nWHERE o.created_at >= :window_start AND o.status = :order_status\nGROUP BY p.category_id ORDER BY gross_cents DESC;`,
    scale: 'large',
    tableRowCounts: { orders: 100000, order_items: 320000, products: 100000 },
    indexProfile: 'join_fk_indexes',
    indexProfileLabel: 'Filter + FK Indexes: orders(status, created_at), order_items(order_id)',
    parameters: { order_status: 'refunded' },
    note: 'Refunded orders join showing Nested Loop with loops > 1',
  }),
];
