# 10 — Security, Testing, Accessibility and Quality Assurance

## 1. Security model

PlanScope is a local-first learning app with a curated PostgreSQL sandbox. The highest-risk area is query execution, because `EXPLAIN ANALYZE` executes the query it explains.

### Mandatory restrictions

- No arbitrary SQL execution from the browser.
- No arbitrary database connection strings.
- No importing or executing user database dumps in MVP.
- Server-authored scenario registry only.
- Fixed query templates and bound values.
- Read-only runner role.
- Separate scenario provisioning credentials.
- Statement timeout and lock timeout.
- Fixed search path.
- Restricted schemas and privileges.
- Maximum dataset scale and bounded result set.
- No superuser role for the API runner.
- Never expose credentials in frontend build variables, logs or error payloads.

### Index DDL

The client sends an index profile enum. The server resolves it to a constant DDL statement. Never interpolate client-provided table, column or index names into SQL.

### SQL injection

All values use parameter binding. Identifiers and SQL structure are constants in a trusted server-side scenario registry. Parameter binding does not make arbitrary SQL structure safe; therefore the client cannot submit SQL text.

### Resource exhaustion

- Enforce allowed dataset scales.
- Bound query duration.
- Prevent overlapping destructive scenario preparations.
- Bound plan JSON artifact size.
- Limit run-history page sizes.
- Handle cancellation/disconnect cleanly where possible.

### Demo mode

Public demo must use pre-seeded synthetic data and the same allowlisted scenarios. Do not expose a proxy or database connection endpoint. Do not allow a visitor to connect arbitrary hosts/databases.

## 2. Testing strategy

### Backend unit tests (pytest)

- Scenario registry validation.
- Parameter validation.
- Index profile allowlist.
- Query template selection.
- Plan JSON parser and normalization.
- Estimate discrepancy calculations.
- Comparison node matching confidence.
- Error code mapping.
- Seed determinism.

### Backend integration tests

Run against a real PostgreSQL container:
- Role permissions.
- Dataset seeding and row counts.
- Index apply/remove idempotency.
- `ANALYZE` after prepare operations.
- Scenario execution returns valid JSON plan.
- Timeout behavior.
- Query runner cannot write data or execute DDL.
- Unsupported scenario/index profile rejected.
- Run artifacts persisted correctly.

### Frontend unit/component tests

- Scenario control state.
- Dirty/stale result indicator.
- Plan-to-React-Flow transformation.
- Missing metric rendering.
- Node inspector mapping.
- Comparison compatibility warnings.
- Error/empty/loading states.

### End-to-end tests (Playwright)

1. Load overview.
2. Start guided demo.
3. Select scenario and scale.
4. Run scenario (real API in integration environment; deterministic mock only in UI design tests).
5. Inspect plan node.
6. Switch metric tab.
7. Toggle index profile and rerun.
8. Compare runs.
9. Save/reopen experiment.
10. Recover from timeout or unavailable database.

## 3. Accessibility requirements

- Keyboard navigable controls.
- Visible focus outlines.
- Tooltips available on focus and hover.
- Contrast meets WCAG AA for standard text where practical.
- Status is not conveyed by color alone.
- Buttons have accessible labels.
- Icon-only controls have tooltips/ARIA labels.
- Charts include a textual summary/table alternative for important metrics.
- Plan nodes should be keyboard focusable and selectable if React Flow interaction supports it; otherwise provide an accessible plan outline/tree list as an alternate navigator.
- Respect reduced motion.

## 4. Visual QA

Capture screenshots at:
- 1440×900.
- 1280×800.
- 1024×768.
- 390×844.

Check:
- No clipped text or overlapping panels.
- Plan node labels readable at normal zoom.
- Inspector is scrollable.
- Graph canvas uses available space.
- Minimap does not hide controls.
- Charts have legible axes/tooltips.
- Long SQL and file-like names wrap/scroll sensibly.
- Empty/error states look intentional.

## 5. Reliability and correctness

- A run result is immutable once completed; reruns create new run IDs.
- A changed configuration marks the previous plan as stale.
- Compare endpoint verifies scenario/scale compatibility.
- PostgreSQL version and query template version are recorded.
- Parser preserves unknown node types and optional fields.
- Failure responses do not leak stack traces or credentials.
- Tests use real plan fixtures from a pinned PostgreSQL version.

## 6. Definition of test completion

Do not report “all tests pass” unless the relevant commands were run and their output inspected. Report test counts by category and identify skipped tests. Do not weaken assertions merely to pass CI.
