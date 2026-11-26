-- Dashboard user accounts and login sessions.

CREATE TABLE users (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email            TEXT        NOT NULL,
    password_hash    TEXT        NOT NULL,
    name             TEXT        NOT NULL,
    mobile           TEXT        NOT NULL,
    role             TEXT        NOT NULL,
    state_key        TEXT        NOT NULL,
    district         TEXT        NOT NULL DEFAULT '',
    employee_id      TEXT        NOT NULL,
    status           TEXT        NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'active', 'inactive', 'rejected')),
    failed_logins    INT         NOT NULL DEFAULT 0,
    locked_until     TIMESTAMPTZ,
    last_login_at    TIMESTAMPTZ,
    reviewed_by      BIGINT REFERENCES users (id),
    reviewed_at      TIMESTAMPTZ,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Emails are compared case-insensitively.
CREATE UNIQUE INDEX users_email_key ON users (lower(email));
CREATE INDEX users_state_status_idx ON users (state_key, status);

-- Only a SHA-256 hash of the session token is stored, so a database leak
-- doesn't expose usable session cookies.
CREATE TABLE sessions (
    token_hash    BYTEA       PRIMARY KEY,
    user_id       BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at    TIMESTAMPTZ NOT NULL,
    user_agent    TEXT        NOT NULL DEFAULT '',
    ip            TEXT        NOT NULL DEFAULT ''
);

CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);
