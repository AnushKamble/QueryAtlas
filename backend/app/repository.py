from __future__ import annotations

import json
from typing import Any

from psycopg.types.json import Jsonb

from .db import DatabasePools
from .errors import PlanScopeError
from .schemas import (
    DatasetScale,
    ExperimentSummary,
    PlanMetrics,
    PlanNode,
    RunConfigInfo,
    RunDatasetInfo,
    RunEnvironmentInfo,
    RunPlanPayload,
    RunPostgresInfo,
    RunQueryInfo,
    RunResponse,
)


def save_run(pools: DatabasePools, run: RunResponse) -> None:
    with pools.meta_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO public.scenario_runs (
                  run_id, scenario_id, scenario_title, dataset_scale, dataset_seed,
                  generator_version, table_row_counts, index_profile, index_profile_label,
                  postgres_version, query_template_id, query_template_version, sql_display,
                  parameters_display, started_at, completed_at, status, planning_time_ms,
                  execution_time_ms, plan_node_count, shared_hit_blocks, shared_read_blocks,
                  temp_read_blocks, temp_written_blocks, root_node_type, raw_plan,
                  normalized_plan, environment_metadata, measurement_notes, note
                ) VALUES (
                  %(run_id)s, %(scenario_id)s, %(scenario_title)s, %(dataset_scale)s, %(dataset_seed)s,
                  %(generator_version)s, %(table_row_counts)s, %(index_profile)s, %(index_profile_label)s,
                  %(postgres_version)s, %(query_template_id)s, %(query_template_version)s, %(sql_display)s,
                  %(parameters_display)s, %(started_at)s, %(completed_at)s, %(status)s, %(planning_time_ms)s,
                  %(execution_time_ms)s, %(plan_node_count)s, %(shared_hit_blocks)s, %(shared_read_blocks)s,
                  %(temp_read_blocks)s, %(temp_written_blocks)s, %(root_node_type)s, %(raw_plan)s,
                  %(normalized_plan)s, %(environment_metadata)s, %(measurement_notes)s, %(note)s
                )
                """,
                {
                    "run_id": run.run_id,
                    "scenario_id": run.scenario_id,
                    "scenario_title": run.scenario_title,
                    "dataset_scale": run.dataset.scale,
                    "dataset_seed": run.dataset.seed,
                    "generator_version": run.dataset.generator_version,
                    "table_row_counts": Jsonb(run.dataset.table_row_counts),
                    "index_profile": run.configuration.index_profile,
                    "index_profile_label": run.configuration.index_profile_label,
                    "postgres_version": run.postgres.version,
                    "query_template_id": run.query.template_id,
                    "query_template_version": run.query.template_version,
                    "sql_display": run.query.sql_display,
                    "parameters_display": Jsonb(run.query.parameters_display),
                    "started_at": run.created_at,
                    "completed_at": run.created_at,
                    "status": run.status,
                    "planning_time_ms": run.metrics.planning_time_ms,
                    "execution_time_ms": run.metrics.execution_time_ms,
                    "plan_node_count": run.metrics.plan_node_count,
                    "shared_hit_blocks": run.metrics.shared_hit_blocks,
                    "shared_read_blocks": run.metrics.shared_read_blocks,
                    "temp_read_blocks": run.metrics.temp_read_blocks,
                    "temp_written_blocks": run.metrics.temp_written_blocks,
                    "root_node_type": run.plan.root.nodeType,
                    "raw_plan": Jsonb(run.plan.raw_explain_json) if run.plan.raw_available else None,
                    "normalized_plan": Jsonb(run.plan.root.model_dump(by_alias=True)),
                    "environment_metadata": Jsonb(
                        {
                            "environment": run.environment.model_dump(),
                            "parser_version": run.plan.parser_version,
                        }
                    ),
                    "measurement_notes": Jsonb(run.measurement_notes),
                    "note": run.note,
                },
            )
        conn.commit()


def _row_to_run_response(row: dict[str, Any]) -> RunResponse:
    env_meta = row["environment_metadata"]
    env_obj = env_meta.get("environment", {})
    parser_ver = env_meta.get("parser_version", "1.0.0")

    return RunResponse(
        run_id=row["run_id"],
        status=row["status"],
        created_at=row["started_at"].isoformat(),
        scenario_id=row["scenario_id"],
        scenario_title=row["scenario_title"],
        isDemoFixture=False,
        fixtureLabel=None,
        note=row.get("note"),
        dataset=RunDatasetInfo(
            scale=row["dataset_scale"],
            seed=int(row["dataset_seed"]),
            generator_version=row["generator_version"],
            table_row_counts=row["table_row_counts"],
        ),
        configuration=RunConfigInfo(
            index_profile=row["index_profile"],
            index_profile_label=row["index_profile_label"],
        ),
        postgres=RunPostgresInfo(version=row["postgres_version"]),
        query=RunQueryInfo(
            template_id=row["query_template_id"],
            template_version=row["query_template_version"],
            sql_display=row["sql_display"],
            parameters_display=row["parameters_display"],
        ),
        metrics=PlanMetrics(
            planning_time_ms=row["planning_time_ms"],
            execution_time_ms=row["execution_time_ms"],
            plan_node_count=int(row["plan_node_count"]),
            shared_hit_blocks=row["shared_hit_blocks"],
            shared_read_blocks=row["shared_read_blocks"],
            temp_read_blocks=row["temp_read_blocks"],
            temp_written_blocks=row["temp_written_blocks"],
        ),
        plan=RunPlanPayload(
            root=PlanNode.model_validate(row["normalized_plan"]),
            raw_available=row["raw_plan"] is not None,
            raw_explain_json=row["raw_plan"],
            parser_version=parser_ver,
        ),
        environment=RunEnvironmentInfo.model_validate(env_obj),
        measurement_notes=row["measurement_notes"],
    )


def get_run_by_id(pools: DatabasePools, run_id: str) -> RunResponse:
    with pools.meta_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM public.scenario_runs WHERE run_id = %s;", (run_id,))
            row = cur.fetchone()
    if not row:
        raise PlanScopeError(
            code="RUN_NOT_FOUND",
            message=f"Run '{run_id}' was not found.",
            status_code=404,
        )
    return _row_to_run_response(row)


def list_runs(
    pools: DatabasePools,
    scenario_id: str | None = None,
    dataset_scale: DatasetScale | None = None,
    index_profile: str | None = None,
    limit: int = 50,
) -> list[ExperimentSummary]:
    bounded_limit = max(1, min(limit, 100))
    clauses: list[str] = []
    params: list[Any] = []

    if scenario_id:
        clauses.append("scenario_id = %s")
        params.append(scenario_id)
    if dataset_scale:
        clauses.append("dataset_scale = %s")
        params.append(dataset_scale)
    if index_profile:
        clauses.append("index_profile = %s")
        params.append(index_profile)

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    params.append(bounded_limit)

    sql = f"""
        SELECT
          run_id, scenario_id, scenario_title, started_at, dataset_scale,
          index_profile, index_profile_label, execution_time_ms, planning_time_ms,
          plan_node_count, root_node_type, postgres_version, status,
          parameters_display, note
        FROM public.scenario_runs
        {where_sql}
        ORDER BY started_at DESC
        LIMIT %s;
    """

    with pools.meta_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, params)
            rows = cur.fetchall()

    return [
        ExperimentSummary(
            run_id=r["run_id"],
            scenario_id=r["scenario_id"],
            scenario_title=r["scenario_title"],
            created_at=r["started_at"].isoformat(),
            dataset_scale=r["dataset_scale"],
            index_profile=r["index_profile"],
            index_profile_label=r["index_profile_label"],
            execution_time_ms=r["execution_time_ms"],
            planning_time_ms=r["planning_time_ms"],
            plan_node_count=int(r["plan_node_count"]),
            root_node_type=r["root_node_type"],
            postgres_version=r["postgres_version"],
            status=r["status"],
            isDemoFixture=False,
            parameters_display=r["parameters_display"],
            note=r.get("note"),
        )
        for r in rows
    ]


def clear_run_history(pools: DatabasePools) -> int:
    with pools.meta_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM public.scenario_runs;")
            deleted = cur.rowcount
        conn.commit()
    return int(deleted or 0)
