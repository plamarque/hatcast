-- Keep the previously published text as the single visible description.
-- Preserve the former internal text in the retired column for recovery.
UPDATE events
SET description = public_description, public_description = description
WHERE public_title IS NOT NULL AND public_description IS NOT NULL
  AND TRIM(public_description) <> '';
