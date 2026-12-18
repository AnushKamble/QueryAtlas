# 02 — Information Architecture, Navigation and Page Map

## 1. Navigation model

PlanScope should feel like a focused engineering workbench. Avoid a sprawling SaaS admin template. The main task is experimenting with a scenario and exploring its actual query plan.

### Primary sidebar

1. **Query Lab** — main workspace and default route.
2. **Scenarios** — curated experiments and learning objectives.
3. **Compare** — compare two saved runs or current baseline/indexed runs.
4. **Experiments** — history of previous executions.
5. **Learn** — operator glossary and guided concepts.

Bottom utility area:
- Database status / sandbox health.
- Theme preference (dark default; light optional if implemented well).
- Settings / about.

### Routes

| Route | Page | Purpose |
|---|---|---|
| `/` | Overview | Product entry, quick start, recent experiment, guided demo |
| `/lab` | Query Lab | Main interactive workspace |
| `/scenarios` | Scenario Library | Browse and choose fixed query scenarios |
| `/scenarios/:scenarioId` | Scenario detail | Learning objective, schema, SQL, controls |
| `/compare/:leftRunId/:rightRunId` | Compare Runs | Side-by-side execution plans and metrics |
| `/experiments` | Experiment History | Search/filter saved runs |
| `/experiments/:runId` | Experiment Detail | Reopen one run and inspect its plan |
| `/learn` | Learning Center | Concepts, glossary, guided lessons |
| `/learn/operators/:operatorType` | Operator guide | Explain a selected plan node type |
| `/settings` | Settings | Local environment, demo reset, display preferences |

Routes may be consolidated if the final frontend structure is simpler, but all essential workflows must remain accessible.

## 2. Global app shell

### Desktop

- Left rail: 64–72 px icon navigation, expandable to ~220 px.
- Top bar: 56–64 px with PlanScope wordmark, current workspace/sandbox badge, breadcrumbs and profile/demo indicator.
- Main canvas: uses available viewport height and avoids unnecessary nested scrolling.
- Context inspector: right-side panel in the Query Lab, approximately 320–380 px, collapsible.

### Tablet

- Sidebar collapses to icons or a drawer.
- Inspector becomes a slide-over panel.
- Query controls wrap into a compact row.
- Plan tree remains scrollable and zoomable.

### Mobile

The product is desktop-first because plan trees and code editors need space. Mobile must still show scenario summaries, run metrics, plan tree in a scrollable container, and node details in a bottom sheet. Do not attempt to squeeze the full three-column desktop layout into a narrow screen.

## 3. Page hierarchy

### Overview

Purpose: orient a first-time user and get them into a guided experiment quickly.

Primary content:
- Hero title: “Understand what PostgreSQL actually does.”
- Primary CTA: “Open Query Lab”.
- Secondary CTA: “Explore scenarios”.
- Guided demo card: one-click load of a pre-seeded scenario.
- Three scenario cards with lesson descriptions.
- Recent experiments (empty state for a new user).
- Sandbox status strip.

### Query Lab

This is the product's core. It should receive the majority of design and engineering effort.

Three main working regions:
- Scenario/control rail (left, 240–280 px).
- Main editor + plan canvas (center, flexible).
- Node inspector (right, 320–360 px, collapsible).

Main regions can resize/collapse on desktop. Use tabs/stacked panels when space is constrained.

### Scenario Library

Browse cards by concept: index selectivity, joins, aggregation, filtering, estimates versus actuals.
Each card displays:
- Name.
- One-sentence question.
- Concepts covered.
- Recommended dataset size.
- Difficulty (Beginner / Intermediate; avoid inflated levels).
- “Open scenario” action.

### Compare

Two synchronized plan canvases, baseline vs variant. The comparison summary sits above the canvases. Selecting a corresponding node should show a matched-node comparison only when the parser can establish a reasonable structural match. Otherwise say “No confident counterpart found”.

### Experiment History

Table/list of runs with scenario, dataset scale, index profile, duration, plan summary and created time. Filters by scenario and date; clicking opens the run detail.

### Learn

Operator glossary and short guided lessons. Each lesson should connect a concept to a real sample plan, not be a long textbook page. Use “what to notice” callouts, operator cards and quick checks.

### Settings

Local demo status, PostgreSQL version, app/API version, seed reset, theme and reduced motion. Do not expose database passwords or raw connection strings.

## 4. Primary navigation journeys

### First-time recruiter / visitor

`Overview → Start guided demo → Query Lab → Run scenario → Explore plan node → Compare index profile → See learning note`

Target: meaningful interaction in less than 60 seconds.

### Learner

`Scenarios → Select concept → Read objective → Run baseline → Inspect plan → Toggle index profile → Run variant → Compare → Open glossary`

### Returning user

`Experiments → Select previous run → Inspect plan → Duplicate configuration → Re-run`

## 5. Global states

Every major page must support:
- Initial loading.
- Empty state.
- Recoverable error with retry.
- Database unavailable / sandbox not ready.
- Request running / cancellation if supported.
- Stale result indication when controls change after a run.
- Success state with run ID and metadata.

If the user changes the scenario, data size or index profile after a run, mark the existing result as “previous configuration” until rerun. Do not display old plan data as if it belongs to the new selection.
