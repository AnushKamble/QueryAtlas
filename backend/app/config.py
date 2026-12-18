from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: str = "development"
    api_version: str = "1.0.0"
    frontend_version: str = "0.1.0"
    generator_version: str = "1.0.0"
    parser_version: str = "1.0.0"
    default_seed: int = 20261218

    postgres_host: str = "localhost"
    postgres_port: int = 5432
    postgres_sslmode: str = ""

    postgres_meta_db: str = "planscope_meta"
    postgres_meta_user: str = "planscope_meta_app"
    postgres_meta_password: str = "planscope_meta_dev_only"

    postgres_lab_db: str = "planscope_lab"
    postgres_admin_user: str = "planscope_lab_admin"
    postgres_admin_password: str = "planscope_admin_dev_only"

    postgres_runner_user: str = "planscope_lab_runner"
    postgres_runner_password: str = "planscope_runner_dev_only"

    statement_timeout_ms: int = 4000
    lock_timeout_ms: int = 1000
    max_plan_json_bytes: int = 2_097_152
    cors_origins: str = "http://localhost:5173,http://localhost:8080"

    @property
    def _ssl_suffix(self) -> str:
        return f"?sslmode={self.postgres_sslmode}" if self.postgres_sslmode else ""

    @property
    def meta_dsn(self) -> str:
        return (
            f"postgresql://{self.postgres_meta_user}:{self.postgres_meta_password}"
            f"@{self.postgres_host}:{self.postgres_port}/{self.postgres_meta_db}{self._ssl_suffix}"
        )

    @property
    def lab_admin_dsn(self) -> str:
        return (
            f"postgresql://{self.postgres_admin_user}:{self.postgres_admin_password}"
            f"@{self.postgres_host}:{self.postgres_port}/{self.postgres_lab_db}{self._ssl_suffix}"
        )

    @property
    def lab_runner_dsn(self) -> str:
        return (
            f"postgresql://{self.postgres_runner_user}:{self.postgres_runner_password}"
            f"@{self.postgres_host}:{self.postgres_port}/{self.postgres_lab_db}{self._ssl_suffix}"
        )

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
