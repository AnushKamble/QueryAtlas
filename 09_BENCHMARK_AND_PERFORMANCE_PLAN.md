# 09 — Benchmark and Performance Plan

## 1. Benchmark philosophy

Benchmarks are evidence, not marketing copy. Report actual results, workload and environment. Do not convert proposed thresholds into achievements. Query timings vary due to CPU, disk, shared buffers, OS cache, PostgreSQL version/settings, data distribution, planner statistics and background load.

The primary product benchmark is correctness/fidelity of the displayed plan. Performance benchmarks are secondary and must not misrepresent PostgreSQL behavior.

## 2. Benchmark categories

### A. Scenario execution

For three curated scenarios at each supported scale:
- Run two warm-up iterations.
- Run at least 10 measured repetitions for an interactive comparison.
- For resume-worthy p95 claims, prefer 30 or more measured repetitions where runtime budget permits; p95 from only 10 observations is unstable.
- Record each individual duration.
- Report median, p95, min/max and sample count.
- Preserve plan JSON for at least one representative run per configuration.

Run indexed and baseline configurations under the same PostgreSQL version, same seed, same scale and same scenario parameters. Alternate the order of configurations where practical to reduce order bias. Do not claim fully controlled cold-cache experiments unless cache state is genuinely controlled.

### B. Plan fidelity

For each supported scenario:
- Capture the PostgreSQL JSON plan.
- Parse it to normalized nodes.
- Verify node count, node types, parent-child relationships and essential metrics against the raw plan.
- Verify that the UI displays the same values and units.
- Test absent fields and unknown node types.

Target: 100% fidelity on supported fixtures and required fields. This is a correctness target, not a performance target.

### C. UI visualization performance

Use a fixed deterministic set of plan fixtures with increasing node counts (e.g. 10, 50, 100, 200 nodes). Measure:
- Time to map normalized tree to React Flow nodes/edges.
- First usable render (define exact measurement point).
- Node selection response.
- Fit-view operation.
- Collapse/expand behavior.

Record browser, device, viewport, build mode and fixture size. Do not use only a development-mode timing for resume claims without saying so.

### D. Dataset preparation

Measure seeding and index preparation separately from query execution. Record row counts and data-generation seed. Use bulk insertion/COPY as appropriate.

## 3. Proposed benchmark workload

Three scenarios × three scales × two index profiles:
- Scenario A customer/date selective lookup.
- Scenario B category filter with selective and broad presets.
- Scenario C join/aggregation.
- Scales: 1K, 10K, 100K; 500K optional.
- Index profiles: baseline and scenario-specific allowlisted index.

Not every combination needs a full benchmark matrix on every local run. P0: cover all three scenarios at 100K and at least one additional scale; then run focused experiments.

## 4. Metrics to record

Run-level:
- Planning time (ms).
- Execution time (ms).
- Buffer counters (blocks).
- Plan node count.
- Rows returned when applicable.
- PostgreSQL version.
- Scenario ID/template version.
- Dataset scale/seed/generator version.
- Index profile.

UI:
- Plan parsing duration.
- Node/edge count.
- First usable render.
- Selection interaction latency.
- Compare rendering time.

## 5. Proposed targets (not guaranteed)

- Plan parser correctly normalizes 100% of supported test fixtures.
- Query Lab can run each bounded scenario without exceeding its configured statement timeout on the documented development machine.
- 1,000-row, 10,000-row and 100,000-row datasets can be prepared reproducibly within reasonable local resource limits; record actual time rather than asserting a universal target.
- Plan visualization first usable render target: under ~2 seconds for a 200-node fixture on the documented development machine/browser. Use a more realistic, smaller node target if the actual plan tree is smaller.
- Comparison view correctly identifies supported structural differences on deterministic fixture pairs.

Do not require every indexed scenario to become faster. At least one scenario should demonstrate why an index can be ignored or unhelpful.

## 6. Benchmark protocol

1. Pin PostgreSQL image/version and record `SHOW` settings relevant to planner/cache behavior.
2. Record CPU, RAM, OS, Docker resource limits and storage type.
3. Recreate or reset dataset from fixed seed.
4. Run `ANALYZE` on affected tables.
5. Apply index profile.
6. Run two warm-ups.
7. Run measured repetitions.
8. Store raw per-run data in CSV/JSON.
9. Calculate median and p95 with documented method.
10. Save representative raw `EXPLAIN` JSON.
11. Repeat for the other index profile using the same dataset/parameters.
12. Explain any plan choice that differs from the teaching expectation.

## 7. Resume claim rules

A resume metric must include enough context to be meaningful. Good form:

“Compared indexed and baseline query plans across 100K-row synthetic datasets using 30 repeated runs; measured median/p95 execution times and verified plan changes across three curated scenarios.”

Use exact numerical values only after measurement. Avoid “optimized queries by 90%” unless the comparison, baseline, query and environment are explicit and reproducible.

## 8. Benchmark deliverables

- `docs/BENCHMARK_PLAN.md` (this methodology).
- `docs/BENCHMARK_RESULTS.md` (actual results only).
- `benchmarks/raw/` (CSV/JSON results, no secrets).
- `benchmarks/fixtures/` (scenario/plan fixtures).
- CLI or scripts to rerun measurements.
