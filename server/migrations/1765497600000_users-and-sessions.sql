-- Up Migration
-- Accounts and server-side sessions.
-- gen_random_uuid() is built into PostgreSQL 13+, so no extension is required.

CREATE TYPE user_role AS ENUM ('student', 'instructor');

CREATE TABLE users (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text        NOT NULL,
  name          text        NOT NULL,
  password_hash text        NOT NULL,
  role          user_role   NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_email_lowercase CHECK (email = lower(email)),
  CONSTRAINT users_email_length CHECK (char_length(email) BETWEEN 3 AND 254),
  CONSTRAINT users_name_length CHECK (char_length(name) BETWEEN 1 AND 100)
);

CREATE UNIQUE INDEX users_email_key ON users (email);

-- Only a SHA-256 digest of each session token is stored. The raw token lives
-- in the user's HttpOnly cookie, so a database leak does not leak sessions.
CREATE TABLE sessions (
  token_hash bytea       PRIMARY KEY,
  user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE INDEX sessions_user_id_idx ON sessions (user_id);
CREATE INDEX sessions_expires_at_idx ON sessions (expires_at);

-- Down Migration
DROP TABLE sessions;
DROP TABLE users;
DROP TYPE user_role;
