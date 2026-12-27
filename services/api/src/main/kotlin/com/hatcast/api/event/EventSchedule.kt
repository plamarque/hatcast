package com.hatcast.api.event

import org.springframework.http.HttpStatus
import org.springframework.web.server.ResponseStatusException
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId

/** Civil dates and optional times in the season agenda's Europe/Paris zone. */
data class EventSchedule(
    val startDate: LocalDate,
    val startTime: LocalTime? = null,
    val endDate: LocalDate? = null,
    val endTime: LocalTime? = null,
) {
    fun validatedStart(effectiveStart: Instant? = null): Instant {
        val finish = endDate ?: startDate
        if (finish.year !in 1..9999) invalid("Date hors limites.")
        if (finish < startDate) invalid("La date de fin doit être le jour du début ou après.")
        val start = instant(startDate, startTime)
        if (endTime != null && instant(finish, endTime) < (effectiveStart ?: start)) {
            invalid("L’heure de fin doit être après le début.")
        }
        return start
    }

    fun calendarEnd(start: Instant): Instant? {
        if (startTime == null) return null
        val end = endTime?.let { instant(endDate ?: startDate, it) } ?: start.plusSeconds(4 * 3600L)
        return end.takeIf { it > start }
    }

    fun storeOn(event: EventEntity) {
        event.scheduleStartDate = startDate
        event.scheduleStartTime = startTime
        event.scheduleEndDate = endDate
        event.scheduleEndTime = endTime
    }

    private fun instant(date: LocalDate, time: LocalTime?): Instant {
        if (date.year !in 1..9999) invalid("Date hors limites.")
        if (time == null) return date.atStartOfDay(paris).toInstant()
        if (time.second != 0 || time.nano != 0) invalid("Renseigne l’heure au format heures et minutes.")
        val local = date.atTime(time)
        val offset = paris.rules.getValidOffsets(local).firstOrNull()
            ?: invalid("Cette heure n’existe pas à cette date en Europe/Paris.")
        return local.toInstant(offset)
    }

    companion object {
        private val paris = ZoneId.of("Europe/Paris")

        private fun invalid(message: String): Nothing =
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, message)
    }
}

fun EventEntity.schedule(): EventSchedule? =
    scheduleStartDate?.let { EventSchedule(it, scheduleStartTime, scheduleEndDate ?: it, scheduleEndTime) }
