import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { logEvent } from '../utils/logger';

export interface AuthRateLimitOptions {
  windowMs: number;
  maxRegisterPerIp: number;
  maxLoginPerIp: number;
  maxFailedAttemptsPerKey: number;
  maxFailedAttemptsPerIp: number;
  lockoutDurationMs: number;
}

export const DEFAULT_AUTH_RATE_LIMITS: AuthRateLimitOptions = {
  windowMs: 15 * 60 * 1000,
  maxRegisterPerIp: 10,
  maxLoginPerIp: 25,
  maxFailedAttemptsPerKey: 5,
  maxFailedAttemptsPerIp: 20,
  lockoutDurationMs: 15 * 60 * 1000,
};

export interface PgPoolLike {
  query: <T = Record<string, any>>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }>;
}

interface WindowEntry {
  timestamps: number[];
}

interface FailureEntry {
  count: number;
  firstFailedAt: number;
  blockedUntil: number;
}

export function extractClientIp(req: Request): string {
  // Relies on Express `trust proxy` configuration so clients cannot spoof leading X-Forwarded-For values
  return (req.ip || req.socket?.remoteAddress || 'unknown').trim();
}

function pruneOld(timestamps: number[], cutoff: number): number[] {
  return timestamps.filter((ts) => ts > cutoff);
}

const CREATE_RATE_LIMIT_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS auth_rate_limits (
  bucket_key TEXT PRIMARY KEY,
  attempt_count INTEGER NOT NULL,
  window_started_at TIMESTAMPTZ NOT NULL,
  blocked_until TIMESTAMPTZ
);
`;

async function ensurePostgresRateLimitTable(
  pool: PgPoolLike,
  initializedRef: { done: boolean; promise?: Promise<void> }
): Promise<void> {
  if (initializedRef.done) return;
  if (!initializedRef.promise) {
    initializedRef.promise = pool
      .query(CREATE_RATE_LIMIT_TABLE_SQL)
      .then(() => {
        initializedRef.done = true;
      })
      .catch((err) => {
        initializedRef.promise = undefined;
        throw err;
      });
  }
  await initializedRef.promise;
}

export function createIpRateLimiter(opts: {
  windowMs: number;
  maxRequests: number;
  message?: string;
  keyPrefix?: string;
  pgPool?: PgPoolLike;
}): RequestHandler {
  const store = new Map<string, WindowEntry>();
  const tableState = { done: false };
  const prefix = opts.keyPrefix || 'ip';

  function checkInMemory(key: string): { allowed: true } | { allowed: false; retryAfterSec: number } {
    const now = Date.now();
    const cutoff = now - opts.windowMs;
    const entry = store.get(key);
    const recent = entry ? pruneOld(entry.timestamps, cutoff) : [];

    if (recent.length >= opts.maxRequests) {
      const oldest = recent[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + opts.windowMs - now) / 1000));
      return { allowed: false, retryAfterSec };
    }

    recent.push(now);
    store.set(key, { timestamps: recent });
    return { allowed: true };
  }

  return async (req: Request, res: Response, next: NextFunction) => {
    const clientIp = extractClientIp(req);
    const bucketKey = `${prefix}:${clientIp}`;

    if (opts.pgPool) {
      try {
        await ensurePostgresRateLimitTable(opts.pgPool, tableState);
        const nowMs = Date.now();
        const nowIso = new Date(nowMs).toISOString();
        const result = await opts.pgPool.query<{
          attempt_count: number;
          window_started_at: Date | string;
        }>(
          `
          INSERT INTO auth_rate_limits (bucket_key, attempt_count, window_started_at, blocked_until)
          VALUES ($1, 1, $2::timestamptz, NULL)
          ON CONFLICT (bucket_key) DO UPDATE SET
            attempt_count = CASE
              WHEN auth_rate_limits.window_started_at <= ($2::timestamptz - ($3 || ' milliseconds')::interval)
              THEN 1
              ELSE auth_rate_limits.attempt_count + 1
            END,
            window_started_at = CASE
              WHEN auth_rate_limits.window_started_at <= ($2::timestamptz - ($3 || ' milliseconds')::interval)
              THEN $2::timestamptz
              ELSE auth_rate_limits.window_started_at
            END
          RETURNING attempt_count, window_started_at;
          `,
          [bucketKey, nowIso, String(opts.windowMs)]
        );

        const row = result.rows[0];
        if (row && row.attempt_count > opts.maxRequests) {
          const startedMs = new Date(row.window_started_at).getTime();
          const retryAfterSec = Math.max(1, Math.ceil((startedMs + opts.windowMs - nowMs) / 1000));
          res.setHeader('Retry-After', String(retryAfterSec));
          return res.status(429).json({
            error: opts.message || 'Too many authentication requests. Please try again later.',
            code: 'RATE_LIMITED',
            retryAfterSeconds: retryAfterSec,
          });
        }
        return next();
      } catch (err: any) {
        logEvent('warn', 'rate_limit_pg_fallback', { error: err?.message || 'PG query error' });
      }
    }

    const mem = checkInMemory(bucketKey);
    if (!mem.allowed) {
      res.setHeader('Retry-After', String(mem.retryAfterSec));
      return res.status(429).json({
        error: opts.message || 'Too many authentication requests. Please try again later.',
        code: 'RATE_LIMITED',
        retryAfterSeconds: mem.retryAfterSec,
      });
    }
    return next();
  };
}

export interface FailedLoginGuard {
  checkAllowed(
    ip: string,
    normalizedIdentifier: string
  ): Promise<{ allowed: true } | { allowed: false; retryAfterSec: number }>;
  recordFailure(ip: string, normalizedIdentifier: string): Promise<void>;
  recordSuccess(ip: string, normalizedIdentifier: string): Promise<void>;
}

export function createFailedLoginGuard(opts: {
  windowMs: number;
  maxFailuresPerKey: number;
  maxFailuresPerIp: number;
  lockoutDurationMs: number;
  pgPool?: PgPoolLike;
}): FailedLoginGuard {
  const keyFailures = new Map<string, FailureEntry>();
  const ipFailures = new Map<string, FailureEntry>();
  const tableState = { done: false };

  function getActiveEntry(map: Map<string, FailureEntry>, mapKey: string, now: number): FailureEntry | null {
    const entry = map.get(mapKey);
    if (!entry) return null;
    if (entry.blockedUntil > 0 && now >= entry.blockedUntil) {
      map.delete(mapKey);
      return null;
    }
    if (entry.blockedUntil === 0 && now - entry.firstFailedAt > opts.windowMs) {
      map.delete(mapKey);
      return null;
    }
    return entry;
  }

  function incrementMap(
    map: Map<string, FailureEntry>,
    mapKey: string,
    limit: number,
    now: number
  ): void {
    const current = getActiveEntry(map, mapKey, now);
    if (!current) {
      const blockedUntil = limit <= 1 ? now + opts.lockoutDurationMs : 0;
      map.set(mapKey, { count: 1, firstFailedAt: now, blockedUntil });
      return;
    }
    const nextCount = current.count + 1;
    const blockedUntil = nextCount >= limit ? now + opts.lockoutDurationMs : current.blockedUntil;
    map.set(mapKey, {
      count: nextCount,
      firstFailedAt: current.firstFailedAt,
      blockedUntil,
    });
  }

  async function incrementPgBucket(bucketKey: string, limit: number): Promise<void> {
    if (!opts.pgPool) return;
    await ensurePostgresRateLimitTable(opts.pgPool, tableState);
    const nowIso = new Date().toISOString();
    await opts.pgPool.query(
      `
      INSERT INTO auth_rate_limits (bucket_key, attempt_count, window_started_at, blocked_until)
      VALUES (
        $1,
        1,
        $2::timestamptz,
        CASE WHEN $3 <= 1 THEN ($2::timestamptz + ($5 || ' milliseconds')::interval) ELSE NULL END
      )
      ON CONFLICT (bucket_key) DO UPDATE SET
        attempt_count = CASE
          WHEN (auth_rate_limits.blocked_until IS NOT NULL AND auth_rate_limits.blocked_until <= $2::timestamptz)
            OR (auth_rate_limits.blocked_until IS NULL AND auth_rate_limits.window_started_at <= ($2::timestamptz - ($4 || ' milliseconds')::interval))
          THEN 1
          ELSE auth_rate_limits.attempt_count + 1
        END,
        window_started_at = CASE
          WHEN (auth_rate_limits.blocked_until IS NOT NULL AND auth_rate_limits.blocked_until <= $2::timestamptz)
            OR (auth_rate_limits.blocked_until IS NULL AND auth_rate_limits.window_started_at <= ($2::timestamptz - ($4 || ' milliseconds')::interval))
          THEN $2::timestamptz
          ELSE auth_rate_limits.window_started_at
        END,
        blocked_until = CASE
          WHEN (
            CASE
              WHEN (auth_rate_limits.blocked_until IS NOT NULL AND auth_rate_limits.blocked_until <= $2::timestamptz)
                OR (auth_rate_limits.blocked_until IS NULL AND auth_rate_limits.window_started_at <= ($2::timestamptz - ($4 || ' milliseconds')::interval))
              THEN 1
              ELSE auth_rate_limits.attempt_count + 1
            END
          ) >= $3
          THEN COALESCE(
            CASE WHEN auth_rate_limits.blocked_until > $2::timestamptz THEN auth_rate_limits.blocked_until ELSE NULL END,
            $2::timestamptz + ($5 || ' milliseconds')::interval
          )
          ELSE NULL
        END;
      `,
      [bucketKey, nowIso, limit, String(opts.windowMs), String(opts.lockoutDurationMs)]
    );
  }

  return {
    async checkAllowed(ip: string, normalizedIdentifier: string) {
      const pairKey = `fail_pair:${ip}::${normalizedIdentifier}`;
      const ipKey = `fail_ip:${ip}`;

      if (opts.pgPool) {
        try {
          await ensurePostgresRateLimitTable(opts.pgPool, tableState);
          const nowMs = Date.now();
          const res = await opts.pgPool.query<{ bucket_key: string; blocked_until: Date | string | null }>(
            `SELECT bucket_key, blocked_until FROM auth_rate_limits WHERE bucket_key IN ($1, $2)`,
            [pairKey, ipKey]
          );
          for (const row of res.rows) {
            if (row.blocked_until) {
              const untilMs = new Date(row.blocked_until).getTime();
              if (untilMs > nowMs) {
                return {
                  allowed: false,
                  retryAfterSec: Math.max(1, Math.ceil((untilMs - nowMs) / 1000)),
                };
              }
            }
          }
          return { allowed: true };
        } catch (err: any) {
          logEvent('warn', 'failed_login_pg_check_fallback', { error: err?.message || 'PG query error' });
        }
      }

      const now = Date.now();
      const pairEntry = getActiveEntry(keyFailures, pairKey, now);
      if (pairEntry && pairEntry.blockedUntil > now) {
        return {
          allowed: false,
          retryAfterSec: Math.max(1, Math.ceil((pairEntry.blockedUntil - now) / 1000)),
        };
      }

      const ipEntry = getActiveEntry(ipFailures, ipKey, now);
      if (ipEntry && ipEntry.blockedUntil > now) {
        return {
          allowed: false,
          retryAfterSec: Math.max(1, Math.ceil((ipEntry.blockedUntil - now) / 1000)),
        };
      }

      return { allowed: true };
    },

    async recordFailure(ip: string, normalizedIdentifier: string) {
      const pairKey = `fail_pair:${ip}::${normalizedIdentifier}`;
      const ipKey = `fail_ip:${ip}`;

      if (opts.pgPool) {
        try {
          await incrementPgBucket(pairKey, opts.maxFailuresPerKey);
          await incrementPgBucket(ipKey, opts.maxFailuresPerIp);
          return;
        } catch (err: any) {
          logEvent('warn', 'failed_login_pg_write_fallback', { error: err?.message || 'PG query error' });
        }
      }

      const now = Date.now();
      incrementMap(keyFailures, pairKey, opts.maxFailuresPerKey, now);
      incrementMap(ipFailures, ipKey, opts.maxFailuresPerIp, now);
    },

    async recordSuccess(ip: string, normalizedIdentifier: string) {
      const pairKey = `fail_pair:${ip}::${normalizedIdentifier}`;
      if (opts.pgPool) {
        try {
          await ensurePostgresRateLimitTable(opts.pgPool, tableState);
          await opts.pgPool.query(`DELETE FROM auth_rate_limits WHERE bucket_key = $1`, [pairKey]);
        } catch {
          // ignore cleanup failure
        }
      }
      keyFailures.delete(pairKey);
    },
  };
}
