# PlanScope — Complete Design & Engineering Handoff

This package is the project contract for **PlanScope**, a PostgreSQL query-plan learning workbench. It is designed for a two-stage AI-assisted workflow:

1. **Claude: design and frontend experience.** Produce the full, polished, interactive UI using realistic typed fixtures and a replaceable API adapter. Do not build a fake backend or claim that mock plan data is live PostgreSQL output.
2. **Antigravity: production implementation and integration.** Preserve the approved UI, implement the FastAPI/PostgreSQL scenario engine, connect the real API, verify correctness, benchmark, and complete deployment/documentation.

Read the files in this order:

| Order | File | Who uses it | Purpose |
|---:|---|---|---|
| 1 | `00_PRODUCT_BRIEF_AND_SCOPE.md` | Both | Product vision, boundaries, users, MVP |
| 2 | `01_MASTER_IMPLEMENTATION_PLAN_AND_ARCHITECTURE.md` | Both | End-to-end architecture and delivery plan |
| 3 | `02_INFORMATION_ARCHITECTURE_AND_PAGE_MAP.md` | Claude first | Routes, navigation, page hierarchy |
| 4 | `03_VISUAL_DESIGN_SYSTEM_AND_REFERENCES.md` | Claude first | Visual language and inspiration references |
| 5 | `04_PAGE_BY_PAGE_UI_SPECIFICATION.md` | Claude first | Detailed screens and interaction states |
| 6 | `05_COMPONENT_AND_INTERACTION_CATALOG.md` | Claude first, Antigravity later | Reusable components and behavior contracts |
| 7 | `06_SCENARIOS_DATA_MODEL_AND_SEEDING.md` | Both | Curated scenarios, data model, deterministic data |
| 8 | `07_API_AND_POSTGRES_EXECUTION_SPECIFICATION.md` | Antigravity | API contracts and safe database execution |
| 9 | `08_PLAN_PARSER_AND_METRIC_SEMANTICS.md` | Both | Correct interpretation of EXPLAIN JSON |
| 10 | `09_BENCHMARK_AND_PERFORMANCE_PLAN.md` | Antigravity | Reproducible targets and methodology |
| 11 | `10_SECURITY_TESTING_ACCESSIBILITY_AND_QA.md` | Both | Security, tests, accessibility and quality bar |
| 12 | `11_CLAUDE_DESIGN_HANDOFF_PROMPT.md` | Claude | Copy-ready design implementation instructions |
| 13 | `12_ANTIGRAVITY_IMPLEMENTATION_HANDOFF_PROMPT.md` | Antigravity | Copy-ready full implementation instructions |
| 14 | `13_DEMO_DEPLOYMENT_AND_GITHUB_PRESENTATION.md` | Antigravity | Demo mode, deployment and README |
| 15 | `14_REFERENCES_AND_TECHNICAL_DECISIONS.md` | Both | Research references and rationale |
| 16 | `15_FINAL_ACCEPTANCE_CHECKLIST.md` | Both | Definition of Done |

## Project in one sentence

PlanScope lets developers and students run safe, curated PostgreSQL query scenarios, inspect the real `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` plan as an interactive tree, and compare how indexing and dataset scale change planner decisions and measured execution behavior.

## Non-negotiable product principles

- The product is a **learning workbench**, not a production database monitoring platform.
- The UI is a first-class deliverable. The Query Lab and execution-plan explorer are the main selling point.
- Plan nodes, metrics, and comparisons must come from PostgreSQL output. Never draw invented plans or fabricate measurements.
- The MVP runs server-authored, allowlisted, read-only query templates against a disposable local sandbox. Do not accept arbitrary SQL for execution.
- An index must not be presented as universally beneficial. Some scenarios should teach why PostgreSQL may prefer a sequential scan.
- The app must explain uncertainty and planner behavior instead of pretending a single run proves a general performance claim.
- Keep the project feasible for an individual second-year student. Do not add Kafka, Redis, Kubernetes, microservices, arbitrary user database connections, AI-generated tuning advice, or 3D graph rendering.

## Handoff workflow

### Stage A — Claude design pass

Give Claude `11_CLAUDE_DESIGN_HANDOFF_PROMPT.md` plus this entire folder. Ask it to implement the frontend and UI interactions against deterministic mock fixtures that match the contracts in `07_API_AND_POSTGRES_EXECUTION_SPECIFICATION.md` and `08_PLAN_PARSER_AND_METRIC_SEMANTICS.md`. It must produce working routes, responsive screens, interactions, empty/loading/error states, and visual QA. It must not invent an alternate backend contract.

### Stage B — design review and freeze

Review the output using `15_FINAL_ACCEPTANCE_CHECKLIST.md`. Confirm the Query Lab, Plan Explorer, Compare view and guided learning experience are visually excellent. Record approved design decisions before implementation integration.

### Stage C — Antigravity implementation pass

Give Antigravity `12_ANTIGRAVITY_IMPLEMENTATION_HANDOFF_PROMPT.md`, this folder, and Claude's frontend output. Antigravity must inspect the design and repository, implement the actual backend and PostgreSQL sandbox, replace mock adapters with real API calls, preserve the approved UI, run tests and benchmarks, and report evidence.

### Stage D — verify, demo, publish

Follow `09_BENCHMARK_AND_PERFORMANCE_PLAN.md`, `13_DEMO_DEPLOYMENT_AND_GITHUB_PRESENTATION.md`, and the final checklist. Do not put benchmark targets on the resume as achievements unless they were actually measured.

## Proposed stack

- Frontend: React, TypeScript, Vite, Tailwind CSS (or a coherent existing CSS system), accessible primitives, Monaco Editor React wrapper, React Flow (`@xyflow/react`), Apache ECharts, Lucide icons.
- Backend: Python, FastAPI, Pydantic, psycopg 3 / psycopg pool, Alembic for migrations if metadata schema migrations are needed.
- Databases: PostgreSQL 16 (pin an exact supported image tag for reproducibility); separate metadata and sandbox databases or clearly separated databases/roles in the same local PostgreSQL instance.
- Testing: Pytest, React Testing Library/Vitest, Playwright.
- Local orchestration: Docker Compose.

Do not add a library just because it is listed. Inspect current stable compatibility before pinning versions, and keep the actual dependency set minimal.

## Suggested repository layout

```text
planscope/
├── apps/
│   ├── web/                    # React + TypeScript frontend
│   └── api/                    # FastAPI backend
├── packages/
│   └── contracts/              # Shared documented API/type contracts (optional)
├── database/
│   ├── migrations/             # Metadata schema migrations
│   ├── lab/                    # Curated sandbox schema and SQL templates
│   └── seeds/                  # Deterministic seed definitions
├── docs/
│   ├── screenshots/
│   ├── ARCHITECTURE.md
│   ├── BENCHMARK_RESULTS.md
│   └── DEMO_GUIDE.md
├── scripts/                    # Setup, seeding, benchmark helpers
├── tests/
│   ├── fixtures/                # Real PostgreSQL EXPLAIN JSON fixtures
│   └── e2e/
├── docker-compose.yml
├── .env.example
├── README.md
└── AGENTS.md
```

Adapt this layout to the chosen implementation. Do not create empty directories or unnecessary package layers.
