# CareConnect Release Readiness Checklist

Use this checklist before tagging a release or deploying to production.

---

## 1. Automated Verification Gates

- [ ] `npm test` passes all suites (`tests/functional.review.test.ts`, `tests/security.remediation.test.ts`, `tests/aws.phase4.test.ts`, `tests/release.readiness.test.ts`).
- [ ] `npm run lint` (`tsc --noEmit`) completes with zero TypeScript errors.
- [ ] `npm run build` produces clean Vite assets in `dist/`.
- [ ] `npm run build:server` bundles `dist-server/server.mjs` and `dist-server/migrate.mjs`.
- [ ] Translation parity test confirms matching keys and zero mojibake across `en`, `te`, and `hi`.

## 2. Database & Environment Integrity

- [ ] `.env`, `.env.local`, and `terraform.tfvars` are untracked and ignored by `.gitignore`.
- [ ] `NODE_ENV=production` has a unique >=32-character `SESSION_SECRET`.
- [ ] `npm run db:migrate` completed cleanly against target database; all 13 schema tables verified.
- [ ] `GET /api/health?verifySchema=true` returns `"status": "ok"`, `"database": "connected"`, `"schemaReady": true`.

## 3. Security & Privacy Verification

- [ ] `GET /api/auth/me` unauthenticated returns `401` and omits `X-Powered-By`.
- [ ] `POST /api/auth/send-otp` and `/api/auth/verify-otp` return `501 OTP_NOT_ENABLED`.
- [ ] `CORS_ORIGIN` contains explicit HTTPS origins only (no `*`).
- [ ] Volunteer SOS endpoint (`GET /api/volunteer/sos-alerts`) denies unverified/off-duty volunteers and strips sensitive contact PII.

## 4. Cost & Infrastructure Guardrails

- [ ] Active infrastructure remains Neon PostgreSQL + Google Cloud Run (`$0` AWS spend) unless migration was explicitly requested.
- [ ] All billable toggles in `infra/terraform/variables.tf` remain `false` / `0`.
- [ ] `AWS_SNS_ENABLED` remains `false` until SNS Sandbox exit, India TRAI DLT approval, and account spend limits are confirmed.

## 5. Browser E2E Smoke Check (Target Environment)

- [ ] Run `npx -p playwright node scripts/e2e/verify-careconnect.mjs --base-url=<TARGET_URL>` against staging/local full-stack server.
- [ ] Verify desktop (`1440x900`) and mobile (`390x844`) layouts have zero horizontal overflow and zero console/page errors.
