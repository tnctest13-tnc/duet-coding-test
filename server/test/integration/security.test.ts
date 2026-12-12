import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { PASSWORD, TEST_ORIGIN, resetData, setupTestApp, signUp } from '../helpers.js';

const { app, db } = setupTestApp();

beforeEach(() => resetData(db));
afterAll(() => db.end());

describe('HTTP hardening', () => {
  it('sends security headers and hides the framework', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('returns JSON 404 for unknown API routes', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('does not enable CORS for other origins', async () => {
    const res = await request(app).get('/api/courses').set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('CSRF defences', () => {
  it('rejects state-changing requests from a foreign Origin', async () => {
    const { agent } = await signUp(app, 'instructor');
    const res = await agent
      .post('/api/courses')
      .set('Origin', 'https://evil.example')
      .send({ title: 'CSRF course' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('BAD_ORIGIN');
    const { rows } = await db.query('SELECT count(*)::int AS n FROM courses');
    expect(rows[0].n).toBe(0);
  });

  it('rejects requests the browser marks as cross-site', async () => {
    const { agent } = await signUp(app, 'student');
    const res = await agent.post('/api/auth/logout').set('Sec-Fetch-Site', 'cross-site');
    expect(res.status).toBe(403);
  });

  it('accepts the configured app origin', async () => {
    const { agent } = await signUp(app, 'instructor');
    const res = await agent
      .post('/api/courses')
      .set('Origin', TEST_ORIGIN)
      .set('Sec-Fetch-Site', 'same-origin')
      .send({ title: 'Legit course' });
    expect(res.status).toBe(201);
  });

  it('rejects form-encoded bodies (the classic CSRF form post)', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .type('form')
      .send({ email: 'a@example.test', password: PASSWORD });
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });
});

describe('input handling', () => {
  it('returns 400 for malformed JSON without leaking internals', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": ');
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toMatch(/SyntaxError|stack|at /);
  });

  it('returns 413 for oversized bodies', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ email: 'a@example.test', password: 'x'.repeat(200_000) }));
    expect(res.status).toBe(413);
  });

  it('treats SQL injection attempts as plain data', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: "x' OR '1'='1@example.test", password: "' OR '1'='1" });
    expect([400, 401]).toContain(res.status);

    const search = await request(app).get('/api/courses').query({ search: "'; DROP TABLE users; --" });
    expect(search.status).toBe(200);
    const { rows } = await db.query("SELECT to_regclass('public.users') AS t");
    expect(rows[0].t).toBe('users');
  });

  it('stores HTML in course text verbatim for the client to escape', async () => {
    const { agent } = await signUp(app, 'instructor');
    const xss = '<img src=x onerror=alert(1)>';
    const res = await agent.post('/api/courses').send({ title: 'XSS test', description: xss });
    expect(res.status).toBe(201);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body.course.description).toBe(xss);
  });
});

describe('content security policy', () => {
  it('only asks browsers to upgrade to HTTPS when cookies are secure', async () => {
    const plain = await request(app).get('/api/health');
    expect(plain.headers['content-security-policy']).not.toContain('upgrade-insecure-requests');
    expect(plain.headers['strict-transport-security']).toBeUndefined();

    const secure = setupTestApp({ COOKIE_SECURE: 'true' });
    try {
      const res = await request(secure.app).get('/api/health');
      expect(res.headers['content-security-policy']).toContain('upgrade-insecure-requests');
      expect(res.headers['strict-transport-security']).toMatch(/max-age=\d+/);
    } finally {
      await secure.db.end();
    }
  });
});
