CREATE TABLE public_event_thumbnails (
    event_id UUID PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
    image_bytes BYTEA NOT NULL CHECK (OCTET_LENGTH(image_bytes) BETWEEN 1 AND 524288)
);

CREATE TABLE public_category_thumbnails (
    category_id UUID PRIMARY KEY REFERENCES troupe_categories(id) ON DELETE CASCADE,
    image_bytes BYTEA NOT NULL CHECK (OCTET_LENGTH(image_bytes) BETWEEN 1 AND 524288)
);
