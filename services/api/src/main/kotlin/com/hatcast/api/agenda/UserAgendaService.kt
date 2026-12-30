package com.hatcast.api.agenda

import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.availability.AvailabilityService
import com.hatcast.api.availability.AvailabilityStatusMapper
import com.hatcast.api.agenda.dto.UserAgendaItemDto
import com.hatcast.api.agenda.dto.UserAgendaSeasonFilterDto
import com.hatcast.api.agenda.dto.UserAgendaParticipationFiltersDto
import com.hatcast.api.agenda.dto.UserAgendaResponse
import com.hatcast.api.agenda.dto.UserAgendaTroupeFilterDto
import com.hatcast.api.composition.CompositionLifecycleEnrichmentService
import com.hatcast.api.event.EventDraftVisibility
import com.hatcast.api.event.EventParticipantFocusService
import org.springframework.data.domain.PageRequest
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.util.UUID
import java.time.LocalDate

enum class UserAgendaScope {
  UPCOMING,
  RANGE,
}

@Service
class UserAgendaService(
  private val userAgendaRepository: UserAgendaRepository,
  private val guestAccess: com.hatcast.api.participant.GuestInvitationAccessService,
  private val availabilityService: AvailabilityService,
  private val compositionLifecycleEnrichment: CompositionLifecycleEnrichmentService,
  private val participantFocusService: EventParticipantFocusService,
  private val draftVisibility: EventDraftVisibility,
) {
  @Transactional(readOnly = true)
  fun list(
    principal: SessionUserPrincipal,
    page: Int,
    size: Int,
    scope: UserAgendaScope,
    troupeId: UUID?,
    seasonId: UUID?,
    fromDate: LocalDate? = null,
    toDate: LocalDate? = null,
    pollGroupIds: Set<UUID> = emptySet(),
    hasDatedPolls: Boolean = false,
    includePreviousEvent: Boolean = false,
  ): UserAgendaResponse {
    validatePagination(page, size)
    if (scope == UserAgendaScope.RANGE &&
      (fromDate == null || toDate == null || toDate < fromDate ||
        fromDate.year !in 1..9998 || toDate.year !in 1..9998 || toDate > fromDate.plusYears(1))
    ) {
      throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Plage de dates invalide (un an maximum)")
    }
    if (scope == UserAgendaScope.UPCOMING && (fromDate != null || toDate != null)) {
      throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Les dates nécessitent scope=range")
    }

    // The calendar replaces the season agenda. The upcoming feed still lists personal participations.
    val memberScopes = if (scope == UserAgendaScope.RANGE) {
      userAgendaRepository.findMemberSeasonScopes(principal.userId)
    } else {
      emptyList()
    }
    val participationContext = participationContext(principal.userId, scope == UserAgendaScope.RANGE)
    val memberSeasonIds = memberScopes.map { it.seasonId }.toSet()
    val filterBarVisible = participationContext.filterBarVisible
    val from = fromDate?.atStartOfDay(AgendaTimeBoundary.ZONE)?.toInstant()
      ?: AgendaTimeBoundary.startOfTodayInclusive()
    val pageable = PageRequest.of(page, size)
    val applyDraftVisibility = draftVisibility.applyDraftVisibilityFilter(principal)
    val eventsPage =
      userAgendaRepository.findUpcomingForUser(
        userId = principal.userId,
        fromInclusive = from,
        troupeId = troupeId,
        seasonId = seasonId,
        viewerUserId = principal.userId,
        applyDraftVisibility = applyDraftVisibility,
        pageable = pageable,
        untilExclusive = toDate?.plusDays(1)?.atStartOfDay(AgendaTimeBoundary.ZONE)?.toInstant() ?: from,
        bounded = scope == UserAgendaScope.RANGE,
        memberSeasonIds = memberSeasonIds,
      )

    val visibleRows = eventsPage.content
    val eventIds = visibleRows.map { it.eventId }
    val details = if (eventIds.isEmpty()) emptyList() else
      userAgendaRepository.loadAgendaDetails(eventIds, principal.userId, !applyDraftVisibility)
    val eventsById = details.associate { it.event.id to it.event }
    val availabilityByEvent = details.associate { it.event.id to AvailabilityStatusMapper.toApi(it.availability) }
    val compositions = details.mapNotNull { it.composition }.associateBy { it.eventId }
    val slotsByEvent = details.mapNotNull { it.slot }.groupBy { it.eventId }
    val canManage = details.associate { it.event.id to it.canManage }
    val lifecycleByEvent = compositionLifecycleEnrichment.buildViews(eventsById.values, compositions, slotsByEvent, canManage)

    val eventsBySeason = eventsById.values.groupBy { it.season.id }
    val focusRows = if (eventsBySeason.isEmpty()) emptyList() else
      userAgendaRepository.findFocusParticipants(eventsBySeason.keys, eventIds, principal.userId)
    val focusBySeason = focusRows.distinctBy { it.seasonId }.associate { it.seasonId to it.participantId }
    val declines = focusRows.mapNotNull { it.decline }.groupBy { it.eventId }
    val focusByEvent = focusBySeason.flatMap { (season, participant) ->
      participantFocusService.buildSummaries(
        eventsById, eventsBySeason.getValue(season).map { it.id }, participant,
        availabilityByEvent, compositions, slotsByEvent, canManage, declines,
      ).entries
    }.associate { it.key to it.value }

    val countsByEvent = availabilityService.simpleAvailabilityCountsByEvent(eventsById.values)
    val filters = if (page == 0 && (filterBarVisible || scope == UserAgendaScope.RANGE)) {
      participationFilters(
        scopes = participationContext.scopes,
        rangeUserId = principal.userId.takeIf { scope == UserAgendaScope.RANGE },
        memberSeasonIds = memberSeasonIds,
      )
    } else null
    val previousEventDate = if (includePreviousEvent && fromDate != null && page == 0) {
      val historySeasonIds = filters?.seasons.orEmpty().filter { it.historyAllowed }.map { it.id }.toSet()
      val previous = userAgendaRepository.findPreviousEvent(
        userId = principal.userId,
        viewerUserId = principal.userId,
        applyDraftVisibility = applyDraftVisibility,
        memberSeasonIds = memberSeasonIds,
        historySeasonIds = historySeasonIds,
        troupeId = troupeId,
        seasonId = seasonId,
        before = from,
        beforeDate = fromDate,
      )
      listOfNotNull(previous.latestStart?.atZone(AgendaTimeBoundary.ZONE)?.toLocalDate(), previous.latestEnd).maxOrNull()
    } else null
    return UserAgendaResponse(
      content =
        visibleRows.map { event ->
          UserAgendaItemDto.from(
            row = event,
            myAvailabilityStatus = availabilityByEvent[event.eventId],
            teamStatusBadge = lifecycleByEvent[event.eventId]?.teamStatusBadge?.toDto(),
            participantFocus = focusByEvent[event.eventId],
            availabilityCounts = countsByEvent[event.eventId],
          )
        },
      page = eventsPage.number,
      size = eventsPage.size,
      totalElements = eventsPage.totalElements,
      totalPages = eventsPage.totalPages,
      filterBarVisible = filterBarVisible,
      noParticipation = participationContext.noParticipation,
      participationFilters = filters,
      previousEventDate = previousEventDate,
      // A historically hidden single event scope becomes relevant with another
      // association membership, or with deadlines independent of that season.
      pollEventFilters =
        if (page == 0 && !filterBarVisible && !participationContext.noParticipation &&
          (hasDatedPolls || pollGroupIds.any { it !in participationContext.troupeIds })
        ) {
          participationFilters(participationContext.scopes)
        } else null,
    )
  }

  private fun participationFilters(
    scopes: List<AgendaSeasonScope>,
    rangeUserId: UUID? = null,
    memberSeasonIds: Set<UUID> = emptySet(),
  ): UserAgendaParticipationFiltersDto {
    val troupes = scopes.distinctBy { it.troupeId }.map {
      UserAgendaTroupeFilterDto(it.troupeId, it.troupeName, it.troupeSlug)
    }.sortedBy { it.name }
    val seasons = scopes.map { row ->
      UserAgendaSeasonFilterDto(
        id = row.seasonId,
        title = row.seasonTitle,
        slug = row.seasonSlug,
        troupeId = row.troupeId,
        historyAllowed = rangeUserId == null || row.seasonId in memberSeasonIds ||
          guestAccess.resolveGuestSeasonWorkspaceMode(rangeUserId, row.seasonId) !=
            com.hatcast.api.participant.GuestSeasonWorkspaceMode.AGENDA_ONLY,
      )
    }
    return UserAgendaParticipationFiltersDto(
      troupes = troupes,
      seasons = seasons,
    )
  }

  private fun participationContext(userId: UUID, includeMembers: Boolean): ParticipationContext {
    val scopes = userAgendaRepository.findParticipationScopes(userId, includeMembers)
    val troupeIds = scopes.map { it.troupeId }.toSet()
    return ParticipationContext(
      scopes = scopes,
      troupeIds = troupeIds,
      filterBarVisible = scopes.size > 1,
      noParticipation = scopes.isEmpty(),
    )
  }

  private fun validatePagination(
    page: Int,
    size: Int,
  ) {
    if (size < 1 || size > 50) {
      throw ResponseStatusException(HttpStatus.BAD_REQUEST, "size doit être entre 1 et 50")
    }
    if (page < 0) {
      throw ResponseStatusException(HttpStatus.BAD_REQUEST, "page invalide")
    }
  }
}

private data class ParticipationContext(
  val troupeIds: Set<UUID>,
  val scopes: List<AgendaSeasonScope>,
  val filterBarVisible: Boolean,
  val noParticipation: Boolean,
)
