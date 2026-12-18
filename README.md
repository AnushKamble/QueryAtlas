# PlanScope — PostgreSQL Query-Plan Learning Workbench

PlanScope is a local-first PostgreSQL query-plan learning workbench. It lets developers and students run safe, curated PostgreSQL scenarios, inspect the real `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT JSON)` execution tree, and compare how dataset scale, predicate selectivity, and allowlisted indexes affect planner decisions and measured execution behavior.

![PlanScope Query Lab](docs/screenshots/02-query-lab-plan-tree.png)

## What PlanScope Does

- **Interactive Query Lab:** Select a curated scenario, dataset scale (`1K`, `10K`, `100K`), and allowlisted index profile, then execute `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT JSON)` against an isolated PostgreSQL 16.4 sandbox.
- **Visual Plan Tree & Inspector:** Explore the normalized PostgreSQL operator tree (`@xyflow/react`), inspect per-node row estimates vs. actuals, loops, buffer activity, planner cost units, and raw JSON fields.
- **Before/After Compare:** Compare baseline and indexed runs side-by-side with metric deltas, Apache ECharts visualizations, compatibility warnings, and confidence-labeled structural node matching.
- **Scenario Library & Learning Center:** Three curated scenarios teaching composite indexes, selectivity trade-offs (including when PostgreSQL prefers a `Seq Scan`), and multi-table joins with `Loops > 1`, paired with an operator glossary.
- **Experiment History:** Immutable run artifacts persisted in `planscope_meta` with full reproducibility metadata (scenario, scale, seed, generator version, index profile, PostgreSQL version).

## Screenshots

| Overview | Compare Runs |
|---|---|
| ![Overview](docs/screenshots/01-overview.png) | ![Compare](docs/screenshots/03-before-after-compare.png) |

| Scenario Library | Learning Center |
|---|---|
| ![Scenarios](docs/screenshots/04-scenario-library.png) | ![Learn](docs/screenshots/05-learning-center.png) |

## Architecture

```text
Browser (React + TypeScript + Vite)
   │  /api/v1/* (no arbitrary SQL, scenario ID + validated enum params only)
   ▼
FastAPI Backend (Python 3.11 + psycopg 3)
   ├── planscope_meta_app   ──▶ PostgreSQL 16.4 (planscope_meta: scenario_runs)
   ├── planscope_lab_admin  ──▶ PostgreSQL 16.4 (planscope_lab: COPY seeding, ANALYZE, allowlisted DDL)
   └── planscope_lab_runner ──▶ PostgreSQL 16.4 (planscope_lab: READ ONLY tx, timeouts, EXPLAIN ANALYZE)
```

## Security & Safety Model

`EXPLAIN ANALYZE` executes the query it explains. PlanScope enforces defense-in-depth:

1. **No arbitrary SQL from the browser:** The API accepts only `scenario_id`, `dataset_scale`, `index_profile`, and validated enumerated parameter keys/values.
2. **Least-privilege PostgreSQL roles:**
   - `planscope_lab_runner`: `SELECT`-only on `lab.*` tables; no DDL, DML, superuser, or access to `planscope_meta`.
   - `planscope_lab_admin`: Seeding, `ANALYZE`, and server-constant allowlisted index DDL on `lab` only.
   - `planscope_meta_app`: Metadata persistence on `planscope_meta` only.
3. **Read-only transaction & bounds:** Every query runs inside `SET TRANSACTION READ ONLY` with `SET LOCAL search_path = lab`, `statement_timeout = 4000ms`, and `lock_timeout = 1000ms`.

## Quick Start (Docker Compose)

```bash
cp .env.example .env
docker compose up --build
```

- **Frontend UI:** http://localhost:8080
- **Backend API & Docs:** http://localhost:8000/docs
- **Health / Sandbox Status:** http://localhost:8080/api/v1/sandbox/status

On first boot, the backend automatically seeds the `100K` dataset and executes two initial PostgreSQL 16.4 runs (`baseline` and `customer_date_index`) so Experiment History and Compare are ready immediately.

## Running Tests

### Frontend (Vitest + Testing Library)

```bash
cd frontend
npm test
npm run build
```

### Backend & PostgreSQL 16 Integration Tests (Pytest)

```bash
docker exec -e RUN_PG_INTEGRATION=1 -e POSTGRES_HOST=postgres planscope-backend python -m pytest -v /app/tests
```

## Benchmarks

Real PostgreSQL 16.4 benchmark measurements (seeding timings + 10 measured runs after 2 warm-ups per configuration) are documented in [`BENCHMARK_RESULTS.md`](BENCHMARK_RESULTS.md) with raw data in [`benchmarks/raw/pg16_benchmarks.csv`](benchmarks/raw/pg16_benchmarks.csv).

## Limitations

- Single-user local-first learning workbench (no authentication or multi-tenant SaaS).
- Arbitrary SQL execution and connecting to external production databases are intentionally out of scope.
- Timings in local Docker/WSL2 vary with OS cache and hardware; benchmark p95 values from 10 repetitions are interactive local measurements.
