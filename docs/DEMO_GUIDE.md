# PlanScope Guided Demo Guide

Follow this 2-minute walkthrough after running `docker compose up --build`:

1. **Open Overview (`http://localhost:8080`):**
   - Confirm the top bar shows `PG 16.4 · LIVE SANDBOX` and the bottom-left indicator shows `PG 16 Sandbox · Ready`.
2. **Start Guided Experiment:**
   - Click **Start guided experiment** (or **Guided demo** in the top bar).
   - This opens Query Lab on **Selective Customer Order Lookup** at `100K` scale (`100,000` orders, `5,000` customers) with the `Baseline` index profile and runs `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT JSON)` against PostgreSQL 16.4.
3. **Inspect the Baseline Plan:**
   - Observe `Limit -> Sort -> Nested Loop -> (Index Only Scan on customers_pkey, Seq Scan on orders)`.
   - Click the **Seq Scan** node to inspect `Actual Rows`, `Rows Removed by Filter`, `Shared Hit Blocks`, and `Total Cost` (labeled in `cost units`).
4. **Apply Composite Index & Rerun:**
   - In the left **Experiment Controls** rail, select **Composite Index: orders(customer_id, created_at DESC)**.
   - Notice the stale banner (`Configuration changed — rerun to refresh plan`).
   - Click **Run scenario** (or `Ctrl/Cmd + Enter`).
   - Observe the explicit `Sort` node disappear and `Index Scan` appear on `idx_orders_customer_created_desc`.
5. **Compare Baseline vs. Indexed:**
   - Click **Compare w/ previous** in the workbench header to inspect side-by-side plan trees, execution time delta, buffer delta, and node match confidence.
6. **Explore Selectivity Trade-offs:**
   - Switch to **Product Category Selectivity** (`100K`, `B-tree Index: products(category_id)`), and compare **Narrow (~2%)** vs. **Broad (~45%)** selectivity to see why an index is not always chosen for broad scans.
