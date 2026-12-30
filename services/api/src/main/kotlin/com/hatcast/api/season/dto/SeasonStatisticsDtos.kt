package com.hatcast.api.season.dto

import com.hatcast.api.composition.TeamStatusBadgeDto
import java.util.UUID

data class StatCountsDto(
    val selections: Int,
    val dispos: Int,
    val declines: Int,
)

data class StatisticsEventCellDto(
    val status: String,
    val label: String,
    val roleKey: String? = null,
    val tooltip: String? = null,
)

data class StatisticsEventDto(
    val id: UUID,
    val title: String,
    val slug: String,
    val startsAt: String,
    val templateType: String,
    val category: String?,
    val monthKey: String,
    /** Badge Équipe agenda (même sémantique que EventResponse.teamStatusBadge). */
    val compositionValidated: Boolean = false,
    val teamStatusBadge: TeamStatusBadgeDto? = null,
)

data class ParticipantStatisticsRowDto(
    val participantId: UUID,
    val displayName: String,
    /** Account slug for `/membre/:userSlug` when participant is linked to a user. Story 16.2. */
    val userSlug: String? = null,
    val avatarUrl: String? = null,
    val gender: String = "non_specified",
    val annual: Map<String, StatCountsDto>,
    /** V1 `calculatePlayerMonthStats` — participations / dispos / declines par mois (événement validé). */
    val monthSummary: Map<String, StatCountsDto>,
    val byMonth: Map<String, Map<String, StatCountsDto>>,
    val eventCells: Map<UUID, String>,
    val eventCellDetails: Map<UUID, StatisticsEventCellDto>,
    val roleCounts: Map<String, StatCountsDto> = emptyMap(),
    val byEvent: Map<UUID, Map<String, StatCountsDto>> = emptyMap(),
    val activityTotal: StatCountsDto = StatCountsDto(0, 0, 0),
)

data class SeasonStatisticsResponseDto(
    val participants: List<StatisticsParticipantDto>,
    val monthKeys: List<String>,
    val events: List<StatisticsEventDto>,
    val activities: List<StatisticsEventDto> = emptyList(),
    val rows: List<ParticipantStatisticsRowDto>,
    /** Spectacles dont l'équipe est complète et confirmée (`CompositionLifecycle.COMPLETE`). */
    val confirmedCompositionsCount: Int = 0,
    val roleCatalog: Map<String, com.hatcast.api.role.GroupRoleDefinition> = emptyMap(),
)

data class StatisticsParticipantDto(
    val id: UUID,
    val displayName: String,
)
