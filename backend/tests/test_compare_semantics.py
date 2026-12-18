from app.compare import build_comparison
from app.schemas import (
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


def _make_run(
    run_id: str = "run-1",
    seed: int = 20261218,
    gen_ver: str = "1.0.0",
    tpl_ver: str = "1.0.0",
    pg_ver: str = "16.4",
    shared_buffers: str | None = "128MB",
    work_mem: str | None = "4MB",
    exec_ms: float | None = 10.0,
    root: PlanNode | None = None,
) -> RunResponse:
    default_root = root or PlanNode(
        id="root",
        parentId=None,
        childIndex=0,
        nodeType="Limit",
        children=[
            PlanNode(
                id="root/0",
                parentId="root",
                childIndex=0,
                nodeType="Seq Scan",
                relationName="orders",
            )
        ],
    )
    return RunResponse(
        run_id=run_id,
        status="completed",
        created_at="2026-12-18T10:00:00Z",
        scenario_id="customer-orders-by-date",
        scenario_title="Selective Customer Order Lookup",
        dataset=RunDatasetInfo(
            scale="large",
            seed=seed,
            generator_version=gen_ver,
            table_row_counts={"orders": 100000},
        ),
        configuration=RunConfigInfo(index_profile="baseline", index_profile_label="Baseline"),
        postgres=RunPostgresInfo(version=pg_ver),
        query=RunQueryInfo(
            template_id="customer_orders_v1",
            template_version=tpl_ver,
            sql_display="SELECT 1;",
            parameters_display={"customer_cohort": "selective"},
        ),
        metrics=PlanMetrics(
            planning_time_ms=0.5,
            execution_time_ms=exec_ms,
            plan_node_count=2,
            shared_hit_blocks=10,
            shared_read_blocks=None,
        ),
        plan=RunPlanPayload(root=default_root, raw_available=True, parser_version="1.0.0"),
        environment=RunEnvironmentInfo(
            mode="local_postgres_sandbox",
            shared_buffers=shared_buffers,
            work_mem=work_mem,
            note="test",
        ),
    )


def test_compare_detects_seed_generator_template_pg_and_unknown_settings():
    left = _make_run(run_id="r1", seed=1, gen_ver="1.0.0", tpl_ver="1.0.0", pg_ver="16.4", shared_buffers="128MB")
    right = _make_run(run_id="r2", seed=2, gen_ver="1.1.0", tpl_ver="2.0.0", pg_ver="17.0", shared_buffers=None)

    comp = build_comparison(left, right)
    assert comp.compatibility.controlled_comparable is False
    assert comp.compatibility.same_seed is False
    assert comp.compatibility.same_generator_version is False
    assert comp.compatibility.same_template_version is False
    assert comp.compatibility.same_pg_version is False
    assert comp.compatibility.same_pg_settings is False
    joined = " ".join(comp.compatibility.warnings)
    assert "seeds differ" in joined
    assert "Generator versions differ" in joined
    assert "Query template versions differ" in joined
    assert "PostgreSQL versions differ" in joined
    assert "unknown" in joined


def test_compare_zero_baseline_does_not_divide_by_zero():
    left = _make_run(run_id="r1", exec_ms=0.0)
    right = _make_run(run_id="r2", exec_ms=2.5)
    comp = build_comparison(left, right)
    assert comp.metric_deltas.execution_time_delta_ms == 2.5
    assert comp.metric_deltas.execution_time_delta_pct is None
    assert comp.metric_deltas.shared_read_blocks_delta is None


def test_compare_preserves_heuristic_confidence_and_unmatched_nodes():
    left_root = PlanNode(
        id="root",
        parentId=None,
        childIndex=0,
        nodeType="Limit",
        children=[
            PlanNode(
                id="root/0",
                parentId="root",
                childIndex=0,
                nodeType="Sort",
                children=[
                    PlanNode(
                        id="root/0/0",
                        parentId="root/0",
                        childIndex=0,
                        nodeType="Seq Scan",
                        relationName="orders",
                    )
                ],
            )
        ],
    )
    right_root = PlanNode(
        id="root",
        parentId=None,
        childIndex=0,
        nodeType="Limit",
        children=[
            PlanNode(
                id="root/0",
                parentId="root",
                childIndex=0,
                nodeType="Index Scan",
                relationName="orders",
            )
        ],
    )
    comp = build_comparison(_make_run("l", root=left_root), _make_run("r", root=right_root))
    by_left = {m.leftNodeId: m for m in comp.node_matches}
    assert by_left["root"].confidence == "high"
    assert by_left["root/0"].status == "removed"
    assert by_left["root/0"].confidence == "none"
    assert by_left["root/0/0"].rightNodeId == "root/0"
    assert by_left["root/0/0"].confidence == "tentative"
