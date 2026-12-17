CREATE TABLE advent_score_compensations (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    quiz_day INTEGER NOT NULL CHECK (quiz_day BETWEEN 1 AND 25),
    awarded_at TIMESTAMP WITH TIME ZONE NOT NULL,
    points INTEGER NOT NULL CHECK (points > 0),
    reason VARCHAR(160) NOT NULL CHECK (LENGTH(TRIM(reason)) > 0)
);
