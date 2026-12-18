import pytest

from app.errors import PlanScopeError
from app.parser import parse_explain_json


def test_parse_nested_loop_and_missing_optional_fields():
    raw_explain = [
        {
            "Plan": {
                "Node Type": "Limit",
                "Startup Cost": 0.71,
                "Total Cost": 28.4,
                "Plan Rows": 25,
                "Plan Width": 44,
                "Actual Startup Time": 0.038,
                "Actual Total Time": 0.175,
                "Actual Rows": 19,
                "Actual Loops": 1,
                "Shared Hit Blocks": 22,
                # Shared Read Blocks intentionally omitted
                "Plans": [
                    {
                        "Node Type": "Nested Loop",
                        "Join Type": "Inner",
                        "Startup Cost": 0.71,
                        "Total Cost": 32.15,
                        "Plan Rows": 16,
                        "Actual Startup Time": 0.036,
                        "Actual Total Time": 0.167,
                        "Actual Rows": 19,
                        "Actual Loops": 1,
                        "Plans": [
                            {
                                "Node Type": "Index Only Scan",
                                "Relation Name": "customers",
                                "Schema": "lab",
                                "Alias": "c",
                                "Index Name": "customers_pkey",
                                "ActualRows": 1,
                                "Actual Rows": 1,
                                "Actual Loops": 1,
                                "Actual Total Time": 0.014,
                            },
                            {
                                "Node Type": "Index Scan",
                                "Relation Name": "orders",
                                "Schema": "lab",
                                "Alias": "o",
                                "Index Name": "idx_orders_customer_created_desc",
                                "Actual Rows": 3,
                                "Actual Loops": 5,
                                "Actual Total Time": 0.025,
                                "Shared Hit Blocks": 19,
                                "Shared Read Blocks": 2,
                            },
                        ],
                    }
                ],
            },
            "Planning Time": 0.31,
            "Execution Time": 0.215,
        }
    ]

    root, metrics = parse_explain_json(raw_explain)
    assert root.id == "root"
    assert root.nodeType == "Limit"
    assert root.sharedReadBlocks is None  # Never coerced to 0!
    assert metrics.plan_node_count == 4
    assert metrics.planning_time_ms == 0.31
    assert metrics.execution_time_ms == 0.215
    assert metrics.shared_hit_blocks == 22
    assert metrics.shared_read_blocks is None

    inner_scan = root.children[0].children[1]
    assert inner_scan.id == "root/0/1"
    assert inner_scan.actualLoops == 5
    assert inner_scan.actualRows == 3
    assert inner_scan.sharedReadBlocks == 2


def test_parse_preserves_unknown_node_types_and_bitmap_hash_agg():
    raw_explain = [
        {
            "Plan": {
                "Node Type": "Aggregate",
                "Plans": [
                    {
                        "Node Type": "Custom Future Vector Scan",
                        "Relation Name": "products",
                        "Actual Rows": 42,
                        "Actual Loops": 1,
                        "Custom Field": "preserved",
                    }
                ],
            },
            "Planning Time": 0.15,
            "Execution Time": 1.2,
        }
    ]

    root, metrics = parse_explain_json(raw_explain)
    assert metrics.plan_node_count == 2
    child = root.children[0]
    assert child.nodeType == "Custom Future Vector Scan"
    assert child.rawFields["Custom Field"] == "preserved"
    assert child.startupCost is None


def test_parse_rejects_invalid_payload():
    with pytest.raises(PlanScopeError) as exc:
        parse_explain_json([{"NotAPlan": {}}])
    assert exc.value.code == "PLAN_PARSE_FAILED"
