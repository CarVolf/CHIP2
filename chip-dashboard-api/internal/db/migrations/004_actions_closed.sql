-- Who marked an action as done, and when. Both are cleared if it is reopened.

ALTER TABLE actions
    ADD COLUMN closed_by BIGINT REFERENCES users (id),
    ADD COLUMN closed_at TIMESTAMPTZ;
