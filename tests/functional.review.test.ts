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
    sessionSecret: 'phase3-functional-review-secret-32-chars-min',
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

async function startReviewServer() {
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

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    repo,
    close: async () => {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

test('Review 1-3: Caregiver & Volunteer registration/login, refresh session persistence, tampered cookie rejection & logout', async () => {
  const realFetch = globalThis.fetch;
  const srv = await startReviewServer();

  try {
    const caregiverBrowser = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = caregiverBrowser.createFetch();

    // Register caregiver via email + password
    const cgClient1 = new StorageService();
    const cgUser = await cgClient1.register({
      name: 'Priya Caregiver',
      role: 'caregiver',
      email: 'Priya.Care@Example.COM',
      phone: '+91 98480 12345',
      password: 'CaregiverPass#2026',
      language: 'en',
    });
    assert.equal(cgUser.role, 'caregiver');
    assert.equal(cgUser.email, 'priya.care@example.com');
    assert.ok(caregiverBrowser.cookies.has('careconnect_session'));
    assert.ok(caregiverBrowser.cookies.has('careconnect_csrf'));

    // Simulate browser refresh: brand-new StorageService instance (empty in-memory CSRF/user)
    const cgAfterRefresh = new StorageService();
    const restoredUser = await cgAfterRefresh.getCurrentUser();
    assert.ok(restoredUser);
    assert.equal(restoredUser.id, cgUser.id);
    assert.equal(restoredUser.role, 'caregiver');

    // Mutation right after refresh auto-acquires CSRF token and succeeds
    const updatedProfile = await cgAfterRefresh.updateUserProfile({ language: 'hi' });
    assert.equal(updatedProfile.language, 'hi');

    // Tampered session cookie is rejected with 401
    const savedSession = caregiverBrowser.cookies.get('careconnect_session')!;
    caregiverBrowser.cookies.set('careconnect_session', `${savedSession}tampered`);
    assert.equal(await new StorageService().getCurrentUser(), null);
    caregiverBrowser.cookies.set('careconnect_session', savedSession);

    // Logout clears cookies and revokes session server-side
    await cgAfterRefresh.logout();
    assert.equal(caregiverBrowser.cookies.has('careconnect_session'), false);
    assert.equal(await new StorageService().getCurrentUser(), null);

    // Re-login with normalized phone number succeeds
    const cgRelogin = new StorageService();
    const loggedInCg = await cgRelogin.login('91 98480 12345'.replace(/^91/, '+91'), 'CaregiverPass#2026');
    assert.equal(loggedInCg.id, cgUser.id);

    // Volunteer registration & login
    const volBrowser = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = volBrowser.createFetch();
    const volClient = new StorageService();
    const volUser = await volClient.register({
      name: 'Karthik Volunteer',
      role: 'volunteer',
      email: 'karthik.vol@example.com',
      phone: '+919848077889',
      password: 'VolunteerPass#2026',
      language: 'en',
      neighborhood: 'Jubilee Hills',
    });
    assert.equal(volUser.role, 'volunteer');
    assert.equal(volUser.volunteerDetails?.neighborhood, 'Jubilee Hills');

    await volClient.logout();
    const volRelogin = await new StorageService().login('KARTHIK.VOL@EXAMPLE.COM', 'VolunteerPass#2026');
    assert.equal(volRelogin.id, volUser.id);
  } finally {
    globalThis.fetch = realFetch;
    await srv.close();
  }
});

test('Review 4-6: Multi-senior care-link switching, revocation isolation, medicine updates, deletion & single stock decrement', async () => {
  const realFetch = globalThis.fetch;
  const srv = await startReviewServer();

  try {
    const seniorABrowser = new BrowserSessionContext(srv.baseUrl, realFetch);
    const seniorBBrowser = new BrowserSessionContext(srv.baseUrl, realFetch);
    const caregiverBrowser = new BrowserSessionContext(srv.baseUrl, realFetch);

    // Register Senior A, Senior B, Caregiver
    globalThis.fetch = seniorABrowser.createFetch();
    const seniorAClient = new StorageService();
    const seniorA = await seniorAClient.register({
      name: 'Senior Alpha',
      role: 'senior',
      email: 'alpha@example.com',
      password: 'Password#1234',
      language: 'te',
    });
    const invA = await seniorAClient.generateInviteCode();

    globalThis.fetch = seniorBBrowser.createFetch();
    const seniorBClient = new StorageService();
    const seniorB = await seniorBClient.register({
      name: 'Senior Beta',
      role: 'senior',
      email: 'beta@example.com',
      password: 'Password#1234',
      language: 'en',
    });
    const invB = await seniorBClient.generateInviteCode();

    // Caregiver redeems both invite codes
    globalThis.fetch = caregiverBrowser.createFetch();
    const cgClient = new StorageService();
    await cgClient.register({
      name: 'Family Caregiver',
      role: 'caregiver',
      email: 'family@example.com',
      password: 'Password#1234',
      language: 'en',
    });

    const linkA = await cgClient.redeemInviteCode(invA.code, 'Daughter');
    const linkB = await cgClient.redeemInviteCode(invB.code, 'Son');
    const links = await cgClient.getCareLinks();
    assert.equal(links.length, 2);

    // Multi-senior guardrail: caregiver linked to >1 senior must specify seniorId
    await assert.rejects(
      () => cgClient.getMedicines(),
      (err: unknown) => err instanceof ApiError && err.status === 403
    );

    // Add medicine for Senior A (stock 4, refillThreshold 3) & refill update
    const medA = await cgClient.addMedicine({
      seniorId: seniorA.id,
      name: 'Telma 40',
      dosage: '40mg',
      scheduleTimes: ['08:00', '20:00'],
      mealTiming: 'after',
      inventoryRemaining: 4,
      refillThreshold: 3,
    });
    const medB = await cgClient.addMedicine({
      seniorId: seniorB.id,
      name: 'Metformin 500',
      dosage: '500mg',
      scheduleTimes: ['09:00'],
      mealTiming: 'after',
      inventoryRemaining: 20,
      refillThreshold: 5,
    });

    // Senior A logs 'taken' -> inventory decrements from 4 to 3 (triggers low_stock notification!)
    globalThis.fetch = seniorABrowser.createFetch();
    await seniorAClient.logMedication({
      seniorId: seniorA.id,
      medicineId: medA.id,
      scheduledTime: '08:00',
      localDate: '2026-12-04',
      status: 'taken',
    });

    // Re-logging same dose as 'taken' must NOT decrement stock a second time
    await seniorAClient.logMedication({
      seniorId: seniorA.id,
      medicineId: medA.id,
      scheduledTime: '08:00',
      localDate: '2026-12-04',
      status: 'taken',
    });

    // Logging evening dose as 'skipped' triggers missed_dose notification for caregiver
    await seniorAClient.logMedication({
      seniorId: seniorA.id,
      medicineId: medA.id,
      scheduledTime: '20:00',
      localDate: '2026-12-04',
      status: 'skipped',
    });

    const seniorAMedsAfterLog = await seniorAClient.getMedicines(seniorA.id);
    assert.equal(seniorAMedsAfterLog[0].inventoryRemaining, 3);

    // Caregiver verifies low_stock & missed_dose notifications, refills +15 stock, and deletes medB
    globalThis.fetch = caregiverBrowser.createFetch();
    const cgNotifs = await cgClient.getNotifications();
    assert.ok(cgNotifs.some((n) => n.type === 'low_stock'));
    assert.ok(cgNotifs.some((n) => n.type === 'missed_dose'));

    const refilled = await cgClient.updateMedicine(medA.id, { inventoryRemaining: 18 });
    assert.equal(refilled.inventoryRemaining, 18);

    await cgClient.deleteMedicine(medB.id);
    const medsBAfterDelete = await cgClient.getMedicines(seniorB.id);
    assert.equal(medsBAfterDelete.length, 0);

    // Senior B cannot revoke Senior A's care link
    globalThis.fetch = seniorBBrowser.createFetch();
    await assert.rejects(
      () => seniorBClient.revokeCareLink(linkA.id),
      (err: unknown) => err instanceof ApiError && err.status === 404
    );

    // Senior A revokes linkA -> Caregiver immediately loses access to Senior A (403)
    globalThis.fetch = seniorABrowser.createFetch();
    await seniorAClient.revokeCareLink(linkA.id);

    globalThis.fetch = caregiverBrowser.createFetch();
    await assert.rejects(
      () => cgClient.getMedicines(seniorA.id),
      (err: unknown) => err instanceof ApiError && err.status === 403
    );

    // Caregiver still retains access to Senior B
    const remainingLinks = await cgClient.getCareLinks();
    assert.equal(remainingLinks.length, 1);
    assert.equal(remainingLinks[0].id, linkB.id);
  } finally {
    globalThis.fetch = realFetch;
    await srv.close();
  }
});

test('Review 7-8: Check-in unwell notifications, Family Feed validation/isolation, Emergency Contacts CRUD & SOS ack/cancel', async () => {
  const realFetch = globalThis.fetch;
  const srv = await startReviewServer();

  try {
    const seniorBrowser = new BrowserSessionContext(srv.baseUrl, realFetch);
    const caregiverBrowser = new BrowserSessionContext(srv.baseUrl, realFetch);
    const intruderBrowser = new BrowserSessionContext(srv.baseUrl, realFetch);

    globalThis.fetch = seniorBrowser.createFetch();
    const seniorClient = new StorageService();
    const senior = await seniorClient.register({
      name: 'Rama Senior',
      role: 'senior',
      email: 'rama@example.com',
      phone: '+919876500001',
      password: 'Password#1234',
      language: 'te',
    });
    const invite = await seniorClient.generateInviteCode();

    globalThis.fetch = caregiverBrowser.createFetch();
    const cgClient = new StorageService();
    await cgClient.register({
      name: 'Sita Caregiver',
      role: 'caregiver',
      email: 'sita@example.com',
      phone: '+919876500002',
      password: 'Password#1234',
      language: 'en',
    });
    await cgClient.redeemInviteCode(invite.code, 'Daughter');

    globalThis.fetch = intruderBrowser.createFetch();
    const intruderClient = new StorageService();
    await intruderClient.register({
      name: 'Intruder Caregiver',
      role: 'caregiver',
      email: 'intruder@example.com',
      password: 'Password#1234',
      language: 'en',
    });

    // Senior records unwell check-in -> caregiver receives persisted check_in notification
    globalThis.fetch = seniorBrowser.createFetch();
    const unwellCheckIn = await seniorClient.recordCheckIn(senior.id, 'unwell', 'Mild dizziness');
    assert.equal(unwellCheckIn.caregiverAlerted, true);

    // Emergency Contacts CRUD
    const ec1 = await seniorClient.addEmergencyContact({
      seniorId: senior.id,
      name: 'Sita Contact',
      relationship: 'Daughter',
      phone: '+919876500002',
      isPrimary: true,
      notifyViaSms: true,
    });
    const contactsList = await seniorClient.getEmergencyContacts(senior.id);
    assert.equal(contactsList.length, 1);

    // Intruder cannot read/delete Senior's contacts or post to Senior's family feed
    globalThis.fetch = intruderBrowser.createFetch();
    await assert.rejects(
      () => intruderClient.getEmergencyContacts(senior.id),
      (err: unknown) => err instanceof ApiError && err.status === 403
    );
    await assert.rejects(
      () => intruderClient.addFamilyPost({ seniorId: senior.id, message: 'Unauthorized post' }),
      (err: unknown) => err instanceof ApiError && err.status === 403
    );

    // Linked Caregiver posts valid family greeting, rejects unsafe javascript: imageUrl
    globalThis.fetch = caregiverBrowser.createFetch();
    await assert.rejects(
      () =>
        cgClient.addFamilyPost({
          seniorId: senior.id,
          message: 'Bad URL test',
          imageUrl: 'javascript:alert(1)',
        }),
      (err: unknown) => err instanceof ApiError && err.status === 400
    );

    const validPost = await cgClient.addFamilyPost({
      seniorId: senior.id,
      message: 'Visiting you this Sunday!',
      imageUrl: 'https://example.com/family.jpg',
    });
    assert.equal(validPost.authorName, 'Sita Caregiver');

    const cgNotifications = await cgClient.getNotifications();
    const checkInNotif = cgNotifications.find((n) => n.type === 'check_in');
    assert.ok(checkInNotif);

    // Single notification read works for owner, and fails with 404 for another user
    globalThis.fetch = intruderBrowser.createFetch();
    await assert.rejects(
      () => intruderClient.markNotificationRead(checkInNotif.id),
      (err: unknown) => err instanceof ApiError && err.status === 404
    );

    globalThis.fetch = caregiverBrowser.createFetch();
    await cgClient.markNotificationRead(checkInNotif.id);
    const updatedNotifs = await cgClient.getNotifications();
    assert.equal(updatedNotifs.find((n) => n.id === checkInNotif.id)?.isRead, true);

    // Senior verifies family post, triggers SOS, Caregiver acknowledges, then Senior cancels & deletes contact
    globalThis.fetch = seniorBrowser.createFetch();
    const feedOnSenior = await seniorClient.getFamilyPosts(senior.id);
    assert.equal(feedOnSenior.length, 1);

    const sosTrigger = await seniorClient.triggerSOS({
      seniorId: senior.id,
      location: { lat: 17.42, lng: 78.44, address: 'Banjara Hills' },
      batteryLevel: 64,
    });
    assert.equal(sosTrigger.alert.status, 'delivered');

    globalThis.fetch = intruderBrowser.createFetch();
    await assert.rejects(
      () => intruderClient.acknowledgeSOS(sosTrigger.alert.id, 10),
      (err: unknown) => err instanceof ApiError && err.status === 403
    );

    globalThis.fetch = caregiverBrowser.createFetch();
    const acked = await cgClient.acknowledgeSOS(sosTrigger.alert.id, 7, 'Heading right over');
    assert.equal(acked.status, 'acknowledged');
    assert.equal(acked.caregiverAcknowledgment?.etaMinutes, 7);

    // Senior sees acknowledgment notification + cancels SOS + views SOS history + deletes contact
    globalThis.fetch = seniorBrowser.createFetch();
    const seniorNotifs = await seniorClient.getNotifications();
    assert.ok(seniorNotifs.some((n) => n.type === 'sos'));

    const cancelled = await seniorClient.cancelSOS(sosTrigger.alert.id, 'Safe now');
    assert.equal(cancelled.status, 'cancelled');
    assert.equal(await seniorClient.getActiveSOS(senior.id), null);

    const history = await seniorClient.getSOSHistory(senior.id);
    assert.equal(history.length, 1);
    assert.equal(history[0].status, 'cancelled');

    await seniorClient.deleteEmergencyContact(ec1.id, senior.id);
    assert.equal((await seniorClient.getEmergencyContacts(senior.id)).length, 0);
  } finally {
    globalThis.fetch = realFetch;
    await srv.close();
  }
});

test('Review 9-10: Volunteer availability, task claiming conflicts, completion metrics, and RBAC isolation', async () => {
  const realFetch = globalThis.fetch;
  const srv = await startReviewServer();

  try {
    const seniorBrowser = new BrowserSessionContext(srv.baseUrl, realFetch);
    const volABrowser = new BrowserSessionContext(srv.baseUrl, realFetch);
    const volBBrowser = new BrowserSessionContext(srv.baseUrl, realFetch);

    globalThis.fetch = seniorBrowser.createFetch();
    const seniorClient = new StorageService();
    const senior = await seniorClient.register({
      name: 'Help Senior',
      role: 'senior',
      email: 'helpsenior@example.com',
      phone: '+919876511111',
      password: 'Password#1234',
      language: 'en',
    });

    // Senior cannot call volunteer SOS feed
    await assert.rejects(
      () => seniorClient.getAllActiveSOS(),
      (err: unknown) => err instanceof ApiError && err.status === 403
    );

    const task = await seniorClient.createVolunteerTask({
      seniorId: senior.id,
      category: 'groceries',
      title: 'Pick up milk and fruit',
      description: '2L toned milk and bananas',
      urgency: 'soon',
      preferredTime: '5:00 PM',
    });

    globalThis.fetch = volABrowser.createFetch();
    const volAClient = new StorageService();
    const volA = await volAClient.register({
      name: 'Volunteer A',
      role: 'volunteer',
      email: 'vola@example.com',
      password: 'Password#1234',
      language: 'en',
      neighborhood: 'Madhapur',
    });

    const updatedVol = await volAClient.updateVolunteerAvailability({
      isAvailable: true,
      radiusKm: 10,
      neighborhood: 'Kondapur',
    });
    assert.equal(updatedVol.volunteerDetails?.radiusKm, 10);
    assert.equal(updatedVol.volunteerDetails?.neighborhood, 'Kondapur');

    globalThis.fetch = volBBrowser.createFetch();
    const volBClient = new StorageService();
    await volBClient.register({
      name: 'Volunteer B',
      role: 'volunteer',
      email: 'volb@example.com',
      password: 'Password#1234',
      language: 'en',
    });

    // Volunteer A claims task
    globalThis.fetch = volABrowser.createFetch();
    const accepted = await volAClient.acceptVolunteerTask(task.id);
    assert.equal(accepted.status, 'accepted');
    assert.equal(accepted.volunteerId, volA.id);

    // Volunteer B cannot claim an already-accepted task (409) or see/modify Volunteer A's task
    globalThis.fetch = volBBrowser.createFetch();
    await assert.rejects(
      () => volBClient.acceptVolunteerTask(task.id),
      (err: unknown) => err instanceof ApiError && err.status === 409
    );
    await assert.rejects(
      () => volBClient.updateVolunteerTaskStatus(task.id, 'in_progress'),
      (err: unknown) => err instanceof ApiError && err.status === 403
    );
    const volBTasks = await volBClient.getVolunteerTasks();
    assert.equal(volBTasks.length, 0);

    // Volunteer A cannot cancel a task (only senior/caregiver can cancel)
    globalThis.fetch = volABrowser.createFetch();
    await assert.rejects(
      () => volAClient.updateVolunteerTaskStatus(task.id, 'cancelled'),
      (err: unknown) => err instanceof ApiError && err.status === 403
    );

    // Volunteer A progresses task -> in_progress -> completed, incrementing metrics
    const inProgress = await volAClient.updateVolunteerTaskStatus(task.id, 'in_progress');
    assert.equal(inProgress.status, 'in_progress');

    const completed = await volAClient.updateVolunteerTaskStatus(
      task.id,
      'completed',
      'Delivered at front door'
    );
    assert.equal(completed.status, 'completed');
    assert.equal(completed.completionNotes, 'Delivered at front door');

    const refreshedVolA = await volAClient.getCurrentUser();
    assert.equal(refreshedVolA?.volunteerDetails?.completedTasksCount, 1);
    assert.equal(refreshedVolA?.volunteerDetails?.hoursContributed, 1);

    // Senior received volunteer acceptance notification
    globalThis.fetch = seniorBrowser.createFetch();
    const seniorNotifs = await seniorClient.getNotifications();
    assert.ok(seniorNotifs.some((n) => n.type === 'volunteer'));
  } finally {
    globalThis.fetch = realFetch;
    await srv.close();
  }
});
