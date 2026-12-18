# QueryAtlas Upgrade Plan & Tasks

## Planned Phase Commits

- [x] **Phase 0 — Audit and baseline** (`docs: record QueryAtlas upgrade baseline`)
- [x] **Phase 1 — Correctness of the shared sandbox** (`fix: coordinate sandbox preparation and execution`)
  - PostgreSQL advisory lock held across full prepare + execute + metadata capture, released in `finally`
  - Bounded lock acquisition (`busy` / `409` or `503` error code), same lock in reset & startup & benchmark paths
  - Multi-connection contention integration test
- [x] **Phase 2 — Honest comparisons and metric semantics** (`fix: validate comparison context and metric semantics`)
  - Compare seed, generator version, query template version, relevant PG settings (`shared_buffers`, `work_mem`), scenario, scale, parameters, PG version
  - Zero baseline percentage safety (no `Infinity`/divide-by-zero), per-loop & inclusive timing disclaimers
- [x] **Phase 3 — Branding, connection state and app shell** (`feat: unify QueryAtlas shell and connection states`)
  - Rebrand visible UI/titles/headers from PlanScope to **QueryAtlas**
  - Explicit connection states (connecting / live PG / explicit sample mode / API unavailable with retry) — never silently fall back to fixtures
  - Lazy-load Monaco, ECharts, and PlanCanvas chunks
- [ ] **Phase 4 — Interactive Overview** (`feat: build interactive QueryAtlas overview`)
  - Centered around one controlled interactive experiment (left controls, center mini plan, right metrics & explanation)
  - Conceptual scenario showcase + recent experiments
- [ ] **Phase 5 — Query Lab visual workbench** (`feat: prioritize plan canvas in query lab`)
  - Compact top configuration bar (scenario, scale, index profile, Run, Compare) + large plan canvas
  - Tabs: Plan Explorer, Performance, SQL, Raw JSON; synchronized graph & outline selection; responsive 320–1440px
- [ ] **Phase 6 — Operator cards and contextual evidence** (`feat: add readable operator evidence and plan views`)
  - Tree highlight views: Structure, Estimate accuracy, Repeated operations, Buffer activity
  - Grouped inspector: What it does, Observed evidence, Rows and loops, Buffers, Raw fields; explicit zero/missing handling
- [ ] **Phase 7 — Guided walkthrough** (`feat: add guided plan walkthroughs`)
  - Step-by-step guided lessons in Query Lab derived from actual plan evidence
- [ ] **Phase 8 — Comparison studio** (`feat: build visual plan comparison studio`)
  - Run selectors + comparability summary + primary **What changed** section + optional side-by-side trees
- [ ] **Phase 9 — Dataset Scale Explorer** (`feat: add measured dataset scale explorer`)
  - Plot measured execution times across 1K, 10K, 100K without interpolation; click point to open plan; Run missing scale
- [ ] **Phase 10 — Selectivity Playground and scenario cards** (`feat: add selectivity playground and visual scenarios`)
  - Visual category population (labeled conceptual/seeded counts) + narrow vs broad comparison + scenario miniature diagrams
- [ ] **Phase 11 — Final quality and presentation** (`docs: refresh QueryAtlas demo and verification evidence`)
  - Full lint, typecheck, unit, PG integration, Playwright E2E, screenshots, README & docs
