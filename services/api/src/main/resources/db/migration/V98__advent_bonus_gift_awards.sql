-- Store the gift awarded with the daily answer, independently of later quiz finalization.
ALTER TABLE advent_member_answers ADD COLUMN bonus_gift_name TEXT
    CHECK (bonus_gift_name IS NULL OR length(trim(bonus_gift_name)) > 0);
