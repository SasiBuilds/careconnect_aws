import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { parseAllowedOrigins, ServerConfig } from '../config';
import { AuthUserRecord, CareRepository } from '../repositories/careRepository';
import { UserRole } from '../../src/types/index';
import {
  CSRF_COOKIE_NAME,
  parseCookies,
  safeEqualStrings,
  SESSION_COOKIE_NAME,
  sha256Hex,
  verifySessionToken,
} from '../utils/crypto';
import { asyncHandler, ForbiddenError, UnauthorizedError } from '../utils/errors';

export interface AuthenticatedContext {
  sessionId: string;
  user: AuthUserRecord;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedContext;
    }
  }
}

export function createAuthMiddleware(repo: CareRepository, config: ServerConfig) {
  const configuredOrigins = parseAllowedOrigins(config.corsOrigin);

  const requireAuth: RequestHandler = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    const cookies = parseCookies(req.headers.cookie);
    const rawCookie = cookies[SESSION_COOKIE_NAME];
    if (!rawCookie) {
      throw new UnauthorizedError('Authentication session cookie is missing.');
    }

    const rawToken = verifySessionToken(rawCookie, config.sessionSecret);
    if (!rawToken) {
      throw new UnauthorizedError('Invalid or tampered session signature.');
    }

    const tokenHash = sha256Hex(rawToken);
    const found = await repo.findValidSessionWithUser(tokenHash);
    if (!found) {
      throw new UnauthorizedError('Session has expired or been revoked.');
    }

    req.auth = {
      sessionId: found.session.id,
      user: found.user,
    };
    next();
  });

  const requireCsrf: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return next();
    }

    const cookies = parseCookies(req.headers.cookie);
    const csrfCookie = cookies[CSRF_COOKIE_NAME];
    const csrfHeader = String(req.headers['x-csrf-token'] || '');

    if (!csrfCookie || !csrfHeader || !safeEqualStrings(csrfCookie, csrfHeader)) {
      return next(new ForbiddenError('Invalid or missing CSRF verification token.'));
    }

    // Validate Origin when provided by browser clients
    const originHeader = req.headers.origin;
    if (originHeader) {
      const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
      const allowedOrigins = new Set<string>(configuredOrigins);
      if (host) {
        allowedOrigins.add(`https://${host}`);
        allowedOrigins.add(`http://${host}`);
      }
      if (allowedOrigins.size > 0 && !allowedOrigins.has(originHeader)) {
        return next(new ForbiddenError('Request origin is not permitted.'));
      }
    }

    next();
  };

  const requireRole = (...allowedRoles: UserRole[]): RequestHandler => {
    return (req: Request, _res: Response, next: NextFunction) => {
      if (!req.auth) {
        return next(new UnauthorizedError());
      }
      if (!allowedRoles.includes(req.auth.user.role)) {
        return next(new ForbiddenError(`Access restricted to ${allowedRoles.join(' or ')} accounts.`));
      }
      next();
    };
  };

  return {
    requireAuth,
    requireCsrf,
    requireRole,
  };
}

/**
 * Enforces strict ownership and care-link authorization on every senior-scoped record:
 * - Seniors can ONLY access their own seniorId.
 * - Caregivers can ONLY access a seniorId connected by an active row in care_links.
 * - Volunteers cannot access private senior records.
 */
export async function resolveAuthorizedSeniorId(
  req: Request,
  repo: CareRepository,
  requestedSeniorId?: string
): Promise<string> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }

  const actor = req.auth.user;

  if (actor.role === 'senior') {
    if (requestedSeniorId && requestedSeniorId !== actor.id) {
      throw new ForbiddenError('Seniors can only access their own care records.');
    }
    return actor.id;
  }

  if (actor.role === 'caregiver') {
    if (requestedSeniorId) {
      const linked = await repo.isCaregiverLinkedToSenior(actor.id, requestedSeniorId);
      if (!linked) {
        throw new ForbiddenError('Caregiver is not linked to the specified senior.');
      }
      return requestedSeniorId;
    }

    const links = await repo.getCareLinksForCaregiver(actor.id);
    if (links.length === 0) {
      throw new ForbiddenError('No active senior care link found. Redeem an invite code first.');
    }
    if (links.length > 1) {
      throw new ForbiddenError('Multiple seniors linked. Specify a seniorId parameter.');
    }
    return links[0].seniorId;
  }

  throw new ForbiddenError('Volunteers do not have permission to view private senior records.');
}
