# 04 — Page-by-Page UI Specification

This document is the detailed visual and interaction contract for Claude. Each page must be implemented as a working frontend against typed fixtures. The mock data must be explicitly identified in development mode and must match the real API contract.

## 1. App shell

### Desktop layout

- Left navigation rail, 68 px collapsed / ~220 px expanded.
- Top bar, 60 px.
- Main content fills remaining viewport height.
- Query Lab uses a three-column workspace.
- A thin sandbox status indicator remains visible globally: “Local PostgreSQL sandbox · Ready” or current state.

### Top bar content

- PlanScope wordmark/icon.
- Breadcrumb or current page title.
- Active sandbox/version badge (e.g. PostgreSQL 16; fixture mode in UI design pass).
- “Guided demo” action.
- Help/keyboard shortcuts.
- User avatar is unnecessary; do not pretend user accounts exist.

### Navigation

Use icon + label for expanded state. Active state should be clearly visible. Links: Query Lab, Scenarios, Compare, Experiments, Learn. Settings at bottom.

## 2. Overview page (`/`)

### Goal
Give the visitor a fast orientation and a clear first action. Do not turn this into a marketing landing page with huge hero whitespace. It should immediately show the application’s working purpose.

### Layout

1. Header: “See how PostgreSQL chooses a query plan.” Supporting text: “Run a controlled scenario, inspect the real plan, and compare what changes when data or indexes change.”
2. Primary action: `Start guided experiment`.
3. Secondary action: `Browse scenarios`.
4. “Continue learning” or “Recent experiments” panel.
5. Three scenario cards (Customer lookup, Category selectivity, Order summary join).
6. Compact metrics/value strip: curated scenarios, supported dataset scales, local sandbox status. Avoid fake numeric claims in production; use actual counts or neutral labels.
7. A small preview of a real sample plan tree.

### Interactions

- Guided demo loads a known scenario and navigates to `/lab?scenario=...&demo=1`.
- Scenario card opens its scenario details / Query Lab.
- Sandbox status opens settings/diagnostics.

### States

- First run: no history; show guided demo.
- Returning user: recent runs.
- Backend unavailable: clear warning and retry action.

## 3. Query Lab (`/lab`) — the hero page

This page receives the greatest UI effort. At desktop, use:

- Left scenario/control rail: 250 px.
- Center work area: flexible, at least 600 px.
- Right inspector: 340 px, collapsible.

### 3.1 Workbench header

- Scenario title and short learning objective.
- Scenario breadcrumb/category.
- Run status chip: Ready / Preparing data / Running / Complete / Error.
- Last run timestamp or “Not run yet”.
- `Run scenario` primary button.
- Overflow actions: reset scenario, save experiment, copy scenario link if supported.

### 3.2 Left rail — experiment controls

Sections:

**Scenario**
- Scenario selector (three curated scenarios).
- Brief description and learning focus.
- “What you will learn” expandable note.

**Dataset scale**
- Segmented control: 1K / 10K / 100K; 500K may be optional.
- Display actual row counts for relevant tables, not only a single abstract number.
- Changing scale marks current results stale until rerun.

**Index configuration**
- Baseline profile (optional scenario index disabled).
- Indexed profile (scenario’s allowlisted index enabled).
- Display index name and columns.
- Short note describing the expected lesson, not guaranteed outcome.
- Changing profile marks current plan stale.

**Query parameters**
- Only controlled, validated parameters relevant to scenario (e.g. customer segment/date range/category selectivity preset).
- Avoid exposing raw free-form SQL parameters.

**Experiment notes** (optional)
- Short text note saved with run; length-limited.

### 3.3 Center top — SQL panel

- Tab title `SQL`.
- Monaco editor surface, read-only for MVP.
- Syntax-highlighted fixed query template.
- Copy SQL action.
- Query explanation toggle: “Why this query?”
- Show bound parameter values in a separate small panel; do not interpolate unsafe values into SQL text as executed source.
- A visible `Curated scenario query` badge so users know arbitrary SQL is not executed.

If the editor appears editable for visual polish, it must still be disabled/read-only and clearly labelled. Do not mislead users into thinking modified text will run.

### 3.4 Center lower — plan explorer

- Tab strip: `Plan`, `Metrics`, `Raw JSON`.
- Plan tab contains React Flow tree.
- Canvas top toolbar: fit view, zoom in/out, reset, collapse/expand, layout direction (top-down/left-right) if stable, highlight mode menu.
- Use custom operator cards with node type, relation/index label, and a compact 2–3 metric summary.
- Selected node receives visible border and focus treatment.
- Child edges show parent/child hierarchy.
- A small minimap can be toggled. It should not obscure the selected node.
- Plan canvas has a legend and a `How to read this` affordance.

### 3.5 Right inspector

Default before selection: “Select a plan node to inspect its operation.” Provide a small guide to node types.

When selected, show:
- Node type and relation/index.
- Brief plain-language explanation from static local glossary content.
- Actual rows vs estimated rows.
- Estimate discrepancy indicator using a defined ratio with careful wording.
- Actual startup/total time and loops where available.
- Planner cost (label clearly as planner cost units, not milliseconds).
- Buffer hits/reads/temp blocks where available.
- Rows removed by filter where present.
- Raw fields expand/collapse.
- “View operator guide” link to Learn page.

### 3.6 Bottom summary strip

Show only metrics from the current run:
- Planning time.
- Execution time.
- Plan node count.
- Total buffers or shared read/hit summary if present.
- Dataset rows.
- Index profile.

Never mix client API duration with database execution time under the same label.

### 3.7 Query Lab interaction sequence

1. Choose scenario.
2. Choose scale.
3. Choose index profile.
4. Click Run.
5. Show preparation state if dataset needs seeding/index creation.
6. Show execution progress and disable conflicting controls.
7. Render actual plan and metrics.
8. Select a plan node; inspector updates.
9. Select Metrics tab to view comparisons/estimates.
10. Save run or start a comparison.

### 3.8 Error and stale states

- If dataset preparation fails, show the failed stage and retry.
- If query times out, preserve prior run but label it previous; show timeout detail.
- If no result exists, show a purposeful empty plan canvas with “Run scenario to generate a real plan”.
- If controls change after a run, show `Configuration changed — rerun to refresh plan`.
- Do not render demo fixture values as if newly measured.

## 4. Scenario Library (`/scenarios`)

- Search and filter by concept: index, join, selectivity, aggregation, row estimates.
- Three large featured cards.
- Each card: title, what question it explores, tables involved, default dataset, concepts, approximate duration (not benchmark guarantee), difficulty.
- Card action: `Explore scenario`.
- Scenario detail drawer/page shows schema preview, query template preview, expected learning questions and controls.

## 5. Compare Runs (`/compare` or `/compare/:left/:right`)

### Layout

- Header with scenario, scale, PostgreSQL version and two run identifiers.
- Summary band: execution time, planning time, buffer stats, index profile.
- Main area: left and right plan trees, equal visual width.
- Node selection can link structural counterpart nodes if match confidence is adequate.
- Lower comparison panel: plan differences, operator additions/removals, estimates vs actual, key metric delta.

### Comparison correctness

- Compare same scenario and same dataset scale for index experiments by default.
- Warn if PostgreSQL versions, scale, or query parameters differ.
- Plan node mapping across different trees is heuristic; label uncertain mapping.
- Do not claim a precise per-node delta when node correspondence is ambiguous.
- Show “No comparable node” when appropriate.

### UI controls

- Toggle synchronized zoom.
- Toggle synchronized node selection.
- Focus differences.
- Swap baseline/variant.
- Open each run in full Query Lab.

## 6. Dataset Scale Lab (`/scenarios/:scenarioId` or dedicated tab)

- Scale selector with 1K / 10K / 100K rows.
- Explain which base tables are scaled.
- Seed status/progress.
- Run selected scenario across scales (sequentially, bounded) and chart execution duration vs row count.
- Display actual plan node changes as a compact timeline/table.
- Clearly disclose that hardware/cache/statistics affect timings.
- This can be P1 if time; MVP can rely on scale control in Query Lab.

## 7. Experiment History (`/experiments`)

- Search by scenario.
- Filter by scale/index profile/date.
- Table/list columns: scenario, created, dataset scale, index profile, execution time, plan node count, PostgreSQL version.
- Clicking a run opens detail view with plan and full metadata.
- Support duplicate configuration / rerun.
- No fake “team activity” or user analytics.

## 8. Learning Center (`/learn`)

The learning layer is a differentiator. Keep it concise and tied to actual app content.

Sections:
- How PostgreSQL plans a query.
- Sequential Scan vs Index Scan.
- Index Selectivity.
- Nested Loop, Hash Join, Merge Join.
- Sort and Aggregate.
- Estimated rows vs actual rows.
- Buffers: hit/read/temp.
- Planner cost vs elapsed time.

Each article uses:
- Plain-language explanation.
- Small illustrative SQL fragment.
- A relevant plan node sample.
- “What to notice” bullets.
- Common misconception callout.
- `Try this scenario` CTA.

Do not generate an AI tutor in the MVP. All learning text is authored, reviewed and deterministic.

## 9. Settings / Diagnostics (`/settings`)

- App/API status.
- PostgreSQL version and connection status (no secrets).
- Sandbox database state.
- Seed reset control with confirmation.
- Demo data reset.
- Theme and reduced motion.
- Frontend/backend version if available.

## 10. Visual demo walkthrough

The UI must make this 2-minute path simple:

1. Click “Start guided demo”.
2. Land on Customer Orders scenario, 100K scale, baseline index profile.
3. Click Run and see real plan appear.
4. Click Sequential Scan node and inspect fields.
5. Switch to indexed profile and run again.
6. Click Compare and see both plans side by side.
7. Open the learning note explaining why the plan changed (or why it did not).

The demo should not depend on user sign-up or uploading a database.
