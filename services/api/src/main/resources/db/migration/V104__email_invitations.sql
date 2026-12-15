CREATE TABLE email_invitations (
    id UUID PRIMARY KEY,
    membership_id UUID NOT NULL REFERENCES troupe_memberships(id) ON DELETE CASCADE,
    destination VARCHAR(100) NOT NULL,
    address_hash VARCHAR(64) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX email_invitation_expiry ON email_invitations(expires_at);
