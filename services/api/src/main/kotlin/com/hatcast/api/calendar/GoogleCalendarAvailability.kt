package com.hatcast.api.calendar

import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.availability.AvailabilityService
import com.hatcast.api.event.schedule
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.http.HttpStatus
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.stereotype.Service
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.client.RestClient
import org.springframework.web.client.RestClientException
import org.springframework.web.server.ResponseStatusException
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import org.springframework.web.util.UriComponentsBuilder
import java.time.format.DateTimeParseException
import java.util.UUID

@Service
class GoogleCalendarAvailability(
    private val module: TroupeCalendarModule,
    private val availability: AvailabilityService,
    private val grants: GoogleCalendarGrantStore,
    private val oauth: GoogleCalendarOAuth,
    @Qualifier("calendarRestClient") private val client: RestClient,
) {
    fun check(seasonId: UUID, eventId: UUID, principal: SessionUserPrincipal): Map<String, Any> {
        val event = availability.eventForPersonalCalendar(seasonId, eventId, principal)
        val troupeId = event.season.troupe.id
        module.requireEnabled(troupeId)
        val start = event.startsAt
        val schedule = event.schedule()
        val end = if (schedule == null) start.plusSeconds(4 * 3600L) else schedule.calendarEnd(start)
        if (end == null) return mapOf("state" to "unknown-time")
        val userId = principal.userId
        val grant = grants.find(userId) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val token = oauth.accessToken(userId, grant)
        val result = try {
            client.post().uri("https://www.googleapis.com/calendar/v3/freeBusy")
                .headers { it.setBearerAuth(token) }
                .body(mapOf("timeMin" to start.toString(), "timeMax" to end.toString(), "items" to listOf(mapOf("id" to "primary"))))
                .retrieve().body(Map::class.java)
        } catch (_: RestClientException) {
            throw ResponseStatusException(HttpStatus.BAD_GATEWAY, "Vérification Google Agenda indisponible")
        }
        var state = availabilityState(result, start, end)
        val meetings = if (state == "busy") readConflicts(token, start, end, eventId) else emptyList()
        val conflicts = meetings.filterNot { it.ownCopy }.map { it.conflict }
        if (meetings.any { it.ownCopy } && conflicts.isEmpty()) state = "unknown"
        module.requireEnabled(troupeId)
        if (grants.find(userId) != grant) return mapOf("state" to "unknown")
        return mapOf("state" to state, "conflicts" to conflicts, "start" to start, "end" to end,
            "estimated" to (schedule?.endTime == null))
    }

    private data class Meeting(val conflict: CalendarConflict, val ownCopy: Boolean)

    private fun readConflicts(token: String, start: Instant, end: Instant, eventId: UUID): List<Meeting> {
        val meetings = mutableListOf<Meeting>()
        var page: String? = null
        val pages = mutableSetOf<String>()
        do {
            val url = UriComponentsBuilder.fromUriString("https://www.googleapis.com/calendar/v3/calendars/primary/events")
                .queryParam("timeMin", start.toString()).queryParam("timeMax", end.toString())
                .queryParam("singleEvents", true).queryParam("orderBy", "startTime")
                .queryParam("fields", "nextPageToken,timeZone,items(summary,start,end,status,transparency,attendees(self,responseStatus),extendedProperties(private))")
            if (page != null) url.queryParam("pageToken", page)
            val result = try {
                client.get().uri(url.build().encode().toUri()).headers { it.setBearerAuth(token) }
                    .retrieve().body(Map::class.java)
            } catch (_: RestClientException) {
                return emptyList()
            } ?: return emptyList()
            val zone = runCatching { ZoneId.of(result["timeZone"] as? String ?: "Europe/Paris") }.getOrNull()
                ?: return emptyList()
            val items = result["items"] as? List<*> ?: return emptyList()
            for (item in items) {
                val event = item as? Map<*, *> ?: return emptyList()
                if (event["status"] == "cancelled" || event["transparency"] == "transparent") continue
                val attendees = event["attendees"] as? List<*>
                if (attendees.orEmpty().filterIsInstance<Map<*, *>>().any { it["self"] == true && it["responseStatus"] == "declined" }) continue
                val from = eventTime(event["start"], zone) ?: return emptyList()
                val until = eventTime(event["end"], zone) ?: return emptyList()
                if (from >= until) return emptyList()
                if (from >= end || until <= start) continue
                val title = (event["summary"] as? String)?.trim()?.takeIf { it.isNotBlank() }
                val properties = event["extendedProperties"] as? Map<*, *>
                val ownCopy = (properties?.get("private") as? Map<*, *>)?.get("hatcastEvent") == eventId.toString()
                meetings += Meeting(CalendarConflict(title, from, until, maxOf(start, from), minOf(end, until)), ownCopy)
            }
            page = result["nextPageToken"] as? String
            if (page != null && (!pages.add(page) || pages.size > 10)) return emptyList()
        } while (page != null)
        return meetings
    }

    private fun eventTime(value: Any?, zone: ZoneId): Instant? {
        val part = value as? Map<*, *> ?: return null
        val date = part["date"] as? String ?: return instant(part["dateTime"])
        return runCatching { LocalDate.parse(date).atStartOfDay(zone).toInstant() }.getOrNull()
    }

    private fun availabilityState(result: Map<*, *>?, start: Instant, end: Instant): String {
        val calendars = result?.get("calendars") as? Map<*, *> ?: return "unknown"
        val primary = calendars["primary"] as? Map<*, *> ?: return "unknown"
        val errors = primary["errors"]
        if (errors != null && (errors !is List<*> || errors.isNotEmpty())) return "unknown"
        val busy = primary["busy"] as? List<*> ?: return "unknown"
        if (busy.isEmpty()) return "free"
        for (item in busy) {
            val interval = item as? Map<*, *> ?: return "unknown"
            val from = instant(interval["start"]) ?: return "unknown"
            val until = instant(interval["end"]) ?: return "unknown"
            if (from >= until || from >= end || until <= start) return "unknown"
        }
        return "busy"
    }

    private fun instant(value: Any?): Instant? = try {
        Instant.parse(value as? String ?: "")
    } catch (_: DateTimeParseException) {
        null
    }
}

data class CalendarConflict(
    val title: String?,
    val start: Instant,
    val end: Instant,
    val overlapStart: Instant,
    val overlapEnd: Instant,
)

@RestController
@RequestMapping("/v1/seasons/{seasonId}/events/{eventId}/google-calendar")
class GoogleCalendarAvailabilityController(private val calendar: GoogleCalendarAvailability) {
    @GetMapping("/availability")
    fun check(
        @PathVariable seasonId: UUID,
        @PathVariable eventId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ) = org.springframework.http.ResponseEntity.ok()
        .cacheControl(org.springframework.http.CacheControl.noStore())
        .body(calendar.check(seasonId, eventId, principal))
}
