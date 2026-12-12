# Security

How this prototype defends against common web application risks (mapped to the
OWASP Top 10), and what it deliberately does not cover.

## Controls

| Risk | Control | Where | Tested in |
| --- | --- | --- | --- |
| Broken access control | Role checks (`requireRole`) and ownership checks inside a transaction for every write; drafts return 404 to non-owners; roster only for the owning instructor | `auth/middleware.ts`, `courses/service.ts` | `courses.test.ts`, `enrollments.test.ts`, e2e |
| Mass assignment | `z.strictObject` rejects unknown fields (e.g. `instructorId`, `role` changes, `isAdmin`); updatable columns come from a fixed allow-list | `*/schemas.ts`, `courses/repository.ts` | `auth.test.ts`, `courses.test.ts` |
| Password storage | Argon2id, 19 MiB / 2 iterations / 1 lane (OWASP minimum), per-hash salt, automatic rehash when parameters change; malformed hashes fail closed | `auth/password.ts` | `crypto.test.ts`, `auth.test.ts` |
| Password policy | 10–128 characters (NIST 800-63B length-based); upper bound limits hashing cost | `auth/schemas.ts` | `schemas.test.ts` |
| Account enumeration | Identical 401 for unknown email and wrong password, with a dummy hash verification so timing matches | `auth/routes.ts` | `auth.test.ts` |
| Brute force | Rate limit on register and login (20 per 15 min per IP by default) | `auth/routes.ts` | `auth.test.ts` |
| Session theft | 256-bit random token; only its SHA-256 is stored (a DB leak does not leak sessions); cookie is `HttpOnly`, `SameSite=Strict`, `Secure` in production; 8-hour expiry; new token on every sign-in; server-side revocation on sign-out; malformed tokens rejected before any DB lookup | `auth/sessions.ts`, `auth/middleware.ts` | `auth.test.ts`, e2e (cookie not readable from JS) |
| CSRF | Three layers: `SameSite=Strict` cookie; state-changing requests with a foreign `Origin` or `Sec-Fetch-Site: cross-site` get 403; bodies must be `application/json` (HTML forms can't send that cross-site without a CORS preflight, and CORS is not enabled) | `security.ts` | `security.test.ts` |
| SQL injection | Every query is parameterised; search text has LIKE wildcards escaped | repositories | `security.test.ts`, `crypto.test.ts` |
| XSS | React escapes all text; no `dangerouslySetInnerHTML`; strict CSP (`default-src 'self'`, no inline scripts or styles, `object-src 'none'`) | `app.ts`, web | `security.test.ts`, `pages.test.tsx` |
| Clickjacking | `frame-ancestors 'none'` and `X-Frame-Options` | `app.ts` (Helmet) | `security.test.ts` |
| Open redirect | Post-login redirect only follows same-app paths (`/…`, not `//…`) | `pages/AuthPages.tsx` | — |
| Security misconfiguration | Helmet headers; `X-Powered-By` removed; `Cache-Control: no-store` on API responses; HSTS and `upgrade-insecure-requests` only when served over HTTPS; config validated at start-up | `app.ts`, `config.ts` | `security.test.ts`, `config.test.ts` |
| Error leakage | Unexpected errors return a generic 500; details go to the server log only; malformed JSON → 400, oversized body → 413 (100 KB limit) | `app.ts` | `security.test.ts` |
| Sensitive data in logs | Access log records method, path, status and duration only: no bodies, cookies or query strings | `app.ts` | — |
| Secrets | No credentials in the repository. All configuration comes from environment variables; `.env` files are git-ignored and only `*.example` templates are committed. CI uses throwaway PostgreSQL service containers with trust auth, so no password is stored anywhere | `config.ts`, `.gitignore`, `ci.yml` | — |
| Vulnerable dependencies | `npm audit --audit-level=moderate` runs in CI and fails the build | `ci.yml` | CI |
| Data integrity | DB-level enums, CHECK constraints, unique email, foreign keys, composite PK on enrollments; capacity enforced under a row lock | migrations, `courses/service.ts` | `migrations.test.ts`, `enrollments.test.ts` |

## Dependency audit

At the time of the pull request, `npm audit` reported **0 vulnerabilities**
across all 3 packages (production and development dependencies). CI re-runs the
audit on every pull request.

## Known gaps

These are acceptable for a prototype but should be addressed before real use:

- **Anyone can register as an instructor.** Add an approval or invitation flow.
- **No email verification or password reset** (no email service by design).
- **Rate limiting is per process and in memory.** Use a shared store with
  several instances, and consider per-account lockout as well as per-IP.
- **Registration reveals whether an email is taken** (409). This is common UX;
  it is rate-limited, but a stricter design would always answer "check your
  email".
- **Instructors see enrolled students' email addresses** on the roster.
- **Sessions are not bound to a device** and there is no "sign out everywhere".
- **No audit log** of administrative actions.
- **Dependabot or similar** is not configured; consider enabling automated
  dependency update PRs.

## Reporting

This is a test repository. Please open an issue for anything you find.
