# CareConnect Testing & Verification Guide

## 1. Automated Unit & API Integration Tests (`npm test`)

Runs all suites matching `tests/*.test.ts` via Node's native test runner + `tsx`:

```bash
npm test
```

| Test File | Scope Covered |
|---|---|
| `tests/functional.review.test.ts` | Registration, HttpOnly session persistence across reloads, CSRF enforcement, logout revocation, care-link invite/redeem, medicines, dose logging, adherence math, check-ins, family feed, SOS trigger/cancel, volunteer task lifecycle, notification sync. |
| `tests/security.remediation.test.ts` | Volunteer SOS verification/availability/radius gates, progressive PII redaction, `seniorPhone` stripping on open volunteer tasks, IP rate limiting & failed-login lockout/recovery, cross-role isolation, caregiver contact/doctor summary access, atomic invite-code redemption. |
| `tests/aws.phase4.test.ts` | Amazon SNS provider E.164 validation, retry backoff & `MessageId` verification, `AWS_SNS_ENABLED` kill-switch gating, production RDS TLS auto-detection, multi-origin CORS & HSTS headers, structured log redaction, PostgreSQL rate limiter simulation, Gemini chat + `v1beta` TTS quota cooldown handling, Terraform `$0` cost-control defaults. |
| `tests/release.readiness.test.ts` | Full key parity across `en`/`te`/`hi` translations with zero mojibake, production `SESSION_SECRET` startup failure check, disabled OTP `501` check, `/api/health?verifySchema=true`, `/healthz`, unmatched `/api/*` JSON 404, security headers, and cross-role isolation regression checks. |

---

## 2. Type Checking & Production Build Verification

```bash
# TypeScript strict check across frontend and backend
npm run lint

# Vite SPA bundle -> dist/
npm run build

# esbuild backend + migration bundle -> dist-server/
npm run build:server
```

---

## 3. Standalone Playwright End-to-End Verification

An end-to-end browser verification script lives at `scripts/e2e/verify-careconnect.mjs` (kept outside `tests/` and excluded in `tsconfig.json` so `npm test` and `npm run lint` remain fast and dependency-free).

**Prerequisites:**
- PostgreSQL running and migrated (`npm run db:migrate`)
- CareConnect running on port `3000` (`npm run dev` or `npm run start:prod`)

**Run E2E Verification (no permanent dependency added):**
```bash
npx -p playwright node scripts/e2e/verify-careconnect.mjs --base-url=http://127.0.0.1:3000
```

In Windows PowerShell:
```powershell
npx -p playwright node scripts/e2e/verify-careconnect.mjs --base-url=http://127.0.0.1:3000
```

**Flows Covered by `verify-careconnect.mjs`:**
1. Landing page rendering + `EN` / `తెలుగు` / `हिन्दी` language switching + desktop (`1440x900`) & mobile (`390x844`) horizontal-overflow checks.
2. Senior registration, browser reload session persistence, invite code generation, volunteer help request creation, logout.
3. Caregiver registration, invite code redemption, prescription creation, printable Doctor Visit Summary modal open + `Escape` key close, logout.
4. Volunteer registration, task acceptance -> in progress -> completion, console/page/5xx error zero-tolerance assertions.
