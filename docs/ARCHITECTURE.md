# Architecture and decisions

## Overview

```
Browser ──▶ React SPA (Vite build)
             │  fetch('/api/…', same origin, HttpOnly session cookie)
             ▼
          Express API ──▶ PostgreSQL 16
          routes → service (rules, transactions) → repository (SQL)
```

An npm-workspaces monorepo with two packages, `server` and `web`, plus
repository-level lint, browser tests and CI. In development Vite proxies `/api`
to the API; in production the API serves the built SPA. Either way the browser
only ever talks to one origin, so no CORS is needed or enabled.

### Backend layering

| Layer        | Files                          | Responsibility |
| ------------ | ------------------------------ | -------------- |
| Routes       | `*/routes.ts`                  | HTTP only: parse/validate input, call a service, shape the response |
| Services     | `courses/service.ts`           | Business rules: ownership, visibility, capacity; owns transactions |
| Repositories | `*/repository.ts`, `sessions.ts` | Parameterised SQL, row → API object mapping |
| Cross-cutting| `app.ts`, `security.ts`, `lib/` | Helmet, CSRF checks, logging, error handling, validation helper |

`createApp({ db, config, logger })` takes its dependencies as arguments, so the
tests build a real app against a test database without globals or mocks.

### Frontend structure

- `api/client.ts`: one typed function per endpoint, converting error bodies
  into `ApiError` (with field-level messages).
- `auth/AuthContext.tsx`: current user, sign-in/out; checks `/auth/me` on load.
- `pages/*`: one component per route; `components/*`: shared UI.
- `useAsync`: tiny data-loading hook that ignores stale responses.
- Plain CSS with custom properties; no inline styles, so the strict
  Content-Security-Policy (`style-src 'self'`) needs no exceptions.

## Decisions and why

| Decision | Why | Alternatives considered |
| --- | --- | --- |
| **Server-side sessions** (random 256-bit token in an HttpOnly cookie, SHA-256 of it in Postgres) | Real sign-out and revocation, nothing secret in the browser's JS, no signing key to manage or leak | JWTs: stateless but can't be revoked before expiry and add a signing secret; Passport/Lucia: more surface than this needs |
| **Argon2id** via the maintained `argon2` package | Current OWASP first choice; parameters are stored in each hash so they can be raised later, and hashes are upgraded on next login | bcrypt (72-byte limit), scrypt |
| **Express 5** | Native async error handling (rejected promises reach the error handler), mature middleware (Helmet, rate limiting) | Fastify (also good; Express was required) |
| **Zod 4** at every boundary | One schema gives runtime validation, normalisation (trim, lower-case email) and TypeScript types; `strictObject` rejects unknown keys (no mass assignment) | Joi, class-validator |
| **`pg` + hand-written SQL** in repositories | The data model is small; SQL stays explicit and reviewable; every query is parameterised | Prisma/Drizzle/Knex: extra abstraction and build steps for little gain here |
| **`node-pg-migrate` with plain `.sql` files** | Maintained, supports up *and* down, locks during migration, tracks applied migrations in a table; SQL files are readable by anyone | Knex migrations, Prisma migrate (no down migrations) |
| **Integrity in the database too** | Enums, `CHECK` constraints, unique index on email, composite primary key on enrollments, `ON DELETE CASCADE`: the DB stays consistent even if app code has a bug | App-only checks |
| **Row lock (`SELECT … FOR UPDATE`) for enrollment** | Serialises enrollments per course so capacity can never be exceeded under concurrency (tested with 6 parallel requests for 2 seats) | Serializable isolation + retries; a counter column |
| **Public catalog** | Browsing should not require an account; enrollment does | Auth-only catalog |
| **Drafts 404 for non-owners** | Doesn't reveal that an unpublished course exists; enrolled students keep access if a course is unpublished later | 403 |
| **React Router (declarative)** | Simple route table, no data-router machinery needed | TanStack Router |
| **Vitest everywhere** | One test runner and config style for server and web; fast | Jest |
| **Playwright** for browser tests, desktop and phone viewports | Real browser, real build, real database; checks the responsive layout too | Cypress |
| **TypeScript 6.0** | TypeScript 7 (native compiler) is out, but `typescript-eslint` does not support it yet, so the project pins 6.0.x to keep type-aware linting working | TS 7 without ESLint type support |

## Data model

```
users (id, email unique lower-case, name, password_hash, role student|instructor, created_at)
sessions (token_hash PK, user_id → users, created_at, expires_at)
courses (id, instructor_id → users, title, description, capacity null|1..10000,
         status draft|published, created_at, updated_at)
enrollments (course_id → courses, student_id → users, created_at, PK(course_id, student_id))
```

See [DATABASE.md](DATABASE.md) for migrations and rollback.

## Testing strategy

| Level | Where | What it proves |
| --- | --- | --- |
| Unit | `server/test/unit`, `web/test/units.test.ts` | Config parsing, schemas, hashing, token generation, LIKE escaping, client error mapping, form validation |
| API integration | `server/test/integration` | Every endpoint's success and failure paths against a real PostgreSQL 16, built from the real migrations: auth, roles, ownership, validation, concurrency, CSRF checks, headers, rate limiting, migration rollback |
| Component | `web/test/pages.test.tsx` | Pages with a mocked `fetch`: sign-in/up, guards, catalog, enroll/drop, course create/edit/delete, error display, XSS-safe rendering |
| Browser (E2E) | `e2e/lms.spec.ts` | Full journeys in Chromium on desktop and phone viewports against the production build |

Tests never mock the database; they refuse to run against a database whose
name does not end in `_test` (or `_e2e` for browser tests), because they wipe it.

## Limitations

- **Instructor sign-up is self-service.** A real deployment would need an
  invitation or approval flow (or an admin role) for instructors.
- **No password reset or email verification**: these need an email service,
  which was out of scope by design.
- **Courses are metadata only** (title, description, capacity, status): no
  lessons, materials, grading or progress tracking.
- **Rate limiting is in-memory**, so limits are per process and reset on
  restart. Multiple instances would need a shared store (e.g. Redis).
- **Pagination is offset-based**, fine at prototype scale.
- **No admin interface**, no account deletion or profile editing.
- **Browser tests run in CI only** when the development machine cannot
  download a Playwright browser (as in the environment this was built in).
