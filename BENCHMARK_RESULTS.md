# PlanScope PostgreSQL 16 Benchmark Results

All measurements below were captured directly from the running **PostgreSQL 16.4** (`postgres:16.4-alpine`) Docker container using [`scripts/run_benchmarks.py`](scripts/run_benchmarks.py). Raw per-run CSV data is stored in [`benchmarks/raw/pg16_benchmarks.csv`](benchmarks/raw/pg16_benchmarks.csv) and representative raw `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT JSON)` plans in [`benchmarks/raw/sample_plans.json`](benchmarks/raw/sample_plans.json).

## Environment

- **PostgreSQL:** `16.4` (`postgres:16.4-alpine`)
- **Platform:** Docker Desktop / WSL2 (`Linux-6.18.33.1-microsoft-standard-WSL2-x86_64`), Python `3.11.18`
- **PostgreSQL Planner/Cache Settings (`SHOW`):**
  - `shared_buffers`: `128MB`
  - `work_mem`: `4MB`
  - `effective_cache_size`: `4GB`
  - `random_page_cost`: `4`
- **Deterministic Seed:** `20261218` (`generator_version = 1.0.0`)

## Dataset Seeding & `ANALYZE` Timings

Measured separately from query execution (`prepare_scenario(..., force_reseed=True)`):

| Scale | Table Row Counts | Seed + `ANALYZE` Duration (ms) |
|---|---|---:|
| `small` | `customers`: 100, `orders`: 1,000 | 373.28 ms |
| `medium` | `customers`: 500, `orders`: 10,000 | 3,280.81 ms |
| `large` | `customers`: 5,000, `orders`: 100,000 | 33,307.67 ms |

## Scenario Query Execution Results

Protocol: 2 warm-up iterations followed by **10 measured repetitions** per configuration (`EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT JSON)` via `planscope_lab_runner` in a read-only transaction).

> **Sample size note:** Because `samples = 10` per configuration, `p95` values below reflect local interactive dispersion rather than a 30+ sample statistical SLA claim.

| Scenario | Scale | Index Profile | Parameters | Root / Nodes | Plan Median (ms) | Exec Median (ms) | Exec p95 (ms) | Min / Max (ms) |
|---|---|---|---|---|---:|---:|---:|---:|
| `customer-orders-by-date` | `medium` (10K) | `baseline` | `selective`, `recent_30d` | `Limit` / 5 | 0.547 | 0.913 | 1.045 | 0.871 / 1.059 |
| `customer-orders-by-date` | `medium` (10K) | `customer_date_index` | `selective`, `recent_30d` | `Limit` / 6 | 0.773 | 0.232 | 0.293 | 0.204 / 0.323 |
| `customer-orders-by-date` | `large` (100K) | `baseline` | `selective`, `recent_30d` | `Limit` / 5 | 0.589 | 7.986 | 8.627 | 7.867 / 8.942 |
| `customer-orders-by-date` | `large` (100K) | `customer_date_index` | `selective`, `recent_30d` | `Limit` / 6 | 0.750 | 0.299 | 0.369 | 0.232 / 0.379 |
| `product-category-selectivity` | `large` (100K) | `baseline` | `narrow` (~2%) | `Limit` / 3 | 0.327 | 8.915 | 10.504 | 8.804 / 10.726 |
| `product-category-selectivity` | `large` (100K) | `category_index` | `narrow` (~2%) | `Limit` / 4 | 0.514 | 1.774 | 1.883 | 1.674 / 1.893 |
| `product-category-selectivity` | `large` (100K) | `baseline` | `broad` (~45%) | `Limit` / 3 | 0.491 | 17.341 | 19.477 | 16.161 / 19.947 |
| `product-category-selectivity` | `large` (100K) | `category_index` | `broad` (~45%) | `Limit` / 4 | 0.494 | 13.541 | 13.880 | 12.982 / 13.898 |
| `order-summary-join` | `large` (100K) | `baseline` | `refunded` (~5%) | `Sort` / 10 | 1.357 | 61.066 | 62.740 | 60.064 / 63.190 |
| `order-summary-join` | `large` (100K) | `join_fk_indexes` | `refunded` (~5%) | `Sort` / 11 | 1.888 | 55.434 | 63.932 | 53.197 / 66.290 |
