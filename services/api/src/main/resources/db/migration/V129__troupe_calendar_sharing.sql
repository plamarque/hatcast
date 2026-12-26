ALTER TABLE troupe_google_calendar_grants ADD COLUMN sharing_allowed BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE troupe_calendar_sync (
    troupe_id UUID PRIMARY KEY REFERENCES troupes(id),
    owner_subject VARCHAR(255) NOT NULL,
    calendar_id VARCHAR(1024) UNIQUE,
    sync_state VARCHAR(32) NOT NULL
);

CREATE TABLE troupe_calendar_readers (
    troupe_id UUID NOT NULL REFERENCES troupe_calendar_sync(troupe_id),
    user_id UUID NOT NULL,
    account_subject VARCHAR(255) NOT NULL,
    account_identifier VARCHAR(320) NOT NULL,
    wanted BOOLEAN NOT NULL,
    confirmed BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (troupe_id, user_id),
    UNIQUE (troupe_id, account_subject),
    UNIQUE (troupe_id, account_identifier)
);

CREATE TABLE troupe_calendar_events (
    troupe_id UUID NOT NULL REFERENCES troupe_calendar_sync(troupe_id),
    event_id UUID NOT NULL,
    PRIMARY KEY (troupe_id, event_id)
);
