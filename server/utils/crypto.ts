import crypto from 'crypto';
import type { Request, Response } from 'express';

const SCRYPT_KEYLEN = 64;
const SCRYPT_PARAMS: crypto.ScryptOptions = { N: 16384, r: 8, p: 1 };

export const SESSION_COOKIE_NAME = 'careconnect_session';
export const CSRF_COOKIE_NAME = 'careconnect_csrf';

export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(`${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve) => {
    const parts = storedHash.split(':');
    if (parts.length !== 2) return resolve(false);
    const [salt, keyHex] = parts;
    if (!salt || !keyHex) return resolve(false);

    const expected = Buffer.from(keyHex, 'hex');
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS, (err, derivedKey) => {
      if (err || derivedKey.length !== expected.length) return resolve(false);
      resolve(crypto.timingSafeEqual(derivedKey, expected));
    });
  });
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function generateOpaqueToken(bytes: number = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function generateCsrfToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function signSessionToken(rawToken: string, secret: string): string {
  const sig = crypto.createHmac('sha256', secret).update(rawToken).digest('hex');
  return `${rawToken}.${sig}`;
}

export function verifySessionToken(signedValue: string, secret: string): string | null {
  const dotIdx = signedValue.lastIndexOf('.');
  if (dotIdx <= 0) return null;
  const rawToken = signedValue.slice(0, dotIdx);
  const providedSig = signedValue.slice(dotIdx + 1);
  if (!rawToken || !providedSig) return null;

  const expectedSig = crypto.createHmac('sha256', secret).update(rawToken).digest('hex');
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  return rawToken;
}

export function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function parseCookies(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) return {};
  const parsed: Record<string, string> = {};
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx <= 0) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    try {
      parsed[key] = decodeURIComponent(val);
    } catch {
      parsed[key] = val;
    }
  }
  return parsed;
}

export function isHttpsContext(req: Request, forceSecure: boolean): boolean {
  if (forceSecure) return true;
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https';
}

function serializeCookie(
  name: string,
  value: string,
  opts: {
    httpOnly: boolean;
    secure: boolean;
    sameSite: 'None' | 'Lax';
    partitioned?: boolean;
    maxAgeSeconds: number;
  }
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${Math.max(0, Math.floor(opts.maxAgeSeconds))}`,
    `SameSite=${opts.sameSite}`,
  ];
  if (opts.httpOnly) parts.push('HttpOnly');
  if (opts.secure) parts.push('Secure');
  if (opts.partitioned && opts.secure) parts.push('Partitioned');
  return parts.join('; ');
}

export function setAuthCookies(
  req: Request,
  res: Response,
  params: { signedSessionToken: string; csrfToken: string; maxAgeSeconds: number; forceSecure: boolean }
): void {
  const useSecure = isHttpsContext(req, params.forceSecure);
  const sameSite: 'None' | 'Lax' = useSecure ? 'None' : 'Lax';

  res.setHeader('Set-Cookie', [
    serializeCookie(SESSION_COOKIE_NAME, params.signedSessionToken, {
      httpOnly: true,
      secure: useSecure,
      sameSite,
      partitioned: useSecure,
      maxAgeSeconds: params.maxAgeSeconds,
    }),
    serializeCookie(CSRF_COOKIE_NAME, params.csrfToken, {
      httpOnly: false,
      secure: useSecure,
      sameSite,
      partitioned: useSecure,
      maxAgeSeconds: params.maxAgeSeconds,
    }),
  ]);
}

export function setCsrfCookieOnly(
  req: Request,
  res: Response,
  params: { csrfToken: string; maxAgeSeconds: number; forceSecure: boolean }
): void {
  const useSecure = isHttpsContext(req, params.forceSecure);
  const sameSite: 'None' | 'Lax' = useSecure ? 'None' : 'Lax';
  res.setHeader(
    'Set-Cookie',
    serializeCookie(CSRF_COOKIE_NAME, params.csrfToken, {
      httpOnly: false,
      secure: useSecure,
      sameSite,
      partitioned: useSecure,
      maxAgeSeconds: params.maxAgeSeconds,
    })
  );
}

export function clearAuthCookies(req: Request, res: Response, forceSecure: boolean): void {
  const useSecure = isHttpsContext(req, forceSecure);
  const sameSite: 'None' | 'Lax' = useSecure ? 'None' : 'Lax';

  res.setHeader('Set-Cookie', [
    serializeCookie(SESSION_COOKIE_NAME, '', {
      httpOnly: true,
      secure: useSecure,
      sameSite,
      partitioned: useSecure,
      maxAgeSeconds: 0,
    }),
    serializeCookie(CSRF_COOKIE_NAME, '', {
      httpOnly: false,
      secure: useSecure,
      sameSite,
      partitioned: useSecure,
      maxAgeSeconds: 0,
    }),
  ]);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[\s\-()]/g, '').trim();
}
