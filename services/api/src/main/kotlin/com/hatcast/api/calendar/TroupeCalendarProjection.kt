package com.hatcast.api.calendar

import com.hatcast.api.event.EventEntity
import com.hatcast.api.event.isPublished
import com.hatcast.api.event.schedule
import org.springframework.web.util.UriComponentsBuilder
import java.util.UUID

/** Only member-visible fields may leave HatCast. A missing projection means no event should be displayed. */
internal fun EventEntity.troupeCalendarProjection(troupeId: UUID, origin: String): Map<String, Any>? {
    if (!isPublished() || archived || season.troupe.id != troupeId) return null
    val link = UriComponentsBuilder.fromUriString(origin)
        .pathSegment("saison", season.troupe.slug, season.slug, "event", slug)
        .build().encode().toUriString()
    val schedule = schedule()
    val end = if (schedule == null) startsAt.plusSeconds(4 * 3600L) else schedule.calendarEnd(startsAt)
    return buildMap {
        // UUID hex is a valid Google event ID and stays stable across edits.
        put("id", id.toString().replace("-", ""))
        put("summary", title)
        put("description", description.orEmpty())
        put("location", location.orEmpty())
        put("source", mapOf("title" to "HatCast", "url" to link))
        put("visibility", "default")
        if (end != null) {
            put("start", mapOf("dateTime" to startsAt.toString()))
            put("end", mapOf("dateTime" to end.toString()))
        } else {
            val dates = requireNotNull(schedule)
            put("start", mapOf("date" to dates.startDate.toString()))
            put("end", mapOf("date" to (dates.endDate ?: dates.startDate).plusDays(1).toString()))
        }
    }
}
