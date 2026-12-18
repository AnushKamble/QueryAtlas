# QueryAtlas Implementation Status

- **Current Phase:** Phase 0 (Audit & Baseline Complete) -> Phase 1 (Shared Sandbox Coordination)
- **Git Baseline:** Branch `main` at `56c0792`, clean working tree.
- **Active Deployment:** Docker Compose (`postgres:16.4-alpine`, FastAPI `backend`, Nginx + React `frontend` on `:8080`).
- **Baseline Checks Observed:**
  - `frontend`: `oxlint` 0 errors (13 warnings), `vitest` 9/9 passed, `tsc -b && vite build` passed (single 1,815 kB JS bundle).
  - `backend`: FastAPI + `psycopg` 3 operational; `seeder.py` currently uses an in-process `threading.Lock()` only around `prepare_scenario()`, not holding a DB-level advisory lock across `prepare_scenario()` + `execute_safe_scenario_run()`.
- **Known Gaps Targeted in Upgrade:**
  - DB-level advisory lock across prepare + execute + metadata capture (Phase 1).
  - Extended comparison compatibility metadata (seed, generator version, template version, PG GUC settings) & zero-baseline percentage safety (Phase 2).
  - Rebrand visible UI from PlanScope to **QueryAtlas**, explicit connection error/sample-mode states, and route/component lazy-loading (Phase 3).
  - Interactive Overview, top-bar Query Lab layout, guided walkthroughs, Comparison Studio What-Changed view, Dataset Scale Explorer, and Selectivity Playground (Phases 4–10).
