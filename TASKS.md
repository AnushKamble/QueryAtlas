# PlanScope Implementation Tasks

- [x] Phase 0: Inspect frontend repository, API adapter, types, and test setup
- [x] Phase 1: Freeze contracts, scenario IDs, Pydantic schemas, roles, and env vars
- [x] Phase 2: FastAPI backend foundation (config, health, structured errors, metadata DB)
- [x] Phase 3: Isolated PostgreSQL 16 sandbox (`planscope_meta`, `planscope_lab`, least-privilege roles)
- [x] Phase 4: Deterministic synthetic data seeder (1K, 10K, 100K) + allowlisted index profiles + `ANALYZE`
- [x] Phase 5: Safe execution engine (`planscope_lab_runner`, read-only tx, timeouts, `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT JSON)`)
- [x] Phase 6: PostgreSQL JSON plan parser & normalizer + fixture tests
- [x] Phase 7: Run persistence, history, detail, and compare endpoints
- [x] Phase 8: Frontend real API integration + mode-aware sandbox/demo badges
- [x] Phase 9: Unit, security, PostgreSQL integration, and frontend tests
- [x] Phase 10: Benchmarks against real PostgreSQL 16 + `BENCHMARK_RESULTS.md`
- [x] Phase 11: Docker Compose verification, real screenshots, README & docs
