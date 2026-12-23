package com.hatcast.api.event.dto

import com.fasterxml.jackson.annotation.JsonIgnoreProperties
import com.fasterxml.jackson.databind.annotation.JsonDeserialize
import com.hatcast.api.event.EventEntity
import com.hatcast.api.event.EventSchedule
import com.hatcast.api.event.schedule
import com.hatcast.api.event.RoleTemplates
import com.hatcast.api.event.publicListing
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.Size
import org.openapitools.jackson.nullable.JsonNullable
import com.hatcast.api.composition.CompositionLifecycleView
import com.hatcast.api.composition.TeamStatusBadgeDto
import java.time.Instant
import java.util.UUID

data class AvailabilityCountsDto(val available: Int, val unavailable: Int, val unknown: Int)

data class EventResponseDto(
    val id: UUID,
    val seasonId: UUID,
    val slug: String,
    /** NULL = compartiment principal. */
    val category: String? = null,
    val title: String,
    val description: String?,
    val bookingUrl: String? = null,
    val location: String?,
    val startsAt: Instant,
    val archived: Boolean,
    val templateType: String,
    val roleSlots: Map<String, Int>,
    val createdAt: Instant,
    val updatedAt: Instant,
    val myAvailabilityStatus: String? = null,
    /** Résumé dispo + rôle composition pour le participant ciblé (Historique, story 3.6b). */
    val participantFocus: ParticipantFocusSummaryDto? = null,
    val compositionLifecycle: String? = null,
    val teamStatusBadge: TeamStatusBadgeDto? = null,
    val compositionPublishedAt: Instant? = null,
    /** NULL = draft. A published INFORMATION event never accepts availability. */
    val availabilityOpenedAt: Instant? = null,
    val publicListingEligible: Boolean = false,
    val publicListing: PublicListingDto? = null,
    val schedule: EventSchedule? = null,
    val drawAllowed: Boolean = true,
    val eventNature: String = "SHOW",
    val participationMode: String = "SELECTION",
    val availabilityCounts: AvailabilityCountsDto? = null,
    val roleCatalog: Map<String, com.hatcast.api.role.GroupRoleDefinition> = emptyMap(),
    val eventTypeCatalog: Map<String, com.hatcast.api.event.GroupEventTypeDefinition> = emptyMap(),
    val roleCapacities: Map<String, Int>? = null,
    val rolePoll: Boolean = false,
    val manualSelection: Boolean = false,
    val simpleTeamCapacity: Int? = null,
) {
    companion object {
        fun from(
            e: EventEntity,
            myAvailabilityStatus: String? = null,
            participantFocus: ParticipantFocusSummaryDto? = null,
            compositionView: CompositionLifecycleView? = null,
            publicListingEligible: Boolean = false,
            availabilityCounts: AvailabilityCountsDto? = null,
        ): EventResponseDto =
            EventResponseDto(
                id = e.id,
                seasonId = e.season.id,
                slug = e.slug,
                category = e.category,
                title = e.title,
                description = e.description,
                bookingUrl = e.bookingUrl.takeIf { e.eventNature == "SHOW" },
                location = e.location,
                startsAt = e.startsAt,
                schedule = e.schedule(),
                drawAllowed = com.hatcast.api.event.EventDrawEligibility.allowsDraw(e),
                eventNature = e.eventNature,
                participationMode = com.hatcast.api.event.EventDrawEligibility.resolvedMode(e),
                availabilityCounts = availabilityCounts,
                archived = e.archived,
                templateType = e.templateType,
                roleSlots = RoleTemplates.normalize(e.roleSlots),
                rolePoll = com.hatcast.api.event.EventDrawEligibility.isRolePoll(e),
                manualSelection = e.manualSelection && (com.hatcast.api.event.EventDrawEligibility.isRolePoll(e) || e.simpleTeamCapacity != null),
                simpleTeamCapacity = e.simpleTeamCapacity,
                roleCapacities = e.roleCapacities.filterValues { it > 0 }.takeIf { e.rolePoll },
                roleCatalog = e.season.troupe.roleCatalog.forEvent(e.id).definitions,
                eventTypeCatalog = e.season.troupe.eventTypeCatalog.definitions,
                createdAt = e.createdAt,
                updatedAt = e.updatedAt,
                myAvailabilityStatus = myAvailabilityStatus.takeUnless { e.participationMode == "INFORMATION" },
                participantFocus = participantFocus.takeUnless { e.participationMode == "INFORMATION" },
                compositionLifecycle = compositionView?.compositionLifecycle?.toApiValue(),
                teamStatusBadge = compositionView?.teamStatusBadge?.toDto(),
                compositionPublishedAt = compositionView?.publishedAt,
                availabilityOpenedAt = e.availabilityOpenedAt,
                publicListingEligible = publicListingEligible,
                publicListing = if (publicListingEligible) e.publicListing() else null,
            )
    }
}

data class PublicListingDto(
    @field:NotBlank @field:Size(max = 255)
    val title: String,
    @field:NotBlank @field:Size(max = 4000)
    val description: String,
    @field:NotBlank @field:Size(max = 512)
    val location: String,
    val startsAt: Instant,
    val endsAt: Instant? = null,
)

data class ParticipantFocusSummaryDto(
    val availabilityStatus: String,
    val compositionRoleKey: String? = null,
    val inTeam: Boolean = false,
    val slotParticipationStatus: String? = null,
    val roleDefinition: com.hatcast.api.role.GroupRoleDefinition? = null,
)

data class PagedEventsResponse(
    val content: List<EventResponseDto>,
    val page: Int,
    val size: Int,
    val totalElements: Long,
    val totalPages: Int,
)

@JsonIgnoreProperties(ignoreUnknown = true)
data class NewWishOptionRequest(
    val label: String,
    @field:JsonDeserialize(using = StrictEventIntegerDeserializer::class)
    val capacity: Int? = null,
    val reusable: Boolean = false,
    val addToType: Boolean = false,
    @field:JsonDeserialize(using = StrictEventIntegerDeserializer::class)
    val typeCapacity: Int? = null,
)

data class CreateEventRequest(
    @field:NotBlank
    @field:Size(max = 255)
    val title: String,
    val startsAt: Instant? = null,
    @field:Size(max = 4000)
    val description: String? = null,
    val bookingUrl: String? = null,
    @field:Size(max = 512)
    val location: String? = null,
    val templateType: String? = null,
    val roleSlots: Map<String, Int>? = null,
    @field:JsonDeserialize(contentUsing = StrictEventIntegerDeserializer::class)
    val roleCapacities: Map<String, Int>? = null,
    val newWishes: List<NewWishOptionRequest?> = emptyList(),
    @field:Size(max = 128)
    val slug: String? = null,
    @field:Size(max = 64)
    val category: String? = null,
    val schedule: EventSchedule? = null,
    val eventNature: String? = null,
    val participationMode: String? = null,
    val choiceCatalogAware: Boolean = false,
)

@JsonDeserialize(using = UpdateEventRequestDeserializer::class)
@JsonIgnoreProperties(ignoreUnknown = true)
data class UpdateEventRequest(
    val eventTypeCatalogAware: Boolean = false,
    val participationMode: JsonNullable<String> = JsonNullable.undefined(),
    /** Absent = inchangé ; `null` explicite = interdit (titre obligatoire). */
    val title: JsonNullable<String> = JsonNullable.undefined(),
    /** Absent = inchangé ; `null` explicite = interdit (date obligatoire). */
    val startsAt: JsonNullable<Instant> = JsonNullable.undefined(),
    /** Absent = inchangé ; `null` explicite = effacer. */
    val description: JsonNullable<String> = JsonNullable.undefined(),
    val bookingUrl: JsonNullable<String> = JsonNullable.undefined(),
    /** Absent = inchangé ; `null` explicite = effacer. */
    val location: JsonNullable<String> = JsonNullable.undefined(),
    /** Absent = inchangé ; `null` explicite = interdit (400). */
    val templateType: JsonNullable<String> = JsonNullable.undefined(),
    /**
     * Absent = inchangé ; `null` explicite = interdit (400).
     * Présent = remplacement complet de la map (pas de merge partiel).
     */
    val roleSlots: JsonNullable<Map<String, Int>> = JsonNullable.undefined(),
    val roleCapacities: JsonNullable<Map<String, Int>> = JsonNullable.undefined(),
    val newWishes: List<NewWishOptionRequest?> = emptyList(),
    val reusableWishKeys: List<String> = emptyList(),
    val renamedWishLabels: Map<String, String> = emptyMap(),
    /** Absent = inchangé ; `null` explicite = interdit (400). */
    val slug: JsonNullable<String> = JsonNullable.undefined(),
    /** Absent = inchangé ; `null` explicite = effacer (compartiment principal). */
    val category: JsonNullable<String> = JsonNullable.undefined(),
    val schedule: JsonNullable<EventSchedule> = JsonNullable.undefined(),
)

data class StartSelectionRequest(
    @field:JsonDeserialize(using = StrictEventIntegerDeserializer::class)
    val capacity: Int? = null,
)
