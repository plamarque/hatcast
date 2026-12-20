-- Additive compatibility defaults preserve existing show behaviour and old writers.
ALTER TABLE events ADD COLUMN event_nature VARCHAR(32) NOT NULL DEFAULT 'SHOW';
ALTER TABLE events ADD COLUMN participation_mode VARCHAR(32) NOT NULL DEFAULT 'SELECTION';
ALTER TABLE events ADD COLUMN draw_enabled BOOLEAN NOT NULL DEFAULT TRUE;

-- Legacy writers may still change a survey's format or offered roles. Keep
-- their stored selection default and resolve empty surveys at read time.
