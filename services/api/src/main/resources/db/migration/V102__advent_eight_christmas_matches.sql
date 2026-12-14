ALTER TABLE advent_christmas_matching_submissions
    ADD COLUMN correct_count_v2 INTEGER CHECK (correct_count_v2 BETWEEN 0 AND 8);

UPDATE advent_christmas_matching_submissions SET correct_count_v2 = correct_count;

ALTER TABLE advent_christmas_matching_submissions ALTER COLUMN correct_count_v2 SET NOT NULL;
ALTER TABLE advent_christmas_matching_submissions DROP COLUMN correct_count;
ALTER TABLE advent_christmas_matching_submissions RENAME COLUMN correct_count_v2 TO correct_count;
