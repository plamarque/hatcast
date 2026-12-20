package com.hatcast.api.composition.dto

import com.fasterxml.jackson.annotation.JsonIgnoreProperties
import java.time.Instant
import java.util.UUID

data class ConsecutiveShowWarningEventDto(
    val eventId: UUID,
    val title: String,
    val startsAt: Instant,
    val category: String,
    val scopes: List<String>,
)

data class ConsecutiveShowWarningDto(
    val previousEventId: UUID,
    val previousEventTitle: String,
    val previousEventStartsAt: Instant,
    val events: List<ConsecutiveShowWarningEventDto> = emptyList(),
)

data class MultiRoleOnEventWarningDto(
    val otherRoleKeys: List<String>,
)

data class CompositionSlotDto(
    val roleKey: String,
    val slotIndex: Int,
    val participantId: UUID?,
    val participantDisplayName: String?,
    /** Public avatar URL when linked user has stored photo; null when empty or no photo. */
    val participantAvatarUrl: String? = null,
    /** Linked user gender when slot is filled; null when empty. */
    val participantGender: String? = null,
    val participationStatus: String,
    val chancePercent: Int? = null,
    val selectionChanceAt: Instant? = null,
    val pastSelectionCount: Int? = null,
    val consecutiveShowWarning: ConsecutiveShowWarningDto? = null,
    val multiRoleOnEventWarning: MultiRoleOnEventWarningDto? = null,
)

data class CompositionDeclineDto(
    val id: UUID,
    val participantId: UUID,
    val participantDisplayName: String,
    val participantAvatarUrl: String? = null,
    val participantGender: String = "non_specified",
    val roleKey: String,
    val slotIndex: Int,
    val declinedAt: Instant,
    val note: String? = null,
)

/** An assigned stored slot that is no longer required by the event needs. */
data class CompositionReconciliationItemDto(
    val roleKey: String,
    val slotIndex: Int,
    val participantId: UUID,
    val participantDisplayName: String,
    val participationStatus: String,
)

data class CompositionResponseDto(
    val publishedAt: Instant?,
    val validatedAt: Instant?,
    val visibility: String,
    val slots: List<CompositionSlotDto>,
    /** Organizer/admin-only assignments outside current required positions. */
    val reconciliationItems: List<CompositionReconciliationItemDto> = emptyList(),
    val declines: List<CompositionDeclineDto> = emptyList(),
    val viewerParticipantIds: List<UUID> = emptyList(),
)

@JsonIgnoreProperties(ignoreUnknown = true)
data class UpdateSlotParticipationRequestDto(
    val status: String,
    val note: String? = null,
    val expectedParticipantId: UUID? = null,
)

@JsonIgnoreProperties(ignoreUnknown = true)
data class DrawCompositionRequestDto(
    val mode: String? = null,
    val formulaId: UUID? = null,
)

data class CompositionDrawStepCandidateDto(
    val participantId: UUID,
    val displayName: String,
    val chancePercent: Int,
    val weight: Double,
    val gender: String = "non_specified",
    val avatarUrl: String? = null,
)

data class CompositionDrawStepDto(
    val roleKey: String,
    val slotIndex: Int,
    val candidates: List<CompositionDrawStepCandidateDto>,
    val selectedParticipantId: UUID?,
    val randomValue: Double?,
    val totalWeight: Double,
)

data class CompositionDrawResponseDto(
    val composition: CompositionResponseDto,
    val steps: List<CompositionDrawStepDto>,
)

@JsonIgnoreProperties(ignoreUnknown = true)
data class AssignSlotRequestDto(
    val participantId: UUID? = null,
    val formulaId: UUID? = null,
    val expectedParticipantId: UUID? = null,
)

data class CompositionCandidateDto(
    val participantId: UUID,
    val displayName: String,
    val chancePercent: Int?,
    val pastSelectionCount: Int?,
    val alreadyAssignedRoleKeys: List<String>? = null,
    val avatarUrl: String? = null,
    val gender: String = "non_specified",
    /** Organizer-only note entered with the candidate's event availability. */
    val availabilityComment: String? = null,
)

data class CompositionCandidateListResponseDto(
    val roleKey: String,
    val requiredCount: Int,
    val candidates: List<CompositionCandidateDto>,
)
