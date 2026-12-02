package com.hatcast.api.advent

import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test
import org.mockito.Mockito.`when`
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.mock.mockito.MockBean
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.context.ActiveProfiles
import org.springframework.transaction.annotation.Transactional
import java.sql.Timestamp
import java.time.Instant
import java.util.UUID

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class AdventOperatorMetricsIntegrationTest {
    @Autowired lateinit var jdbc: JdbcTemplate
    @Autowired lateinit var metrics: AdventOperatorMetrics
    @MockBean lateinit var realClock: AdventRealClock

    @Test fun `snapshot reads persisted daily and bonus answers and excludes late points`() {
        val troupe = UUID.randomUUID(); val player = UUID.randomUUID(); val excludedA = UUID.randomUUID(); val excludedB = UUID.randomUUID()
        jdbc.update("INSERT INTO troupes (id, name, slug, created_at) VALUES (?, 'Fictif', ?, CURRENT_TIMESTAMP)", troupe, "metrics-$troupe")
        for (id in listOf(player, excludedA, excludedB)) {
            jdbc.update("INSERT INTO users (id, google_sub, slug, created_at, updated_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", id, "metrics-$id", "metrics-$id")
        }
        jdbc.update("INSERT INTO troupe_memberships (id, troupe_id, user_id, status, baseline_role, display_name, created_at, updated_at) VALUES (?, ?, ?, 'ACTIVE', 'MEMBER', 'Fictif', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", UUID.randomUUID(), troupe, player)
        for (day in 1..2) jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) SELECT ?, 'Fictif', 'A', 'B', 'C', 0 WHERE NOT EXISTS (SELECT 1 FROM advent_quizzes WHERE quiz_day = ?)", day, day)
        jdbc.update("INSERT INTO advent_bonus_quizzes (quiz_day, character_key, display_name, statement_0, statement_1, statement_2, false_choice) SELECT 1, ?, 'Bonus fictif', 'A', 'B', 'C', 0 WHERE NOT EXISTS (SELECT 1 FROM advent_bonus_quizzes WHERE quiz_day = 1)", "fixture-$troupe")
        val answered = Timestamp.from(Instant.parse("2026-12-01T10:00:00Z"))
        val reveal = Timestamp.from(Instant.parse("2026-12-01T23:00:00Z"))
        jdbc.update("INSERT INTO advent_member_answers (user_id, quiz_day, answer_id, choice, correct_choice, answered_at, reveal_at, late) VALUES (?, 1, ?, 0, 0, ?, ?, FALSE)", player, UUID.randomUUID(), answered, reveal)
        jdbc.update("INSERT INTO advent_bonus_answers (user_id, quiz_day, answer_id, choice, correct_choice, answered_at, reveal_at, late) VALUES (?, 1, ?, 0, 0, ?, ?, FALSE)", player, UUID.randomUUID(), answered, reveal)
        jdbc.update("INSERT INTO advent_member_answers (user_id, quiz_day, answer_id, choice, correct_choice, answered_at, reveal_at, late) VALUES (?, 2, ?, 0, 0, ?, ?, TRUE)", player, UUID.randomUUID(), answered, reveal)
        `when`(realClock.instant()).thenReturn(Instant.parse("2026-12-03T12:00:00Z"))
        val result = metrics.snapshot(troupe, setOf(excludedA, excludedB))
        val actual = result.players.single()
        assertEquals(22, actual.score)
        assertEquals(2, actual.daysAnswered)
        assertEquals(2, actual.longestDayStreak)
        assertEquals(1, result.activeMembers)
        assertEquals(1, result.days[0].respondents)
        assertEquals(1, result.days[0].solvedRevealed)
        assertEquals(1, result.days[1].respondents)
    }
}
