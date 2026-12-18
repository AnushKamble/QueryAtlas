# 03 — Visual Design System, UX Principles and Reference Products

## 1. Design intent

PlanScope should look like a premium developer tool: dense enough for real technical work, but calm and approachable enough for learning. The query-plan canvas is the visual centerpiece. Use a refined dark interface as the default because code editors and plan canvases benefit from strong contrast, but do not make everything neon or glow-heavy.

The product should feel closer to a focused database workbench than a generic analytics dashboard.

## 2. Reference products and what to learn from them

These are design references, not templates to copy. Reuse general interaction patterns and information hierarchy; create an original PlanScope identity, icons, copy, layout details and styling.

### explain.dalibo / PEV2 — PostgreSQL plan visualizer

Reference: https://explain.dalibo.com/ and https://explain.dalibo.com/about

Useful patterns:
- A direct path from a plan artifact to a visualized tree.
- Clear distinction between plan input and plan visualization.
- A sample-plan entry point for first-time users.
- Local/standalone thinking for sensitive plan data.
- Emphasis on JSON `EXPLAIN` output as a useful format.

PlanScope goes further by generating plans from curated live scenarios, adding a guided learning layer, controlled index experiments, dataset scaling and saved comparisons. The current explain.dalibo site also recommends `EXPLAIN (ANALYZE, COSTS, VERBOSE, BUFFERS, FORMAT JSON)` for rich plan inspection. [Source](https://explain.dalibo.com/).

### pgMustard — plan insight hierarchy

Reference: https://pganalyze.com/postgres-explain and https://www.pgmustard.com/

Useful patterns:
- A plan tree that highlights the most important node facts.
- A selected-node inspector rather than forcing every statistic into the tree.
- Attention to loops and repeated nested-loop execution.
- Explanations that reduce noise and avoid misleading “bad node” labels.

PlanScope should borrow the principle of progressive disclosure: concise node cards in the canvas, detailed metrics in the inspector. Be careful not to mark a sequential scan as inherently bad; context and selectivity matter. pgMustard describes its plan tree as highlighting important node facts, including repeated nodes from nested loops. [Source](https://pganalyze.com/postgres-explain).

### DBeaver — SQL workbench conventions

Reference: https://dbeaver.com/docs/dbeaver/SQL-Editor/

Useful patterns:
- Editor area separated from result/plan area.
- Schema and object explorer on the side.
- Query tabs / history patterns.
- Clear execution controls.
- Familiar query-workbench information hierarchy.

PlanScope is not a full SQL client. Adopt the workbench clarity, but limit execution to curated server-defined scenarios. [Source](https://dbeaver.com/docs/dbeaver/SQL-Editor/).

### Monaco Editor — code editing surface

Reference: https://microsoft.github.io/monaco-editor/ and https://github.com/microsoft/monaco-editor

Use Monaco for a polished SQL display surface with syntax highlighting, line numbers, formatting and copy action. In the MVP, set it read-only or explicitly label it as a scenario query template. Do not make it look executable if the server does not accept arbitrary SQL. [Source](https://github.com/microsoft/monaco-editor).

### React Flow — interactive plan canvas

Reference: https://reactflow.dev/

Use custom nodes, edge styling, viewport controls, minimap, fit-to-view and node selection. React Flow has custom node types, controls and minimap components that suit an interactive plan tree. [Custom nodes](https://reactflow.dev/examples/nodes/custom-node), [built-in components](https://reactflow.dev/learn/concepts/built-in-components), [minimap](https://reactflow.dev/api-reference/components/minimap).

### Apache ECharts — analytical charts

Reference: https://echarts.apache.org/en/

Use ECharts for latency comparisons, estimate-versus-actual rows, buffer bars and dataset scale trends. It supports a broad range of interactive chart types and Canvas/SVG rendering. [Features](https://echarts.apache.org/en/feature.html).

## 3. Color system

Use CSS variables/tokens, not scattered hex values.

Suggested dark palette (adjust after actual design exploration):

- App background: `#0B0E14` (near-black blue/charcoal).
- Sidebar: `#10151F`.
- Primary surface: `#151C28`.
- Elevated surface: `#1B2533`.
- Border: `#2A3647`.
- Primary text: `#E8EDF5`.
- Secondary text: `#A4B0C0`.
- Muted text: `#748195`.
- Primary accent: cool indigo/blue `#7C9CFF`.
- Secondary accent: cyan `#58C7D9`.
- Positive/healthy: teal/green `#48C9A0`.
- Caution: amber `#E9B566`.
- Error: muted coral `#F07878`.

Color semantics:
- Accent: active navigation, primary CTA and selected elements.
- Teal: completed/successful state, not generic decoration.
- Amber: caution, estimate discrepancy, or an explanatory warning.
- Coral: execution error or safety failure.
- Neutral blue/slate: normal plan nodes.

Do not use color alone to communicate status; include labels/icons/text and accessible contrast.

## 4. Typography

- Product/UI: Inter, Geist Sans, or system sans stack.
- SQL/code/technical IDs: JetBrains Mono or system monospace.
- Use a restrained type scale: 12/13 px metadata, 14 px default interface, 16 px body, 20–24 px section headings, 28–36 px page headings.
- Avoid oversized marketing typography inside the workbench.
- Numeric metrics should use tabular numerals.

## 5. Layout and spacing

- 8 px spacing base.
- Cards use restrained 10–14 px radius; controls 7–10 px radius.
- Avoid excessive card nesting.
- Main workbench should use full available height beneath the top bar.
- Keep panel headers compact and content dense enough for real database metrics.
- Use resizable/collapsible side panels only if interaction remains simple and stable.

## 6. Motion and feedback

- Short, subtle hover/focus transitions.
- Node selection highlight should be immediate and clear.
- Plan loading can use skeleton nodes or a subtle progress indicator.
- Do not animate query-plan nodes as if they are a live execution trace unless that is genuinely what is being measured.
- Respect `prefers-reduced-motion`.
- Use motion to explain state changes, not to decorate.

## 7. Visual graph language

The plan is a tree of PostgreSQL plan nodes, usually displayed from root operation toward child inputs.

Recommended visual mapping:
- Node card title: PostgreSQL `Node Type` (e.g. Hash Join, Seq Scan).
- Subtitle: relation/index name when present.
- Small metric row: actual rows, loops, actual total time.
- Secondary signals: estimated rows, buffer hits/reads, rows removed by filter.
- Border/accent: selected state or a specific insight category.
- Edge direction: parent-to-child hierarchy, labelled only where the relationship is known and useful.

Do not label nodes “bad” based solely on operator type. A sequential scan may be the correct plan. Use language like “large share of observed node time”, “estimate differs from actual”, or “many loops” only when supported by raw fields and transparent derived rules.

## 8. 2D vs 3D decision

Do not use a 3D graph in the main plan explorer. A PostgreSQL execution plan is a hierarchical operator tree, and 3D depth would make node selection, labels, edges and screenshots harder to understand. Use a crisp 2D tree with excellent spacing, custom node cards, minimap, detail inspector and meaningful comparison. Use ECharts for secondary charts. A small decorative depth effect is not worth reducing legibility.

## 9. Responsive design

Desktop is the primary target at 1440×900 and 1280×800. Also verify 1024×768, tablet widths and 390 px mobile. On small screens, panels become tabs/drawers; the graph canvas must remain usable with touch/zoom. Do not hide essential metrics behind hover-only interactions.

## 10. Design quality bar

The interface must not look like an unmodified admin template. Give PlanScope a recognizable product identity through its query-lab layout, custom operator nodes, selected-node inspector, scenario controls, plan comparison and inline learning explanations.
