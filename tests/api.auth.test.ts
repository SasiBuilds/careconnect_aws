import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApp, DatabaseHealthCheckResult } from '../server/app';
import { ServerConfig } from '../server/config';
import {
  LocalDevMockNotificationProvider,
  UnconfiguredNotificationProvider,
} from '../server/services/notificationProvider';
import { InMemoryCareRepository } from './inMemoryCareRepository';

interface CookieJar {
  sessionCookie?: string;
  csrfToken?: string;
}

function updateJarFromHeaders(jar: CookieJar, res: Response) {
  const setCookies =
    typeof (res.headers as any).getSetCookie === 'function'
      ? ((res.headers as any).getSetCookie() as string[])
      : [];

  for (const raw of setCookies) {
    const firstPart = raw.split(';')[0] || '';
    const eqIdx = firstPart.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = firstPart.slice(0, eqIdx).trim();
    const val = firstPart.slice(eqIdx + 1).trim();
    if (name === 'careconnect_session') {
      jar.sessionCookie = val ? `careconnect_session=${val}` : undefined;
    }
    if (name === 'careconnect_csrf') {
      jar.csrfToken = val ? decodeURIComponent(val) : undefined;
    }
  }
}

function buildCookieHeader(jar: CookieJar): string {
  const parts: string[] = [];
  if (jar.sessionCookie) parts.push(jar.sessionCookie);
  if (jar.csrfToken) parts.push(`careconnect_csrf=${encodeURIComponent(jar.csrfToken)}`);
  return parts.join('; ');
}

function createTestConfig(overrides?: Partial<ServerConfig>): ServerConfig {
  return {
    nodeEnv: 'test',
    isProduction: false,
    port: 0,
    sessionSecret: 'test-session-secret-minimum-32-characters-12345',
    sessionTtlHours: 24,
    cookieSecure: false,
    corsOrigin: undefined,
    geminiApiKey: undefined,
    geminiModel: 'gemini-4-hydrogen',
    aiTtsModel: 'gemini-3.8-flash-lite-tts',
    smsProvider: 'mock',
    awsRegion: 'ap-south-1',
    ...overrides,
  };
}

async function startTestServer(opts?: {
  dbHealth?: DatabaseHealthCheckResult;
  notificationProvider?: 'mock' | 'unconfigured';
}) {
  const repo = new InMemoryCareRepository();
  const dbHealth: DatabaseHealthCheckResult = opts?.dbHealth ?? { status: 'connected', latencyMs: 2 };
  const notificationProvider =
    opts?.notificationProvider === 'unconfigured'
      ? new UnconfiguredNotificationProvider()
      : new LocalDevMockNotificationProvider();

  const app = createApp({
    repo,
    checkDb: async () => dbHealth,
    notificationProvider,
    config: createTestConfig(),
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    baseUrl,
    repo,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

async function apiRequest(
  baseUrl: string,
  jar: CookieJar,
  method: string,
  path: string,
  body?: unknown,
  opts?: { omitCsrf?: boolean; customCsrf?: string; origin?: string }
) {
  const headers: Record<string, string> = {};
  const cookieHeader = buildCookieHeader(jar);
  if (cookieHeader) headers.cookie = cookieHeader;
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (method !== 'GET' && !opts?.omitCsrf) {
    const token = opts?.customCsrf ?? jar.csrfToken;
    if (token) headers['x-csrf-token'] = token;
  }
  if (opts?.origin) headers.origin = opts.origin;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  updateJarFromHeaders(jar, res);
  const data = await res.json().catch(() => null);
  return { status: res.status, headers: res.headers, data };
}

test('GET /api/health returns 200 when DB is connected and 503 when disconnected', async () => {
  const okServer = await startTestServer({ dbHealth: { status: 'connected', latencyMs: 3 } });
  try {
    const res = await fetch(`${okServer.baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.database, 'connected');
    assert.equal(body.aiModel, 'gemini-4-hydrogen');
  } finally {
    await okServer.close();
  }

  const downServer = await startTestServer({
    dbHealth: { status: 'disconnected', latencyMs: 12, error: 'ECONNREFUSED' },
  });
  try {
    const res = await fetch(`${downServer.baseUrl}/api/health`);
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.equal(body.status, 'degraded');
    assert.equal(body.database, 'disconnected');
  } finally {
    await downServer.close();
  }

  const unconfServer = await startTestServer({
    dbHealth: { status: 'unconfigured', error: 'Not configured' },
  });
  try {
    const liveness = await fetch(`${unconfServer.baseUrl}/healthz`);
    assert.equal(liveness.status, 200);

    const res = await fetch(`${unconfServer.baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'degraded');
    assert.equal(body.database, 'unconfigured');

    const strictRes = await fetch(`${unconfServer.baseUrl}/api/health?strict=true`);
    assert.equal(strictRes.status, 503);
  } finally {
    await unconfServer.close();
  }
});

test('Authentication: scrypt hashing, HttpOnly/SameSite cookies, CSRF, logout revocation, and disabled OTP', async () => {
  const srv = await startTestServer();
  try {
    // 1. Unauthenticated access must fail with 401
    const anonMe = await apiRequest(srv.baseUrl, {}, 'GET', '/api/auth/me');
    assert.equal(anonMe.status, 401);

    // 2. OTP endpoints must be disabled (501) and never leak debug codes
    const otpRes = await apiRequest(srv.baseUrl, {}, 'POST', '/api/auth/send-otp', { phone: '+919848011223' });
    assert.equal(otpRes.status, 501);
    assert.equal(otpRes.data.debugCode, undefined);

    // 3. Register senior with email + password
    const seniorJar: CookieJar = {};
    const reg = await apiRequest(srv.baseUrl, seniorJar, 'POST', '/api/auth/register', {
      name: 'Lakshmi Devi',
      email: 'lakshmi@example.com',
      phone: '+91 98480 11223',
      password: 'StrongPassword123!',
      role: 'senior',
      language: 'te',
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.data.user.role, 'senior');
    assert.equal(reg.data.user.passwordHash, undefined);
    assert.ok(seniorJar.sessionCookie);
    assert.ok(seniorJar.csrfToken);

    const rawSetCookie = (reg.headers as any).getSetCookie().join(' | ');
    assert.match(rawSetCookie, /careconnect_session=.*;.*HttpOnly/);
    assert.match(rawSetCookie, /SameSite=Lax/);

    // Verify scrypt hash was persisted in repository (never plaintext)
    const storedUser = await srv.repo.findUserByIdentifier({ email: 'lakshmi@example.com' });
    assert.ok(storedUser);
    assert.notEqual(storedUser.passwordHash, 'StrongPassword123!');
    assert.match(storedUser.passwordHash, /^[a-f0-9]{32}:[a-f0-9]{128}$/);

    // 4. Duplicate registration must be rejected with 409
    const dupReg = await apiRequest(srv.baseUrl, {}, 'POST', '/api/auth/register', {
      name: 'Duplicate',
      email: 'lakshmi@example.com',
      password: 'StrongPassword123!',
      role: 'senior',
    });
    assert.equal(dupReg.status, 409);

    // 5. Mutations without CSRF token or mismatched Origin must return 403
    const noCsrf = await apiRequest(
      srv.baseUrl,
      seniorJar,
      'POST',
      '/api/check-ins',
      { status: 'great' },
      { omitCsrf: true }
    );
    assert.equal(noCsrf.status, 403);

    const badOrigin = await apiRequest(
      srv.baseUrl,
      seniorJar,
      'POST',
      '/api/check-ins',
      { status: 'great' },
      { origin: 'https://evil.attacker.example' }
    );
    assert.equal(badOrigin.status, 403);

    // 6. Valid CSRF check-in succeeds
    const validCheckIn = await apiRequest(srv.baseUrl, seniorJar, 'POST', '/api/check-ins', {
      status: 'great',
      note: 'Morning walk complete',
    });
    assert.equal(validCheckIn.status, 201);

    // 7. Logout revokes the session token immediately
    const oldSessionCookie = seniorJar.sessionCookie;
    const logoutRes = await apiRequest(srv.baseUrl, seniorJar, 'POST', '/api/auth/logout', {});
    assert.equal(logoutRes.status, 200);

    const reusedJar: CookieJar = { sessionCookie: oldSessionCookie };
    const afterLogoutMe = await apiRequest(srv.baseUrl, reusedJar, 'GET', '/api/auth/me');
    assert.equal(afterLogoutMe.status, 401);

    // 8. Wrong password fails with 401, valid phone login succeeds
    const badLogin = await apiRequest(srv.baseUrl, {}, 'POST', '/api/auth/login', {
      identifier: '+919848011223',
      password: 'WrongPassword!',
    });
    assert.equal(badLogin.status, 401);

    const loginJar: CookieJar = {};
    const goodLogin = await apiRequest(srv.baseUrl, loginJar, 'POST', '/api/auth/login', {
      identifier: '+91 98480 11223',
      password: 'StrongPassword123!',
    });
    assert.equal(goodLogin.status, 200);
    assert.equal(goodLogin.data.user.email, 'lakshmi@example.com');
  } finally {
    await srv.close();
  }
});

test('RBAC & Care-Link Ownership: strict isolation across seniors, caregivers, and volunteers', async () => {
  const srv = await startTestServer();
  try {
    const seniorAJar: CookieJar = {};
    const seniorBJar: CookieJar = {};
    const linkedCaregiverJar: CookieJar = {};
    const unlinkedCaregiverJar: CookieJar = {};
    const volunteerJar: CookieJar = {};

    const sA = await apiRequest(srv.baseUrl, seniorAJar, 'POST', '/api/auth/register', {
      name: 'Senior A',
      email: 'seniora@example.com',
      password: 'Password1234!',
      role: 'senior',
    });
    const seniorAId = sA.data.user.id;

    const sB = await apiRequest(srv.baseUrl, seniorBJar, 'POST', '/api/auth/register', {
      name: 'Senior B',
      email: 'seniorb@example.com',
      password: 'Password1234!',
      role: 'senior',
    });
    const seniorBId = sB.data.user.id;

    await apiRequest(srv.baseUrl, linkedCaregiverJar, 'POST', '/api/auth/register', {
      name: 'Caregiver Linked',
      email: 'care1@example.com',
      password: 'Password1234!',
      role: 'caregiver',
    });

    await apiRequest(srv.baseUrl, unlinkedCaregiverJar, 'POST', '/api/auth/register', {
      name: 'Caregiver Intruder',
      email: 'care2@example.com',
      password: 'Password1234!',
      role: 'caregiver',
    });

    await apiRequest(srv.baseUrl, volunteerJar, 'POST', '/api/auth/register', {
      name: 'Volunteer One',
      email: 'vol1@example.com',
      password: 'Password1234!',
      role: 'volunteer',
      neighborhood: 'Jubilee Hills',
    });

    // Senior A adds a medicine
    const addMed = await apiRequest(srv.baseUrl, seniorAJar, 'POST', '/api/medicines', {
      name: 'Telma 40',
      dosage: '40mg',
      scheduleTimes: ['08:00'],
      mealTiming: 'after',
      inventoryRemaining: 10,
      refillThreshold: 3,
    });
    assert.equal(addMed.status, 201);
    const medId = addMed.data.medicine.id;

    // Senior B cannot read or modify Senior A's medicines
    const seniorBCrossRead = await apiRequest(
      srv.baseUrl,
      seniorBJar,
      'GET',
      `/api/medicines?seniorId=${seniorAId}`
    );
    assert.equal(seniorBCrossRead.status, 403);

    const seniorBCrossUpdate = await apiRequest(
      srv.baseUrl,
      seniorBJar,
      'PATCH',
      `/api/medicines/${medId}`,
      { dosage: '999mg' }
    );
    assert.equal(seniorBCrossUpdate.status, 403);

    // Volunteer cannot access private senior medical records or doctor summary
    const volReadMeds = await apiRequest(
      srv.baseUrl,
      volunteerJar,
      'GET',
      `/api/medicines?seniorId=${seniorAId}`
    );
    assert.equal(volReadMeds.status, 403);

    const volDoctorSummary = await apiRequest(
      srv.baseUrl,
      volunteerJar,
      'GET',
      `/api/doctor-summary?seniorId=${seniorAId}`
    );
    assert.equal(volDoctorSummary.status, 403);

    // Unlinked caregiver cannot access Senior A's records
    const caregiverBeforeLink = await apiRequest(
      srv.baseUrl,
      linkedCaregiverJar,
      'GET',
      `/api/medicines?seniorId=${seniorAId}`
    );
    assert.equal(caregiverBeforeLink.status, 403);

    // Caregiver cannot generate invite codes (senior-only)
    const caregiverGenCode = await apiRequest(
      srv.baseUrl,
      linkedCaregiverJar,
      'POST',
      '/api/care-links/generate-code',
      { seniorId: seniorAId }
    );
    assert.equal(caregiverGenCode.status, 403);

    // Senior A generates an invite code, Caregiver 1 redeems it
    const genCode = await apiRequest(srv.baseUrl, seniorAJar, 'POST', '/api/care-links/generate-code', {});
    assert.equal(genCode.status, 201);
    const inviteCode = genCode.data.invite.code;

    const redeem = await apiRequest(srv.baseUrl, linkedCaregiverJar, 'POST', '/api/care-links/redeem-code', {
      code: inviteCode,
      relationship: 'Daughter',
    });
    assert.equal(redeem.status, 200);
    assert.equal(redeem.data.careLink.seniorId, seniorAId);

    // Reusing the same invite code fails with 409
    const reuseCode = await apiRequest(srv.baseUrl, unlinkedCaregiverJar, 'POST', '/api/care-links/redeem-code', {
      code: inviteCode,
    });
    assert.equal(reuseCode.status, 409);

    // Linked caregiver CAN now view Senior A's medicines & doctor summary, NOT Senior B's
    const caregiverAfterLink = await apiRequest(
      srv.baseUrl,
      linkedCaregiverJar,
      'GET',
      `/api/medicines?seniorId=${seniorAId}`
    );
    assert.equal(caregiverAfterLink.status, 200);
    assert.equal(caregiverAfterLink.data.medicines.length, 1);

    const caregiverCrossSenior = await apiRequest(
      srv.baseUrl,
      linkedCaregiverJar,
      'GET',
      `/api/medicines?seniorId=${seniorBId}`
    );
    assert.equal(caregiverCrossSenior.status, 403);

    // Unlinked caregiver still gets 403
    const intruderRead = await apiRequest(
      srv.baseUrl,
      unlinkedCaregiverJar,
      'GET',
      `/api/medicines?seniorId=${seniorAId}`
    );
    assert.equal(intruderRead.status, 403);

    // Senior A creates volunteer task; Volunteer accepts & completes it
    const createTask = await apiRequest(srv.baseUrl, seniorAJar, 'POST', '/api/volunteer/tasks', {
      category: 'pharmacy',
      title: 'Pick up blood pressure refill',
      urgency: 'soon',
      neighborhood: 'Banjara Hills',
    });
    assert.equal(createTask.status, 201);
    const taskId = createTask.data.task.id;

    const acceptTask = await apiRequest(
      srv.baseUrl,
      volunteerJar,
      'POST',
      `/api/volunteer/tasks/${taskId}/accept`,
      {}
    );
    assert.equal(acceptTask.status, 200);
    assert.equal(acceptTask.data.task.status, 'accepted');

    const completeTask = await apiRequest(
      srv.baseUrl,
      volunteerJar,
      'POST',
      `/api/volunteer/tasks/${taskId}/status`,
      { status: 'completed', completionNotes: 'Delivered medicines' }
    );
    assert.equal(completeTask.status, 200);
    assert.equal(completeTask.data.task.status, 'completed');
  } finally {
    await srv.close();
  }
});

test('SOS Notification Provider: honest delivery tracking (mock vs unconfigured) and deduplication', async () => {
  // Case A: Local dev mock provider delivers and deduplicates
  const mockSrv = await startTestServer({ notificationProvider: 'mock' });
  try {
    const seniorJar: CookieJar = {};
    const caregiverJar: CookieJar = {};

    await apiRequest(mockSrv.baseUrl, seniorJar, 'POST', '/api/auth/register', {
      name: 'SOS Senior',
      email: 'sossenior@example.com',
      phone: '+919848099887',
      password: 'Password1234!',
      role: 'senior',
    });
    await apiRequest(mockSrv.baseUrl, caregiverJar, 'POST', '/api/auth/register', {
      name: 'SOS Caregiver',
      email: 'soscare@example.com',
      phone: '+919848099888',
      password: 'Password1234!',
      role: 'caregiver',
    });

    const inv = await apiRequest(mockSrv.baseUrl, seniorJar, 'POST', '/api/care-links/generate-code', {});
    await apiRequest(mockSrv.baseUrl, caregiverJar, 'POST', '/api/care-links/redeem-code', {
      code: inv.data.invite.code,
    });

    await apiRequest(mockSrv.baseUrl, seniorJar, 'POST', '/api/emergency-contacts', {
      name: 'Priya Rao',
      relationship: 'Daughter',
      phone: '+919848022338',
      isPrimary: true,
      notifyViaSms: true,
    });

    const sos1 = await apiRequest(mockSrv.baseUrl, seniorJar, 'POST', '/api/sos/trigger', {
      location: { lat: 17.385, lng: 78.4867, address: 'Banjara Hills' },
      batteryLevel: 76,
    });
    assert.equal(sos1.status, 201);
    assert.equal(sos1.data.anyDelivered, true);
    assert.equal(sos1.data.alert.status, 'delivered');
    assert.equal(sos1.data.alert.contactsNotified[0].provider, 'local-dev-mock');
    assert.equal(sos1.data.alert.contactsNotified[0].status, 'sent');

    // Second trigger while active deduplicates instead of spamming
    const sos2 = await apiRequest(mockSrv.baseUrl, seniorJar, 'POST', '/api/sos/trigger', {
      location: { lat: 17.385, lng: 78.4867 },
    });
    assert.equal(sos2.status, 200);
    assert.equal(sos2.data.deduplicated, true);
    assert.equal(sos2.data.alert.id, sos1.data.alert.id);

    // Linked caregiver received persisted notification
    const notifs = await apiRequest(mockSrv.baseUrl, caregiverJar, 'GET', '/api/notifications');
    assert.equal(notifs.status, 200);
    assert.ok(notifs.data.notifications.some((n: any) => n.type === 'sos'));
  } finally {
    await mockSrv.close();
  }

  // Case B: Unconfigured provider records honest failure and exposes manual fallback
  const unconfSrv = await startTestServer({ notificationProvider: 'unconfigured' });
  try {
    const seniorJar: CookieJar = {};
    await apiRequest(unconfSrv.baseUrl, seniorJar, 'POST', '/api/auth/register', {
      name: 'Unconf Senior',
      email: 'unconf@example.com',
      phone: '+919848055443',
      password: 'Password1234!',
      role: 'senior',
    });
    await apiRequest(unconfSrv.baseUrl, seniorJar, 'POST', '/api/emergency-contacts', {
      name: 'Son',
      relationship: 'Son',
      phone: '+919848055444',
      isPrimary: true,
      notifyViaSms: true,
    });

    const sos = await apiRequest(unconfSrv.baseUrl, seniorJar, 'POST', '/api/sos/trigger', {
      location: { lat: 17.385, lng: 78.4867 },
    });
    assert.equal(sos.status, 201);
    assert.equal(sos.data.anyDelivered, false);
    assert.equal(sos.data.alert.status, 'failed');
    assert.equal(sos.data.alert.contactsNotified[0].provider, 'unconfigured');
    assert.equal(sos.data.alert.contactsNotified[0].status, 'failed');
    assert.deepEqual(sos.data.manualFallback.emergencyNumbers, ['108', '112']);
  } finally {
    await unconfSrv.close();
  }
});
