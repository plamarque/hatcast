-- Historical groups and legacy clients retain the original show-enabled defaults.
ALTER TABLE troupes ADD COLUMN creation_profile VARCHAR(24) NOT NULL DEFAULT 'SHOW_TROUPE';
ALTER TABLE troupes ADD COLUMN spectacles_enabled BOOLEAN NOT NULL DEFAULT TRUE;
