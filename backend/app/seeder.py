from __future__ import annotations

import random
import time
from contextlib import contextmanager
from datetime import timedelta
from typing import Iterable, Iterator

from .config import Settings
from .db import DatabasePools
from .errors import PlanScopeError
from .scenarios import REFERENCE_END_TS, SCENARIO_REGISTRY, ServerScenarioConfig
from .schemas import DatasetScale, PrepareScenarioResponse

# Documented PostgreSQL session advisory lock key for the single shared lab sandbox.
# All prepare, reset, and execute paths coordinate via this key on planscope_lab.
SANDBOX_ADVISORY_LOCK_KEY = 918273645


@contextmanager
def sandbox_advisory_lock(
    pools: DatabasePools,
    wait_timeout_s: float = 15.0,
) -> Iterator:
    """
    Acquires a PostgreSQL session-level advisory lock on a dedicated lab_admin connection
    and holds it across the entire prepare + read-only execute + metadata capture cycle.
    Always unlocks in finally, even on query timeout or error.
    """
    deadline = time.monotonic() + wait_timeout_s
    with pools.lab_admin_conn() as admin_conn:
        acquired = False
        while True:
            with admin_conn.cursor() as cur:
                cur.execute("SELECT pg_try_advisory_lock(%s) AS locked;", (SANDBOX_ADVISORY_LOCK_KEY,))
                row = cur.fetchone()
                acquired = bool(row and row["locked"])
            admin_conn.commit()
            if acquired:
                break
            if time.monotonic() >= deadline:
                raise PlanScopeError(
                    code="SANDBOX_BUSY",
                    message="The shared PostgreSQL sandbox is currently busy with another experiment. Please retry shortly.",
                    status_code=409,
                )
            time.sleep(0.05)

        try:
            yield admin_conn
        finally:
            try:
                if not admin_conn.closed:
                    admin_conn.rollback()
                    with admin_conn.cursor() as cur:
                        cur.execute("SELECT pg_advisory_unlock(%s);", (SANDBOX_ADVISORY_LOCK_KEY,))
                    admin_conn.commit()
            except Exception:
                pass

SCALE_COUNTS: dict[DatasetScale, dict[str, int]] = {
    "small": {"customers": 100, "orders": 1_000, "products": 1_000, "order_items": 3_000},
    "medium": {"customers": 500, "orders": 10_000, "products": 10_000, "order_items": 30_000},
    "large": {"customers": 5_000, "orders": 100_000, "products": 100_000, "order_items": 300_000},
}

LAB_SCHEMA_DDL = """
CREATE TABLE IF NOT EXISTS lab.lab_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  dataset_scale TEXT NOT NULL,
  seed BIGINT NOT NULL,
  generator_version TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lab.customers (
  customer_id BIGINT PRIMARY KEY,
  segment TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS lab.orders (
  order_id BIGINT PRIMARY KEY,
  customer_id BIGINT NOT NULL REFERENCES lab.customers(customer_id),
  created_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL,
  total_cents BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS lab.products (
  product_id BIGINT PRIMARY KEY,
  category_id INTEGER NOT NULL,
  price_cents INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS lab.order_items (
  order_item_id BIGINT PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES lab.orders(order_id),
  product_id BIGINT NOT NULL REFERENCES lab.products(product_id),
  quantity INTEGER NOT NULL,
  unit_price_cents INTEGER NOT NULL
);
"""


def _ensure_lab_tables(conn) -> None:
    with conn.cursor() as cur:
        cur.execute(LAB_SCHEMA_DDL)
        # Ensure runner can SELECT on all lab tables
        cur.execute("GRANT SELECT ON ALL TABLES IN SCHEMA lab TO planscope_lab_runner;")
    conn.commit()


def _get_current_state(conn) -> dict | None:
    with conn.cursor() as cur:
        cur.execute("SELECT dataset_scale, seed, generator_version FROM lab.lab_state WHERE id = 1;")
        return cur.fetchone()


def _drop_all_optional_indexes(conn) -> None:
    with conn.cursor() as cur:
        for cfg in SCENARIO_REGISTRY.values():
            for ddl in cfg.drop_all_optional_indexes_ddl:
                cur.execute(ddl)
    conn.commit()


def _seed_lab_data(conn, scale: DatasetScale, seed: int, generator_version: str) -> None:
    counts = SCALE_COUNTS[scale]
    rng = random.Random(seed)

    _drop_all_optional_indexes(conn)

    with conn.cursor() as cur:
        cur.execute("TRUNCATE TABLE lab.order_items, lab.orders, lab.products, lab.customers RESTART IDENTITY;")

        # 1. Customers
        segments = ("consumer", "smb", "enterprise")
        with cur.copy("COPY lab.customers (customer_id, segment, created_at) FROM STDIN") as copy:
            for cid in range(1, counts["customers"] + 1):
                seg = "enterprise" if cid == 1 else segments[rng.randrange(3)]
                created = REFERENCE_END_TS - timedelta(days=rng.randint(30, 730))
                copy.write_row((cid, seg, created.isoformat()))

        # 2. Products (skewed categories: cat 1 ~45%, cat 9 ~2%, others distributed)
        with cur.copy("COPY lab.products (product_id, category_id, price_cents, created_at) FROM STDIN") as copy:
            for pid in range(1, counts["products"] + 1):
                r = rng.random()
                if r < 0.45:
                    cat_id = 1
                elif r < 0.47:
                    cat_id = 9
                else:
                    cat_id = rng.choice([2, 3, 4, 5, 6, 7, 8, 10, 11, 12])
                price = rng.randint(500, 25000)
                created = REFERENCE_END_TS - timedelta(days=rng.randint(1, 365))
                copy.write_row((pid, cat_id, price, created.isoformat()))

        # 3. Orders (customer_id=1 gets ~1.2% of orders for skew; customer 25 gets ~20-40 orders)
        num_customers = counts["customers"]
        heavy_orders = max(12, int(counts["orders"] * 0.012))
        selective_orders = min(35, max(8, int(counts["orders"] * 0.00035) + 12))

        with cur.copy(
            "COPY lab.orders (order_id, customer_id, created_at, status, total_cents) FROM STDIN"
        ) as copy:
            for oid in range(1, counts["orders"] + 1):
                if oid <= heavy_orders:
                    cid = 1
                elif oid <= heavy_orders + selective_orders:
                    cid = 25 if num_customers >= 25 else 2
                else:
                    cid = rng.randint(2, num_customers)

                sr = rng.random()
                if sr < 0.75:
                    status = "completed"
                elif sr < 0.90:
                    status = "pending"
                elif sr < 0.95:
                    status = "shipped"
                else:
                    status = "refunded"

                days_ago = rng.randint(0, 360)
                seconds_offset = rng.randint(0, 86399)
                created = REFERENCE_END_TS - timedelta(days=days_ago, seconds=seconds_offset)
                total_cents = rng.randint(1000, 85000)
                copy.write_row((oid, cid, created.isoformat(), status, total_cents))

        # 4. Order items (3 per order on average)
        num_orders = counts["orders"]
        num_products = counts["products"]
        with cur.copy(
            "COPY lab.order_items (order_item_id, order_id, product_id, quantity, unit_price_cents) FROM STDIN"
        ) as copy:
            for item_id in range(1, counts["order_items"] + 1):
                oid = ((item_id - 1) % num_orders) + 1
                pid = rng.randint(1, num_products)
                qty = rng.randint(1, 5)
                unit_price = rng.randint(500, 15000)
                copy.write_row((item_id, oid, pid, qty, unit_price))

        cur.execute(
            """
            INSERT INTO lab.lab_state (id, dataset_scale, seed, generator_version, updated_at)
            VALUES (1, %s, %s, %s, NOW())
            ON CONFLICT (id) DO UPDATE SET
              dataset_scale = EXCLUDED.dataset_scale,
              seed = EXCLUDED.seed,
              generator_version = EXCLUDED.generator_version,
              updated_at = NOW();
            """,
            (scale, seed, generator_version),
        )
    conn.commit()


def _apply_index_profile(conn, cfg: ServerScenarioConfig, index_profile: str) -> None:
    with conn.cursor() as cur:
        # First drop optional indexes for this scenario to guarantee idempotency
        for drop_ddl in cfg.drop_all_optional_indexes_ddl:
            cur.execute(drop_ddl)
        # Apply allowlisted index DDL for requested profile
        for create_ddl in cfg.create_index_ddl.get(index_profile, ()):
            cur.execute(create_ddl)
    conn.commit()


def _analyze_tables(conn, tables: Iterable[str]) -> None:
    # PostgreSQL ANALYZE runs outside or inside tx; commit after
    with conn.cursor() as cur:
        for table in tables:
            # Table names come strictly from server-side ServerScenarioConfig constants
            cur.execute(f"ANALYZE {table};")
    conn.commit()


def get_actual_row_counts(conn, tables: Iterable[str]) -> dict[str, int]:
    counts: dict[str, int] = {}
    with conn.cursor() as cur:
        for table in tables:
            short_name = table.split(".")[-1]
            cur.execute(f"SELECT COUNT(*) AS cnt FROM {table};")
            row = cur.fetchone()
            counts[short_name] = int(row["cnt"]) if row else 0
    return counts


def _prepare_with_admin_conn(
    conn,
    settings: Settings,
    cfg: ServerScenarioConfig,
    scale: DatasetScale,
    index_profile: str,
    effective_seed: int,
    force_reseed: bool = False,
) -> PrepareScenarioResponse:
    _ensure_lab_tables(conn)
    state = _get_current_state(conn)
    needs_seed = (
        force_reseed
        or state is None
        or state["dataset_scale"] != scale
        or int(state["seed"]) != effective_seed
        or state["generator_version"] != settings.generator_version
    )

    if needs_seed:
        _seed_lab_data(conn, scale, effective_seed, settings.generator_version)

    _apply_index_profile(conn, cfg, index_profile)
    _analyze_tables(conn, cfg.analyze_tables)

    qualified_tables = [f"lab.{t}" for t in cfg.detail.tables]
    row_counts = get_actual_row_counts(conn, qualified_tables)

    return PrepareScenarioResponse(
        scenario_id=cfg.detail.id,
        ready=True,
        dataset_scale=scale,
        index_profile=index_profile,
        seed=effective_seed,
        table_row_counts=row_counts,
        analyzed=True,
        isDemoFixture=False,
    )


def prepare_scenario(
    pools: DatabasePools,
    settings: Settings,
    cfg: ServerScenarioConfig,
    scale: DatasetScale,
    index_profile: str,
    seed: int | None = None,
    force_reseed: bool = False,
    admin_conn=None,
) -> PrepareScenarioResponse:
    effective_seed = seed if seed is not None else settings.default_seed

    try:
        if admin_conn is not None:
            # Caller already holds sandbox_advisory_lock on admin_conn; do not acquire a second lock
            return _prepare_with_admin_conn(
                admin_conn, settings, cfg, scale, index_profile, effective_seed, force_reseed
            )

        with sandbox_advisory_lock(pools) as locked_conn:
            return _prepare_with_admin_conn(
                locked_conn, settings, cfg, scale, index_profile, effective_seed, force_reseed
            )
    except PlanScopeError:
        raise
    except Exception as exc:
        raise PlanScopeError(
            code="SCENARIO_PREPARATION_FAILED",
            message="Failed to prepare lab dataset or index configuration.",
            status_code=500,
            details=str(type(exc).__name__),
        ) from exc


def reset_lab_sandbox(pools: DatabasePools, settings: Settings) -> None:
    """Resets only the lab schema to default large/baseline state without touching metadata."""
    default_cfg = SCENARIO_REGISTRY["customer-orders-by-date"]
    prepare_scenario(
        pools=pools,
        settings=settings,
        cfg=default_cfg,
        scale="large",
        index_profile="baseline",
        seed=settings.default_seed,
        force_reseed=True,
    )
