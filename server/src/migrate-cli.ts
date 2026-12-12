/**
 * Usage: migrate-cli <up|down> [count]
 *   up            apply every pending migration
 *   up 1          apply the next migration only
 *   down          roll back the most recent migration (default count 1)
 *   down 2        roll back the two most recent migrations
 * Reads DATABASE_URL from the environment.
 */
import { migrate } from './db/migrate.js';

const [direction = 'up', countArg] = process.argv.slice(2);
if (direction !== 'up' && direction !== 'down') {
  console.error('Usage: migrate-cli <up|down> [count]');
  process.exit(2);
}
const count = countArg === undefined ? (direction === 'up' ? Infinity : 1) : Number(countArg);
if (!(count === Infinity || (Number.isInteger(count) && count > 0))) {
  console.error('count must be a positive whole number');
  process.exit(2);
}
const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set');
  process.exit(2);
}

const applied = await migrate(url, direction, count, (msg) => {
  if (/^(Migrating|MIGRATION|### MIGRATION)/i.test(msg)) console.error(msg);
});
console.error(
  applied.length === 0
    ? `No migrations to run (${direction}).`
    : `${direction === 'up' ? 'Applied' : 'Rolled back'}: ${applied.map((m) => m.name).join(', ')}`,
);
