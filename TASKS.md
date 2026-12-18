# PlanScope Implementation Tasks

- [x] Phase 0: Inspect frontend repository, API adapter, types, and test setup
- [x] Phase 1: Freeze contracts, scenario IDs, Pydantic schemas, roles, and env vars
- [ ] Phase 2: FastAPI backend foundation (config, health, structured errors, metadata DB)
- [ ] Phase 3: Isolated PostgreSQL 16 sandbox (`planscope_meta`, `planscope_lab`, least-privilege roles)
- [ ] Phase 4: Deterministic synthetic data seeder (1K, 10K, 100K) + allowlisted index profiles + `ANALYZE`
- [ ] Phase 5: Safe execution engine (`planscope_lab_runner`, read-only tx, timeouts, `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT JSON)`)
- [ ] Phase 6: PostgreSQL JSON plan parser & normalizer + fixture tests
- [ ] Phase 7: Run persistence, history, detail, and compare endpoints
- [ ] Phase 8: Frontend real API integration + mode-aware sandbox/demo badges
- [ ] Phase 9: Unit, security, PostgreSQL integration, frontend, and Playwright E2E tests
- [ ] Phase 10: Benchmarks against real PostgreSQL 16 + `BENCHMARK_RESULTS.md`
- [ ] Phase 11: Clean Docker Compose verification, real screenshots, README & docs
