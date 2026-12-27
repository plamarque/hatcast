-- Operator import: one complete, private film per account and calendar gift.
CREATE TABLE advent_personal_films (
    user_id UUID PRIMARY KEY REFERENCES users(id),
    quiz_day INTEGER NOT NULL CHECK (quiz_day BETWEEN 1 AND 24),
    bonus BOOLEAN NOT NULL,
    display_name VARCHAR(255) NOT NULL CHECK (TRIM(display_name) <> ''),
    publish_at TIMESTAMP WITH TIME ZONE NOT NULL CHECK (
        publish_at >= TIMESTAMP WITH TIME ZONE '2026-12-28 00:00:00+01:00' AND
        publish_at <  TIMESTAMP WITH TIME ZONE '2027-01-06 00:00:00+01:00'
    ),
    content BYTEA NOT NULL CHECK (OCTET_LENGTH(content) BETWEEN 12 AND 33554432),
    attempted_at TIMESTAMP WITH TIME ZONE,
    UNIQUE (quiz_day, bonus)
);
