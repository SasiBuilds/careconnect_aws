# CareConnect Docker & Local Container Guide

CareConnect includes a multi-stage `Dockerfile`, `.dockerignore`, and `docker-compose.yml` with both a lightweight Postgres-only workflow and a `fullstack` container profile.

---

## 1. Multi-Stage `Dockerfile` Overview

1. **`builder` (`node:22-alpine`)**: Installs dependencies (handles repositories with or without `package-lock.json`), builds Vite SPA (`dist/`) and bundles Express server + Drizzle migrator (`dist-server/server.mjs`, `dist-server/migrate.mjs`).
2. **`prod-deps` (`node:22-alpine`)**: Installs production-only dependencies (`--omit=dev`).
3. **`runtime` (`node:22-alpine`)**:
   - Attempts to fetch `/etc/ssl/certs/rds-global-bundle.pem` for strict RDS TLS verification when needed.
   - Runs under dedicated non-root user `appuser:appgroup` (`USER appuser`).
   - Exposes port `3000` with built-in container `HEALTHCHECK` calling `http://127.0.0.1:3000/healthz`.
   - Starts `node dist-server/server.mjs`.

---

## 2. Docker Compose Workflows (`docker-compose.yml`)

### Option A: Local PostgreSQL Only (for `npm run dev`)

**Linux / macOS (bash):**
```bash
docker compose up -d postgres
npm run db:migrate
npm run dev
```

**Windows PowerShell:**
```powershell
docker compose up -d postgres
npm run db:migrate
npm run dev
```

### Option B: Full-Stack Local Container Smoke Check (`fullstack` Profile)

Runs PostgreSQL (`postgres:16-alpine`) + the production CareConnect container built from `Dockerfile` on port `3000` with `PGSSL="false"`, `SMS_PROVIDER="none"`, `AWS_SNS_ENABLED="false"`, and `RATE_LIMIT_STORE="postgres"`:

**Windows PowerShell:**
```powershell
docker compose --profile fullstack up --build -d
Invoke-WebRequest http://localhost:3000/healthz
Invoke-WebRequest "http://localhost:3000/api/health?verifySchema=true"
```

**Stop & Clean Up:**
```powershell
docker compose --profile fullstack down
# Include -v only if you want to wipe local development Postgres volume data:
# docker compose --profile fullstack down -v
```

---

## 3. Standalone Production Image Build Check

```powershell
docker build --build-arg VITE_API_BASE_URL="" -t careconnect-local:verify .
```
