# 08 — PostgreSQL Plan Parser and Metric Semantics

## 1. Why this document matters

The UI is only trustworthy if its labels and calculations reflect PostgreSQL's actual plan fields. Many plan fields are easy to misinterpret. The parser must preserve raw fields and produce a normalized tree without changing their meaning.

The official PostgreSQL documentation states that `EXPLAIN ANALYZE` executes the query and reports actual row counts and runtime alongside estimates. It also describes buffer reporting and other plan information: https://www.postgresql.org/docs/current/using-explain.html.

## 2. Input format

Use `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT JSON)` for curated read-only scenarios. PostgreSQL returns a JSON array containing a top-level object with `Plan`, timing and other metadata. Validate the exact shape from the supported PostgreSQL major version and retain the raw JSON.

Do not parse the human-readable text format in the MVP.

## 3. Normalized plan node contract

Each normalized node should preserve:

```typescript
interface PlanNode {
  id: string;                  // stable path within this run, e.g. root/0/1
  parentId: string | null;
  childIndex: number;
  nodeType: string;
  relationName?: string;
  schema?: string;
  alias?: string;
  indexName?: string;
  joinType?: string;
  scanDirection?: string;
  startupCost?: number;
  totalCost?: number;
  planRows?: number;
  planWidth?: number;
  actualStartupTimeMs?: number;
  actualTotalTimeMs?: number;
  actualRows?: number;
  actualLoops?: number;
  sharedHitBlocks?: number;
  sharedReadBlocks?: number;
  sharedDirtiedBlocks?: number;
  sharedWrittenBlocks?: number;
  localHitBlocks?: number;
  localReadBlocks?: number;
  tempReadBlocks?: number;
  tempWrittenBlocks?: number;
  rowsRemovedByFilter?: number;
  rowsRemovedByJoinFilter?: number;
  workersPlanned?: number;
  workersLaunched?: number;
  children: PlanNode[];
  rawFields: Record<string, unknown>;
}
```

Field names and availability vary by node type and query. Optional values must stay optional. Never coerce a missing field to zero.

Run-level metrics should separately include planning time, execution time, trigger time if present, JIT details if present, and total node count.

## 4. Plan tree mapping

- Root node is the top-level `Plan` object.
- Child nodes come from the `Plans` array.
- Preserve child ordering as returned.
- Use path IDs local to the run (`root/0`, `root/1/0`).
- Preserve parent-child edges exactly.
- Do not invent edges or infer runtime data dependencies from visual proximity.
- Record the parser version and PostgreSQL server version alongside artifacts.

## 5. Correct metric labels

### Estimated rows vs actual rows

- `Plan Rows`: planner estimate.
- `Actual Rows`: observed output rows per loop in the plan output semantics; show `Actual Loops` alongside it.
- A discrepancy ratio can be derived, but specify the formula and handle zero values.
- Do not imply an estimate mismatch automatically means the plan is poor. It is a learning signal that may influence planner choices.

Suggested display:
- Estimated rows: 1,000
- Actual rows: 8,500
- Actual loops: 1
- Estimate difference: 8.5× actual vs estimate

### Costs

`Startup Cost` and `Total Cost` are planner cost units, not milliseconds. Label them as “planner cost units” and never place `ms` after them.

### Actual time

`Actual Startup Time` and `Actual Total Time` are time measurements reported by PostgreSQL. Display the units (ms) and `Actual Loops`. Avoid summing inclusive parent and child timings to produce a fictitious total. If a derived “time per loop” or estimated cumulative time is shown, document the calculation and label it as derived.

### Buffers

- Shared hit/read blocks represent shared buffer activity.
- Temp read/written blocks can signal temporary I/O.
- These are block counts; do not label them as milliseconds.
- Buffer counts at parent nodes may include child activity; avoid summing parent and child blocks as if independent.

### Rows removed

Display “Rows Removed by Filter” only when present. Explain that it can help understand how many rows failed a filter at that node, but interpretation is node-specific.

### Loops

Nested-loop inner nodes can execute repeatedly. Show loops clearly. Per-loop actual timing/rows fields must be interpreted with loop count; do not present a raw per-loop value as total work without explaining it.

## 6. Visual insight rules

Allowed transparent insights:
- “Estimated rows differ substantially from observed rows” based on a documented ratio threshold.
- “This node executed multiple loops” when loops > 1.
- “Temporary blocks were used” when temp read/write fields > 0.
- “Shared blocks were read from storage” when shared read blocks > 0.
- “This node has the highest displayed actual total time” only if compared consistently and with a note that parent/child times can be inclusive.

Avoid simplistic statements:
- “Sequential scan is bad.”
- “Index scan is always faster.”
- “High cost means high milliseconds.”
- “The node with the largest time is always the root bottleneck.”
- “The index caused the improvement” if data, settings or cache changed between runs.

## 7. Plan comparison matching

Comparing nodes across two plans is non-trivial because the shape can change.

For MVP:
- Match by normalized structural path plus node type and relation/index identity where present.
- Assign match confidence: high / tentative / none.
- If the node tree changes materially, do not force a match.
- Show inserted/removed/changed plan nodes.
- Compare run-level metrics separately from node-level metrics.

## 8. Raw plan inspection

Expose raw JSON in a collapsible tab for advanced users. Provide copy/download action if implemented. Raw output should not be modified by UI interactions.

## 9. Parser testing

Maintain real captured JSON fixtures from supported PostgreSQL version(s), including:
- Sequential scan.
- Index scan.
- Bitmap heap/index scan.
- Nested loop.
- Hash join.
- Sort.
- Aggregate.
- Plan with loops > 1.
- Plan with buffer fields.
- Plan with missing optional fields.
- Parallel plan if the selected scenarios produce one.

The parser must tolerate unknown node types by displaying the raw node type and a generic explanation rather than crashing.
