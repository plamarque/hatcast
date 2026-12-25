package com.hatcast.api.notification

import com.hatcast.api.advent.AdventTestAnswers
import com.hatcast.api.advent.AdventRealClock
import com.hatcast.api.troupe.TroupeBaselineRole
import com.hatcast.api.troupe.TroupeMembershipService
import org.slf4j.LoggerFactory
import org.springframework.core.env.Environment
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component
import org.springframework.transaction.support.TransactionTemplate
import java.sql.Timestamp
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.util.UUID

/** A real-clock, best-effort invitation; marks are committed before network I/O. */
@Component
class AdventReminderJob(
    private val jdbc: JdbcTemplate,
    private val quizzes: AdventTestAnswers,
    private val environment: Environment,
    private val transactions: TransactionTemplate,
    private val sender: WebPushNotificationSender,
    private val realClock: AdventRealClock,
    private val memberships: TroupeMembershipService,
) {
    private val log = LoggerFactory.getLogger(javaClass)

    internal data class ReservedRecipient(val user: UUID, val guest: Boolean)

    @Scheduled(cron = "0 0 10 * * *", zone = "Europe/Paris", scheduler = "adventReminderScheduler")
    fun run() {
        // Development and local previews never send, irrespective of their simulated clock.
        val profiles = environment.activeProfiles.toSet()
        if (profiles.any { it in setOf("test", "dev", "offline") }) return
        if ("prod" !in profiles && !(profiles == setOf("cloud") && environment.getProperty("K_SERVICE") == "hatcast-v2")) return
        val troupe = try { UUID.fromString(environment.getProperty("hatcast.advent.troupe-id", "")) } catch (_: IllegalArgumentException) { return }
        var day: Int? = null
        val recipients = reserve(troupe) { realClock.instant().also { day = adventReminderDay(it) } }
        val payload = adventReminderPayload(day ?: return)
        recipients.forEach { (user, guest) ->
            try {
                if (!guest || canDispatchReminder(user, troupe)) sender.sendAdventPush(user, payload)
            } catch (ex: Exception) {
                log.warn("advent_reminder_failed userId={}", user, ex)
            }
        }
    }

    @Scheduled(cron = "0 */5 10,11 26 12 *", zone = "Europe/Paris", scheduler = "adventReminderScheduler")
    fun inviteToAwards() {
        val profiles = environment.activeProfiles.toSet()
        if (profiles.any { it in setOf("test", "dev", "offline") }) return
        if ("prod" !in profiles && !(profiles == setOf("cloud") && environment.getProperty("K_SERVICE") == "hatcast-v2")) return
        val troupe = runCatching { UUID.fromString(environment.getProperty("hatcast.advent.troupe-id", "")) }.getOrNull() ?: return
        val payload = NotificationPayload("Quiz de l’Avent", "Viens découvrir le palmarès du quiz de l’Avent !",
            "/avent?source=palmares", kind = "advent")
        reserveAwards(troupe, realClock.instant()).forEach { user ->
            try {
                if (canDispatchReminder(user, troupe) && awardsAvailable()) sender.sendAdventPush(user, payload)
            } catch (ex: Exception) {
                log.warn("advent_awards_invitation_failed userId={}", user, ex)
            }
        }
    }

    private fun awardsAvailable(): Boolean = jdbc.queryForObject(
        "SELECT COUNT(*) FROM advent_member_lock WHERE id = 1 AND awards_published = TRUE AND film_id IS NOT NULL",
        Int::class.java
    ) == 1

    internal fun reserveAwards(troupe: UUID, now: Instant): List<UUID> = transactions.execute {
        val local = now.atZone(ZoneId.of("Europe/Paris"))
        if (local.toLocalDate() != LocalDate.of(2026, 12, 26) || local.hour !in 10..11) return@execute emptyList()
        jdbc.queryForObject("SELECT id FROM advent_member_lock WHERE id = 1 FOR UPDATE", Int::class.java)
        if (!awardsAvailable()) return@execute emptyList()
        val users = jdbc.query("""
            SELECT DISTINCT p.user_id FROM advent_reminder_preferences p
            JOIN troupe_memberships m ON m.user_id = p.user_id AND m.troupe_id = ?
            WHERE p.enabled = TRUE AND m.status = 'ACTIVE'
            AND EXISTS (SELECT 1 FROM advent_reminder_devices s WHERE s.user_id = p.user_id)
            AND NOT EXISTS (SELECT 1 FROM advent_awards_invitations i WHERE i.user_id = p.user_id)
        """.trimIndent(), { rs, _ -> rs.getObject(1, UUID::class.java) }, troupe)
            .filter { memberships.adventParticipationRole(it, troupe) != null }
        users.forEach { jdbc.update("INSERT INTO advent_awards_invitations VALUES (?, ?)", it, Timestamp.from(now)) }
        users
    } ?: emptyList()

    private fun canDispatchReminder(user: UUID, troupe: UUID): Boolean {
        val enabled = jdbc.queryForList(
            "SELECT enabled FROM advent_reminder_preferences WHERE user_id = ?",
            Boolean::class.java, user,
        ).singleOrNull() == true
        return enabled && memberships.adventParticipationRole(user, troupe) != null
    }

    /** Does not send; the supplied time exists to exercise the reservation in isolated tests. */
    internal fun reserve(troupe: UUID, realTime: () -> Instant): List<ReservedRecipient> = transactions.execute {
            jdbc.queryForObject("SELECT id FROM advent_member_lock WHERE id = 1 FOR UPDATE", Int::class.java)
            val now = realTime()
            val day = adventReminderDay(now) ?: return@execute emptyList<ReservedRecipient>()
            if (quizzes.quiz(day) == null) return@execute emptyList<ReservedRecipient>()
            val eligible = jdbc.query("""
                SELECT p.user_id, m.baseline_role FROM advent_reminder_preferences p
                JOIN troupe_memberships m ON m.user_id = p.user_id AND m.troupe_id = ?
                WHERE p.enabled = TRUE AND m.status = 'ACTIVE'
                AND EXISTS (SELECT 1 FROM advent_reminder_devices s WHERE s.user_id = p.user_id)
                AND NOT EXISTS (SELECT 1 FROM advent_member_answers a WHERE a.user_id = p.user_id AND a.quiz_day = ?)
                AND NOT EXISTS (SELECT 1 FROM advent_reminder_attempts r WHERE r.user_id = p.user_id AND r.quiz_day = ?)
            """.trimIndent(), { rs, _ -> ReservedRecipient(UUID.fromString(rs.getString(1)), rs.getString(2) == TroupeBaselineRole.EXTERNE.name) }, troupe, day, day)
                .filter { (user, guest) -> !guest || memberships.adventParticipationRole(user, troupe) != null }
            eligible.forEach { (user, _) -> jdbc.update("INSERT INTO advent_reminder_attempts (quiz_day, user_id, attempted_at) VALUES (?, ?, ?)", day, user, Timestamp.from(now)) }
            eligible
        } ?: emptyList()
}

internal fun adventReminderDay(now: Instant): Int? {
    val local = now.atZone(ZoneId.of("Europe/Paris"))
    val date = local.toLocalDate()
    if (date.isBefore(LocalDate.of(2026, 12, 1)) || date.isAfter(LocalDate.of(2026, 12, 24)) || local.toLocalTime().isBefore(LocalTime.of(10, 0))) return null
    return date.dayOfMonth
}

internal fun adventReminderPayload(day: Int, test: Boolean = false): NotificationPayload =
    NotificationPayload("Quiz de l’Avent", "Le quiz du jour t’attend !", "/avent?jour=$day" + if (test) "&test=1" else "&source=advent_reminder", kind = "advent")
