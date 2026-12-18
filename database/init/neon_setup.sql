-- Run this in Neon SQL Editor in 3 steps (replace the 3 placeholder passwords first).

-- ============================================================================
-- STEP 1: Run against your default Neon database (e.g. neondb)
-- ============================================================================
CREATE ROLE planscope_meta_app WITH LOGIN PASSWORD 'REPLACE_META_PASSWORD';
CREATE ROLE planscope_lab_admin WITH LOGIN PASSWORD 'REPLACE_ADMIN_PASSWORD';
CREATE ROLE planscope_lab_runner WITH LOGIN PASSWORD 'REPLACE_RUNNER_PASSWORD';

GRANT planscope_meta_app TO CURRENT_USER;
GRANT planscope_lab_admin TO CURRENT_USER;

CREATE DATABASE planscope_meta OWNER planscope_meta_app;
CREATE DATABASE planscope_lab OWNER planscope_lab_admin;

REVOKE ALL ON DATABASE planscope_meta FROM PUBLIC;
REVOKE ALL ON DATABASE planscope_lab FROM PUBLIC;

GRANT CONNECT ON DATABASE planscope_meta TO planscope_meta_app;
GRANT CONNECT ON DATABASE planscope_lab TO planscope_lab_admin;
GRANT CONNECT ON DATABASE planscope_lab TO planscope_lab_runner;

-- ============================================================================
-- STEP 2: Switch the Neon SQL Editor database dropdown to "planscope_meta"
-- ============================================================================
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT ALL ON SCHEMA public TO planscope_meta_app;

CREATE TABLE IF NOT EXISTS public.scenario_runs (
  run_id TEXT PRIMARY KEY,
  scenario_id TEXT NOT NULL,
  scenario_title TEXT NOT NULL,
  dataset_scale TEXT NOT NULL,
  dataset_seed BIGINT NOT NULL,
  generator_version TEXT NOT NULL,
  table_row_counts JSONB NOT NULL,
  index_profile TEXT NOT NULL,
  index_profile_label TEXT NOT NULL,
  postgres_version TEXT NOT NULL,
  query_template_id TEXT NOT NULL,
  query_template_version TEXT NOT NULL,
  sql_display TEXT NOT NULL,
  parameters_display JSONB NOT NULL,
  started_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  status TEXT NOT NULL,
  planning_time_ms DOUBLE PRECISION NULL,
  execution_time_ms DOUBLE PRECISION NULL,
  plan_node_count INTEGER NOT NULL,
  shared_hit_blocks BIGINT NULL,
  shared_read_blocks BIGINT NULL,
  temp_read_blocks BIGINT NULL,
  temp_written_blocks BIGINT NULL,
  root_node_type TEXT NOT NULL,
  raw_plan JSONB NULL,
  normalized_plan JSONB NOT NULL,
  environment_metadata JSONB NOT NULL,
  measurement_notes JSONB NOT NULL,
  note TEXT NULL,
  error_code TEXT NULL,
  error_message_safe TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_scenario_runs_created_desc
  ON public.scenario_runs (started_at DESC);
CREATE INDEX IF NOT EXISTS idx_scenario_runs_scenario_scale
  ON public.scenario_runs (scenario_id, dataset_scale);

ALTER TABLE public.scenario_runs OWNER TO planscope_meta_app;

-- ============================================================================
-- STEP 3: Switch the Neon SQL Editor database dropdown to "planscope_lab"
-- ============================================================================
REVOKE ALL ON SCHEMA public FROM PUBLIC;
CREATE SCHEMA IF NOT EXISTS lab AUTHORIZATION planscope_lab_admin;

REVOKE ALL ON SCHEMA lab FROM PUBLIC;
GRANT ALL ON SCHEMA lab TO planscope_lab_admin;
GRANT USAGE ON SCHEMA lab TO planscope_lab_runner;

ALTER DEFAULT PRIVILEGES FOR ROLE planscope_lab_admin IN SCHEMA lab
  GRANT SELECT ON TABLES TO planscope_lab_runner;

ALTER DEFAULT PRIVILEGES FOR ROLE planscope_lab_admin IN SCHEMA lab
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLES FROM planscope_lab_runner;
