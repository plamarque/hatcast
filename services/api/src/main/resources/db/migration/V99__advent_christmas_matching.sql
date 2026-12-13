CREATE TABLE advent_christmas_matching_entries (
    anecdote_id UUID PRIMARY KEY,
    portrait_id UUID NOT NULL UNIQUE,
    title TEXT NOT NULL UNIQUE CHECK (length(trim(title)) > 0),
    portrait_name TEXT NOT NULL UNIQUE CHECK (length(trim(portrait_name)) > 0),
    portrait_ref VARCHAR(255) NOT NULL UNIQUE
);

CREATE TABLE advent_christmas_matching_submissions (
    user_id UUID NOT NULL REFERENCES users(id),
    session_id UUID NOT NULL,
    pairs TEXT NOT NULL,
    correct_count INTEGER NOT NULL CHECK (correct_count BETWEEN 0 AND 7),
    PRIMARY KEY (user_id, session_id)
);
