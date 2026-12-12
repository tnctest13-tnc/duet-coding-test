import { Router, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Config } from '../config.js';
import { PG_UNIQUE_VIOLATION, isPgError, type Db } from '../db/pool.js';
import { HttpError } from '../lib/errors.js';
import { parse } from '../lib/validate.js';
import { findUserWithHashByEmail, insertUser, updatePasswordHash } from '../users/repository.js';
import { currentUser, readSessionToken, sessionCookieOptions } from './middleware.js';
import { hashPassword, needsRehash, verifyAgainstDummy, verifyPassword } from './password.js';
import { loginSchema, registerSchema } from './schemas.js';
import { SESSION_COOKIE, createSession, deleteSession } from './sessions.js';

export function authRouter(db: Db, config: Config): Router {
  const router = Router();

  const authLimiter = rateLimit({
    windowMs: config.authRateLimit.windowMs,
    limit: config.authRateLimit.max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(new HttpError(429, 'RATE_LIMITED', 'Too many attempts. Please try again later.')),
  });

  async function startSession(res: Response, userId: string) {
    const { token } = await createSession(db, userId, config.sessionTtlMs);
    res.cookie(SESSION_COOKIE, token, sessionCookieOptions(config.cookieSecure, config.sessionTtlMs));
  }

  router.post('/register', authLimiter, async (req, res) => {
    const input = parse(registerSchema, req.body);
    const passwordHash = await hashPassword(input.password);
    let user;
    try {
      user = await insertUser(db, { ...input, passwordHash });
    } catch (error) {
      if (isPgError(error, PG_UNIQUE_VIOLATION)) {
        throw new HttpError(409, 'EMAIL_TAKEN', 'An account with that email already exists');
      }
      throw error;
    }
    await startSession(res, user.id);
    res.status(201).json({ user });
  });

  router.post('/login', authLimiter, async (req, res) => {
    const input = parse(loginSchema, req.body);
    const found = await findUserWithHashByEmail(db, input.email);
    const ok = found
      ? await verifyPassword(found.passwordHash, input.password)
      : await verifyAgainstDummy(input.password);
    if (!found || !ok) {
      // Same message for unknown email and wrong password: no account enumeration.
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }
    if (needsRehash(found.passwordHash)) {
      await updatePasswordHash(db, found.user.id, await hashPassword(input.password));
    }
    await startSession(res, found.user.id);
    res.json({ user: found.user });
  });

  router.post('/logout', async (req, res) => {
    const token = readSessionToken(req);
    if (token) await deleteSession(db, token);
    res.clearCookie(SESSION_COOKIE, sessionCookieOptions(config.cookieSecure));
    res.status(204).end();
  });

  router.get('/me', (req, res) => {
    res.json({ user: currentUser(req) });
  });

  return router;
}
