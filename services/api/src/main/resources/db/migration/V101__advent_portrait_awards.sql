CREATE TABLE advent_portrait_awards (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    quiz_day INTEGER NOT NULL CHECK (quiz_day BETWEEN 1 AND 24),
    awarded_at TIMESTAMP WITH TIME ZONE NOT NULL
);
