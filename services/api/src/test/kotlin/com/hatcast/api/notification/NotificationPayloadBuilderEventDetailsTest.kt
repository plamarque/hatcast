package com.hatcast.api.notification

import com.hatcast.api.event.EventEntity
import com.hatcast.api.season.SeasonEntity
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import org.mockito.kotlin.mock
import org.mockito.kotlin.whenever
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime

class NotificationPayloadBuilderEventDetailsTest {
    private val builder = NotificationPayloadBuilder()

    @Test
    fun `EVENT_DETAILS_CHANGED payload includes delta and infos tab url`() {
        val event = eventEntity()
        val summary =
            EventDetailsChangeSummary(
                startsAtChange =
                    EventDetailsChangeSummary.StartsAtChange(
                        oldValue = Instant.parse("2033-06-01T19:00:00Z"),
                        newValue = Instant.parse("2033-07-01T19:00:00Z"),
                    ),
                locationChange =
                    EventDetailsChangeSummary.LocationChange(
                        oldValue = "Salle A",
                        newValue = "Salle B",
                    ),
            )

        val payload =
            builder.build(
                intent = NotificationIntent.EVENT_DETAILS_CHANGED,
                event = event,
                recipientName = "Alice",
                eventDetailsChangeSummary = summary,
            )

        assertEquals("📅 Spectacle modifié", payload.title)
        assertTrue(payload.body.contains("Date :"))
        assertTrue(payload.body.contains("Lieu : Salle A → Salle B"))
        assertTrue(payload.url.endsWith("?tab=infos"))
    }

    @Test
    fun `changed date identifies an unknown time without inventing midnight`() {
        val instant = Instant.parse("2033-05-31T22:00:00Z")
        val summary = EventDetailsChangeSummary(
            startsAtChange = EventDetailsChangeSummary.StartsAtChange(instant, instant, false, true),
        )
        assertEquals(
            listOf("Date : mercredi 1 juin 2033 → mercredi 1 juin 2033 à 00h00"),
            builder.formattedEventDetailsDeltaLines(summary),
        )
    }

    @Test
    fun `notifications distinguish unknown start time from midnight`() {
        val event = eventEntity()
        whenever(event.startsAt).thenReturn(Instant.parse("2033-05-31T22:00:00Z"))
        whenever(event.scheduleStartDate).thenReturn(LocalDate.parse("2033-06-01"))
        whenever(event.scheduleStartTime).thenReturn(null)
        assertEquals("mercredi 1 juin 2033", builder.formattedEventDate(event))
        whenever(event.scheduleStartTime).thenReturn(LocalTime.MIDNIGHT)
        assertEquals("mercredi 1 juin 2033 à 00h00", builder.formattedEventDate(event))
    }

    @Test
    fun `EVENT_ARCHIVED payload uses infos tab url`() {
        val event = eventEntity()

        val payload =
            builder.build(
                intent = NotificationIntent.EVENT_ARCHIVED,
                event = event,
                recipientName = "Alice",
            )

        assertEquals("🚫 Spectacle archivé", payload.title)
        assertTrue(payload.body.contains("n'a plus lieu (archivé)"))
        assertTrue(payload.url.endsWith("?tab=infos"))
    }

    private fun eventEntity(): EventEntity {
        val season =
            mock<SeasonEntity>().also {
                whenever(it.slug).thenReturn("test-saison")
            }
        return mock<EventEntity>().also {
            whenever(it.season).thenReturn(season)
            whenever(it.slug).thenReturn("test-event")
            whenever(it.title).thenReturn("Mon spectacle")
            whenever(it.startsAt).thenReturn(Instant.parse("2033-06-01T19:00:00Z"))
        }
    }
}
