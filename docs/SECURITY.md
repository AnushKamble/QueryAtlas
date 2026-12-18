# PlanScope Security Model

`EXPLAIN ANALYZE` actually executes the SQL statement it explains. PlanScope enforces defense-in-depth so learners can experiment safely without exposing arbitrary SQL execution or database credentials.

## 1. No Arbitrary SQL Execution

- The API (`POST /api/v1/runs`) never accepts a `sql` string.
- Clients submit only `{ scenario_id, dataset_scale, index_profile, parameters, note }`.
- `scenarios.py` validates `scenario_id`, `dataset_scale`, `index_profile`, and every parameter key/value against strict server-side allowlists, then binds typed values to constant SQL templates via `psycopg` parameter binding.

## 2. Least-Privilege PostgreSQL Roles

Initialized in [`database/init/01_init_roles_and_dbs.sh`](../database/init/01_init_roles_and_dbs.sh):

| Role | Database | Allowed Operations | Denied Operations |
|---|---|---|---|
| `planscope_lab_runner` | `planscope_lab` | `SELECT` on `lab.*` tables | `INSERT`, `UPDATE`, `DELETE`, `CREATE`, `DROP`, `TRUNCATE`, `planscope_meta` access |
| `planscope_lab_admin` | `planscope_lab` | Seeding (`COPY`), `ANALYZE`, allowlisted index DDL in `lab` | `planscope_meta` access, superuser |
| `planscope_meta_app` | `planscope_meta` | CRUD on `public.scenario_runs` | `planscope_lab` access |

## 3. Execution Bounds & Error Hygiene

- Every query runs inside `SET TRANSACTION READ ONLY` with `SET LOCAL search_path = lab`, `statement_timeout = 4000` ms, and `lock_timeout = 1000` ms.
- Raw `EXPLAIN` JSON artifacts are bounded by `MAX_PLAN_JSON_BYTES` (2 MB default).
- `errors.py` catches unhandled exceptions and returns sanitized `{ code, message, request_id }` payloads — never exposing DSNs, passwords, or Python tracebacks to the browser.
