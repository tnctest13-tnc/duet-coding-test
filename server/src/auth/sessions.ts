import { createHash, randomBytes } from 'node:crypto';
import type { Queryable } from '../db/pool.js';
import type { PublicUser, Role } from '../users/types.js';
import { toPublicUser } from '../users/repository.js';

export const SESSION_COOKIE = 'lms_session';

/** 256 bits of randomness, base64url-encoded for the cookie. */
export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): Buffer {
  return createHash('sha256').update(token).digest();
}

export async function createSession(
  db: Queryable,
  userId: string,
  ttlMs: number,
): Promise<{ token: string; expiresAt: Date }> {
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + ttlMs);
  // Opportunistically clean up this user's expired sessions.
  await db.query('DELETE FROM sessions WHERE user_id = $1 AND expires_at <= now()', [userId]);
  await db.query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [
    hashSessionToken(token),
    userId,
    expiresAt,
  ]);
  return { token, expiresAt };
}

export async function findUserBySessionToken(
  db: Queryable,
  token: string,
): Promise<PublicUser | undefined> {
  const { rows } = await db.query<{
    id: string;
    email: string;
    name: string;
    role: Role;
    created_at: Date;
  }>(
    `SELECT u.id, u.email, u.name, u.role, u.created_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashSessionToken(token)],
  );
  const row = rows[0];
  return row ? toPublicUser(row) : undefined;
}

export async function deleteSession(db: Queryable, token: string): Promise<void> {
  await db.query('DELETE FROM sessions WHERE token_hash = $1', [hashSessionToken(token)]);
}

/** Removes every expired session. Returns how many were deleted. */
export async function purgeExpiredSessions(db: Queryable): Promise<number> {
  const result = await db.query('DELETE FROM sessions WHERE expires_at <= now()');
  return result.rowCount ?? 0;
}
