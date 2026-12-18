# 13 — Demo, Deployment and GitHub Presentation

## 1. Recruiter demo objective

A recruiter should understand the value of PlanScope within 30 seconds and interact with a real plan within two minutes. The demo should be pre-seeded and require no account.

## 2. Guided demo scenario

Default guided demo:
- Scenario: Customer order lookup.
- Dataset: 100K scale (or whichever scale is pre-seeded and safe for hosted demo).
- Initial profile: baseline.
- After first run: user can switch to the indexed profile and run again.
- Comparison: side-by-side plans with a short learning callout.

Do not force a live visitor to wait for a long data generation step. Pre-seed the hosted demo. Local users can generate/reset data.

## 3. Demo safety

- No arbitrary SQL.
- No user-provided database connection.
- No external database host input.
- Use synthetic data only.
- Keep statement timeout and dataset bounds.
- Rate-limit public demo execution.
- Use a demo role with only required privileges.
- Do not expose environment variables or DB credentials.
- If public hosting cannot safely run dynamic experiments, offer a read-only curated demo with pre-generated plans plus clearly labelled interactive local mode. Prefer the live sandbox only if isolation and resource bounds are verified.

## 4. Local setup experience

The README should provide a verified path such as:

```bash
cp .env.example .env
docker compose up --build
```

If seeding is a separate command, document it exactly. Provide health check endpoint and local UI URL. Do not promise one-command startup unless tested on a clean environment.

## 5. Deployment strategy

Possible low-cost arrangement:
- Frontend static hosting.
- FastAPI backend on a container host.
- PostgreSQL managed database or a single appropriately secured small instance.

However, the public deployment is optional if safe sandbox isolation is not feasible within budget. A polished local demo plus recorded video is better than an insecure public query runner.

Before selecting hosting, check current provider limits/pricing. Do not hard-code credentials or rely on ephemeral filesystem storage for experiment artifacts unless designed that way.

## 6. README structure

1. Title and concise tagline.
2. Screenshot/GIF of Query Lab.
3. What PlanScope does.
4. Key features.
5. Screenshots: Query Lab, plan tree, node inspector, compare view, scale experiment, learning page.
6. Architecture diagram.
7. Tech stack and actual responsibility.
8. How plan execution works.
9. Benchmark methodology and measured results.
10. Local setup.
11. Safety model and limitations.
12. Tests.
13. Future work.

Use relative screenshot paths in `docs/screenshots/`. Capture screenshots from the actual running application. Never use generated mockups as application screenshots or present fixtures as live database output.

## 7. Screenshots to capture

- `01-overview.png`
- `02-query-lab-empty.png`
- `03-query-lab-plan-tree.png`
- `04-node-inspector.png`
- `05-before-after-compare.png`
- `06-dataset-scale-chart.png`
- `07-scenario-library.png`
- `08-learning-center.png`

Use consistent 1440×900 desktop screenshots and at least one mobile/tablet screenshot. Blur or omit any sensitive local information.

## 8. Demo video script (90–120 seconds)

1. “PlanScope helps explain what PostgreSQL actually does when a query runs.”
2. Choose Customer Order Lookup at 100K scale.
3. Run the baseline scenario.
4. Select the main scan node and explain estimates, actual rows, loops and buffers.
5. Toggle the allowlisted index profile and rerun.
6. Compare actual plans and metrics.
7. Explain that PostgreSQL chooses the plan based on statistics, selectivity and cost; an index is not automatically faster.
8. Show the operator learning panel.

## 9. Resume link strategy

Include:
- GitHub repository link.
- Live demo link only if stable and safe.
- Short demo video link if the live deployment is unavailable or slow.

Use a clear project headline: `PlanScope — PostgreSQL Query Plan Explorer`. Avoid inflated claims such as “AI-powered database optimizer” unless that functionality truly exists (it is not in scope).
