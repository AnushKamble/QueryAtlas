# QueryAtlas Technical Decisions

1. **PostgreSQL Version Pin:** `postgres:16.4-alpine` for deterministic local and Docker Compose execution.
2. **Database & Role Separation:** Single PostgreSQL 16 container hosting two logical databases (`planscope_meta` and `planscope_lab`) with three distinct roles:
   - `planscope_meta_app`: CRUD on `planscope_meta` metadata tables only; no access to `planscope_lab`.
   - `planscope_lab_runner`: `CONNECT` on `planscope_lab`, `USAGE` on `lab`, `SELECT` on `lab.*` tables only. No DDL, no DML, no superuser, no access to `planscope_meta`.
   - `planscope_lab_admin`: Owner/provisioner for `lab` schema seeding, `ANALYZE`, and allowlisted index DDL only. Never exposed to browser or used by query execution routes.
3. **API Contract Alignment:** FastAPI Pydantic response models match `frontend/src/types/planscope.ts` (including camelCase fields on `ScenarioSummary`/`ScenarioDetail`/`PlanNode`/`NodeMatchPair` and snake_case fields on `RunResponse`/`ExperimentSummary`/`SandboxStatus`), avoiding a second competing contract.
4. **Mode-Aware Badges in Frontend:** `AppShell` and pages display `SAMPLE MODE` / `DEMO FIXTURE` only when `mode === 'mock_fixture'` or `run.isDemoFixture === true`, and `PG 16.4 · LIVE SANDBOX` when connected to the real FastAPI + PostgreSQL backend.
5. **Vite & Nginx Proxy:** Frontend calls `/api/v1/*` by default when `VITE_USE_REAL_API=true`, proxied to FastAPI (`http://localhost:8000` in Vite dev, `http://backend:8000` in Docker Compose).
6. **Direct `psycopg` 3 + `psycopg_pool`:** Used instead of mixing SQLAlchemy + raw SQL, keeping database access, `COPY` bulk loading, read-only transaction enforcement, and parameter binding explicit and auditable.
7. **PostgreSQL Session Advisory Lock (`SANDBOX_ADVISORY_LOCK_KEY = 918273645`):** Held on a dedicated `planscope_lab_admin` connection across the entire `prepare_scenario` + `execute_safe_scenario_run` + metadata capture cycle (bounded by a 15s wait timeout returning `SANDBOX_BUSY` / HTTP `409`), and always unlocked in `finally`.
