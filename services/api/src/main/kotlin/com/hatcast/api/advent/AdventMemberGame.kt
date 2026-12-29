package com.hatcast.api.advent

import com.fasterxml.jackson.annotation.JsonInclude
import com.hatcast.api.avatar.AvatarService
import org.springframework.core.env.Environment
import org.springframework.context.ApplicationEventPublisher
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.RowMapper
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.sql.Timestamp
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID

/** All member operations serialize on one row; the clock is sampled only after the lock. */
@Service
class AdventMemberGame(private val jdbc: JdbcTemplate, private val clock: AdventMemberClock, private val quizzes: AdventTestAnswers, private val environment: Environment, private val realClock: AdventRealClock = AdventRealClock(), private val analyticsEvents: ApplicationEventPublisher? = null) {
    private val paris = ZoneId.of("Europe/Paris")

    @Transactional
    fun reminderPreference(user: UUID, expected: UUID): Boolean {
        if (!AdventParisTime.gameOpen(realClock.instant())) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        now(expected)
        return jdbc.query("SELECT enabled FROM advent_reminder_preferences WHERE user_id = ?", { rs, _ -> rs.getBoolean(1) }, user).singleOrNull() ?: false
    }

    @Transactional
    fun reminderDeviceOwned(user: UUID, expected: UUID, endpoint: String): Boolean {
        reminderPreference(user, expected)
        return jdbc.queryForObject("SELECT COUNT(*) FROM advent_reminder_devices WHERE user_id = ? AND endpoint = ?", Int::class.java, user, endpoint) == 1
    }

    @Transactional
    fun setReminderPreference(user: UUID, expected: UUID, enabled: Boolean, endpoint: String?): Boolean {
        if (!AdventParisTime.gameOpen(realClock.instant())) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        now(expected)
        if (enabled && (endpoint.isNullOrBlank() || jdbc.queryForObject(
                "SELECT COUNT(*) FROM advent_reminder_devices WHERE user_id = ? AND endpoint = ?", Int::class.java, user, endpoint
            ) != 1)) throw ResponseStatusException(HttpStatus.CONFLICT)
        if (jdbc.update("UPDATE advent_reminder_preferences SET enabled = ? WHERE user_id = ?", enabled, user) == 0)
            jdbc.update("INSERT INTO advent_reminder_preferences (user_id, enabled) VALUES (?, ?)", user, enabled)
        analyticsEvents?.publishEvent(AdventMetricsChanged())
        return enabled
    }

    private fun memberQuiz(day: Int, bonus: Boolean = false): AdventQuiz? {
        if ("offline" in environment.activeProfiles) {
            if (!clock.isOfflineDatabase() || environment.activeProfiles.any { it != "offline" && it != "dev" }) throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE)
            if (jdbc.queryForObject("SELECT COUNT(*) FROM advent_offline_content_conflicts WHERE quiz_day = ?", Int::class.java, day) != 0)
                throw ResponseStatusException(HttpStatus.LOCKED, "Offline content requires reconciliation")
        }
        return quizzes.quiz(day, bonus)
    }

    fun moduleEnabled(): Boolean =
        jdbc.queryForObject("SELECT module_enabled FROM advent_member_lock WHERE id = 1", Boolean::class.java) == true

    @Transactional
    fun setModuleEnabled(enabled: Boolean) {
        jdbc.update("UPDATE advent_member_lock SET module_enabled = ? WHERE id = 1", enabled)
    }

    private fun requireGameOpen(time: Instant) {
        if (AdventParisTime.archived(time)) throw ResponseStatusException(HttpStatus.NOT_FOUND)
    }

    private fun now(expected: UUID? = null, simulated: LocalDate? = null, preview: Boolean = false): Instant {
        val session = jdbc.query("SELECT test_session_id FROM advent_member_lock WHERE id = 1 FOR UPDATE") { rs, _ -> rs.getString(1) }.single()
        if (expected != null && session != expected.toString()) throw ResponseStatusException(HttpStatus.CONFLICT)
        val actual = clock.instant()
        if (simulated != null && (!clock.isolatedControlsAllowed() || simulated.isBefore(LocalDate.of(2026, 12, 1)) || simulated.isAfter(LocalDate.of(2027, 1, 15))))
            throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val effective = if (simulated == null) actual else simulated.atTime(actual.atZone(paris).toLocalTime()).atZone(paris).toInstant()
        return effective.also {
            if (!AdventParisTime.memberAccessOpen(it) && !(preview && date(it).isBefore(LocalDate.of(2026, 12, 1)))) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        }
    }
    private fun date(now: Instant) = now.atZone(paris).toLocalDate()
    private fun checkDay(day: Int) { if (day !in 1..24) throw ResponseStatusException(HttpStatus.NOT_FOUND) }

    data class EntryState(val autoOpen: Boolean)

    data class DiscoveryState(val discovered: Boolean, val attemptId: UUID? = null)

    @Transactional
    fun discovery(user: UUID, expected: UUID, simulated: LocalDate? = null, preview: Boolean = false): DiscoveryState {
        if (AdventParisTime.archived(now(expected, simulated, preview))) return DiscoveryState(true)
        val actual = clock.instant()
        jdbc.update("DELETE FROM advent_member_discovery_attempts WHERE expires_at <= ?", Timestamp.from(actual))
        val discovered = jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_discoveries WHERE user_id = ?", Int::class.java, user) != 0
        if (discovered) return DiscoveryState(true)
        val attempt = UUID.randomUUID()
        jdbc.update("INSERT INTO advent_member_discovery_attempts (user_id, attempt_id, expires_at) VALUES (?, ?, ?)", user, attempt, Timestamp.from(actual.plusSeconds(24 * 60 * 60)))
        return DiscoveryState(false, attempt)
    }

    /** Each welcome displayed before discovery has an idempotent initial-calendar action. */
    @Transactional
    fun discover(user: UUID, attempt: UUID, expected: UUID, simulated: LocalDate? = null, preview: Boolean = false, testFuture: Boolean = false): AdventCalendarResponse? {
        val time = now(expected, simulated, preview)
        requireGameOpen(time)
        jdbc.update("DELETE FROM advent_member_discovery_attempts WHERE expires_at <= ?", Timestamp.from(clock.instant()))
        val issued = jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_discovery_attempts WHERE user_id = ? AND attempt_id = ?", Int::class.java, user, attempt) != 0
        val existing = jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_discoveries WHERE user_id = ?", Int::class.java, user) != 0
        if (!existing) {
            if (!issued) return null
            jdbc.update("INSERT INTO advent_member_discoveries (user_id, discovered_at) VALUES (?, ?)", user, Timestamp.from(time))
        }
        return calendarAt(user, time, issued, preview, testFuture)
    }

    /** This projection never contains quiz content, answers or scores. */
    @Transactional
    fun entry(user: UUID, expected: UUID? = null, simulated: LocalDate? = null): EntryState {
        val today = date(now(expected, simulated))
        if (today.year != 2026 || today.monthValue != 12 || today.dayOfMonth > 24) return EntryState(false)
        val day = today.dayOfMonth
        val dismissed = jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_dismissals WHERE user_id = ? AND dismissed_on = ?", Int::class.java, user, today) != 0
        return EntryState(!dismissed && stateAt(user, day, today.atStartOfDay(paris).toInstant()).status == "available")
    }

    @Transactional
    fun dismiss(user: UUID, expected: UUID? = null, simulated: LocalDate? = null, preview: Boolean = false) {
        val today = date(now(expected, simulated, preview))
        if (today.year != 2026) return
        if (jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_dismissals WHERE user_id = ? AND dismissed_on = ?", Int::class.java, user, today) == 0)
            jdbc.update("INSERT INTO advent_member_dismissals (user_id, dismissed_on) VALUES (?, ?)", user, today)
    }

    data class OpeningReplayPreparation(val date: LocalDate, val eligible: Boolean, val reason: String? = null)

    private fun openingReplayDate(expected: UUID): LocalDate {
        if (!clock.isolatedControlsAllowed()) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val session = jdbc.query("SELECT test_session_id FROM advent_member_lock WHERE id = 1 FOR UPDATE") { rs, _ -> rs.getString(1) }.single()
        if (session != expected.toString()) throw ResponseStatusException(HttpStatus.CONFLICT)
        return date(clock.instant())
    }

    private fun openingReplayPreparation(today: LocalDate): OpeningReplayPreparation {
        if (today.year != 2026 || today.monthValue != 12 || today.dayOfMonth !in 1..24)
            return OpeningReplayPreparation(today, false, "outside-period")
        if (memberQuiz(today.dayOfMonth) == null) return OpeningReplayPreparation(today, false, "missing-quiz")
        return OpeningReplayPreparation(today, true)
    }

    @Transactional
    fun prepareOpeningReplay(expected: UUID): OpeningReplayPreparation = openingReplayPreparation(openingReplayDate(expected))

    @Transactional
    fun replayOpening(user: UUID, expected: UUID, confirmedDate: LocalDate) {
        val today = openingReplayDate(expected)
        if (today != confirmedDate || !openingReplayPreparation(today).eligible) throw ResponseStatusException(HttpStatus.CONFLICT)
        val day = today.dayOfMonth
        // Invalidate in-flight attempts as well as the recorded answer for this member and day.
        listOf("advent_bonus_attempts", "advent_bonus_generations", "advent_bonus_replays", "advent_bonus_answers", "advent_member_attempts", "advent_member_generations", "advent_member_replays", "advent_member_answers").forEach {
            jdbc.update("DELETE FROM $it WHERE user_id = ? AND quiz_day = ?", user, day)
        }
        jdbc.update("DELETE FROM advent_member_dismissals WHERE user_id = ? AND dismissed_on = ?", user, today)
    }

    data class ClockProjection(val date: LocalDate, val effectiveInstant: Instant, val nextMidnight: Instant, val simulated: Boolean)

    @Transactional
    fun clockProjection(expected: UUID? = null, simulated: LocalDate? = null, preview: Boolean = false): ClockProjection {
        val effective = now(expected, simulated, preview)
        val today = date(effective)
        return ClockProjection(today, effective, today.plusDays(1).atStartOfDay(paris).toInstant(), simulated != null)
    }

    @Transactional
    fun today(expected: UUID? = null, simulated: LocalDate? = null): LocalDate = date(now(expected, simulated))

    @Transactional
    fun quiz(day: Int, expected: UUID? = null, simulated: LocalDate? = null, preview: Boolean = false, testFuture: Boolean = false, bonus: Boolean = false, user: UUID? = null): AdventQuiz? {
        checkDay(day)
        val today = date(now(expected, simulated, preview))
        if (!preview && !testFuture && LocalDate.of(2026, 12, day).isAfter(today)) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        if (bonus && (user == null || !canPlayBonus(user, day, today, preview))) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        return memberQuiz(day, bonus)?.copy(stories = quizzes.revealedStories(day, bonus))
    }

    @Transactional
    fun state(user: UUID, day: Int, operator: Boolean = false, expected: UUID? = null, simulated: LocalDate? = null, preview: Boolean = false, testFuture: Boolean = false, bonus: Boolean = false): AnswerState {
        checkDay(day)
        val time = now(expected, simulated, preview)
        return stateFor(user, day, time, operator, preview || (testFuture && LocalDate.of(2026, 12, day).isAfter(date(time))), bonus)
    }

    private fun stateFor(user: UUID, day: Int, time: Instant, operator: Boolean, preview: Boolean = false, bonus: Boolean = false): AnswerState {
        if (AdventParisTime.archived(time)) return AnswerState("closed")
        val state = stateAt(user, day, time, preview, bonus)
        if (state.status != "recorded") return state
        val table = if (bonus) "advent_bonus_answers" else "advent_member_answers"
        val giftColumn = if (bonus) "NULL" else "bonus_gift_name"
        return jdbc.query("SELECT answer_id, late, $giftColumn FROM $table WHERE user_id = ? AND quiz_day = ?", { rs, _ ->
            val late = rs.getBoolean(2)
            AnswerState("recorded", replayToken = if (operator || preview) UUID.fromString(rs.getString(1)) else null,
                late = late, bonusAvailable = !bonus && bonusAvailable(user, day),
                bonusGift = rs.getString(3)?.let { adventBonusGift(it, late) })
        }, user, day).single()
    }

    private fun canPlayBonus(user: UUID, day: Int, today: LocalDate, preview: Boolean): Boolean =
        (!preview && today >= christmasMatchingReveal && date(clock.instant()) >= christmasMatchingReveal) ||
            jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_answers WHERE user_id = ? AND quiz_day = ?", Int::class.java, user, day) != 0

    private fun bonusAvailable(user: UUID, day: Int): Boolean =
        memberQuiz(day, true) != null && jdbc.queryForObject("SELECT COUNT(*) FROM advent_bonus_answers WHERE user_id = ? AND quiz_day = ?", Int::class.java, user, day) == 0

    private fun stateAt(user: UUID, day: Int, time: Instant, preview: Boolean = false, bonus: Boolean = false): AnswerState {
        val target = LocalDate.of(2026, 12, day)
        if (!preview && target.isAfter(date(time))) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        if (bonus && !canPlayBonus(user, day, date(time), preview)) return AnswerState("unavailable")
        if (memberQuiz(day, bonus) == null) return AnswerState("unavailable")
        val exists = jdbc.queryForObject("SELECT COUNT(*) FROM ${if (bonus) "advent_bonus_answers" else "advent_member_answers"} WHERE user_id = ? AND quiz_day = ?", Int::class.java, user, day) != 0
        return AnswerState(if (exists) "recorded" else "available")
    }

    @Transactional
    fun reconcile(user: UUID, day: Int, operator: Boolean = false, expected: UUID? = null, simulated: LocalDate? = null, lateAccess: Boolean = false, preview: Boolean = false, testFuture: Boolean = false, bonus: Boolean = false): AnswerState {
        checkDay(day)
        val time = now(expected, simulated, preview)
        requireGameOpen(time)
        val access = preview || (testFuture && LocalDate.of(2026, 12, day).isAfter(date(time)))
        jdbc.update("UPDATE ${if (bonus) "advent_bonus_attempts" else "advent_member_attempts"} SET cancelled = TRUE WHERE user_id = ? AND quiz_day = ? AND cancelled = FALSE", user, day)
        val state = stateAt(user, day, time, access, bonus)
        if (state.status != "available") return stateFor(user, day, time, operator, access, bonus)
        val target = LocalDate.of(2026, 12, day)
        val replayMode = if (operator || access) jdbc.query("SELECT late FROM ${if (bonus) "advent_bonus_replays" else "advent_member_replays"} WHERE user_id = ? AND quiz_day = ?", { rs, _ -> rs.getBoolean(1) }, user, day).singleOrNull() else null
        val replay = replayMode != null
        val lateReplayToday = replayMode == true && target == date(time)
        if ((replayMode == true && !lateAccess && !lateReplayToday) || (lateAccess && !target.isBefore(date(time)) && !lateReplayToday) || (!lateAccess && target != date(time) && !replay && !(access && target.isAfter(date(time))))) return AnswerState("closed")
        val effectiveLate = lateAccess || lateReplayToday
        val generation = UUID.randomUUID()
        if (jdbc.update("UPDATE ${if (bonus) "advent_bonus_generations" else "advent_member_generations"} SET generation = ?, late = ? WHERE user_id = ? AND quiz_day = ?", generation, effectiveLate, user, day) == 0)
            jdbc.update("INSERT INTO ${if (bonus) "advent_bonus_generations" else "advent_member_generations"} (user_id, quiz_day, generation, late) VALUES (?, ?, ?, ?)", user, day, generation, effectiveLate)
        return AnswerState("available", generation, late = effectiveLate)
    }

    @Transactional
    fun reserve(user: UUID, day: Int, id: UUID, generation: UUID, operator: Boolean = false, expected: UUID? = null, simulated: LocalDate? = null, preview: Boolean = false, testFuture: Boolean = false, bonus: Boolean = false): AnswerState {
        checkDay(day)
        val time = now(expected, simulated, preview)
        requireGameOpen(time)
        val access = preview || (testFuture && LocalDate.of(2026, 12, day).isAfter(date(time)))
        val state = stateAt(user, day, time, access, bonus)
        if (state.status != "available") return stateFor(user, day, time, operator, access, bonus)
        val current = jdbc.query("SELECT generation, late FROM ${if (bonus) "advent_bonus_generations" else "advent_member_generations"} WHERE user_id = ? AND quiz_day = ?", { rs, _ -> UUID.fromString(rs.getString(1)) to rs.getBoolean(2) }, user, day).singleOrNull()
        if (current?.first != generation) return AnswerState("stale")
        val target = LocalDate.of(2026, 12, day)
        val replayMode = if (operator || access) jdbc.query("SELECT late FROM ${if (bonus) "advent_bonus_replays" else "advent_member_replays"} WHERE user_id = ? AND quiz_day = ?", { rs, _ -> rs.getBoolean(1) }, user, day).singleOrNull() else null
        val replay = replayMode != null
        if ((current.second && !target.isBefore(date(time)) && !(replayMode == true && target == date(time))) || (!current.second && target != date(time) && !replay && !(access && target.isAfter(date(time))))) return AnswerState("closed")
        val prior = jdbc.query("SELECT user_id, quiz_day, cancelled FROM ${if (bonus) "advent_bonus_attempts" else "advent_member_attempts"} WHERE id = ?", { rs, _ -> Triple(UUID.fromString(rs.getString(1)), rs.getInt(2), rs.getBoolean(3)) }, id).singleOrNull()
        if (prior != null) return if (prior.first == user && prior.second == day && !prior.third) state else AnswerState("stale")
        jdbc.update("INSERT INTO ${if (bonus) "advent_bonus_attempts" else "advent_member_attempts"} (id, user_id, quiz_day, late) VALUES (?, ?, ?, ?)", id, user, day, current.second)
        return state
    }

    @Transactional
    fun confirm(user: UUID, day: Int, choice: Int, attempt: UUID, operator: Boolean = false, expected: UUID? = null, simulated: LocalDate? = null, preview: Boolean = false, testFuture: Boolean = false, bonus: Boolean = false): AnswerState {
        checkDay(day)
        if (choice !in 0..2) throw ResponseStatusException(HttpStatus.BAD_REQUEST)
        val time = now(expected, simulated, preview)
        requireGameOpen(time)
        val access = preview || (testFuture && LocalDate.of(2026, 12, day).isAfter(date(time)))
        val current = stateAt(user, day, time, access, bonus)
        if (current.status != "available") return stateFor(user, day, time, operator, access, bonus)
        val late = jdbc.query("SELECT late FROM ${if (bonus) "advent_bonus_attempts" else "advent_member_attempts"} WHERE id = ? AND user_id = ? AND quiz_day = ? AND cancelled = FALSE", { rs, _ -> rs.getBoolean(1) }, attempt, user, day).singleOrNull() ?: return AnswerState("stale")
        val target = LocalDate.of(2026, 12, day)
        val replayMode = if (operator || access) jdbc.query("SELECT late FROM ${if (bonus) "advent_bonus_replays" else "advent_member_replays"} WHERE user_id = ? AND quiz_day = ?", { rs, _ -> rs.getBoolean(1) }, user, day).singleOrNull() else null
        val replay = replayMode != null
        if ((late && !target.isBefore(date(time)) && !(replayMode == true && target == date(time))) || (!late && target != date(time) && !replay && !(access && target.isAfter(date(time))))) return AnswerState("closed")
        jdbc.update("UPDATE ${if (bonus) "advent_bonus_attempts" else "advent_member_attempts"} SET cancelled = TRUE WHERE id = ?", attempt)
        val quiz = memberQuiz(day, bonus) ?: return AnswerState("unavailable")
        val reveal = LocalDate.of(2026, 12, day).plusDays(1).atStartOfDay(paris).toInstant()
        val answerId = UUID.randomUUID()
        val answeredAt = Timestamp.from(clock.instant())
        val seenAt = if (late && !time.isBefore(reveal)) answeredAt else null
        if (bonus) {
            jdbc.update("""INSERT INTO advent_bonus_answers
                (user_id, quiz_day, answer_id, choice, correct_choice, answered_at, reveal_at, seen_at, late)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                user, day, answerId, choice, quiz.falseChoice, answeredAt, Timestamp.from(reveal), seenAt, late)
        } else {
            // Capture the gift at confirmation under the member lock also used by bonus sync.
            val giftName = jdbc.query("SELECT display_name FROM advent_bonus_quizzes WHERE quiz_day = ? AND false_choice IS NULL",
                { rs, _ -> rs.getString(1) }, day).singleOrNull()
            jdbc.update("""INSERT INTO advent_member_answers
                (user_id, quiz_day, answer_id, choice, correct_choice, answered_at, reveal_at, seen_at, late, bonus_gift_name)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                user, day, answerId, choice, quiz.falseChoice, answeredAt, Timestamp.from(reveal), seenAt, late, giftName)
        }
        jdbc.update("DELETE FROM ${if (bonus) "advent_bonus_replays" else "advent_member_replays"} WHERE user_id = ? AND quiz_day = ?", user, day)
        if (!operator && simulated == null && !access) analyticsEvents?.publishEvent(AdventMetricsChanged())
        return stateFor(user, day, time, operator, access, bonus)
    }

    private fun latestUnseenAt(user: UUID, time: Instant, preview: Boolean): AdventResult? {
        val rows = jdbc.query("""SELECT quiz_day, is_bonus FROM (
            SELECT quiz_day, user_id, seen_at, reveal_at, FALSE AS is_bonus FROM advent_member_answers
            UNION ALL SELECT quiz_day, user_id, seen_at, reveal_at, TRUE AS is_bonus FROM advent_bonus_answers
        ) combined WHERE user_id = ? AND seen_at IS NULL AND (reveal_at <= ? OR ? = TRUE)
        ORDER BY quiz_day DESC, is_bonus ASC""", { rs, _ -> rs.getInt(1) to rs.getBoolean(2) }, user, Timestamp.from(time), preview)
        return rows.firstNotNullOfOrNull { (day, bonus) ->
            val conflict = "offline" in environment.activeProfiles && jdbc.queryForObject("SELECT COUNT(*) FROM advent_offline_content_conflicts WHERE quiz_day = ?", Int::class.java, day) != 0
            if (conflict) null else resultAt(user, day, time, preview, bonus)
        }
    }

    @Transactional
    fun latestUnseen(user: UUID, expected: UUID? = null, simulated: LocalDate? = null, preview: Boolean = false): AdventResult? =
        now(expected, simulated, preview).takeUnless(AdventParisTime::archived)?.let { latestUnseenAt(user, it, preview) }

    @Transactional
    fun result(user: UUID, day: Int, expected: UUID? = null, simulated: LocalDate? = null, preview: Boolean = false, testFuture: Boolean = false, bonus: Boolean = false): AdventResult? {
        checkDay(day)
        val time = now(expected, simulated, preview)
        return resultAt(user, day, time, preview, bonus)
    }

    @Transactional
    fun voteTotals(user: UUID, troupe: UUID, day: Int, expected: UUID? = null, simulated: LocalDate? = null, preview: Boolean = false, bonus: Boolean = false): AdventVoteTotals {
        checkDay(day)
        val time = now(expected, simulated, preview)
        val quizDate = LocalDate.of(2026, 12, day)
        val start = quizDate.atStartOfDay(paris).toInstant()
        val end = quizDate.plusDays(1).atStartOfDay(paris).toInstant()
        if (time.isBefore(end) || memberQuiz(day, bonus) == null)
            throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val table = if (bonus) "advent_bonus_answers" else "advent_member_answers"
        val answered = jdbc.queryForObject(
            "SELECT COUNT(*) FROM $table WHERE user_id = ? AND quiz_day = ? AND reveal_at <= ?",
            Int::class.java, user, day, Timestamp.from(time),
        )
        if (answered == 0) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val counts = IntArray(3)
        jdbc.query(
            """SELECT a.choice, COUNT(*) FROM $table a
               WHERE a.quiz_day = ? AND a.late = FALSE AND a.answered_at >= ? AND a.answered_at < ?
               AND NOT EXISTS (SELECT 1 FROM troupe_memberships m
                   WHERE m.user_id = a.user_id AND m.troupe_id = ? AND m.baseline_role = 'EXTERNE')
               GROUP BY a.choice""",
            { rs, _ -> rs.getInt(1) to rs.getInt(2) },
            day, Timestamp.from(start), Timestamp.from(end), troupe,
        ).forEach { (choice, count) -> counts[choice] = count }
        return AdventVoteTotals(counts.sum(), counts.toList())
    }

    private fun resultAt(user: UUID, day: Int, time: Instant, preview: Boolean = false, bonus: Boolean = false): AdventResult? {
        val quiz = memberQuiz(day, bonus) ?: return null
        val conflictFilter = if ("offline" in environment.activeProfiles) " AND quiz_day NOT IN (SELECT quiz_day FROM advent_offline_content_conflicts)" else ""
        val rows = jdbc.query("""SELECT quiz_day, answer_id, choice, correct_choice, seen_at, late, is_bonus, bonus_gift_name FROM (
            SELECT quiz_day, answer_id, choice, correct_choice, seen_at, late, reveal_at, user_id, FALSE AS is_bonus, bonus_gift_name FROM advent_member_answers
            UNION ALL
            SELECT quiz_day, answer_id, choice, correct_choice, seen_at, late, reveal_at, user_id, TRUE AS is_bonus, NULL FROM advent_bonus_answers
        ) combined WHERE user_id = ? AND (reveal_at <= ? OR ? = TRUE)$conflictFilter ORDER BY quiz_day, is_bonus""", { rs, _ ->
            MemberResultRow(rs.getInt(1), rs.getString(2), rs.getInt(3), rs.getInt(4), rs.getTimestamp(5) != null, rs.getBoolean(6), rs.getBoolean(7),
                rs.getString(8)?.let { adventBonusGift(it, rs.getBoolean(6)) })
        }, user, Timestamp.from(time), preview)
        val row = rows.firstOrNull { it.day == day && it.bonus == bonus } ?: return null
        var streak = 0
        var streakBonus = 0
        var participationPoints = 0
        val daysWithParticipationSupplement = rows.filter { !it.bonus && !it.late && it.bonusGift == null }.map { it.day }.toSet()
        var total = 0
        for (r in rows) {
            if (r.late) continue
            streak = if (r.choice == r.correctChoice) streak + 1 else 0
            val currentBonus = if (streak > 0 && streak % 3 == 0) 2 else 0
            val participation = adventParticipationPoints(r.bonus, r.day in daysWithParticipationSupplement)
            total += participation + (if (r.choice == r.correctChoice) 10 else 0) + currentBonus + (r.bonusGift?.points ?: 0)
            if (r.day == day && r.bonus == bonus) {
                streakBonus = currentBonus
                participationPoints = participation
            }
        }
        total += jdbc.queryForObject("SELECT COALESCE(SUM(points), 0) FROM advent_score_compensations WHERE user_id = ? AND awarded_at <= ?", Int::class.java, user, Timestamp.from(time)) ?: 0
        return AdventResult(row.answerId, day, row.choice, row.correctChoice, row.choice == row.correctChoice,
            if (!row.late && row.choice == row.correctChoice) 10 else 0, participationPoints, streakBonus, total, row.seen, quiz.explanation, row.late, quizzes.revealedStories(day, bonus), bonus, !bonus && bonusAvailable(user, day), !bonus && rows.any { it.day == day && it.bonus && !it.seen }, row.bonusGift)
    }

    @Transactional
    fun acknowledge(user: UUID, day: Int, answerId: UUID, expected: UUID? = null, simulated: LocalDate? = null, preview: Boolean = false, testFuture: Boolean = false, bonus: Boolean = false) {
        checkDay(day)
        val time = now(expected, simulated, preview)
        requireGameOpen(time)
        val access = preview
        if (jdbc.update("UPDATE ${if (bonus) "advent_bonus_answers" else "advent_member_answers"} SET seen_at = COALESCE(seen_at, ?) WHERE user_id = ? AND quiz_day = ? AND answer_id = ? AND (reveal_at <= ? OR ? = TRUE)", Timestamp.from(clock.instant()), user, day, answerId, Timestamp.from(time), access) == 0)
            throw ResponseStatusException(HttpStatus.NOT_FOUND)
    }

    private val christmasEntryMapper = RowMapper { rs, _ ->
        ChristmasEntry(UUID.fromString(rs.getString(1)), UUID.fromString(rs.getString(2)),
            rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6))
    }

    private fun christmasEntries(): List<ChristmasEntry> =
        jdbc.query("""SELECT anecdote_id, portrait_id, title, portrait_name, portrait_ref, story
            FROM advent_christmas_matching_entries ORDER BY anecdote_id""", christmasEntryMapper)
            .takeIf { entries ->
                entries.size == christmasMatchingSize && entries.all { entry ->
                    entry.portraitRef.matches(Regex("[A-Za-z0-9_-]{1,251}[.]png"))
                }
            }.orEmpty()

    private fun submittedChristmasEntries(user: UUID, session: UUID): List<ChristmasEntry> =
        jdbc.query("""SELECT anecdote_id, portrait_id, title, portrait_name, portrait_ref, story
            FROM advent_christmas_matching_submission_entries WHERE user_id = ? AND session_id = ? ORDER BY anecdote_id""",
            christmasEntryMapper, user, session)

    private fun christmasSubmission(user: UUID, session: UUID): ChristmasSubmission? =
        jdbc.query("""SELECT pairs, correct_count FROM advent_christmas_matching_submissions
            WHERE session_id = ? AND user_id = ?""", { rs, _ ->
            val pairs = rs.getString(1).split(',').map {
                val (anecdote, portrait) = it.split(':')
                ChristmasPair(UUID.fromString(anecdote), UUID.fromString(portrait))
            }
            ChristmasSubmission(pairs, rs.getInt(2))
        }, session, user).singleOrNull()

    private fun christmasView(user: UUID, time: Instant, expected: UUID, preview: Boolean): ChristmasMatchingView {
        val today = date(time)
        if (!preview && today.isBefore(christmasMatchingDay)) {
            if (clock.isolatedControlsAllowed()) return ChristmasMatchingView("summary")
            throw ResponseStatusException(HttpStatus.NOT_FOUND)
        }
        if (!AdventParisTime.archived(time)) latestUnseenAt(user, time, preview)?.let { return ChristmasMatchingView("priority", priorityResult = it) }
        val submission = if (preview) null else christmasSubmission(user, expected)
        val revealed = !preview && today >= christmasMatchingReveal
        if (!revealed && submission != null) return ChristmasMatchingView("waiting")
        if (revealed && submission == null) return ChristmasMatchingView("summary")
        val entries = if (revealed) submittedChristmasEntries(user, expected) else christmasEntries()
        return projectChristmas(entries, submission.takeIf { revealed })
    }

    private fun projectChristmas(entries: List<ChristmasEntry>, submission: ChristmasSubmission? = null): ChristmasMatchingView {
        val scale = christmasPointsScale(entries.size)
        if (scale.isEmpty()) return ChristmasMatchingView("summary")
        val offline = "offline" in environment.activeProfiles && clock.isOfflineDatabase()
        val anecdotes = entries.map { ChristmasAnecdote(it.anecdoteId, it.title, if (submission != null) it.story else null) }
        // Use an order independent of the database row order, including for fictional content.
        val portraits = entries.sortedBy { it.portraitId }.map {
            val fixture = fictionalChristmasPortraits[it.portraitRef].takeIf { offline }
            ChristmasPortrait(it.portraitId, it.portraitName,
                url = fixture ?: "/v1/advent/christmas-matching/portraits/${it.portraitId}",
                privateRef = it.portraitRef.takeIf { fixture == null })
        }
        if (submission == null) return ChristmasMatchingView("play", anecdotes = anecdotes, portraits = portraits,
            pointsByCorrectCount = scale)
        val solution = entries.map { ChristmasPair(it.anecdoteId, it.portraitId) }
        return ChristmasMatchingView("result", anecdotes = anecdotes, portraits = portraits,
            result = ChristmasMatchResult(submission.pairs, solution, submission.correctCount,
                scale[submission.correctCount]))
    }

    private fun ChristmasMatchingView.withChristmasClock(time: Instant) = copy(
        date = date(time),
        refreshAfterMs = if (date(time) == christmasMatchingDay && status != "priority") {
            Duration.between(time, christmasMatchingReveal.atStartOfDay(paris).toInstant()).toMillis()
        } else null,
    )

    @Transactional
    fun christmasMatching(user: UUID, expected: UUID, simulated: LocalDate?, preview: Boolean): ChristmasMatchingView {
        val time = now(expected, simulated, preview)
        val view = christmasView(user, time, expected, preview)
        return if (preview) view.copy(date = date(time)) else view.withChristmasClock(time)
    }

    @Transactional
    fun christmasMatchingPortrait(user: UUID, expected: UUID, simulated: LocalDate?, portrait: UUID, preview: Boolean = false): String? {
        val time = now(expected, simulated, preview)
        return christmasView(user, time, expected, preview).portraits
            ?.singleOrNull { it.id == portrait }?.privateRef
    }

    @Transactional
    fun confirmChristmasMatching(user: UUID, expected: UUID, simulated: LocalDate?, pairs: List<ChristmasPair?>?, preview: Boolean = false): ChristmasMatchingView {
        val time = now(expected, simulated, preview)
        requireGameOpen(time)
        val today = date(time)
        if (!preview && today.isBefore(christmasMatchingDay)) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        if (!AdventParisTime.archived(time)) latestUnseenAt(user, time, preview)?.let { return ChristmasMatchingView("priority", priorityResult = it) }
        // The shared lifecycle lock above serializes validation and insertion with reset and ranking.
        if (!preview && christmasSubmission(user, expected) != null) return christmasView(user, time, expected, false).withChristmasClock(time)
        if (!preview && today != christmasMatchingDay) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val entries = christmasEntries()
        if (entries.isEmpty()) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val solution = entries.associate { it.anecdoteId to it.portraitId }
        val candidates = pairs?.takeIf { it.size == entries.size }?.filterNotNull().orEmpty()
        if (candidates.map { it.anecdoteId }.toSet() != solution.keys ||
            candidates.map { it.portraitId }.toSet() != solution.values.toSet()) throw ResponseStatusException(HttpStatus.BAD_REQUEST)
        val correctCount = candidates.count { solution[it.anecdoteId] == it.portraitId }
        if (preview) return projectChristmas(entries, ChristmasSubmission(candidates, correctCount)).copy(date = today)
        val serialized = candidates.joinToString(",") { "${it.anecdoteId}:${it.portraitId}" }
        jdbc.update("""INSERT INTO advent_christmas_matching_submissions (user_id, session_id, pairs, correct_count)
            VALUES (?, ?, ?, ?)""", user, expected, serialized, correctCount)
        jdbc.batchUpdate("""INSERT INTO advent_christmas_matching_submission_entries
            (user_id, session_id, anecdote_id, portrait_id, title, portrait_name, portrait_ref, story)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)""", entries.map {
                arrayOf<Any?>(user, expected, it.anecdoteId, it.portraitId, it.title, it.portraitName, it.portraitRef, it.story)
            })
        return ChristmasMatchingView("waiting").withChristmasClock(time)
    }

    @Transactional
    fun ranking(user: UUID, troupe: UUID, excludedIds: Set<UUID>, operator: Boolean = false, expected: UUID? = null, simulated: LocalDate? = null, preview: Boolean = false, guest: Boolean = false): AdventRankingResponse {
        val time = now(expected, simulated, preview)
        if ("offline" in environment.activeProfiles && jdbc.queryForObject("SELECT COUNT(*) FROM advent_offline_content_conflicts", Int::class.java) != 0)
            throw ResponseStatusException(HttpStatus.LOCKED, "Offline content requires reconciliation")
        val unseen = if (!AdventParisTime.archived(time)) latestUnseenAt(user, time, preview) else null
        if (unseen != null) return AdventRankingResponse(priorityResult = unseen)
        if (excludedIds.size != 2 || excludedIds.any { id -> jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE id = ?", Int::class.java, id) != 1 }) throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE)
        val portraitRefs = releasedRacePortraits()
        val members = jdbc.query("""SELECT m.user_id, m.display_name, u.avatar_updated_at
            FROM troupe_memberships m JOIN users u ON u.id = m.user_id
            WHERE m.troupe_id = ? AND m.status = 'ACTIVE' AND m.baseline_role <> 'EXTERNE'""", { rs, _ ->
            val id = UUID.fromString(rs.getString(1))
            val elfPortraitUrl = if (id !in excludedIds && racePortraitBindings[id] in portraitRefs) {
                "/v1/advent/ranking/portrait/$id"
            } else null
            RankingMember(id, rs.getString(2), AvatarService.publicAvatarUrl(id, rs.getTimestamp(3)?.toInstant()), elfPortraitUrl)
        }, troupe)
        val memberIds = members.mapTo(mutableSetOf()) { it.id }
        val answers = jdbc.query("""SELECT user_id, quiz_day, choice, correct_choice, reveal_at, answered_at, FALSE AS is_bonus, bonus_gift_name
            FROM advent_member_answers WHERE late = FALSE
            UNION ALL
            SELECT user_id, quiz_day, choice, correct_choice, reveal_at, answered_at, TRUE AS is_bonus, NULL
            FROM advent_bonus_answers WHERE late = FALSE""", { rs, _ ->
            RankingAnswer(UUID.fromString(rs.getString(1)), rs.getInt(2), rs.getInt(3) == rs.getInt(4),
                rs.getTimestamp(5).toInstant(), rs.getTimestamp(6).toInstant(), rs.getBoolean(7),
                rs.getString(8)?.let { adventBonusGift(it, late = false).points } ?: 0)
        }).filter { it.user in memberIds }
        val portraitAwards = jdbc.query("SELECT user_id, quiz_day, awarded_at FROM advent_portrait_awards", { rs, _ ->
            RankingPortraitAward(UUID.fromString(rs.getString(1)), rs.getInt(2), rs.getTimestamp(3).toInstant())
        })
        val compensations = jdbc.query("SELECT user_id, quiz_day, awarded_at, points, reason FROM advent_score_compensations", { rs, _ ->
            RankingCompensation(UUID.fromString(rs.getString(1)), rs.getInt(2), rs.getTimestamp(3).toInstant(), rs.getInt(4), rs.getString(5))
        })
        val final = date(time) >= christmasMatchingReveal
        val matchingScores = if (final) {
            jdbc.query("""SELECT user_id, correct_count, pairs FROM advent_christmas_matching_submissions
                WHERE session_id = (SELECT test_session_id FROM advent_member_lock WHERE id = 1)""") { rs, _ ->
                UUID.fromString(rs.getString(1)) to ChristmasScore(rs.getInt(2), rs.getString(3).count { it == ',' } + 1)
            }.toMap()
        } else emptyMap()
        // Isolated ranking can include unrevealed daily points. Its timeline requires all shown scores to be revealed.
        val cutoff = if (operator && (!final || answers.any { it.revealAt.isAfter(time) })) null else time
        return AdventRankingResponse(ranking = AdventRankingCalculator.calculate(user.takeUnless { guest }, members, answers,
            cutoff, excludedIds, christmasMatches = matchingScores, portraitAwards = portraitAwards, compensations = compensations),
            final = final)
    }

    data class PersonalFilm(val day: Int, val bonus: Boolean, val name: String)

    @Transactional
    fun personalFilm(user: UUID, expected: UUID? = null): PersonalFilm? = personalFilmAt(user, now(expected))

    private fun personalFilmAt(user: UUID, time: Instant): PersonalFilm? {
        requireGameOpen(time)
        val film = jdbc.query(
            "SELECT quiz_day, bonus, display_name FROM advent_personal_films WHERE user_id = ? AND publish_at <= ?",
            { rs, _ -> PersonalFilm(rs.getInt(1), rs.getBoolean(2), rs.getString(3)) }, user, Timestamp.from(time)
        ).singleOrNull() ?: return null
        val portrait = memberQuiz(film.day, film.bonus)?.portraitRef ?: return null
        return film.takeIf { ownsElfPortrait(user, portrait) && racePortraitBindings.values.count { it == portrait } == 1 }
    }

    @Transactional
    fun personalFilmVideo(user: UUID, expected: UUID): ByteArray {
        val time = now(expected)
        val film = personalFilmAt(user, time) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        return jdbc.query(
            "SELECT content FROM advent_personal_films WHERE user_id = ? AND quiz_day = ? AND bonus = ? AND publish_at <= ?",
            { rs, _ -> rs.getBytes(1) }, user, film.day, film.bonus, Timestamp.from(time)
        ).singleOrNull() ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
    }

    @Transactional
    fun awardsPublished(): Boolean =
        jdbc.queryForObject("SELECT awards_published FROM advent_member_lock WHERE id = 1", Boolean::class.java) == true

    data class Film(val id: UUID, val size: Int, val previewed: Boolean)

    fun film(): Film? = jdbc.query("SELECT film_id, film_size, film_previewed FROM advent_member_lock WHERE id = 1") { rs, _ ->
        rs.getObject("film_id", UUID::class.java)?.let { Film(it, rs.getInt("film_size"), rs.getBoolean("film_previewed")) }
    }.single()

    @Transactional
    fun uploadFilm(expected: UUID, id: UUID, part: Int, size: Int, bytes: ByteArray): Film? {
        now(expected)
        if (awardsPublished()) throw ResponseStatusException(HttpStatus.CONFLICT)
        val offset = part.toLong() * FILM_BLOCK
        if (size !in 12..MAX_FILM || part < 0 || offset >= size || bytes.size != minOf(FILM_BLOCK, size - offset.toInt()))
            throw ResponseStatusException(HttpStatus.BAD_REQUEST)
        if (part == 0) {
            if (String(bytes, 4, 4, Charsets.US_ASCII) != "ftyp" || id == film()?.id)
                throw ResponseStatusException(HttpStatus.BAD_REQUEST)
            val previous = film()
            if (previous == null) jdbc.update("DELETE FROM advent_awards_film")
            else jdbc.update("DELETE FROM advent_awards_film WHERE film_id <> ?", previous.id)
            jdbc.update("UPDATE advent_member_lock SET film_upload = ?, film_upload_size = ? WHERE id = 1", id, size)
        }
        val uploading = jdbc.queryForObject("SELECT film_upload FROM advent_member_lock WHERE id = 1", UUID::class.java)
        val count = jdbc.queryForObject("SELECT COUNT(*) FROM advent_awards_film WHERE film_id = ?", Int::class.java, id)
        val uploadSize = jdbc.queryForObject("SELECT film_upload_size FROM advent_member_lock WHERE id = 1", Int::class.java)
        if (uploading != id || count != part || uploadSize != size) throw ResponseStatusException(HttpStatus.CONFLICT)
        jdbc.update("INSERT INTO advent_awards_film VALUES (?, ?, ?)", id, part, bytes)
        if (offset + bytes.size < size) return null
        jdbc.update("UPDATE advent_member_lock SET film_id = ?, film_size = ?, film_upload = NULL, film_upload_size = NULL, film_previewed = FALSE WHERE id = 1", id, size)
        jdbc.update("DELETE FROM advent_awards_film WHERE film_id <> ?", id)
        return film()
    }

    @Transactional
    fun previewedFilm(expected: UUID, id: UUID): Film {
        now(expected)
        if (film()?.id != id) throw ResponseStatusException(HttpStatus.CONFLICT)
        jdbc.update("UPDATE advent_member_lock SET film_previewed = TRUE WHERE id = 1")
        return film()!!
    }

    @Transactional
    fun filmAccess(user: UUID, id: UUID, privatePreview: Boolean): Film {
        val time = now()
        requireGameOpen(time)
        val current = film() ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        if (current.id != id || (!privatePreview && (!awardsPublished() || date(time) < christmasMatchingReveal ||
            latestUnseenAt(user, time, false) != null))) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        return current
    }

    fun filmBlock(id: UUID, part: Int): ByteArray =
        jdbc.query("SELECT content FROM advent_awards_film WHERE film_id = ? AND part_number = ?", { rs, _ -> rs.getBytes(1) }, id, part)
            .singleOrNull() ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)

    @Transactional
    fun publishAwards(expected: UUID, published: Boolean, id: UUID? = null): Boolean {
        val current = film()
        if (published && (current == null || current.id != id || !current.previewed))
            throw ResponseStatusException(HttpStatus.CONFLICT)
        requireGameOpen(now(expected))
        if (date(now(expected)) < christmasMatchingReveal) throw ResponseStatusException(HttpStatus.CONFLICT)
        jdbc.update("UPDATE advent_member_lock SET awards_published = ? WHERE id = 1", published)
        return published
    }

    @Transactional
    fun finalAwards(user: UUID, troupe: UUID, excludedIds: Set<UUID>, expected: UUID,
                    simulated: LocalDate?, guest: Boolean): FinalAwardsResponse {
        val time = now(expected, simulated)
        if (date(time) < christmasMatchingReveal || (simulated == null && !awardsPublished())) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val current = ranking(user, troupe, excludedIds, expected = expected, simulated = simulated, guest = guest)
        current.priorityResult?.let { return FinalAwardsResponse(priorityResult = it) }
        val board = current.ranking ?: throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE)
        val quizRows = (1..24).mapNotNull { day ->
            val quiz = memberQuiz(day) ?: return@mapNotNull null
            val portrait = quiz.portraitRef?.let { "/v1/advent/final-awards/portrait/$day" }
            val anecdote = quiz.statements.indices.firstOrNull { it != quiz.falseChoice }?.let { quiz.statements[it] }
            Triple(FinalAwardQuiz(day, quiz.name, portrait, anecdote), quiz.portraitRef, quiz.name)
        }
        val bonusQuizzes = (1..24).mapNotNull { day ->
            val quiz = memberQuiz(day, bonus = true) ?: return@mapNotNull null
            val anecdote = quiz.statements.indices.firstOrNull { it != quiz.falseChoice }?.let { quiz.statements[it] }
            quiz.portraitRef to anecdote
        }
        val eligible = board.entries.mapNotNull { entry ->
            entry.memberId?.let { id ->
                val ref = racePortraitBindings[id]
                val anecdotes = (quizRows.map { it.second to it.first.anecdote } + bonusQuizzes)
                    .filter { ref != null && it.first == ref }
                FinalAwardParticipant(id, entry.name, entry.elfPortraitUrl, anecdotes.singleOrNull()?.second)
            }
        }
        val eligibleIds = eligible.mapTo(mutableSetOf()) { it.id }
        val answers = jdbc.query("""SELECT user_id, quiz_day, choice, correct_choice, answered_at
            FROM advent_member_answers WHERE late = FALSE AND reveal_at <= ?""", { rs, _ ->
            FinalAwardAnswer(UUID.fromString(rs.getString(1)), rs.getInt(2), rs.getInt(3) == rs.getInt(4),
                rs.getTimestamp(5).toInstant())
        }, Timestamp.from(time)).filter { it.user in eligibleIds }
        val podium = board.entries.filter { it.rank <= 3 && it.score > 0 }.mapNotNullTo(mutableSetOf()) { it.memberId }
        return FinalAwardsResponse(
            awards = AdventFinalAwards.calculate(quizRows.map { it.first }, eligible, answers, podium),
            podium = board.entries.filter { it.rank <= 3 && it.score > 0 },
        )
    }

    @Transactional
    fun finalAwardPortrait(user: UUID, day: Int, expected: UUID, simulated: LocalDate?): String? {
        checkDay(day)
        val time = now(expected, simulated)
        if (date(time) < christmasMatchingReveal || (simulated == null && !awardsPublished()) || latestUnseenAt(user, time, false) != null)
            throw ResponseStatusException(HttpStatus.NOT_FOUND)
        return memberQuiz(day)?.portraitRef
    }

    @Transactional
    fun adoptPortrait(user: UUID, day: Int, expected: UUID, bonus: Boolean, save: (String) -> Unit): Int {
        requireGameOpen(now(expected))
        val content = quiz(day, expected, bonus = bonus, user = user)
        val ref = content?.portraitRef?.takeIf { ownsElfPortrait(user, it) }
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val awarded = portraitAwarded(user)
        save(ref)
        if (!awarded) {
            val awardedAt = clock.instant()
            jdbc.update("INSERT INTO advent_portrait_awards (user_id, quiz_day, awarded_at) VALUES (?, ?, ?)",
                user, day, Timestamp.from(awardedAt))
            analyticsEvents?.publishEvent(AdventPortraitAdopted(user, awardedAt))
        }
        return if (awarded) 0 else ADVENT_PORTRAIT_POINTS
    }

    fun portraitAwarded(user: UUID): Boolean =
        jdbc.queryForObject("SELECT COUNT(*) FROM advent_portrait_awards WHERE user_id = ?", Int::class.java, user) != 0

    private val racePortraitBindings: Map<UUID, String> by lazy {
        environment.getProperty("hatcast.advent.race-portraits", "").split(',')
            .mapNotNull { binding ->
                val parts = binding.trim().split('=', limit = 2)
                if (parts.size != 2 || !parts[1].matches(Regex("[A-Za-z0-9_-]{1,251}\\.png"))) return@mapNotNull null
                val id = runCatching { UUID.fromString(parts[0]) }.getOrNull() ?: return@mapNotNull null
                id to parts[1]
            }
            .groupBy({ it.first }, { it.second })
            .mapNotNull { (id, refs) -> refs.distinct().singleOrNull()?.let { id to it } }
            .toMap()
    }

    internal fun recoverablePortrait(user: UUID, key: String, updated: Instant): String? {
        val ref = racePortraitBindings[user] ?: return null
        val awarded = jdbc.query("SELECT awarded_at FROM advent_portrait_awards WHERE user_id = ?",
            { rs, _ -> rs.getTimestamp(1).toInstant() }, user).singleOrNull() ?: return null
        // A later profile upload must never resurrect the first elf.
        val firstAdoption = !updated.isAfter(awarded) && updated.plusSeconds(1).isAfter(awarded)
        val verifiedRepeat = environment.getProperty("hatcast.avatar.verified-repeat-keys", "")
            .split(',').any { it.trim() == key }
        return ref.takeIf { firstAdoption || verifiedRepeat }
    }

    fun ownsElfPortrait(user: UUID, portraitRef: String?): Boolean =
        portraitRef != null && racePortraitBindings[user] == portraitRef

    private fun releasedBonusElfDays(user: UUID): Map<Int, String> {
        val ref = racePortraitBindings[user] ?: return emptyMap()
        if (racePortraitBindings.values.count { it == ref } != 1) return emptyMap()
        val time = realClock.instant()
        if (!AdventParisTime.memberAccessOpen(time)) return emptyMap()
        return jdbc.query("""SELECT MIN(quiz_day) FROM advent_bonus_quizzes AS bonus
            WHERE portrait_ref = ?
              AND NOT EXISTS (SELECT 1 FROM advent_quizzes AS daily WHERE daily.portrait_ref = bonus.portrait_ref)
            HAVING COUNT(*) = 1""", { rs, _ ->
            rs.getInt(1)
        }, ref).filter { AdventParisTime.isClosed(it, time) }.associateWith { ref }
    }

    @Transactional(readOnly = true)
    fun bonusElfDownload(user: UUID, day: Int): String? {
        checkDay(day)
        return releasedBonusElfDays(user)[day]
    }

    private fun releasedRacePortraits(): Set<String> {
        val time = clock.instant()
        if (racePortraitBindings.isEmpty() || !AdventParisTime.memberAccessOpen(time)) return emptySet()
        return jdbc.query("""SELECT quiz_day, portrait_ref, FALSE AS bonus FROM advent_quizzes WHERE portrait_ref IS NOT NULL
            UNION ALL SELECT quiz_day, portrait_ref, TRUE AS bonus FROM advent_bonus_quizzes WHERE portrait_ref IS NOT NULL""", { rs, _ ->
            Triple(rs.getInt(1), rs.getString(2), rs.getBoolean(3))
        }).groupBy { it.second }.filterValues { assignments ->
            (assignments.size == 1 || assignments.none { it.third }) &&
                assignments.any { AdventParisTime.isClosed(it.first, time) }
        }.keys
    }

    @Transactional(readOnly = true)
    fun racePortrait(troupe: UUID, rider: UUID, excluded: Set<UUID>): String? {
        val ref = racePortraitBindings[rider] ?: return null
        if (rider in excluded || ref !in releasedRacePortraits()) return null
        val ranked = jdbc.queryForObject("""SELECT COUNT(*) FROM troupe_memberships
            WHERE troupe_id = ? AND user_id = ? AND status = 'ACTIVE' AND baseline_role <> 'EXTERNE'""",
            Int::class.java, troupe, rider,
        ) == 1
        return ref.takeIf { ranked }
    }

    /** Only released daily and bonus portraits can be browsed independently of the quiz. */
    @Transactional
    fun calendarPortrait(day: Int, bonus: Boolean = false): String? {
        checkDay(day)
        if (date(now()) < christmasMatchingReveal) return null
        return memberQuiz(day, bonus)?.portraitRef
    }

    @Transactional
    fun calendar(user: UUID, expected: UUID? = null, simulated: LocalDate? = null, preview: Boolean = false, testFuture: Boolean = false): AdventCalendarResponse {
        return calendarAt(user, now(expected, simulated, preview), false, preview, testFuture)
    }

    private fun calendarAt(user: UUID, time: Instant, initialDiscovery: Boolean, preview: Boolean = false, testFuture: Boolean = false): AdventCalendarResponse {
        val today = date(time)
        val unseen = if (!AdventParisTime.archived(time)) latestUnseenAt(user, time, preview) else null
        if (unseen != null && !initialDiscovery) return AdventCalendarResponse(priorityResult = unseen)
        val answered = jdbc.query("SELECT quiz_day, reveal_at, choice, correct_choice FROM advent_member_answers WHERE user_id = ?", { rs, _ ->
            val outcome = if ((!preview && rs.getTimestamp(2).toInstant().isAfter(time))) "pending" else if (rs.getInt(3) == rs.getInt(4)) "correct" else "incorrect"
            rs.getInt(1) to outcome
        }, user).toMap()
        val personalBonusElfDays = releasedBonusElfDays(user)
        val showPortraits = !preview && today >= christmasMatchingReveal && date(clock.instant()) >= christmasMatchingReveal
        val days = (1..25).map { day ->
            val target = LocalDate.of(2026, 12, day)
            val daily = if (day <= 24 && (!target.isAfter(today) || preview || testFuture)) memberQuiz(day) else null
            val state = when {
                target.isAfter(today) && !preview && !testFuture -> "locked"
                day == 25 -> if (target.isAfter(today) && !testFuture && !preview) "locked" else "christmas"
                daily == null -> "missing"
                day in answered -> "played"
                target == today || ((preview || testFuture) && target.isAfter(today)) -> "today"
                else -> "past-unplayed"
            }
            val bonus = if (daily != null && (state == "played" || showPortraits)) memberQuiz(day, true) else null
            val bonusState = if (bonus != null && (state == "played" || showPortraits)) {
                if (jdbc.queryForObject("SELECT COUNT(*) FROM advent_bonus_answers WHERE user_id = ? AND quiz_day = ?", Int::class.java, user, day) != 0) "recorded" else "available"
            } else null
            AdventCalendarDay(day, state, if (state == "played") answered[day] else null, bonusState,
                bonusElfDownload = day in personalBonusElfDays,
                portraitName = daily?.takeIf { showPortraits && it.portraitRef != null }?.name,
                bonusPortraitName = bonus?.takeIf { showPortraits }?.name)
        }
        return AdventCalendarResponse(days = days)
    }

    /** History is available only after the civil day has ended in Paris. */
    @Transactional
    fun history(user: UUID, day: Int, expected: UUID? = null, simulated: LocalDate? = null, preview: Boolean = false, testFuture: Boolean = false, bonus: Boolean = false): AdventHistoryRead {
        checkDay(day)
        val time = now(expected, simulated, preview)
        if (!preview && !LocalDate.of(2026, 12, day).isBefore(date(time))) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val unseen = if (!AdventParisTime.archived(time)) latestUnseenAt(user, time, preview) else null
        if (unseen != null) return AdventHistoryRead(priorityResult = unseen)
        if (bonus && stateAt(user, day, time, preview, true).status == "unavailable") return AdventHistoryRead()
        val quiz = memberQuiz(day, bonus) ?: return AdventHistoryRead()
        val result = resultAt(user, day, time, preview, bonus)
        return AdventHistoryRead(history = AdventHistory(quiz, result, result?.falseChoice))
    }

    /** Clock and reset use the same row lock as every member operation. */
    @Transactional
    fun session(): UUID {
        val value = jdbc.query("SELECT test_session_id FROM advent_member_lock WHERE id = 1 FOR UPDATE") { rs, _ -> rs.getString(1) }.single()
        if (value != null) return UUID.fromString(value)
        return UUID.randomUUID().also { jdbc.update("UPDATE advent_member_lock SET test_session_id = ?, awards_published = FALSE WHERE id = 1", it) }
    }

    private fun requireSession(expected: UUID) {
        if (session() != expected) throw ResponseStatusException(HttpStatus.CONFLICT)
    }

    @Transactional
    fun reset(expected: UUID) {
        requireSession(expected)
        listOf("advent_score_compensations", "advent_christmas_matching_submissions", "advent_bonus_attempts", "advent_bonus_generations", "advent_bonus_replays", "advent_bonus_answers", "advent_member_discovery_attempts", "advent_member_discoveries", "advent_member_dismissals", "advent_member_attempts", "advent_member_generations", "advent_member_replays", "advent_member_answers", "advent_offline_content_conflicts").forEach { jdbc.update("DELETE FROM $it") }
        jdbc.update("DELETE FROM advent_awards_film")
        jdbc.update("UPDATE advent_member_lock SET test_session_id = ?, awards_published = FALSE, film_id = NULL, film_upload = NULL, film_upload_size = NULL, film_size = NULL, film_previewed = FALSE WHERE id = 1", UUID.randomUUID())
    }

    @Transactional
    fun replay(user: UUID, day: Int, token: UUID, expected: UUID, simulated: LocalDate? = null, closeOnly: Boolean = false, preview: Boolean = false, testFuture: Boolean = false, bonus: Boolean = false): AnswerState {
        checkDay(day)
        requireSession(expected)
        val time = now(expected, simulated, preview)
        requireGameOpen(time)
        val access = preview || (testFuture && LocalDate.of(2026, 12, day).isAfter(date(time)))
        if (closeOnly) {
            val unseen = latestUnseenAt(user, time, false)
            if (unseen != null) return AnswerState("priority", priorityResult = unseen)
        }
        val current = stateFor(user, day, time, true, access, bonus)
        if (current.replayToken != token) return if (closeOnly) AnswerState("stale") else current
        val dailyLate = if (bonus) stateFor(user, day, time, true, access, false).late else current.late
        listOf("advent_bonus_attempts", "advent_bonus_generations", "advent_bonus_replays", "advent_bonus_answers",
            "advent_member_attempts", "advent_member_generations", "advent_member_replays", "advent_member_answers").forEach {
            jdbc.update("DELETE FROM $it WHERE user_id = ? AND quiz_day = ?", user, day)
        }
        if (closeOnly) return AnswerState("cleared")
        jdbc.update("INSERT INTO advent_member_replays (user_id, quiz_day, late) VALUES (?, ?, ?)", user, day, dailyLate)
        return AnswerState("available")
    }

}

private data class MemberResultRow(val day: Int, val answerId: String, val choice: Int, val correctChoice: Int, val seen: Boolean, val late: Boolean, val bonus: Boolean, val bonusGift: AdventBonusGift?)


data class AdventCalendarDay(
    val day: Int,
    val state: String,
    val outcome: String? = null,
    val bonusState: String? = null,
    @get:JsonInclude(JsonInclude.Include.NON_DEFAULT) val bonusElfDownload: Boolean = false,
    @get:JsonInclude(JsonInclude.Include.NON_NULL) val portraitName: String? = null,
    @get:JsonInclude(JsonInclude.Include.NON_NULL) val bonusPortraitName: String? = null,
)
data class AdventCalendarResponse(val days: List<AdventCalendarDay>? = null, val priorityResult: AdventResult? = null)
data class AdventVoteTotals(val total: Int, val counts: List<Int>)

data class AdventHistory(val quiz: AdventQuiz, val result: AdventResult?, val falseChoice: Int?)

data class AdventHistoryRead(val history: AdventHistory? = null, val priorityResult: AdventResult? = null)

internal const val FILM_BLOCK = 4 * 1024 * 1024
internal const val MAX_FILM = 256 * 1024 * 1024
