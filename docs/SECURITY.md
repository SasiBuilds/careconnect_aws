# CareConnect Security Architecture

CareConnect implements defense-in-depth protections verified by automated tests in `tests/security.remediation.test.ts` and `tests/release.readiness.test.ts`.

---

## 1. Authentication & Session Security

- **Password Hashing:** `scrypt` with random per-user 16-byte salts (`N=16384, r=8, p=1`, timing-safe verification). Minimum password length `8` characters enforced via Zod (`server/validation/schemas.ts`).
- **HttpOnly Signed Cookies:**
  - `careconnect_session`: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` when `COOKIE_SECURE=true` or HTTPS production context (`isHttpsContext`), signed with HMAC-SHA256 (`SESSION_SECRET`) and backed by a SHA-256 token hash in `user_sessions`.
  - **Production Startup Gate (`server/config.ts`):** Application startup **throws and aborts** if `NODE_ENV=production` (or `REQUIRE_SESSION_SECRET=true`) and `SESSION_SECRET` is missing or shorter than 32 characters.
- **Anti-Enumeration:** `POST /api/auth/login` returns generic `401 Invalid credentials` errors regardless of whether the identifier exists.
- **Honest OTP State:** `/api/auth/send-otp` and `/api/auth/verify-otp` return HTTP `501 OTP_NOT_ENABLED` rather than simulating or leaking OTP codes.

---

## 2. CSRF & CORS Protections

- **Double-Submit CSRF (`careconnect_csrf` + `X-CSRF-Token`):** All mutating routes (`POST`, `PUT`, `PATCH`, `DELETE`) verify matching CSRF cookie and header values using timing-safe comparison.
- **Strict Origin Allowlist (`parseAllowedOrigins`):** Wildcard `*` is explicitly stripped from `CORS_ORIGIN`; only normalized explicit HTTPS/dev origins receive `Access-Control-Allow-Origin` and `Access-Control-Allow-Credentials: true`.

---

## 3. Rate Limiting & Multi-Instance Lockout

- `app.set('trust proxy', 1)` ensures `req.ip` reflects the true client IP behind Cloud Run / ALB proxies.
- `createIpRateLimiter` protects `/api/auth/register` and `/api/auth/login`.
- `createFailedLoginGuard` tracks consecutive failures per IP and per normalized identifier, applying temporary lockouts (`429` with `Retry-After`) while clearing identifier counters immediately upon valid login (`recordSuccess`).
- Set `RATE_LIMIT_STORE=postgres` to share buckets across multiple container replicas via `auth_rate_limits`.

---

## 4. Authorization & Privacy Controls

- **Cross-User & Care-Link Isolation:** `resolveAuthorizedSeniorId()` verifies either `actor.id === targetSeniorId` (when role is `senior`) or an active `care_links` row (when role is `caregiver`). Unlinked caregivers receive `403 Forbidden`.
- **Volunteer Task Privacy:** `sanitizeTaskForActor()` strips `seniorPhone` from all `open` and `completed` tasks for volunteers; phone numbers are exposed only while a task is actively assigned (`accepted` or `in_progress`) to that specific volunteer.
- **Volunteer SOS Dispatch Guardrails (`evaluateVolunteerSOSAuthorization` + `sanitizeSOSForVolunteer`):**
  1. Caller must have `role === 'volunteer'`.
  2. `volunteerDetails.isVerified === true` (new registrations default to `false`).
  3. `volunteerDetails.isAvailable === true` (on duty).
  4. Proximity must match via Haversine distance (`<= radiusKm`) or verified locality match (`neighborhood`).
  5. Both `GET /api/volunteer/sos-alerts` and `POST /api/sos/acknowledge` enforce this policy, and volunteer SOS payloads strip senior phone/contacts unless responder access requires it.

---

## 5. HTTP Headers & Structured Log Redaction

- `X-Powered-By` header disabled (`app.disable('x-powered-by')`).
- Security response headers set on every response:
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `X-XSS-Protection: 0`
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains` (HTTPS production context)
- `server/utils/logger.ts` (`redactSensitiveFields`) automatically masks credentials, PostgreSQL connection strings (`postgresql://user:[REDACTED]@...`), phones, passwords, chronic conditions, allergies, doctor info, and notes before writing JSON logs to stdout/CloudWatch.
