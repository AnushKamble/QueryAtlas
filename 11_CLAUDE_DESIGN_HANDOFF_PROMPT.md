# 11 — Copy-Ready Prompt for Claude: Design and Build the Full PlanScope UI

Give Claude this entire specification folder. Claude owns the **design and frontend implementation stage only**. Antigravity will later implement the backend and connect real PostgreSQL execution.

---

## PROMPT START

You are a principal product designer, senior frontend engineer and developer-tools UX specialist. Your task is to design and implement the complete PlanScope frontend as a polished, interactive PostgreSQL query-plan learning workbench.

Read all of these files before coding:

- `00_PRODUCT_BRIEF_AND_SCOPE.md`
- `01_MASTER_IMPLEMENTATION_PLAN_AND_ARCHITECTURE.md`
- `02_INFORMATION_ARCHITECTURE_AND_PAGE_MAP.md`
- `03_VISUAL_DESIGN_SYSTEM_AND_REFERENCES.md`
- `04_PAGE_BY_PAGE_UI_SPECIFICATION.md`
- `05_COMPONENT_AND_INTERACTION_CATALOG.md`
- `06_SCENARIOS_DATA_MODEL_AND_SEEDING.md`
- `07_API_AND_POSTGRES_EXECUTION_SPECIFICATION.md`
- `08_PLAN_PARSER_AND_METRIC_SEMANTICS.md`
- `10_SECURITY_TESTING_ACCESSIBILITY_AND_QA.md`

### Your mission

Build the complete frontend experience before the backend is implemented. This is not a static Figma-like mockup. Implement the actual React pages and working frontend interactions against deterministic, typed fixture data.

The UI is a core selling point. The Query Lab and plan explorer must feel like a professional developer product that a recruiter will want to explore. Invest in layout, typography, information hierarchy, plan node design, transitions, clear metrics and polished states.

### Design references

Study these products and borrow useful patterns without copying their branding or exact screen layouts:

- explain.dalibo / PEV2: https://explain.dalibo.com/ — PostgreSQL plan visualization and sample plan entry point.
- pgMustard: https://www.pgmustard.com/ — node-level metric hierarchy and plan inspection.
- DBeaver SQL Editor: https://dbeaver.com/docs/dbeaver/SQL-Editor/ — workbench conventions and separation of editor/results.
- Monaco Editor: https://microsoft.github.io/monaco-editor/ — SQL editor experience.
- React Flow: https://reactflow.dev/ — custom nodes, canvas controls, minimap and viewport behavior.
- Apache ECharts: https://echarts.apache.org/en/ — chart design and interaction.

Create a distinct PlanScope visual language. Avoid generic AI dashboard styling, excessive gradients, glowing edges everywhere, huge empty hero sections or cards nested inside cards.

### Required stack

Use React + TypeScript + Vite. Use `@xyflow/react` for the plan tree, `@monaco-editor/react` for the SQL template viewer, Apache ECharts for analytical charts, and the chosen consistent styling system from the design spec. Use Lucide icons or a consistent icon set.

Do not introduce 3D plan rendering. The plan is a hierarchical tree; a legible 2D tree is correct for the data.

### Required pages

Implement the routes and pages from `02_INFORMATION_ARCHITECTURE_AND_PAGE_MAP.md` and page requirements from `04_PAGE_BY_PAGE_UI_SPECIFICATION.md`:

1. Overview / guided demo entry.
2. Query Lab (most important page).
3. Scenario Library and scenario detail.
4. Compare Runs.
5. Experiment History and run detail.
6. Learning Center and operator details.
7. Settings / diagnostics.

### Query Lab visual requirements

Desktop layout:
- Compact collapsible sidebar.
- Workbench header with scenario, sandbox badge, run status and primary Run button.
- Left experiment control rail for scenario, dataset size, index profile and validated parameters.
- Center SQL template viewer and large plan tree canvas.
- Right node inspector.
- Compact metrics strip/tabs.

Build custom React Flow operator nodes showing operator type, relation/index, actual rows, loops and actual time. Add a minimap, fit-to-view, zoom controls, collapse/expand and clear selection/highlight behavior. Add a legend and an inspector panel with explanatory text and advanced raw fields.

### Required interactions

All interactions listed in the component catalog must work with fixture data:
- Change scenario.
- Change dataset scale.
- Change index profile.
- Run a mock scenario and show a real-looking deterministic fixture result clearly labelled as `DEMO FIXTURE` / `MOCK MODE`.
- Select a plan node and update inspector.
- Highlight ancestors/descendants or selected path.
- Search node/plan labels.
- Filter/highlight plan nodes.
- Fit/zoom/reset/collapse/expand tree.
- Switch Plan/Metrics/Raw JSON tabs.
- Compare two plan fixtures.
- Inspect run history.
- Navigate to Learn content.

Do not pretend mock data is real database output. Put all mock data behind a `PlanScopeApi` interface and a `mockPlanScopeApi` implementation. Build the UI so Antigravity can replace the adapter with `realPlanScopeApi` without rewriting components. Follow the API contracts in `07_API_AND_POSTGRES_EXECUTION_SPECIFICATION.md` and the normalized node shape in `08_PLAN_PARSER_AND_METRIC_SEMANTICS.md`.

### Visual completeness

Every page needs:
- Loading state.
- Empty state.
- Error state.
- Success state.
- Disabled/pending control state where appropriate.

Make responsive behavior intentional at 1440×900, 1280×800, 1024×768 and 390×844. Desktop is primary, but mobile must remain navigable. Use drawers/tabs on narrow screens instead of forcing three columns.

### Design quality expectations

- Build custom components, not a bare component-library demo.
- Use meaningful micro-interactions and subtle motion.
- Prioritize accessibility and keyboard focus.
- Keep all chart values/unit labels clear.
- Use consistent spacing and type scale.
- Make the plan canvas the visual centerpiece.
- The recruiter should be able to complete the guided scenario in under two minutes.

### No fake functionality

Do not add arbitrary SQL execution. The SQL editor is a read-only view of a curated server-defined query in the MVP. Do not fabricate plans, benchmark numbers or performance results. Fixture values must be labelled as examples.

### Deliverables

1. Complete runnable frontend.
2. All required routes.
3. Reusable components.
4. Typed API contracts and fixture adapter.
5. Deterministic realistic plan fixtures for the three scenarios.
6. Functional plan tree and comparison UI.
7. Responsive design and visual states.
8. Frontend tests for core interactions.
9. `DESIGN_HANDOFF.md` explaining design tokens, routes, key components, API adapter contract and outstanding work.
10. Screenshot captures of the running frontend at desktop and mobile viewports, if browser tooling is available.

### Handoff requirement

Do not implement FastAPI or PostgreSQL. Do not create a competing backend. Do not change the product scope. Leave clear API adapter boundaries and document all assumptions for Antigravity.

At completion, report exactly what is implemented, tests run, screenshots captured, and any incomplete items. Do not claim visual QA unless you inspected actual running pages.

## PROMPT END
