package com.hatcast.api.availability.dto

import com.fasterxml.jackson.annotation.JsonIgnoreProperties
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.Size
import java.time.Instant

@JsonIgnoreProperties(ignoreUnknown = true)
data class SetMyAvailabilityRequest(
    @field:NotBlank
    val status: String,
    val roleKeys: List<String>? = null,
    /** Legacy wire field; cannot bypass mandatory volunteer availability. */
    val applyVolunteerRule: Boolean? = null,
    @field:Size(max = 500, message = "Le commentaire ne peut pas dépasser 500 caractères")
    val comment: String? = null,
    val roleCatalogAware: Boolean = false,
)

data class MyAvailabilityResponse(
    val status: String,
    val updatedAt: Instant? = null,
    val roleKeys: List<String> = emptyList(),
    val comment: String? = null,
    val availabilityCounts: com.hatcast.api.event.dto.AvailabilityCountsDto? = null,
)

data class SummaryParticipantDto(
    val participantId: java.util.UUID,
    val userId: java.util.UUID? = null,
    val displayName: String,
    val avatarUrl: String? = null,
    val gender: String = "non_specified",
    val status: String,
    val roleKeys: List<String> = emptyList(),
    val comment: String? = null,
)

data class SummaryRoleCandidateDto(
    val participantId: java.util.UUID,
    val displayName: String,
    val avatarUrl: String? = null,
    val gender: String = "non_specified",
    val chancePercent: Int? = null,
    val isCandidate: Boolean = true,
    val publishedAssignment: Boolean = false,
    val participationStatus: String? = null,
    val selectionChanceAt: Instant? = null,
)

data class SummaryRoleDto(
    val roleKey: String,
    val requiredCount: Int,
    val candidates: List<SummaryRoleCandidateDto>,
    val capacity: Int? = null,
    /** True when at least one candidate % uses retrospective recalc instead of a draw snapshot. */
    val hasPartialEstimatedChances: Boolean = false,
    val chanceSnapshotAt: Instant? = null,
    val chanceProvenance: String? = null,
)

data class EventAvailabilitySummaryResponse(
    val participationReadOnly: Boolean = false,
    val eventId: java.util.UUID,
    val roleSlots: Map<String, Int>,
    val participants: List<SummaryParticipantDto>,
    val roles: List<SummaryRoleDto>,
    /** `live` = operational recalc; `snapshot` = draw-time freeze; `estimated` = retrospective without snapshot. */
    val chanceSource: String? = null,
    val roleCatalog: Map<String, com.hatcast.api.role.GroupRoleDefinition> = emptyMap(),
)
