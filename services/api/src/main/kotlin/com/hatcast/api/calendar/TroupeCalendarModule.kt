package com.hatcast.api.calendar

import com.hatcast.api.audit.AuditActionType
import com.hatcast.api.audit.AuditEventRecorder
import com.hatcast.api.audit.AuditRecordRequest
import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.troupe.TroupeMembershipService
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.util.UUID
import org.springframework.beans.factory.annotation.Value
import org.springframework.context.ApplicationEventPublisher

data class CalendarModuleRequest(val enabled: Boolean? = null)
data class CalendarWriterTarget(val troupeId: UUID, val generation: Long, val slug: String, val sharing: Boolean = false) : java.io.Serializable
data class CalendarModuleStatus(
    val enabled: Boolean,
    val writerAccount: String? = null,
    val sharingEnabled: Boolean = false,
    val sharingReady: Boolean = false,
    val syncState: String? = null,
)

@Service
class TroupeCalendarModule(
    private val jdbc: JdbcTemplate,
    private val memberships: TroupeMembershipService,
    private val audit: AuditEventRecorder,
    private val crypto: CalendarCrypto,
    private val publisher: ApplicationEventPublisher,
    @Value("\${hatcast.calendar.sharing-enabled:false}") internal val sharingEnabled: Boolean,
) {
    fun requireEnabled(troupeId: UUID) {
        val enabled = jdbc.queryForObject("SELECT google_calendar_enabled FROM troupes WHERE id = ?", Boolean::class.java, troupeId)
        if (enabled != true) throw ResponseStatusException(HttpStatus.NOT_FOUND)
    }

    fun requireMember(principal: SessionUserPrincipal, troupeId: UUID?) {
        if (troupeId != null) {
            requireEnabled(troupeId)
            if (memberships.isActiveMember(principal.userId, troupeId)) return
        } else {
            val count = jdbc.queryForObject(
                """SELECT count(*) FROM troupe_memberships m JOIN troupes t ON t.id = m.troupe_id
                   WHERE m.user_id = ? AND m.status = 'ACTIVE' AND m.baseline_role <> 'EXTERNE'
                   AND t.google_calendar_enabled = TRUE""", Long::class.java, principal.userId,
            )
            if (count != null && count > 0) return
        }
        throw ResponseStatusException(HttpStatus.NOT_FOUND)
    }

    @Transactional
    fun update(troupeId: UUID, principal: SessionUserPrincipal, enabled: Boolean?): CalendarModuleStatus {
        memberships.requireTroupeAdmin(principal.userId, troupeId)
        if (enabled == null) throw ResponseStatusException(HttpStatus.BAD_REQUEST)
        val before = jdbc.queryForObject("SELECT google_calendar_enabled FROM troupes WHERE id = ? FOR UPDATE", Boolean::class.java, troupeId)
        if (before != enabled) {
            if (!enabled && jdbc.queryForObject("SELECT count(*) FROM troupe_calendar_readers WHERE troupe_id = ?", Int::class.java, troupeId)!! > 0) {
                throw ResponseStatusException(HttpStatus.CONFLICT, "Retire les accès au calendrier avant de désactiver le module.")
            }
            jdbc.update("UPDATE troupes SET google_calendar_enabled = ?, google_calendar_generation = google_calendar_generation + 1 WHERE id = ?", enabled, troupeId)
            if (!enabled) jdbc.update("DELETE FROM troupe_google_calendar_grants WHERE troupe_id = ?", troupeId)
            audit.record(AuditRecordRequest(
                actionType = AuditActionType.TROUPE_GOOGLE_CALENDAR_MODULE_UPDATED,
                actorUserId = principal.userId, troupeId = troupeId,
                before = mapOf("enabled" to before), after = mapOf("enabled" to enabled),
            ))
        }
        return status(troupeId, principal)
    }

    fun status(troupeId: UUID, principal: SessionUserPrincipal): CalendarModuleStatus {
        memberships.requireTroupeAdmin(principal.userId, troupeId)
        return jdbc.queryForObject(
            """SELECT t.google_calendar_enabled, g.account_identifier, g.sharing_allowed, c.sync_state
               FROM troupes t LEFT JOIN troupe_calendar_sync c ON c.troupe_id = t.id
               LEFT JOIN troupe_google_calendar_grants g ON g.troupe_id = t.id
               AND EXISTS (SELECT 1 FROM troupe_memberships m WHERE m.troupe_id = t.id AND m.user_id = g.admin_user_id
               AND m.status = 'ACTIVE' AND m.baseline_role = 'TROUPE_ADMIN') WHERE t.id = ?""",
            { rs, _ -> CalendarModuleStatus(rs.getBoolean(1), rs.getString(2), sharingEnabled,
                sharingEnabled && rs.getBoolean(3), if (sharingEnabled) rs.getString(4) else null) }, troupeId,
        )!!
    }

    @Transactional
    fun writerTarget(troupeId: UUID, principal: SessionUserPrincipal): CalendarWriterTarget {
        memberships.requireTroupeAdmin(principal.userId, troupeId)
        requireEnabled(troupeId)
        jdbc.update("UPDATE troupes SET google_calendar_generation = google_calendar_generation + 1 WHERE id = ? AND google_calendar_enabled = TRUE", troupeId)
        return lockedTarget(troupeId)
    }

    private fun lockedTarget(troupeId: UUID): CalendarWriterTarget = jdbc.query(
        "SELECT google_calendar_generation, slug FROM troupes WHERE id = ? AND google_calendar_enabled = TRUE FOR UPDATE",
        { rs, _ -> CalendarWriterTarget(troupeId, rs.getLong(1), rs.getString(2), sharingEnabled) }, troupeId,
    ).firstOrNull() ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)

    @Transactional
    internal fun saveWriter(target: CalendarWriterTarget, userId: UUID, token: String, email: String, subject: String): Boolean {
        memberships.requireTroupeAdmin(userId, target.troupeId)
        if (lockedTarget(target.troupeId) != target) return false
        val owner = jdbc.query("SELECT owner_subject FROM troupe_calendar_sync WHERE troupe_id = ?", { row, _ -> row.getString(1) }, target.troupeId).firstOrNull()
        if (owner != null && (owner != subject || !target.sharing)) return false
        jdbc.update("DELETE FROM troupe_google_calendar_grants WHERE troupe_id = ?", target.troupeId)
        jdbc.update(
            """INSERT INTO troupe_google_calendar_grants
               (troupe_id, admin_user_id, account_subject, account_identifier, encrypted_refresh_token, sharing_allowed)
               VALUES (?, ?, ?, ?, ?, ?)""", target.troupeId, userId, subject, email, crypto.encrypt(token), target.sharing,
        )
        if (target.sharing) {
            if (owner == null) jdbc.update(
                "INSERT INTO troupe_calendar_sync (troupe_id, owner_subject, sync_state) VALUES (?, ?, 'new')",
                target.troupeId, subject,
            )
            publisher.publishEvent(CalendarChanged(target.troupeId))
        }
        return true
    }
}
