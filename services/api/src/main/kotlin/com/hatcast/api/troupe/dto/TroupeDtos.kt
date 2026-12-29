package com.hatcast.api.troupe.dto

import com.fasterxml.jackson.annotation.JsonIgnoreProperties
import com.fasterxml.jackson.databind.annotation.JsonDeserialize
import com.hatcast.api.avatar.AvatarService
import com.hatcast.api.participant.ParticipantRowPresentation
import com.hatcast.api.troupe.TroupeBaselineRole
import com.hatcast.api.troupe.GroupCreationProfile
import com.hatcast.api.troupe.TroupeEntity
import com.hatcast.api.troupe.TroupeJoinPolicy
import com.hatcast.api.troupe.TroupeLogoService
import com.hatcast.api.troupe.TroupeMembershipEntity
import com.hatcast.api.troupe.TroupeMembershipStatus
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.NotNull
import jakarta.validation.constraints.Size
import org.openapitools.jackson.nullable.JsonNullable
import java.time.Instant
import java.util.UUID

data class MembershipSummaryDto(
    val id: UUID,
    val displayName: String,
    val status: TroupeMembershipStatus,
    val baselineRole: TroupeBaselineRole,
    val createdAt: Instant,
    val updatedAt: Instant,
) {
    companion object {
        fun from(entity: TroupeMembershipEntity): MembershipSummaryDto =
            MembershipSummaryDto(
                id = entity.id,
                displayName = entity.displayName,
                status = entity.status,
                baselineRole = entity.baselineRole,
                createdAt = entity.createdAt,
                updatedAt = entity.updatedAt,
            )
    }
}

/** Reduced DTO for anonymous public directory (FR32, NFR-S2). No membership, join policy, or demo flag. */
data class PublicTroupeDirectoryItemDto(
    val id: UUID,
    val name: String,
    val slug: String,
    val logoUrl: String?,
    val darkLogoUrl: String? = null,
    val description: String?,
    val activeMemberCount: Long,
    val upcomingEventCount: Long,
)

data class TroupeListItemDto(
    val id: UUID,
    val name: String,
    val slug: String,
    val joinPolicy: TroupeJoinPolicy,
    val isDemo: Boolean,
    val logoUrl: String?,
    val darkLogoUrl: String? = null,
    val description: String?,
    val membership: MembershipSummaryDto,
    /** Active troupe memberships (`TroupeMembershipStatus.ACTIVE`). */
    val activeMemberCount: Long,
    /**
     * Distinct upcoming events (non-archived event + season, `startsAt >= startOfTodayInclusive()`)
     * in this troupe where the caller is an ACTIVE season and/or event participant — mirrors
     * [com.hatcast.api.agenda.UserAgendaRepository.findUpcomingForUser] eligibility per troupe.
     */
    val upcomingEventCount: Long,
    val creationProfile: GroupCreationProfile = GroupCreationProfile.SHOW_TROUPE,
    val spectaclesEnabled: Boolean = true,
    val pollsEnabled: Boolean = true,
    val improEnabled: Boolean = false,
    val googleCalendarEnabled: Boolean = false,
) {
    companion object {
        fun from(
            troupe: TroupeEntity,
            membership: TroupeMembershipEntity,
            activeMemberCount: Long,
            upcomingEventCount: Long,
        ): TroupeListItemDto =
            TroupeListItemDto(
                id = troupe.id,
                name = troupe.name,
                slug = troupe.slug,
                joinPolicy = troupe.joinPolicy,
                isDemo = troupe.isDemo,
                darkLogoUrl = TroupeLogoService.memberLogoUrl(troupe.id, troupe.darkLogoStorageKey, troupe.darkLogoUpdatedAt)?.plus("&theme=dark"),
                logoUrl =
                    TroupeLogoService.memberLogoUrl(
                        troupe.id,
                        troupe.logoStorageKey,
                        troupe.logoUpdatedAt,
                    ),
                description = troupe.description,
                membership = MembershipSummaryDto.from(membership),
                activeMemberCount = activeMemberCount,
                upcomingEventCount = upcomingEventCount,
                creationProfile = troupe.creationProfile,
                spectaclesEnabled = troupe.spectaclesEnabled,
                pollsEnabled = troupe.pollsEnabled,
                improEnabled = troupe.improEnabled,
                googleCalendarEnabled = troupe.googleCalendarEnabled,
            )
    }
}

data class TroupePortrait(
    val id: UUID,
    val displayName: String,
    val avatarUrl: String?,
    val userSlug: String?,
)

data class TroupeMemberAdminDto(
    val id: UUID,
    val userId: UUID?,
    val userSlug: String?,
    val email: String?,
    val displayName: String,
    val avatarUrl: String?,
    val gender: String = "non_specified",
    val status: TroupeMembershipStatus,
    val baselineRole: TroupeBaselineRole,
    val createdAt: Instant,
    val updatedAt: Instant,
) {
    companion object {
        fun from(
            entity: TroupeMembershipEntity,
            avatarService: AvatarService,
        ): TroupeMemberAdminDto {
            val user = entity.user
            val email = user?.email ?: entity.normalizedEmail
            val slug = user?.slug?.trim()?.takeIf { it.isNotEmpty() }
            return TroupeMemberAdminDto(
                id = entity.id,
                userId = user?.id,
                userSlug = slug,
                email = email,
                displayName = entity.displayName,
                avatarUrl = user?.let { ParticipantRowPresentation.avatarUrl(avatarService, it) },
                gender = user?.let { ParticipantRowPresentation.genderWire(it) } ?: "non_specified",
                status = entity.status,
                baselineRole = entity.baselineRole,
                createdAt = entity.createdAt,
                updatedAt = entity.updatedAt,
            )
        }
    }
}

data class PagedTroupeMembersResponse(
    val content: List<TroupeMemberAdminDto>,
    val page: Int,
    val size: Int,
    val totalElements: Long,
    val totalPages: Int,
)

data class TroupeAdminSummaryDto(
    val id: UUID,
    val name: String,
    val slug: String,
    val joinPolicy: TroupeJoinPolicy,
    val isDemo: Boolean,
    val creationProfile: GroupCreationProfile = GroupCreationProfile.SHOW_TROUPE,
    val spectaclesEnabled: Boolean = true,
    val pollsEnabled: Boolean = true,
    val improEnabled: Boolean = false,
    val googleCalendarEnabled: Boolean = false,
) {
    companion object {
        fun from(troupe: TroupeEntity): TroupeAdminSummaryDto =
            TroupeAdminSummaryDto(
                id = troupe.id,
                name = troupe.name,
                slug = troupe.slug,
                joinPolicy = troupe.joinPolicy,
                isDemo = troupe.isDemo,
                creationProfile = troupe.creationProfile,
                spectaclesEnabled = troupe.spectaclesEnabled,
                pollsEnabled = troupe.pollsEnabled,
                improEnabled = troupe.improEnabled,
                googleCalendarEnabled = troupe.googleCalendarEnabled,
            )
    }
}

@JsonIgnoreProperties(ignoreUnknown = true)
data class UpdateTroupeJoinPolicyRequest(
    @field:NotNull(message = "La politique d'adhésion est requise.")
    val joinPolicy: TroupeJoinPolicy,
)

@JsonIgnoreProperties(ignoreUnknown = true)
data class CreateTroupeRequest(
    @field:NotBlank(message = "Le nom de l’association ne peut pas être vide.")
    @field:Size(max = 255)
    val name: String,
    val creationProfile: GroupCreationProfile? = null,
)

@JsonIgnoreProperties(ignoreUnknown = true)
data class UpdateTroupeRequest(
    @field:NotBlank(message = "Le nom de la troupe ne peut pas être vide.")
    @field:Size(max = 255)
    val name: String,
    @field:Size(max = 500)
    val description: String? = null,
)

@JsonIgnoreProperties(ignoreUnknown = true)
data class AddTroupeMemberRequest(
    @field:NotBlank
    val email: String,
    @field:Size(max = 255)
    val displayName: String? = null,
    val baselineRole: TroupeBaselineRole? = null,
)

@JsonIgnoreProperties(ignoreUnknown = true)
data class AddTroupeExterneRequest(
    @field:NotBlank(message = "Le nom affiché ne peut pas être vide.")
    @field:Size(max = 255)
    val displayName: String,
    @field:Size(max = 320)
    val email: String? = null,
)

@JsonIgnoreProperties(ignoreUnknown = true)
data class UpdateMyMembershipRequest(
    @field:NotBlank(message = "Le nom affiché ne peut pas être vide.")
    @field:Size(max = 255)
    val displayName: String,
)

@JsonDeserialize(using = UpdateTroupeMemberRequestDeserializer::class)
@JsonIgnoreProperties(ignoreUnknown = true)
data class UpdateTroupeMemberRequest(
    val displayName: JsonNullable<String> = JsonNullable.undefined(),
    val status: JsonNullable<TroupeMembershipStatus> = JsonNullable.undefined(),
    val baselineRole: JsonNullable<TroupeBaselineRole> = JsonNullable.undefined(),
    /** Carnet externe only — optional email pre-link (trim + lowercase). */
    val email: JsonNullable<String> = JsonNullable.undefined(),
)
