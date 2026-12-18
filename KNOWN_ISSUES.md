# QueryAtlas Known Issues (Phase 0 Baseline)

1. **In-Process Sandbox Lock Only:** `backend/app/seeder.py` uses `threading.Lock()` only during `prepare_scenario()`, leaving a race window between `prepare_scenario()` and `execute_safe_scenario_run()`, and not coordinating across multiple API worker processes or benchmark scripts (Addressed in Phase 1).
2. **Comparison Metadata Scope:** `backend/app/compare.py` checks `scenario_id`, `dataset_scale`, `postgres_version`, and `parameters_display`, but does not yet compare `seed`, `generator_version`, `query_template_version`, or recorded PG settings (`shared_buffers`, `work_mem`) (Addressed in Phase 2).
3. **Zero-Baseline Percentage Delta:** `frontend/src/pages/ComparePage.tsx` and `backend/app/compare.py` return `null` when `leftExec == 0`, which is safe, but should be explicitly tested and displayed with clear context (Addressed in Phase 2).
4. **Branding Consistency:** Visible headings, titles, and docs still use `PlanScope` instead of `QueryAtlas` (Addressed in Phase 3 & Phase 11).
5. **Eager Frontend Bundle:** `vite build` currently emits a single `1,815 kB` JS bundle because Monaco, ECharts, and React Flow are eagerly imported (Addressed in Phase 3).
6. **Oxlint Warnings:** 13 `react(set-state-in-effect)` / `react(only-export-components)` warnings in `frontend/` (Addressed during Phase 3–5 refactors).
