package com.hatcast.api.event

import com.fasterxml.jackson.annotation.JsonInclude
import com.hatcast.api.troupe.TroupeRepository
import jakarta.servlet.http.HttpServletRequest
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.beans.factory.annotation.Value
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.dao.DataAccessException
import org.springframework.data.domain.PageRequest
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import org.springframework.web.servlet.support.ServletUriComponentsBuilder
import java.time.Clock
import java.time.DateTimeException
import java.time.Instant
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Base64
import java.util.UUID

@RestController
class PublicAgendaController(
    private val agenda: PublicAgendaService,
    @Value("\${HATCAST_WEB_PORT:0}") private val localWebPort: Int = 0,
) {
    @GetMapping("/v1/public/troupes/{slug}/agenda")
    fun list(@PathVariable slug: String, request: HttpServletRequest): PublicAgendaPage =
        agenda.list(slug, request.parameterMap, thumbnailOrigin(request))

    // Cloud Run terminates HTTPS before nginx, whose forwarded port is the internal listener.
    private fun thumbnailOrigin(request: HttpServletRequest): String =
        ServletUriComponentsBuilder.fromContextPath(request)
            .scheme("https")
            .port(localWebPort.takeIf { it > 0 } ?: -1)
            .build().toUriString()
}

data class PublicAgendaRow(
    val id: UUID,
    val title: String,
    val description: String,
    val location: String,
    val startsAt: Instant,
    val endsAt: Instant?,
    val bookingUrl: String?,
)

data class PublicAgendaEvent(
    val id: UUID,
    val title: String,
    val description: String,
    val location: String,
    val startsAt: String,
    val endsAt: String,
    val timeZone: String,
    val thumbnailUrl: String,
    @get:JsonInclude(JsonInclude.Include.NON_NULL)
    val bookingUrl: String? = null,
)

data class PublicAgendaPage(
    val events: List<PublicAgendaEvent>,
    @get:JsonInclude(JsonInclude.Include.NON_NULL)
    val nextCursor: String? = null,
)

@Configuration
class PublicAgendaClockConfig {
    @Bean
    fun publicAgendaClock(): Clock = Clock.systemUTC()
}

@Service
class PublicAgendaService(
    private val events: EventRepository,
    private val troupes: TroupeRepository,
    @Qualifier("publicAgendaClock") private val clock: Clock,
) {
    @Transactional(readOnly = true)
    fun list(
        slug: String,
        parameters: Map<String, Array<String>>,
        thumbnailOrigin: String,
    ): PublicAgendaPage {
        val troupe = try {
            troupes.findBySlugAndListedInDirectoryTrueAndIsDemoFalse(slug)
        } catch (ex: DataAccessException) {
            throw agendaUnavailable(ex)
        } ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Troupe inconnue.")
        if (parameters.any { (key, values) -> key !in AGENDA_PARAMETERS || values.size != 1 }) invalidAgendaRequest()
        val from = parameters["from"]?.single()
        val to = parameters["to"]?.single()
        val limit = parameters["limit"]?.single()
        val cursor = parameters["cursor"]?.single()
        val now = clock.instant()
        val request =
            if (cursor != null) {
                if (from != null || to != null || limit != null) invalidAgendaRequest()
                AgendaPageRequest.decode(cursor).also {
                    if (it.troupeId != troupe.id) invalidAgendaRequest()
                }
            } else {
                parseAgendaParameters {
                    val start = from?.let(::parseAgendaDate) ?: now.atZone(EventService.AGENDA_ZONE).toLocalDate()
                    AgendaPageRequest(
                        troupe.id,
                        start,
                        to?.let(::parseAgendaDate) ?: start.plusDays(90),
                        limit?.let(::parseAgendaLimit) ?: 25,
                    )
                }
            }
        val rows = try {
            events.findPublicAgenda(
                troupeId = troupe.id,
                showTypes = troupe.eventTypeCatalog.definitions.keys - "survey",
                fromInclusive = request.fromInstant,
                toExclusive = request.toInstant,
                now = now,
                afterStart = request.afterStart ?: request.fromInstant.minusMillis(1),
                afterId = request.afterId ?: UUID(0, 0),
                pageable = PageRequest.of(0, request.limit + 1),
            )
        } catch (ex: DataAccessException) {
            throw agendaUnavailable(ex)
        }
        return PublicAgendaPage(
            events = rows.take(request.limit).map {
                PublicAgendaEvent(
                    it.id,
                    it.title,
                    it.description,
                    it.location,
                    parisOffsetDateTime(it.startsAt),
                    parisOffsetDateTime(it.endsAt ?: it.startsAt.plus(4, ChronoUnit.HOURS)),
                    EventService.AGENDA_ZONE.id,
                    "$thumbnailOrigin/v1/public/troupes/${troupe.slug}/agenda/${it.id}/thumbnail",
                    it.bookingUrl,
                )
            },
            nextCursor = if (rows.size > request.limit) request.encodeAfter(rows[request.limit - 1]) else null,
        )
    }
}

private val AGENDA_PARAMETERS = setOf("from", "to", "limit", "cursor")

private fun parisOffsetDateTime(instant: Instant): String =
    DateTimeFormatter.ISO_OFFSET_DATE_TIME.format(instant.atZone(EventService.AGENDA_ZONE))

private data class AgendaPageRequest(
    val troupeId: UUID,
    val from: LocalDate,
    val to: LocalDate,
    val limit: Int,
    val afterStart: Instant? = null,
    val afterId: UUID? = null,
) {
    val fromInstant: Instant = from.atStartOfDay(EventService.AGENDA_ZONE).toInstant()
    val toInstant: Instant = to.atStartOfDay(EventService.AGENDA_ZONE).toInstant()

    init {
        require(from.year in 1..9999 && to.year in 1..9999)
        require(ChronoUnit.DAYS.between(from, to) in 1..180 && limit in 1..100)
        require(afterStart == null || (afterStart >= fromInstant && afterStart < toInstant))
    }

    fun encodeAfter(row: PublicAgendaRow): String =
        Base64.getUrlEncoder().withoutPadding().encodeToString(
            "2|$troupeId|$from|$to|$limit|${row.startsAt}|${row.id}".toByteArray(),
        )

    companion object {
        fun decode(cursor: String): AgendaPageRequest = parseAgendaParameters {
            require(cursor.length in 1..200)
            val decoded = Base64.getUrlDecoder().decode(cursor)
            require(Base64.getUrlEncoder().withoutPadding().encodeToString(decoded) == cursor)
            val parts = decoded.decodeToString().split('|')
            require(parts.size == 7 && parts[0] == "2")
            AgendaPageRequest(
                canonicalUuid(parts[1]),
                parseAgendaDate(parts[2]),
                parseAgendaDate(parts[3]),
                parseAgendaLimit(parts[4]),
                Instant.parse(parts[5]),
                canonicalUuid(parts[6]),
            )
        }
    }
}

private fun canonicalUuid(value: String): UUID = UUID.fromString(value).also { require(it.toString() == value) }

private fun parseAgendaDate(value: String): LocalDate {
    require(value.length == 10)
    return LocalDate.parse(value)
}

private fun parseAgendaLimit(value: String): Int {
    require(value.length in 1..3 && value.all { it in '0'..'9' })
    return value.toInt()
}

private inline fun <T> parseAgendaParameters(parse: () -> T): T =
    try {
        parse()
    } catch (_: IllegalArgumentException) {
        invalidAgendaRequest()
    } catch (_: DateTimeException) {
        invalidAgendaRequest()
    }

private fun invalidAgendaRequest(): Nothing =
    throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Paramètres d’agenda invalides")

private fun agendaUnavailable(cause: DataAccessException): ResponseStatusException =
    ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Agenda temporairement indisponible.", cause)
