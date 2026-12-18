from fastapi.testclient import TestClient
import pytest

from app.errors import PlanScopeError
from app.main import create_app
from app.scenarios import (
    get_scenario_config,
    resolve_bound_parameters,
    validate_index_profile,
    validate_scale,
)

client = TestClient(create_app(use_lifespan=False))


def test_list_and_get_scenarios_via_api():
    res = client.get("/api/v1/scenarios")
    assert res.status_code == 200
    data = res.json()
    assert len(data) == 3
    ids = {s["id"] for s in data}
    assert ids == {"customer-orders-by-date", "product-category-selectivity", "order-summary-join"}

    detail = client.get("/api/v1/scenarios/customer-orders-by-date")
    assert detail.status_code == 200
    assert detail.json()["queryTemplateId"] == "customer_orders_v1"

    missing = client.get("/api/v1/scenarios/does-not-exist")
    assert missing.status_code == 404
    assert missing.json()["code"] == "SCENARIO_NOT_FOUND"


def test_parameter_and_index_allowlist_validation():
    cfg = get_scenario_config("product-category-selectivity")
    validate_scale(cfg, "large")
    validate_index_profile(cfg, "category_index")

    with pytest.raises(PlanScopeError) as exc_idx:
        validate_index_profile(cfg, "DROP TABLE products;--")
    assert exc_idx.value.code == "INVALID_INDEX_PROFILE"

    with pytest.raises(PlanScopeError) as exc_param:
        resolve_bound_parameters(cfg, {"selectivity_preset": "1 OR 1=1"})
    assert exc_param.value.code == "INVALID_SCENARIO_PARAMETER"

    with pytest.raises(PlanScopeError) as exc_unknown:
        resolve_bound_parameters(cfg, {"arbitrary_sql": "SELECT 1"})
    assert exc_unknown.value.code == "INVALID_SCENARIO_PARAMETER"


def test_run_request_rejects_arbitrary_sql_or_invalid_profile():
    # Even if a client tries to send invalid index_profile or invalid scenario_id, API rejects it
    res = client.post(
        "/api/v1/runs",
        json={
            "scenario_id": "customer-orders-by-date",
            "dataset_scale": "small",
            "index_profile": "malicious_index",
            "parameters": {},
        },
    )
    assert res.status_code == 400
    assert res.json()["code"] == "INVALID_INDEX_PROFILE"
