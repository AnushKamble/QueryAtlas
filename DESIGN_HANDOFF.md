# PlanScope Frontend — Design & Engineering Handoff

## 1. Overview

This handoff documents the completed **PlanScope** frontend (`frontend/`), built with **React 19 + TypeScript + Vite**. All pages and interactions run against deterministic, typed PostgreSQL 16 plan fixtures via the `PlanScopeApi` adapter interface (`MockPlanScopeApi`), with zero live database or backend code included.

All mock results are explicitly labeled `DEMO FIXTURE` / `MOCK MODE` in the UI.

## 2. Design Tokens & Visual System

Defined in [`frontend/src/styles/tokens.css`](frontend/src/styles/tokens.css) and [`frontend/src/styles/global.css`](frontend/src/styles/global.css):

- **Themes:** Dark workbench default (`[data-theme="dark"]`) and optional Light mode (`[data-theme="light"]`), persisted in `localStorage` via `PreferencesProvider`.
- **Core Palette (Dark):**
  - `--bg-app`: `#0b0e14`
  - `--bg-sidebar`: `#10151f`
  - `--bg-surface`: `#151c28`
  - `--bg-elevated`: `#1b2533`
  - `--border-default`: `#2a3647`
  - `--accent-primary`: `#7c9cff`
  - `--accent-secondary`: `#58c7d9`
  - `--status-success`: `#48c9a0`
  - `--status-caution`: `#e9b566`
  - `--status-error`: `#f07878`
- **Operator Family Accents (neutral, never "good/bad"):**
  - `--op-scan`: `#58c7d9` (Seq Scan, Index Scan, Bitmap Heap/Index Scan)
  - `--op-join`: `#7c9cff` (Nested Loop, Hash Join, Merge Join)
  - `--op-sort`: `#a78bfa` (Sort, Aggregate, Limit)
  - `--op-other`: `#8b9bb4` (Hash, etc.)
- **Typography:** `Inter` for UI, `JetBrains Mono` for SQL, paths, and tabular metrics (`tabular-nums`).
- **Accessibility:** Keyboard focus rings (`:focus-visible`), `prefers-reduced-motion` + user reduced-motion toggle, accessible `Outline` tree view in `PlanCanvas`, and data tables accompanying ECharts visualizations.

## 3. Routes Implemented

Defined in [`frontend/src/App.tsx`](frontend/src/App.tsx):

| Route | Component | Purpose |
|---|---|---|
| `/` | `OverviewPage` | Product entry, guided demo CTA, 3 scenario cards, sample plan preview, recent runs |
| `/lab` | `QueryLabPage` | Primary 3-column workbench (controls, read-only Monaco SQL, React Flow plan canvas, ECharts metrics, raw JSON, node inspector) |
| `/scenarios` | `ScenariosPage` | Searchable & concept-filterable Scenario Library |
| `/scenarios/:scenarioId` | `ScenariosPage` | Schema preview, fixed SQL template, learning objectives & cautions |
| `/compare` & `/compare/:leftRunId/:rightRunId` | `ComparePage` | Side-by-side plan canvases, compatibility warnings, metric deltas, ECharts comparison, structural node match confidence |
| `/experiments` | `ExperimentsPage` | Filterable run history table |
| `/experiments/:runId` | `ExperimentsPage` | Saved run detail with plan tree & inspector + reopen in Query Lab |
| `/learn` | `LearnPage` | Authored core concept articles + PostgreSQL operator glossary |
| `/learn/operators/:operatorType` | `LearnPage` | Detailed operator guide linked from Node Inspector |
| `/settings` | `SettingsPage` | Sandbox diagnostics (no secrets), theme/reduced-motion toggles, confirmed reset actions |

## 4. Key Components

- **Shell:** [`AppShell.tsx`](frontend/src/components/shell/AppShell.tsx) — collapsible left rail (`68px` / `220px`), mobile drawer, top bar with Guided Demo action and `?` keyboard shortcuts modal.
- **SQL Viewer:** [`ScenarioSQLViewer.tsx`](frontend/src/components/editor/ScenarioSQLViewer.tsx) — read-only `@monaco-editor/react` SQL surface, `Curated scenario query` lock badge, `Why this query?` toggle, bound parameters strip.
- **Plan Tree:** [`PlanCanvas.tsx`](frontend/src/components/plan/PlanCanvas.tsx), [`PlanOperatorNode.tsx`](frontend/src/components/plan/PlanOperatorNode.tsx), [`planLayout.ts`](frontend/src/components/plan/planLayout.ts) — deterministic 2D tree layout (`TB` and `LR`), custom operator cards, minimap, fit/zoom (`F` shortcut), collapse/expand subtrees, node search, highlight modes (`selected_path`, `estimate_mismatch`, `loops`, `shared_reads`), legend, and accessible `Outline` toggle.
- **Node Inspector:** [`NodeInspector.tsx`](frontend/src/components/inspector/NodeInspector.tsx) — plain-language summary, transparent derived insights, Estimated vs Actual row bar with formula, metrics grid (costs labeled `cost units`, missing fields rendered as `Not provided`), buffers, and collapsible raw JSON fields.
- **Charts:** [`PlanCharts.tsx`](frontend/src/components/metrics/PlanCharts.tsx) — Apache ECharts bar charts for Estimated vs Actual rows and Actual Total Time (ms), paired with an accessible metrics table.

## 5. API Adapter Contract for Antigravity

All UI components import `planScopeApi` from [`frontend/src/services/planScopeApi.ts`](frontend/src/services/planScopeApi.ts). Components never import fixtures directly.

- **Interface:** `PlanScopeApi` in [`frontend/src/types/planscope.ts`](frontend/src/types/planscope.ts)
- **Mock Implementation:** `MockPlanScopeApi` in [`frontend/src/services/mockPlanScopeApi.ts`](frontend/src/services/mockPlanScopeApi.ts)
- **Real Implementation Scaffold:** `RealPlanScopeApi` in [`frontend/src/services/planScopeApi.ts`](frontend/src/services/planScopeApi.ts)

To switch to the FastAPI backend:
1. Set `VITE_USE_REAL_API=true` (and optionally `VITE_API_BASE_URL=http://localhost:8000/api/v1`) in `.env`.
2. Ensure FastAPI endpoints match the `RealPlanScopeApi` paths:
   - `GET /api/v1/health`
   - `GET /api/v1/sandbox/status`
   - `GET /api/v1/scenarios`
   - `GET /api/v1/scenarios/{scenario_id}`
   - `POST /api/v1/scenarios/{scenario_id}/prepare`
   - `POST /api/v1/runs`
   - `GET /api/v1/runs/{run_id}`
   - `GET /api/v1/runs`
   - `POST /api/v1/compare`
   - `POST /api/v1/sandbox/reset`
   - `POST /api/v1/experiments/reset-demo`

## 6. Assumptions & Outstanding Work for Backend Integration

1. **No arbitrary SQL:** The frontend only sends `{ scenario_id, dataset_scale, index_profile, parameters, note }`. The backend must resolve `scenario_id` to server-authored SQL templates and allowlisted index DDL.
2. **Optional fields:** `PlanNode` optional metrics (`sharedReadBlocks`, `rowsRemovedByFilter`, `tempReadBlocks`, etc.) must remain `undefined`/`null` when absent from PostgreSQL JSON — never coerce missing fields to `0`.
3. **Compare matching:** `RealPlanScopeApi.compareRuns` expects `node_matches` with `confidence: 'high' | 'tentative' | 'none'` and `compatibility.warnings` when scenario, scale, PG version, or parameters differ.
4. **Bundle optimization:** Vite production build succeeds; Monaco and ECharts can be code-split via `manualChunks` in `vite.config.ts` if smaller initial bundle chunks are desired.
