# Duet LMS

A small, working Learning Management System prototype. Instructors create and
publish courses; students browse the catalog, enroll and drop courses. Built to
demonstrate a complete, tested, secured full-stack TypeScript application.

| Layer    | Technology                                                            |
| -------- | --------------------------------------------------------------------- |
| Frontend | React 19, React Router 8, Vite 8, TypeScript (strict)                 |
| Backend  | Node.js 22, Express 5, TypeScript (strict), Zod 4 validation          |
| Database | PostgreSQL 16, SQL migrations with `node-pg-migrate` (up and down)    |
| Auth     | Argon2id password hashing (`argon2`), server-side sessions in Postgres |
| Tests    | Vitest + Supertest (API, real DB), Testing Library (UI), Playwright (browser) |
| CI       | GitHub Actions: lint, type-check, build, audit, tests, browser tests  |

More detail: [Architecture](docs/ARCHITECTURE.md) ·
[Database & migrations](docs/DATABASE.md) · [Security](docs/SECURITY.md)

## Features

- **Accounts**: register as a student or an instructor, sign in, sign out.
  Sessions survive page reloads and are revoked server-side on sign-out.
- **Roles and permissions**: every rule is enforced by the API (the UI only
  hides what you can't use).
  - Instructors: create, edit, publish/unpublish and delete *their own*
    courses; set an optional capacity; see who is enrolled.
  - Students: browse and search the catalog, enroll, drop, see "My courses".
  - Anyone (signed out too): browse and search published courses.
- **Enrollment rules**: no double enrollment, no enrolling in drafts, capacity
  is never exceeded even when students race for the last seat (row lock), and
  an instructor cannot lower capacity below current enrollment.
- **Validation and errors**: every request body, query and id is validated;
  errors come back as `{ "error": { "code", "message", "details?" } }` with
  the right HTTP status, and the UI shows them next to the relevant field.
- **Responsive UI**: works from phone to desktop, keyboard accessible, light
  and dark themes.

## Prerequisites

- Node.js 22+ and npm 10+
- PostgreSQL 16 running locally (or in Docker) that you can create databases in

## Setup

```bash
git clone https://github.com/tnctest13-tnc/duet-coding-test.git
cd duet-coding-test
npm ci
```

### 1. Create local databases

Use your own local user and password; nothing is hard-coded in the project.

```bash
createdb lms_dev
createdb lms_test      # used by the test suite; it is wiped on every run
```

Using Docker instead (throwaway container):

```bash
docker run --name lms-pg -e POSTGRES_PASSWORD=choose-a-local-password \
  -p 5432:5432 -d postgres:16
docker exec lms-pg createdb -U postgres lms_dev
docker exec lms-pg createdb -U postgres lms_test
```

### 2. Configure environment

```bash
cp server/.env.example server/.env
cp server/.env.test.example server/.env.test
```

Edit both files and put in your connection strings. They are git-ignored.
For local plain-HTTP development set `COOKIE_SECURE=false` in `server/.env`.
All settings are validated at start-up; a missing or malformed value stops the
server with a clear message. See [Configuration](#configuration).

### 3. Migrate the database

```bash
npm run migrate:up           # applies all pending migrations to DATABASE_URL
```

### 4. Run in development

In two terminals:

```bash
npm run dev:server   # API on http://127.0.0.1:3000 (auto-reloads)
npm run dev:web      # UI on  http://localhost:5173 (proxies /api to the API)
```

Open <http://localhost:5173>, create an instructor account, add a course and
publish it, then sign out and create a student account to enroll.

## Running the tests

| Command               | What it runs                                                     |
| --------------------- | ---------------------------------------------------------------- |
| `npm test`            | All server and frontend tests                                    |
| `npm run test:server` | API unit + integration tests against `TEST_DATABASE_URL`         |
| `npm run test:web`    | React component and unit tests (jsdom, no server needed)         |
| `npm run test:e2e`    | Playwright browser tests against the production build            |
| `npm run lint`        | ESLint (zero warnings allowed)                                   |
| `npm run typecheck`   | `tsc --noEmit` for server, web and e2e (strict)                  |
| `npm run audit`       | `npm audit`, failing on moderate or higher                       |

Server tests rebuild the schema from the real migrations and refuse to run
against a database whose name does not end in `_test`.

Browser tests need a built app, a Chromium for Playwright and a disposable
database whose name ends in `_e2e` or `_test`:

```bash
createdb lms_e2e
npm run build
npx playwright install chromium
E2E_DATABASE_URL=postgres://USER:PASSWORD@127.0.0.1:5432/lms_e2e npm run test:e2e
```

They run each flow twice: on a desktop viewport and on a phone viewport.

## Production-style run

The API can serve the built frontend, so the whole app runs on one origin:

```bash
npm run build
cd server
NODE_ENV=production DATABASE_URL=... APP_ORIGINS=https://lms.example.com \
  WEB_DIST_DIR=../web/dist npm run migrate:prod -- up && \
NODE_ENV=production DATABASE_URL=... APP_ORIGINS=https://lms.example.com \
  WEB_DIST_DIR=../web/dist npm start
```

In production, put it behind an HTTPS reverse proxy and set `TRUST_PROXY_HOPS`
to the number of proxies so rate limiting sees real client addresses. Secure
cookies and HSTS are on by default when `NODE_ENV=production`. This prototype
has **not** been deployed anywhere.

## Configuration

All configuration comes from environment variables (validated with Zod in
`server/src/config.ts`):

| Variable                         | Default                                      | Purpose |
| -------------------------------- | -------------------------------------------- | ------- |
| `DATABASE_URL`                   | — (required)                                 | PostgreSQL connection string |
| `NODE_ENV`                       | `development`                                | `development`, `test` or `production` |
| `PORT` / `HOST`                  | `3000` / `127.0.0.1`                         | Where the API listens |
| `APP_ORIGINS`                    | `http://localhost:5173,http://localhost:3000`| Browser origins allowed to make state-changing requests |
| `SESSION_TTL_HOURS`              | `8`                                          | Session lifetime |
| `COOKIE_SECURE`                  | `true` in production, else `false`           | `Secure` flag on the session cookie, and HSTS |
| `TRUST_PROXY_HOPS`               | `0`                                          | Reverse proxies in front of the app |
| `AUTH_RATE_LIMIT_MAX`            | `20`                                         | Sign-in/registration attempts per IP per window |
| `AUTH_RATE_LIMIT_WINDOW_MINUTES` | `15`                                         | Rate-limit window |
| `WEB_DIST_DIR`                   | unset                                        | Serve the built SPA from this folder |
| `DATABASE_POOL_MAX`              | `10`                                         | Max DB connections |
| `LOG_LEVEL`                      | `info`                                       | Pino log level |

Test-only: `TEST_DATABASE_URL` (server tests), `E2E_DATABASE_URL` (browser tests).

## API reference

All endpoints are under `/api`; bodies are JSON.

| Method | Path                            | Who                     | Result |
| ------ | ------------------------------- | ----------------------- | ------ |
| GET    | `/health`                       | anyone                  | `{ status: "ok" }` (checks the DB) |
| POST   | `/auth/register`                | anyone                  | 201 `{ user }`, sets session cookie |
| POST   | `/auth/login`                   | anyone                  | 200 `{ user }`, sets session cookie |
| POST   | `/auth/logout`                  | anyone                  | 204, deletes the session |
| GET    | `/auth/me`                      | signed in               | `{ user }` or 401 |
| GET    | `/courses?search=&page=&pageSize=` | anyone               | published courses, paginated |
| GET    | `/courses/:id`                  | anyone*                 | `{ course }` (*drafts: owner and enrolled students only) |
| POST   | `/courses`                      | instructor              | 201 `{ course }` |
| PATCH  | `/courses/:id`                  | owning instructor       | `{ course }` |
| DELETE | `/courses/:id`                  | owning instructor       | 204 |
| GET    | `/courses/:id/enrollments`      | owning instructor       | `{ students }` roster |
| POST   | `/courses/:id/enrollment`       | student                 | 201 `{ course }` |
| DELETE | `/courses/:id/enrollment`       | student                 | 204 |
| GET    | `/me/courses`                   | instructor              | own courses incl. drafts |
| GET    | `/me/enrollments`               | student                 | enrolled courses |

Common error codes: `VALIDATION_ERROR` (400), `UNAUTHENTICATED` (401),
`INVALID_CREDENTIALS` (401), `FORBIDDEN` / `BAD_ORIGIN` (403), `NOT_FOUND`
(404), `EMAIL_TAKEN` / `ALREADY_ENROLLED` / `COURSE_FULL` / `CONFLICT` (409),
`PAYLOAD_TOO_LARGE` (413), `UNSUPPORTED_MEDIA_TYPE` (415), `RATE_LIMITED` (429).

## Project layout

```
server/            Express API
  migrations/      SQL migrations (up + down in each file)
  src/auth/        passwords, sessions, auth routes and guards
  src/courses/     course schemas, repository (SQL), service (rules), routes
  src/enrollments/ enrollment queries
  src/users/       user types and queries
  src/db/          pool, transactions, migration runner
  src/config.ts    environment validation
  src/security.ts  CSRF defences (origin check, JSON-only bodies)
  test/            unit + integration tests (real PostgreSQL)
web/               React SPA
  src/api/         typed API client
  src/auth/        auth context
  src/pages/       route pages
  src/components/  shared UI
  test/            component tests
e2e/               Playwright browser tests and their server bootstrap
docs/              architecture, database and security notes
.github/workflows/ CI
```

## Known limitations

See the "Limitations" sections in [Architecture](docs/ARCHITECTURE.md#limitations)
and [Security](docs/SECURITY.md#known-gaps). In short: anyone can register as an
instructor (no approval flow), there is no password reset or email verification
(no email service by design), course content is text only, and rate limiting is
in-memory (per process).
