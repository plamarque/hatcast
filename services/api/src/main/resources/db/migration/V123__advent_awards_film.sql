CREATE TABLE advent_awards_film (
    film_id UUID NOT NULL,
    part_number INTEGER NOT NULL,
    content BYTEA NOT NULL,
    PRIMARY KEY (film_id, part_number)
);
ALTER TABLE advent_member_lock ADD COLUMN film_id UUID;
ALTER TABLE advent_member_lock ADD COLUMN film_size INTEGER;
ALTER TABLE advent_member_lock ADD COLUMN film_upload UUID;
ALTER TABLE advent_member_lock ADD COLUMN film_upload_size INTEGER;
ALTER TABLE advent_member_lock ADD COLUMN film_previewed BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE advent_member_lock SET awards_published = FALSE;
