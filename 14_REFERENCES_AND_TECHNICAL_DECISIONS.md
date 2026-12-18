# 14 — References and Technical Decisions

This file records external references used to shape PlanScope. The intent is to learn from established interaction patterns and official technical documentation, not copy another product's branding or proprietary design.

## 1. Product and UI references

### explain.dalibo / PEV2
- Home: https://explain.dalibo.com/
- About: https://explain.dalibo.com/about
- Useful patterns: JSON/text plan input, sample plans, local/standalone awareness, focused PostgreSQL plan visualization.
- PlanScope adaptation: use real curated scenarios instead of user-submitted plans; add dataset/index controls, guided learning, before/after experiment and run history.

The site recommends `EXPLAIN (ANALYZE, COSTS, VERBOSE, BUFFERS, FORMAT JSON)` for best results. It also offers a standalone option for users who do not want to upload plans. See the site itself: https://explain.dalibo.com/.

### pgMustard / pganalyze
- https://www.pgmustard.com/
- https://pganalyze.com/postgres-explain
- Useful patterns: tree view, important metrics surfaced per node, attention to loops and plan insights, contextual explanations.
- PlanScope adaptation: compact node cards + detailed inspector, and learning notes that avoid misleading operator labels.

### DBeaver SQL Editor
- https://dbeaver.com/docs/dbeaver/SQL-Editor/
- Useful patterns: clear editor/execution/plan separation, schema/object explorer, query history and workbench conventions.
- PlanScope adaptation: a focused, read-only curated SQL template surface, not a full database client.

## 2. Core technology documentation

### PostgreSQL EXPLAIN
- https://www.postgresql.org/docs/current/using-explain.html
- Primary authority for `EXPLAIN`, `EXPLAIN ANALYZE`, planner estimates, actual values, buffers and plan interpretation.
- Important: `EXPLAIN ANALYZE` actually executes the statement. That is why PlanScope must use known-safe SELECT templates and an isolated read-only runner role.

### React Flow
- https://reactflow.dev/
- Custom nodes: https://reactflow.dev/examples/nodes/custom-node
- Built-in components: https://reactflow.dev/learn/concepts/built-in-components
- MiniMap: https://reactflow.dev/api-reference/components/minimap
- TypeScript: https://reactflow.dev/learn/advanced-use/typescript
- Use for custom plan operator nodes, edges, fit/zoom controls and minimap. React Flow is a visualization layer; it does not parse or understand PostgreSQL plan semantics.

### Monaco Editor
- https://microsoft.github.io/monaco-editor/
- React wrapper: https://www.npmjs.com/package/@monaco-editor/react
- Use for syntax-highlighted display of curated query templates. Read-only by default.

### Apache ECharts
- https://echarts.apache.org/en/
- Features: https://echarts.apache.org/en/feature.html
- Use for execution duration, dataset scaling, estimate-versus-actual and buffer visualizations. Charts must represent actual values and include units/sample size.

## 3. Technical decisions

### Decision: Python/FastAPI instead of Node backend

Reason: PlanScope's server-side work is orchestration, seeding, PostgreSQL execution and JSON plan parsing. Python is a clear, teachable fit and adds language diversity to the portfolio. It should remain a normal modular API, not a complex distributed system.

### Decision: React Flow for plan visualization

Reason: Query plans are hierarchical node trees. React Flow provides a customizable node/edge canvas, controls, minimap and custom components. Use a deterministic tree layout. Do not force 3D visualization.

### Decision: Monaco is read-only for MVP

Reason: The SQL shown is the server-authored query template. A free-form editor that appears executable would mislead users and create a dangerous arbitrary SQL path. An editable SQL sandbox is explicitly out of scope.

### Decision: ECharts for supporting visualizations

Reason: Comparison charts and scale experiments are data-driven and benefit from accessible chart components. Use a plan tree for hierarchical operator structure, not a chart for everything.

### Decision: Two logical databases / separated roles

Reason: The app metadata should not be accessible to the restricted query runner. A disposable lab database allows safe index/data manipulation. Separate credentials enforce boundaries.

### Decision: no 3D plan graph

Reason: A query plan is a hierarchy. 3D depth adds occlusion and interaction complexity without adding semantic value. A polished 2D tree and contextual inspector communicate the plan more clearly.

### Decision: no arbitrary SQL in MVP

Reason: `EXPLAIN ANALYZE` executes the query. Fixed server-authored templates are safer, deterministic and easier to explain. The project is a learning workbench, not a hosted SQL playground.
