# 07 — API Contracts and Safe PostgreSQL Execution Specification

## 1. API design principles

- Version routes under `/api/v1`.
- Use Pydantic request and response models.
- Return consistent errors with `code`, `message`, `details` and `request_id`.
- Validate every enum/ID against the server registry.
- Do not accept arbitrary SQL in any execute endpoint.
- Keep query template IDs server-side.
- Use typed parameters with bounds and allowlists.
- Do not reveal connection strings, stack traces or secrets in client responses.

## 2. Endpoint catalog

### Health and diagnostics

`GET /api/v1/health`

Returns app health, API version and readiness state.

`GET /api/v1/sandbox/status`

Returns PostgreSQL availability, server version, current lab scenario readiness and allowed dataset scales. Never return credentials or full DSNs.

### Scenarios

`GET /api/v1/scenarios`

Returns scenario summaries and supported configurations.

`GET /api/v1/scenarios/{scenario_id}`

Returns scenario details, schema summary, query template preview, parameters and learning objectives.

`POST /api/v1/scenarios/{scenario_id}/prepare`

Request:

```json
{
  "dataset_scale": "large",
  "index_profile": "customer_date_index",
  "seed": 20261218
}
```

The server validates scenario and index profile against the registry, seeds or reuses the lab dataset, applies only allowlisted index DDL, runs `ANALYZE`, and returns readiness and actual per-table row counts.

### Query runs

`POST /api/v1/runs`

Request:

```json
{
  "scenario_id": "customer-orders-by-date",
  "dataset_scale": "large",
  "index_profile": "customer_date_index",
  "seed": 20261218,
  "parameters": {
    "customer_cohort": "selective",
    "date_window": "recent"
  }
}
```

Do not include a SQL field. The server selects the fixed query template and converts enumerated inputs into bound values.

Response (simplified):

```json
{
  "run_id": "uuid",
  "status": "completed",
  "scenario_id": "customer-orders-by-date",
  "dataset": {
    "scale": "large",
    "seed": 20261218,
    "table_row_counts": {"orders": 100000, "customers": 5000}
  },
  "configuration": {"index_profile": "customer_date_index"},
  "postgres": {"version": "16.x"},
  "query": {"template_id": "customer_orders_v1", "sql_display": "SELECT ...", "parameters_display": {"...": "..."}},
  "metrics": {
    "planning_time_ms": 0.0,
    "execution_time_ms": 0.0,
    "plan_node_count": 0,
    "shared_hit_blocks": null,
    "shared_read_blocks": null
  },
  "plan": {"root": {}, "raw_available": true},
  "environment": {},
  "measurement_notes": []
}
```

Values above are schema examples, not benchmark claims.

`GET /api/v1/runs/{run_id}`

Returns stored run details and normalized plan.

`GET /api/v1/runs?scenario_id=...&limit=...&cursor=...`

Returns paginated run history.

### Compare

`POST /api/v1/compare`

Request contains two existing run IDs. The backend verifies scenario compatibility and generates summary deltas. It must not falsely match nodes where structural correspondence is ambiguous.

### Experiments

`POST /api/v1/experiments`
`GET /api/v1/experiments`
`GET /api/v1/experiments/{id}`
`POST /api/v1/experiments/{id}/runs`

Implement only if experiment grouping is needed; simple run history is P0.

## 3. Safe execution path

The API must never execute `request.sql` or any SQL string supplied by the browser.

Safe flow:
1. Validate `scenario_id` exists in server registry.
2. Validate dataset scale is allowed for that scenario.
3. Validate index profile is allowed for that scenario.
4. Validate enumerated parameters against the scenario schema.
5. Resolve a constant query template and constant SQL structure.
6. Use psycopg bind parameters for values.
7. Connect using `planscope_lab_runner`.
8. Start a transaction with read-only mode.
9. Apply `SET LOCAL statement_timeout` and `lock_timeout`.
10. Set a fixed safe `search_path`.
11. Execute `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT JSON) <fixed SELECT>`.
12. Parse the returned JSON and persist an artifact.
13. Commit/rollback correctly and close resources.

`EXPLAIN ANALYZE` executes the statement. Therefore, only server-authored, known-safe SELECT templates can be used in the MVP. A read-only transaction and restricted role reduce risk but do not justify executing arbitrary client SQL.

## 4. Role and privilege model

- Runner role: SELECT only on lab scenario tables; no DDL, DML, superuser or access to metadata database.
- Scenario provisioner role: controlled DDL/seed permissions on the lab schema only. Only server-side allowlisted operations may invoke it.
- Metadata role: CRUD only on metadata tables.

If the local Compose setup uses a single PostgreSQL server, create separate databases/roles and grant narrow permissions. Never pass admin credentials to the browser or include them in logs.

## 5. Index manager

- The API accepts only `index_profile` enum values.
- Index SQL is stored as server constants.
- No client-supplied table, column or index name is permitted.
- Use `CREATE INDEX` / `DROP INDEX` only against the isolated lab schema.
- Handle concurrent requests to change index profile using a scenario-level lock or serialized configuration operation.
- Ensure stale runs retain their configuration metadata.
- Run `ANALYZE` after schema or data changes.

## 6. Query template design

Query templates should be parameterized and bounded. Use fixed identifiers and fixed joins. Scenario parameters should be enums or validated numeric ranges. Do not permit arbitrary WHERE fragments, sort expressions or identifiers from the browser.

## 7. Timeouts and resource limits

Recommended initial local limits (validate against hardware and workloads):
- Query statement timeout: 3–5 seconds.
- Lock timeout: 1 second.
- API request timeout for run endpoint: enough for a bounded explain run, with explicit client timeout handling.
- Limit result rows using fixed `LIMIT` values where appropriate.
- Limit dataset scale and seed operation size.
- Prevent overlapping destructive prepare/index operations for the same scenario.
- Keep a maximum plan JSON size and fail gracefully if exceeded.

Do not set limits that cause legitimate benchmark scenarios to fail; document changes.

## 8. Error codes

Examples:
- `SCENARIO_NOT_FOUND`
- `INVALID_DATASET_SCALE`
- `INVALID_INDEX_PROFILE`
- `INVALID_SCENARIO_PARAMETER`
- `SANDBOX_NOT_READY`
- `SCENARIO_PREPARATION_FAILED`
- `QUERY_TIMEOUT`
- `PLAN_PARSE_FAILED`
- `RUN_NOT_FOUND`
- `INCOMPATIBLE_RUNS`
- `INTERNAL_ERROR`

Safe messages should include a helpful next action without exposing SQL secrets, stack traces or credentials.
