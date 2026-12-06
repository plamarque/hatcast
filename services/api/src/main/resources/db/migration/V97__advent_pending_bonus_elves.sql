-- An assigned elf can be revealed while its quiz content is still in preparation.
ALTER TABLE advent_bonus_quizzes ALTER COLUMN statement_0 DROP NOT NULL;
ALTER TABLE advent_bonus_quizzes ALTER COLUMN statement_1 DROP NOT NULL;
ALTER TABLE advent_bonus_quizzes ALTER COLUMN statement_2 DROP NOT NULL;
ALTER TABLE advent_bonus_quizzes ALTER COLUMN false_choice DROP NOT NULL;

ALTER TABLE advent_bonus_quizzes ADD CONSTRAINT advent_bonus_quiz_content_complete CHECK (
    (
        false_choice IS NULL AND portrait_ref IS NOT NULL AND length(trim(portrait_ref)) > 0
        AND statement_0 IS NULL AND statement_1 IS NULL AND statement_2 IS NULL
        AND explanation IS NULL AND story_0 IS NULL AND story_1 IS NULL AND story_2 IS NULL
    ) OR (
        false_choice IS NOT NULL
        AND statement_0 IS NOT NULL AND statement_1 IS NOT NULL AND statement_2 IS NOT NULL
    )
);
