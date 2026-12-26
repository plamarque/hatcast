package com.hatcast.api.calendar

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional
import org.springframework.transaction.annotation.Propagation
import java.util.UUID

internal data class CalendarGrant(val refreshToken: String, val account: String?, val subject: String, val expired: Boolean)

@Repository
class GoogleCalendarGrantStore(
    private val jdbc: JdbcTemplate,
    private val crypto: CalendarCrypto,
    private val userLock: CalendarUserLock,
    private val publisher: org.springframework.context.ApplicationEventPublisher,
) {
    internal fun find(userId: UUID): CalendarGrant? = jdbc.query(
        "SELECT encrypted_refresh_token, account_identifier, account_subject, (authorization_expired OR NOT titles_allowed) FROM google_calendar_grants WHERE user_id = ?",
        { row, _ -> CalendarGrant(crypto.decrypt(row.getString(1)), row.getString(2), row.getString(3), row.getBoolean(4)) }, userId,
    ).firstOrNull()

    @Transactional
    internal fun oauthGeneration(userId: UUID): Long {
        userLock.acquire(userId)
        return jdbc.queryForObject("SELECT oauth_generation FROM google_calendar_locks WHERE user_id = ?", Long::class.java, userId)!!
    }

    @Transactional
    internal fun saveIfCurrent(userId: UUID, token: String, account: String?, subject: String, generation: Long): Boolean {
        userLock.acquire(userId)
        val current = jdbc.queryForObject("SELECT oauth_generation FROM google_calendar_locks WHERE user_id = ?", Long::class.java, userId)!!
        if (current != generation) return false
        save(userId, token, account, subject)
        advanceGeneration(userId)
        return true
    }

    private fun save(userId: UUID, token: String, account: String?, subject: String) {
        userLock.acquire(userId)
        withdrawReaders(userId, subject, account)
        val encrypted = crypto.encrypt(token)
        val updated = jdbc.update("UPDATE google_calendar_grants SET encrypted_refresh_token = ?, account_identifier = ?, account_subject = ?, authorization_expired = FALSE, titles_allowed = TRUE WHERE user_id = ?", encrypted, account, subject, userId)
        if (updated == 0) jdbc.update("INSERT INTO google_calendar_grants (user_id, encrypted_refresh_token, account_identifier, account_subject, titles_allowed) VALUES (?, ?, ?, ?, TRUE)", userId, encrypted, account, subject)
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    internal fun markExpired(userId: UUID, subject: String) { jdbc.update("UPDATE google_calendar_grants SET authorization_expired = TRUE WHERE user_id = ? AND account_subject = ?", userId, subject) }
    @Transactional
    fun delete(userId: UUID) {
        userLock.acquire(userId)
        advanceGeneration(userId)
        withdrawReaders(userId, null, null)
        jdbc.update("DELETE FROM google_calendar_grants WHERE user_id = ?", userId)
    }

    private fun withdrawReaders(userId: UUID, subject: String?, account: String?) {
        val readers = jdbc.query("SELECT troupe_id, account_subject, account_identifier FROM troupe_calendar_readers WHERE user_id = ?",
            { row, _ -> Triple(row.getObject(1, UUID::class.java), row.getString(2), row.getString(3)) }, userId)
        for ((troupeId, previousSubject, previousAccount) in readers) {
            if (subject != previousSubject || account != previousAccount) {
                jdbc.update("UPDATE troupe_calendar_readers SET wanted = FALSE, confirmed = FALSE WHERE user_id = ? AND troupe_id = ?", userId, troupeId)
                publisher.publishEvent(CalendarChanged(troupeId, departedUser = userId))
            }
        }
    }

    private fun advanceGeneration(userId: UUID) {
        jdbc.update("UPDATE google_calendar_locks SET oauth_generation = oauth_generation + 1 WHERE user_id = ?", userId)
    }
}
