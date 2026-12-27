package com.hatcast.api.calendar

import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseBuilder
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseType
import java.util.Base64
import java.util.UUID

class GoogleCalendarGrantStoreTest {
    @Test fun `grants are encrypted and isolated and disconnect invalidates callbacks`() {
        val db = EmbeddedDatabaseBuilder().generateUniqueName(true).setType(EmbeddedDatabaseType.H2).build()
        try {
            val jdbc = JdbcTemplate(db)
            jdbc.execute("CREATE TABLE users(id UUID PRIMARY KEY)")
            jdbc.execute("CREATE TABLE google_calendar_locks(user_id UUID PRIMARY KEY, oauth_generation BIGINT NOT NULL DEFAULT 0)")
            jdbc.execute("CREATE TABLE google_calendar_grants(user_id UUID PRIMARY KEY, encrypted_refresh_token TEXT, account_identifier VARCHAR(320), account_subject VARCHAR(255), authorization_expired BOOLEAN DEFAULT FALSE, titles_allowed BOOLEAN DEFAULT FALSE)")
            val first = UUID.randomUUID(); val second = UUID.randomUUID()
            jdbc.update("INSERT INTO users(id) VALUES (?), (?)", first, second)
            jdbc.execute("CREATE TABLE troupe_calendar_readers (user_id UUID, troupe_id UUID, account_subject TEXT, account_identifier TEXT, wanted BOOLEAN, confirmed BOOLEAN)")
            val store = GoogleCalendarGrantStore(jdbc, CalendarCrypto(Base64.getEncoder().encodeToString(ByteArray(32) { 7 })), CalendarUserLock(jdbc), org.mockito.kotlin.mock())
            assertTrue(store.saveIfCurrent(first, "first-secret", "first@example.test", "first-sub", 0L))
            assertTrue(store.saveIfCurrent(second, "second-secret", "second@example.test", "second-sub", 0L))
            assertFalse(jdbc.queryForObject("SELECT encrypted_refresh_token FROM google_calendar_grants WHERE user_id = ?", String::class.java, first)!!.contains("first-secret"))
            store.markExpired(first, "different-sub")
            assertFalse(store.find(first)!!.expired)
            store.markExpired(first, "first-sub")
            assertTrue(store.find(first)!!.expired)
            assertFalse(store.find(second)!!.expired)
            val generation = store.oauthGeneration(first)
            store.delete(first)
            assertFalse(store.saveIfCurrent(first, "stale", null, "old", generation))
            assertNull(store.find(first))
            assertEquals("second-secret", store.find(second)!!.refreshToken)
        } finally { db.shutdown() }
    }
}
