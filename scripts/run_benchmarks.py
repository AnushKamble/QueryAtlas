"""
PlanScope Benchmark Runner (09_BENCHMARK_AND_PERFORMANCE_PLAN.md)
Executes real scenarios against PostgreSQL 16 via the backend seeder/runner/parser,
records raw per-run timings to benchmarks/raw/pg16_benchmarks.csv, and prints summary stats.
"""
from __future__ import annotations

import csv
import json
import os
import platform
import statistics
import sys
import time
from pathlib import Path

# Allow running from repo root with backend/ on sys.path
REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "backend"))

from app.config import Settings
from app.db import DatabasePools
from app.runner import execute_safe_scenario_run
from app.scenarios import get_scenario_config
from app.schemas import DatasetScale, RunRequest
from app.seeder import prepare_scenario


def percentile(values: list[float], pct: float) -> float:
    if not values:
        return 0.0
    s = sorted(values)
    k = (len(s) - 1) * (pct / 100.0)
    f = int(k)
    c = min(f + 1, len(s) - 1)
    if f == c:
        return s[f]
    return s[f] + (k - f) * (s[c] - s[f])


def main() -> None:
    os.environ.setdefault("POSTGRES_HOST", "localhost")
    settings = Settings()
    pools = DatabasePools(settings)
    pools.open_all()

    raw_dir = REPO_ROOT / "benchmarks" / "raw"
    raw_dir.mkdir(parents=True, exist_ok=True)
    csv_path = raw_dir / "pg16_benchmarks.csv"
    plans_path = raw_dir / "sample_plans.json"

    try:
        # 1. Record environment settings
        env_info: dict[str, str] = {
            "python_version": platform.python_version(),
            "platform": platform.platform(),
            "processor": platform.processor() or "unknown",
        }
        with pools.lab_runner_conn() as conn:
            with conn.cursor() as cur:
                for guc in ("server_version", "shared_buffers", "work_mem", "effective_cache_size", "random_page_cost"):
                    cur.execute(f"SHOW {guc};")
                    row = cur.fetchone()
                    if row:
                        env_info[guc] = str(next(iter(row.values())))

        print("ENVIRONMENT:", json.dumps(env_info, indent=2))

        # 2. Measure deterministic seeding time per scale
        seed_timings: list[dict] = []
        cfg_a = get_scenario_config("customer-orders-by-date")
        for scale in ("small", "medium", "large"):
            t0 = time.perf_counter()
            prep = prepare_scenario(pools, settings, cfg_a, scale, "baseline", force_reseed=True)
            elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            seed_timings.append(
                {
                    "scale": scale,
                    "seed_and_analyze_ms": elapsed_ms,
                    "table_row_counts": prep.table_row_counts,
                }
            )
            print(f"SEED {scale}: {elapsed_ms} ms -> {prep.table_row_counts}")

        # 3. Workload matrix: 3 scenarios x (medium, large) x 2 index profiles (+ narrow/broad for B)
        workloads: list[tuple[str, DatasetScale, str, dict[str, str]]] = [
            ("customer-orders-by-date", "medium", "baseline", {"customer_cohort": "selective", "date_window": "recent_30d"}),
            ("customer-orders-by-date", "medium", "customer_date_index", {"customer_cohort": "selective", "date_window": "recent_30d"}),
            ("customer-orders-by-date", "large", "baseline", {"customer_cohort": "selective", "date_window": "recent_30d"}),
            ("customer-orders-by-date", "large", "customer_date_index", {"customer_cohort": "selective", "date_window": "recent_30d"}),
            ("product-category-selectivity", "large", "baseline", {"selectivity_preset": "narrow"}),
            ("product-category-selectivity", "large", "category_index", {"selectivity_preset": "narrow"}),
            ("product-category-selectivity", "large", "baseline", {"selectivity_preset": "broad"}),
            ("product-category-selectivity", "large", "category_index", {"selectivity_preset": "broad"}),
            ("order-summary-join", "large", "baseline", {"order_status": "refunded"}),
            ("order-summary-join", "large", "join_fk_indexes", {"order_status": "refunded"}),
        ]

        warmup_iters = 2
        measured_iters = 10
        raw_rows: list[dict] = []
        sample_plans: dict[str, dict] = {}
        summary_rows: list[dict] = []

        for scenario_id, scale, profile, params in workloads:
            req = RunRequest(
                scenario_id=scenario_id,
                dataset_scale=scale,
                index_profile=profile,
                parameters=params,
            )
            for _ in range(warmup_iters):
                execute_safe_scenario_run(pools, settings, req)

            exec_times: list[float] = []
            plan_times: list[float] = []
            root_types: list[str] = []
            node_counts: list[int] = []
            last_run = None

            for rep in range(1, measured_iters + 1):
                t_api_start = time.perf_counter()
                run = execute_safe_scenario_run(pools, settings, req)
                api_ms = round((time.perf_counter() - t_api_start) * 1000.0, 2)
                last_run = run

                exec_ms = float(run.metrics.execution_time_ms or 0.0)
                plan_ms = float(run.metrics.planning_time_ms or 0.0)
                exec_times.append(exec_ms)
                plan_times.append(plan_ms)
                root_types.append(run.plan.root.nodeType)
                node_counts.append(run.metrics.plan_node_count)

                raw_rows.append(
                    {
                        "scenario_id": scenario_id,
                        "scale": scale,
                        "index_profile": profile,
                        "parameters": json.dumps(params, sort_keys=True),
                        "rep": rep,
                        "planning_time_ms": plan_ms,
                        "execution_time_ms": exec_ms,
                        "end_to_end_runner_ms": api_ms,
                        "plan_node_count": run.metrics.plan_node_count,
                        "root_node_type": run.plan.root.nodeType,
                        "shared_hit_blocks": run.metrics.shared_hit_blocks,
                        "shared_read_blocks": run.metrics.shared_read_blocks,
                    }
                )

            key = f"{scenario_id}|{scale}|{profile}|{json.dumps(params, sort_keys=True)}"
            if last_run:
                sample_plans[key] = last_run.plan.raw_explain_json

            summary = {
                "scenario_id": scenario_id,
                "scale": scale,
                "index_profile": profile,
                "parameters": params,
                "samples": measured_iters,
                "root_node_type": root_types[-1],
                "plan_node_count": node_counts[-1],
                "exec_median_ms": round(statistics.median(exec_times), 3),
                "exec_p95_ms": round(percentile(exec_times, 95), 3),
                "exec_min_ms": round(min(exec_times), 3),
                "exec_max_ms": round(max(exec_times), 3),
                "plan_median_ms": round(statistics.median(plan_times), 3),
            }
            summary_rows.append(summary)
            print("SUMMARY:", json.dumps(summary))

        with open(csv_path, "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=list(raw_rows[0].keys()))
            writer.writeheader()
            writer.writerows(raw_rows)

        with open(plans_path, "w", encoding="utf-8") as f:
            json.dump(
                {"environment": env_info, "seeding": seed_timings, "summaries": summary_rows, "sample_plans": sample_plans},
                f,
                indent=2,
            )

        print(f"Saved raw CSV to {csv_path} and sample plans to {plans_path}")
    finally:
        pools.close_all()


if __name__ == "__main__":
    main()
