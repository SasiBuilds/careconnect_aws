import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { AiGenerativeClient, createApp } from '../server/app';
import { ServerConfig } from '../server/config';
import { AuthRateLimitOptions } from '../server/middleware/rateLimit';
import { LocalDevMockNotificationProvider } from '../server/services/notificationProvider';
import { ApiError, StorageService } from '../src/services/storageService';
import { MedicationLog, Medicine } from '../src/types/index';
import { calculateDailyAdherence } from '../src/utils/adherenceUtils';
import { InMemoryCareRepository } from './inMemoryCareRepository';

function createTestConfig(): ServerConfig {
  return {
    nodeEnv: 'test',
    isProduction: false,
    port: 0,
    sessionSecret: 'phase3-security-remediation-secret-32-chars-min',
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
        const serialized = Array.from(this.cookies.entries())
          .map(([k, v]) => `${k}=${v}`)
          .join('; ');
        headers.set('cookie', serialized);
      }

      const res = await this.realFetch(resolvedUrl, {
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
          this.cookies.delete(name);
        } else {
          this.cookies.set(name, val);
        }
      }

      return res;
    };
  }
}

async function startTestServer(opts?: {
  authRateLimits?: Partial<AuthRateLimitOptions>;
  aiClient?: AiGenerativeClient | null;
}) {
  const repo = new InMemoryCareRepository();
  const app = createApp({
    repo,
    checkDb: async () => ({ status: 'connected', latencyMs: 1 }),
    notificationProvider: new LocalDevMockNotificationProvider(),
    config: createTestConfig(),
    authRateLimits: opts?.authRateLimits,
    aiClient: opts?.aiClient,
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert(address && typeof address === 'object');

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    repo,
    close: async () => {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

test('Volunteer SOS authorization: enforces verified status, duty availability, radius proximity, and progressive PII redaction', async () => {
  const realFetch = globalThis.fetch;
  const srv = await startTestServer();

  try {
    const seniorCtx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = seniorCtx.createFetch();
    const seniorClient = new StorageService();
    await seniorClient.register({
      name: 'Rama Lakshmi',
      role: 'senior',
      email: 'rama.senior@example.com',
      phone: '+91 90001 11111',
      password: 'SeniorPass#2026',
    });

    // Add emergency contact so we can verify volunteers never receive senior's emergency contact list
    await seniorClient.addEmergencyContact({
      name: 'Daughter Sita',
      relationship: 'Daughter',
      phone: '+91 90002 22222',
      isPrimary: true,
    });

    // Senior triggers SOS in Jubilee Hills, Hyderabad (17.4326, 78.4071)
    const sosRes = await seniorClient.triggerSOS({
      location: {
        lat: 17.4326,
        lng: 78.4071,
        address: 'Road No 45, Jubilee Hills, Hyderabad',
      },
    });
    const alertId = sosRes.alert.id;

    // 1. Unverified volunteer registers (default isVerified = false)
    const unverifiedCtx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = unverifiedCtx.createFetch();
    const unverifiedClient = new StorageService();
    const unverifiedVol = await unverifiedClient.register({
      name: 'Unverified Vol',
      role: 'volunteer',
      email: 'unverified@example.com',
      password: 'VolPass#2026',
      neighborhood: 'Jubilee Hills',
    });
    assert.equal(unverifiedVol.volunteerDetails?.isVerified, false);

    // Must be denied on GET /api/volunteer/sos-alerts and POST /api/sos/acknowledge
    await assert.rejects(
      () => unverifiedClient.getAllActiveSOS(),
      (err: ApiError) => err instanceof ApiError && err.status === 403
    );
    await assert.rejects(
      () => unverifiedClient.acknowledgeSOS(alertId, 8),
      (err: ApiError) => err instanceof ApiError && err.status === 403
    );

    // Verify volunteer, but mark off duty (isAvailable: false) -> still 403
    await srv.repo.setVolunteerVerification(unverifiedVol.id, true, 'VH-101');
    await unverifiedClient.updateVolunteerAvailability({
      isAvailable: false,
      radiusKm: 5,
      neighborhood: 'Jubilee Hills',
      baseLat: 17.435,
      baseLng: 78.409,
    });

    await assert.rejects(
      () => unverifiedClient.getAllActiveSOS(),
      (err: ApiError) => err instanceof ApiError && err.status === 403
    );
    await assert.rejects(
      () => unverifiedClient.acknowledgeSOS(alertId, 8),
      (err: ApiError) => err instanceof ApiError && err.status === 403
    );

    // 2. Verified, on-duty volunteer FAR away (~15 km from Jubilee Hills with 3 km radius)
    const farCtx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = farCtx.createFetch();
    const farClient = new StorageService();
    const farVol = await farClient.register({
      name: 'Far Volunteer',
      role: 'volunteer',
      email: 'far.vol@example.com',
      password: 'VolPass#2026',
      neighborhood: 'LB Nagar',
    });
    await srv.repo.setVolunteerVerification(farVol.id, true, 'VH-102');
    await farClient.updateVolunteerAvailability({
      isAvailable: true,
      radiusKm: 3,
      neighborhood: 'LB Nagar',
      baseLat: 17.3457,
      baseLng: 78.5522,
    });

    const farAlerts = await farClient.getAllActiveSOS();
    assert.equal(farAlerts.length, 0);
    await assert.rejects(
      () => farClient.acknowledgeSOS(alertId, 15),
      (err: ApiError) => err instanceof ApiError && err.status === 403
    );

    // 3. Verified, on-duty volunteer NEARBY (~1 km away within 5 km radius)
    const nearCtx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = nearCtx.createFetch();
    const nearClient = new StorageService();
    const nearVol = await nearClient.register({
      name: 'Near Volunteer',
      role: 'volunteer',
      email: 'near.vol@example.com',
      password: 'VolPass#2026',
      neighborhood: 'Jubilee Hills',
    });
    await srv.repo.setVolunteerVerification(nearVol.id, true, 'VH-103');
    await nearClient.updateVolunteerAvailability({
      isAvailable: true,
      radiusKm: 5,
      neighborhood: 'Jubilee Hills',
      baseLat: 17.438,
      baseLng: 78.412,
    });

    const visibleBeforeAck = await nearClient.getAllActiveSOS();
    assert.equal(visibleBeforeAck.length, 1);
    const redactedAlert = visibleBeforeAck[0];
    // Before acknowledgment, sensitive senior PII must be stripped/coarsened
    assert.equal(redactedAlert.seniorPhone, '');
    assert.equal(redactedAlert.contactsNotified.length, 0);
    assert.equal(redactedAlert.seniorName, 'Rama L.');
    assert.ok(!(redactedAlert.location.address || '').includes('Road No 45'));

    // Claiming via acknowledge reveals exact location & seniorPhone ONLY to the assigned responder
    const ackedAlert = await nearClient.acknowledgeSOS(alertId, 6, 'Arriving on scooter');
    assert.equal(ackedAlert.status, 'acknowledged');
    assert.equal(ackedAlert.seniorPhone, '+919000111111');
    assert.equal(ackedAlert.seniorName, 'Rama Lakshmi');
    assert.equal(ackedAlert.contactsNotified.length, 0);
    assert.equal(ackedAlert.location.lat, 17.4326);

    // If another nearby verified volunteer polls now, they should NOT see an already-claimed SOS
    globalThis.fetch = unverifiedCtx.createFetch();
    await unverifiedClient.updateVolunteerAvailability({
      isAvailable: true,
      radiusKm: 5,
      neighborhood: 'Jubilee Hills',
      baseLat: 17.435,
      baseLng: 78.409,
    });
    const alertsForOtherVol = await unverifiedClient.getAllActiveSOS();
    assert.equal(alertsForOtherVol.length, 0);
  } finally {
    globalThis.fetch = realFetch;
    await srv.close();
  }
});

test('Volunteer task privacy & state machine: omits seniorPhone until claimed, blocks backward transitions, and increments metrics once', async () => {
  const realFetch = globalThis.fetch;
  const srv = await startTestServer();

  try {
    const seniorCtx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = seniorCtx.createFetch();
    const seniorClient = new StorageService();
    await seniorClient.register({
      name: 'Venkat Rao',
      role: 'senior',
      email: 'venkat@example.com',
      phone: '+91 98888 77777',
      password: 'SeniorPass#2026',
    });

    const createdTask = await seniorClient.createVolunteerTask({
      category: 'groceries',
      title: 'Pick up fresh vegetables',
      description: 'Need tomatoes and spinach from nearby market',
      urgency: 'routine',
      neighborhood: 'Madhapur',
    });

    // Volunteer A checks open task feed -> seniorPhone must be redacted on open tasks
    const volACtx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = volACtx.createFetch();
    const volAClient = new StorageService();
    const volA = await volAClient.register({
      name: 'Volunteer A',
      role: 'volunteer',
      email: 'vola@example.com',
      password: 'VolPass#2026',
    });

    const openTasks = await volAClient.getVolunteerTasks();
    assert.equal(openTasks.length, 1);
    assert.equal(openTasks[0].seniorPhone, '');

    // Cannot jump straight from open -> completed
    await assert.rejects(
      () => volAClient.updateVolunteerTaskStatus(createdTask.id, 'completed'),
      (err: ApiError) => err instanceof ApiError && (err.status === 403 || err.status === 409)
    );

    // Volunteer A accepts task -> now sees seniorPhone
    const accepted = await volAClient.acceptVolunteerTask(createdTask.id);
    assert.equal(accepted.status, 'accepted');
    assert.equal(accepted.seniorPhone, '+919888877777');

    // Another volunteer (Volunteer B) still does NOT see seniorPhone or the claimed task
    const volBCtx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = volBCtx.createFetch();
    const volBClient = new StorageService();
    await volBClient.register({
      name: 'Volunteer B',
      role: 'volunteer',
      email: 'volb@example.com',
      password: 'VolPass#2026',
    });
    const volBFeed = await volBClient.getVolunteerTasks();
    assert.equal(volBFeed.length, 0);

    // Volunteer A moves accepted -> in_progress -> completed
    globalThis.fetch = volACtx.createFetch();
    const inProgress = await volAClient.updateVolunteerTaskStatus(createdTask.id, 'in_progress');
    assert.equal(inProgress.status, 'in_progress');
    assert.equal(inProgress.seniorPhone, '+919888877777');

    const completed = await volAClient.updateVolunteerTaskStatus(
      createdTask.id,
      'completed',
      'Delivered to gate'
    );
    assert.equal(completed.status, 'completed');
    // Phone number is redacted again after completion
    assert.equal(completed.seniorPhone, '');

    // Backward or duplicate transitions from 'completed' must fail with 409 Conflict
    await assert.rejects(
      () => volAClient.updateVolunteerTaskStatus(createdTask.id, 'in_progress'),
      (err: ApiError) => err instanceof ApiError && err.status === 409
    );
    await assert.rejects(
      () => volAClient.updateVolunteerTaskStatus(createdTask.id, 'completed'),
      (err: ApiError) => err instanceof ApiError && err.status === 409
    );

    const refreshedVolA = await volAClient.getCurrentUser();
    assert.equal(refreshedVolA?.id, volA.id);
    assert.equal(refreshedVolA?.volunteerDetails?.completedTasksCount, 1);
    assert.equal(refreshedVolA?.volunteerDetails?.hoursContributed, 1);
  } finally {
    globalThis.fetch = realFetch;
    await srv.close();
  }
});

test('Auth protection: IP rate limiting, non-enumerating failed-login lockout, and automatic + login recovery', async () => {
  const realFetch = globalThis.fetch;
  const srv = await startTestServer({
    authRateLimits: {
      windowMs: 5000,
      maxRegisterPerIp: 3,
      maxLoginPerIp: 50,
      maxFailedAttemptsPerKey: 2,
      maxFailedAttemptsPerIp: 20,
      lockoutDurationMs: 250,
    },
  });

  try {
    // 1. Register 1 legitimate user cleanly (uses 1 of 3 register IP quota)
    const userCtx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = userCtx.createFetch();
    const userClient = new StorageService();
    await userClient.register({
      name: 'Valid User',
      role: 'senior',
      email: 'valid.user@example.com',
      password: 'CorrectPass#2026',
    });

    // 2. Test failed login for BOTH existing account and nonexistent account -> identical 401 then identical 429
    const attackerCtx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = attackerCtx.createFetch();

    const postLogin = (identifier: string, password: string) =>
      realFetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.10' },
        body: JSON.stringify({ identifier, password }),
      });

    const existingFail1 = await postLogin('valid.user@example.com', 'WrongPass1');
    const missingFail1 = await postLogin('no.such.user@example.com', 'WrongPass1');
    assert.equal(existingFail1.status, 401);
    assert.equal(missingFail1.status, 401);
    const existingBody1 = await existingFail1.json();
    const missingBody1 = await missingFail1.json();
    assert.equal(existingBody1.error, missingBody1.error);

    // Second failure hits maxFailedAttemptsPerKey=2 -> next attempt returns identical 429 RATE_LIMITED for both
    await postLogin('valid.user@example.com', 'WrongPass2');
    await postLogin('no.such.user@example.com', 'WrongPass2');

    const existingLocked = await postLogin('valid.user@example.com', 'CorrectPass#2026');
    const missingLocked = await postLogin('no.such.user@example.com', 'AnyPass');
    assert.equal(existingLocked.status, 429);
    assert.equal(missingLocked.status, 429);
    assert.ok(Number(existingLocked.headers.get('Retry-After')) >= 1);
    const existingLockBody = await existingLocked.json();
    const missingLockBody = await missingLocked.json();
    assert.equal(existingLockBody.code, 'RATE_LIMITED');
    assert.equal(missingLockBody.code, 'RATE_LIMITED');

    // Wait for lockoutDurationMs (250ms) to expire -> legitimate user recovers and logs in cleanly
    await new Promise((r) => setTimeout(r, 320));
    const recoveredLogin = await postLogin('valid.user@example.com', 'CorrectPass#2026');
    assert.equal(recoveredLogin.status, 200);

    // 3. Test registration IP rate limit (maxRegisterPerIp = 3 from same X-Forwarded-For)
    const postRegister = (idx: number) =>
      realFetch(`${srv.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.42' },
        body: JSON.stringify({
          name: `Spam User ${idx}`,
          role: 'senior',
          email: `spam${idx}@example.com`,
          password: 'SpamPass#2026',
        }),
      });

    assert.equal((await postRegister(1)).status, 201);
    assert.equal((await postRegister(2)).status, 201);
    assert.equal((await postRegister(3)).status, 201);
    const rateLimitedReg = await postRegister(4);
    assert.equal(rateLimitedReg.status, 429);
    assert.ok(Number(rateLimitedReg.headers.get('Retry-After')) >= 1);
    const regBody = await rateLimitedReg.json();
    assert.equal(regBody.code, 'RATE_LIMITED');
  } finally {
    globalThis.fetch = realFetch;
    await srv.close();
  }
});

test('SOS acknowledgment prevents overwriting existing responder and ping-location rejects closed SOS alerts', async () => {
  const realFetch = globalThis.fetch;
  const srv = await startTestServer();

  try {
    // Register senior + two linked caregivers
    const seniorCtx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = seniorCtx.createFetch();
    const seniorClient = new StorageService();
    await seniorClient.register({
      name: 'Senior Rao',
      role: 'senior',
      email: 'senior.rao@example.com',
      password: 'SeniorPass#2026',
    });
    const inv1 = await seniorClient.generateInviteCode();
    const inv2 = await seniorClient.generateInviteCode();

    const cg1Ctx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = cg1Ctx.createFetch();
    const cg1Client = new StorageService();
    const cg1 = await cg1Client.register({
      name: 'Caregiver One',
      role: 'caregiver',
      email: 'cg1@example.com',
      password: 'CarePass#2026',
    });
    await cg1Client.redeemInviteCode(inv1.code, 'Daughter');

    const cg2Ctx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = cg2Ctx.createFetch();
    const cg2Client = new StorageService();
    await cg2Client.register({
      name: 'Caregiver Two',
      role: 'caregiver',
      email: 'cg2@example.com',
      password: 'CarePass#2026',
    });
    await cg2Client.redeemInviteCode(inv2.code, 'Son');

    // Senior triggers SOS
    globalThis.fetch = seniorCtx.createFetch();
    const sosRes = await seniorClient.triggerSOS({
      location: {
        lat: 17.42,
        lng: 78.44,
        address: 'Banjara Hills, Hyderabad',
      },
    });
    const alertId = sosRes.alert.id;

    // Caregiver 1 acknowledges first
    globalThis.fetch = cg1Ctx.createFetch();
    const acked = await cg1Client.acknowledgeSOS(alertId, 7, 'Heading home now');
    assert.equal(acked.caregiverAcknowledgment?.caregiverId, cg1.id);

    // Caregiver 2 tries to acknowledge -> must fail with 409 Conflict and NOT overwrite cg1
    globalThis.fetch = cg2Ctx.createFetch();
    await assert.rejects(
      () => cg2Client.acknowledgeSOS(alertId, 4, 'Overwrite attempt'),
      (err: ApiError) => err instanceof ApiError && err.status === 409
    );

    const currentActive = await cg2Client.getActiveSOS(sosRes.alert.seniorId);
    assert.equal(currentActive?.caregiverAcknowledgment?.caregiverId, cg1.id);
    assert.equal(currentActive?.caregiverAcknowledgment?.message, 'Heading home now');

    // Ping location succeeds while alert is active, then fails with 409 after cancel
    globalThis.fetch = seniorCtx.createFetch();
    const activePing = await realFetch(`${srv.baseUrl}/api/sos/ping-location`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': seniorCtx.cookies.get('careconnect_csrf') || '',
        cookie: Array.from(seniorCtx.cookies.entries())
          .map(([k, v]) => `${k}=${v}`)
          .join('; '),
      },
      body: JSON.stringify({ alertId, lat: 17.421, lng: 78.441 }),
    });
    assert.equal(activePing.status, 200);

    await seniorClient.cancelSOS(alertId, 'False alarm');
    const closedPing = await realFetch(`${srv.baseUrl}/api/sos/ping-location`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': seniorCtx.cookies.get('careconnect_csrf') || '',
        cookie: Array.from(seniorCtx.cookies.entries())
          .map(([k, v]) => `${k}=${v}`)
          .join('; '),
      },
      body: JSON.stringify({ alertId, lat: 17.422, lng: 78.442 }),
    });
    assert.equal(closedPing.status, 409);
  } finally {
    globalThis.fetch = realFetch;
    await srv.close();
  }
});

test('Family feed reactions persist through backend APIs, toggle idempotently, and enforce ownership', async () => {
  const realFetch = globalThis.fetch;
  const srv = await startTestServer();

  try {
    const seniorCtx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = seniorCtx.createFetch();
    const seniorClient = new StorageService();
    const senior = await seniorClient.register({
      name: 'Lakshmi Devi',
      role: 'senior',
      email: 'lakshmi@example.com',
      password: 'SeniorPass#2026',
    });

    const post = await seniorClient.addFamilyPost({
      message: 'Had morning walk in the park today!',
    });
    assert.deepEqual(post.reactions, []);

    const reacted = await seniorClient.reactToFamilyPost(post.id, '❤️');
    assert.equal((reacted.reactions || []).length, 1);
    assert.ok((reacted.reactions || []).includes(`❤️:${senior.id}`));

    // Verify persisted across subsequent fetch
    const fetchedPosts = await seniorClient.getFamilyPosts();
    assert.equal((fetchedPosts[0].reactions || []).length, 1);
    assert.ok((fetchedPosts[0].reactions || []).includes(`❤️:${senior.id}`));

    // Unrelated caregiver cannot react to unlinked senior's post
    const intruderCtx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = intruderCtx.createFetch();
    const intruderClient = new StorageService();
    await intruderClient.register({
      name: 'Unlinked Caregiver',
      role: 'caregiver',
      email: 'intruder.cg@example.com',
      password: 'CarePass#2026',
    });
    await assert.rejects(
      () => intruderClient.reactToFamilyPost(post.id, '❤️'),
      (err: ApiError) => err instanceof ApiError && err.status === 403
    );

    // Second reaction by same user toggles off cleanly
    globalThis.fetch = seniorCtx.createFetch();
    const toggledOff = await seniorClient.reactToFamilyPost(post.id, '❤️');
    assert.deepEqual(toggledOff.reactions, []);
  } finally {
    globalThis.fetch = realFetch;
    await srv.close();
  }
});

test('CareMitra forwards normalized multi-turn conversation history to Gemini API', async () => {
  const realFetch = globalThis.fetch;
  const capturedCalls: Array<{ model: string; contents: any; config?: any }> = [];

  const mockAiClient: AiGenerativeClient = {
    models: {
      generateContent: async (params) => {
        capturedCalls.push(params);
        return { text: 'Yes, please take Amlodipine after breakfast as scheduled.' };
      },
    },
  };

  const srv = await startTestServer({ aiClient: mockAiClient });

  try {
    const seniorCtx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = seniorCtx.createFetch();
    const seniorClient = new StorageService();
    await seniorClient.register({
      name: 'Gopal Krishna',
      role: 'senior',
      email: 'gopal@example.com',
      password: 'SeniorPass#2026',
    });

    const reply = await seniorClient.askAIAssistant(
      undefined,
      'Should I take it with food?',
      'en',
      [
        { sender: 'assistant', text: 'Namaste! How can I help today?' }, // leading model greeting stripped
        { sender: 'user', text: 'What is my morning medicine?' },
        { sender: 'assistant', text: 'You have Amlodipine 5mg at 08:00.' },
      ]
    );

    assert.equal(reply, 'Yes, please take Amlodipine after breakfast as scheduled.');
    assert.equal(capturedCalls.length, 1);
    const contents = capturedCalls[0].contents;
    assert.ok(Array.isArray(contents));
    assert.deepEqual(contents, [
      { role: 'user', parts: [{ text: 'What is my morning medicine?' }] },
      { role: 'model', parts: [{ text: 'You have Amlodipine 5mg at 08:00.' }] },
      { role: 'user', parts: [{ text: 'Should I take it with food?' }] },
    ]);
    assert.ok(capturedCalls[0].config?.systemInstruction?.includes('Gopal Krishna'));
  } finally {
    globalThis.fetch = realFetch;
    await srv.close();
  }
});

test('calculateDailyAdherence excludes logs for inactive/deleted medicines and clamps percentage at 100%', () => {
  const today = '2026-12-04';
  const medicines: Medicine[] = [
    {
      id: 'med-active',
      seniorId: 'sen-1',
      name: 'Metformin',
      dosage: '500mg',
      scheduleTimes: ['08:00', '20:00'],
      mealTiming: 'after',
      instructions: '',
      purpose: '',
      color: 'white',
      shape: 'tablet',
      inventoryRemaining: 10,
      refillThreshold: 5,
      isActive: true,
    },
    {
      id: 'med-deleted',
      seniorId: 'sen-1',
      name: 'Old Pill',
      dosage: '10mg',
      scheduleTimes: ['09:00'],
      mealTiming: 'any',
      instructions: '',
      purpose: '',
      color: 'blue',
      shape: 'tablet',
      inventoryRemaining: 0,
      refillThreshold: 2,
      isActive: false,
    },
  ];

  const logs: MedicationLog[] = [
    {
      id: 'log-1',
      seniorId: 'sen-1',
      medicineId: 'med-active',
      medicineName: 'Metformin',
      dosage: '500mg',
      scheduledTime: '08:00',
      localDate: today,
      status: 'taken',
      recordedAt: new Date().toISOString(),
    },
    {
      id: 'log-orphan',
      seniorId: 'sen-1',
      medicineId: 'med-deleted',
      medicineName: 'Old Pill',
      dosage: '10mg',
      scheduledTime: '09:00',
      localDate: today,
      status: 'taken',
      recordedAt: new Date().toISOString(),
    },
    {
      id: 'log-extra',
      seniorId: 'sen-1',
      medicineId: 'med-nonexistent',
      medicineName: 'Removed',
      dosage: '5mg',
      scheduledTime: '12:00',
      localDate: today,
      status: 'taken',
      recordedAt: new Date().toISOString(),
    },
  ];

  const summary = calculateDailyAdherence(medicines, logs, today);
  assert.equal(summary.totalDosesToday, 2);
  assert.equal(summary.takenToday, 1);
  assert.equal(summary.percentage, 50);

  // Even if duplicate active logs exist, never exceed 100%
  const overLogs: MedicationLog[] = [
    ...logs,
    {
      id: 'log-2',
      seniorId: 'sen-1',
      medicineId: 'med-active',
      medicineName: 'Metformin',
      dosage: '500mg',
      scheduledTime: '20:00',
      localDate: today,
      status: 'taken',
      recordedAt: new Date().toISOString(),
    },
    {
      id: 'log-3',
      seniorId: 'sen-1',
      medicineId: 'med-active',
      medicineName: 'Metformin',
      dosage: '500mg',
      scheduledTime: '21:00',
      localDate: today,
      status: 'taken',
      recordedAt: new Date().toISOString(),
    },
  ];
  const clamped = calculateDailyAdherence(medicines, overLogs, today);
  assert.equal(clamped.takenToday, 2);
  assert.equal(clamped.percentage, 100);
});

test('Security hardening: omits X-Powered-By header and resists X-Forwarded-For rate-limit spoofing', async () => {
  const realFetch = globalThis.fetch;
  const srv = await startTestServer({
    authRateLimits: {
      windowMs: 5000,
      maxRegisterPerIp: 20,
      maxLoginPerIp: 2,
      maxFailedAttemptsPerKey: 50,
      maxFailedAttemptsPerIp: 50,
      lockoutDurationMs: 250,
    },
  });

  try {
    const probe = await realFetch(`${srv.baseUrl}/api/auth/csrf`);
    assert.equal(probe.headers.get('x-powered-by'), null);

    // Attacker varies leftmost forged IP while real upstream hop remains 198.51.100.77
    const attempt = (spoofPrefix: string) =>
      realFetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': `${spoofPrefix}, 198.51.100.77`,
        },
        body: JSON.stringify({ identifier: 'nobody@example.com', password: 'WrongPassword1' }),
      });

    assert.equal((await attempt('10.0.0.1')).status, 401);
    assert.equal((await attempt('10.0.0.2')).status, 401);
    const blocked = await attempt('10.0.0.3');
    assert.equal(blocked.status, 429);
  } finally {
    globalThis.fetch = realFetch;
    await srv.close();
  }
});

test('Concurrency safety: simultaneous invite redemption allows only one winner and concurrent taken dose logs decrement stock once', async () => {
  const realFetch = globalThis.fetch;
  const srv = await startTestServer();

  try {
    const seniorCtx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = seniorCtx.createFetch();
    const seniorClient = new StorageService();
    const senior = await seniorClient.register({
      name: 'Concurrency Senior',
      role: 'senior',
      email: 'concurrency.sen@example.com',
      password: 'SeniorPass#2026',
    });

    const invite = await seniorClient.generateInviteCode();

    const cg1Ctx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = cg1Ctx.createFetch();
    const cg1Client = new StorageService();
    await cg1Client.register({
      name: 'Race CG 1',
      role: 'caregiver',
      email: 'race.cg1@example.com',
      password: 'CarePass#2026',
    });

    const cg2Ctx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = cg2Ctx.createFetch();
    const cg2Client = new StorageService();
    await cg2Client.register({
      name: 'Race CG 2',
      role: 'caregiver',
      email: 'race.cg2@example.com',
      password: 'CarePass#2026',
    });

    // Redeem same invite concurrently across two sessions
    const r1Promise = (() => {
      return (async () => {
        const res = await realFetch(`${srv.baseUrl}/api/care-links/redeem-code`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': cg1Ctx.cookies.get('careconnect_csrf') || '',
            cookie: Array.from(cg1Ctx.cookies.entries())
              .map(([k, v]) => `${k}=${v}`)
              .join('; '),
          },
          body: JSON.stringify({ code: invite.code, relationship: 'Daughter' }),
        });
        return res.status;
      })();
    })();

    const r2Promise = (() => {
      return (async () => {
        const res = await realFetch(`${srv.baseUrl}/api/care-links/redeem-code`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': cg2Ctx.cookies.get('careconnect_csrf') || '',
            cookie: Array.from(cg2Ctx.cookies.entries())
              .map(([k, v]) => `${k}=${v}`)
              .join('; '),
          },
          body: JSON.stringify({ code: invite.code, relationship: 'Son' }),
        });
        return res.status;
      })();
    })();

    const redeemStatuses = (await Promise.all([r1Promise, r2Promise])).sort();
    assert.deepEqual(redeemStatuses, [200, 409]);

    // Add medicine with 10 tablets and log same scheduled dose concurrently -> stock becomes 9 (not 8)
    globalThis.fetch = seniorCtx.createFetch();
    const med = await seniorClient.addMedicine({
      name: 'Metformin',
      dosage: '500mg',
      scheduleTimes: ['08:00'],
      mealTiming: 'after',
      inventoryRemaining: 10,
      refillThreshold: 3,
    });

    await Promise.all([
      seniorClient.logMedication({
        seniorId: senior.id,
        medicineId: med.id,
        scheduledTime: '08:00',
        status: 'taken',
      }),
      seniorClient.logMedication({
        seniorId: senior.id,
        medicineId: med.id,
        scheduledTime: '08:00',
        status: 'taken',
      }),
    ]);

    const medsAfter = await seniorClient.getMedicines(senior.id);
    assert.equal(medsAfter[0].inventoryRemaining, 9);
  } finally {
    globalThis.fetch = realFetch;
    await srv.close();
  }
});
