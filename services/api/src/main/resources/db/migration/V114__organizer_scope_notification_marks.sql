-- Existing event marks keep their original keys, timestamps and cascade behavior.
ALTER TABLE notification_reminder_marks ALTER COLUMN event_id DROP NOT NULL;
ALTER TABLE notification_reminder_marks ADD COLUMN season_id UUID REFERENCES seasons (id) ON DELETE CASCADE;
ALTER TABLE notification_reminder_marks ADD COLUMN troupe_id UUID REFERENCES troupes (id) ON DELETE CASCADE;

-- Only one scope per mark. Non-event scopes are reserved for one-shot organizer grants.
ALTER TABLE notification_reminder_marks ADD CONSTRAINT ck_notification_reminder_mark_scope CHECK (
    (event_id IS NOT NULL AND season_id IS NULL AND troupe_id IS NULL)
    OR (
        event_id IS NULL AND intent = 'ORGANIZER_SCOPE_GRANTED'
        AND reminder_window = 'ONCE' AND reminder_civil_date = DATE '1970-01-01'
        AND ((season_id IS NOT NULL AND troupe_id IS NULL) OR (season_id IS NULL AND troupe_id IS NOT NULL))
    )
);

CREATE UNIQUE INDEX uq_notification_reminder_marks_season_grant
    ON notification_reminder_marks (season_id, user_id);
CREATE UNIQUE INDEX uq_notification_reminder_marks_troupe_grant
    ON notification_reminder_marks (troupe_id, user_id);
