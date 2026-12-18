# Deploying QueryAtlas on Render (Free Tier Blueprint)

This repository includes a [`render.yaml`](../render.yaml) Blueprint for Render.com that provisions:
- `queryatlas-postgres` — Render Free PostgreSQL 16 (`1 GB` storage, `256 MB` RAM)
- `queryatlas-backend` — Free Docker Web Service (`FastAPI`, `512 MB` RAM)
- `queryatlas-frontend` — Free Static Site (`React/Vite`, always-on)

## 1. Deploy the Blueprint

1. In [Render](https://dashboard.render.com), click **New + → Blueprint**.
2. Connect your GitHub account and select **`AnushKamble/QueryAtlas`** (`main` branch).
3. Render reads `render.yaml` and creates `queryatlas-postgres`, `queryatlas-backend`, and `queryatlas-frontend`.

## 2. Initialize the Separated Databases & Least-Privilege Roles (One-Time)

Because Render Managed PostgreSQL does not run `/docker-entrypoint-initdb.d/`, run [`database/init/01_init_roles_and_dbs.sh`](../database/init/01_init_roles_and_dbs.sh) once from your machine against Render's **External Database URL**:

1. In Render → `queryatlas-backend` → **Environment**, copy the generated values of:
   - `POSTGRES_META_PASSWORD`
   - `POSTGRES_ADMIN_PASSWORD`
   - `POSTGRES_RUNNER_PASSWORD`
2. In Render → `queryatlas-postgres` → **Connect**, copy the **External Database URL** (e.g. `postgresql://user:pass@dpg-xxxx.oregon-postgres.render.com/db`).
3. Run the init SQL against that URL (using `psql` or Git Bash) with those 3 password variables exported, then click **Manual Deploy** on `queryatlas-backend` so it connects cleanly.

## 3. Tighten CORS (Recommended)

Once `queryatlas-frontend` is live (e.g. `https://queryatlas-frontend.onrender.com`), set `CORS_ORIGINS` on `queryatlas-backend` to that exact URL instead of `*`.

## Render Free-Tier Caveats

- **Backend spin-down:** `queryatlas-backend` sleeps after 15 minutes of inactivity; the first request after idle takes ~30–60 seconds to wake up. (`queryatlas-frontend` is a Static Site and stays always-on.)
- **30-day Postgres limit:** Render Free PostgreSQL databases expire 30 days after creation (with a 14-day grace period). For a permanent free database without a 30-day expiry, you can point `POSTGRES_HOST` / passwords to a free **Neon** PostgreSQL instance instead.
