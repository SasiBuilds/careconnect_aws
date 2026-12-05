import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { AiGenerativeClient, createApp } from '../server/app';
import { ServerConfig } from '../server/config';
import { LocalDevMockNotificationProvider } from '../server/services/notificationProvider';
import { ApiError, StorageService } from '../src/services/storageService';
import {
  getCareMitraLocalizedCopy,
  getCareMitraQuickPrompts,
  getCareMitraWelcomeText,
  getLocalizedCareMitraFallback,
  mapSpeechRecognitionError,
} from '../src/utils/careMitraHelpers';
import {
  cleanSpeechText,
  decodeBase64AudioToBytes,
  getBcp47LanguageTag,
  matchesTargetScript,
  resetSpeechUtilsForTest,
  selectBestBrowserVoice,
  speakText,
  stopSpeaking,
} from '../src/utils/speechUtils';
import { InMemoryCareRepository } from './inMemoryCareRepository';

function createTestConfig(overrides?: Partial<ServerConfig>): ServerConfig {
  return {
    nodeEnv: 'test',
    isProduction: false,
    port: 0,
    sessionSecret: 'caremitra-execution5-test-secret-minimum-32-chars',
    sessionTtlHours: 24,
    cookieSecure: false,
    corsOrigin: undefined,
    geminiApiKey: undefined,
    geminiModel: 'gemini-4-hydrogen',
    aiTtsModel: 'gemini-3.8-flash-lite-tts',
    aiRequestTimeoutMs: 5000,
    smsProvider: 'mock',
    awsRegion: 'ap-southeast-1',
    awsSnsEnabled: false,
    rateLimitStore: 'memory',
    ...overrides,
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

async function startAiServer(opts?: {
  aiClient?: AiGenerativeClient | null;
  ttsAiClient?: AiGenerativeClient | null;
  aiTimeoutMs?: number;
  aiMaxRetries?: number;
  aiRetryBackoffMs?: number;
  configOverrides?: Partial<ServerConfig>;
}) {
  const repo = new InMemoryCareRepository();
  const app = createApp({
    repo,
    checkDb: async () => ({ status: 'connected', latencyMs: 1 }),
    notificationProvider: new LocalDevMockNotificationProvider(),
    config: createTestConfig(opts?.configOverrides),
    aiClient: opts?.aiClient,
    ttsAiClient: opts?.ttsAiClient,
    aiTimeoutMs: opts?.aiTimeoutMs,
    aiMaxRetries: opts?.aiMaxRetries,
    aiRetryBackoffMs: opts?.aiRetryBackoffMs,
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    repo,
    close: async () => {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

test('CareMitra supports English, Telugu Unicode script, and Hindi Devanagari script with full helper localization', async () => {
  const realFetch = globalThis.fetch;
  const capturedCalls: Array<{ model: string; contents: any; config?: any }> = [];

  const mockAi: AiGenerativeClient = {
    models: {
      generateContent: async (params) => {
        capturedCalls.push(params);
        const sys = String(params.config?.systemInstruction || '');
        if (sys.includes('Preferred communication language: Telugu')) {
          return { text: 'నమస్కారం! మీరు ఉదయం 08:00 గంటలకు Telma 40mg భోజనం తర్వాత వేసుకోవాలి.' };
        }
        if (sys.includes('Preferred communication language: Hindi')) {
          return { text: 'नमस्ते! आपको सुबह 08:00 बजे भोजन के बाद Telma 40mg लेनी है।' };
        }
        return { text: 'Please take Telma 40mg at 08:00 after breakfast.' };
      },
    },
  };

  const srv = await startAiServer({ aiClient: mockAi });

  try {
    const seniorCtx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = seniorCtx.createFetch();
    const client = new StorageService();
    const senior = await client.register({
      name: 'Satyavati Devi',
      role: 'senior',
      email: 'satyavati@example.com',
      password: 'StrongPassword#2026',
    });

    await client.addMedicine({
      seniorId: senior.id,
      name: 'Telma 40mg',
      dosage: '1 tablet',
      scheduleTimes: ['08:00'],
      mealTiming: 'after',
      inventoryRemaining: 10,
      refillThreshold: 3,
    });

    const enReply = await client.askAIAssistant(senior.id, 'Morning medicine?', 'en');
    const teReply = await client.askAIAssistant(senior.id, 'ఉదయం మందు ఏమిటి?', 'te');
    const hiReply = await client.askAIAssistant(senior.id, 'सुबह की दवा कौन सी है?', 'hi');

    assert.match(enReply, /Telma 40mg/);
    assert.ok(/[\u0C00-\u0C7F]/.test(teReply), 'Telugu reply must use Unicode Telugu script');
    assert.ok(/[\u0900-\u097F]/.test(hiReply), 'Hindi reply must use Unicode Devanagari script');
    assert.equal(capturedCalls.length, 3);
    assert.ok(capturedCalls[1].config?.systemInstruction?.includes('తెలుగు లిపి'));
    assert.ok(capturedCalls[2].config?.systemInstruction?.includes('देवनागरी लिपि'));
    assert.ok(capturedCalls[0].config?.thinkingConfig, 'gemini-4 model sets low-latency thinkingConfig');

    // Verify helper copy parity and script integrity across en/te/hi with zero mojibake
    for (const lang of ['en', 'te', 'hi'] as const) {
      const welcome = getCareMitraWelcomeText(lang);
      const copy = getCareMitraLocalizedCopy(lang);
      const prompts = getCareMitraQuickPrompts(lang);
      assert.equal(prompts.length, 4);
      for (const s of [welcome, copy.subtitle, copy.reviewing, copy.micUnsupported, ...prompts]) {
        assert.ok(s.trim().length > 0);
        assert.equal(s.includes('\uFFFD'), false);
      }
      if (lang === 'te') assert.ok(/[\u0C00-\u0C7F]/.test(welcome));
      if (lang === 'hi') assert.ok(/[\u0900-\u097F]/.test(welcome));
    }
  } finally {
    globalThis.fetch = realFetch;
    await srv.close();
  }
});

test('CareMitra injects authorized senior records, excludes deleted medicines, handles empty context, and enforces cross-user isolation & safety rules', async () => {
  const realFetch = globalThis.fetch;
  const capturedSystems: string[] = [];

  const mockAi: AiGenerativeClient = {
    models: {
      generateContent: async (params) => {
        capturedSystems.push(String(params.config?.systemInstruction || ''));
        return { text: 'Checked your CareConnect records safely.' };
      },
    },
  };

  const srv = await startAiServer({ aiClient: mockAi });

  try {
    // 1. Senior A with medicines (one deleted), doctor info, check-in, and emergency contact
    const seniorACtx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = seniorACtx.createFetch();
    const seniorAClient = new StorageService();
    const seniorA = await seniorAClient.register({
      name: 'Raghavaiah Rao',
      role: 'senior',
      email: 'raghavaiah@example.com',
      password: 'StrongPassword#2026',
    });

    await seniorAClient.updateUserProfile({
      bloodGroup: 'B+',
      chronicConditions: ['Hypertension'],
      allergies: ['Sulfa'],
      doctorInfo: {
        name: 'Dr. Anand Sharma',
        specialty: 'Cardiology',
        hospital: 'Care Hospital',
        phone: '+914011223344',
        nextAppointment: 'Monday 10:00 AM',
      },
    });
    const activeMed = await seniorAClient.addMedicine({
      seniorId: seniorA.id,
      name: 'Amlodipine 5mg',
      dosage: '1 tablet',
      scheduleTimes: ['08:00', '20:00'],
      mealTiming: 'after',
      inventoryRemaining: 3,
      refillThreshold: 5,
    });
    const deletedMed = await seniorAClient.addMedicine({
      seniorId: seniorA.id,
      name: 'Discontinued Pill',
      dosage: '10mg',
      scheduleTimes: ['14:00'],
      mealTiming: 'any',
      inventoryRemaining: 12,
      refillThreshold: 2,
    });
    await seniorAClient.deleteMedicine(deletedMed.id);
    await seniorAClient.logMedication({
      seniorId: seniorA.id,
      medicineId: activeMed.id,
      scheduledTime: '08:00',
      status: 'taken',
    });
    await seniorAClient.addEmergencyContact({
      seniorId: seniorA.id,
      name: 'Padma Daughter',
      relationship: 'Daughter',
      phone: '+919848099887',
      isPrimary: true,
    });
    await seniorAClient.recordCheckIn(seniorA.id, 'okay', 'Mild knee ache');

    await seniorAClient.askAIAssistant(seniorA.id, 'What is my schedule and emergency info?', 'en');

    const sysA = capturedSystems[0];
    assert.ok(sysA.includes('Raghavaiah Rao'));
    assert.ok(sysA.includes('Amlodipine 5mg'));
    assert.ok(!sysA.includes('Discontinued Pill'), 'Deleted/inactive medicines must NOT be injected');
    assert.ok(sysA.includes('Dr. Anand Sharma'));
    assert.ok(sysA.includes('Padma Daughter'));
    assert.ok(sysA.includes('Mild knee ache'));

    // Verify mandatory safety rules in systemInstruction
    assert.match(sysA, /NEVER diagnose medical conditions/i);
    assert.match(sysA, /never recommend starting, stopping, skipping, or changing any dosage/i);
    assert.match(sysA, /NEVER invent medicine schedules/i);
    assert.match(sysA, /108 \/ 112/);
    assert.match(sysA, /NEVER claim you sent an SOS alert/i);

    // 2. Senior B with NO medicines/doctor/contacts (missing context)
    const seniorBCtx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = seniorBCtx.createFetch();
    const seniorBClient = new StorageService();
    const seniorB = await seniorBClient.register({
      name: 'Empty Context Senior',
      role: 'senior',
      email: 'empty.senior@example.com',
      password: 'StrongPassword#2026',
    });

    await seniorBClient.askAIAssistant(seniorB.id, 'What medicines do I have?', 'en');
    const sysB = capturedSystems[1];
    assert.ok(sysB.includes('Empty Context Senior'));
    assert.ok(sysB.includes('"activeMedicines":[]'));
    assert.ok(sysB.includes('"doctorInfo":null'));
    assert.ok(sysB.includes('"emergencyContacts":[]'));
    assert.ok(!sysB.includes('Amlodipine 5mg'), 'Senior B must never receive Senior A records');

    // 3. Unlinked caregiver and Volunteer are denied (403)
    const cgCtx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = cgCtx.createFetch();
    const cgClient = new StorageService();
    await cgClient.register({
      name: 'Stranger Caregiver',
      role: 'caregiver',
      email: 'stranger.ai@example.com',
      password: 'StrongPassword#2026',
    });
    await assert.rejects(
      () => cgClient.askAIAssistant(seniorA.id, 'Show me Senior A meds', 'en'),
      (err: ApiError) => err instanceof ApiError && err.status === 403
    );

    const volCtx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = volCtx.createFetch();
    const volClient = new StorageService();
    await volClient.register({
      name: 'Volunteer Blocked',
      role: 'volunteer',
      email: 'vol.ai@example.com',
      password: 'StrongPassword#2026',
    });
    await assert.rejects(
      () => volClient.askAIAssistant(seniorA.id, 'Show me Senior A meds', 'en'),
      (err: ApiError) => err instanceof ApiError && err.status === 403
    );
  } finally {
    globalThis.fetch = realFetch;
    await srv.close();
  }
});

test('CareMitra handles transient retry recovery, 429 quota cooldown without repeated calls, timeouts, and duplicate in-flight requests', async () => {
  const realFetch = globalThis.fetch;
  let behavior: 'transient_then_ok' | 'quota' | 'timeout' | 'slow_dedup' | 'always_fail' =
    'transient_then_ok';
  let callCount = 0;

  const mockAi: AiGenerativeClient = {
    models: {
      generateContent: async () => {
        callCount += 1;
        if (behavior === 'transient_then_ok') {
          if (callCount === 1) {
            const err: any = new Error('Temporary 503 upstream reset');
            err.status = 503;
            throw err;
          }
          return { text: 'Recovered after brief retry.' };
        }
        if (behavior === 'quota') {
          const err: any = new Error('RESOURCE_EXHAUSTED "retryDelay":"30s"');
          err.status = 429;
          throw err;
        }
        if (behavior === 'timeout') {
          return await new Promise((resolve) =>
            setTimeout(() => resolve({ text: 'Too late' }), 300)
          );
        }
        if (behavior === 'slow_dedup') {
          return await new Promise((resolve) =>
            setTimeout(() => resolve({ text: 'Single shared Gemini reply' }), 80)
          );
        }
        const fatalErr: any = new Error('Upstream error');
        fatalErr.status = 500;
        throw fatalErr;
      },
    },
  };

  const srv = await startAiServer({
    aiClient: mockAi,
    aiTimeoutMs: 120,
    aiMaxRetries: 1,
    aiRetryBackoffMs: 10,
  });

  try {
    const seniorCtx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = seniorCtx.createFetch();
    const client = new StorageService();
    const senior = await client.register({
      name: 'Reliability Senior',
      role: 'senior',
      email: 'reliability@example.com',
      password: 'StrongPassword#2026',
    });

    // 1. Transient failure recovers on retry
    const retryReply = await client.askAIAssistant(senior.id, 'First question', 'en');
    assert.equal(retryReply, 'Recovered after brief retry.');
    assert.equal(callCount, 2);

    // 2. Concurrent identical prompts share a single Gemini call (deduplication)
    callCount = 0;
    behavior = 'slow_dedup';
    const [r1, r2] = await Promise.all([
      client.askAIAssistant(senior.id, 'Duplicate check', 'en'),
      client.askAIAssistant(senior.id, 'Duplicate check', 'en'),
    ]);
    assert.equal(r1, 'Single shared Gemini reply');
    assert.equal(r2, 'Single shared Gemini reply');
    assert.equal(callCount, 1);

    // 3. Timeout returns 504 AI_TIMEOUT with localized Telugu copy
    callCount = 0;
    behavior = 'timeout';
    await assert.rejects(
      () => client.askAIAssistant(senior.id, 'Slow query', 'te'),
      (err: ApiError) =>
        err instanceof ApiError &&
        err.status === 504 &&
        err.code === 'AI_TIMEOUT' &&
        /[\u0C00-\u0C7F]/.test(err.message)
    );

    // 4. Quota 429 triggers cooldown so second call skips Gemini completely
    callCount = 0;
    behavior = 'quota';
    await assert.rejects(
      () => client.askAIAssistant(senior.id, 'Quota test 1', 'hi'),
      (err: ApiError) =>
        err instanceof ApiError &&
        err.status === 429 &&
        err.code === 'RATE_LIMITED' &&
        /[\u0900-\u097F]/.test(err.message)
    );
    assert.equal(callCount, 1);

    await assert.rejects(
      () => client.askAIAssistant(senior.id, 'Quota test 2 during cooldown', 'hi'),
      (err: ApiError) => err instanceof ApiError && err.status === 429 && err.code === 'RATE_LIMITED'
    );
    assert.equal(callCount, 1, 'Cooldown must prevent repeated upstream Gemini API calls');

    // 5. Client-side timeout aborts cleanly via StorageService
    const srvHang = await startAiServer({
      aiClient: {
        models: {
          generateContent: () => new Promise((resolve) => setTimeout(() => resolve({ text: 'ok' }), 400)),
        },
      },
      aiTimeoutMs: 5000,
    });
    try {
      const ctxHang = new BrowserSessionContext(srvHang.baseUrl, realFetch);
      globalThis.fetch = ctxHang.createFetch();
      const hangClient = new StorageService();
      await hangClient.register({
        name: 'Client Timeout',
        role: 'senior',
        email: 'client.timeout@example.com',
        password: 'StrongPassword#2026',
      });
      await assert.rejects(
        () => hangClient.askAIAssistant(undefined, 'Test client timeout', 'en', [], { timeoutMs: 40 }),
        (err: ApiError) => err instanceof ApiError && err.status === 504 && err.code === 'TIMEOUT'
      );
    } finally {
      await srvHang.close();
    }
  } finally {
    globalThis.fetch = realFetch;
    await srv.close();
  }
});

test('Gemini TTS translates English prompts into Telugu/Hindi script, applies speechMetadata, caches repeats, and falls back safely on errors', async () => {
  const realFetch = globalThis.fetch;
  let chatTranslations = 0;
  let ttsCalls = 0;
  let failTts = false;

  const mockAi: AiGenerativeClient = {
    models: {
      generateContent: async () => {
        chatTranslations += 1;
        return { text: 'మీ మందు సమయం అయింది.' };
      },
    },
  };

  const mockTts: AiGenerativeClient = {
    models: {
      generateContent: async (params) => {
        ttsCalls += 1;
        assert.ok(params.contents?.[0]?.parts?.[0]?.speechMetadata?.style);
        assert.equal(params.config?.speechConfig?.voiceConfig?.prebuiltVoiceConfig?.voiceName, 'Kore');
        if (failTts) {
          throw new Error('TTS unavailable');
        }
        return {
          candidates: [
            {
              content: {
                parts: [{ inlineData: { mimeType: 'audio/wav', data: 'UklGRgAAAABXQVZFZm10IBAAAA==' } }],
              },
            },
          ],
        };
      },
    },
  };

  const srv = await startAiServer({ aiClient: mockAi, ttsAiClient: mockTts });

  try {
    const ctx = new BrowserSessionContext(srv.baseUrl, realFetch);
    globalThis.fetch = ctx.createFetch();
    const client = new StorageService();
    await client.register({
      name: 'TTS Senior',
      role: 'senior',
      email: 'tts.senior@example.com',
      password: 'StrongPassword#2026',
    });

    // 1. English text requested in Telugu -> translated to Telugu script + synthesized + cached
    const teFirst = await client.synthesizeSpeech('Time for your medicine', 'te');
    assert.equal(teFirst.audioBase64, 'UklGRgAAAABXQVZFZm10IBAAAA==');
    assert.equal(teFirst.translatedText, 'మీ మందు సమయం అయింది.');
    assert.equal(chatTranslations, 1);
    assert.equal(ttsCalls, 1);

    // Repeated identical phrase uses server cache without calling Gemini again
    const teCached = await client.synthesizeSpeech('Time for your medicine', 'te');
    assert.equal(teCached.audioBase64, 'UklGRgAAAABXQVZFZm10IBAAAA==');
    assert.equal(chatTranslations, 1);
    assert.equal(ttsCalls, 1);

    // 2. TTS upstream failure gracefully returns fallback: true without HTTP 500
    failTts = true;
    const failedRes = await client.synthesizeSpeech('Different message to read out', 'en');
    assert.equal(failedRes.fallback, true);
    assert.equal(failedRes.audioBase64, undefined);
    assert.equal(failedRes.translatedText, 'Different message to read out');
  } finally {
    globalThis.fetch = realFetch;
    await srv.close();
  }
});

test('Voice utilities, browser speechSynthesis fallback, base64 audio validation, and permission denial copy work cleanly', async () => {
  // Base64 decoding & sanitization
  const wavBytes = decodeBase64AudioToBytes('UklGRgAAAABXQVZFZm10IBAAAA==');
  assert.ok(wavBytes && wavBytes.length > 4);
  assert.equal(decodeBase64AudioToBytes('not-valid-base64!!!'), null);
  assert.equal(decodeBase64AudioToBytes(''), null);

  assert.equal(cleanSpeechText('**Take** #Telma 😊'), 'Take Telma');
  assert.equal(getBcp47LanguageTag('te'), 'te-IN');
  assert.equal(getBcp47LanguageTag('hi'), 'hi-IN');
  assert.equal(getBcp47LanguageTag('en'), 'en-IN');

  assert.equal(matchesTargetScript('నమస్కారం', 'te'), true);
  assert.equal(matchesTargetScript('Hello', 'te'), false);
  assert.equal(matchesTargetScript('नमस्ते', 'hi'), true);
  assert.equal(matchesTargetScript('Hello', 'hi'), false);

  // Voice locale selection
  const mockVoices = [
    { name: 'English US', lang: 'en-US' },
    { name: 'Hindi India', lang: 'hi-IN' },
    { name: 'Telugu India', lang: 'te-IN' },
  ];
  assert.equal(selectBestBrowserVoice(mockVoices, 'te')?.lang, 'te-IN');
  assert.equal(selectBestBrowserVoice(mockVoices, 'hi')?.lang, 'hi-IN');
  assert.equal(selectBestBrowserVoice(mockVoices, 'en')?.lang, 'en-US');

  // Speech recognition error localization for denied permissions & unsupported browsers
  for (const lang of ['en', 'te', 'hi'] as const) {
    const denied = mapSpeechRecognitionError('not-allowed', lang);
    const noMic = mapSpeechRecognitionError('audio-capture', lang);
    const noSpeech = mapSpeechRecognitionError('no-speech', lang);
    const quotaFallback = getLocalizedCareMitraFallback({ status: 429, code: 'RATE_LIMITED' }, lang);
    assert.ok(denied.length > 10);
    assert.ok(noMic.length > 10);
    assert.ok(noSpeech.length > 10);
    assert.ok(quotaFallback.length > 10);
    if (lang === 'te') {
      assert.ok(/[\u0C00-\u0C7F]/.test(denied));
      assert.ok(/[\u0C00-\u0C7F]/.test(quotaFallback));
    }
    if (lang === 'hi') {
      assert.ok(/[\u0900-\u097F]/.test(denied));
      assert.ok(/[\u0900-\u097F]/.test(quotaFallback));
    }
  }

  // Simulate browser speechSynthesis fallback cleanly when Audio API isn't present
  const prevWindow = (globalThis as any).window;
  const prevUtterance = (globalThis as any).SpeechSynthesisUtterance;
  const spokenUtterances: Array<{ text: string; lang: string; voice?: { lang: string } }> = [];

  try {
    (globalThis as any).SpeechSynthesisUtterance = class MockUtterance {
      public lang = '';
      public rate = 1;
      public voice: any = null;
      public onend: (() => void) | null = null;
      public onerror: (() => void) | null = null;
      constructor(public readonly text: string) {}
    };
    (globalThis as any).window = {
      speechSynthesis: {
        speaking: false,
        getVoices: () => mockVoices,
        addEventListener: () => {},
        removeEventListener: () => {},
        cancel: () => {},
        speak: (u: any) => {
          spokenUtterances.push({ text: u.text, lang: u.lang, voice: u.voice });
          u.onend?.();
        },
      },
    };

    resetSpeechUtilsForTest();
    let ended = false;
    await speakText('మీ మందు వేసుకోండి', 'te', () => {
      ended = true;
    });
    assert.equal(ended, true);
    assert.equal(spokenUtterances.length, 1);
    assert.equal(spokenUtterances[0].lang, 'te-IN');
    assert.equal(spokenUtterances[0].voice?.lang, 'te-IN');
    stopSpeaking();
  } finally {
    resetSpeechUtilsForTest();
    if (prevWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = prevWindow;
    if (prevUtterance === undefined) delete (globalThis as any).SpeechSynthesisUtterance;
    else (globalThis as any).SpeechSynthesisUtterance = prevUtterance;
  }
});
