package com.hatcast.api.notification

import com.hatcast.api.event.EventRepository
import com.hatcast.api.organizer.OrganizerScopeKind
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Propagation
import org.springframework.transaction.annotation.Transactional
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

@Service
class NotificationReminderMarkService(
    private val repository: NotificationReminderMarkRepository,
    private val eventRepository: EventRepository,
    private val jdbc: JdbcTemplate,
) {
    fun findEventTroupeId(eventId: UUID): UUID? =
        eventRepository.findById(eventId).orElse(null)?.season?.troupe?.id

    /** Claim once per recipient and actual organizer scope, including concurrent deliveries. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    fun tryClaimOrganizerScopeGrantedMark(
        scopeKind: OrganizerScopeKind,
        scopeId: UUID,
        userId: UUID,
    ): Boolean {
        val scopeColumn = when (scopeKind) {
            OrganizerScopeKind.EVENT -> "event_id"
            OrganizerScopeKind.SEASON -> "season_id"
            OrganizerScopeKind.TROUPE_ADMIN -> "troupe_id"
        }
        // A unique-key conflict means the grant was already claimed. Other integrity errors must propagate.
        return jdbc.update(
            """
            INSERT INTO notification_reminder_marks (id, intent, $scopeColumn, user_id, reminder_window, reminder_civil_date)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT DO NOTHING
            """.trimIndent(),
            UUID.randomUUID(), NotificationIntent.ORGANIZER_SCOPE_GRANTED.name, scopeId, userId,
            NotificationReminderWindow.ONCE.name, NotificationReminderMarkEntity.LEGACY_CIVIL_DATE,
        ) == 1
    }

    /**
     * Claims a deduplication mark for a notification.
     * Returns true if the mark was newly created (should dispatch), false if already exists (skip).
     * REQUIRES_NEW ensures the mark is committed independently of any outer transaction,
     * preventing rollbacks from undoing the claim.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    fun tryClaimReminderMark(
        intent: NotificationIntent,
        eventId: UUID,
        userId: UUID,
        reminderWindow: NotificationReminderWindow,
    ): Boolean {
        if (repository.existsByIntentAndEventIdAndUserIdAndReminderWindow(intent, eventId, userId, reminderWindow)) {
            return false
        }
        return try {
            repository.save(
                NotificationReminderMarkEntity(
                    intent = intent,
                    eventId = eventId,
                    userId = userId,
                    reminderWindow = reminderWindow,
                ),
            )
            true
        } catch (_: DataIntegrityViolationException) {
            false
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    fun tryClaimPeriodicReminderMark(
        intent: NotificationIntent,
        eventId: UUID,
        userId: UUID,
        civilDate: LocalDate,
    ): Boolean {
        if (repository.existsByIntentAndEventIdAndUserIdAndReminderCivilDate(intent, eventId, userId, civilDate)) {
            return false
        }
        return try {
            repository.save(
                NotificationReminderMarkEntity(
                    intent = intent,
                    eventId = eventId,
                    userId = userId,
                    reminderWindow = NotificationReminderWindow.ONCE,
                    reminderCivilDate = civilDate,
                ),
            )
            true
        } catch (_: DataIntegrityViolationException) {
            false
        }
    }

    fun findLatestSentAt(
        intent: NotificationIntent,
        eventId: UUID,
        userId: UUID,
    ): Instant? =
        repository
            .findTopByIntentAndEventIdAndUserIdAndReminderCivilDateNotOrderBySentAtDesc(
                intent,
                eventId,
                userId,
                NotificationReminderMarkEntity.LEGACY_CIVIL_DATE,
            )?.sentAt
}
