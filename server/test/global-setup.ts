import pg from 'pg';
import { testDatabaseUrl } from './db-url.js';
import { migrate } from '../src/db/migrate.js';

/** Rebuilds the test database schema from scratch using the real migrations. */
export default async function setup() {
  const url = testDatabaseUrl();
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('DROP SCHEMA IF EXISTS public CASCADE');
    await client.query('CREATE SCHEMA public');
  } finally {
    await client.end();
  }
  await migrate(url, 'up');
}
