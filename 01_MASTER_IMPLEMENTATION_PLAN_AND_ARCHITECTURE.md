# 01 — Master Implementation Plan and Architecture

## 1. Architecture overview

PlanScope is a single-user/local-first learning application with a React frontend, a FastAPI orchestration API, a metadata database, and an isolated PostgreSQL lab database. Keep the architecture modular but deliberately simple.

```mermaid
flowchart LR
  U[Browser / Learner] --> WEB[React + TypeScript UI]
  WEB --> API[FastAPI API]
  API --> META[(Metadata PostgreSQL)]
  API --> ORCH[Scenario Orchestrator]
  ORCH --> SEED[Deterministic Seeder]
  ORCH --> INDEX[Allowlisted Index Manager]
  ORCH --> RUN[Safe Query Runner]
  SEED --> LAB[(Isolated PostgreSQL Lab DB)]
  INDEX --> LAB
  RUN --> LAB
  RUN --> PARSER[EXPLAIN JSON Normalizer]
  PARSER --> META
  PARSER --> API
  API --> WEB
```

### Responsibility boundaries

- **React app:** navigation, query lab, visual plan tree, metrics, scenario learning content and experiment history. It never connects to PostgreSQL directly.
- **FastAPI:** validates requests, resolves scenario definitions, orchestrates seeding/index configuration, invokes the safe runner, normalizes plan output, stores run metadata, and serves typed responses.
- **Metadata database:** stores scenario definitions or references, experiment metadata, saved run summaries, benchmark records and optional notes. Avoid storing huge raw plan JSON repeatedly unless needed; store normalized plan and raw JSON with sensible size limits.
- **Lab database:** disposable synthetic tables and indexes used only for the curated scenarios. It is not a user database.
- **Seeder:** deterministic, server-authored data generation using fixed seeds and bulk loading.
- **Index manager:** executes only predefined DDL templates for known index profiles and known lab objects.
- **Query runner:** runs only server-authored, parameterized `SELECT` templates in a read-only transaction with timeouts and a restricted role.
- **Plan parser:** transforms PostgreSQL JSON into a stable typed tree. It must preserve the raw plan fields needed for advanced inspection.

## 2. Technology decisions

### Frontend

- React + TypeScript + Vite.
- Tailwind CSS or a small CSS-variable-based design system. Use one consistent styling system; do not mix several UI kits.
- `@xyflow/react` for the interactive plan tree and custom operator nodes. The plan itself is a tree, so use a top-down or left-to-right 2D hierarchy, not a 3D graph.
- `@monaco-editor/react` for a polished SQL display/editor surface. In MVP, queries are server-defined templates and the editor is read-only or clearly non-executable. Scenario inputs modify supported parameters through controls.
- Apache ECharts for execution comparison, dataset scaling and benchmark visualizations.
- Lucide icons for consistent interface iconography.
- React Router for route organization if the current app requires it.
- TanStack Query (optional but recommended) for API request/cache state; do not add a heavy global state tool unless necessary.

React Flow supports custom nodes, a minimap, controls, backgrounds and TypeScript node types. Use those capabilities for custom Postgres plan operators and a compact overview. See `14_REFERENCES_AND_TECHNICAL_DECISIONS.md`.

### Backend

- Python 3.12+ (pin the chosen minor version in the build configuration).
- FastAPI for REST APIs and OpenAPI docs.
- Pydantic v2 for request/response validation.
- psycopg 3 / connection pool for PostgreSQL interactions.
- SQLAlchemy is optional for metadata persistence; direct psycopg is acceptable if the repository remains small. Avoid using two DB access patterns without a clear reason.
- Alembic for metadata migrations if using SQLAlchemy or an Alembic-backed schema workflow.
- Pytest for unit/integration tests.

### Database and local infrastructure

- PostgreSQL 16 (pin exact image tag, not `latest`).
- Docker Compose for the local app, metadata DB and lab DB.
- Prefer two logical databases on one PostgreSQL instance for the MVP: `planscope_meta` and `planscope_lab`. Use separate roles and privileges. Separate containers can be introduced only if isolation/testing requires them.
- No Redis, message broker, or microservices in the MVP.

## 3. Database and role separation

Use distinct connection credentials for distinct jobs:

1. `planscope_meta_app`: CRUD over PlanScope metadata tables only.
2. `planscope_lab_runner`: read-only access to the curated lab schema and required functions only. No `CREATE`, `DROP`, `ALTER`, superuser, or write access.
3. `planscope_lab_admin`: used only by the server-side scenario provisioner for known seed/index operations. It is not exposed to the browser and must never accept arbitrary identifiers or SQL from API input.

For a simpler local Docker Compose setup, roles/databases can live inside one PostgreSQL container, but the privilege separation must still be real. The query execution route uses the runner connection only.

## 4. Core scenario engine

A scenario is a server-authored definition with:

- Stable scenario ID and display metadata.
- Learning objective.
- Query template ID (not client SQL).
- Allowed typed parameter ranges.
- Supported dataset sizes.
- Allowlisted index profiles.
- Expected plan features to observe (descriptive, not guaranteed exact plan node names on every PG version).
- Seed generator definition and deterministic seed.
- Safety timeout and statement budget.

The browser submits `{scenario_id, dataset_scale, index_profile, parameters}`. It never sends an arbitrary SQL string for execution.

The API resolves the scenario ID against a server-side registry, validates all fields, creates or prepares the selected dataset, applies the allowlisted index profile, runs `ANALYZE` on affected tables, then executes the fixed SELECT template using bound parameters.

If a scale or index configuration has already been prepared, it may be reused. A scenario reset must be deterministic and must not impact metadata tables.

## 5. End-to-end request flow

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as FastAPI
  participant S as Scenario Registry
  participant D as Lab DB
  participant P as Plan Parser
  participant M as Metadata DB
  B->>A: POST /api/v1/runs (scenario, scale, index profile)
  A->>S: Resolve + validate allowlisted scenario
  S-->>A: Fixed SQL template + seed/index instructions
  A->>D: Prepare dataset/index configuration if required
  A->>D: ANALYZE affected tables
  A->>D: Read-only transaction + EXPLAIN ANALYZE fixed SELECT
  D-->>A: JSON execution plan
  A->>P: Normalize and validate plan tree
  P-->>A: Typed plan + derived metrics
  A->>M: Persist run metadata and plan artifact
  M-->>A: Run ID
  A-->>B: Run result + plan tree + metrics
```

## 6. Scenario design

The first release should have three polished scenarios. They should each demonstrate a different planner lesson, not simply repeat an index lookup.

### Scenario A — Selective customer order lookup

- Tables: customers, orders.
- Query: fixed lookup/filter by customer and date range, with fixed result limit.
- Learning point: selective composite index can support filtering and ordering.
- Optional index profile: `orders(customer_id, created_at)`.
- Caution: actual plan depends on data distribution, statistics, PostgreSQL version and cache state.

### Scenario B — Product category filter

- Tables: products.
- Query: category filter returning either a narrow or broad slice through a server-controlled parameter preset.
- Learning point: index usefulness depends on selectivity; broad scans may make a sequential scan reasonable.
- Optional index profile: `products(category_id)`.
- This scenario deliberately demonstrates that an index may not be selected for a low-selectivity predicate.

### Scenario C — Order summary join

- Tables: orders, order_items, products or customers.
- Query: fixed join and aggregation over a bounded customer/date subset.
- Learning point: join strategy and index access paths; estimated versus actual row counts.
- Optional index profile: an allowlisted index on the foreign-key/filter column(s).

Do not guarantee that the planner will choose a particular node. The learning text should say “the planner may choose…” and the UI must render the actual plan.

## 7. Plan visualization architecture

1. Preserve the raw JSON plan from PostgreSQL.
2. Parse the top-level plan object.
3. Recursively map each `Plans` child into a normalized node.
4. Assign a stable path-based ID for each node, e.g. `root/0/1` within a single plan artifact.
5. Preserve child ordering from the JSON array.
6. Convert normalized nodes into React Flow nodes and edges.
7. Use a deterministic tree layout algorithm. Implement a small recursive layout or use a lightweight layout library only if the custom approach becomes problematic.
8. Selection updates the inspector using the node's normalized data.
9. Highlighting should be based on actual node ancestry/descendancy, not invented relationships.
10. Comparison view maps nodes using a structural path and node/operator attributes, but must label uncertain matches. Do not pretend node IDs are stable across different plans.

## 8. Product pages

- Overview / home.
- Query Lab (primary workspace).
- Scenario Library.
- Plan Inspector / plan detail (can be part of Query Lab).
- Compare Runs.
- Dataset Scale Lab.
- Experiment History.
- Learning Center / operator glossary.
- Settings / environment diagnostics.

The page structure is specified in `02_INFORMATION_ARCHITECTURE_AND_PAGE_MAP.md` and `04_PAGE_BY_PAGE_UI_SPECIFICATION.md`.

## 9. Delivery phases

### Phase 0 — Discovery and contract freeze

- Confirm stack and repo conventions.
- Finalize scenario IDs, API response shapes and normalized plan schema.
- Confirm UI route map and design tokens.
- Record decisions in `DECISIONS.md`.

### Phase 1 — Claude frontend design pass

- Implement polished responsive UI against typed fixtures.
- Build all routes and key interactions.
- Build custom React Flow plan nodes.
- Build Monaco query panel and ECharts charts.
- Provide fixture selector to switch scenarios/plans.
- No real DB or arbitrary fake production API.

### Phase 2 — Backend foundation

- Create FastAPI app and configuration.
- Create metadata and lab DB setup.
- Create roles and migrations.
- Implement health/status endpoints.
- Implement scenario registry.

### Phase 3 — Dataset/scenario provisioning

- Implement deterministic seed generation.
- Support small/medium/large scales.
- Implement allowlisted index profiles.
- Run `ANALYZE` after seed/index changes.
- Add scenario readiness status.

### Phase 4 — Safe query execution and plan parsing

- Implement safe fixed query templates.
- Execute with read-only role and timeouts.
- Capture JSON plan.
- Normalize plan tree.
- Store run results and environment metadata.

### Phase 5 — Frontend integration

- Replace mock API adapter with real adapter.
- Preserve UI and interaction design.
- Wire scenario controls, execution, plan tree, inspector, compare and history.
- Add error, empty, loading and partial-result states.

### Phase 6 — Correctness and reliability

- Test plan parsing against real fixture JSON.
- Test all scenarios against the supported PostgreSQL version.
- Test index changes and statistics refresh.
- Test timeouts and failure handling.
- Confirm query route cannot execute arbitrary client SQL.

### Phase 7 — Benchmark and polish

- Run repeated scenarios.
- Record machine/database details.
- Validate actual plan fidelity.
- Optimize only measured bottlenecks.
- Verify responsive behavior, keyboard use and visual hierarchy.

### Phase 8 — Demo, docs and release

- Seed deterministic demo data.
- Create guided demo flow.
- Capture real screenshots.
- Write README and architecture documentation.
- Build and test Docker Compose environment.
- Provide a transparent limitation section.

## 10. Definition of architectural success

The architecture is successful when the frontend is only a client of the API, the backend only runs server-authored safe scenarios, PostgreSQL is the authority for plan evidence, the parser accurately normalizes JSON output, and every visualization can be traced back to a real run artifact or explicitly labelled fixture.
