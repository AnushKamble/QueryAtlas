# 15 — Final Acceptance Checklist

Use this checklist after Claude's design pass and again after Antigravity's full implementation.

## A. Claude design pass

- [ ] All specified routes exist.
- [ ] Query Lab is the visual centerpiece.
- [ ] Query Lab includes scenario controls, SQL view, plan canvas, inspector and metrics.
- [ ] Plan nodes are custom, readable, selected/highlighted correctly.
- [ ] Plan tree has fit, zoom, reset and useful navigation.
- [ ] Compare page supports two fixtures and clear baseline/variant labels.
- [ ] Scenario Library is visually complete.
- [ ] Experiment History has meaningful empty and populated states.
- [ ] Learning Center connects explanations to real operator types.
- [ ] Settings/diagnostics does not expose secrets.
- [ ] Fixtures are deterministic and labelled MOCK/DEMO.
- [ ] UI components use a typed API adapter boundary.
- [ ] All visible controls work.
- [ ] Loading, empty, error, stale and success states are designed.
- [ ] Desktop, tablet and mobile layouts were inspected.
- [ ] Keyboard focus and basic accessibility were tested.
- [ ] `DESIGN_HANDOFF.md` exists.

## B. Antigravity backend and integration

- [ ] FastAPI starts and exposes health/readiness.
- [ ] PostgreSQL version is pinned.
- [ ] Metadata and lab access are separated.
- [ ] Runner role is read-only and non-superuser.
- [ ] Provisioner role is restricted to lab objects.
- [ ] No browser-provided SQL is executed.
- [ ] Scenario registry is server-authored.
- [ ] Parameters are validated and bound.
- [ ] Dataset generation is deterministic.
- [ ] Row counts are visible and accurate.
- [ ] Index profiles use a strict allowlist.
- [ ] `ANALYZE` runs after data/index changes.
- [ ] `EXPLAIN ANALYZE` is used only for known-safe SELECT templates.
- [ ] Statement and lock timeouts are enforced.
- [ ] Raw PostgreSQL JSON is preserved.
- [ ] Normalized plan nodes match raw parent/child relationships.
- [ ] Missing metrics remain missing, not zero.
- [ ] Cost units are never labelled milliseconds.
- [ ] UI uses actual API results outside fixture mode.
- [ ] Compare warns when runs are not compatible.
- [ ] History is persisted.
- [ ] Errors do not leak secrets or stack traces.

## C. Testing and performance

- [ ] Plan parser unit tests pass.
- [ ] Scenario validation tests pass.
- [ ] Read-only and permission tests pass.
- [ ] Timeout tests pass.
- [ ] PostgreSQL integration tests pass.
- [ ] Frontend component tests pass.
- [ ] Playwright guided-demo test passes.
- [ ] Compare workflow is tested.
- [ ] Benchmark workload and environment are documented.
- [ ] Raw benchmark data is retained.
- [ ] p95 sample limitations are explained.
- [ ] No target is presented as an achievement before measurement.

## D. Demo and presentation

- [ ] Clean Docker Compose startup is tested.
- [ ] Guided demo opens without account creation.
- [ ] A real PostgreSQL plan is generated in local demo mode.
- [ ] Baseline/indexed comparison works.
- [ ] Scenario reset is safe.
- [ ] No arbitrary database access exists.
- [ ] README has real screenshots.
- [ ] Screenshots show actual running application.
- [ ] Architecture diagram matches code.
- [ ] README setup commands were tested.
- [ ] Live demo is stable and rate-limited if public.
- [ ] Demo video is recorded or a fallback is documented.

## E. Final personal interview-readiness check

Before using PlanScope on a resume, be able to explain:
- [ ] Why PostgreSQL uses a planner.
- [ ] What an execution plan tree represents.
- [ ] Difference between estimated and actual rows.
- [ ] Difference between planner cost and execution time.
- [ ] What sequential scans, index scans and joins mean.
- [ ] Why an index may not be chosen.
- [ ] Why `EXPLAIN ANALYZE` executes the query.
- [ ] How the sandbox prevents arbitrary SQL.
- [ ] How raw JSON becomes normalized nodes.
- [ ] How the frontend renders and selects nodes.
- [ ] How timing benchmarks were run and what can bias them.
