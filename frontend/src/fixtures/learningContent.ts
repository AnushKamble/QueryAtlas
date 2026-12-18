export interface OperatorGuideEntry {
  slug: string;
  nodeType: string;
  family: 'scan' | 'join' | 'sort_agg' | 'other';
  shortSummary: string;
  explanation: string;
  whenPlannerChoosesIt: string[];
  whatToNotice: string[];
  commonMisconception: string;
  sqlExample: string;
  recommendedScenarioId: string;
}

export interface LearningArticle {
  id: string;
  title: string;
  readingTime: string;
  summary: string;
  explanation: string;
  sqlFragment: string;
  sampleNodeLabel: string;
  whatToNotice: string[];
  misconception: string;
  tryScenarioId: string;
}

export const OPERATOR_GUIDES: OperatorGuideEntry[] = [
  {
    slug: 'seq-scan',
    nodeType: 'Seq Scan',
    family: 'scan',
    shortSummary: 'Reads all heap pages of a table sequentially from start to finish, applying any filter condition row by row.',
    explanation:
      'Sequential Scan reads data blocks in disk/buffer order. When a filter predicate is present, PostgreSQL evaluates it against each row and discards non-matching rows (reported as Rows Removed by Filter).',
    whenPlannerChoosesIt: [
      'No applicable index exists on the filtered columns.',
      'The table is small enough that reading a few pages sequentially is cheaper than traversing an index.',
      'The predicate matches a large fraction of the table (low selectivity), making sequential I/O faster than random heap fetches.',
    ],
    whatToNotice: [
      'Compare Actual Rows vs Rows Removed by Filter to see how selective the filter was.',
      'Check Shared Hit Blocks and Shared Read Blocks to understand page I/O.',
    ],
    commonMisconception:
      'A Sequential Scan is not automatically a bug or bad plan. For broad queries or small tables, it is often the fastest possible access path.',
    sqlExample: `SELECT * FROM lab.products\nWHERE category_id = 4; -- ~45% of rows`,
    recommendedScenarioId: 'product-category-selectivity',
  },
  {
    slug: 'index-scan',
    nodeType: 'Index Scan',
    family: 'scan',
    shortSummary: 'Traverses a B-tree (or other) index to locate matching tuple pointers, then fetches corresponding rows from the table heap.',
    explanation:
      'An Index Scan navigates the index structure using the Index Cond, then visits the table heap to retrieve columns not present in the index and verify MVCC tuple visibility.',
    whenPlannerChoosesIt: [
      'A selective predicate matches a small share of rows.',
      'The index order matches an ORDER BY clause, potentially avoiding an explicit Sort node.',
    ],
    whatToNotice: [
      'Index Name shows which index PostgreSQL selected.',
      'When executed inside a Nested Loop, check Actual Loops alongside Actual Rows.',
    ],
    commonMisconception:
      'Adding an index does not guarantee an Index Scan. If the planner estimates too many matching rows, it may still choose a Seq Scan or Bitmap Heap Scan.',
    sqlExample: `SELECT order_id, created_at FROM lab.orders\nWHERE customer_id = 42\nORDER BY created_at DESC LIMIT 25;`,
    recommendedScenarioId: 'customer-orders-by-date',
  },
  {
    slug: 'index-only-scan',
    nodeType: 'Index Only Scan',
    family: 'scan',
    shortSummary: 'Satisfies the query directly from index entries without visiting table heap pages when the visibility map allows.',
    explanation:
      'If all requested columns are contained in the index and the visibility map marks pages as all-visible, PostgreSQL can return rows directly from the index.',
    whenPlannerChoosesIt: [
      'All selected/filtered columns are present in the index.',
      'Table pages are mostly marked all-visible by VACUUM.',
    ],
    whatToNotice: [
      'Check Heap Fetches in raw fields if present — a high count means pages were not all-visible.',
    ],
    commonMisconception:
      'Index Only Scan still occasionally checks the heap if pages were recently modified and not yet vacuumed.',
    sqlExample: `SELECT customer_id FROM lab.customers\nWHERE customer_id = 42;`,
    recommendedScenarioId: 'customer-orders-by-date',
  },
  {
    slug: 'bitmap-heap-scan',
    nodeType: 'Bitmap Heap Scan',
    family: 'scan',
    shortSummary: 'Reads table pages in physical page order using a bitmap built by one or more Bitmap Index Scan child nodes.',
    explanation:
      'Instead of jumping randomly between heap pages for every index match, PostgreSQL collects matching tuple locations into a bitmap, sorts them by page, and reads each heap page once.',
    whenPlannerChoosesIt: [
      'Selectivity is moderate: too many rows for a pure Index Scan, too few for a full Seq Scan.',
      'Combining multiple indexes via BitmapAnd / BitmapOr.',
    ],
    whatToNotice: [
      'Look at the child Bitmap Index Scan for the index name used.',
      'Recheck Cond or Rows Removed by Filter can appear if the bitmap became lossy or extra filters were applied.',
    ],
    commonMisconception:
      'Bitmap scans are not slower fallbacks; they are a deliberate optimization to turn random I/O into sequential page reads.',
    sqlExample: `SELECT * FROM lab.products\nWHERE category_id = 9 AND price_cents >= 1500;`,
    recommendedScenarioId: 'product-category-selectivity',
  },
  {
    slug: 'bitmap-index-scan',
    nodeType: 'Bitmap Index Scan',
    family: 'scan',
    shortSummary: 'Scans an index and builds an in-memory bitmap of matching heap page/tuple locations for a parent Bitmap Heap Scan.',
    explanation:
      'Produces a compact bitmap rather than returning rows directly. The parent Bitmap Heap Scan then fetches the actual rows from the table.',
    whenPlannerChoosesIt: [
      'Paired under a Bitmap Heap Scan for medium-selectivity predicates.',
    ],
    whatToNotice: [
      'Actual Rows reflects entries matched in the index before heap rechecks.',
    ],
    commonMisconception:
      'A Bitmap Index Scan cannot provide sorted output to a parent Sort or Limit because it orders by physical page location, not index key.',
    sqlExample: `SELECT * FROM lab.products\nWHERE category_id = 9;`,
    recommendedScenarioId: 'product-category-selectivity',
  },
  {
    slug: 'nested-loop',
    nodeType: 'Nested Loop',
    family: 'join',
    shortSummary: 'For each row from the outer (first) child, executes the inner (second) child to find matching rows.',
    explanation:
      'Nested Loop is efficient when the outer input produces a small number of rows and the inner input has an index on the join key.',
    whenPlannerChoosesIt: [
      'Outer relation is small or selective (e.g., 1–500 rows).',
      'Inner relation can be probed quickly via an Index Scan.',
    ],
    whatToNotice: [
      'Look at Actual Loops on the inner child — it equals the number of rows emitted by the outer child.',
      'Inner Actual Rows and Actual Total Time are per-loop averages.',
    ],
    commonMisconception:
      'Nested Loop is not always O(N²). With an indexed inner probe and a small outer set, it can be the fastest join strategy.',
    sqlExample: `SELECT * FROM lab.orders o\nJOIN lab.order_items oi ON oi.order_id = o.order_id\nWHERE o.status = 'refunded';`,
    recommendedScenarioId: 'order-summary-join',
  },
  {
    slug: 'hash-join',
    nodeType: 'Hash Join',
    family: 'join',
    shortSummary: 'Builds an in-memory hash table from one input (via a Hash child node) and probes it with rows from the other input.',
    explanation:
      'PostgreSQL hashes the smaller (inner) relation on the join key, then streams the larger (outer) relation once and looks up matches in O(1) average time.',
    whenPlannerChoosesIt: [
      'Joining larger sets with an equality condition where no useful index or sort order favors Nested Loop or Merge Join.',
    ],
    whatToNotice: [
      'Check the Hash child node for Hash Buckets, Batches, and whether Temp blocks were used.',
      'If the build side is much larger than estimated, it can spill to disk.',
    ],
    commonMisconception:
      'Hash Join does not require indexes on the join columns, which is why it often appears in baseline unindexed runs.',
    sqlExample: `SELECT * FROM lab.orders o\nJOIN lab.order_items oi ON oi.order_id = o.order_id;`,
    recommendedScenarioId: 'order-summary-join',
  },
  {
    slug: 'hash',
    nodeType: 'Hash',
    family: 'other',
    shortSummary: 'Materializes its child rows into an in-memory hash table for a parent Hash Join.',
    explanation:
      'Reads all rows from its child node and inserts them into hash buckets sized within work_mem.',
    whenPlannerChoosesIt: [
      'Always appears as the build-side child of a Hash Join.',
    ],
    whatToNotice: [
      'If Batches > 1 in raw fields, the hash table exceeded work_mem and spilled to temporary disk files.',
    ],
    commonMisconception:
      'Hash is not a standalone join; it is the build phase helper for Hash Join.',
    sqlExample: `-- Internal build phase for Hash Join`,
    recommendedScenarioId: 'order-summary-join',
  },
  {
    slug: 'sort',
    nodeType: 'Sort',
    family: 'sort_agg',
    shortSummary: 'Reorders input rows according to Sort Key, using in-memory quicksort, top-N heapsort, or external disk merge.',
    explanation:
      'When an upstream index cannot provide rows in the requested ORDER BY sequence, PostgreSQL inserts a Sort node. With a small LIMIT, it can use top-N heapsort to keep memory tiny.',
    whenPlannerChoosesIt: [
      'Query has ORDER BY (or Merge Join / GroupAggregate needs sorted input) and no index supplies that order.',
    ],
    whatToNotice: [
      'Check Sort Method and Sort Space Type in raw fields (Memory vs Disk).',
      'Adding a matching composite index can sometimes eliminate this node completely.',
    ],
    commonMisconception:
      'An in-memory top-N heapsort on a small set is very fast; Sort only becomes expensive when sorting many rows or spilling to Disk.',
    sqlExample: `SELECT * FROM lab.orders\nWHERE customer_id = 42\nORDER BY created_at DESC LIMIT 25;`,
    recommendedScenarioId: 'customer-orders-by-date',
  },
  {
    slug: 'aggregate',
    nodeType: 'Aggregate',
    family: 'sort_agg',
    shortSummary: 'Computes aggregate functions (COUNT, SUM, AVG) across all input rows or per GROUP BY key.',
    explanation:
      'Depending on input order and group count, PostgreSQL uses HashAggregate (hash table per group) or GroupAggregate (streaming sorted groups).',
    whenPlannerChoosesIt: [
      'Query uses GROUP BY or aggregate functions like SUM() / COUNT().',
    ],
    whatToNotice: [
      'Compare input child Actual Rows to Aggregate Actual Rows to see data reduction.',
    ],
    commonMisconception:
      'Aggregate Actual Total Time includes the time spent waiting for its child subtree to produce rows.',
    sqlExample: `SELECT category_id, SUM(quantity)\nFROM lab.order_items GROUP BY category_id;`,
    recommendedScenarioId: 'order-summary-join',
  },
  {
    slug: 'limit',
    nodeType: 'Limit',
    family: 'sort_agg',
    shortSummary: 'Stops pulling rows from its child node once the requested row count is reached.',
    explanation:
      'Limit pulls rows lazily from its child. If the child can stream rows in order (e.g., an Index Scan), execution can stop early.',
    whenPlannerChoosesIt: [
      'Query includes a LIMIT clause.',
    ],
    whatToNotice: [
      'When paired with a Sort, the child must still read all matching rows before Limit can return the top N.',
      'When paired with an ordered Index Scan, both Limit and the Index Scan stop early.',
    ],
    commonMisconception:
      'LIMIT 25 does not automatically make a query scan only 25 rows if a blocking Sort sits underneath it.',
    sqlExample: `SELECT * FROM lab.orders\nORDER BY created_at DESC LIMIT 25;`,
    recommendedScenarioId: 'customer-orders-by-date',
  },
];

export const LEARNING_ARTICLES: LearningArticle[] = [
  {
    id: 'how-pg-plans',
    title: 'How PostgreSQL Plans a Query',
    readingTime: '2 min',
    summary: 'From SQL text to parse tree, cost-based planner, and actual execution tree.',
    explanation:
      'PostgreSQL uses a cost-based optimizer. It inspects table statistics (row counts, histograms, most-common values) collected by ANALYZE, generates candidate access paths and join orders, estimates their cost in abstract planner units, and picks the lowest-cost plan.',
    sqlFragment: `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT JSON)\nSELECT ... FROM lab.orders WHERE customer_id = 42;`,
    sampleNodeLabel: 'Limit -> Nested Loop -> Index Scan',
    whatToNotice: [
      'EXPLAIN ANALYZE actually runs the query and measures real rows and milliseconds.',
      'Planning Time and Execution Time are reported separately.',
    ],
    misconception: 'Planner cost units are not milliseconds — they are weighted estimates of CPU and I/O work.',
    tryScenarioId: 'customer-orders-by-date',
  },
  {
    id: 'seq-vs-index-selectivity',
    title: 'Sequential Scan vs. Index Scan & Selectivity',
    readingTime: '3 min',
    summary: 'Why selectivity determines whether an index helps or gets ignored.',
    explanation:
      'Indexes speed up selective lookups because they avoid reading unrelated pages. However, when a predicate matches a large percentage of rows, jumping back and forth between an index and heap pages can cost more than reading the table sequentially.',
    sqlFragment: `WHERE category_id = :broad_or_narrow`,
    sampleNodeLabel: 'Seq Scan (broad ~45%) vs Bitmap Heap Scan (narrow ~2%)',
    whatToNotice: [
      'Try Scenario B with the index enabled and switch between Narrow (~2%) and Broad (~45%).',
      'Watch Rows Removed by Filter on Seq Scan.',
    ],
    misconception: 'Adding an index does not force PostgreSQL to use it.',
    tryScenarioId: 'product-category-selectivity',
  },
  {
    id: 'estimates-vs-actuals',
    title: 'Estimated Rows vs. Actual Rows',
    readingTime: '2 min',
    summary: 'How row estimate discrepancies happen and why they matter for joins.',
    explanation:
      'The planner chooses join strategies (Nested Loop vs Hash Join) based on Plan Rows before running the query. If data is skewed or statistics are stale, Plan Rows can differ from Actual Rows by 5× or more.',
    sqlFragment: `WHERE o.status = 'refunded' AND o.created_at >= :window_start`,
    sampleNodeLabel: 'Index Scan: Plan Rows 100 vs Actual Rows 500 (5.0×)',
    whatToNotice: [
      'QueryAtlas highlights nodes where estimated and actual rows diverge by >= 4×.',
      'Remember that Actual Rows is per loop when Actual Loops > 1.',
    ],
    misconception: 'A row estimate mismatch is a diagnostic clue, not automatic proof that a plan is broken.',
    tryScenarioId: 'order-summary-join',
  },
  {
    id: 'buffers-and-loops',
    title: 'Reading Buffers and Loops Accurately',
    readingTime: '3 min',
    summary: 'Shared hits, shared reads, temp blocks, and per-loop timing semantics.',
    explanation:
      'Shared Hit Blocks were found in PostgreSQL shared memory buffers; Shared Read Blocks were read from OS cache or disk. In Nested Loops, the inner node executes once per outer row (Actual Loops > 1), and PostgreSQL reports per-loop averages for Actual Rows and Actual Total Time.',
    sqlFragment: `JOIN lab.order_items oi ON oi.order_id = o.order_id`,
    sampleNodeLabel: 'Index Scan (Actual Rows: 3, Actual Loops: 5,000)',
    whatToNotice: [
      'Parent node buffer counts and Actual Total Time are inclusive of child nodes.',
      'Do not sum parent and child Actual Total Time together.',
    ],
    misconception: '3 Actual Rows on an inner Nested Loop node does not mean only 3 rows were read in total — multiply by Actual Loops.',
    tryScenarioId: 'order-summary-join',
  },
];

export function findOperatorGuide(slugOrType: string): OperatorGuideEntry | undefined {
  const normalized = slugOrType.toLowerCase().replace(/\s+/g, '-');
  return OPERATOR_GUIDES.find(
    (g) => g.slug === normalized || g.nodeType.toLowerCase() === slugOrType.toLowerCase(),
  );
}
