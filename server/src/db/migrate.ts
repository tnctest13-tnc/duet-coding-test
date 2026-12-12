import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runner } from 'node-pg-migrate';

/** server/migrations, resolved the same way from src/db and dist/db. */
export const MIGRATIONS_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../migrations',
);

export function migrate(
  databaseUrl: string,
  direction: 'up' | 'down',
  count = Infinity,
  log: (msg: string) => void = () => undefined,
) {
  return runner({
    databaseUrl,
    dir: MIGRATIONS_DIR,
    direction,
    count,
    migrationsTable: 'pgmigrations',
    checkOrder: true,
    log,
  });
}
