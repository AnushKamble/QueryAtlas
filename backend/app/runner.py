from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone

import psycopg

from .config import Settings
from .db import DatabasePools
from .errors import PlanScopeError
from .parser import parse_explain_json
from .scenarios import (
    get_scenario_config,
    resolve_bound_parameters,
    validate_index_profile,
    validate_scale,
)
from .schemas import (
    RunConfigInfo,
    RunDatasetInfo,
    RunEnvironmentInfo,
    RunPlanPayload,
    RunPostgresInfo,
    RunQueryInfo,
    RunRequest,
    RunResponse,
)
from .seeder import prepare_scenario, sandbox_advisory_lock


def execute_safe_scenario_run(
    pools: DatabasePools,
    settings: Settings,
    req: RunRequest,
) -> RunResponse:
    cfg = get_scenario_config(req.scenario_id)
    validate_scale(cfg, req.dataset_scale)
    profile_def = validate_index_profile(cfg, req.index_profile)
    validated_display_params, bound_params = resolve_bound_parameters(cfg, req.parameters)

    explain_sql = f"EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT JSON) {cfg.sql_executable}"
    raw_explain: list | None = None
    pg_version = "16.x"
    shared_buffers: str | None = None
    work_mem: str | None = None

    # Hold the PostgreSQL advisory lock across prepare + read-only query + metadata capture
    with sandbox_advisory_lock(pools) as admin_conn:
        prep = prepare_scenario(
            pools=pools,
            settings=settings,
            cfg=cfg,
            scale=req.dataset_scale,
            index_profile=req.index_profile,
            seed=req.seed,
            force_reseed=False,
            admin_conn=admin_conn,
        )

        try:
            with pools.lab_runner_conn() as conn:
                with conn.transaction():
                    with conn.cursor() as cur:
                        # Enforce read-only mode, fixed search_path, statement_timeout, and lock_timeout
                        cur.execute("SET TRANSACTION READ ONLY;")
                        cur.execute("SET LOCAL search_path = lab;")
                        cur.execute(f"SET LOCAL statement_timeout = {int(settings.statement_timeout_ms)};")
                        cur.execute(f"SET LOCAL lock_timeout = {int(settings.lock_timeout_ms)};")

                        cur.execute("SHOW server_version;")
                        ver_row = cur.fetchone()
                        if ver_row:
                            pg_version = str(next(iter(ver_row.values())))

                        cur.execute("SHOW shared_buffers;")
                        sb_row = cur.fetchone()
                        if sb_row:
                            shared_buffers = str(next(iter(sb_row.values())))

                        cur.execute("SHOW work_mem;")
                        wm_row = cur.fetchone()
                        if wm_row:
                            work_mem = str(next(iter(wm_row.values())))

                        cur.execute(explain_sql, bound_params)
                        explain_row = cur.fetchone()
                        if not explain_row:
                            raise PlanScopeError(
                                code="PLAN_PARSE_FAILED",
                                message="PostgreSQL returned no EXPLAIN output.",
                                status_code=502,
                            )
                        raw_explain = next(iter(explain_row.values()))
        except PlanScopeError:
            raise
        except psycopg.errors.QueryCanceled as exc:
            raise PlanScopeError(
                code="QUERY_TIMEOUT",
                message=f"Query exceeded the {settings.statement_timeout_ms} ms statement timeout.",
                status_code=408,
            ) from exc
        except Exception as exc:
            raise PlanScopeError(
                code="SANDBOX_EXECUTION_FAILED",
                message="Failed to execute curated query in PostgreSQL sandbox.",
                status_code=500,
                details=str(type(exc).__name__),
            ) from exc

    raw_bytes = len(json.dumps(raw_explain).encode("utf-8"))
    if raw_bytes > settings.max_plan_json_bytes:
        raise PlanScopeError(
            code="PLAN_SIZE_EXCEEDED",
            message="Captured EXPLAIN JSON exceeded maximum allowed artifact size.",
            status_code=413,
        )

    root_node, metrics = parse_explain_json(raw_explain)
    now_iso = datetime.now(timezone.utc).isoformat()
    run_id = f"run-{uuid.uuid4().hex[:12]}"

    notes = [
        f"Executed live against PostgreSQL {pg_version} in a read-only transaction (statement_timeout={settings.statement_timeout_ms}ms)."
    ]
    if req.scenario_id == "product-category-selectivity" and validated_display_params.get("selectivity_preset") == "broad":
        notes.append(
            "Broad selectivity (~45% of products): observe whether PostgreSQL chose Seq Scan even if an index is enabled."
        )

    return RunResponse(
        run_id=run_id,
        status="completed",
        created_at=now_iso,
        scenario_id=cfg.detail.id,
        scenario_title=cfg.detail.title,
        isDemoFixture=False,
        fixtureLabel=None,
        note=req.note,
        dataset=RunDatasetInfo(
            scale=req.dataset_scale,
            seed=prep.seed,
            generator_version=settings.generator_version,
            table_row_counts=prep.table_row_counts,
        ),
        configuration=RunConfigInfo(
            index_profile=profile_def.id,
            index_profile_label=profile_def.label,
        ),
        postgres=RunPostgresInfo(version=pg_version),
        query=RunQueryInfo(
            template_id=cfg.detail.queryTemplateId,
            template_version=cfg.detail.queryTemplateVersion,
            sql_display=cfg.detail.sqlDisplay,
            parameters_display=validated_display_params,
        ),
        metrics=metrics,
        plan=RunPlanPayload(
            root=root_node,
            raw_available=True,
            raw_explain_json=raw_explain,
            parser_version=settings.parser_version,
        ),
        environment=RunEnvironmentInfo(
            mode="local_postgres_sandbox",
            shared_buffers=shared_buffers,
            work_mem=work_mem,
            note="Live execution against isolated local PostgreSQL 16 sandbox (planscope_lab_runner).",
        ),
        measurement_notes=notes,
    )
