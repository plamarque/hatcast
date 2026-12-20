package com.hatcast.api.notification

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Test
import org.springframework.core.io.ClassPathResource
import org.springframework.jdbc.datasource.init.ScriptUtils
import java.sql.DriverManager
import java.sql.SQLIntegrityConstraintViolationException
import java.util.UUID

class OrganizerScopeNotificationMarkMigrationTest {
    @Test
    fun `V114 keeps existing event marks and gives each organizer scope its own foreign key and dedupe`() {
        val url = "jdbc:h2:mem:scope_mark_${UUID.randomUUID()};MODE=PostgreSQL;" +
            "INIT=CREATE DOMAIN IF NOT EXISTS TIMESTAMPTZ AS TIMESTAMP WITH TIME ZONE"
        val userId = UUID.randomUUID()
        // A UUID can occur in more than one scope table, independently of its kind.
        val scopeId = UUID.randomUUID()
        DriverManager.getConnection(url, "sa", "").use { db ->
            db.createStatement().use { sql ->
                for (table in listOf("users", "events", "seasons", "troupes")) {
                    sql.execute("CREATE TABLE $table (id UUID PRIMARY KEY)")
                    val id = if (table == "users") userId else scopeId
                    sql.execute("INSERT INTO $table VALUES ('$id')")
                }
                ScriptUtils.executeSqlScript(db, ClassPathResource("db/migration/V51__notification_reminder_marks.sql"))
                ScriptUtils.executeSqlScript(db, ClassPathResource("db/migration/V61__notification_reminder_marks_civil_date.sql"))

                sql.execute("""
                    INSERT INTO notification_reminder_marks (id, intent, event_id, user_id, reminder_window, sent_at, reminder_civil_date) VALUES
                    ('${UUID.randomUUID()}', 'ORGANIZER_SCOPE_GRANTED', '$scopeId', '$userId', 'ONCE', '2026-01-01T10:00:00Z', '1970-01-01'),
                    ('${UUID.randomUUID()}', 'ASSIGNEE_PRESENCE_REMINDER', '$scopeId', '$userId', 'DAYS_7', '2026-01-01T10:00:00Z', '1970-01-01'),
                    ('${UUID.randomUUID()}', 'AVAILABILITY_PENDING_REMINDER', '$scopeId', '$userId', 'ONCE', '2026-01-06T10:00:00Z', '2026-01-06')
                """.trimIndent())
                fun historicalRows(): List<List<String>> = sql.executeQuery("""
                    SELECT id, intent, event_id, user_id, reminder_window, sent_at, reminder_civil_date
                    FROM notification_reminder_marks ORDER BY id
                """.trimIndent()).use { rows ->
                    buildList {
                        while (rows.next()) add((1..7).map { rows.getString(it) })
                    }
                }
                val before = historicalRows()
                ScriptUtils.executeSqlScript(db, ClassPathResource("db/migration/V114__organizer_scope_notification_marks.sql"))
                assertEquals(before, historicalRows())

                fun claim(column: String, id: UUID = scopeId): Int = sql.executeUpdate("""
                    INSERT INTO notification_reminder_marks (id, intent, $column, user_id, reminder_window)
                    VALUES ('${UUID.randomUUID()}', 'ORGANIZER_SCOPE_GRANTED', '$id', '$userId', 'ONCE')
                    ON CONFLICT DO NOTHING
                """.trimIndent())
                assertEquals(0, claim("event_id"))
                assertEquals(1, claim("season_id"))
                assertEquals(1, claim("troupe_id"))
                assertEquals(0, claim("season_id"))
                assertEquals(0, claim("troupe_id"))
                assertThrows(SQLIntegrityConstraintViolationException::class.java) { claim("season_id", UUID.randomUUID()) }
                assertThrows(SQLIntegrityConstraintViolationException::class.java) {
                    sql.execute("""
                        INSERT INTO notification_reminder_marks (id, intent, season_id, event_id, user_id, reminder_window)
                        VALUES ('${UUID.randomUUID()}', 'ORGANIZER_SCOPE_GRANTED', '$scopeId', '$scopeId', '$userId', 'ONCE')
                    """.trimIndent())
                }

                fun markCount(): Int = sql.executeQuery("SELECT COUNT(*) FROM notification_reminder_marks").use { rows ->
                    rows.next()
                    rows.getInt(1)
                }
                assertEquals(5, markCount())
                sql.execute("DELETE FROM events WHERE id = '$scopeId'")
                assertEquals(2, markCount())
                sql.execute("DELETE FROM seasons WHERE id = '$scopeId'")
                assertEquals(1, markCount())
                sql.execute("DELETE FROM troupes WHERE id = '$scopeId'")
                assertEquals(0, markCount())
            }
        }
    }
}
