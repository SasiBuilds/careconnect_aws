# CareConnect System Architecture

## 1. High-Level Topology

```
Browser SPA (React 19 + Vite + Tailwind CSS v4)
   │  Same-origin HTTPS cookies (careconnect_session HttpOnly + careconnect_csrf)
   ▼
Express Server (server.ts -> server/app.ts) [Port 3000]
   ├── Auth & Security Middleware (HMAC session verify, CSRF, IP rate limit, failed-login guard)
   ├── Role Authorization Guards (senior self, active care_links, verified+on-duty+radius volunteer)
   ├── PgCareRepository (src/db/schema.ts -> PostgreSQL via node-postgres & Drizzle ORM)
   ├── Gemini AI Client (gemini-4-hydrogen) + Dedicated v1beta TTS Client (gemini-3.8-flash-lite-tts)
   ├── Notification Provider (LocalDevMockNotificationProvider | AmazonSnsNotificationProvider)
   └── Static Dist / Vite Dev Middleware (after /api/* routes & /api/* JSON 404 catch-all)
```

---

## 2. Frontend Architecture (`/src`)

- **`src/App.tsx`**: Central session bootstrap (`GET /api/auth/me`), `initialDataLoaded` gating to prevent empty-state flicker during initial load, 5-second non-blocking background polling for live SOS/tasks/notifications, language state synchronization (`te`, `hi`, `en`), and high-contrast toggle.
- **`src/services/storageService.ts`**: Typed HTTP client using `credentials: 'include'`, automatic CSRF token fetch/retry on `403`, structured `ApiError`, and zero sensitive localStorage caching.
- **Role Modules**:
  - `src/modules/senior/` — `SeniorModule`, `SOSOverlay`, `MedicineSection`, `CheckInSection`, `SeniorVolunteerHelp`, `FamilyFeedSection`, `AIAssistantModal`
  - `src/modules/caregiver/` — `CaregiverModule`, `DoctorSummaryModal`
  - `src/modules/volunteer/` — `VolunteerModule`
- **Localization & Speech**:
  - `src/utils/translations.ts` — Key-synchronized `en`, `te` (Telugu script), and `hi` (Devanagari script) UI dictionaries.
  - `src/utils/speechUtils.ts` — Calls `/api/tts` first for regional neural voice audio and transparently falls back to browser `window.speechSynthesis` on cooldown/offline/unconfigured responses.

---

## 3. Backend Architecture (`/server`)

- **`server.ts`**: Production/dev entrypoint. Loads config via `loadServerConfig()`, optionally runs `runMigrations()` and `verifyDatabaseSchema()`, mounts `createApp(...)`, attaches Vite dev middleware (`NODE_ENV !== 'production'`) or `dist/` static SPA fallback (`NODE_ENV === 'production'`), and listens on `0.0.0.0:PORT` (`3000`).
- **`server/app.ts`**: Express application factory decoupled from `pg.Pool` via the `CareRepository` interface, enabling deterministic in-memory integration testing alongside PostgreSQL execution.
- **`server/config.ts`**: Validates required runtime settings (fails startup if `NODE_ENV=production` or `REQUIRE_SESSION_SECRET=true` without a >=32-character `SESSION_SECRET`).
- **`server/services/notificationProvider.ts`**:
  - `LocalDevMockNotificationProvider`: Non-production mock adapter returning `status: 'sent'` with `provider: 'local-dev-mock'` (never claims real SMS delivery).
  - `AmazonSnsNotificationProvider`: Production adapter requiring **both** `SMS_PROVIDER=sns` and `AWS_SNS_ENABLED=true`, validates E.164 numbers, retries transient `ThrottlingException`/5xx errors, and treats delivery as `sent` only when AWS returns `MessageId`.
  - `UnconfiguredNotificationProvider`: Safe fallback in production when SNS is disabled, allowing SOS database recording and in-app/caregiver UI workflows without throwing or burning credits.

---

## 4. CareMitra AI & Dedicated TTS Pipeline

1. **CareMitra Chat (`POST /api/ai-assistant`)**: Uses `@google/genai` with `config.geminiModel` (`gemini-4-hydrogen` default). Builds role-safe senior medication/physician/contact/check-in grounding context from the database before calling Gemini, and honors `Accept`/language preferences (`te`, `hi`, `en`). Returns `503 SERVICE_UNAVAILABLE` honestly if `GEMINI_API_KEY` is unconfigured.
2. **Gemini TTS (`POST /api/tts`)**: Uses a separate `GoogleGenAI` client pinned to `apiVersion: 'v1beta'` and `config.aiTtsModel` (`gemini-3.8-flash-lite-tts` default) with `responseModalities: ['AUDIO']` and `prebuiltVoiceConfig`. On `429 RESOURCE_EXHAUSTED`, parses `retryDelay` to apply an in-memory cooldown and returns `{ fallback: true, cooldown: true, translatedText }` with HTTP `200` so the frontend immediately uses browser TTS without hammering quota.
