# Deploying QueryAtlas on Railway (Full Stack)

QueryAtlas has 3 services (`postgres`, `backend`, `frontend`). On Railway's Free Plan (up to 3 services and 1 volume per project), deploy all three services inside a single Railway project from your GitHub repository.

## 1. Create the Railway Project & Postgres Service

1. In [Railway](https://railway.com), create a **New Project** → **Deploy from GitHub repo** → select `AnushKamble/QueryAtlas`.
2. In the service settings, set **Root Directory** to `/database` (uses `database/Dockerfile`, which runs `database/init/01_init_roles_and_dbs.sh` on first boot).
3. Attach a **Volume** to this service mounted at `/var/lib/postgresql/data` (Railway Free Plan allows 1 volume up to `0.5 GB`).
4. Add **Variables** on the `postgres` service:
   - `POSTGRES_USER=postgres`
   - `POSTGRES_DB=postgres`
   - `POSTGRES_PASSWORD=<strong-password>`
   - `POSTGRES_META_PASSWORD=<strong-password>`
   - `POSTGRES_ADMIN_PASSWORD=<strong-password>`
   - `POSTGRES_RUNNER_PASSWORD=<strong-password>`
   - `PGDATA=/var/lib/postgresql/data/pgdata`
5. Keep `postgres` private (no public domain needed). Note its private hostname (e.g. `postgres.railway.internal`, port `5432`).

## 2. Deploy the FastAPI Backend Service

1. In the same Railway project, click **+ New** → **GitHub Repo** → select `AnushKamble/QueryAtlas`.
2. Set **Root Directory** to `/backend` (uses `backend/Dockerfile`, which binds to `$PORT`).
3. Generate a **Public Domain** in **Settings → Networking** (e.g. `https://<backend>.up.railway.app`).
4. Add **Variables** on the `backend` service:
   - `APP_ENV=production`
   - `POSTGRES_HOST=postgres.railway.internal` *(use the exact internal domain of your Postgres service)*
   - `POSTGRES_PORT=5432`
   - `POSTGRES_META_PASSWORD=<same-as-postgres>`
   - `POSTGRES_ADMIN_PASSWORD=<same-as-postgres>`
   - `POSTGRES_RUNNER_PASSWORD=<same-as-postgres>`
   - `STATEMENT_TIMEOUT_MS=4000`
   - `LOCK_TIMEOUT_MS=1000`
   - `MAX_PLAN_JSON_BYTES=2097152`
   - `CORS_ORIGINS=https://<frontend>.up.railway.app` *(update once your frontend domain is generated)*
5. Verify `https://<backend>.up.railway.app/api/v1/health` returns `200 OK`.

## 3. Deploy the Frontend Service

1. In the same Railway project, click **+ New** → **GitHub Repo** → select `AnushKamble/QueryAtlas`.
2. Set **Root Directory** to `/frontend` (uses `frontend/Dockerfile`).
3. Generate a **Public Domain** in **Settings → Networking** (e.g. `https://<frontend>.up.railway.app`).
4. Add **Variables** on the `frontend` service (note `VITE_*` variables are baked in at build time):
   - `VITE_USE_REAL_API=true`
   - `VITE_API_BASE_URL=https://<backend>.up.railway.app/api/v1`
   - `API_UPSTREAM=http://127.0.0.1:8000` *(prevents Nginx startup DNS errors when the frontend calls the backend directly via `VITE_API_BASE_URL`)*
5. Redeploy `frontend` if you added `VITE_API_BASE_URL` after the initial build, and update `CORS_ORIGINS` on `backend` to match the frontend URL.

## Notes on Railway Free Tier

- Free-tier services sleep after 5–10 minutes of inactivity and wake automatically on the next request.
- All visitors share the single `planscope_lab` sandbox and `planscope_meta` run history.
