import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { testDatabaseUrl } from '../db-url.js';
import { migrate } from '../../src/db/migrate.js';

const client = new pg.Client({ connectionString: testDatabaseUrl() });
await client.connect();
afterAll(() => client.end());

async function tables(): Promise<string[]> {
  const { rows } = await client.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name <> 'pgmigrations'
      ORDER BY table_name`,
  );
  return rows.map((r) => r.table_name);
}

describe('migrations', () => {
  it('roll back one step, then all the way, and re-apply cleanly', async () => {
    expect(await tables()).toEqual(['courses', 'enrollments', 'sessions', 'users']);

    await migrate(testDatabaseUrl(), 'down', 1);
    expect(await tables()).toEqual(['sessions', 'users']);

    await migrate(testDatabaseUrl(), 'down');
    expect(await tables()).toEqual([]);
    const { rows } = await client.query(
      `SELECT typname FROM pg_type WHERE typname IN ('user_role', 'course_status')`,
    );
    expect(rows).toEqual([]);

    await migrate(testDatabaseUrl(), 'up');
    expect(await tables()).toEqual(['courses', 'enrollments', 'sessions', 'users']);
  });

  it('enforces integrity rules in the database itself', async () => {
    await expect(
      client.query(
        `INSERT INTO users (email, name, password_hash, role) VALUES ('UPPER@x.test', 'n', 'h', 'student')`,
      ),
    ).rejects.toThrow(/users_email_lowercase/);
    await expect(
      client.query(
        `INSERT INTO users (email, name, password_hash, role) VALUES ('a@x.test', 'n', 'h', 'admin')`,
      ),
    ).rejects.toThrow(/invalid input value for enum/);
  });
});
