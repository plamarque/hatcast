ALTER TABLE troupes ADD COLUMN google_calendar_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE troupes ADD COLUMN google_calendar_generation BIGINT NOT NULL DEFAULT 0;
ALTER TABLE google_calendar_grants ADD COLUMN titles_allowed BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE troupe_google_calendar_grants (
    troupe_id UUID PRIMARY KEY REFERENCES troupes(id) ON DELETE CASCADE,
    admin_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    account_subject VARCHAR(255) NOT NULL,
    account_identifier VARCHAR(320) NOT NULL,
    encrypted_refresh_token TEXT NOT NULL
);
