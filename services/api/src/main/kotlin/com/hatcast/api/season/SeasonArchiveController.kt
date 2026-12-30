package com.hatcast.api.season

import com.hatcast.api.audit.AuditEventRepository
import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.composition.EventCompositionRepository
import com.hatcast.api.composition.EventCompositionSlotRepository
import com.hatcast.api.event.EventRepository
import com.hatcast.api.organizer.SeasonOrganizerRepository
import com.hatcast.api.participant.EventParticipantRepository
import com.hatcast.api.participant.ParticipantStatus
import com.hatcast.api.participant.SeasonParticipantRepository
import com.hatcast.api.season.dto.SeasonResponseDto
import com.hatcast.api.troupe.TroupeAccessService
import org.springframework.http.HttpStatus
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.time.Instant
import java.util.UUID

@RestController
@RequestMapping("/v1/troupes/{troupeId}/admin/archives")
@Transactional(readOnly = true)
class SeasonArchiveController(
    private val access: TroupeAccessService,
    private val seasons: SeasonRepository,
    private val events: EventRepository,
    private val participants: SeasonParticipantRepository,
    private val eventParticipants: EventParticipantRepository,
    private val organizers: SeasonOrganizerRepository,
    private val compositions: EventCompositionRepository,
    private val slots: EventCompositionSlotRepository,
    private val audit: AuditEventRepository,
) {
    @GetMapping
    fun list(
        @PathVariable troupeId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): List<SeasonResponseDto> {
        access.requireCanManageTroupe(principal, troupeId)
        return seasons.findByTroupe_IdAndArchivedTrueOrderByUpdatedAtDesc(troupeId).map { SeasonResponseDto.from(it) }
    }

    @GetMapping("/{seasonId}")
    fun detail(
        @PathVariable troupeId: UUID,
        @PathVariable seasonId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): SeasonArchiveDetail {
        access.requireCanManageTroupe(principal, troupeId)
        val season = seasons.findById(seasonId).orElse(null)
            ?.takeIf { it.archived && it.troupe.id == troupeId }
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Archive inconnue")
        val roster = participants.findBySeason_IdAndStatusOrderByDisplayNameAsc(seasonId, ParticipantStatus.ACTIVE)
        val seasonEvents = events.findBySeason_IdOrderByStartsAtAsc(seasonId)
        val ids = seasonEvents.map { it.id }
        val assignments = slots.findByEventIdIn(ids).groupBy { it.eventId }
        val validated = compositions.findByEventIdIn(ids).associateBy { it.eventId }
        val names = participants.findAllById(assignments.values.flatten().mapNotNull { it.seasonParticipantId })
            .filter { it.season.id == seasonId }.associate { it.id to it.displayName }
        val guestNames = eventParticipants.findAllById(assignments.values.flatten().mapNotNull { it.eventParticipantId })
            .filter { it.event.id in ids }.associate { it.id to it.displayName }
        return SeasonArchiveDetail(
            season = SeasonResponseDto.from(season),
            participants = roster.map { it.displayName },
            organizers = organizers.findBySeason_IdOrderByGrantedAtAsc(seasonId).map { it.user.displayName ?: it.user.email ?: "Organisateur·ice" },
            events = seasonEvents.map { event ->
                ArchivedEvent(
                    title = event.title,
                    startsAt = event.startsAt,
                    validated = validated[event.id]?.validatedAt != null,
                    roles = assignments[event.id].orEmpty().sortedBy { it.slotIndex }.map { slot ->
                        ArchivedRole(slot.roleKey, names[slot.seasonParticipantId] ?: guestNames[slot.eventParticipantId])
                    },
                )
            },
            history = audit.findBySeasonIdOrderByOccurredAtDesc(seasonId).map {
                ArchiveHistory(it.occurredAt, it.actionType.name)
            },
        )
    }
}

data class SeasonArchiveDetail(
    val season: SeasonResponseDto,
    val participants: List<String>,
    val organizers: List<String>,
    val events: List<ArchivedEvent>,
    val history: List<ArchiveHistory>,
)

data class ArchivedEvent(val title: String, val startsAt: Instant, val validated: Boolean, val roles: List<ArchivedRole>)
data class ArchivedRole(val role: String, val name: String?)
data class ArchiveHistory(val occurredAt: Instant, val action: String)
