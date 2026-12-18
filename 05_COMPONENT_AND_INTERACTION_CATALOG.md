# 05 — Component Catalog and Interaction Contracts

## 1. Component architecture

Build reusable components around the workbench’s primary interactions. Do not create a huge generic design system. Keep components typed, cohesive and testable.

Suggested frontend directories:

```text
src/
├── app/                  # router, providers, app shell
├── components/
│   ├── shell/            # sidebar, header, breadcrumbs
│   ├── ui/               # buttons, badges, popovers, tabs, tooltips
│   ├── editor/           # SQL template viewer, parameter view
│   ├── plan/              # plan canvas, custom nodes, edges, controls
│   ├── inspector/         # selected-node detail panels
│   ├── metrics/           # metric cards and ECharts charts
│   ├── scenarios/         # scenario cards and controls
│   └── history/           # run history table
├── pages/
├── features/
├── services/              # API interface + mock and real adapters
├── types/                 # API and normalized plan types
├── fixtures/              # deterministic demo plan fixtures
├── hooks/
└── styles/                # tokens and global styles
```

## 2. App shell components

- `AppShell`: global frame and responsive layout.
- `PrimarySidebar`: navigation and expanded/collapsed states.
- `TopBar`: current page, sandbox badge, guided demo action.
- `SandboxStatus`: API/database availability; no connection secrets.
- `PageHeader`: title, description, actions.

## 3. Scenario components

- `ScenarioCard`: title, learning objective, table names, tags, launch action.
- `ScenarioSelector`: searchable scenario dropdown.
- `DatasetScaleControl`: 1K/10K/100K segmented options; selection marks result stale.
- `IndexProfileControl`: baseline vs scenario index profile; show exact index definition and caveat.
- `ScenarioParameters`: controlled typed parameters; no arbitrary SQL fragment input.
- `RunScenarioButton`: pending state, disabled state, spinner, error retry.
- `ScenarioSQLViewer`: Monaco-based read-only SQL, syntax highlighting, copy button, query parameter panel.

## 4. Plan graph components

### `PlanCanvas`

Responsibilities:
- Accept a normalized `PlanNode` tree.
- Convert it to React Flow nodes/edges.
- Use deterministic tree layout.
- Manage viewport/selection state.
- Render controls, background and optional minimap.
- Expose selected node ID to parent.

It must not calculate database plan semantics. The parser/normalizer owns semantics; the canvas owns visualization.

### Custom node: `PlanOperatorNode`

Compact card content:
- Operator type.
- Relation or index name when present.
- Actual rows and loops.
- Actual total time.
- Optional signal chips: estimate mismatch, buffer reads, many loops.

States:
- Default.
- Hover.
- Selected.
- Highlighted path.
- De-emphasized context.
- Focus/keyboard state.

No node should be colored “bad” by operator type alone. Use neutral colors by node family and explicit signal indicators for derived insights.

### `PlanEdge`

- Simple directional connector.
- Avoid labels on every edge unless relationship labels help learning.
- Highlight ancestor/descendant path on selection.
- Keep edge rendering legible for trees with many nodes.

### `PlanCanvasToolbar`

- Fit view.
- Zoom in/out.
- Reset viewport.
- Expand/collapse all.
- Orientation toggle (if stable).
- Highlight selector: row estimate differences / buffers / loops / selected path.

### `PlanLegend`

Explain operator family colors, selected state and signal chips. Include textual legend; do not rely solely on color.

## 5. Inspector components

- `NodeInspector`: panel container.
- `OperatorSummary`: operator name and plain-language summary.
- `NodeMetricGrid`: estimated rows, actual rows, loops, startup/total time, cost, buffers.
- `EstimateComparison`: estimated vs actual rows chart or bar. Derived ratio formula visible in tooltip.
- `BufferSummary`: shared/local/temp blocks if present.
- `RawNodeFields`: collapsed JSON field list for advanced users.
- `OperatorLearningLink`: opens relevant glossary content.

If a metric is absent in the PostgreSQL response, show “Not provided” or omit it; do not fabricate zero.

## 6. Metrics components

- `RunSummaryBar`: planning time, execution time, plan node count, buffers, dataset scale.
- `ExecutionComparisonChart`: baseline vs variant duration with run counts and summary statistic.
- `EstimateActualChart`: estimate vs actual rows for selected node.
- `DatasetScaleChart`: row count versus execution time across measured scales.
- `PlanChangeSummary`: node types/structural differences.
- `BenchmarkRunTable`: individual run measurements.

Charts must show units, axes, tooltips, and sample size. Do not truncate axes in a misleading way. Use ECharts with responsive behavior and accessible text summaries.

## 7. Compare components

- `RunPairSelector`: choose baseline and variant runs.
- `CompareHeader`: verify compatible scenario/scale/version.
- `SplitPlanView`: two canvases with synchronized selection/zoom as optional settings.
- `MatchedNodeInspector`: comparison for confidently matched nodes.
- `PlanDiffList`: inserted/removed/changed operator summary.
- `MetricDeltaCard`: absolute and percentage delta, with sign/context explained.

When matching is ambiguous, show a caveat rather than inventing correspondence.

## 8. General interaction behavior

- All buttons perform a real action.
- All controls have keyboard focus state.
- Tooltip content is available on keyboard focus, not only hover.
- Loading operations prevent duplicate submissions.
- On a failed run, preserve the last successful result but clearly show its configuration as stale/previous.
- Do not silently update selected scenario while retaining an unrelated plan result.
- Use toast notifications only for small confirmations; use inline panels for meaningful failures.
- Keep long-running preparation state explicit.

## 9. Typed contract separation

Frontend types should include:
- `ScenarioSummary`.
- `ScenarioDetail`.
- `RunRequest`.
- `RunResponse`.
- `PlanNode`.
- `PlanMetrics`.
- `ExperimentSummary`.
- `ComparisonResponse`.

Keep a single API adapter interface. Provide `mockPlanScopeApi` for Claude’s design pass and `realPlanScopeApi` for Antigravity’s integration. Components must not import fixture data directly. This is essential to make the UI replaceable without rewriting the components.

## 10. Suggested component acceptance tests

- Selecting a plan node updates the inspector.
- Selecting a node highlights its parent/child path without changing raw plan data.
- Fit-view includes all visible nodes.
- Collapsing a subtree hides descendants but does not delete them from the underlying plan artifact.
- Missing metrics show absent state, not zero.
- Changing scale/index profile marks previous result stale.
- Compare view warns on mismatched scenario/scale/version.
- A fixture is explicitly labelled as sample/demo data.
