from __future__ import annotations

from typing import Any

from .errors import PlanScopeError
from .schemas import PlanMetrics, PlanNode


def _opt_int(val: Any) -> int | None:
    if val is None:
        return None
    return int(val)


def _opt_float(val: Any) -> float | None:
    if val is None:
        return None
    return float(val)


def _normalize_node(
    raw_node: dict[str, Any],
    node_id: str,
    parent_id: str | None,
    child_index: int,
) -> PlanNode:
    if not isinstance(raw_node, dict) or "Node Type" not in raw_node:
        raise PlanScopeError(
            code="PLAN_PARSE_FAILED",
            message="PostgreSQL EXPLAIN node is missing required 'Node Type' field.",
            status_code=502,
        )

    raw_children = raw_node.get("Plans") or []
    children = [
        _normalize_node(child, f"{node_id}/{idx}", node_id, idx)
        for idx, child in enumerate(raw_children)
    ]

    # Preserve raw fields without the nested Plans array so rawFields stays focused on this node
    raw_fields = {k: v for k, v in raw_node.items() if k != "Plans"}

    return PlanNode(
        id=node_id,
        parentId=parent_id,
        childIndex=child_index,
        nodeType=str(raw_node["Node Type"]),
        relationName=raw_node.get("Relation Name"),
        schema_name=raw_node.get("Schema"),
        alias=raw_node.get("Alias"),
        indexName=raw_node.get("Index Name"),
        joinType=raw_node.get("Join Type"),
        scanDirection=raw_node.get("Scan Direction"),
        startupCost=_opt_float(raw_node.get("Startup Cost")),
        totalCost=_opt_float(raw_node.get("Total Cost")),
        planRows=_opt_int(raw_node.get("Plan Rows")),
        planWidth=_opt_int(raw_node.get("Plan Width")),
        actualStartupTimeMs=_opt_float(raw_node.get("Actual Startup Time")),
        actualTotalTimeMs=_opt_float(raw_node.get("Actual Total Time")),
        actualRows=_opt_int(raw_node.get("Actual Rows")),
        actualLoops=_opt_int(raw_node.get("Actual Loops")),
        sharedHitBlocks=_opt_int(raw_node.get("Shared Hit Blocks")),
        sharedReadBlocks=_opt_int(raw_node.get("Shared Read Blocks")),
        sharedDirtiedBlocks=_opt_int(raw_node.get("Shared Dirtied Blocks")),
        sharedWrittenBlocks=_opt_int(raw_node.get("Shared Written Blocks")),
        localHitBlocks=_opt_int(raw_node.get("Local Hit Blocks")),
        localReadBlocks=_opt_int(raw_node.get("Local Read Blocks")),
        tempReadBlocks=_opt_int(raw_node.get("Temp Read Blocks")),
        tempWrittenBlocks=_opt_int(raw_node.get("Temp Written Blocks")),
        rowsRemovedByFilter=_opt_int(raw_node.get("Rows Removed by Filter")),
        rowsRemovedByJoinFilter=_opt_int(raw_node.get("Rows Removed by Join Filter")),
        workersPlanned=_opt_int(raw_node.get("Workers Planned")),
        workersLaunched=_opt_int(raw_node.get("Workers Launched")),
        children=children,
        rawFields=raw_fields,
    )


def count_plan_nodes(node: PlanNode) -> int:
    return 1 + sum(count_plan_nodes(child) for child in node.children)


def parse_explain_json(raw_explain: Any) -> tuple[PlanNode, PlanMetrics]:
    """
    Parses PostgreSQL EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT JSON) output.
    - Preserves unknown node types and all raw fields.
    - Keeps missing optional metrics as None (never coerces missing to 0).
    - Uses stable local path IDs ('root', 'root/0', ...).
    """
    if not isinstance(raw_explain, list) or len(raw_explain) == 0 or not isinstance(raw_explain[0], dict):
        raise PlanScopeError(
            code="PLAN_PARSE_FAILED",
            message="Unexpected EXPLAIN JSON top-level structure from PostgreSQL.",
            status_code=502,
        )

    top = raw_explain[0]
    raw_plan = top.get("Plan")
    if not isinstance(raw_plan, dict):
        raise PlanScopeError(
            code="PLAN_PARSE_FAILED",
            message="EXPLAIN JSON is missing top-level 'Plan' object.",
            status_code=502,
        )

    root = _normalize_node(raw_plan, "root", None, 0)
    node_count = count_plan_nodes(root)

    trigger_time_ms: float | None = None
    triggers = top.get("Triggers")
    if isinstance(triggers, list) and len(triggers) > 0:
        trigger_time_ms = sum(float(t.get("Time", 0.0)) for t in triggers if isinstance(t, dict))

    metrics = PlanMetrics(
        planning_time_ms=_opt_float(top.get("Planning Time")),
        execution_time_ms=_opt_float(top.get("Execution Time")),
        trigger_time_ms=trigger_time_ms,
        plan_node_count=node_count,
        shared_hit_blocks=root.sharedHitBlocks,
        shared_read_blocks=root.sharedReadBlocks,
        temp_read_blocks=root.tempReadBlocks,
        temp_written_blocks=root.tempWrittenBlocks,
    )
    return root, metrics
