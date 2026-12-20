-- Expand the existing standard artwork choices without rewriting stored selections.
ALTER TABLE event_thumbnail_selection DROP CONSTRAINT event_thumbnail_selection_format_check;
ALTER TABLE event_thumbnail_selection ADD CONSTRAINT event_thumbnail_selection_format_check
    CHECK (format_key IS NULL OR (image_id IS NULL AND format_key IN
        ('cabaret', 'longform', 'freeform', 'match', 'catch', 'deplacement', 'custom', 'announcement', 'stage', 'training')));
