-- Association consultations are independent of events, seasons and roles.
CREATE TABLE polls (
    id UUID NOT NULL PRIMARY KEY,
    troupe_id UUID NOT NULL REFERENCES troupes(id) ON DELETE CASCADE,
    question VARCHAR(500) NOT NULL,
    multiple_choices BOOLEAN NOT NULL,
    deadline TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    closed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_polls_troupe_deadline ON polls (troupe_id, deadline);

CREATE TABLE poll_choices (
    poll_id UUID NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
    id UUID NOT NULL,
    label VARCHAR(255) NOT NULL,
    position INTEGER NOT NULL,
    PRIMARY KEY (poll_id, id),
    UNIQUE (poll_id, position)
);

-- The account identity remains stable when an external contact is relinked.
-- Current membership is checked on every authorized request.
CREATE TABLE poll_responses (
    poll_id UUID NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
    respondent_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (poll_id, respondent_user_id)
);

CREATE TABLE poll_response_choices (
    poll_id UUID NOT NULL,
    respondent_user_id UUID NOT NULL,
    choice_id UUID NOT NULL,
    PRIMARY KEY (poll_id, respondent_user_id, choice_id),
    FOREIGN KEY (poll_id, respondent_user_id)
        REFERENCES poll_responses(poll_id, respondent_user_id) ON DELETE CASCADE,
    FOREIGN KEY (poll_id, choice_id)
        REFERENCES poll_choices(poll_id, id) ON DELETE CASCADE
);

CREATE INDEX idx_poll_response_choices_count ON poll_response_choices(poll_id, choice_id);

-- Isolate new audit actions from historical AuditActionType readers.
-- Voting audit records never identify the respondent or their selections.
CREATE TABLE poll_audit (
    id UUID NOT NULL PRIMARY KEY,
    poll_id UUID NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
    action VARCHAR(16) NOT NULL CHECK (action IN ('CREATED', 'RESPONDED', 'CLOSED')),
    actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    occurred_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CHECK (action <> 'RESPONDED' OR actor_user_id IS NULL)
);
