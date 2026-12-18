import os
import psycopg
import pytest

from app.compare import build_comparison
from app.config import Settings
from app.db import DatabasePools
from app.errors import PlanScopeError
from app.repository import get_run_by_id, list_runs, save_run
from app.runner import execute_safe_scenario_run
from app.scenarios import get_scenario_config
from app.schemas import RunRequest
from app.seeder import SANDBOX_ADVISORY_LOCK_KEY, prepare_scenario, sandbox_advisory_lock

pytestmark = pytest.mark.skipif(
    os.getenv("RUN_PG_INTEGRATION") != "1",
    reason="Set RUN_PG_INTEGRATION=1 with a running PostgreSQL 16 sandbox to execute DB integration tests.",
)


@pytest.fixture(scope="module")
def pg_env():
    settings = Settings(
        postgres_host=os.getenv("POSTGRES_HOST", "localhost"),
        postgres_port=int(os.getenv("POSTGRES_PORT", "5432")),
    )
    pools = DatabasePools(settings)
    pools.open_all()
    yield settings, pools
    pools.close_all()


def test_runner_role_is_strictly_read_only(pg_env):
    _settings, pools = pg_env
    # Ensure lab tables exist first
    cfg = get_scenario_config("customer-orders-by-date")
    prepare_scenario(pools, _settings, cfg, "small", "baseline")

    with pools.lab_runner_conn() as conn:
        with conn.cursor() as cur:
            # Runner CAN select
            cur.execute("SELECT COUNT(*) AS c FROM lab.orders;")
            assert cur.fetchone()["c"] == 1000

            # Runner CANNOT insert
            with pytest.raises(psycopg.errors.InsufficientPrivilege):
                cur.execute(
                    "INSERT INTO lab.customers (customer_id, segment, created_at) VALUES (999999, 'x', NOW());"
                )
            conn.rollback()

            # Runner CANNOT create tables
            with pytest.raises(psycopg.errors.InsufficientPrivilege):
                cur.execute("CREATE TABLE lab.evil (id INT);")
            conn.rollback()


def test_deterministic_seeding_and_real_explain_capture(pg_env):
    settings, pools = pg_env
    cfg = get_scenario_config("customer-orders-by-date")

    prep = prepare_scenario(pools, settings, cfg, "small", "baseline")
    assert prep.table_row_counts["orders"] == 1000
    assert prep.table_row_counts["customers"] == 100
    assert prep.analyzed is True

    # Execute baseline & indexed runs at medium (10K) scale against real PostgreSQL 16
    run_base = execute_safe_scenario_run(
        pools,
        settings,
        RunRequest(
            scenario_id="customer-orders-by-date",
            dataset_scale="medium",
            index_profile="baseline",
            parameters={"customer_cohort": "selective", "date_window": "recent_30d"},
        ),
    )
    assert run_base.isDemoFixture is False
    assert run_base.metrics.execution_time_ms is not None
    assert run_base.metrics.plan_node_count >= 2
    assert run_base.plan.raw_available is True

    save_run(pools, run_base)
    fetched = get_run_by_id(pools, run_base.run_id)
    assert fetched.run_id == run_base.run_id

    run_idx = execute_safe_scenario_run(
        pools,
        settings,
        RunRequest(
            scenario_id="customer-orders-by-date",
            dataset_scale="medium",
            index_profile="customer_date_index",
            parameters={"customer_cohort": "selective", "date_window": "recent_30d"},
        ),
    )
    save_run(pools, run_idx)

    comp = build_comparison(run_base, run_idx)
    assert comp.compatibility.compatible is True
    assert len(list_runs(pools, scenario_id="customer-orders-by-date", limit=5)) >= 2


def test_statement_timeout_enforced(pg_env):
    settings, pools = pg_env
    with pools.lab_runner_conn() as conn:
        with conn.transaction():
            with conn.cursor() as cur:
                cur.execute("SET TRANSACTION READ ONLY;")
                cur.execute("SET LOCAL statement_timeout = 50;")
                with pytest.raises(psycopg.errors.QueryCanceled):
                    cur.execute("SELECT pg_sleep(1);")


def test_advisory_lock_blocks_concurrent_caller_and_releases_on_error(pg_env):
    settings, pools = pg_env
    # Separate connection holds the sandbox advisory lock
    with psycopg.connect(settings.lab_admin_dsn) as blocker_conn:
        with blocker_conn.cursor() as cur:
            cur.execute("SELECT pg_try_advisory_lock(%s);", (SANDBOX_ADVISORY_LOCK_KEY,))
            assert cur.fetchone()[0] is True
        blocker_conn.commit()

        # Attempting to acquire sandbox lock with short timeout must raise SANDBOX_BUSY
        with pytest.raises(PlanScopeError) as exc:
            with sandbox_advisory_lock(pools, wait_timeout_s=0.2):
                pass
        assert exc.value.code == "SANDBOX_BUSY"

        with blocker_conn.cursor() as cur:
            cur.execute("SELECT pg_advisory_unlock(%s);", (SANDBOX_ADVISORY_LOCK_KEY,))
        blocker_conn.commit()

    # Simulate an exception inside sandbox_advisory_lock and verify subsequent call succeeds
    with pytest.raises(RuntimeError):
        with sandbox_advisory_lock(pools, wait_timeout_s=1.0):
            raise RuntimeError("simulated failure")

    with sandbox_advisory_lock(pools, wait_timeout_s=1.0) as conn:
        assert conn is not None
