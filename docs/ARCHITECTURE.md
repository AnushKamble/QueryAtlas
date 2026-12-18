# PlanScope Architecture

PlanScope is a local-first PostgreSQL query-plan learning workbench built as a modular three-tier application:

```text
┌────────────────────────────┐
│  React + TypeScript + Vite │  @xyflow/react (2D tree)
│  (Nginx SPA + /api proxy)  │  @monaco-editor/react (read-only SQL)
└─────────────┬──────────────┘  echarts (metrics & comparisons)
              │ HTTPS/HTTP JSON (/api/v1/*)
              ▼
┌────────────────────────────┐
│  FastAPI Backend           │  Server-authored scenario registry
│  (Python 3.11 + psycopg 3) │  EXPLAIN JSON normalizer & compare
└──────┬────────────┬────────┘
       │            │
       │            ├────────────────────────────────────┐
       ▼            ▼                                    ▼
  planscope_meta_app                         planscope_lab_admin      planscope_lab_runner
  (planscope_meta DB)                        (planscope_lab DB)       (planscope_lab DB)
  • scenario_runs                            • COPY synthetic seed    • SET TRANSACTION READ ONLY
                                             • allowlisted index DDL  • statement_timeout=4000ms
                                             • ANALYZE                • SELECT-only EXPLAIN ANALYZE
```

## Key Components

- **Frontend (`frontend/`):** Uses `PlanScopeApi` (`src/services/planScopeApi.ts`) to switch between `RealPlanScopeApi` (production/Docker Compose) and `MockPlanScopeApi` (isolated Vitest component tests).
- **Backend (`backend/app/`):**
  - `scenarios.py`: Server-authored scenarios, fixed SQL templates (`customer_orders_v1`, `products_category_v1`, `order_summary_join_v1`), and allowlisted index DDL.
  - `seeder.py`: Deterministic synthetic data generator using `random.Random(seed)` and PostgreSQL `COPY ... FROM STDIN`, serialized with a preparation lock.
  - `runner.py`: Executes `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT JSON)` inside a read-only transaction using `planscope_lab_runner`.
  - `parser.py`: Normalizes PostgreSQL JSON into `PlanNode` trees with stable local path IDs (`root`, `root/0`, ...) while preserving `raw_explain_json` and optional `None` fields.
  - `repository.py` & `compare.py`: Persists immutable run artifacts in `planscope_meta.scenario_runs` and computes compatibility-checked plan comparisons.
