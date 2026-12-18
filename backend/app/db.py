from contextlib import contextmanager
from typing import Iterator
import psycopg
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from .config import Settings


class DatabasePools:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.meta_pool = ConnectionPool(
            conninfo=settings.meta_dsn,
            min_size=1,
            max_size=5,
            max_idle=240,
            check=ConnectionPool.check_connection,
            open=False,
            kwargs={"row_factory": dict_row},
        )
        self.lab_admin_pool = ConnectionPool(
            conninfo=settings.lab_admin_dsn,
            min_size=1,
            max_size=3,
            max_idle=240,
            check=ConnectionPool.check_connection,
            open=False,
            kwargs={"row_factory": dict_row},
        )
        self.lab_runner_pool = ConnectionPool(
            conninfo=settings.lab_runner_dsn,
            min_size=1,
            max_size=5,
            max_idle=240,
            check=ConnectionPool.check_connection,
            open=False,
            kwargs={"row_factory": dict_row},
        )

    def open_all(self) -> None:
        self.meta_pool.open(wait=True, timeout=15)
        self.lab_admin_pool.open(wait=True, timeout=15)
        self.lab_runner_pool.open(wait=True, timeout=15)

    def close_all(self) -> None:
        self.meta_pool.close()
        self.lab_admin_pool.close()
        self.lab_runner_pool.close()

    @contextmanager
    def meta_conn(self) -> Iterator[psycopg.Connection]:
        with self.meta_pool.connection() as conn:
            yield conn

    @contextmanager
    def lab_admin_conn(self) -> Iterator[psycopg.Connection]:
        with self.lab_admin_pool.connection() as conn:
            yield conn

    @contextmanager
    def lab_runner_conn(self) -> Iterator[psycopg.Connection]:
        with self.lab_runner_pool.connection() as conn:
            yield conn
