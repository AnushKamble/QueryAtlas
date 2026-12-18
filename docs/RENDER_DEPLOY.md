# Deploying QueryAtlas on Neon + Render (Free Tier)

This setup runs **PostgreSQL 16 on Neon** (no 30-day DB expiry) and the **FastAPI backend + React/Vite frontend on Render** via [`render.yaml`](../render.yaml):
- **Neon Free Tier:** PostgreSQL 16 (`0.5 GB` storage, SSL required)
- **Render Free Web Service:** `queryatlas-backend` (`FastAPI`, `512 MB` RAM, spins down after 15 min idle)
- **Render Free Static Site:** `queryatlas-frontend` (`React/Vite`, always-on)

## 1. Create & Initialize Neon PostgreSQL

1. Create a free project on [Neon](https://neon.tech) (PostgreSQL **16**, pick a region close to your Render region, e.g. `US East` / `Ohio` or `Oregon`).
2. Copy your Neon **host** (e.g. `ep-cool-rain-123456.us-east-2.aws.neon.tech` — use the **non-pooler / direct** host, not `-pooler`, because QueryAtlas uses session-level advisory locks).
3. Open **SQL Editor** in Neon and run [`database/init/neon_setup.sql`](../database/init/neon_setup.sql) in order:
   - Replace `REPLACE_META_PASSWORD`, `REPLACE_ADMIN_PASSWORD`, and `REPLACE_RUNNER_PASSWORD` with strong passwords and save them.
   - Run **Step 1** against `neondb`.
   - Switch the SQL Editor's database dropdown to `planscope_meta` and run **Step 2**.
   - Switch the SQL Editor's database dropdown to `planscope_lab` and run **Step 3**.

## 2. Deploy the Render Blueprint

1. In [Render Dashboard](https://dashboard.render.com), click **New + → Blueprint**.
2. Connect GitHub and select **`AnushKamble/QueryAtlas`** (`main` branch).
3. Render prompts for the `sync: false` environment variables on `queryatlas-backend`:
   - `POSTGRES_HOST`: your Neon direct host (`ep-....aws.neon.tech`)
   - `POSTGRES_META_PASSWORD`: the password you set in Step 1
   - `POSTGRES_ADMIN_PASSWORD`: the password you set in Step 1
   - `POSTGRES_RUNNER_PASSWORD`: the password you set in Step 1
4. Click **Apply**. Render builds and deploys `queryatlas-backend` and `queryatlas-frontend`.

## 3. Tighten CORS (Recommended)

Once `queryatlas-frontend` is live (e.g. `https://queryatlas-frontend.onrender.com`), update `CORS_ORIGINS` on `queryatlas-backend` from `*` to that exact frontend URL.

## Notes

- **Use the direct Neon host (not `-pooler`):** QueryAtlas coordinates sandbox preparation and execution with a session-level PostgreSQL advisory lock (`pg_advisory_lock`).
- **Render cold start:** `queryatlas-backend` sleeps after 15 minutes of inactivity (~30–60s wake-up on the first request). `queryatlas-frontend` is static and stays always-on.
