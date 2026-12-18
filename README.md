# QueryAtlas — PostgreSQL Query-Plan Learning Workbench

**QueryAtlas** is a local-first PostgreSQL query-plan learning workbench. It runs curated, read-only SQL scenarios against an isolated PostgreSQL 16.4 sandbox, captures real `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT JSON)` execution plans, and turns them into an interactive visual explanation.

![QueryAtlas Overview](docs/screenshots/01-overview.png)

## Key Capabilities

- **Interactive Overview:** Run a controlled experiment directly from the home screen, inspect the miniature plan tree, and compare saved vs. freshly executed PostgreSQL 16.4 runs.
- **Query Lab:** Compact top configuration bar (`1K`, `10K`, `100K` scales, allowlisted index profiles, validated parameters), large **Plan Explorer** (`@xyflow/react`), **Performance** charts (`echarts`), **Scale Explorer**, read-only **SQL** (`@monaco-editor/react`), **Raw JSON**, and a **Guided Walkthrough** mode.
- **Readable Operator Evidence:** Grouped **Node Inspector** (*What it does*, *Observed evidence*, *Rows & loops*, *Buffers*, *Raw fields*) with explicit `Not provided` handling for missing metrics and `cost units` labeling for planner costs.
- **Comparison Studio:** Prominent comparability context warnings (checking scenario, scale, seed, generator version, template version, PostgreSQL version, and memory settings), **What Changed in the Plan** summary with confidence labels (`high`, `tentative`, `none`), and side-by-side plan trees.
- **Selectivity Playground & Learning Center:** Visual table population illustration + live PostgreSQL execution for narrow (~2%) vs. broad (~45%) selectivity, plus an operator glossary.

## Screenshots

| Query Lab & Walkthrough | Comparison Studio |
|---|---|
| ![Query Lab](docs/screenshots/02-query-lab-plan-tree.png) | ![Compare](docs/screenshots/03-before-after-compare.png) |

| Selectivity Playground | Learning Center |
|---|---|
| ![Selectivity Playground](docs/screenshots/04-scenario-library.png) | ![Learn](docs/screenshots/05-learning-center.png) |

## Architecture & Security

- **PostgreSQL 16.4 Sandbox (`postgres:16.4-alpine`):** Separated `planscope_meta` and `planscope_lab` databases with least-privilege roles (`planscope_meta_app`, `planscope_lab_admin`, and `SELECT`-only `planscope_lab_runner`).
- **Advisory Lock Coordination:** A PostgreSQL session advisory lock (`SANDBOX_ADVISORY_LOCK_KEY = 918273645`) coordinates `prepare_scenario` + read-only query execution + metadata capture across connections.
- **No Arbitrary SQL:** Clients submit only `scenario_id`, `dataset_scale`, `index_profile`, and validated enum parameters.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/SECURITY.md`](docs/SECURITY.md), and [`docs/DEMO_GUIDE.md`](docs/DEMO_GUIDE.md) for details.

## Quick Start (Docker Compose)

```bash
cp .env.example .env
docker compose up --build -d
```

- **QueryAtlas UI:** http://localhost:8080
- **FastAPI Docs:** http://localhost:8000/docs
- **Sandbox Status:** http://localhost:8080/api/v1/sandbox/status

## Verification Commands

- **Frontend lint, unit/component tests, and build:**
  ```bash
  cd frontend && npm run lint && npm test && npm run build
  ```
- **Backend unit, security, and PostgreSQL 16.4 integration tests:**
  ```bash
  docker exec -e RUN_PG_INTEGRATION=1 -e POSTGRES_HOST=postgres planscope-backend python -m pytest -v /app/tests
  ```
- **Playwright End-to-End suite (against running Docker Compose stack):**
  ```bash
  node tests/e2e/planscope_e2e.mjs
  ```

## Benchmarks

Historical PostgreSQL 16.4 benchmark measurements (seeding timings + 10 measured repetitions after 2 warm-ups per configuration) are documented in [`BENCHMARK_RESULTS.md`](BENCHMARK_RESULTS.md) with raw CSV/JSON artifacts in [`benchmarks/raw/`](benchmarks/raw/pg16_benchmarks.csv).
