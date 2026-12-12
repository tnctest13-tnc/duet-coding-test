import type { Queryable } from '../db/pool.js';
import type { PublicUser, Role } from './types.js';

interface UserRow {
  id: string;
  email: string;
  name: string;
  role: Role;
  created_at: Date;
}

interface UserWithHashRow extends UserRow {
  password_hash: string;
}

const PUBLIC_COLUMNS = 'id, email, name, role, created_at';

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    createdAt: row.created_at.toISOString(),
  };
}

export async function insertUser(
  db: Queryable,
  input: { email: string; name: string; passwordHash: string; role: Role },
): Promise<PublicUser> {
  const { rows } = await db.query<UserRow>(
    `INSERT INTO users (email, name, password_hash, role)
     VALUES ($1, $2, $3, $4)
     RETURNING ${PUBLIC_COLUMNS}`,
    [input.email, input.name, input.passwordHash, input.role],
  );
  return toPublicUser(rows[0]!);
}

export async function findUserWithHashByEmail(
  db: Queryable,
  email: string,
): Promise<{ user: PublicUser; passwordHash: string } | undefined> {
  const { rows } = await db.query<UserWithHashRow>(
    `SELECT ${PUBLIC_COLUMNS}, password_hash FROM users WHERE email = $1`,
    [email],
  );
  const row = rows[0];
  return row ? { user: toPublicUser(row), passwordHash: row.password_hash } : undefined;
}

export async function updatePasswordHash(db: Queryable, userId: string, hash: string) {
  await db.query('UPDATE users SET password_hash = $2 WHERE id = $1', [userId, hash]);
}
