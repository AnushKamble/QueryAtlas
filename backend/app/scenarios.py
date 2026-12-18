from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

from .errors import PlanScopeError
from .schemas import (
    DatasetScale,
    DatasetScaleInfo,
    IndexProfileDefinition,
    ScenarioDetail,
    ScenarioParameterDef,
    ScenarioParameterOption,
    ScenarioSchemaColumn,
    ScenarioSchemaTable,
    ScenarioSummary,
)

# Deterministic reference timestamp for seeded data
REFERENCE_END_TS = datetime(2026, 12, 18, 0, 0, 0, tzinfo=timezone.utc)


@dataclass(frozen=True)
class ServerScenarioConfig:
    detail: ScenarioDetail
    sql_executable: str
    create_index_ddl: dict[str, tuple[str, ...]]
    drop_all_optional_indexes_ddl: tuple[str, ...]
    analyze_tables: tuple[str, ...]


SCENARIO_REGISTRY: dict[str, ServerScenarioConfig] = {
    "customer-orders-by-date": ServerScenarioConfig(
        detail=ScenarioDetail(
            id="customer-orders-by-date",
            title="Selective Customer Order Lookup",
            category="index-selectivity",
            categoryLabel="Composite Index & Ordering",
            question="How can a composite index affect a selective filter by customer and a date range?",
            learningObjective=(
                "Observe how a composite B-tree index on (customer_id, created_at DESC) can satisfy "
                "both filtering and ordering compared to a sequential scan plus top-N sort."
            ),
            difficulty="beginner",
            tables=["customers", "orders"],
            concepts=["Composite Index", "Top-N HeapSort", "Seq Scan vs Index Scan", "Buffer Hits"],
            supportedScales=["small", "medium", "large"],
            defaultScale="large",
            approximateDurationLabel="Measured live in PG 16",
            queryTemplateId="customer_orders_v1",
            queryTemplateVersion="1.0.0",
            sqlDisplay="""-- Curated server-side template: customer_orders_v1
SELECT
  o.order_id,
  o.customer_id,
  o.status,
  o.total_cents,
  o.created_at
FROM lab.orders AS o
JOIN lab.customers AS c
  ON c.customer_id = o.customer_id
WHERE o.customer_id = :customer_id
  AND o.created_at >= :window_start
ORDER BY o.created_at DESC
LIMIT 25;""",
            whyThisQuery=(
                "This query filters orders by a single customer and a recent date window, then sorts descending "
                "and takes 25 rows. Without a supporting composite index, PostgreSQL may scan orders, filter "
                "matching rows, and perform an explicit Top-N Sort. With a composite index on (customer_id, "
                "created_at DESC), the planner may read rows already in order."
            ),
            whatYouWillLearn=[
                "Why composite index column order matters: equality predicate (customer_id) first, range/sort column (created_at) second.",
                "How Top-N HeapSort works when an index is not available.",
                "Why actual plan selection still depends on table size, statistics, and PostgreSQL version.",
            ],
            cautions=[
                "On very small tables (1,000 rows), PostgreSQL may prefer a Sequential Scan even when an index exists.",
                "Planner cost units are not milliseconds; compare actual execution time and buffer activity alongside cost.",
            ],
            indexProfiles=[
                IndexProfileDefinition(
                    id="baseline",
                    label="Baseline (No optional index)",
                    description="Only primary key indexes exist on customers(customer_id) and orders(order_id).",
                    isBaseline=True,
                    expectedLesson="Observe how PostgreSQL filters and sorts orders without a composite secondary index.",
                ),
                IndexProfileDefinition(
                    id="customer_date_index",
                    label="Composite Index: orders(customer_id, created_at DESC)",
                    description="Allowlisted composite B-tree index supporting both the equality filter and descending sort.",
                    indexName="idx_orders_customer_created_desc",
                    ddlPreview="CREATE INDEX idx_orders_customer_created_desc ON lab.orders (customer_id, created_at DESC);",
                    isBaseline=False,
                    expectedLesson="Observe whether the planner switches to an Index Scan and eliminates the explicit Sort node.",
                ),
            ],
            parameters=[
                ScenarioParameterDef(
                    key="customer_cohort",
                    label="Customer Cohort",
                    description="Server-controlled customer ID preset with known order distribution.",
                    defaultValue="selective",
                    options=[
                        ScenarioParameterOption(
                            value="selective",
                            label="Typical Customer (~20-40 orders)",
                            description="High selectivity: small fraction of orders.",
                        ),
                        ScenarioParameterOption(
                            value="heavy",
                            label="High-Volume Account (~1,000+ orders at 100K)",
                            description="Skewed customer with many matching rows before LIMIT 25.",
                        ),
                    ],
                ),
                ScenarioParameterDef(
                    key="date_window",
                    label="Date Window",
                    description="Bounded lookback window relative to deterministic dataset max timestamp.",
                    defaultValue="recent_30d",
                    options=[
                        ScenarioParameterOption(value="recent_30d", label="Last 30 days", description="Narrow recent window."),
                        ScenarioParameterOption(value="recent_180d", label="Last 180 days", description="Broader 6-month window."),
                    ],
                ),
            ],
            scaleDetails={
                "small": DatasetScaleInfo(
                    scale="small",
                    label="Small (1,000 orders)",
                    shortLabel="1K",
                    description="1,000 orders across 100 customers",
                    tableRowCounts={"orders": 1000, "customers": 100},
                ),
                "medium": DatasetScaleInfo(
                    scale="medium",
                    label="Medium (10,000 orders)",
                    shortLabel="10K",
                    description="10,000 orders across 500 customers",
                    tableRowCounts={"orders": 10000, "customers": 500},
                ),
                "large": DatasetScaleInfo(
                    scale="large",
                    label="Large (100,000 orders)",
                    shortLabel="100K",
                    description="100,000 orders across 5,000 customers",
                    tableRowCounts={"orders": 100000, "customers": 5000},
                ),
            },
            schemaTables=[
                ScenarioSchemaTable(
                    name="lab.customers",
                    columns=[
                        ScenarioSchemaColumn(name="customer_id", type="BIGINT", note="PRIMARY KEY"),
                        ScenarioSchemaColumn(name="segment", type="TEXT"),
                        ScenarioSchemaColumn(name="created_at", type="TIMESTAMPTZ"),
                    ],
                ),
                ScenarioSchemaTable(
                    name="lab.orders",
                    columns=[
                        ScenarioSchemaColumn(name="order_id", type="BIGINT", note="PRIMARY KEY"),
                        ScenarioSchemaColumn(name="customer_id", type="BIGINT", note="FK -> customers"),
                        ScenarioSchemaColumn(name="created_at", type="TIMESTAMPTZ"),
                        ScenarioSchemaColumn(name="status", type="TEXT"),
                        ScenarioSchemaColumn(name="total_cents", type="BIGINT"),
                    ],
                ),
            ],
        ),
        sql_executable="""
SELECT
  o.order_id,
  o.customer_id,
  o.status,
  o.total_cents,
  o.created_at
FROM lab.orders AS o
JOIN lab.customers AS c
  ON c.customer_id = o.customer_id
WHERE o.customer_id = %(customer_id)s
  AND o.created_at >= %(window_start)s
ORDER BY o.created_at DESC
LIMIT 25
""",
        create_index_ddl={
            "baseline": (),
            "customer_date_index": (
                "CREATE INDEX IF NOT EXISTS idx_orders_customer_created_desc "
                "ON lab.orders (customer_id, created_at DESC);",
            ),
        },
        drop_all_optional_indexes_ddl=(
            "DROP INDEX IF EXISTS lab.idx_orders_customer_created_desc;",
        ),
        analyze_tables=("lab.customers", "lab.orders"),
    ),
    "product-category-selectivity": ServerScenarioConfig(
        detail=ScenarioDetail(
            id="product-category-selectivity",
            title="Product Category Selectivity",
            category="selectivity-tradeoff",
            categoryLabel="Selectivity & Scan Choice",
            question="When is a Sequential Scan reasonable, and when can an index help?",
            learningObjective=(
                "Discover why an index does not guarantee an Index Scan: a narrow category slice may use "
                "Bitmap/Index Scan, while a broad category slice can make Seq Scan cheaper."
            ),
            difficulty="beginner",
            tables=["products"],
            concepts=["Selectivity", "Seq Scan", "Bitmap Index Scan", "Rows Removed by Filter"],
            supportedScales=["small", "medium", "large"],
            defaultScale="large",
            approximateDurationLabel="Measured live in PG 16",
            queryTemplateId="products_category_v1",
            queryTemplateVersion="1.0.0",
            sqlDisplay="""-- Curated server-side template: products_category_v1
SELECT
  p.product_id,
  p.category_id,
  p.price_cents,
  p.created_at
FROM lab.products AS p
WHERE p.category_id = :category_id
  AND p.price_cents >= :min_price_cents
ORDER BY p.price_cents DESC
LIMIT 100;""",
            whyThisQuery=(
                "The products table has a deliberately skewed category distribution. Switching the selectivity "
                "preset changes what percentage of the table matches category_id, demonstrating how PostgreSQL "
                "estimates selectivity and picks between Seq Scan, Bitmap Heap Scan, or Index Scan."
            ),
            whatYouWillLearn=[
                "A Sequential Scan is not a 'bad' operator — for broad predicates, sequential I/O is often faster than random heap fetches.",
                "How Bitmap Index Scan + Bitmap Heap Scan bridges the gap for medium/high selectivity.",
                "How 'Rows Removed by Filter' reveals work done after reading pages.",
            ],
            cautions=[
                "Do not assume adding an index always changes the plan. With the broad category preset, PostgreSQL may intentionally ignore the index.",
                "Statistics freshness (ANALYZE) directly impacts whether the planner predicts selectivity accurately.",
            ],
            indexProfiles=[
                IndexProfileDefinition(
                    id="baseline",
                    label="Baseline (No category index)",
                    description="Only primary key index on products(product_id).",
                    isBaseline=True,
                    expectedLesson="Observe a Sequential Scan across all product pages regardless of selectivity.",
                ),
                IndexProfileDefinition(
                    id="category_index",
                    label="B-tree Index: products(category_id)",
                    description="Allowlisted B-tree index on products(category_id).",
                    indexName="idx_products_category_id",
                    ddlPreview="CREATE INDEX idx_products_category_id ON lab.products (category_id);",
                    isBaseline=False,
                    expectedLesson="Compare narrow (~2%) vs broad (~45%) selectivity to see when PostgreSQL uses or skips the index.",
                ),
            ],
            parameters=[
                ScenarioParameterDef(
                    key="selectivity_preset",
                    label="Category Selectivity Preset",
                    description="Chooses a seeded category_id with a known share of rows.",
                    defaultValue="narrow",
                    options=[
                        ScenarioParameterOption(
                            value="narrow",
                            label="Narrow Category (~2% of products)",
                            description="High selectivity — ~2,000 rows at 100K scale.",
                        ),
                        ScenarioParameterOption(
                            value="broad",
                            label="Broad Category (~45% of products)",
                            description="Low selectivity — ~45,000 rows at 100K scale; Seq Scan may win.",
                        ),
                    ],
                ),
            ],
            scaleDetails={
                "small": DatasetScaleInfo(
                    scale="small",
                    label="Small (1,000 products)",
                    shortLabel="1K",
                    description="1,000 products across 12 categories",
                    tableRowCounts={"products": 1000},
                ),
                "medium": DatasetScaleInfo(
                    scale="medium",
                    label="Medium (10,000 products)",
                    shortLabel="10K",
                    description="10,000 products across 12 categories",
                    tableRowCounts={"products": 10000},
                ),
                "large": DatasetScaleInfo(
                    scale="large",
                    label="Large (100,000 products)",
                    shortLabel="100K",
                    description="100,000 products across 12 categories",
                    tableRowCounts={"products": 100000},
                ),
            },
            schemaTables=[
                ScenarioSchemaTable(
                    name="lab.products",
                    columns=[
                        ScenarioSchemaColumn(name="product_id", type="BIGINT", note="PRIMARY KEY"),
                        ScenarioSchemaColumn(name="category_id", type="INTEGER"),
                        ScenarioSchemaColumn(name="price_cents", type="INTEGER"),
                        ScenarioSchemaColumn(name="created_at", type="TIMESTAMPTZ"),
                    ],
                ),
            ],
        ),
        sql_executable="""
SELECT
  p.product_id,
  p.category_id,
  p.price_cents,
  p.created_at
FROM lab.products AS p
WHERE p.category_id = %(category_id)s
  AND p.price_cents >= %(min_price_cents)s
ORDER BY p.price_cents DESC
LIMIT 100
""",
        create_index_ddl={
            "baseline": (),
            "category_index": (
                "CREATE INDEX IF NOT EXISTS idx_products_category_id "
                "ON lab.products (category_id);",
            ),
        },
        drop_all_optional_indexes_ddl=(
            "DROP INDEX IF EXISTS lab.idx_products_category_id;",
        ),
        analyze_tables=("lab.products",),
    ),
    "order-summary-join": ServerScenarioConfig(
        detail=ScenarioDetail(
            id="order-summary-join",
            title="Order Summary Join & Aggregation",
            category="joins-aggregation",
            categoryLabel="Joins & Row Estimates",
            question="How do joins, loops, and row-estimate discrepancies appear in a PostgreSQL plan?",
            learningObjective=(
                "Inspect a multi-table join and aggregation plan to understand Nested Loop vs Hash Join, "
                "per-loop row semantics, and estimate-vs-actual discrepancies."
            ),
            difficulty="intermediate",
            tables=["orders", "order_items", "products"],
            concepts=["Hash Join", "Nested Loop", "Aggregate", "Loops > 1", "Estimate Discrepancy"],
            supportedScales=["small", "medium", "large"],
            defaultScale="large",
            approximateDurationLabel="Measured live in PG 16",
            queryTemplateId="order_summary_join_v1",
            queryTemplateVersion="1.0.0",
            sqlDisplay="""-- Curated server-side template: order_summary_join_v1
SELECT
  p.category_id,
  COUNT(DISTINCT o.order_id) AS order_count,
  SUM(oi.quantity) AS total_units,
  SUM(oi.quantity * oi.unit_price_cents) AS gross_cents
FROM lab.orders AS o
JOIN lab.order_items AS oi
  ON oi.order_id = o.order_id
JOIN lab.products AS p
  ON p.product_id = oi.product_id
WHERE o.created_at >= :window_start
  AND o.status = :order_status
GROUP BY p.category_id
ORDER BY gross_cents DESC;""",
            whyThisQuery=(
                "Joining orders, order_items, and products for a bounded status and date window exercises "
                "multi-step join planning and grouping. Without foreign-key indexes on order_items(order_id), "
                "PostgreSQL often chooses a Hash Join over a full scan of order_items."
            ),
            whatYouWillLearn=[
                "How Hash Join builds an in-memory hash table on the smaller input and probes with the larger input.",
                "How Nested Loop multiplies inner node executions (Actual Loops > 1) and how to read per-loop Actual Rows.",
                "How to spot when estimated rows diverge from actual rows and why that matters for join choices.",
            ],
            cautions=[
                "In Nested Loops, Actual Rows and Actual Total Time are per-loop averages; multiply by Actual Loops when reasoning about total work.",
                "Parent node Actual Total Time includes child node execution time.",
            ],
            indexProfiles=[
                IndexProfileDefinition(
                    id="baseline",
                    label="Baseline (PK indexes only)",
                    description="No secondary index on orders(status, created_at) or order_items(order_id).",
                    isBaseline=True,
                    expectedLesson="Observe Hash Join and full sequential scans on orders and order_items.",
                ),
                IndexProfileDefinition(
                    id="join_fk_indexes",
                    label="Filter + FK Indexes: orders(status, created_at), order_items(order_id)",
                    description="Allowlisted indexes on order filter columns and order_items foreign key.",
                    indexName="idx_orders_status_created, idx_order_items_order_id",
                    ddlPreview=(
                        "CREATE INDEX idx_orders_status_created ON lab.orders (status, created_at);\n"
                        "CREATE INDEX idx_order_items_order_id ON lab.order_items (order_id);"
                    ),
                    isBaseline=False,
                    expectedLesson="Observe how selective filtering plus FK index access can shift the join strategy.",
                ),
            ],
            parameters=[
                ScenarioParameterDef(
                    key="order_status",
                    label="Order Status",
                    description="Filter orders by fulfillment status.",
                    defaultValue="refunded",
                    options=[
                        ScenarioParameterOption(
                            value="refunded",
                            label="Refunded (~5% of orders)",
                            description="Smaller subset — Nested Loop with FK index can be effective.",
                        ),
                        ScenarioParameterOption(
                            value="completed",
                            label="Completed (~75% of orders)",
                            description="Large subset — Hash Join often remains preferred.",
                        ),
                    ],
                ),
            ],
            scaleDetails={
                "small": DatasetScaleInfo(
                    scale="small",
                    label="Small (1,000 orders)",
                    shortLabel="1K",
                    description="1,000 orders, 3,000 order_items, 1,000 products",
                    tableRowCounts={"orders": 1000, "order_items": 3000, "products": 1000},
                ),
                "medium": DatasetScaleInfo(
                    scale="medium",
                    label="Medium (10,000 orders)",
                    shortLabel="10K",
                    description="10,000 orders, 30,000 order_items, 10,000 products",
                    tableRowCounts={"orders": 10000, "order_items": 30000, "products": 10000},
                ),
                "large": DatasetScaleInfo(
                    scale="large",
                    label="Large (100,000 orders)",
                    shortLabel="100K",
                    description="100,000 orders, 300,000 order_items, 100,000 products",
                    tableRowCounts={"orders": 100000, "order_items": 300000, "products": 100000},
                ),
            },
            schemaTables=[
                ScenarioSchemaTable(
                    name="lab.orders",
                    columns=[
                        ScenarioSchemaColumn(name="order_id", type="BIGINT", note="PRIMARY KEY"),
                        ScenarioSchemaColumn(name="customer_id", type="BIGINT"),
                        ScenarioSchemaColumn(name="created_at", type="TIMESTAMPTZ"),
                        ScenarioSchemaColumn(name="status", type="TEXT"),
                        ScenarioSchemaColumn(name="total_cents", type="BIGINT"),
                    ],
                ),
                ScenarioSchemaTable(
                    name="lab.order_items",
                    columns=[
                        ScenarioSchemaColumn(name="order_item_id", type="BIGINT", note="PRIMARY KEY"),
                        ScenarioSchemaColumn(name="order_id", type="BIGINT", note="FK -> orders"),
                        ScenarioSchemaColumn(name="product_id", type="BIGINT", note="FK -> products"),
                        ScenarioSchemaColumn(name="quantity", type="INTEGER"),
                        ScenarioSchemaColumn(name="unit_price_cents", type="INTEGER"),
                    ],
                ),
                ScenarioSchemaTable(
                    name="lab.products",
                    columns=[
                        ScenarioSchemaColumn(name="product_id", type="BIGINT", note="PRIMARY KEY"),
                        ScenarioSchemaColumn(name="category_id", type="INTEGER"),
                        ScenarioSchemaColumn(name="price_cents", type="INTEGER"),
                    ],
                ),
            ],
        ),
        sql_executable="""
SELECT
  p.category_id,
  COUNT(DISTINCT o.order_id) AS order_count,
  SUM(oi.quantity) AS total_units,
  SUM(oi.quantity * oi.unit_price_cents) AS gross_cents
FROM lab.orders AS o
JOIN lab.order_items AS oi
  ON oi.order_id = o.order_id
JOIN lab.products AS p
  ON p.product_id = oi.product_id
WHERE o.created_at >= %(window_start)s
  AND o.status = %(order_status)s
GROUP BY p.category_id
ORDER BY gross_cents DESC
""",
        create_index_ddl={
            "baseline": (),
            "join_fk_indexes": (
                "CREATE INDEX IF NOT EXISTS idx_orders_status_created "
                "ON lab.orders (status, created_at);",
                "CREATE INDEX IF NOT EXISTS idx_order_items_order_id "
                "ON lab.order_items (order_id);",
            ),
        },
        drop_all_optional_indexes_ddl=(
            "DROP INDEX IF EXISTS lab.idx_orders_status_created;",
            "DROP INDEX IF EXISTS lab.idx_order_items_order_id;",
        ),
        analyze_tables=("lab.orders", "lab.order_items", "lab.products"),
    ),
}


def get_scenario_config(scenario_id: str) -> ServerScenarioConfig:
    cfg = SCENARIO_REGISTRY.get(scenario_id)
    if cfg is None:
        raise PlanScopeError(
            code="SCENARIO_NOT_FOUND",
            message=f"Scenario '{scenario_id}' is not in the server registry.",
            status_code=404,
        )
    return cfg


def validate_scale(cfg: ServerScenarioConfig, scale: DatasetScale) -> DatasetScaleInfo:
    if scale not in cfg.detail.supportedScales or scale not in cfg.detail.scaleDetails:
        raise PlanScopeError(
            code="INVALID_DATASET_SCALE",
            message=f"Dataset scale '{scale}' is not supported for scenario '{cfg.detail.id}'.",
            status_code=400,
        )
    return cfg.detail.scaleDetails[scale]


def validate_index_profile(cfg: ServerScenarioConfig, index_profile: str) -> IndexProfileDefinition:
    for profile in cfg.detail.indexProfiles:
        if profile.id == index_profile:
            return profile
    raise PlanScopeError(
        code="INVALID_INDEX_PROFILE",
        message=f"Index profile '{index_profile}' is not allowlisted for scenario '{cfg.detail.id}'.",
        status_code=400,
    )


def resolve_bound_parameters(
    cfg: ServerScenarioConfig, raw_params: dict[str, str]
) -> tuple[dict[str, str], dict[str, Any]]:
    """
    Validates enumerated UI parameters against the scenario schema and converts
    them into safe server-bound query values. Never trusts raw SQL or arbitrary values.
    """
    validated_display: dict[str, str] = {}
    for param_def in cfg.detail.parameters:
        allowed_values = {opt.value for opt in param_def.options}
        chosen = raw_params.get(param_def.key, param_def.defaultValue)
        if chosen not in allowed_values:
            raise PlanScopeError(
                code="INVALID_SCENARIO_PARAMETER",
                message=f"Parameter '{param_def.key}' value '{chosen}' is not allowed.",
                status_code=400,
            )
        validated_display[param_def.key] = chosen

    # Reject unknown parameter keys
    known_keys = {p.key for p in cfg.detail.parameters}
    for key in raw_params:
        if key not in known_keys:
            raise PlanScopeError(
                code="INVALID_SCENARIO_PARAMETER",
                message=f"Unknown parameter '{key}' for scenario '{cfg.detail.id}'.",
                status_code=400,
            )

    if cfg.detail.id == "customer-orders-by-date":
        customer_id = 1 if validated_display["customer_cohort"] == "heavy" else 25
        days = 30 if validated_display["date_window"] == "recent_30d" else 180
        window_start = REFERENCE_END_TS - timedelta(days=days)
        return validated_display, {"customer_id": customer_id, "window_start": window_start}

    if cfg.detail.id == "product-category-selectivity":
        # Category 1 = ~45% of products (broad); Category 9 = ~2% of products (narrow)
        category_id = 1 if validated_display["selectivity_preset"] == "broad" else 9
        return validated_display, {"category_id": category_id, "min_price_cents": 1500}

    if cfg.detail.id == "order-summary-join":
        window_start = REFERENCE_END_TS - timedelta(days=90)
        return validated_display, {
            "order_status": validated_display["order_status"],
            "window_start": window_start,
        }

    raise PlanScopeError(
        code="INTERNAL_ERROR",
        message="Scenario parameter resolver not configured.",
        status_code=500,
    )
