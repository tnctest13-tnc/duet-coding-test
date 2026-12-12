import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { PASSWORD, resetData, setupTestApp, signUp } from '../helpers.js';

const { app, db } = setupTestApp();

beforeEach(() => resetData(db));
afterAll(() => db.end());

describe('POST /api/auth/register', () => {
  it('creates a student, sets an HttpOnly session cookie and never returns the hash', async () => {
    const res = await request(app).post('/api/auth/register').send({
      email: '  Ada@Example.TEST ',
      name: 'Ada Lovelace',
      password: PASSWORD,
      role: 'student',
    });

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      email: 'ada@example.test',
      name: 'Ada Lovelace',
      role: 'student',
    });
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);

    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/lms_session=[A-Za-z0-9_-]{43}/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
  });

  it('stores an argon2id hash, not the password', async () => {
    await signUp(app, 'student', { email: 'hash@example.test' });
    const { rows } = await db.query<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE email = $1',
      ['hash@example.test'],
    );
    expect(rows[0]?.password_hash).toMatch(/^\$argon2id\$/);
    expect(rows[0]?.password_hash).not.toContain(PASSWORD);
  });

  it('rejects a duplicate email case-insensitively with 409', async () => {
    await signUp(app, 'student', { email: 'dup@example.test' });
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'DUP@example.test', name: 'Dup', password: PASSWORD, role: 'student' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it.each([
    ['a short password', { password: 'short' }, 'password'],
    ['an invalid email', { email: 'not-an-email' }, 'email'],
    ['an unknown role', { role: 'admin' }, 'role'],
    ['an empty name', { name: '   ' }, 'name'],
    ['an unexpected field', { isAdmin: true }, ''],
  ])('rejects %s with 400 and field details', async (_label, override, path) => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'x@example.test', name: 'X', password: PASSWORD, role: 'student', ...override });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path })]),
    );
  });

  it('rejects a password longer than 128 characters', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'long@example.test', name: 'L', password: 'x'.repeat(129), role: 'student' });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/auth/login', () => {
  it('signs in with the right password and returns the user', async () => {
    await signUp(app, 'instructor', { email: 'grace@example.test' });
    const agent = request.agent(app);
    const res = await agent
      .post('/api/auth/login')
      .send({ email: 'GRACE@example.test', password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: 'grace@example.test', role: 'instructor' });

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('grace@example.test');
  });

  it('gives the same 401 for a wrong password and an unknown email', async () => {
    await signUp(app, 'student', { email: 'known@example.test' });
    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ email: 'known@example.test', password: 'wrong-password-123' });
    const unknown = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.test', password: 'wrong-password-123' });

    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(wrong.headers['set-cookie']).toBeUndefined();
  });

  it('rejects a missing password with 400', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'a@example.test' });
    expect(res.status).toBe(400);
  });
});

describe('sessions', () => {
  it('GET /api/auth/me is 401 without a session', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('ignores a forged or malformed session cookie', async () => {
    const forged = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `lms_session=${'A'.repeat(43)}`);
    const malformed = await request(app)
      .get('/api/auth/me')
      .set('Cookie', "lms_session=' OR 1=1 --");
    expect(forged.status).toBe(401);
    expect(malformed.status).toBe(401);
  });

  it('logout revokes the session server-side, so the old cookie cannot be replayed', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ email: 'out@example.test', name: 'Out', password: PASSWORD, role: 'student' });
    const cookie = /lms_session=[^;]+/.exec(String(reg.headers['set-cookie']))?.[0];
    expect(cookie).toBeDefined();
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie!)).status).toBe(200);

    const res = await request(app).post('/api/auth/logout').set('Cookie', cookie!);
    expect(res.status).toBe(204);
    expect(String(res.headers['set-cookie'])).toMatch(/lms_session=;/);

    const { rows } = await db.query('SELECT count(*)::int AS n FROM sessions');
    expect(rows[0].n).toBe(0);
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie!)).status).toBe(401);
  });

  it('treats an expired session as signed out', async () => {
    const { agent } = await signUp(app, 'student');
    await db.query(`UPDATE sessions SET expires_at = now() - interval '1 minute'`);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });

  it('purges expired sessions without touching live ones', async () => {
    const { purgeExpiredSessions } = await import('../../src/auth/sessions.js');
    const live = await signUp(app, 'student');
    await signUp(app, 'student');
    await db.query(
      `UPDATE sessions SET expires_at = now() - interval '1 minute' WHERE user_id <> $1`,
      [live.user.id],
    );
    expect(await purgeExpiredSessions(db)).toBe(1);
    expect((await live.agent.get('/api/auth/me')).status).toBe(200);
  });

  it('stores only a hash of the session token', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'tok@example.test', name: 'Tok', password: PASSWORD, role: 'student' });
    const token = /lms_session=([^;]+)/.exec(String(res.headers['set-cookie']))?.[1];
    const { rows } = await db.query<{ token_hash: Buffer }>('SELECT token_hash FROM sessions');
    expect(token).toBeDefined();
    expect(rows[0]?.token_hash.length).toBe(32);
    expect(rows[0]?.token_hash.toString('base64url')).not.toBe(token);
  });
});

describe('rate limiting', () => {
  it('returns 429 after too many login attempts', async () => {
    const limited = setupTestApp({ AUTH_RATE_LIMIT_MAX: '3' });
    try {
      const attempt = () =>
        request(limited.app)
          .post('/api/auth/login')
          .send({ email: 'x@example.test', password: 'whatever-123' });
      for (let i = 0; i < 3; i++) expect((await attempt()).status).toBe(401);
      const blocked = await attempt();
      expect(blocked.status).toBe(429);
      expect(blocked.body.error.code).toBe('RATE_LIMITED');
    } finally {
      await limited.db.end();
    }
  });
});
