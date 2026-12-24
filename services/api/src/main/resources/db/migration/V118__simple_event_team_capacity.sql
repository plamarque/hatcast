ALTER TABLE events ADD COLUMN simple_team_capacity INTEGER;
ALTER TABLE events ADD CONSTRAINT events_simple_team_capacity_check CHECK (simple_team_capacity IS NULL OR (simple_team_capacity BETWEEN 1 AND 100 AND manual_selection = TRUE AND participation_mode = 'AVAILABILITY' AND event_nature <> 'SHOW'));
