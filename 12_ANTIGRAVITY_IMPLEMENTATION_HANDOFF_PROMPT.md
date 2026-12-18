# 12 — Copy-Ready Prompt for Antigravity: Complete PlanScope Implementation

Use this prompt after Claude has completed the frontend design pass. Supply Antigravity with this entire specification folder and Claude’s frontend repository/output.

---

## PROMPT START

Act as a principal full-stack engineer, PostgreSQL performance engineer, backend security engineer and test automation lead. You are implementing PlanScope, a local-first PostgreSQL query-plan learning workbench.

The frontend has already been designed and implemented by Claude. Your job is to inspect it, preserve its visual identity, implement the real FastAPI/PostgreSQL backend, connect the UI to actual query execution, and deliver a tested and reproducible product.

### Read before acting

Read every file in this handoff package. Pay special attention to:
- Product scope.
- Architecture.
- UI page specifications.
- Data model and scenarios.
- API and safe execution specification.
- Plan parser and metric semantics.
- Benchmark plan.
- Security/testing requirements.
- Claude design handoff and `DESIGN_HANDOFF.md`.

### Phase 0 — repository inspection

Inspect all files before modifying anything. Identify frontend stack, existing API adapters, fixture types, route map, components, test setup, scripts and dependencies. Produce a gap analysis. Preserve working design and interactions. Do not start by rewriting the frontend.

### Phase 1 — contract freeze

Create or verify:
- Scenario IDs and server registry.
- Request/response Pydantic schemas.
- Normalized PlanNode contract.
- API adapter compatibility.
- Environment variable names.
- Database roles and privileges.

Do not create a second competing contract. If a small mismatch exists, record a decision and update types/tests consistently.

### Phase 2 — backend foundation

Implement FastAPI with configuration, health endpoint, structured errors, logging and typed schemas. Use environment variables for secrets. Add a metadata database and migrations if needed. Pin supported versions.

### Phase 3 — isolated PostgreSQL sandbox

Create a lab database/schema and least-privilege roles:
- metadata role for app records;
- runner role with read-only access to lab tables;
- provisioner role for fixed seeding/index operations only.

Pin PostgreSQL image version. Ensure the browser never receives DB credentials. Create a safe reset path that affects only the lab schema.

### Phase 4 — deterministic scenarios

Implement the three scenarios described in `06_SCENARIOS_DATA_MODEL_AND_SEEDING.md`:
1. Customer order lookup.
2. Product category selectivity.
3. Order summary join.

Generate deterministic synthetic data for 1K, 10K and 100K scales. Use fixed seeds and bulk loading. Record exact table row counts. Run `ANALYZE` after seed and index changes. Use scenario-specific allowlisted index profiles. Never assume an index is faster or will be selected.

### Phase 5 — safe execution engine

The browser sends scenario ID, scale, index profile and validated enumerated parameters. It does not send SQL. Resolve a fixed server-side query template, bind values, and run only the curated SELECT through the read-only runner role.

Use a transaction with read-only mode, fixed search path, statement timeout and lock timeout. Execute:

`EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT JSON) <server-authored SELECT>`

Remember that `EXPLAIN ANALYZE` executes the query. Do not run arbitrary SQL. Do not allow the query runner to execute DDL or DML. Apply index DDL only via fixed allowlisted server constants using the provisioner role.

### Phase 6 — plan parser

Parse actual PostgreSQL JSON into the normalized contract in `08_PLAN_PARSER_AND_METRIC_SEMANTICS.md`. Preserve raw plan JSON. Keep missing fields optional. Preserve unknown node types. Use path IDs local to a run. Preserve parent-child ordering. Add fixture tests for supported node types.

Do not confuse planner cost units with milliseconds. Do not sum inclusive parent/child timings as if independent. Display loops and buffers carefully. Any derived ratio must disclose its formula.

### Phase 7 — persistence and history

Persist immutable run artifacts with scenario, scale, seed, generator/query version, index profile, PostgreSQL version, environment, timestamps, status, plan and metrics. Provide run history, run detail and compare APIs. Limit raw JSON size and history query size. Avoid storing secrets or arbitrary user query text.

### Phase 8 — frontend integration

Replace mock adapter with real adapter while preserving Claude’s visual design. Keep components reusable. Connect scenario list, prepare action, run action, plan tree, inspector, metrics, raw JSON, compare, history and Learn pages. Mock fixtures may remain for deterministic UI tests but must be clearly labelled and not used as actual live result data.

### Phase 9 — tests and security

Follow `10_SECURITY_TESTING_ACCESSIBILITY_AND_QA.md`. Include real PostgreSQL integration tests, plan parser fixtures, API validation, read-only enforcement, index allowlist tests, timeout tests, frontend tests and Playwright end-to-end tests.

### Phase 10 — benchmark and optimization

Follow `09_BENCHMARK_AND_PERFORMANCE_PLAN.md`. Record raw measurements and environment. Separate seeding time, planning time, execution time, API response time and frontend rendering time. Run repeated measurements. Only claim metrics that were measured. Do not tune the data or drop scenarios to make results look better.

### Phase 11 — demo and release

Implement guided demo using deterministic seeded data. Ensure one-click start, clear environment status, no arbitrary SQL or external DB access. Capture genuine screenshots. Write README and docs from actual code. Test Docker Compose from a clean checkout.

### Anti-shortcut rules

- No static/hardcoded plan pretending to be live PostgreSQL output.
- No arbitrary SQL execution endpoint.
- No fake benchmark results.
- No mock backend presented as real.
- No unimplemented UI controls.
- No unbounded query execution.
- No exposed secrets.
- No unnecessary services or technologies.
- No replacing PostgreSQL plan evidence with a hand-designed tree.
- No claiming index performance gains that were not measured.
- Do not rewrite approved UI without a concrete implementation reason.

### Session continuity

Maintain `TASKS.md`, `IMPLEMENTATION_STATUS.md`, `DECISIONS.md`, `KNOWN_ISSUES.md` and `BENCHMARK_RESULTS.md`. Update after meaningful phases. At the start of a new coding session, read these files and the handoff package.

### Final deliverables

- Working frontend + FastAPI backend.
- Docker Compose setup.
- PostgreSQL lab provisioning and roles.
- Three curated scenarios.
- Real JSON plan capture and normalization.
- Interactive plan visualization.
- Compare/history workflows.
- Automated tests and raw benchmark outputs.
- README, architecture, security, setup and demo docs.
- Real screenshots.
- Final evidence-based completion report.

Do not declare completion because the app compiles. Completion requires actual scenarios to run against PostgreSQL, plans to match the raw database output, tests to pass, and the guided demo to work from a clean environment.

## PROMPT END
