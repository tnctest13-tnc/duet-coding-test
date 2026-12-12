# Database and migrations

PostgreSQL 16. Schema changes are versioned SQL files in `server/migrations/`,
applied with [`node-pg-migrate`](https://salsita.github.io/node-pg-migrate/).
Each file holds both directions:

```sql
-- Up Migration
CREATE TABLE …;

-- Down Migration
DROP TABLE …;
```

Applied migrations are recorded in the `pgmigrations` table. Each migration
runs in its own transaction, and the runner takes an advisory lock so two
deploys cannot migrate at the same time.

## Current migrations

| File | Creates |
| ---- | ------- |
| `1765497600000_users-and-sessions.sql` | `user_role` enum, `users`, `sessions` |
| `1765497600001_courses-and-enrollments.sql` | `course_status` enum, `courses`, `enrollments` |

## Commands

Run from the repository root (they read `DATABASE_URL`, and `server/.env` if present):

| Command | Effect |
| ------- | ------ |
| `npm run migrate:up` | Apply all pending migrations |
| `npm run migrate -w server -- up 1` | Apply only the next migration |
| `npm run migrate:down` | Roll back the most recent migration |
| `npm run migrate -w server -- down 2` | Roll back the two most recent migrations |
| `npm run migrate:create -w server -- add-lessons` | Create a new timestamped `.sql` migration |
| `cd server && npm run migrate:prod -- up` | Same runner from the compiled build (no dev tools needed) |

## Rolling back

1. **Find what is applied:** `SELECT name, run_on FROM pgmigrations ORDER BY id;`
2. **Back up first** if the data matters: `pg_dump "$DATABASE_URL" > backup.sql`.
   Down migrations here *drop* tables, so rolling back deletes that data.
3. **Roll back** the number of steps you need, e.g. `npm run migrate:down`.
4. **Deploy the matching code**: the application expects the schema of the
   commit it was built from. Roll the code back together with the schema.
5. **Re-apply** later with `npm run migrate:up`.

Rollback is tested automatically:

- `server/test/integration/migrations.test.ts` rolls back one step, then all
  the way to an empty schema (checking tables *and* enum types are gone), then
  re-applies everything.
- CI runs `migrate:up`, `down 2`, `migrate:up` against a fresh PostgreSQL 16
  before the test suite.

## Writing new migrations

- Never edit a migration that has been applied anywhere shared; add a new one.
  The runner checks file order (`checkOrder`) and fails on out-of-order files.
- Always write the down section, and make it the exact inverse of up.
- Prefer additive, backwards-compatible changes (add a nullable column, deploy
  code, backfill, then tighten) so code and schema can be rolled back
  independently.
- Keep integrity rules in the database (constraints, foreign keys) as well as
  in the application.

## Test databases

The test suites drop and recreate the `public` schema of their database and
rebuild it from these migrations. As a safety net they refuse to run unless the
database name ends in `_test` (`TEST_DATABASE_URL`) or `_e2e`/`_test`
(`E2E_DATABASE_URL`).
