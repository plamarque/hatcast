CREATE TABLE google_calendar_grants (
    user_id UUID NOT NULL PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    encrypted_refresh_token TEXT NOT NULL,
    account_identifier VARCHAR(320),
    account_subject VARCHAR(255) NOT NULL,
    authorization_expired BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE google_calendar_locks (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    oauth_generation BIGINT NOT NULL DEFAULT 0
);
