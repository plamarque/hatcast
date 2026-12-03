ALTER TABLE events ADD COLUMN public_title VARCHAR(255);
ALTER TABLE events ADD COLUMN public_description TEXT;
ALTER TABLE events ADD COLUMN public_location VARCHAR(512);
ALTER TABLE events ADD COLUMN public_starts_at TIMESTAMPTZ;

CREATE INDEX idx_events_public_agenda_order ON events(public_starts_at, id);
