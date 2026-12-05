# CareConnect

**Compassionate Elder Care, Medication Safety & Neighborhood Emergency Coordination Platform**

CareConnect connects **Seniors**, **Family Caregivers**, and **Verified Community Volunteers** in a single role-scoped web application with Telugu (`తెలుగు`), Hindi (`हिन्दी`), and English (`EN`) interfaces, CareMitra AI voice companionship, medication adherence tracking, and live Emergency SOS dispatch.

---

## Core Roles & Capabilities

| Role | Key Capabilities |
|---|---|
| **Senior** | 3-second hold Emergency SOS with live GPS & battery sharing, visual daily medication schedule & stock warnings, 1-tap daily wellness check-ins (`great` / `okay` / `unwell`), single-use 24h family invite codes, emergency contacts CRUD, volunteer help requests, family feed reactions, CareMitra AI chat & TTS voice readout (`te` / `hi` / `en`), high-contrast mode. |
| **Family Caregiver** | Redeem single-use invite codes to link senior accounts, multi-senior dashboard switcher, live SOS acknowledgment with arrival ETA (`I'm On My Way`), prescription creation/refills/deletion, volunteer dispatch, emergency contact management, family photo/greeting posts, printable **Doctor Visit Summary**. |
| **Volunteer** | Neighborhood verification badge status, on-duty availability toggle, adjustable service radius (`2 km`, `5 km`, `10 km`) and optional GPS base coordinates, neighborhood-scoped open request queue, progressive task lifecycle (`accepted` -> `in_progress` -> `completed`), backup SOS responder dispatch (verified + on-duty + within radius only). |

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Vite 8, Lucide Icons
- **Backend:** Node.js 22, Express 4 (`server.ts`, `server/app.ts`), Zod validation
- **Database:** PostgreSQL (Neon PostgreSQL active; Drizzle ORM + migrations, 13 schema tables + runtime `auth_rate_limits` table when `RATE_LIMIT_STORE=postgres`)
- **AI & Voice:** `@google/genai` (`gemini-4-hydrogen` for CareMitra chat; dedicated `v1beta` `gemini-3.8-flash-lite-tts` for Telugu/Hindi/English speech synthesis with Web Speech API fallback on quota/unconfigured states)
- **Auth & Security:** HttpOnly HMAC-SHA256 signed session cookies + double-submit CSRF tokens (`X-CSRF-Token`), scrypt password hashing, IP rate limiting & failed-login lockouts, structured PII-redacting logging
- **Deployment Targets:** Existing Google Cloud Run + Neon PostgreSQL (`$0` AWS spend active); Docker + GitHub Actions CI/CD + Terraform (`ap-southeast-1`) prepared with cost-control guardrails (`enable_* = false`, `ecs_desired_count = 0`)

---

## Local Development Quick Start

### 1. Configure Environment
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Populate `DATABASE_URL` (either your Neon PostgreSQL URI or local Docker PostgreSQL) and optionally `GEMINI_API_KEY`. Never commit `.env`.

### 2. Install & Run Migrations
```bash
npm install
npm run db:migrate
```

### 3. Start Dev Server (Port 3000)
```bash
npm run dev
```
The Express backend + Vite middleware run on `http://localhost:3000`.

### 4. Run Tests, Type Check & Production Builds
```bash
npm test
npm run lint
npm run build
npm run build:server
```

---

## Documentation Index

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — System architecture, modules, AI & TTS pipeline, runtime modes
- [`docs/DATABASE.md`](docs/DATABASE.md) — Drizzle schema (13 tables), `auth_rate_limits`, Neon SSL & migration workflow
- [`docs/API.md`](docs/API.md) — REST endpoints, CSRF/cookie semantics, error codes, role authorization matrix
- [`docs/SECURITY.md`](docs/SECURITY.md) — Auth, CSRF, rate limiting, PII/SOS proximity rules, header & log redaction policies
- [`docs/TESTING.md`](docs/TESTING.md) — Automated test suites (`tests/*.test.ts`) and Playwright E2E browser verification guide
- [`docs/DOCKER.md`](docs/DOCKER.md) — Multi-stage `Dockerfile` and `docker-compose.yml` commands (Windows PowerShell & bash)
- [`docs/CI-CD.md`](docs/CI-CD.md) — GitHub Actions CI & OIDC AWS deploy workflows + safe `SasiBuilds/careconnect_aws` sync guide
- [`docs/AWS-COST-CONTROLS.md`](docs/AWS-COST-CONTROLS.md) — `$0` spend baseline, `$80` credit protection, Terraform toggles, Budgets & India DLT/SNS rules
- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) — Active Cloud Run + Neon architecture and optional future AWS migration runbook
- [`docs/RELEASE-CHECKLIST.md`](docs/RELEASE-CHECKLIST.md) — Pre-release go/no-go checklist and production smoke verification
