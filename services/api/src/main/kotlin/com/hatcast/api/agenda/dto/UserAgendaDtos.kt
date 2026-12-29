package com.hatcast.api.agenda.dto

import com.hatcast.api.agenda.UserAgendaRow
import com.hatcast.api.composition.TeamStatusBadgeDto
import com.hatcast.api.event.dto.ParticipantFocusSummaryDto
import com.hatcast.api.poll.PollSummary
import com.hatcast.api.poll.PollTarget
import java.time.Instant
import java.util.UUID

data class UserAgendaItemDto(
  val eventId: UUID,
  val eventSlug: String,
  val title: String,
  val startsAt: Instant,
  val startTimeKnown: Boolean? = null,
  val endDate: java.time.LocalDate? = null,
  val participationMode: String = "SELECTION",
  val eventNature: String = "SHOW",
  val rolePoll: Boolean = false,
  val simpleTeamCapacity: Int? = null,
  val location: String?,
  val description: String? = null,
  val troupeId: UUID,
  val troupeName: String,
  val troupeSlug: String,
  val seasonId: UUID,
  val seasonSlug: String,
  val seasonTitle: String,
  val myAvailabilityStatus: String?,
  val teamStatusBadge: TeamStatusBadgeDto? = null,
  val participantFocus: ParticipantFocusSummaryDto? = null,
  val availabilityCounts: com.hatcast.api.event.dto.AvailabilityCountsDto? = null,
) {
  companion object {
    fun from(
      row: UserAgendaRow,
      myAvailabilityStatus: String?,
      teamStatusBadge: TeamStatusBadgeDto? = null,
      participantFocus: ParticipantFocusSummaryDto? = null,
      availabilityCounts: com.hatcast.api.event.dto.AvailabilityCountsDto? = null,
    ): UserAgendaItemDto {
      return UserAgendaItemDto(
        eventId = row.eventId,
        eventSlug = row.eventSlug,
        title = row.title,
        startsAt = row.startsAt,
        startTimeKnown = row.scheduleStartDate?.let { row.scheduleStartTime != null },
        endDate = row.scheduleEndDate,
        participationMode = row.participationMode,
        eventNature = row.eventNature,
        rolePoll = row.rolePoll && row.participationMode == "SELECTION",
        simpleTeamCapacity = row.simpleTeamCapacity,
        location = row.location,
        description = row.description,
        troupeId = row.troupeId,
        troupeName = row.troupeName,
        troupeSlug = row.troupeSlug,
        seasonId = row.seasonId,
        seasonSlug = row.seasonSlug,
        seasonTitle = row.seasonTitle,
        myAvailabilityStatus = myAvailabilityStatus.takeUnless { row.participationMode == "INFORMATION" },
        teamStatusBadge = teamStatusBadge,
        availabilityCounts = availabilityCounts,
        participantFocus = participantFocus.takeUnless { row.participationMode == "INFORMATION" },
      )
    }
  }
}

data class UserAgendaTroupeFilterDto(
  val id: UUID,
  val name: String,
  val slug: String,
)

data class UserAgendaSeasonFilterDto(
  val historyAllowed: Boolean = true,
  val id: UUID,
  val title: String,
  val slug: String,
  val troupeId: UUID,
)

data class UserAgendaParticipationFiltersDto(
  val troupes: List<UserAgendaTroupeFilterDto>,
  val seasons: List<UserAgendaSeasonFilterDto>,
)

data class UserAgendaResponse(
  val content: List<UserAgendaItemDto>,
  val page: Int,
  val size: Int,
  val totalElements: Long,
  val totalPages: Int,
  val filterBarVisible: Boolean,
  val noParticipation: Boolean,
  val participationFilters: UserAgendaParticipationFiltersDto? = null,
  val pollDeadlines: List<PollSummary> = emptyList(),
  val pollGroups: List<PollTarget> = emptyList(),
  val pollEventFilters: UserAgendaParticipationFiltersDto? = null,
  val previousEventDate: java.time.LocalDate? = null,
)
