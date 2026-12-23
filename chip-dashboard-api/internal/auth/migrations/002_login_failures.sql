-- Recent wrong passwords per account and client network, so that one network
-- guessing passwords can't lock the account's owner out from another one.
-- Replaces users.failed_logins / users.locked_until, which are no longer used;
-- they stay so that the previous release still runs if we roll back.

CREATE TABLE login_failures (
    user_id         BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    network         TEXT        NOT NULL,
    failures        INT         NOT NULL,
    last_failed_at  TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (user_id, network)
);

CREATE INDEX login_failures_last_idx ON login_failures (last_failed_at);
