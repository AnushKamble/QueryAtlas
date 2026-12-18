# 00 — Product Brief, Vision, Scope and Constraints

## 1. Product definition

**PlanScope** is an interactive PostgreSQL query-plan learning workbench. It helps developers understand how PostgreSQL executes a query, what each plan operator does, how row estimates compare with actual observations, and how indexes and dataset size can change a plan.

The core experience is an experiment loop:

1. Select a curated query scenario.
2. Choose a dataset size.
3. Enable or disable a predefined index configuration.
4. Run the scenario against an isolated PostgreSQL sandbox.
5. Inspect the actual JSON execution plan as a visual tree.
6. Select plan nodes to learn what they mean.
7. Compare the plan and measured results against another configuration.
8. Save the experiment and revisit it.

This is a teaching product. It is not intended to be a general SQL client, production query monitor, hosted database platform, or automatic index-advisor product.

## 2. Target users

### Primary: students and early-career developers

They understand basic SQL but find raw `EXPLAIN` output difficult to read. They need a guided way to connect SQL concepts with actual execution behavior.

### Secondary: developers learning PostgreSQL performance

They want to experiment with indexes, joins, filters, table sizes and planner decisions without risking a real database.

### Recruiter / demo visitor

They may spend only two to four minutes in the app. They should be able to launch a preloaded experiment and understand the visual result without creating an account or reading a long manual.

## 3. Product promise

PlanScope makes real PostgreSQL execution behavior easier to inspect and learn. It visualizes real plan data and explains selected fields; it does not fabricate optimization advice or guarantee an index will improve a query.

## 4. Distinctive value

- **Live plan tree:** the actual PostgreSQL plan becomes an interactive, navigable visual structure.
- **Index experiment:** users compare the same fixed query under a controlled index configuration.
- **Scale experiment:** users observe how different data volumes can change planner choices.
- **Node inspector:** selecting a plan node reveals operator type, relation/index, estimates, actual rows, loops, timing, and buffers where supplied.
- **Learning layer:** concise explanations help users understand operators and common interpretation pitfalls.
- **Reproducibility:** each run records scenario, seed, dataset size, index profile, PostgreSQL version, and environment metadata.

## 5. MVP scope

### P0 — Must ship

1. Product shell and guided demo entry.
2. Scenario library with at least three curated scenarios.
3. Deterministic dataset sizes: 1,000, 10,000 and 100,000 rows in the relevant base table(s). 500,000 is optional after profiling.
4. Controlled index profiles: baseline/no optional index and recommended scenario-specific index profile.
5. Server-side execution of fixed, parameterized, read-only scenario queries.
6. `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT JSON)` capture.
7. Plan parser with a typed normalized representation.
8. Interactive plan tree canvas with node selection, zoom, fit, collapse/expand, and minimap/overview where useful.
9. Node details inspector.
10. Before/after comparison for the same scenario and dataset size.
11. Execution summary charts and key counters.
12. Scenario-specific educational explanations.
13. Experiment history stored in the metadata database.
14. Local Docker Compose environment and one-command seed/setup instructions.
15. Tests, benchmarks, documentation and recruiter demo mode.

### P1 — Good additions if time allows

- More query scenarios.
- Compare two or three saved runs.
- Export an experiment as JSON/Markdown.
- Guided lessons with annotations on actual plan nodes.
- A row-estimate discrepancy view.
- A small benchmark history chart for repeated runs.
- Keyboard shortcuts for common workbench actions.

### Explicitly out of scope

- Arbitrary SQL execution from the browser.
- Connecting to user-supplied production databases.
- User-managed database credentials.
- DDL beyond server-authored allowlisted sandbox index operations.
- Automatic index creation on real user schemas.
- AI-generated index advice or LLM chat.
- Query workload monitoring / `pg_stat_statements` ingestion.
- Multi-tenant SaaS or authentication in the MVP.
- Distributed architecture, Kafka, Redis, Kubernetes or microservices.
- 3D execution-plan graphs. Query plans are hierarchical structures; a clear 2D tree is more legible and semantically faithful.

## 6. Product behavior principles

1. **Truth over theater.** All plan node properties come from PostgreSQL JSON output. Demo fixtures must be labelled as demo fixtures until a real query is run.
2. **No guaranteed optimization.** An index can be unused or even be a poor choice for broad scans. The tool must teach this nuance.
3. **Explain evidence.** Every highlighted metric or insight must point to actual fields or a transparent calculation.
4. **Keep the sandbox safe.** Only server-authored query templates run. The client selects a scenario and supported parameters, not arbitrary SQL.
5. **Teach, don't overwhelm.** Reveal detailed statistics progressively: summary first, expert fields on demand.
6. **Reproducible experiments.** Record enough context to explain why repeated results may differ.
7. **UI is a core product feature.** The primary pages must feel like a polished database workbench, not a generic CRUD dashboard.

## 7. Key user stories

- As a learner, I can select a scenario and understand what question the query is answering.
- As a learner, I can change a dataset size and run the same scenario.
- As a learner, I can toggle a supported index profile and compare the plans.
- As a learner, I can click a plan node and understand its role and statistics.
- As a learner, I can identify a large estimate-versus-actual row discrepancy.
- As a learner, I can see why a sequential scan can be correct for a small table or broad query.
- As a visitor, I can load a guided demo without credentials or uploading data.
- As a developer, I can reproduce an experiment from its saved scenario configuration.

## 8. Success criteria

- A new visitor can run the guided demo in under one minute without setup.
- The main plan view clearly represents the exact parent/child tree returned by PostgreSQL.
- A user can compare a baseline and indexed run without losing scenario or dataset consistency.
- Important plan fields are correctly labelled and not misrepresented.
- The application never executes arbitrary client-provided SQL.
- Core screens work at laptop and tablet widths; the essential experience remains usable on narrow screens.
- Benchmarks are reproducible and include environment/workload details.
