ALTER TABLE advent_christmas_matching_entries ADD COLUMN story TEXT;
ALTER TABLE advent_christmas_matching_submission_entries ADD COLUMN story TEXT;
UPDATE advent_christmas_matching_submission_entries
SET story = (SELECT e.story FROM advent_christmas_matching_entries e
             WHERE e.anecdote_id = advent_christmas_matching_submission_entries.anecdote_id
               AND e.title = advent_christmas_matching_submission_entries.title);
