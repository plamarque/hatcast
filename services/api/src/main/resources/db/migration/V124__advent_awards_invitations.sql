CREATE TABLE advent_awards_invitations (
    user_id UUID PRIMARY KEY REFERENCES users(id),
    attempted_at TIMESTAMP WITH TIME ZONE NOT NULL
);
