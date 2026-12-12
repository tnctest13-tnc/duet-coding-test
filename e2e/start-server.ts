/**
 * Boots the production build for browser tests: wipes and migrates a
 * disposable database, then runs the compiled API serving the built SPA.
 * Requires `npm run build` first and E2E_DATABASE_URL (name ending in _e2e or _test).
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { migrate } from '../server/src/db/migrate.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const url = process.env.E2E_DATABASE_URL;
if (!url) throw new Error('E2E_DATABASE_URL is required for browser tests');
const dbName = new URL(url).pathname.slice(1);
if (!/_(e2e|test)$/.test(dbName)) {
  throw new Error(`Refusing to reset "${dbName}": E2E database name must end in _e2e or _test`);
}

const client = new pg.Client({ connectionString: url });
await client.connect();
await client.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
await client.end();
await migrate(url, 'up');

const port = process.env.E2E_PORT ?? '4173';
const server = spawn(process.execPath, [path.join(root, 'server/dist/index.js')], {
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_ENV: 'production',
    HOST: '127.0.0.1',
    PORT: port,
    DATABASE_URL: url,
    APP_ORIGINS: `http://127.0.0.1:${port}`,
    // Plain HTTP on localhost for the test run only.
    COOKIE_SECURE: 'false',
    AUTH_RATE_LIMIT_MAX: '1000',
    WEB_DIST_DIR: path.join(root, 'web/dist'),
    LOG_LEVEL: 'warn',
  },
});
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => server.kill(signal));
}
server.on('exit', (code) => process.exit(code ?? 0));
