import { pino } from 'pino';
import { createApp } from './app.js';
import { purgeExpiredSessions } from './auth/sessions.js';
import { ConfigError, loadConfig } from './config.js';
import { createPool } from './db/pool.js';

async function main() {
  let config;
  try {
    config = loadConfig();
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }

  const logger = pino({ level: config.logLevel });
  const db = createPool(config.databaseUrl, config.databasePoolMax);
  db.on('error', (err) => logger.error({ err }, 'idle database client error'));

  const app = createApp({ db, config, logger });
  const server = app.listen(config.port, config.host, () => {
    logger.info({ port: config.port, host: config.host, env: config.nodeEnv }, 'LMS API listening');
  });

  // Hourly housekeeping so the sessions table does not grow without bound.
  const purge = () =>
    purgeExpiredSessions(db).then(
      (n) => n > 0 && logger.info({ removed: n }, 'purged expired sessions'),
      (err: unknown) => logger.warn({ err }, 'session purge failed'),
    );
  void purge();
  const purgeTimer = setInterval(() => void purge(), 60 * 60 * 1000);
  purgeTimer.unref();

  const shutdown = (signal: string) => {
    clearInterval(purgeTimer);
    logger.info({ signal }, 'shutting down');
    server.close(() => {
      void db.end().finally(() => process.exit(0));
    });
    // Force exit if connections do not drain in time.
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

void main();
