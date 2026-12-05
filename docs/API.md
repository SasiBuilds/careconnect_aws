# CareConnect API Reference

All routes are mounted under `/api/*` (plus `/healthz` and `/health` probe endpoints). Unmatched `/api/*` requests return JSON `404 { error, code: "NOT_FOUND" }`.

---

## 1. Conventions

- **Authentication:** HttpOnly signed cookie `careconnect_session` (validated per request against `user_sessions` DB row expiry & revocation).
- **CSRF Protection:** Double-submit cookie `careconnect_csrf` + request header `X-CSRF-Token` required on state-changing routes (`POST`, `PUT`, `PATCH`, `DELETE`), including auth endpoints after fetching `GET /api/auth/csrf`.
- **Validation:** Zod schemas in `server/validation/schemas.ts`; invalid payloads return `400 VALIDATION_ERROR`.

---

## 2. Health & CSRF Endpoints

| Method & Path | Auth | Description |
|---|---|---|
| `GET /healthz`, `GET /health` | Public | Lightweight container/ALB liveness check (`{ status: "ok", timestamp }`). |
| `GET /api/health` | Public | DB latency/status check; append `?verifySchema=true` for Drizzle table verification and `?strict=true` to return `503` when DB is unconfigured. |
| `GET /api/auth/csrf` | Public | Sets/returns `csrfToken` cookie & JSON payload. |

---

## 3. Authentication & Profile Endpoints

| Method & Path | Auth / CSRF | Description |
|---|---|---|
| `POST /api/auth/register` | IP rate-limited + CSRF | Registers `senior`, `caregiver`, or `volunteer` (`email` or `phone` + `password` min 8 chars). Sets session + CSRF cookies (`201`). |
| `POST /api/auth/login` | IP rate-limited + Lockout guard + CSRF | Authenticates by `identifier` (email or phone) and `password`. Returns generic `401` on invalid credentials to prevent account enumeration. |
| `POST /api/auth/logout` | Session + CSRF | Revokes server session record and clears auth/CSRF cookies. |
| `GET /api/auth/me` | Session | Returns authenticated `UserProfile` or `401`. |
| `PATCH /api/users/me` | Session + CSRF | Updates own profile (`name`, `language`, `bloodGroup`, `chronicConditions`, `allergies`, `doctorInfo`). |
| `POST /api/auth/send-otp`, `POST /api/auth/verify-otp` | Public | Explicitly returns `501 OTP_NOT_ENABLED` (honest disabled state; no simulated OTP codes issued). |

---

## 4. Care Linking Endpoints

| Method & Path | Allowed Roles | Description |
|---|---|---|
| `GET /api/care-links` | `senior`, `caregiver` | Lists active care links scoped to the authenticated user. |
| `POST /api/care-links/invite` | `senior` | Generates a single-use 6-character code valid for 24 hours. |
| `POST /api/care-links/redeem` | `caregiver` | Atomically marks invite code used and creates an active `care_links` row. |
| `DELETE /api/care-links/:id` | `senior`, `caregiver` (participant) | Revokes an existing care link (`status = 'revoked'`). |

---

## 5. Medications, Check-Ins, Contacts & Family Feed

All `seniorId`-scoped endpoints enforce `resolveAuthorizedSeniorId(...)` (senior self OR caregiver with an **active** `care_links` entry).

| Method & Path | Allowed Roles | Description |
|---|---|---|
| `GET /api/medicines?seniorId=...` | `senior` (self), `caregiver` (linked) | Lists active prescriptions. |
| `POST /api/medicines` | `senior` (self), `caregiver` (linked) | Creates prescription & schedule times. |
| `PATCH /api/medicines/:id` | `senior` (self), `caregiver` (linked) | Updates dosage, schedule, inventory stock, or active state. |
| `DELETE /api/medicines/:id` | `senior` (self), `caregiver` (linked) | Soft-deactivates (`isActive = false`) prescription. |
| `GET /api/medication-logs?seniorId=...` | `senior` (self), `caregiver` (linked) | Lists intake logs. |
| `POST /api/medication-logs` | `senior` (self), `caregiver` (linked) | Records dose status (`taken` / `skipped` / `delayed` / `missed`), decrements inventory on `taken`, creates `low_stock` / `missed_dose` notifications. |
| `GET /api/check-ins?seniorId=...` | `senior` (self), `caregiver` (linked) | Lists daily wellness check-ins. |
| `POST /api/check-ins` | `senior` (self) | Records wellness check-in; creates critical caregiver notification if `status === 'unwell'`. |
| `GET/POST /api/emergency-contacts`, `DELETE /api/emergency-contacts/:id` | `senior` (self), `caregiver` (linked) | Manages emergency SOS contacts. |
| `GET /api/family-posts?seniorId=...` | `senior` (self), `caregiver` (linked) | Lists family feed posts. |
| `POST /api/family-posts` | `senior` (self), `caregiver` (linked) | Creates a family post (`https://` optional image URL). |
| `POST /api/family-posts/:id/react` | `senior` (linked senior) | Appends reaction to a family post. |
| `GET /api/doctor-summary?seniorId=...` | `senior` (self), `caregiver` (linked) | Generates 7-day adherence %, recent check-ins, SOS count & prescription summary. |

---

## 6. Emergency SOS & Notifications

| Method & Path | Allowed Roles | Description |
|---|---|---|
| `POST /api/sos/trigger` | `senior` | Triggers SOS alert, dispatches SMS via configured provider (`mock` / `sns` / `unconfigured`), creates caregiver notifications. |
| `GET /api/sos/active?seniorId=...` | `senior` (self), `caregiver` (linked) | Fetches currently active SOS alert for that senior. |
| `POST /api/sos/ping-location` | `senior` | Updates live GPS coordinates/battery on active SOS. |
| `POST /api/sos/cancel` | `senior` | Cancels own SOS alert and notifies linked caregivers. |
| `POST /api/sos/acknowledge` | `caregiver` (linked) OR `volunteer` (verified + on-duty + within radius) | Records responder acknowledgment & ETA (`etaMinutes`). |
| `GET /api/volunteer/sos-alerts` | `volunteer` (`isVerified && isAvailable`) | Returns active SOS alerts within volunteer's `radiusKm` / neighborhood, with `seniorPhone` & sensitive fields redacted. |
| `GET /api/notifications` | Any authenticated | Lists user-scoped notifications. |
| `POST /api/notifications/:id/read`, `POST /api/notifications/read-all` | Any authenticated | Marks own notification(s) as read. |

---

## 7. Volunteer Tasks & CareMitra AI / TTS

| Method & Path | Allowed Roles | Description |
|---|---|---|
| `PATCH /api/volunteer/availability` | `volunteer` | Updates `isAvailable`, `radiusKm`, optional `baseLat`/`baseLng`. |
| `GET /api/volunteer/tasks` | All roles (scoped) | Seniors/linked caregivers see senior's tasks; volunteers see open + own assigned/completed tasks (with `seniorPhone` redacted on `open`/`completed` tasks). |
| `POST /api/volunteer/tasks` | `senior`, `caregiver` (linked) | Creates neighborhood assistance request. |
| `POST /api/volunteer/tasks/:id/accept` | `volunteer` (`isAvailable`) | Atomically claims an `open` task. |
| `PATCH /api/volunteer/tasks/:id/status` | `volunteer` (assignee) | Advances own task along `accepted` -> `in_progress` -> `completed`, incrementing completed count & hours. |
| `POST /api/ai-assistant` | `senior` | CareMitra conversational guidance grounded in senior profile/medicines/contacts (`503` if no `GEMINI_API_KEY`). |
| `POST /api/tts` | Any authenticated | Dedicated `v1beta` Gemini TTS synthesis returning base64 WAV audio or `{ fallback: true }` on quota cooldown/unconfigured key. |
