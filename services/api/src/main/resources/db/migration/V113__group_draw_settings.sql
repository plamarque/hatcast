-- Additive: existing events retain their effective draw rule (V108).
ALTER TABLE troupes ADD COLUMN draw_enabled_default BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE troupes ADD COLUMN draw_role_priority TEXT NOT NULL DEFAULT '[]';
