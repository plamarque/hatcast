CREATE TABLE troupe_thumbnail_library (
    id UUID PRIMARY KEY,
    troupe_id UUID NOT NULL REFERENCES troupes(id) ON DELETE CASCADE,
    name VARCHAR(60) NOT NULL,
    image_bytes BYTEA CHECK (OCTET_LENGTH(image_bytes) BETWEEN 1 AND 524288),
    CONSTRAINT troupe_thumbnail_library_scope UNIQUE (troupe_id, id)
);

CREATE INDEX troupe_thumbnail_library_troupe_idx ON troupe_thumbnail_library(troupe_id, name);

CREATE TABLE event_thumbnail_selection (
    event_id UUID PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
    troupe_id UUID NOT NULL,
    image_id UUID,
    FOREIGN KEY (troupe_id, image_id) REFERENCES troupe_thumbnail_library(troupe_id, id) ON DELETE CASCADE
);

INSERT INTO troupe_thumbnail_library(id, troupe_id, name)
SELECT 'e767c113-c6fc-4ed1-8cbd-a64ab55ba20d', id, 'Cabaret à l’Apérock'
FROM troupes
WHERE slug = 'la-malice';
