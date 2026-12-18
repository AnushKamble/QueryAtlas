# 06 — Scenario Catalog, Data Model and Deterministic Seeding

## 1. Curated scenario registry

Scenarios are authored server-side. The UI receives descriptive metadata and an opaque/stable scenario ID. The client must never submit SQL to execute.

Each scenario definition should include:

```json
{
  "id": "customer-orders-by-date",
  "title": "Find a customer's recent orders",
  "category": "index-selectivity",
  "learning_objective": "See how a composite index can support a selective filter and ordering",
  "query_template_id": "customer_orders_v1",
  "supported_scales": ["small", "medium", "large"],
  "index_profiles": ["baseline", "customer_date_index"],
  "parameter_schema": {},
  "tables": ["customers", "orders"],
  "difficulty": "beginner"
}
```

This is illustrative. The actual server registry should be typed Python definitions or validated static configuration. Do not trust scenario metadata sent back by the browser.

## 2. Initial scenarios

### Scenario A — Customer order lookup

**Learning question:** How can a composite index affect a selective filter by customer and a date range?

Tables:
- `customers`
- `orders`

Fixed query concept:
- Filter orders by a known seeded customer ID and a bounded date window.
- Sort by created date descending.
- Return a bounded result set.

Index profile:
- Baseline: no optional composite index.
- Indexed: allowlisted composite index on `(customer_id, created_at)` with direction chosen to fit the query.

Teaching notes:
- Composite index column order matters.
- Selectivity matters.
- Index-only scans have requirements and may not always appear.
- Plan depends on table statistics and cache state.

### Scenario B — Product category selectivity

**Learning question:** When is a sequential scan reasonable, and when can an index help?

Table:
- `products`

Fixed query concept:
- Filter by category using one of several server-controlled selectivity presets.
- Selectivity presets map to seeded category IDs/sets; users do not submit raw SQL.

Index profile:
- Baseline.
- Allowlisted B-tree index on `category_id`.

Teaching notes:
- An index does not guarantee an Index Scan.
- A broad filter may make a sequential scan cheaper.
- Data distribution and statistics affect the planner.

### Scenario C — Order summary join

**Learning question:** How do joins and aggregation appear in a PostgreSQL plan?

Tables:
- `orders`
- `order_items`
- `products` or `customers` if useful

Fixed query concept:
- Join a bounded subset of orders to order items and aggregate quantities/totals.

Index profile:
- Baseline.
- Allowlisted index on the appropriate foreign key/filter key.

Teaching notes:
- Nested Loop, Hash Join and Merge Join are possible plan operators.
- Do not guarantee a specific join node.
- Row estimates influence join strategy.

## 3. Dataset scales

Use deterministic scales. The label should state whether it describes one table or total rows.

Recommended initial presets:
- `small`: ~1,000 base orders/products as applicable.
- `medium`: ~10,000.
- `large`: ~100,000.

Optional stretch:
- `xlarge`: ~500,000 after profiling and local resource limits.

For join scenarios, show row counts for each relevant table in the UI, not a vague “100K database” label.

## 4. Deterministic data generation

- Use fixed random seeds.
- Generate stable IDs and timestamps.
- Ensure reproducible foreign-key relationships.
- Use realistic but synthetic distributions.
- Include skew in a controlled way for the selectivity scenario.
- Avoid PII or real customer data.
- Record seed generator version and seed value with each prepared dataset.
- Bulk load with PostgreSQL `COPY` or another efficient method rather than row-by-row inserts for large scales.
- Run `ANALYZE` after data load and after relevant index changes.

Data generation should be deterministic for the same scenario, scale, seed and generator version. Query runtime may still vary due to cache, machine load, planner statistics and environment.

## 5. Logical schemas and tables

A possible lab schema:

### customers
- `customer_id BIGINT PRIMARY KEY`
- `segment TEXT NOT NULL`
- `created_at TIMESTAMPTZ NOT NULL`

### orders
- `order_id BIGINT PRIMARY KEY`
- `customer_id BIGINT NOT NULL REFERENCES customers`
- `created_at TIMESTAMPTZ NOT NULL`
- `status TEXT NOT NULL`
- `total_cents BIGINT NOT NULL`

### products
- `product_id BIGINT PRIMARY KEY`
- `category_id INTEGER NOT NULL`
- `price_cents INTEGER NOT NULL`
- `created_at TIMESTAMPTZ NOT NULL`

### order_items
- `order_item_id BIGINT PRIMARY KEY`
- `order_id BIGINT NOT NULL REFERENCES orders`
- `product_id BIGINT NOT NULL REFERENCES products`
- `quantity INTEGER NOT NULL`
- `unit_price_cents INTEGER NOT NULL`

The final schema should be minimized to what the three queries need. Add constraints and data distributions deliberately.

## 6. Index profiles

For each scenario define an immutable allowlist:

- `baseline`: no optional teaching index.
- scenario-specific profile: one or more named, fixed index definitions.

Index manager rules:
- Index names are constants from the server registry.
- Table and column names are constants from the registry.
- The client submits only a profile ID.
- The backend does not interpolate arbitrary client-provided identifiers.
- Use explicit transaction/locking strategy around rebuild operations.
- Run `ANALYZE` after index changes.
- Surface preparation state and failure reason.
- Never apply index toggles to a real user database.

Do not include indexes that already exist in the baseline if the comparison intends to isolate the effect of the optional index. Document primary-key and foreign-key indexes separately.

## 7. Metadata data model

A compact metadata schema may include:

### `scenario_runs`
- `id UUID PRIMARY KEY`
- `scenario_id TEXT NOT NULL`
- `dataset_scale TEXT NOT NULL`
- `dataset_seed BIGINT NOT NULL`
- `generator_version TEXT NOT NULL`
- `index_profile TEXT NOT NULL`
- `postgres_version TEXT NOT NULL`
- `query_template_version TEXT NOT NULL`
- `started_at TIMESTAMPTZ NOT NULL`
- `completed_at TIMESTAMPTZ`
- `status TEXT NOT NULL`
- `planning_time_ms NUMERIC NULL`
- `execution_time_ms NUMERIC NULL`
- `plan_node_count INTEGER NULL`
- `raw_plan JSONB NULL`
- `normalized_plan JSONB NULL`
- `environment_metadata JSONB NOT NULL`
- `error_code TEXT NULL`
- `error_message_safe TEXT NULL`

### `scenario_experiments` (optional)
- `id UUID PRIMARY KEY`
- `title TEXT`
- `scenario_id TEXT`
- `created_at TIMESTAMPTZ`
- `notes TEXT NULL`

### `experiment_run_links` (optional)
- `experiment_id UUID`
- `run_id UUID`
- `role TEXT` (baseline/variant/scale-run)

Use migrations. Avoid storing raw query parameters that could contain sensitive data; scenario inputs should be controlled and safe.

## 8. Cleanup and reset

- Provide a reset action for the lab schema only.
- Confirm before destructive reset.
- Never drop metadata records as a side effect of reseeding lab data.
- Keep demo data reset separate from experiment history reset.
- Ensure index toggling is idempotent: applying the same profile twice yields the same schema state.
