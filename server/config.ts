import crypto from 'crypto';

export interface ServerConfig {
  nodeEnv: string;
  isProduction: boolean;
  port: number;
  sessionSecret: string;
  sessionTtlHours: number;
  cookieSecure: boolean;
  corsOrigin?: string;
  geminiApiKey?: string;
  geminiModel: string;
  aiTtsModel: string;
  aiRequestTimeoutMs?: number;
  smsProvider: 'sns' | 'mock' | 'none';
  awsRegion: string;
  awsSnsEnabled?: boolean;
  awsSnsSenderId?: string;
  awsSnsSmsType?: 'Transactional' | 'Promotional';
  rateLimitStore?: 'memory' | 'postgres';
}

let cachedDevSessionSecret: string | null = null;

export function parseAllowedOrigins(corsOrigin?: string): Set<string> {
  const allowed = new Set<string>();
  if (!corsOrigin) return allowed;
  for (const part of corsOrigin.split(',')) {
    const trimmed = part.trim().replace(/\/+$/, '');
    if (trimmed && trimmed !== '*') {
      allowed.add(trimmed);
    }
  }
  return allowed;
}

function resolveSessionSecret(isProduction: boolean): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 32) {
    return configured;
  }

  if (isProduction) {
    throw new Error(
      'SESSION_SECRET (minimum 32 characters) is required when NODE_ENV=production so sessions remain valid across restarts and instances.'
    );
  }

  if (process.env.REQUIRE_SESSION_SECRET === 'true') {
    throw new Error(
      'SESSION_SECRET (minimum 32 characters) must be configured when REQUIRE_SESSION_SECRET=true.'
    );
  }

  if (!cachedDevSessionSecret) {
    cachedDevSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return cachedDevSessionSecret;
}

export function loadServerConfig(): ServerConfig {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';
  const parsedPort = Number(process.env.PORT);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000;

  const rawProvider = (process.env.SMS_PROVIDER || '').trim().toLowerCase();
  let smsProvider: 'sns' | 'mock' | 'none' = isProduction ? 'sns' : 'mock';
  if (rawProvider === 'sns' || rawProvider === 'mock' || rawProvider === 'none') {
    smsProvider = rawProvider;
  }

  const smsType =
    process.env.AWS_SNS_SMS_TYPE === 'Promotional' ? 'Promotional' : 'Transactional';

  const rateLimitStore =
    process.env.RATE_LIMIT_STORE?.trim().toLowerCase() === 'postgres' ? 'postgres' : 'memory';

  const parsedAiTimeout = Number(process.env.AI_REQUEST_TIMEOUT_MS);
  const aiRequestTimeoutMs =
    Number.isFinite(parsedAiTimeout) && parsedAiTimeout >= 1000 ? parsedAiTimeout : 15000;

  return {
    nodeEnv,
    isProduction,
    port,
    sessionSecret: resolveSessionSecret(isProduction),
    sessionTtlHours: Math.max(1, Number(process.env.SESSION_TTL_HOURS || 168)),
    cookieSecure: process.env.COOKIE_SECURE === 'true' || isProduction,
    corsOrigin: process.env.CORS_ORIGIN?.trim() || undefined,
    geminiApiKey: process.env.GEMINI_API_KEY?.trim() || undefined,
    geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen',
    aiTtsModel: process.env.AI_TTS_MODEL?.trim() || 'gemini-3.8-flash-lite-tts',
    aiRequestTimeoutMs,
    smsProvider,
    awsRegion: process.env.AWS_REGION?.trim() || 'ap-southeast-1',
    awsSnsEnabled: process.env.AWS_SNS_ENABLED === 'true',
    awsSnsSenderId: process.env.AWS_SNS_SENDER_ID?.trim() || undefined,
    awsSnsSmsType: smsType,
    rateLimitStore,
  };
}
