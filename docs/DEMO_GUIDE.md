# QueryAtlas Guided Demo Guide

Follow this 2-minute walkthrough after running `docker compose up --build -d`:

1. **Open Overview (`http://localhost:8080`):**
   - Confirm the top bar shows `PG 16.4 · LIVE SANDBOX`.
   - Use the **Interactive Experiment Preview** to switch between `1K`, `10K`, `100K`, and `Baseline` vs. `Composite Index`, or click **Start interactive experiment**.
2. **Explore Query Lab & Guided Walkthrough:**
   - Query Lab opens with the **Guided plan walkthrough** bar active and executes `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, FORMAT JSON)` against PostgreSQL 16.4.
   - Click **Seq Scan** to inspect *What it does*, *Observed evidence*, *Rows & loops*, and *Buffers* in the right inspector.
3. **Apply Composite Index & Rerun:**
   - Select `Composite Index: orders(customer_id, created_at DESC)` in the top bar (or click **Apply Composite Index & Run** in the walkthrough) and observe how the plan changes.
4. **Open Comparison Studio & Scale Explorer:**
   - Click **Compare w/ previous** to review **What Changed in the Plan** and side-by-side trees.
   - Switch to the **Scale Explorer** tab in Query Lab to inspect measured median timings across `1K`, `10K`, and `100K`.
5. **Try the Selectivity Playground:**
   - Open **Scenarios → Product Category Selectivity → Playground & SQL** to compare narrow (~2%) vs. broad (~45%) selectivity live against PostgreSQL 16.4.
