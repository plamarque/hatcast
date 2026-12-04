ALTER TABLE event_thumbnail_selection ADD COLUMN format_key VARCHAR(16);
ALTER TABLE event_thumbnail_selection ADD CONSTRAINT event_thumbnail_selection_format_check
    CHECK (format_key IS NULL OR (image_id IS NULL AND format_key IN ('cabaret', 'longform', 'freeform', 'match', 'catch', 'deplacement', 'custom')));
