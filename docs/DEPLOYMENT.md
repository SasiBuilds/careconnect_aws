# CareConnect Deployment Runbook

See also: [`docs/aws-deployment.md`](aws-deployment.md) and [`docs/neon-to-rds-migration.md`](neon-to-rds-migration.md) for detailed AWS ECS + Amplify + RDS migration instructions when you choose to move workloads to AWS.

---

## 1. Current Active Production Deployment (`$0` AWS Spend)

CareConnect is structured to run today as a unified single-service container on **Google Cloud Run** backed by **Neon PostgreSQL**:
- Express serves both `/api/*` endpoints and the compiled Vite SPA from `dist/` on port `3000`.
- Same-origin cookies (`careconnect_session` HttpOnly + `careconnect_csrf`) avoid cross-site cookie blocking across browsers.

### Required Production Environment Variables
```env
NODE_ENV=production
PORT=3000
DATABASE_URL=postgresql://...   # Neon PostgreSQL TLS URI
SESSION_SECRET=...              # Minimum 32 random chars (startup fails if shorter/missing)
COOKIE_SECURE=true
RATE_LIMIT_STORE=postgres       # Recommended if scaling >1 replica
SMS_PROVIDER=none               # Or "sns" ONLY after DLT + AWS_SNS_ENABLED=true
AWS_SNS_ENABLED=false
GEMINI_API_KEY=...              # Optional for CareMitra AI & Gemini v1beta TTS
GEMINI_MODEL=gemini-4-hydrogen
AI_TTS_MODEL=gemini-3.8-flash-lite-tts
```

---

## 2. Production Build & Start Commands

```bash
# Install, migrate schema, build frontend + server
npm install
npm run db:migrate
npm run build
npm run build:server

# Start bundled production server
npm run start:prod
```

Health & Schema Readiness Probes:
- Liveness: `GET /healthz` -> `200 {"status":"ok",...}`
- Readiness & Schema Check: `GET /api/health?verifySchema=true` -> `200 {"database":"connected","schema":{"schemaReady":true,...}}`

---

## 3. Optional Future AWS Migration (`ap-southeast-1` Singapore)

When ready to migrate off Cloud Run / Neon onto AWS:
1. Review [`docs/AWS-COST-CONTROLS.md`](AWS-COST-CONTROLS.md) first (`App Runner + Neon` `~$8–$20/mo` vs `NAT-free ALB + ECS + Neon` `~$30–$38/mo`).
2. Provision ECR + OIDC + Budgets first via `terraform -chdir=infra/terraform apply` with cost toggles disabled, then selectively enable `enable_vpc_network` / `enable_alb_ecs` / `ecs_desired_count = 1`.
3. Set `VITE_API_BASE_URL` and `CORS_ORIGIN` when splitting Amplify frontend hosting from ALB backend routing (`amplify.yml`).
4. Set GitHub Repository Variable `ENABLE_AWS_DEPLOY=true` and Secret `AWS_DEPLOY_ROLE_ARN` to activate `.github/workflows/deploy-aws.yml`.
