-- Actions raised from critical alerts (previously kept in memory only).

CREATE TABLE actions (
    id               TEXT        PRIMARY KEY,
    state_key        TEXT        NOT NULL,
    program          TEXT        NOT NULL,
    indicator        TEXT        NOT NULL,
    geography_name   TEXT        NOT NULL,
    geography_level  TEXT        NOT NULL,
    geography_value  TEXT        NOT NULL DEFAULT '',
    initiated_on     DATE        NOT NULL,
    expected_by      DATE        NOT NULL,
    target           TEXT        NOT NULL DEFAULT '',
    responsible      TEXT        NOT NULL,
    types            TEXT[]      NOT NULL,
    other_text       TEXT        NOT NULL DEFAULT '',
    status           TEXT        NOT NULL DEFAULT 'open',
    created_by       BIGINT      NOT NULL REFERENCES users (id),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (expected_by >= initiated_on)
);

CREATE INDEX actions_state_created_idx ON actions (state_key, created_at DESC);
