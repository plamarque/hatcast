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
import com.hatcast.api.composition.CompositionLifecycleView
import com.hatcast.api.event.EventDraftVisibility
import com.hatcast.api.event.EventEntity
import com.hatcast.api.event.EventParticipantFocusService
import com.hatcast.api.event.EventRepository
import com.hatcast.api.event.dto.ParticipantFocusSummaryDto
import com.hatcast.api.season.SeasonRepository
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
  private val eventRepository: EventRepository,
  private val seasonRepository: SeasonRepository,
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
    val participationContext = participationContext(principal.userId, memberScopes)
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
    val availabilityByEvent = availabilityService.myStatusByEventIds(eventIds, principal.userId)
    val eventsById =
      if (eventIds.isEmpty()) {
        emptyMap()
      } else {
        eventRepository.findAllById(eventIds.toSet()).associateBy { it.id }
      }
    val lifecycleByEvent = lifecycleViewsForEvents(eventsById.values, principal)
    val focusByEvent =
      participantFocusByEventIds(
        rows = visibleRows,
        availabilityByEvent = availabilityByEvent,
        principal = principal,
      )

    val countsByEvent = availabilityService.simpleAvailabilityCountsByEvent(eventsById.values)
    val filters = if (page == 0 && (filterBarVisible || scope == UserAgendaScope.RANGE)) {
      participationFilters(
        troupeIds = participationContext.troupeIds,
        seasonIds = participationContext.seasonIds,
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
          participationFilters(participationContext.troupeIds, participationContext.seasonIds)
        } else null,
    )
  }

  private fun participationFilters(
    troupeIds: Set<UUID>,
    seasonIds: Set<UUID>,
    rangeUserId: UUID? = null,
    memberSeasonIds: Set<UUID> = emptySet(),
  ): UserAgendaParticipationFiltersDto {
    val troupes =
      if (troupeIds.isEmpty()) {
        emptyList()
      } else {
        userAgendaRepository.findTroupeCatalogByIds(troupeIds).map { row ->
          UserAgendaTroupeFilterDto(
            id = row.id,
            name = row.name,
            slug = row.slug,
          )
        }
      }
    val seasons =
      if (seasonIds.isEmpty()) {
        emptyList()
      } else {
        userAgendaRepository.findSeasonCatalogByIds(seasonIds).map { row ->
          UserAgendaSeasonFilterDto(
            id = row.id,
            title = row.title,
            slug = row.slug,
            troupeId = row.troupeId,
            historyAllowed = rangeUserId == null || row.id in memberSeasonIds ||
              guestAccess.resolveGuestSeasonWorkspaceMode(rangeUserId, row.id) !=
                com.hatcast.api.participant.GuestSeasonWorkspaceMode.AGENDA_ONLY,
          )
        }
      }
    return UserAgendaParticipationFiltersDto(
      troupes = troupes,
      seasons = seasons,
    )
  }

  private fun participationContext(userId: UUID, memberScopes: List<UserAgendaParticipationScope>): ParticipationContext {
    val scopes = userAgendaRepository.findParticipationScopesFromSeason(userId) +
      userAgendaRepository.findParticipationScopesFromEventOnly(userId) + memberScopes
    val troupeIds = scopes.map { it.troupeId }.toSet()
    val seasonIds = scopes.map { it.seasonId }.toSet()
    val filterBarVisible = troupeIds.size > 1 || seasonIds.size > 1
    return ParticipationContext(
      troupeIds = troupeIds,
      seasonIds = seasonIds,
      filterBarVisible = filterBarVisible,
      noParticipation = scopes.isEmpty(),
    )
  }

  private fun lifecycleViewsForEvents(
    events: Collection<EventEntity>,
    principal: SessionUserPrincipal,
  ): Map<UUID, CompositionLifecycleView> {
    if (events.isEmpty()) {
      return emptyMap()
    }
    return events
      .groupBy { it.season.id }
      .flatMap { (_, seasonEvents) ->
        val season = seasonEvents.first().season
        compositionLifecycleEnrichment
          .loadViewsByEventIds(seasonEvents, season, principal)
          .entries
      }.associate { it.key to it.value }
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

  private fun participantFocusByEventIds(
    rows: List<UserAgendaRow>,
    availabilityByEvent: Map<UUID, String>,
    principal: SessionUserPrincipal,
  ): Map<UUID, ParticipantFocusSummaryDto> {
    if (rows.isEmpty()) {
      return emptyMap()
    }
    return rows
      .groupBy { it.seasonId }
      .flatMap { (seasonId, seasonRows) ->
        val season = seasonRepository.findById(seasonId).orElse(null) ?: return@flatMap emptyList()
        val seasonEventIds = seasonRows.map { it.eventId }
        val focusParticipantId =
          participantFocusService.resolveFocusParticipantId(seasonId, null, principal)
            ?: return@flatMap emptyList()
        val availabilityForSeason =
          seasonEventIds.associateWith { eventId ->
            availabilityByEvent[eventId] ?: AvailabilityStatusMapper.UNKNOWN
          }
        participantFocusService
          .summariesByEventIds(
            season = season,
            eventIds = seasonEventIds,
            focusParticipantId = focusParticipantId,
            availabilityByEvent = availabilityForSeason,
            principal = principal,
          ).entries
      }.associate { it.key to it.value }
  }
}

private data class ParticipationContext(
  val troupeIds: Set<UUID>,
  val seasonIds: Set<UUID>,
  val filterBarVisible: Boolean,
  val noParticipation: Boolean,
)
