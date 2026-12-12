import { pino } from 'pino';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadConfig, type Config } from '../src/config.js';
import { createPool, type Db } from '../src/db/pool.js';
import { testDatabaseUrl } from './db-url.js';

export const TEST_ORIGIN = 'http://localhost:5173';
export const PASSWORD = 'correct-horse-battery';

export function testConfig(env: Record<string, string> = {}): Config {
  return loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: testDatabaseUrl(),
    APP_ORIGINS: TEST_ORIGIN,
    AUTH_RATE_LIMIT_MAX: '1000',
    LOG_LEVEL: 'silent',
    ...env,
  });
}

export function setupTestApp(env: Record<string, string> = {}) {
  const config = testConfig(env);
  const db: Db = createPool(config.databaseUrl, 5);
  const app = createApp({ db, config, logger: pino({ level: 'silent' }) });
  return { app, db, config };
}

export async function resetData(db: Db) {
  await db.query('TRUNCATE enrollments, courses, sessions, users CASCADE');
}

let counter = 0;

/** Registers a user and returns a cookie-carrying agent signed in as them. */
export async function signUp(
  app: Parameters<typeof request.agent>[0],
  role: 'student' | 'instructor',
  overrides: { email?: string; name?: string } = {},
) {
  counter += 1;
  const agent = request.agent(app);
  const email = overrides.email ?? `${role}${counter}@example.test`;
  const res = await agent
    .post('/api/auth/register')
    .send({ email, name: overrides.name ?? `${role} ${counter}`, password: PASSWORD, role });
  if (res.status !== 201) {
    throw new Error(`signUp failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return { agent, user: res.body.user as { id: string; email: string; role: string } };
}

export async function createCourse(
  agent: ReturnType<typeof request.agent>,
  body: Record<string, unknown> = {},
) {
  const res = await agent
    .post('/api/courses')
    .send({ title: 'Intro to Testing', description: 'Learn to test', status: 'published', ...body });
  if (res.status !== 201) {
    throw new Error(`createCourse failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body.course as { id: string; title: string; status: string };
}
