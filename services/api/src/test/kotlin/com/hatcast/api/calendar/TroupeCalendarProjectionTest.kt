package com.hatcast.api.calendar

import com.hatcast.api.event.EventEntity
import com.hatcast.api.season.SeasonEntity
import com.hatcast.api.troupe.TroupeEntity
import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.util.UUID

class TroupeCalendarProjectionTest {
    private val troupe = TroupeEntity(UUID.randomUUID(), "Troupe", "troupe")
    private val season = SeasonEntity(id = UUID.randomUUID(), troupe = troupe, slug = "saison", title = "Saison")
    private val event = EventEntity(
        id = UUID.fromString("12345678-1234-1234-1234-123456789abc"),
        season = season, title = "Spectacle", slug = "spectacle",
        startsAt = Instant.parse("2026-03-28T23:00:00Z"),
        description = "Présentation", location = "Théâtre", bookingUrl = "https://example.test/secret",
    )

    private fun project() = event.troupeCalendarProjection(troupe.id, "https://hatcast.example")

    @Test
    fun `only published events in the selected troupe are eligible`() {
        assertNull(project())
        event.availabilityOpenedAt = Instant.EPOCH
        assertNull(event.troupeCalendarProjection(UUID.randomUUID(), "https://hatcast.example"))
        val published = project()!!
        assertEquals("12345678123412341234123456789abc", published["id"])
        assertEquals("https://hatcast.example/saison/troupe/saison/event/spectacle", (published["source"] as Map<*, *>)["url"])
        assertEquals("Présentation", published["description"])
        assertEquals("Théâtre", published["location"])
        assertEquals("default", published["visibility"])
        assertFalse(published.containsKey("attendees"))
        assertFalse(published.toString().contains("secret"))
        event.archived = true
        assertNull(project())
        event.archived = false
        event.title = "Nouvelle affiche"
        assertEquals("Nouvelle affiche", project()!!["summary"])
        assertEquals(published["id"], project()!!["id"])
        event.availabilityOpenedAt = null
        assertNull(project())
    }

    @Test
    fun `dates without time use exclusive end and midnight uses elapsed hours across DST`() {
        event.availabilityOpenedAt = Instant.EPOCH
        event.scheduleStartDate = LocalDate.parse("2026-03-29")
        event.scheduleEndDate = LocalDate.parse("2026-03-30")
        assertEquals(mapOf("date" to "2026-03-29"), project()!!["start"])
        assertEquals(mapOf("date" to "2026-03-31"), project()!!["end"])
        event.scheduleStartTime = LocalTime.MIDNIGHT
        assertEquals(mapOf("dateTime" to "2026-03-29T03:00:00Z"), project()!!["end"])
        event.scheduleEndTime = LocalTime.NOON
        assertEquals(mapOf("dateTime" to "2026-03-30T10:00:00Z"), project()!!["end"])
    }
}
