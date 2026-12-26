package com.hatcast.api.calendar

import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.event.EventRepository
import com.hatcast.api.troupe.TroupeMembershipService
import org.springframework.beans.factory.annotation.Value
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.TransactionDefinition
import org.springframework.transaction.event.TransactionPhase
import org.springframework.transaction.event.TransactionalEventListener
import org.springframework.transaction.support.TransactionTemplate
import org.springframework.web.server.ResponseStatusException
import java.util.UUID

data class CalendarChanged(
    val troupeId: UUID,
    val eventId: UUID? = null,
    val departedUser: UUID? = null,
    val readersOnly: Boolean = false,
)
data class CalendarFollow(val troupeId: UUID, val name: String, val state: String, val calendarId: String? = null)

@Service
class TroupeCalendarSync(
    private val jdbc: JdbcTemplate,
    private val module: TroupeCalendarModule,
    private val memberships: TroupeMembershipService,
    private val grants: GoogleCalendarGrantStore,
    private val userLock: CalendarUserLock,
    private val oauth: GoogleCalendarOAuth,
    private val crypto: CalendarCrypto,
    private val provider: GoogleTroupeCalendar,
    private val events: EventRepository,
    transactionManager: PlatformTransactionManager,
    @Value("\${hatcast.notification.email.public-web-origin}") private val origin: String,
) {
    private val transaction = TransactionTemplate(transactionManager).apply {
        propagationBehavior = TransactionDefinition.PROPAGATION_REQUIRES_NEW
    }

    fun follows(userId: UUID): List<CalendarFollow> {
        if (!module.sharingEnabled) return emptyList()
        return jdbc.query(
            """SELECT t.id, t.name, c.calendar_id, r.wanted, r.confirmed
               FROM troupe_calendar_sync c JOIN troupes t ON t.id = c.troupe_id
               JOIN troupe_memberships m ON m.troupe_id = t.id AND m.user_id = ?
               LEFT JOIN troupe_calendar_readers r ON r.troupe_id = t.id AND r.user_id = m.user_id
               WHERE m.status = 'ACTIVE' AND m.baseline_role <> 'EXTERNE' AND t.google_calendar_enabled = TRUE
               AND c.calendar_id IS NOT NULL AND (r.user_id IS NOT NULL OR EXISTS (
                   SELECT 1 FROM troupe_google_calendar_grants g JOIN troupe_memberships a ON a.troupe_id = g.troupe_id
                   AND a.user_id = g.admin_user_id WHERE g.troupe_id = t.id AND g.sharing_allowed = TRUE
                   AND a.status = 'ACTIVE' AND a.baseline_role = 'TROUPE_ADMIN'
               )) ORDER BY t.name""",
            { row, _ ->
                val state = when {
                    row.getObject("wanted") == null -> "available"
                    !row.getBoolean("wanted") -> "removal-pending"
                    row.getBoolean("confirmed") -> "reader"
                    else -> "pending"
                }
                CalendarFollow(row.getObject("id", UUID::class.java), row.getString("name"), state,
                    if (state == "reader") row.getString("calendar_id") else null)
            }, userId,
        )
    }

    fun follow(principal: SessionUserPrincipal, troupeId: UUID, wanted: Boolean): CalendarFollow {
        val user = principal.userId
        if (!module.sharingEnabled) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        module.requireMember(principal, troupeId)
        transaction.executeWithoutResult {
            userLock.acquire(user)
            val locked = jdbc.query("SELECT id FROM troupes WHERE id = ? FOR UPDATE", { row, _ -> row.getObject(1) }, troupeId)
            if (locked.isEmpty()) throw ResponseStatusException(HttpStatus.NOT_FOUND)
            module.requireMember(principal, troupeId)
            val item = follows(user).firstOrNull { it.troupeId == troupeId } ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
            if (!wanted) {
                withdraw(troupeId, user)
            } else {
                val grant = grants.find(user)?.takeUnless { it.expired } ?: throw ResponseStatusException(HttpStatus.UNAUTHORIZED)
                val email = grant.account ?: throw ResponseStatusException(HttpStatus.UNAUTHORIZED)
                if (item.state == "available") {
                    val taken = jdbc.queryForObject(
                        """SELECT count(*) FROM troupe_calendar_readers WHERE troupe_id = ?
                           AND (account_subject = ? OR account_identifier = ?)""", Int::class.java, troupeId, grant.subject, email,
                    )
                    if (taken != 0) throw ResponseStatusException(HttpStatus.CONFLICT)
                    val owner = jdbc.queryForObject("SELECT owner_subject FROM troupe_calendar_sync WHERE troupe_id = ?", String::class.java, troupeId)
                    if (owner == grant.subject) throw ResponseStatusException(HttpStatus.CONFLICT)
                    jdbc.update(
                        """INSERT INTO troupe_calendar_readers (troupe_id, user_id, account_subject, account_identifier, wanted)
                           VALUES (?, ?, ?, ?, TRUE)""", troupeId, user, grant.subject, email,
                    )
                } else if (item.state == "removal-pending") throw ResponseStatusException(HttpStatus.CONFLICT)
            }
        }
        synchronize(CalendarChanged(troupeId, readersOnly = true))
        return follows(user).firstOrNull { it.troupeId == troupeId } ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
    }

    private fun withdraw(troupeId: UUID, user: UUID) {
        jdbc.update("UPDATE troupe_calendar_readers SET wanted = FALSE, confirmed = FALSE WHERE troupe_id = ? AND user_id = ?", troupeId, user)
    }

    fun retry(principal: SessionUserPrincipal, troupeId: UUID): CalendarModuleStatus {
        if (!module.sharingEnabled) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        module.requireEnabled(troupeId)
        val status = module.status(troupeId, principal)
        if (!status.sharingReady) throw ResponseStatusException(HttpStatus.CONFLICT)
        synchronize(CalendarChanged(troupeId))
        return module.status(troupeId, principal)
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    fun synchronize(change: CalendarChanged) {
        if (!module.sharingEnabled) return
        val troupeId = change.troupeId
        try {
            val create = transaction.execute {
                change.departedUser?.let { withdraw(troupeId, it) }
                jdbc.update("UPDATE troupe_calendar_sync SET sync_state = 'creation-unknown' WHERE troupe_id = ? AND sync_state = 'new'", troupeId) == 1
            } == true
            transaction.executeWithoutResult {
                val state = jdbc.query(
                    "SELECT calendar_id, sync_state FROM troupe_calendar_sync WHERE troupe_id = ? FOR UPDATE",
                    { row, _ -> row.getString(1) to row.getString(2) }, troupeId,
                ).firstOrNull() ?: return@executeWithoutResult
                if (state.first == null && !create && state.second == "creation-unknown") return@executeWithoutResult
                val token = try {
                    writerToken(troupeId)
                } catch (_: Exception) {
                    jdbc.update("UPDATE troupe_calendar_sync SET sync_state = ? WHERE troupe_id = ?",
                        if (state.first == null) "new" else "pending", troupeId)
                    return@executeWithoutResult
                }
                val calendar = state.first ?: provider.create(token, jdbc.queryForObject("SELECT name FROM troupes WHERE id = ?", String::class.java, troupeId)!!)
                if (state.first == null) jdbc.update("UPDATE troupe_calendar_sync SET calendar_id = ? WHERE troupe_id = ?", calendar, troupeId)
                val fullSync = change.eventId == null && change.departedUser == null && !change.readersOnly
                var ready = change.eventId != null || syncReaders(troupeId, token, calendar)
                if ((fullSync || change.eventId != null) && !syncEvents(change, token, calendar)) ready = false
                val result = if (ready && (fullSync || state.second == "ready")) "ready" else "pending"
                jdbc.update("UPDATE troupe_calendar_sync SET sync_state = ? WHERE troupe_id = ?", result, troupeId)
            }
        } catch (_: Exception) {
            // Provider failure must not undo the committed HatCast action or expose account details.
            runCatching {
                transaction.executeWithoutResult {
                    jdbc.update("UPDATE troupe_calendar_sync SET sync_state = 'pending' WHERE troupe_id = ? AND calendar_id IS NOT NULL", troupeId)
                }
            }
        }
    }

    private fun writerToken(troupeId: UUID): String {
        module.requireEnabled(troupeId)
        val encrypted = jdbc.queryForObject(
            """SELECT g.encrypted_refresh_token FROM troupe_google_calendar_grants g
               JOIN troupe_calendar_sync c ON c.troupe_id = g.troupe_id AND c.owner_subject = g.account_subject
               JOIN troupe_memberships m ON m.troupe_id = g.troupe_id AND m.user_id = g.admin_user_id
               WHERE g.troupe_id = ? AND g.sharing_allowed = TRUE AND m.status = 'ACTIVE' AND m.baseline_role = 'TROUPE_ADMIN'""",
            String::class.java, troupeId,
        )!!
        return oauth.writerToken(crypto.decrypt(encrypted))
    }

    private data class Reader(val user: UUID, val subject: String, val email: String, val wanted: Boolean)

    private fun syncReaders(troupeId: UUID, token: String, calendar: String): Boolean {
        var ready = true
        val readers = jdbc.query(
            """SELECT user_id, account_subject, account_identifier, wanted FROM troupe_calendar_readers
               WHERE troupe_id = ? ORDER BY wanted""",
            { row, _ -> Reader(row.getObject(1, UUID::class.java), row.getString(2), row.getString(3), row.getBoolean(4)) }, troupeId,
        )
        for (reader in readers) {
            val grant = if (reader.wanted) grants.find(reader.user) else null
            val wanted = grant != null && grant.subject == reader.subject && grant.account == reader.email &&
                memberships.isActiveMember(reader.user, troupeId) &&
                jdbc.queryForObject("SELECT wanted FROM troupe_calendar_readers WHERE troupe_id = ? AND user_id = ?", Boolean::class.java, troupeId, reader.user) == true
            if (!wanted) withdraw(troupeId, reader.user)
            try {
                provider.reader(token, calendar, reader.email, wanted)
                if (wanted) {
                    jdbc.update("UPDATE troupe_calendar_readers SET confirmed = TRUE WHERE troupe_id = ? AND user_id = ? AND wanted = TRUE", troupeId, reader.user)
                } else {
                    jdbc.update("DELETE FROM troupe_calendar_readers WHERE troupe_id = ? AND user_id = ? AND wanted = FALSE", troupeId, reader.user)
                }
            } catch (_: Exception) {
                jdbc.update("UPDATE troupe_calendar_readers SET confirmed = FALSE WHERE troupe_id = ? AND user_id = ?", troupeId, reader.user)
                ready = false
            }
        }
        return ready
    }

    private fun syncEvents(change: CalendarChanged, token: String, calendar: String): Boolean {
        val troupeId = change.troupeId
        val published = if (change.eventId == null) events.publishedForCalendar(troupeId).associateBy { it.id }
        else events.publishedForCalendar(troupeId, change.eventId).associateBy { it.id }
        val mapped = jdbc.query("SELECT event_id FROM troupe_calendar_events WHERE troupe_id = ?",
            { row, _ -> row.getObject(1, UUID::class.java) }, troupeId).toSet()
        val ids = (mapped + published.keys).filter { change.eventId == null || change.eventId == it }
        var ready = true
        for (id in ids) {
            val projection = published[id]?.troupeCalendarProjection(troupeId, origin)
            if (id !in mapped) jdbc.update("INSERT INTO troupe_calendar_events (troupe_id, event_id) VALUES (?, ?)", troupeId, id)
            try {
                provider.event(token, calendar, id, projection)
                if (projection == null) jdbc.update("DELETE FROM troupe_calendar_events WHERE troupe_id = ? AND event_id = ?", troupeId, id)
            } catch (_: Exception) {
                ready = false
            }
        }
        return ready
    }
}
