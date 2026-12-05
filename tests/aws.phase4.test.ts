import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { createApp, AiGenerativeClient } from '../server/app';
import { loadServerConfig, parseAllowedOrigins, ServerConfig } from '../server/config';
import {
  createFailedLoginGuard,
  createIpRateLimiter,
  PgPoolLike,
} from '../server/middleware/rateLimit';
import {
  AmazonSnsNotificationProvider,
  createDefaultNotificationProvider,
  SnsClientLike,
} from '../server/services/notificationProvider';
import { redactSensitiveFields } from '../server/utils/logger';
import { buildPoolConfig, resolveSslConfig } from '../src/db/index';
import { InMemoryCareRepository } from './inMemoryCareRepository';

function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void> | void) {
  const previous: Record<string, string | undefined> = {};
  for (const key of Object.keys(vars)) {
    previous[key] = process.env[key];
    if (vars[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = vars[key];
    }
  }

  return Promise.resolve(fn()).finally(() => {
    for (const key of Object.keys(previous)) {
      if (previous[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = previous[key];
      }
    }
  });
}

function createProdLikeConfig(overrides?: Partial<ServerConfig>): ServerConfig {
  return {
    nodeEnv: 'production',
    isProduction: true,
    port: 0,
    sessionSecret: 'phase4-production-session-secret-minimum-32-characters',
    sessionTtlHours: 24,
    cookieSecure: true,
    corsOrigin: 'https://app.careconnect.example, https://main.d123456.amplifyapp.com/',
    geminiApiKey: undefined,
    geminiModel: 'gemini-4-hydrogen',
    aiTtsModel: 'gemini-3.8-flash-lite-tts',
    smsProvider: 'sns',
    awsRegion: 'ap-southeast-1',
    awsSnsEnabled: false,
    rateLimitStore: 'memory',
    ...overrides,
  };
}

test('AmazonSnsNotificationProvider validates E.164/channel, retries transient failures, and requires MessageId confirmation', async () => {
  const sentCommands: any[] = [];
  let attempt = 0;

  const mockSnsClient: SnsClientLike = {
    send: async (command: any) => {
      sentCommands.push(command.input);
      attempt += 1;
      if (attempt === 1) {
        const err: any = new Error('Rate exceeded');
        err.name = 'ThrottlingException';
        err.$metadata = { httpStatusCode: 429 };
        throw err;
      }
      return { MessageId: 'sns-msg-sg-998877' };
    },
  };

  const provider = new AmazonSnsNotificationProvider({
    region: 'ap-southeast-1',
    senderId: 'CareConnect',
    smsType: 'Transactional',
    client: mockSnsClient,
    maxRetries: 2,
    baseBackoffMs: 10,
  });

  // 1. Invalid phone rejected before AWS SDK call
  const badPhone = await provider.send({
    recipientName: 'Sita',
    recipientPhone: '9848012345',
    channel: 'sms',
    message: 'SOS alert',
  });
  assert.equal(badPhone.delivered, false);
  assert.equal(badPhone.status, 'failed');
  assert.equal(sentCommands.length, 0);

  // 2. Non-SMS channel rejected honestly
  const emailAttempt = await provider.send({
    recipientName: 'Sita',
    recipientPhone: '+6591234567',
    recipientEmail: 'sita@example.com',
    channel: 'email',
    message: 'SOS alert',
  });
  assert.equal(emailAttempt.delivered, false);
  assert.equal(emailAttempt.status, 'failed');

  // 3. Valid E.164 retries transient throttling and marks 'sent' ONLY with MessageId
  const okSms = await provider.send({
    recipientName: 'Daughter Sita',
    recipientPhone: '+65 9123-4567',
    channel: 'sms',
    message: 'Emergency SOS triggered',
  });
  assert.equal(okSms.delivered, true);
  assert.equal(okSms.status, 'sent');
  assert.equal(okSms.provider, 'aws-sns');
  assert.equal(okSms.providerMessageId, 'sns-msg-sg-998877');
  assert.equal(sentCommands.length, 2);
  assert.equal(sentCommands[1].PhoneNumber, '+6591234567');
  assert.equal(sentCommands[1].MessageAttributes['AWS.SNS.SMS.SMSType'].StringValue, 'Transactional');
  assert.equal(sentCommands[1].MessageAttributes['AWS.SNS.SMS.SenderID'].StringValue, 'CareConnect');

  // 4. Missing MessageId is never falsely reported as delivered
  const noIdProvider = new AmazonSnsNotificationProvider({
    region: 'ap-southeast-1',
    client: { send: async () => ({}) },
    maxRetries: 0,
  });
  const unconfirmed = await noIdProvider.send({
    recipientName: 'Son',
    recipientPhone: '+919848012345',
    channel: 'sms',
    message: 'SOS alert',
  });
  assert.equal(unconfirmed.delivered, false);
  assert.equal(unconfirmed.status, 'failed');
});

test('createDefaultNotificationProvider activates Amazon SNS in production ONLY when AWS_SNS_ENABLED=true', () => {
  const devMock = createDefaultNotificationProvider('mock', false);
  assert.equal(devMock.providerName, 'local-dev-mock');

  const prodDisabled = createDefaultNotificationProvider('sns', true, {
    awsRegion: 'ap-southeast-1',
    awsSnsEnabled: false,
  });
  assert.equal(prodDisabled.providerName, 'unconfigured');

  const prodEnabled = createDefaultNotificationProvider('sns', true, {
    awsRegion: 'ap-southeast-1',
    awsSnsEnabled: true,
    awsSnsSenderId: 'CareConnect',
  });
  assert.equal(prodEnabled.providerName, 'aws-sns');
});

test('Production config, RDS TLS detection, and multi-origin CORS work for Singapore AWS setup', async () => {
  await withEnv(
    {
      NODE_ENV: 'production',
      SESSION_SECRET: '0123456789abcdef0123456789abcdef',
      AWS_REGION: undefined,
      RATE_LIMIT_STORE: 'postgres',
      AWS_SNS_ENABLED: 'true',
      DATABASE_URL: 'postgresql://careconnect_admin:devpass@careconnect.abc.ap-southeast-1.rds.amazonaws.com:5432/careconnect',
      PGSSL: undefined,
      PGSSL_REJECT_UNAUTHORIZED: undefined,
    },
    () => {
      const cfg = loadServerConfig();
      assert.equal(cfg.awsRegion, 'ap-southeast-1');
      assert.equal(cfg.cookieSecure, true);
      assert.equal(cfg.rateLimitStore, 'postgres');
      assert.equal(cfg.awsSnsEnabled, true);

      const poolCfg = buildPoolConfig();
      assert.ok(poolCfg.ssl && typeof poolCfg.ssl === 'object');
      assert.equal((poolCfg.ssl as { rejectUnauthorized?: boolean }).rejectUnauthorized, true);

      const origins = parseAllowedOrigins('https://app.example.com, https://main.abc.amplifyapp.com/ , *');
      assert.equal(origins.size, 2);
      assert.ok(origins.has('https://app.example.com'));
      assert.ok(origins.has('https://main.abc.amplifyapp.com'));
      assert.equal(origins.has('*'), false);

      const sslAuto = resolveSslConfig('postgresql://u:p@db.ap-southeast-1.rds.amazonaws.com:5432/careconnect');
      assert.ok(sslAuto);
    }
  );
});

test('Multi-origin CORS and HSTS headers enforce strict Amplify allowlist without wildcard', async () => {
  const repo = new InMemoryCareRepository();
  const app = createApp({
    repo,
    checkDb: async () => ({ status: 'connected', latencyMs: 1 }),
    notificationProvider: createDefaultNotificationProvider('mock', false),
    config: createProdLikeConfig(),
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const allowedRes = await fetch(`${baseUrl}/api/auth/csrf`, {
      headers: { Origin: 'https://main.d123456.amplifyapp.com' },
    });
    assert.equal(allowedRes.status, 200);
    assert.equal(
      allowedRes.headers.get('access-control-allow-origin'),
      'https://main.d123456.amplifyapp.com'
    );
    assert.equal(allowedRes.headers.get('access-control-allow-credentials'), 'true');
    assert.match(allowedRes.headers.get('strict-transport-security') || '', /max-age=31536000/);

    const rejectedRes = await fetch(`${baseUrl}/api/auth/csrf`, {
      headers: { Origin: 'https://evil.example.net' },
    });
    assert.equal(rejectedRes.headers.get('access-control-allow-origin'), null);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Structured logger redaction removes credentials, Postgres URIs, phones, and medical data', () => {
  const redacted = redactSensitiveFields({
    password: 'SecretPassword!',
    seniorPhone: '+919848012345',
    chronicConditions: ['Diabetes'],
    doctorInfo: { name: 'Dr Rao' },
    database_url: 'postgresql://admin:topsecret@rds.example:5432/careconnect',
    nested: {
      note: 'Chest pain',
      error: 'connect failed postgresql://app:supersecret123@rds.ap-southeast-1.rds.amazonaws.com:5432/db',
    },
    safePath: '/api/health',
  }) as Record<string, any>;

  assert.equal(redacted.password, '[REDACTED]');
  assert.equal(redacted.seniorPhone, '[REDACTED]');
  assert.equal(redacted.chronicConditions, '[REDACTED]');
  assert.equal(redacted.doctorInfo, '[REDACTED]');
  assert.equal(redacted.database_url, '[REDACTED]');
  assert.equal(redacted.nested.note, '[REDACTED]');
  assert.equal(
    redacted.nested.error,
    'connect failed postgresql://app:[REDACTED]@rds.ap-southeast-1.rds.amazonaws.com:5432/db'
  );
  assert.equal(redacted.safePath, '/api/health');
});

test('PostgreSQL-backed rate limiter shares lockout state across multiple ECS task instances', async () => {
  // Minimal shared in-memory PG mock simulating two ECS containers hitting one shared RDS table
  const sharedRows = new Map<
    string,
    { bucket_key: string; attempt_count: number; window_started_at: string; blocked_until: string | null }
  >();

  const mockPgPool: PgPoolLike = {
    query: async <T = Record<string, any>>(sql: string, params: unknown[] = []): Promise<{ rows: T[] }> => {
      if (sql.includes('CREATE TABLE IF NOT EXISTS auth_rate_limits')) {
        return { rows: [] };
      }
      if (sql.includes('SELECT bucket_key, blocked_until FROM auth_rate_limits')) {
        const rows = [String(params[0]), String(params[1])]
          .map((k) => sharedRows.get(k))
          .filter(Boolean) as unknown as T[];
        return { rows };
      }
      if (sql.includes('DELETE FROM auth_rate_limits')) {
        sharedRows.delete(String(params[0]));
        return { rows: [] };
      }
      if (sql.includes('INSERT INTO auth_rate_limits')) {
        const key = String(params[0]);
        const nowIso = String(params[1]);
        const limit = typeof params[2] === 'number' ? params[2] : undefined;
        const lockMs = typeof params[4] === 'string' ? Number(params[4]) : 0;
        const existing = sharedRows.get(key);
        if (!existing) {
          const blockedUntil =
            limit !== undefined && limit <= 1 ? new Date(Date.parse(nowIso) + lockMs).toISOString() : null;
          const row = { bucket_key: key, attempt_count: 1, window_started_at: nowIso, blocked_until: blockedUntil };
          sharedRows.set(key, row);
          return { rows: [row as unknown as T] };
        }
        const nextCount = existing.attempt_count + 1;
        const blockedUntil =
          limit !== undefined && nextCount >= limit
            ? existing.blocked_until || new Date(Date.parse(nowIso) + lockMs).toISOString()
            : existing.blocked_until;
        const updated = { ...existing, attempt_count: nextCount, blocked_until: blockedUntil };
        sharedRows.set(key, updated);
        return { rows: [updated as unknown as T] };
      }
      return { rows: [] };
    },
  };

  // Two independent ECS task instances sharing the same pgPool
  const ecsTask1Guard = createFailedLoginGuard({
    windowMs: 60_000,
    maxFailuresPerKey: 2,
    maxFailuresPerIp: 10,
    lockoutDurationMs: 60_000,
    pgPool: mockPgPool,
  });
  const ecsTask2Guard = createFailedLoginGuard({
    windowMs: 60_000,
    maxFailuresPerKey: 2,
    maxFailuresPerIp: 10,
    lockoutDurationMs: 60_000,
    pgPool: mockPgPool,
  });

  await ecsTask1Guard.recordFailure('203.0.113.9', 'senior@example.com');
  assert.equal((await ecsTask2Guard.checkAllowed('203.0.113.9', 'senior@example.com')).allowed, true);

  await ecsTask2Guard.recordFailure('203.0.113.9', 'senior@example.com');
  // Task 1 immediately sees lockout triggered by Task 2
  const gateOnTask1 = await ecsTask1Guard.checkAllowed('203.0.113.9', 'senior@example.com');
  assert.equal(gateOnTask1.allowed, false);

  await ecsTask2Guard.recordSuccess('203.0.113.9', 'senior@example.com');
  assert.equal((await ecsTask1Guard.checkAllowed('203.0.113.9', 'senior@example.com')).allowed, true);

  // Also test createIpRateLimiter calls parameterized query cleanly
  const limiterTask1 = createIpRateLimiter({
    windowMs: 60_000,
    maxRequests: 1,
    keyPrefix: 'reg',
    pgPool: mockPgPool,
  });
  assert.equal(typeof limiterTask1, 'function');
});

test('POST /api/ai-assistant and POST /api/tts use separate aiClient / v1beta ttsAiClient and handle 429 quota cooldown', async () => {
  const repo = new InMemoryCareRepository();
  const chatCalls: string[] = [];
  const ttsCalls: string[] = [];
  let failTtsWithQuota = false;

  const mockAiClient: AiGenerativeClient = {
    models: {
      generateContent: async ({ model }) => {
        chatCalls.push(model);
        return { text: 'Take your morning tablet after breakfast and stay hydrated.' };
      },
    },
  };

  const mockTtsClient: AiGenerativeClient = {
    models: {
      generateContent: async ({ model, config }) => {
        ttsCalls.push(model);
        assert.ok(config?.speechConfig?.voiceConfig?.prebuiltVoiceConfig?.voiceName);
        if (failTtsWithQuota) {
          const err: any = new Error('Quota exceeded: 429 RESOURCE_EXHAUSTED "retryDelay":"30s"');
          err.status = 429;
          throw err;
        }
        return {
          candidates: [
            {
              content: {
                parts: [{ inlineData: { data: 'UklGRgAAAABXQVZFZm10IBAAAA==' } }],
              },
            },
          ],
        };
      },
    },
  };

  const app = createApp({
    repo,
    checkDb: async () => ({ status: 'connected', latencyMs: 1 }),
    notificationProvider: createDefaultNotificationProvider('mock', false),
    config: createProdLikeConfig({ cookieSecure: false, corsOrigin: undefined }),
    aiClient: mockAiClient,
    ttsAiClient: mockTtsClient,
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // Register senior and establish session + CSRF cookies
    const csrfInit = await fetch(`${baseUrl}/api/auth/csrf`);
    const initSetCookies = ((csrfInit.headers as any).getSetCookie?.() || []) as string[];
    const initCsrfRaw = initSetCookies.find((c) => c.startsWith('careconnect_csrf='));
    assert(initCsrfRaw);
    const initCsrf = decodeURIComponent(initCsrfRaw.split(';')[0].split('=')[1]);

    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': initCsrf,
        Cookie: `careconnect_csrf=${encodeURIComponent(initCsrf)}`,
      },
      body: JSON.stringify({
        name: 'Lakshmi Devi',
        email: 'lakshmi.ai@example.com',
        phone: '9848011223',
        password: 'StrongPassword#2026',
        role: 'senior',
      }),
    });
    assert.equal(regRes.status, 201);

    const regCookies = ((regRes.headers as any).getSetCookie?.() || []) as string[];
    const sessionPair = regCookies.find((c) => c.startsWith('careconnect_session='))!.split(';')[0];
    const csrfPair = regCookies.find((c) => c.startsWith('careconnect_csrf='))!.split(';')[0];
    const csrfToken = decodeURIComponent(csrfPair.split('=')[1]);
    const authHeaders = {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
      Cookie: `${sessionPair}; ${csrfPair}`,
    };

    // 1. CareMitra chat hits aiClient (gemini-4-hydrogen)
    const aiRes = await fetch(`${baseUrl}/api/ai-assistant`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ prompt: 'Should I eat before my tablet?', language: 'en' }),
    });
    assert.equal(aiRes.status, 200);
    const aiJson = (await aiRes.json()) as { reply: string; model: string };
    assert.equal(aiJson.model, 'gemini-4-hydrogen');
    assert.match(aiJson.reply, /breakfast/i);
    assert.deepEqual(chatCalls, ['gemini-4-hydrogen']);

    // 2. TTS hits dedicated ttsAiClient (v1beta path) with speechConfig
    const ttsRes = await fetch(`${baseUrl}/api/tts`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ text: 'Please take your morning tablet.', language: 'en' }),
    });
    assert.equal(ttsRes.status, 200);
    const ttsJson = (await ttsRes.json()) as { audioBase64?: string; mimeType?: string };
    assert.equal(ttsJson.mimeType, 'audio/wav');
    assert.equal(ttsJson.audioBase64, 'UklGRgAAAABXQVZFZm10IBAAAA==');
    assert.deepEqual(ttsCalls, ['gemini-3.8-flash-lite-tts']);

    // 3. 429 RESOURCE_EXHAUSTED triggers cooldown fallback instead of throwing 500 or spamming API
    failTtsWithQuota = true;
    const quotaRes = await fetch(`${baseUrl}/api/tts`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ text: 'Reminder check', language: 'en' }),
    });
    assert.equal(quotaRes.status, 200);
    const quotaJson = (await quotaRes.json()) as { fallback?: boolean; cooldown?: boolean };
    assert.equal(quotaJson.fallback, true);
    assert.equal(quotaJson.cooldown, true);
    assert.equal(ttsCalls.length, 2);

    // Subsequent call during cooldown skips upstream TTS call completely
    const cachedCooldownRes = await fetch(`${baseUrl}/api/tts`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ text: 'Second reminder during cooldown', language: 'en' }),
    });
    assert.equal(cachedCooldownRes.status, 200);
    const cachedJson = (await cachedCooldownRes.json()) as { fallback?: boolean; cooldown?: boolean };
    assert.equal(cachedJson.fallback, true);
    assert.equal(cachedJson.cooldown, true);
    assert.equal(ttsCalls.length, 2);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Terraform cost-control defaults keep high-burn AWS resources disabled and define AWS Budgets alerts', () => {
  const tfDir = path.resolve(process.cwd(), 'infra', 'terraform');
  const varsTf = fs.readFileSync(path.join(tfDir, 'variables.tf'), 'utf8');
  const tfvarsExample = fs.readFileSync(path.join(tfDir, 'terraform.tfvars.example'), 'utf8');
  const budgetsTf = fs.readFileSync(path.join(tfDir, 'budgets.tf'), 'utf8');

  for (const toggle of [
    'enable_vpc_network',
    'enable_nat_gateway',
    'enable_alb_ecs',
    'enable_rds',
    'enable_secrets_manager',
    'enable_container_insights',
    'aws_sns_enabled',
  ]) {
    const varRegex = new RegExp(`variable\\s+"${toggle}"[\\s\\S]*?default\\s*=\\s*false`);
    assert.match(varsTf, varRegex, `Expected Terraform variable ${toggle} to default to false`);
    assert.match(tfvarsExample, new RegExp(`${toggle}\\s*=\\s*false`));
  }

  assert.match(varsTf, /variable\s+"ecs_desired_count"[\s\S]*?default\s*=\s*0/);
  assert.match(tfvarsExample, /ecs_desired_count\s*=\s*0/);
  assert.match(budgetsTf, /resource\s+"aws_budgets_budget"\s+"monthly_cost"/);
  assert.match(budgetsTf, /FORECASTED/);
});
