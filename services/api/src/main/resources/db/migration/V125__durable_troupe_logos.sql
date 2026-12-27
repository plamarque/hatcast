CREATE TABLE troupe_logo_files (
    storage_key VARCHAR(512) PRIMARY KEY,
    image_bytes BYTEA NOT NULL CHECK (OCTET_LENGTH(image_bytes) BETWEEN 1 AND 2097152)
);
