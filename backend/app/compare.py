from __future__ import annotations

import json
from .schemas import (
    ComparisonCompatibility,
    ComparisonMetricDeltas,
    ComparisonResponse,
    NodeMatchPair,
    PlanNode,
    RunResponse,
)


def _operator_family(node_type: str) -> str:
    t = node_type.lower()
    if "scan" in t:
        return "scan"
    if "join" in t or "nested loop" in t:
        return "join"
    if "sort" in t or "aggregate" in t or "limit" in t or "group" in t:
        return "sort_agg"
    return "other"


def _flatten(node: PlanNode) -> list[PlanNode]:
    out = [node]
    for c in node.children:
        out.extend(_flatten(c))
    return out


def match_plan_nodes(left_root: PlanNode, right_root: PlanNode) -> list[NodeMatchPair]:
    left_nodes = _flatten(left_root)
    right_nodes = _flatten(right_root)
    right_by_id = {n.id: n for n in right_nodes}
    matched_right: set[str] = set()
    pairs: list[NodeMatchPair] = []

    for left in left_nodes:
        exact = right_by_id.get(left.id)
        if exact and exact.id not in matched_right:
            same_type = exact.nodeType == left.nodeType
            same_rel = (exact.relationName or "") == (left.relationName or "")
            if same_type and same_rel:
                matched_right.add(exact.id)
                pairs.append(
                    NodeMatchPair(
                        leftNodeId=left.id,
                        rightNodeId=exact.id,
                        confidence="high",
                        reason="Matched by structural path, operator type, and relation",
                        status="matched",
                    )
                )
                continue
            if same_rel and left.relationName:
                matched_right.add(exact.id)
                pairs.append(
                    NodeMatchPair(
                        leftNodeId=left.id,
                        rightNodeId=exact.id,
                        confidence="tentative",
                        reason=f"Same path and relation ({left.relationName}), operator changed from {left.nodeType} to {exact.nodeType}",
                        status="changed",
                    )
                )
                continue

        candidate = next(
            (
                r
                for r in right_nodes
                if r.id not in matched_right
                and left.relationName
                and r.relationName == left.relationName
                and _operator_family(r.nodeType) == _operator_family(left.nodeType)
            ),
            None,
        )
        if candidate:
            matched_right.add(candidate.id)
            pairs.append(
                NodeMatchPair(
                    leftNodeId=left.id,
                    rightNodeId=candidate.id,
                    confidence="tentative",
                    reason=f"Tentative match on relation '{left.relationName}' at different tree position ({left.id} vs {candidate.id})",
                    status="matched" if candidate.nodeType == left.nodeType else "changed",
                )
            )
        else:
            pairs.append(
                NodeMatchPair(
                    leftNodeId=left.id,
                    rightNodeId=None,
                    confidence="none",
                    reason="No confident counterpart found in right plan",
                    status="removed",
                )
            )

    for right in right_nodes:
        if right.id not in matched_right:
            pairs.append(
                NodeMatchPair(
                    leftNodeId=None,
                    rightNodeId=right.id,
                    confidence="none",
                    reason="Node appears only in right plan",
                    status="added",
                )
            )

    return pairs


def build_comparison(left: RunResponse, right: RunResponse) -> ComparisonResponse:
    same_scenario = left.scenario_id == right.scenario_id
    same_scale = left.dataset.scale == right.dataset.scale
    same_pg = left.postgres.version == right.postgres.version
    same_params = json.dumps(left.query.parameters_display, sort_keys=True) == json.dumps(
        right.query.parameters_display, sort_keys=True
    )

    warnings: list[str] = []
    if not same_scenario:
        warnings.append("Selected runs belong to different scenarios. Plan comparison is not meaningful.")
    if not same_scale:
        warnings.append(
            f"Dataset scales differ ({left.dataset.scale} vs {right.dataset.scale}). Row counts and timings are not directly comparable."
        )
    if not same_pg:
        warnings.append(f"PostgreSQL versions differ ({left.postgres.version} vs {right.postgres.version}).")
    if not same_params:
        warnings.append("Query parameter presets differ between the two runs.")

    l_exec = left.metrics.execution_time_ms
    r_exec = right.metrics.execution_time_ms
    exec_delta = round(r_exec - l_exec, 3) if l_exec is not None and r_exec is not None else None
    exec_pct = round((exec_delta / l_exec) * 100.0, 1) if exec_delta is not None and l_exec and l_exec > 0 else None

    l_plan = left.metrics.planning_time_ms
    r_plan = right.metrics.planning_time_ms
    plan_delta = round(r_plan - l_plan, 3) if l_plan is not None and r_plan is not None else None

    l_hit = left.metrics.shared_hit_blocks
    r_hit = right.metrics.shared_hit_blocks
    hit_delta = (r_hit - l_hit) if l_hit is not None and r_hit is not None else None

    l_read = left.metrics.shared_read_blocks
    r_read = right.metrics.shared_read_blocks
    read_delta = (r_read - l_read) if l_read is not None and r_read is not None else None

    matches = match_plan_nodes(left.plan.root, right.plan.root)
    notes: list[str] = []
    if left.plan.root.nodeType != right.plan.root.nodeType:
        notes.append(f"Root operator changed from {left.plan.root.nodeType} to {right.plan.root.nodeType}.")
    added = sum(1 for m in matches if m.status == "added")
    removed = sum(1 for m in matches if m.status == "removed")
    if added or removed:
        notes.append(f"Plan shape differs ({removed} node(s) unmatched on left, {added} node(s) unmatched on right).")
    if not notes:
        notes.append("Both runs share the same top-level plan structure.")

    return ComparisonResponse(
        left_run=left,
        right_run=right,
        compatibility=ComparisonCompatibility(
            compatible=same_scenario and same_scale and same_params,
            same_scenario=same_scenario,
            same_scale=same_scale,
            same_pg_version=same_pg,
            same_parameters=same_params,
            warnings=warnings,
        ),
        metric_deltas=ComparisonMetricDeltas(
            execution_time_delta_ms=exec_delta,
            execution_time_delta_pct=exec_pct,
            planning_time_delta_ms=plan_delta,
            plan_node_count_delta=right.metrics.plan_node_count - left.metrics.plan_node_count,
            shared_hit_blocks_delta=hit_delta,
            shared_read_blocks_delta=read_delta,
        ),
        node_matches=matches,
        summary_notes=notes,
    )
