package com.hatcast.api.event

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import org.mockito.kotlin.mock
import org.mockito.kotlin.whenever
import org.springframework.core.io.ClassPathResource
import org.springframework.jdbc.datasource.init.ScriptUtils
import java.sql.DriverManager

class EventDrawEligibilityTest {
    @Test
    fun `only an enabled show in selection mode allows draw`() {
        val event = mock<EventEntity>()
        whenever(event.templateType).thenReturn("match")
        for (nature in listOf("SHOW", "STAGE", "TRAINING")) {
            for (mode in listOf("SELECTION", "INFORMATION", "AVAILABILITY")) {
                for (enabled in listOf(true, false)) {
                    whenever(event.eventNature).thenReturn(nature)
                    whenever(event.participationMode).thenReturn(mode)
                    whenever(event.drawEnabled).thenReturn(enabled)
                    if (nature == "SHOW" && mode == "SELECTION" && enabled) {
                        assertTrue(EventDrawEligibility.allowsDraw(event))
                    } else {
                        assertFalse(EventDrawEligibility.allowsDraw(event))
                    }
                }
            }
        }
    }
    @Test
    fun `legacy survey without offered roles resolves as simple availability`() {
        val event = mock<EventEntity>()
        whenever(event.eventNature).thenReturn("SHOW")
        whenever(event.participationMode).thenReturn("SELECTION")
        whenever(event.drawEnabled).thenReturn(true)
        whenever(event.templateType).thenReturn("survey")
        whenever(event.roleSlots).thenReturn(mapOf("player" to 0))
        assertFalse(EventDrawEligibility.allowsDraw(event))
        whenever(event.roleSlots).thenReturn(mapOf("player" to 2))
        assertTrue(EventDrawEligibility.allowsDraw(event))
    }
    @Test
    fun `migration leaves legacy survey writable by older servers without freezing its mode`() {
        DriverManager.getConnection("jdbc:h2:mem:survey-migration-236a").use { connection ->
            connection.createStatement().use { sql ->
                sql.execute("CREATE TABLE events (id INT PRIMARY KEY, template_type VARCHAR(32), role_slots VARCHAR(255))")
                sql.execute("INSERT INTO events VALUES (1, 'survey', '{\"player\":0}')")
                ScriptUtils.executeSqlScript(connection, ClassPathResource("db/migration/V108__event_draw_eligibility.sql"))
                val event = mock<EventEntity>()
                fun readMode(): String {
                    sql.executeQuery("SELECT * FROM events WHERE id=1").use { row ->
                        row.next()
                        whenever(event.eventNature).thenReturn(row.getString("event_nature"))
                        whenever(event.participationMode).thenReturn(row.getString("participation_mode"))
                        whenever(event.drawEnabled).thenReturn(row.getBoolean("draw_enabled"))
                        whenever(event.templateType).thenReturn(row.getString("template_type"))
                        whenever(event.roleSlots).thenReturn(RoleSlotsJsonConverter().convertToEntityAttribute(row.getString("role_slots")))
                    }
                    return EventDrawEligibility.resolvedMode(event)
                }
                assertEquals("AVAILABILITY", readMode())
                sql.execute("UPDATE events SET role_slots='{\"player\":2}' WHERE id=1")
                assertEquals("SELECTION", readMode())
                assertTrue(EventDrawEligibility.allowsDraw(event))
                sql.execute("UPDATE events SET template_type='match' WHERE id=1")
                assertEquals("SELECTION", readMode())
            }
        }
    }
}
