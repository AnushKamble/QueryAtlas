import type { ScenarioDetail, ScenarioSummary } from '../types/planscope';

export const SCENARIO_DETAILS: ScenarioDetail[] = [
  {
    id: 'customer-orders-by-date',
    title: 'Selective Customer Order Lookup',
    category: 'index-selectivity',
    categoryLabel: 'Composite Index & Ordering',
    question: 'How can a composite index affect a selective filter by customer and a date range?',
    learningObjective:
      'Observe how a composite B-tree index on (customer_id, created_at DESC) can satisfy both filtering and ordering compared to a sequential scan plus top-N sort.',
    difficulty: 'beginner',
    tables: ['customers', 'orders'],
    concepts: ['Composite Index', 'Top-N HeapSort', 'Seq Scan vs Index Scan', 'Buffer Hits'],
    supportedScales: ['small', 'medium', 'large'],
    defaultScale: 'large',
    approximateDurationLabel: 'Example fixture (~0.3–18 ms)',
    queryTemplateId: 'customer_orders_v1',
    queryTemplateVersion: '1.0.0',
    sqlDisplay: `-- Curated server-side template: customer_orders_v1
SELECT
  o.order_id,
  o.customer_id,
  o.status,
  o.total_cents,
  o.created_at
FROM lab.orders AS o
JOIN lab.customers AS c
  ON c.customer_id = o.customer_id
WHERE o.customer_id = :customer_id
  AND o.created_at >= :window_start
ORDER BY o.created_at DESC
LIMIT 25;`,
    whyThisQuery:
      'This query filters orders by a single customer and a recent date window, then sorts descending and takes 25 rows. Without a supporting composite index, PostgreSQL may scan orders, filter matching rows, and perform an explicit Top-N Sort. With a composite index on (customer_id, created_at DESC), the planner may read rows already in order.',
    whatYouWillLearn: [
      'Why composite index column order matters: equality predicate (customer_id) first, range/sort column (created_at) second.',
      'How Top-N HeapSort works when an index is not available.',
      'Why actual plan selection still depends on table size, statistics, and PostgreSQL version.',
    ],
    cautions: [
      'On very small tables (1,000 rows), PostgreSQL may prefer a Sequential Scan even when an index exists because reading a few pages sequentially is cheaper than random index I/O.',
      'Planner cost units are not milliseconds; compare actual execution time and buffer activity alongside cost.',
    ],
    indexProfiles: [
      {
        id: 'baseline',
        label: 'Baseline (No optional index)',
        description: 'Only primary key indexes exist on customers(customer_id) and orders(order_id).',
        isBaseline: true,
        expectedLesson: 'Observe how PostgreSQL filters and sorts orders without a composite secondary index.',
      },
      {
        id: 'customer_date_index',
        label: 'Composite Index: orders(customer_id, created_at DESC)',
        description: 'Allowlisted composite B-tree index supporting both the equality filter and descending sort.',
        indexName: 'idx_orders_customer_created_desc',
        ddlPreview: 'CREATE INDEX idx_orders_customer_created_desc ON lab.orders (customer_id, created_at DESC);',
        isBaseline: false,
        expectedLesson: 'Observe whether the planner switches to an Index Scan and eliminates the explicit Sort node.',
      },
    ],
    parameters: [
      {
        key: 'customer_cohort',
        label: 'Customer Cohort',
        description: 'Server-controlled customer ID preset with known order distribution.',
        defaultValue: 'selective',
        options: [
          {
            value: 'selective',
            label: 'Typical Customer (~40 orders)',
            description: 'High selectivity: ~0.04% of orders at 100K scale.',
          },
          {
            value: 'heavy',
            label: 'High-Volume Account (~1,200 orders)',
            description: 'Moderate selectivity: more matching rows before LIMIT 25.',
          },
        ],
      },
      {
        key: 'date_window',
        label: 'Date Window',
        description: 'Bounded lookback window relative to deterministic dataset max timestamp.',
        defaultValue: 'recent_30d',
        options: [
          { value: 'recent_30d', label: 'Last 30 days', description: 'Narrow recent time window.' },
          { value: 'recent_180d', label: 'Last 180 days', description: 'Broader 6-month window.' },
        ],
      },
    ],
    scaleDetails: {
      small: {
        scale: 'small',
        label: 'Small (1,000 orders)',
        shortLabel: '1K',
        description: '1,000 orders across 100 customers',
        tableRowCounts: { orders: 1000, customers: 100 },
      },
      medium: {
        scale: 'medium',
        label: 'Medium (10,000 orders)',
        shortLabel: '10K',
        description: '10,000 orders across 500 customers',
        tableRowCounts: { orders: 10000, customers: 500 },
      },
      large: {
        scale: 'large',
        label: 'Large (100,000 orders)',
        shortLabel: '100K',
        description: '100,000 orders across 5,000 customers',
        tableRowCounts: { orders: 100000, customers: 5000 },
      },
    },
    schemaTables: [
      {
        name: 'lab.customers',
        columns: [
          { name: 'customer_id', type: 'BIGINT', note: 'PRIMARY KEY' },
          { name: 'segment', type: 'TEXT' },
          { name: 'created_at', type: 'TIMESTAMPTZ' },
        ],
      },
      {
        name: 'lab.orders',
        columns: [
          { name: 'order_id', type: 'BIGINT', note: 'PRIMARY KEY' },
          { name: 'customer_id', type: 'BIGINT', note: 'FK -> customers' },
          { name: 'created_at', type: 'TIMESTAMPTZ' },
          { name: 'status', type: 'TEXT' },
          { name: 'total_cents', type: 'BIGINT' },
        ],
      },
    ],
  },
  {
    id: 'product-category-selectivity',
    title: 'Product Category Selectivity',
    category: 'selectivity-tradeoff',
    categoryLabel: 'Selectivity & Scan Choice',
    question: 'When is a Sequential Scan reasonable, and when can an index help?',
    learningObjective:
      'Discover why an index does not guarantee an Index Scan: a narrow category slice may use Bitmap/Index Scan, while a broad category slice can make Seq Scan cheaper.',
    difficulty: 'beginner',
    tables: ['products'],
    concepts: ['Selectivity', 'Seq Scan', 'Bitmap Index Scan', 'Rows Removed by Filter'],
    supportedScales: ['small', 'medium', 'large'],
    defaultScale: 'large',
    approximateDurationLabel: 'Example fixture (~0.8–14 ms)',
    queryTemplateId: 'products_category_v1',
    queryTemplateVersion: '1.0.0',
    sqlDisplay: `-- Curated server-side template: products_category_v1
SELECT
  p.product_id,
  p.category_id,
  p.price_cents,
  p.created_at
FROM lab.products AS p
WHERE p.category_id = :category_id
  AND p.price_cents >= :min_price_cents
ORDER BY p.price_cents DESC
LIMIT 100;`,
    whyThisQuery:
      'The products table has a deliberately skewed category distribution. Switching the selectivity preset changes what percentage of the table matches category_id, demonstrating how PostgreSQL estimates selectivity and picks between Seq Scan, Bitmap Heap Scan, or Index Scan.',
    whatYouWillLearn: [
      'A Sequential Scan is not a "bad" operator — for broad predicates (>15–25% of pages), sequential I/O is often faster than random heap fetches.',
      'How Bitmap Index Scan + Bitmap Heap Scan bridges the gap for medium selectivity.',
      'How "Rows Removed by Filter" reveals work done after reading pages.',
    ],
    cautions: [
      'Do not assume adding an index always changes the plan. With the broad category preset, PostgreSQL may intentionally ignore the index.',
      'Statistics freshness (ANALYZE) directly impacts whether the planner predicts selectivity accurately.',
    ],
    indexProfiles: [
      {
        id: 'baseline',
        label: 'Baseline (No category index)',
        description: 'Only primary key index on products(product_id).',
        isBaseline: true,
        expectedLesson: 'Observe a Sequential Scan across all product pages regardless of selectivity.',
      },
      {
        id: 'category_index',
        label: 'B-tree Index: products(category_id)',
        description: 'Allowlisted B-tree index on products(category_id).',
        indexName: 'idx_products_category_id',
        ddlPreview: 'CREATE INDEX idx_products_category_id ON lab.products (category_id);',
        isBaseline: false,
        expectedLesson: 'Compare narrow (~2%) vs broad (~45%) selectivity to see when PostgreSQL uses or skips the index.',
      },
    ],
    parameters: [
      {
        key: 'selectivity_preset',
        label: 'Category Selectivity Preset',
        description: 'Chooses a seeded category_id with a known share of rows.',
        defaultValue: 'narrow',
        options: [
          {
            value: 'narrow',
            label: 'Narrow Category (~2% of products)',
            description: 'High selectivity — ~2,000 rows at 100K scale.',
          },
          {
            value: 'broad',
            label: 'Broad Category (~45% of products)',
            description: 'Low selectivity — ~45,000 rows at 100K scale; Seq Scan may win.',
          },
        ],
      },
    ],
    scaleDetails: {
      small: {
        scale: 'small',
        label: 'Small (1,000 products)',
        shortLabel: '1K',
        description: '1,000 products across 12 categories',
        tableRowCounts: { products: 1000 },
      },
      medium: {
        scale: 'medium',
        label: 'Medium (10,000 products)',
        shortLabel: '10K',
        description: '10,000 products across 12 categories',
        tableRowCounts: { products: 10000 },
      },
      large: {
        scale: 'large',
        label: 'Large (100,000 products)',
        shortLabel: '100K',
        description: '100,000 products across 12 categories',
        tableRowCounts: { products: 100000 },
      },
    },
    schemaTables: [
      {
        name: 'lab.products',
        columns: [
          { name: 'product_id', type: 'BIGINT', note: 'PRIMARY KEY' },
          { name: 'category_id', type: 'INTEGER' },
          { name: 'price_cents', type: 'INTEGER' },
          { name: 'created_at', type: 'TIMESTAMPTZ' },
        ],
      },
    ],
  },
  {
    id: 'order-summary-join',
    title: 'Order Summary Join & Aggregation',
    category: 'joins-aggregation',
    categoryLabel: 'Joins & Row Estimates',
    question: 'How do joins, loops, and row-estimate discrepancies appear in a PostgreSQL plan?',
    learningObjective:
      'Inspect a multi-table join and aggregation plan to understand Nested Loop vs Hash Join, per-loop row semantics, and estimate-vs-actual discrepancies.',
    difficulty: 'intermediate',
    tables: ['orders', 'order_items', 'products'],
    concepts: ['Hash Join', 'Nested Loop', 'Aggregate', 'Loops > 1', 'Estimate Discrepancy'],
    supportedScales: ['small', 'medium', 'large'],
    defaultScale: 'large',
    approximateDurationLabel: 'Example fixture (~4–42 ms)',
    queryTemplateId: 'order_summary_join_v1',
    queryTemplateVersion: '1.0.0',
    sqlDisplay: `-- Curated server-side template: order_summary_join_v1
SELECT
  p.category_id,
  COUNT(DISTINCT o.order_id) AS order_count,
  SUM(oi.quantity) AS total_units,
  SUM(oi.quantity * oi.unit_price_cents) AS gross_cents
FROM lab.orders AS o
JOIN lab.order_items AS oi
  ON oi.order_id = o.order_id
JOIN lab.products AS p
  ON p.product_id = oi.product_id
WHERE o.created_at >= :window_start
  AND o.status = :order_status
GROUP BY p.category_id
ORDER BY gross_cents DESC;`,
    whyThisQuery:
      'Joining orders, order_items, and products for a bounded status and date window exercises multi-step join planning and grouping. Without foreign-key indexes on order_items(order_id), PostgreSQL often chooses a Hash Join over a full scan of order_items.',
    whatYouWillLearn: [
      'How Hash Join builds an in-memory hash table on the smaller input and probes with the larger input.',
      'How Nested Loop multiplies inner node executions (Actual Loops > 1) and how to read per-loop Actual Rows.',
      'How to spot when estimated rows diverge from actual rows and why that matters for join choices.',
    ],
    cautions: [
      'In Nested Loops, Actual Rows and Actual Total Time are per-loop averages; multiply by Actual Loops carefully when reasoning about total work.',
      'Parent node Actual Total Time includes child node execution time.',
    ],
    indexProfiles: [
      {
        id: 'baseline',
        label: 'Baseline (PK indexes only)',
        description: 'No secondary index on orders(status, created_at) or order_items(order_id).',
        isBaseline: true,
        expectedLesson: 'Observe Hash Join and full sequential scans on orders and order_items.',
      },
      {
        id: 'join_fk_indexes',
        label: 'Filter + FK Indexes: orders(status, created_at), order_items(order_id)',
        description: 'Allowlisted indexes on order filter columns and order_items foreign key.',
        indexName: 'idx_orders_status_created, idx_order_items_order_id',
        ddlPreview:
          'CREATE INDEX idx_orders_status_created ON lab.orders (status, created_at);\nCREATE INDEX idx_order_items_order_id ON lab.order_items (order_id);',
        isBaseline: false,
        expectedLesson: 'Observe how selective filtering plus FK index access can shift the join strategy to Nested Loop or Index Scan.',
      },
    ],
    parameters: [
      {
        key: 'order_status',
        label: 'Order Status',
        description: 'Filter orders by fulfillment status.',
        defaultValue: 'refunded',
        options: [
          {
            value: 'refunded',
            label: 'Refunded (~5% of orders)',
            description: 'Smaller subset — Nested Loop with FK index can be effective.',
          },
          {
            value: 'completed',
            label: 'Completed (~75% of orders)',
            description: 'Large subset — Hash Join often remains preferred.',
          },
        ],
      },
    ],
    scaleDetails: {
      small: {
        scale: 'small',
        label: 'Small (1,000 orders)',
        shortLabel: '1K',
        description: '1,000 orders, 3,200 order_items, 1,000 products',
        tableRowCounts: { orders: 1000, order_items: 3200, products: 1000 },
      },
      medium: {
        scale: 'medium',
        label: 'Medium (10,000 orders)',
        shortLabel: '10K',
        description: '10,000 orders, 32,000 order_items, 10,000 products',
        tableRowCounts: { orders: 10000, order_items: 32000, products: 10000 },
      },
      large: {
        scale: 'large',
        label: 'Large (100,000 orders)',
        shortLabel: '100K',
        description: '100,000 orders, 320,000 order_items, 100,000 products',
        tableRowCounts: { orders: 100000, order_items: 320000, products: 100000 },
      },
    },
    schemaTables: [
      {
        name: 'lab.orders',
        columns: [
          { name: 'order_id', type: 'BIGINT', note: 'PRIMARY KEY' },
          { name: 'customer_id', type: 'BIGINT' },
          { name: 'created_at', type: 'TIMESTAMPTZ' },
          { name: 'status', type: 'TEXT' },
          { name: 'total_cents', type: 'BIGINT' },
        ],
      },
      {
        name: 'lab.order_items',
        columns: [
          { name: 'order_item_id', type: 'BIGINT', note: 'PRIMARY KEY' },
          { name: 'order_id', type: 'BIGINT', note: 'FK -> orders' },
          { name: 'product_id', type: 'BIGINT', note: 'FK -> products' },
          { name: 'quantity', type: 'INTEGER' },
          { name: 'unit_price_cents', type: 'INTEGER' },
        ],
      },
      {
        name: 'lab.products',
        columns: [
          { name: 'product_id', type: 'BIGINT', note: 'PRIMARY KEY' },
          { name: 'category_id', type: 'INTEGER' },
          { name: 'price_cents', type: 'INTEGER' },
        ],
      },
    ],
  },
];

export const SCENARIO_SUMMARIES: ScenarioSummary[] = SCENARIO_DETAILS.map((s) => ({
  id: s.id,
  title: s.title,
  category: s.category,
  categoryLabel: s.categoryLabel,
  question: s.question,
  learningObjective: s.learningObjective,
  difficulty: s.difficulty,
  tables: s.tables,
  concepts: s.concepts,
  supportedScales: s.supportedScales,
  defaultScale: s.defaultScale,
  indexProfiles: s.indexProfiles,
  approximateDurationLabel: s.approximateDurationLabel,
}));

export function getScenarioDetailById(id: string): ScenarioDetail | undefined {
  return SCENARIO_DETAILS.find((s) => s.id === id);
}
