import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../../src/config.js';

const base = { DATABASE_URL: 'postgres://u:p@localhost:5432/db' };

describe('loadConfig', () => {
  it('applies safe defaults', () => {
    const config = loadConfig(base);
    expect(config).toMatchObject({
      nodeEnv: 'development',
      port: 3000,
      host: '127.0.0.1',
      cookieSecure: false,
      sessionTtlMs: 8 * 60 * 60 * 1000,
      webDistDir: undefined,
    });
  });

  it('turns secure cookies on by default in production', () => {
    expect(loadConfig({ ...base, NODE_ENV: 'production' }).cookieSecure).toBe(true);
    expect(loadConfig({ ...base, NODE_ENV: 'production', COOKIE_SECURE: 'false' }).cookieSecure).toBe(false);
  });

  it('parses a comma-separated origin list', () => {
    const config = loadConfig({ ...base, APP_ORIGINS: 'https://a.test, https://b.test' });
    expect(config.appOrigins).toEqual(['https://a.test', 'https://b.test']);
  });

  it.each([
    [{}, 'DATABASE_URL'],
    [{ ...base, DATABASE_URL: 'mysql://x' }, 'DATABASE_URL'],
    [{ ...base, PORT: 'eighty' }, 'PORT'],
    [{ ...base, APP_ORIGINS: 'not a url' }, 'APP_ORIGINS'],
    [{ ...base, COOKIE_SECURE: 'yes' }, 'COOKIE_SECURE'],
  ])('rejects invalid environment %j', (env, key) => {
    expect(() => loadConfig(env)).toThrow(ConfigError);
    expect(() => loadConfig(env)).toThrow(key);
  });
});
