CREATE TABLE advent_christmas_matching_submission_entries (
    user_id UUID NOT NULL,
    session_id UUID NOT NULL,
    anecdote_id UUID NOT NULL,
    portrait_id UUID NOT NULL,
    title TEXT NOT NULL,
    portrait_name TEXT NOT NULL,
    portrait_ref VARCHAR(255) NOT NULL,
    PRIMARY KEY (user_id, session_id, anecdote_id),
    UNIQUE (user_id, session_id, portrait_id),
    FOREIGN KEY (user_id, session_id) REFERENCES advent_christmas_matching_submissions(user_id, session_id) ON DELETE CASCADE
);

INSERT INTO advent_christmas_matching_submission_entries
    (user_id, session_id, anecdote_id, portrait_id, title, portrait_name, portrait_ref)
SELECT s.user_id, s.session_id, e.anecdote_id, e.portrait_id, e.title, e.portrait_name, e.portrait_ref
FROM advent_christmas_matching_submissions s CROSS JOIN advent_christmas_matching_entries e
WHERE (SELECT COUNT(*) FROM advent_christmas_matching_entries) = 7;
