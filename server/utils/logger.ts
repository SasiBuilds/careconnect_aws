import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';

const REDACTED_KEYS = new Set([
  'password',
  'passwordhash',
  'password_hash',
  'cookie',
  'set-cookie',
  'authorization',
  'x-csrf-token',
  'token',
  'sessionsecret',
  'session_secret',
  'database_url',
  'pgpassword',
  'gemini_api_key',
  'aws_secret_access_key',
  'aws_session_token',
  'phone',
  'seniorphone',
  'recipientphone',
  'email',
  'recipientemail',
  'chronicconditions',
  'allergies',
  'doctorinfo',
  'symptoms',
  'note',
  'prompt',
  'otp',
  'debugcode',
]);

export function redactSensitiveFields(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || value === undefined) {
    return value;
  }
  if (typeof value === 'string') {
    // Mask PostgreSQL connection strings if ever passed in an error string
    return value.replace(/(postgres(?:ql)?:\/\/[^:\s]+:)([^@\s]+)(@)/gi, '$1[REDACTED]$3');
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => redactSensitiveFields(item, depth + 1));
  }
  if (typeof value === 'object') {
    const output: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(key.toLowerCase())) {
        output[key] = '[REDACTED]';
      } else {
        output[key] = redactSensitiveFields(val, depth + 1);
      }
    }
    return output;
  }
  return value;
}

export function logEvent(
  level: 'info' | 'warn' | 'error',
  event: string,
  fields?: Record<string, unknown>
): void {
  const isProduction = process.env.NODE_ENV === 'production';
  const sanitized = fields ? (redactSensitiveFields(fields) as Record<string, unknown>) : {};
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...sanitized,
  };

  if (isProduction) {
    const line = JSON.stringify(entry);
    if (level === 'error') {
      console.error(line);
    } else if (level === 'warn') {
      console.warn(line);
    } else {
      console.log(line);
    }
    return;
  }

  if (level === 'error') {
    console.error(`[${entry.event}]`, sanitized);
  } else if (level === 'warn') {
    console.warn(`[${entry.event}]`, sanitized);
  }
}

export function createRequestLogger() {
  return (req: Request, res: Response, next: NextFunction) => {
    // Avoid noisy ALB health-check logs unless they fail
    const isHealthProbe = req.path === '/health' || req.path === '/healthz';
    const requestId =
      (typeof req.headers['x-request-id'] === 'string' && req.headers['x-request-id'].slice(0, 64)) ||
      crypto.randomUUID();
    res.setHeader('X-Request-Id', requestId);

    const startedAt = Date.now();
    res.on('finish', () => {
      if (isHealthProbe && res.statusCode < 400) {
        return;
      }
      if (!req.path.startsWith('/api') && res.statusCode < 400) {
        return;
      }

      const latencyMs = Date.now() - startedAt;
      const level: 'info' | 'warn' | 'error' =
        res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';

      logEvent(level, 'http_request', {
        requestId,
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        latencyMs,
      });
    });

    next();
  };
}
