package com.hatcast.api.advent

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import org.springframework.http.HttpStatus
import org.springframework.web.server.ResponseStatusException
import org.springframework.transaction.annotation.Transactional
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID

data class OperatorDay(val day: Int, val respondents: Int, val activeMembers: Int, val solvedRevealed: Int?)
data class OperatorPlayer(val id: UUID, val name: String, val score: Int, val daysAnswered: Int, val longestDayStreak: Int)
data class OperatorSnapshot(val generatedAt: Instant, val activeMembers: Int, val reminderSubscribers: Int, val days: List<OperatorDay>, val players: List<OperatorPlayer>)

/** A single lock and real clock provide a coherent snapshot; never expose raw answer rows. */
@Service
class AdventOperatorMetrics(private val jdbc: JdbcTemplate, private val clock: AdventRealClock) {
    @Transactional
    fun snapshot(troupe: UUID, excluded: Set<UUID>): OperatorSnapshot {
        jdbc.queryForObject("SELECT id FROM advent_member_lock WHERE id = 1 FOR UPDATE", Int::class.java)
        val now = clock.instant()
        if (excluded.size != 2 || excluded.any { jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE id = ?", Int::class.java, it) != 1 })
            throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE)
        val members = jdbc.query("SELECT m.user_id, m.display_name FROM troupe_memberships m JOIN users u ON u.id = m.user_id WHERE m.troupe_id = ? AND m.status = 'ACTIVE' AND m.baseline_role <> 'EXTERNE'", { rs, _ -> RankingMember(UUID.fromString(rs.getString(1)), rs.getString(2)) }, troupe)
        val answers = jdbc.query("""SELECT user_id, quiz_day, choice, correct_choice, reveal_at, answered_at, late, FALSE AS is_bonus, bonus_gift_name
            FROM advent_member_answers
            UNION ALL
            SELECT user_id, quiz_day, choice, correct_choice, reveal_at, answered_at, late, TRUE AS is_bonus, NULL
            FROM advent_bonus_answers""", { rs, _ ->
            val late = rs.getBoolean(7)
            MetricAnswer(RankingAnswer(UUID.fromString(rs.getString(1)), rs.getInt(2), rs.getInt(3) == rs.getInt(4),
                rs.getTimestamp(5).toInstant(), rs.getTimestamp(6).toInstant(), rs.getBoolean(8),
                rs.getString(9)?.let { adventBonusGift(it, late).points } ?: 0), late)
        })
        val publishedDays = jdbc.query("SELECT quiz_day FROM advent_quizzes", { rs, _ -> rs.getInt(1) }).toSet()
        val subscribers = jdbc.queryForObject("""SELECT COUNT(DISTINCT p.user_id) FROM advent_reminder_preferences p JOIN troupe_memberships m ON m.user_id = p.user_id
            WHERE m.troupe_id = ? AND m.status = 'ACTIVE' AND m.baseline_role <> 'EXTERNE' AND p.enabled = TRUE AND EXISTS (SELECT 1 FROM advent_reminder_devices d WHERE d.user_id = p.user_id)""".trimIndent(), Int::class.java, troupe) ?: 0
        val compensations = jdbc.query("SELECT user_id, quiz_day, awarded_at, points, reason FROM advent_score_compensations WHERE awarded_at <= ?", { rs, _ ->
            RankingCompensation(UUID.fromString(rs.getString(1)), rs.getInt(2), rs.getTimestamp(3).toInstant(), rs.getInt(4), rs.getString(5))
        }, java.sql.Timestamp.from(now))
        return calculateOperatorSnapshot(now, members, answers, excluded, subscribers, publishedDays, compensations)
    }
}

data class MetricAnswer(val answer: RankingAnswer, val late: Boolean)

internal fun calculateOperatorSnapshot(now: Instant, members: List<RankingMember>, raw: List<MetricAnswer>, excluded: Set<UUID>, subscribers: Int, publishedDays: Set<Int>, compensations: List<RankingCompensation> = emptyList()): OperatorSnapshot {
    val memberIds = members.map { it.id }.toSet()
    val rows = raw.filter { it.answer.user in memberIds && it.answer.day in 1..24 }
    val eligible = rows.filterNot { it.late }.map { it.answer }
    val days = (1..24).map { day ->
        val daily = rows.filter { it.answer.day == day && !it.answer.bonus }
        val revealed = daily.filter { !it.answer.revealAt.isAfter(now) }
        OperatorDay(day, daily.map { it.answer.user }.distinct().size, members.size,
            if (day !in publishedDays || !now.atZone(ZoneId.of("Europe/Paris")).toLocalDate().isAfter(LocalDate.of(2026, 12, day)) || revealed.size != daily.size) null else revealed.count { it.answer.correct })
    }
    val players = members.filterNot { it.id in excluded }.map { member ->
        val distinctDays = rows.filter { it.answer.user == member.id }.map { it.answer.day }.distinct().sorted()
        var previous = 0
        var streak = 0
        var longest = 0
        distinctDays.forEach { day -> streak = if (day == previous + 1) streak + 1 else 1; longest = maxOf(longest, streak); previous = day }
        val score = requireNotNull(AdventRankingCalculator.calculate(member.id, members, eligible, null, excluded, AdventParisTime.isFinal(now), compensations = compensations).score)
        OperatorPlayer(member.id, member.name, score, distinctDays.size, longest)
    }
    return OperatorSnapshot(now, members.size, subscribers, days, players)
}
