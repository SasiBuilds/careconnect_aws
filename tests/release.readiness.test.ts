import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../server/app';
import { loadServerConfig, ServerConfig } from '../server/config';
import { LocalDevMockNotificationProvider } from '../server/services/notificationProvider';
import { ApiError, StorageService } from '../src/services/storageService';
import { translations } from '../src/utils/translations';
import { InMemoryCareRepository } from './inMemoryCareRepository';

function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void> | void) {
  const prev: Record<string, string | undefined> = {};
  for (const k of Object.keys(vars)) {
    prev[k] = process.env[k];
    if (vars[k] === undefined) delete process.env[k];
    else process.env[k] = vars[k];
  }
  return Promise.resolve(fn()).finally(() => {
    for (const k of Object.keys(prev)) {
      if (prev[k] === undefined) delete process.env[k];
      else process.env[k] = prev[k];
    }
  });
}

function createTestConfig(): ServerConfig {
  return {
    nodeEnv: 'test',
    isProduction: false,
    port: 0,
    sessionSecret: 'release-readiness-test-secret-minimum-32-chars',
    sessionTtlHours: 24,
    cookieSecure: false,
    corsOrigin: undefined,
    geminiApiKey: undefined,
    geminiModel: 'gemini-4-hydrogen',
    aiTtsModel: 'gemini-3.8-flash-lite-tts',
    smsProvider: 'mock',
    awsRegion: 'ap-southeast-1',
    awsSnsEnabled: false,
    rateLimitStore: 'memory',
  };
}

class BrowserSessionContext {
  public readonly cookies = new Map<string, string>();
  constructor(private readonly baseUrl: string, private readonly realFetch: typeof fetch) {}

  public createFetch(): typeof fetch {
    return async (input, init) => {
      const urlStr =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const resolvedUrl = urlStr.startsWith('/') ? `${this.baseUrl}${urlStr}` : urlStr;
      const headers = new Headers(init?.headers || {});
      if (this.cookies.size > 0) {
        headers.set(
          'cookie',
          Array.from(this.cookies.entries())
            .map(([k, v]) => `${k}=${v}`)
            .join('; ')
        );
      }

      const res = await this.realFetch(resolvedUrl, { ...init, headers });
      const setCookies =
        typeof (res.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === 'function'
          ? (res.headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
          : [];
      for (const raw of setCookies) {
        const pair = (raw.split(';')[0] || '').trim();
        const eq = pair.indexOf('=');
        if (eq <= 0) continue;
        const name = pair.slice(0, eq).trim();
        const val = pair.slice(eq + 1).trim();
        if (!val || /Max-Age=0/i.test(raw)) this.cookies.delete(name);
        else this.cookies.set(name, val);
      }
      return res;
    };
  }
}

test('Translations maintain strict key parity across en, te, and hi with zero mojibake', () => {
  const enKeys = Object.keys(translations.en).sort();
  const teKeys = Object.keys(translations.te).sort();
  const hiKeys = Object.keys(translations.hi).sort();

  assert.deepEqual(teKeys, enKeys, 'Telugu translation keys must match English keys');
  assert.deepEqual(hiKeys, enKeys, 'Hindi translation keys must match English keys');

  for (const lang of ['en', 'te', 'hi'] as const) {
    for (const key of enKeys) {
      const value = (translations[lang] as Record<string, string>)[key];
      assert.equal(typeof value, 'string', `Expected ${lang}.${key} to be string`);
      assert.ok(value.trim().length > 0, `Expected ${lang}.${key} to be non-empty`);
      assert.equal(value.includes('\uFFFD'), false, `Mojibake detected in ${lang}.${key}`);
    }
  }
});

test('Production config fails startup when SESSION_SECRET is missing or shorter than 32 characters', async () => {
  await withEnv(
    { NODE_ENV: 'production', SESSION_SECRET: undefined, REQUIRE_SESSION_SECRET: undefined },
    () => {
      assert.throws(() => loadServerConfig(), /SESSION_SECRET/);
    }
  );

  await withEnv(
    { NODE_ENV: 'production', SESSION_SECRET: 'too-short-secret' },
    () => {
      assert.throws(() => loadServerConfig(), /SESSION_SECRET/);
    }
  );

  await withEnv(
    { NODE_ENV: 'development', REQUIRE_SESSION_SECRET: 'true', SESSION_SECRET: undefined },
    () => {
      assert.throws(() => loadServerConfig(), /SESSION_SECRET/);
    }
  );
});

test('Release health, security headers, unmatched /api/* JSON 404, and disabled OTP routes behave safely', async () => {
  const repo = new InMemoryCareRepository();
  const app = createApp({
    repo,
    checkDb: async () => ({ status: 'connected', latencyMs: 2 }),
    verifySchema: async () => ({
      schemaReady: true,
      presentTables: ['users', 'sessions', 'care_links'],
      missingTables: [],
    }),
    notificationProvider: new LocalDevMockNotificationProvider(),
    config: createTestConfig(),
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const healthz = await fetch(`${baseUrl}/healthz`);
    assert.equal(healthz.status, 200);
    assert.equal(healthz.headers.get('x-powered-by'), null);
    assert.equal(healthz.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthz.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');

    const apiHealth = await fetch(`${baseUrl}/api/health?verifySchema=true`);
    assert.equal(apiHealth.status, 200);
    const healthJson = (await apiHealth.json()) as {
      status: string;
      database: string;
      schema?: { schemaReady: boolean; missingTables: string[] };
    };
    assert.equal(healthJson.status, 'ok');
    assert.equal(healthJson.database, 'connected');
    assert.equal(healthJson.schema?.schemaReady, true);

    const unknownApi = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(unknownApi.status, 404);
    const unknownJson = (await unknownApi.json()) as { code: string };
    assert.equal(unknownJson.code, 'NOT_FOUND');

    const sendOtp = await fetch(`${baseUrl}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+919848011111' }),
    });
    assert.equal(sendOtp.status, 501);
    const sendOtpJson = (await sendOtp.json()) as { code?: string };
    assert.equal(sendOtpJson.code, 'OTP_NOT_ENABLED');

    const verifyOtp = await fetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+919848011111', otp: '123456' }),
    });
    assert.equal(verifyOtp.status, 501);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Unlinked caregiver and cross-role isolation holds across check-ins, contacts, medicines, doctor summary, and SOS feed', async () => {
  const realFetch = globalThis.fetch;
  const repo = new InMemoryCareRepository();
  const app = createApp({
    repo,
    checkDb: async () => ({ status: 'connected', latencyMs: 1 }),
    notificationProvider: new LocalDevMockNotificationProvider(),
    config: createTestConfig(),
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const seniorCtx = new BrowserSessionContext(baseUrl, realFetch);
    globalThis.fetch = seniorCtx.createFetch();
    const seniorClient = new StorageService();
    const senior = await seniorClient.register({
      name: 'Saraswati Rao',
      role: 'senior',
      email: 'saraswati.rel@example.com',
      phone: '+919848022222',
      password: 'StrongPassword#2026',
    });

    await seniorClient.addMedicine({
      seniorId: senior.id,
      name: 'Amlodipine',
      dosage: '5 mg',
      scheduleTimes: ['08:00'],
      mealTiming: 'after',
      inventoryRemaining: 20,
      refillThreshold: 5,
    });
    await seniorClient.addEmergencyContact({
      seniorId: senior.id,
      name: 'Ramesh Rao',
      relationship: 'Son',
      phone: '+919848033333',
      isPrimary: true,
    });
    await seniorClient.recordCheckIn(senior.id, 'great', 'Walked 20 min');
    await seniorClient.triggerSOS({
      location: { lat: 17.4326, lng: 78.4071, address: 'Jubilee Hills, Hyderabad' },
    });

    // Unlinked caregiver must receive 403 on all senior endpoints
    const strangerCtx = new BrowserSessionContext(baseUrl, realFetch);
    globalThis.fetch = strangerCtx.createFetch();
    const strangerClient = new StorageService();
    await strangerClient.register({
      name: 'Unlinked Caregiver',
      role: 'caregiver',
      email: 'stranger.cg@example.com',
      password: 'StrongPassword#2026',
    });

    for (const fn of [
      () => strangerClient.getMedicines(senior.id),
      () => strangerClient.getEmergencyContacts(senior.id),
      () => strangerClient.getCheckIns(senior.id),
      () => strangerClient.getDoctorSummary(senior.id),
      () => strangerClient.getActiveSOS(senior.id),
      () => strangerClient.getAllActiveSOS(),
    ]) {
      await assert.rejects(fn, (err: ApiError) => err instanceof ApiError && err.status === 403);
    }

    // Senior cannot poll volunteer-only global SOS route either
    globalThis.fetch = seniorCtx.createFetch();
    await assert.rejects(
      () => seniorClient.getAllActiveSOS(),
      (err: ApiError) => err instanceof ApiError && err.status === 403
    );
  } finally {
    globalThis.fetch = realFetch;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
