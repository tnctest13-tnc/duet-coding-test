import type { CookieOptions, NextFunction, Request, RequestHandler, Response } from 'express';
import type { Db } from '../db/pool.js';
import { forbidden, unauthenticated } from '../lib/errors.js';
import type { PublicUser, Role } from '../users/types.js';
import { SESSION_COOKIE, findUserBySessionToken } from './sessions.js';

export function sessionCookieOptions(secure: boolean, maxAgeMs?: number): CookieOptions {
  return {
    httpOnly: true,
    secure,
    // Strict: the cookie is never sent on cross-site requests, which is the
    // first layer of CSRF protection (see security.ts for the second).
    sameSite: 'strict',
    path: '/',
    ...(maxAgeMs === undefined ? {} : { maxAge: maxAgeMs }),
  };
}

export function readSessionToken(req: Request): string | undefined {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const token = cookies?.[SESSION_COOKIE];
  // Tokens are 43 base64url chars; reject anything else before touching the DB.
  return typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : undefined;
}

/** Attaches `req.user` when the request carries a valid session. Never rejects. */
export function loadSession(db: Db): RequestHandler {
  return async (req, _res, next) => {
    const token = readSessionToken(req);
    if (token) {
      const user = await findUserBySessionToken(db, token);
      if (user) req.user = user;
    }
    next();
  };
}

export function currentUser(req: Request): PublicUser {
  if (!req.user) throw unauthenticated();
  return req.user;
}

export const requireAuth: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
  currentUser(req);
  next();
};

export function requireRole(role: Role): RequestHandler {
  return (req, _res, next) => {
    const user = currentUser(req);
    if (user.role !== role) throw forbidden(`Only ${role}s can do that`);
    next();
  };
}
