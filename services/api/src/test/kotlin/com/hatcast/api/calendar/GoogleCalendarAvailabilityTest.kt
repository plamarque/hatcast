package com.hatcast.api.calendar

import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.availability.AvailabilityService
import com.hatcast.api.event.EventEntity
import com.hatcast.api.season.SeasonEntity
import com.hatcast.api.troupe.TroupeEntity
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test
import org.mockito.kotlin.mock
import org.mockito.kotlin.verifyNoInteractions
import org.mockito.kotlin.whenever
import org.springframework.http.MediaType
import org.springframework.test.web.client.MockRestServiceServer
import org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo
import org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath
import org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess
import org.springframework.web.client.RestClient
import java.time.Instant
import java.util.UUID

class GoogleCalendarAvailabilityTest {
    private val user = SessionUserPrincipal(UUID.randomUUID(), "test", null, null)
    private val seasonId = UUID.randomUUID()
    private val eventId = UUID.randomUUID()
    private val availability = mock<AvailabilityService>()
    private val grants = mock<GoogleCalendarGrantStore>()
    private val oauth = mock<GoogleCalendarOAuth>()
    private val builder = RestClient.builder()
    private val server = MockRestServiceServer.bindTo(builder).build()
    private val grant = CalendarGrant("refresh", "test@example.test", "subject", false)
    private val calendar = GoogleCalendarAvailability(
        mock<TroupeCalendarModule>(), availability, grants, oauth, builder.build(),
    )

    private fun event(startsAt: String): EventEntity {
        val troupe = TroupeEntity(UUID.randomUUID(), "Troupe", "troupe")
        val season = SeasonEntity(id = seasonId, troupe = troupe, slug = "saison", title = "Saison")
        val event = EventEntity(id = eventId, season = season, title = "Spectacle", slug = "spectacle", startsAt = Instant.parse(startsAt))
        whenever(availability.eventForPersonalCalendar(seasonId, eventId, user)).thenReturn(event)
        whenever(grants.find(user.userId)).thenReturn(grant)
        whenever(oauth.accessToken(user.userId, grant)).thenReturn("token")
        return event
    }

    private fun answer(end: String, data: String, listed: String = """{"items":[]}"""): String? {
        server.expect(requestTo("https://www.googleapis.com/calendar/v3/freeBusy"))
            .andExpect(jsonPath("$.timeMax").value(end))
            .andRespond(withSuccess("""{"calendars":{"primary":$data}}""", MediaType.APPLICATION_JSON))
        if (data.contains("start")) {
            server.expect(requestTo(org.hamcrest.Matchers.startsWith("https://www.googleapis.com/calendar/v3/calendars/primary/events?")))
                .andRespond(withSuccess(listed, MediaType.APPLICATION_JSON))
        }
        val result = calendar.check(seasonId, eventId, user)
        server.verify()
        return result["state"] as String?
    }

    @Test
    fun unknownStartDoesNotQueryGoogle() {
        event("2030-01-14T23:00:00Z").scheduleStartDate = java.time.LocalDate.parse("2030-01-15")
        assertEquals("unknown-time", calendar.check(seasonId, eventId, user)["state"])
        verifyNoInteractions(oauth)
    }

    @Test
    fun midnightIsKnownAndFallbackUsesElapsedHours() {
        event("2026-03-28T23:00:00Z").apply {
            scheduleStartDate = java.time.LocalDate.parse("2026-03-29")
            scheduleStartTime = java.time.LocalTime.MIDNIGHT
        }
        assertEquals("free", answer("2026-03-29T03:00:00Z", """{"busy":[]}"""))
    }

    @Test
    fun explicitEndAcrossMidnight() {
        event("2030-06-15T18:00:00Z").apply {
            scheduleStartDate = java.time.LocalDate.parse("2030-06-15")
            scheduleStartTime = java.time.LocalTime.parse("20:00")
            scheduleEndDate = java.time.LocalDate.parse("2030-06-16")
            scheduleEndTime = java.time.LocalTime.parse("01:00")
        }
        assertEquals("busy", answer("2030-06-15T23:00:00Z",
            """{"busy":[{"start":"2030-06-15T22:30:00Z","end":"2030-06-15T23:00:00Z"}]}"""))
    }

    @Test
    fun partialResponseIsUnknown() {
        event("2030-06-15T18:00:00Z")
        assertEquals("unknown", answer("2030-06-15T22:00:00Z", """{"errors":[{"reason":"internalError"}],"busy":[]}"""))
    }

    @Test
    fun accountReplacementDiscardsResult() {
        event("2030-06-15T18:00:00Z")
        whenever(grants.find(user.userId)).thenReturn(grant, grant.copy(subject = "other"))
        assertEquals("unknown", answer("2030-06-15T22:00:00Z", """{"busy":[]}"""))
    }

    @Test
    fun copyWithoutEvidenceOfOtherMeetingsIsIndeterminate() {
        event("2030-06-15T18:00:00Z")
        assertEquals("unknown", answer("2030-06-15T22:00:00Z",
            """{"busy":[{"start":"2030-06-15T18:00:00Z","end":"2030-06-15T19:00:00Z"}]}""",
            """{"items":[{"extendedProperties":{"private":{"hatcastEvent":"$eventId"}},"start":{"dateTime":"2030-06-15T18:00:00Z"},"end":{"dateTime":"2030-06-15T19:00:00Z"}}]}"""))
    }

    @Test
    fun occupiedIntervalReturnsOnlyOverlappingBusyMeetings() {
        event("2030-06-15T18:00:00Z")
        server.expect(requestTo("https://www.googleapis.com/calendar/v3/freeBusy"))
            .andRespond(withSuccess("""{"calendars":{"primary":{"busy":[{"start":"2030-06-15T18:00:00Z","end":"2030-06-15T19:00:00Z"}]}}}""", MediaType.APPLICATION_JSON))
        server.expect(requestTo(org.hamcrest.Matchers.startsWith("https://www.googleapis.com/calendar/v3/calendars/primary/events?")))
            .andRespond(withSuccess("""{"items":[
                {"summary":"Spectacle","extendedProperties":{"private":{"hatcastEvent":"$eventId"}},"start":{"dateTime":"2030-06-15T18:00:00Z"},"end":{"dateTime":"2030-06-15T19:00:00Z"}},
                {"summary":"Cours","start":{"dateTime":"2030-06-15T17:30:00Z"},"end":{"dateTime":"2030-06-15T19:00:00Z"}},
                {"summary":"Libre","transparency":"transparent"},
                {"summary":"Refusé","attendees":[{"self":true,"responseStatus":"declined"}]}
            ]}""", MediaType.APPLICATION_JSON))
        val result = calendar.check(seasonId, eventId, user)
        val conflict = (result["conflicts"] as List<*>).single() as CalendarConflict
        assertEquals("Cours", conflict.title)
        assertEquals(Instant.parse("2030-06-15T18:00:00Z"), conflict.overlapStart)
        assertEquals(Instant.parse("2030-06-15T19:00:00Z"), conflict.overlapEnd)
        server.verify()
    }
}
