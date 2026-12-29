package com.hatcast.api.poll

import com.hatcast.api.notification.NotificationDispatcher
import com.hatcast.api.notification.NotificationIntent
import com.hatcast.api.notification.NotificationPayload
import com.hatcast.api.troupe.PollsModuleService
import org.slf4j.LoggerFactory
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.RowMapper
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Service
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.TransactionSynchronization
import org.springframework.transaction.support.TransactionSynchronizationManager
import org.springframework.transaction.support.TransactionTemplate
import java.time.Duration
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.util.UUID

data class PollReminderResult(var eligible: Int = 0, var sent: Int = 0)

@Service
class PollNotifications(
    private val jdbc: JdbcTemplate,
    private val clock: PollClock,
    private val module: PollsModuleService,
    private val dispatcher: NotificationDispatcher,
    transactionManager: PlatformTransactionManager,
) {
    private val transactions = TransactionTemplate(transactionManager)
    private val log = LoggerFactory.getLogger(javaClass)

    private data class Poll(
        val id: UUID,
        val slug: String,
        val name: String,
        val question: String,
        val opened: Instant?,
        val deadline: Instant?,
        val closed: Boolean,
        val slot: Long,
        val allAnswered: Boolean,
        val closureReported: Boolean,
    )

    private data class Member(val id: UUID, val organizer: Boolean, val answered: Boolean)

    private fun load(id: UUID): Poll? = jdbc.query(
        """
        SELECT p.*, t.slug, t.name FROM polls p JOIN troupes t ON t.id = p.troupe_id
        WHERE p.id = ? AND t.polls_enabled = TRUE
        """.trimIndent(),
        RowMapper { row, _ ->
            Poll(
                id, row.getString("slug"), row.getString("name"), row.getString("question"),
                row.getObject("notification_opened_at", OffsetDateTime::class.java)?.toInstant(),
                row.getObject("deadline", OffsetDateTime::class.java)?.toInstant(),
                row.getTimestamp("closed_at") != null, row.getLong("notification_slot"),
                row.getBoolean("notification_all_answered"), row.getBoolean("notification_closed"),
            )
        }, id,
    ).singleOrNull()

    private fun members(id: UUID): List<Member> = jdbc.query(
        """
        SELECT m.user_id, m.baseline_role, r.respondent_user_id,
               EXISTS (SELECT 1 FROM poll_audit a WHERE a.poll_id = p.id AND a.action = 'CREATED'
                       AND a.actor_user_id = m.user_id) AS creator
        FROM polls p JOIN troupe_memberships m ON m.troupe_id = p.troupe_id
        LEFT JOIN poll_responses r ON r.poll_id = p.id AND r.respondent_user_id = m.user_id
        WHERE p.id = ? AND m.status = 'ACTIVE' AND m.baseline_role <> 'EXTERNE'
        """.trimIndent(),
        RowMapper { row, _ ->
            Member(
                row.getObject("user_id", UUID::class.java),
                row.getBoolean("creator") || row.getString("baseline_role") == "TROUPE_ADMIN",
                row.getObject("respondent_user_id") != null,
            )
        }, id,
    )

    fun open(id: UUID, actor: UUID, now: Instant) {
        jdbc.update(
            """
            UPDATE polls SET notification_opened_at = ?, notification_slot = 0,
                notification_all_answered = FALSE, notification_closed = FALSE WHERE id = ?
            """.trimIndent(), now.atOffset(ZoneOffset.UTC), id,
        )
        val poll = load(id) ?: return
        val members = members(id)
        send(poll, NotificationIntent.POLL_INVITATION, members.filter { !it.answered && it.id != actor })
        reportCompletion(poll, members)
    }

    fun remind(id: UUID): PollReminderResult {
        val result = PollReminderResult()
        val poll = load(id) ?: return result
        send(poll, NotificationIntent.POLL_MANUAL_REMINDER, members(id).filterNot { it.answered }, result)
        return result
    }

    // PollService and the scheduler hold the troupe and poll locks in that order.
    fun check(id: UUID, now: Instant, closing: Boolean = false) {
        val poll = load(id) ?: return
        val opened = poll.opened ?: return
        if (poll.closureReported) return
        if (closing || poll.closed || poll.deadline?.let { now >= it } == true) {
            jdbc.update("UPDATE polls SET notification_closed = TRUE WHERE id = ?", id)
            send(poll, NotificationIntent.POLL_CLOSED, members(id).filter { it.organizer })
            return
        }
        val slot = Duration.between(opened, now).toDays()
        val due = slot > poll.slot && (poll.deadline != null || slot <= 3)
        if (!due && poll.allAnswered) return
        val members = members(id)
        reportCompletion(poll, members)
        if (!due) return
        jdbc.update("UPDATE polls SET notification_slot = ? WHERE id = ?", slot, id)
        send(poll, NotificationIntent.POLL_AUTO_REMINDER, members.filterNot { it.answered })
    }

    private fun reportCompletion(poll: Poll, members: List<Member>) {
        if (poll.allAnswered || members.isEmpty() || members.any { !it.answered }) return
        jdbc.update("UPDATE polls SET notification_all_answered = TRUE WHERE id = ?", poll.id)
        send(poll, NotificationIntent.POLL_ALL_ANSWERED, members.filter { it.organizer })
    }

    private fun send(poll: Poll, intent: NotificationIntent, recipients: List<Member>, result: PollReminderResult? = null) {
        if (recipients.isEmpty()) return
        val title = when (intent) {
            NotificationIntent.POLL_INVITATION -> "Un sondage dans ${poll.name}"
            NotificationIntent.POLL_AUTO_REMINDER, NotificationIntent.POLL_MANUAL_REMINDER -> "Rappel de sondage · ${poll.name}"
            NotificationIntent.POLL_ALL_ANSWERED -> "Tout le monde a répondu · ${poll.name}"
            NotificationIntent.POLL_CLOSED -> "Sondage clôturé · ${poll.name}"
            else -> error("Intention étrangère aux sondages")
        }
        val payload = NotificationPayload(title, poll.question, "/troupes/${poll.slug}/sondages/${poll.id}")
        TransactionSynchronizationManager.registerSynchronization(object : TransactionSynchronization {
            override fun afterCommit() {
                val current = load(poll.id) ?: return
                val report = intent == NotificationIntent.POLL_ALL_ANSWERED || intent == NotificationIntent.POLL_CLOSED
                if (!report && (current.opened != poll.opened || current.closed ||
                        current.deadline?.let { clock.now() >= it } == true)) return
                val eligible = members(poll.id).filter { if (report) it.organizer else !it.answered }.map { it.id }.toSet()
                for (member in recipients) {
                    if (member.id !in eligible) continue
                    if (result != null) result.eligible++
                    try {
                        if (dispatcher.dispatchPoll(member.id, intent, payload) && result != null) result.sent++
                    } catch (ex: Exception) {
                        log.error("poll_delivery_failed pollId={} intent={} userId={}", poll.id, intent, member.id, ex)
                    }
                }
            }
        })
    }

    @Scheduled(fixedDelayString = "\${hatcast.notification.poll-scan-ms:60000}")
    fun tick() {
        val now = clock.now()
        val candidates = jdbc.query(
            """
            SELECT p.id, p.troupe_id FROM polls p JOIN troupes t ON t.id = p.troupe_id
            WHERE t.polls_enabled = TRUE AND p.notification_opened_at IS NOT NULL AND NOT p.notification_closed
              AND (p.deadline IS NOT NULL OR p.notification_slot < 3 OR NOT p.notification_all_answered)
            """.trimIndent(),
            RowMapper { row, _ -> row.getObject("id", UUID::class.java) to row.getObject("troupe_id", UUID::class.java) },
        )
        for ((id, troupeId) in candidates) {
            try {
                transactions.executeWithoutResult {
                    if (!module.lockEnabled(troupeId)) return@executeWithoutResult
                    jdbc.query("SELECT id FROM polls WHERE id = ? FOR UPDATE", RowMapper { row, _ -> row.getObject(1) }, id)
                    check(id, now)
                }
            } catch (ex: Exception) {
                log.error("poll_notification_failed pollId={}", id, ex)
            }
        }
    }
}
