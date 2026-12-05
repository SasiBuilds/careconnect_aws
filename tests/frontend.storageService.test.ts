import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../server/app';
import { ServerConfig } from '../server/config';
import { LocalDevMockNotificationProvider } from '../server/services/notificationProvider';
import { ApiError, StorageService } from '../src/services/storageService';
import { InMemoryCareRepository } from './inMemoryCareRepository';

function createTestConfig(): ServerConfig {
  return {
    nodeEnv: 'test',
    isProduction: false,
    port: 0,
    sessionSecret: 'frontend-integration-test-secret-32-characters',
    sessionTtlHours: 24,
    cookieSecure: false,
    corsOrigin: undefined,
    geminiApiKey: undefined,
    geminiModel: 'gemini-4-hydrogen',
    aiTtsModel: 'gemini-3.8-flash-lite-tts',
    smsProvider: 'mock',
    awsRegion: 'ap-south-1',
  };
}

function makeCookieAwareFetch(baseUrl: string, realFetch: typeof fetch) {
  const cookies = new Map<string, string>();
  let localStorageAccesses = 0;

  const mockLocalStorage = {
    getItem() {
      localStorageAccesses += 1;
      return null;
    },
    setItem() {
      localStorageAccesses += 1;
    },
    removeItem() {
      localStorageAccesses += 1;
    },
    clear() {
      localStorageAccesses += 1;
    },
  };

  const wrappedFetch: typeof fetch = async (input, init) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const resolvedUrl = urlStr.startsWith('/') ? `${baseUrl}${urlStr}` : urlStr;

    const headers = new Headers(init?.headers || {});
    if (cookies.size > 0) {
      const serialized = Array.from(cookies.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
      headers.set('cookie', serialized);
    }

    const res = await realFetch(resolvedUrl, {
      ...init,
      headers,
    });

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
      if (!val || /Max-Age=0/i.test(raw)) {
        cookies.delete(name);
      } else {
        cookies.set(name, val);
      }
    }

    return res;
  };

  return {
    wrappedFetch,
    mockLocalStorage,
    getLocalStorageAccesses: () => localStorageAccesses,
  };
}

test('StorageService returns null on 401 and throws ApiError on 500 without touching localStorage', async () => {
  const originalFetch = globalThis.fetch;
  const originalLocalStorage = (globalThis as unknown as { localStorage?: unknown }).localStorage;
  let localStorageCalls = 0;

  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: () => {
      localStorageCalls += 1;
      return null;
    },
    setItem: () => {
      localStorageCalls += 1;
    },
    removeItem: () => {
      localStorageCalls += 1;
    },
  };

  let nextStatus = 401;
  let nextBody: unknown = { error: 'Not authenticated', code: 'UNAUTHORIZED' };

  globalThis.fetch = (async (_url, init) => {
    assert.equal(init?.credentials, 'include');
    return new Response(JSON.stringify(nextBody), {
      status: nextStatus,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const service = new StorageService();
    const unauthUser = await service.getCurrentUser();
    assert.equal(unauthUser, null);
    assert.equal(service.isAuthenticated(), false);

    nextStatus = 500;
    nextBody = { error: 'Database unavailable', code: 'DB_ERROR' };
    await assert.rejects(
      () => service.getCurrentUser(),
      (err: unknown) => {
        assert(err instanceof ApiError);
        assert.equal(err.status, 500);
        assert.equal(err.code, 'DB_ERROR');
        return true;
      }
    );

    assert.equal(localStorageCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalLocalStorage === undefined) {
      delete (globalThis as unknown as { localStorage?: unknown }).localStorage;
    } else {
      (globalThis as unknown as { localStorage: unknown }).localStorage = originalLocalStorage;
    }
  }
});

test('StorageService refreshes CSRF token automatically and retries once on 403 CSRF_INVALID', async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; csrfHeader: string | null }> = [];
  let csrfFetchCount = 0;

  globalThis.fetch = (async (input, init) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = (init?.method || 'GET').toUpperCase();
    const headers = new Headers(init?.headers || {});
    calls.push({
      url,
      method,
      csrfHeader: headers.get('X-CSRF-Token'),
    });

    if (url.endsWith('/api/auth/csrf')) {
      csrfFetchCount += 1;
      const token =
        csrfFetchCount === 1
          ? 'stale-csrf-token-123456789012345'
          : 'fresh-csrf-token-123456789012345';
      return new Response(JSON.stringify({ csrfToken: token }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }

    if (url.endsWith('/api/check-ins') && method === 'POST') {
      if (headers.get('X-CSRF-Token') === 'stale-csrf-token-123456789012345') {
        return new Response(JSON.stringify({ error: 'Invalid CSRF token', code: 'CSRF_INVALID' }), {
          status: 403,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          success: true,
          checkIn: {
            id: 'ci-1',
            seniorId: 'sen-1',
            localDate: '2026-12-04',
            timestamp: new Date().toISOString(),
            status: 'great',
            caregiverAlerted: false,
          },
        }),
        { status: 201, headers: { 'content-type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ error: 'Unexpected request' }), { status: 404 });
  }) as typeof fetch;

  try {
    const service = new StorageService();
    const checkIn = await service.recordCheckIn('sen-1', 'great', 'Feeling steady');
    assert.equal(checkIn.id, 'ci-1');
    assert.equal(checkIn.status, 'great');
    assert.equal(csrfFetchCount, 2);
    assert.equal(calls.filter((c) => c.url.endsWith('/api/check-ins')).length, 2);
    assert.equal(calls[3].csrfHeader, 'fresh-csrf-token-123456789012345');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('StorageService end-to-end senior + caregiver integration with Express backend', async () => {
  const realFetch = globalThis.fetch;
  const originalLocalStorage = (globalThis as unknown as { localStorage?: unknown }).localStorage;

  const repo = new InMemoryCareRepository();
  const app = createApp({
    repo,
    checkDb: async () => ({ status: 'connected', latencyMs: 1 }),
    notificationProvider: new LocalDevMockNotificationProvider(),
    config: createTestConfig(),
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const seniorBrowser = makeCookieAwareFetch(baseUrl, realFetch);
  const caregiverBrowser = makeCookieAwareFetch(baseUrl, realFetch);

  try {
    // 1. Senior registers and updates medical profile + adds emergency contact + generates invite code
    globalThis.fetch = seniorBrowser.wrappedFetch;
    (globalThis as unknown as { localStorage: unknown }).localStorage = seniorBrowser.mockLocalStorage;

    const seniorClient = new StorageService();
    const seniorUser = await seniorClient.register({
      name: 'Lakshmi Devi',
      role: 'senior',
      email: 'lakshmi@example.com',
      phone: '+919900112233',
      password: 'StrongPassword#123',
      language: 'te',
    });
    assert.equal(seniorUser.role, 'senior');
    assert.equal(seniorClient.isAuthenticated(), true);

    const updatedSenior = await seniorClient.updateUserProfile({
      bloodGroup: 'O+',
      chronicConditions: ['Diabetes'],
      doctorInfo: {
        name: 'Dr. Ramesh Kumar',
        specialty: 'General Medicine',
        hospital: 'Care Clinic',
        phone: '+919848000111',
      },
    });
    assert.equal(updatedSenior.bloodGroup, 'O+');

    const contact = await seniorClient.addEmergencyContact({
      name: 'Anita Rao',
      relationship: 'Daughter',
      phone: '+919988776655',
      isPrimary: true,
      notifyViaSms: true,
    });
    assert.equal(contact.name, 'Anita Rao');

    const invite = await seniorClient.generateInviteCode();
    assert.equal(invite.code.length, 6);

    // 2. Caregiver registers and redeems senior's invite code
    globalThis.fetch = caregiverBrowser.wrappedFetch;
    (globalThis as unknown as { localStorage: unknown }).localStorage = caregiverBrowser.mockLocalStorage;

    const caregiverClient = new StorageService();
    const caregiverUser = await caregiverClient.register({
      name: 'Anita Rao',
      role: 'caregiver',
      email: 'anita@example.com',
      phone: '+919988776655',
      password: 'StrongPassword#456',
      language: 'en',
    });
    assert.equal(caregiverUser.role, 'caregiver');

    const careLink = await caregiverClient.redeemInviteCode(invite.code, 'Daughter');
    assert.equal(careLink.seniorId, seniorUser.id);

    const med = await caregiverClient.addMedicine({
      seniorId: seniorUser.id,
      name: 'Metformin 500mg',
      dosage: '1 tablet',
      scheduleTimes: ['08:00', '20:00'],
      mealTiming: 'after',
      inventoryRemaining: 20,
      refillThreshold: 5,
    });
    assert.equal(med.name, 'Metformin 500mg');

    const summary = await caregiverClient.getDoctorSummary(seniorUser.id);
    assert.equal(summary.senior.bloodGroup, 'O+');
    assert.equal(summary.senior.doctorInfo?.name, 'Dr. Ramesh Kumar');
    assert.equal(summary.activeMedicines.length, 1);

    // 3. Senior logs dose and triggers SOS
    globalThis.fetch = seniorBrowser.wrappedFetch;
    (globalThis as unknown as { localStorage: unknown }).localStorage = seniorBrowser.mockLocalStorage;

    const medsForSenior = await seniorClient.getMedicines(seniorUser.id);
    assert.equal(medsForSenior.length, 1);

    const log = await seniorClient.logMedication({
      seniorId: seniorUser.id,
      medicineId: med.id,
      scheduledTime: '08:00',
      status: 'taken',
    });
    assert.equal(log.status, 'taken');

    const sosResult = await seniorClient.triggerSOS({
      seniorId: seniorUser.id,
      location: { lat: 17.4126, lng: 78.4482, address: 'Hyderabad' },
      batteryLevel: 76,
    });
    assert.equal(sosResult.anyDelivered, true);
    assert.equal(sosResult.alert.contactsNotified.length, 1);
    assert.equal(sosResult.alert.contactsNotified[0].provider, 'local-dev-mock');

    // 4. Caregiver sees persisted SOS notification & marks it read, then logs out
    globalThis.fetch = caregiverBrowser.wrappedFetch;
    (globalThis as unknown as { localStorage: unknown }).localStorage = caregiverBrowser.mockLocalStorage;

    const notifications = await caregiverClient.getNotifications();
    assert(notifications.some((n) => n.type === 'sos'));
    await caregiverClient.markAllNotificationsRead();
    const afterRead = await caregiverClient.getNotifications();
    assert(afterRead.every((n) => n.isRead));

    await caregiverClient.logout();
    assert.equal(caregiverClient.isAuthenticated(), false);
    assert.equal(await caregiverClient.getCurrentUser(), null);

    // Confirm zero localStorage accesses occurred in either browser context
    assert.equal(seniorBrowser.getLocalStorageAccesses(), 0);
    assert.equal(caregiverBrowser.getLocalStorageAccesses(), 0);
  } finally {
    globalThis.fetch = realFetch;
    if (originalLocalStorage === undefined) {
      delete (globalThis as unknown as { localStorage?: unknown }).localStorage;
    } else {
      (globalThis as unknown as { localStorage: unknown }).localStorage = originalLocalStorage;
    }
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
