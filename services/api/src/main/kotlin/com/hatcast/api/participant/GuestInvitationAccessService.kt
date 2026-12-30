package com.hatcast.api.participant

import com.hatcast.api.auth.PlatformAdminService
import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.season.SeasonEntity
import com.hatcast.api.season.SeasonRepository
import com.hatcast.api.troupe.TroupeBaselineRole
import com.hatcast.api.troupe.TroupeMembershipService
import com.hatcast.api.user.UserRepository
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.util.UUID

@Component
class GuestInvitationAccessService(
    private val platformAdminService: PlatformAdminService,
    private val membershipService: TroupeMembershipService,
    private val seasonRepository: SeasonRepository,
    private val seasonParticipantRepository: SeasonParticipantRepository,
    private val eventParticipantRepository: EventParticipantRepository,
    private val eventParticipantExclusionRepository: EventParticipantExclusionRepository,
    private val userRepository: UserRepository,
) {
    @Transactional(readOnly = true)
    fun isActiveTroupeMember(
        userId: UUID,
        troupeId: UUID,
    ): Boolean = membershipService.isActiveMember(userId, troupeId)

    @Transactional(readOnly = true)
    fun hasAnyGuestInvitation(userId: UUID): Boolean {
        if (seasonParticipantRepository.existsActiveGuestInvitationForUser(userId)) {
            return true
        }
        return eventParticipantRepository.existsActiveGuestEventInvitationForUser(userId)
    }

    @Transactional(readOnly = true)
    fun resolveGuestSeasonWorkspaceMode(
        userId: UUID,
        seasonId: UUID,
    ): GuestSeasonWorkspaceMode {
        val season =
            seasonRepository.findById(seasonId).orElse(null) ?: return GuestSeasonWorkspaceMode.NONE
        if (season.archived) return GuestSeasonWorkspaceMode.NONE
        if (hasMemberSyncOnSeason(userId, seasonId)) {
            return GuestSeasonWorkspaceMode.FULL
        }
        if (isActiveTroupeMember(userId, season.troupe.id)) {
            return GuestSeasonWorkspaceMode.FULL
        }
        val seasonRows =
            seasonParticipantRepository.findActiveForSeasonLinkedToUser(
                seasonId,
                ParticipantStatus.ACTIVE,
                userId,
            )
        if (seasonRows.any { it.grantsGuestSeasonWorkspace() }) {
            return GuestSeasonWorkspaceMode.AGENDA_ONLY
        }
        if (eventParticipantRepository.existsActiveForSeasonLinkedToUser(seasonId, userId)) {
            return GuestSeasonWorkspaceMode.EVENTS_ONLY
        }
        return GuestSeasonWorkspaceMode.NONE
    }

    /** An event invitation alone allows reading the show, not self-service participation. */
    @Transactional(readOnly = true)
    fun isEventOnlyReader(seasonId: UUID, principal: SessionUserPrincipal): Boolean =
        !platformAdminService.isPlatformAdmin(principal) &&
            resolveGuestSeasonWorkspaceMode(principal.userId, seasonId) == GuestSeasonWorkspaceMode.EVENTS_ONLY &&
            seasonParticipantRepository.findActiveForSeasonLinkedToUser(
                seasonId, ParticipantStatus.ACTIVE, principal.userId,
            ).isEmpty()

    fun requireParticipationAccess(seasonId: UUID, principal: SessionUserPrincipal) {
        if (isEventOnlyReader(seasonId, principal)) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Inscription à la saison requise.")
        }
    }

    @Transactional(readOnly = true)
    fun canAccessEvent(
        userId: UUID,
        seasonId: UUID,
        eventId: UUID,
    ): Boolean {
        val season =
            seasonRepository.findById(seasonId).orElse(null) ?: return false
        if (season.archived) return false
        if (hasMemberSyncOnSeason(userId, seasonId)) {
            return true
        }
        if (isActiveTroupeMember(userId, season.troupe.id)) {
            return true
        }
        return canAccessEventAsGuest(userId, seasonId, eventId)
    }

    @Transactional(readOnly = true)
    fun hasGuestInvitationInTroupe(
        userId: UUID,
        troupeId: UUID,
    ): Boolean = seasonRepository.findInvitedForUserInTroupe(troupeId, userId).isNotEmpty()

    @Transactional(readOnly = true)
    fun requireMemberOrInvitedGuestForEventOrNotFound(
        seasonId: UUID,
        eventId: UUID,
        principal: SessionUserPrincipal,
    ) {
        try {
            requireMemberOrInvitedGuest(seasonId, eventId, principal)
        } catch (ex: ResponseStatusException) {
            if (ex.statusCode == HttpStatus.FORBIDDEN && isGuestEventAccessDenied(seasonId, eventId, principal)) {
                throw ResponseStatusException(HttpStatus.NOT_FOUND, "Événement inconnu")
            }
            throw ex
        }
    }

    @Transactional(readOnly = true)
    fun requireMemberOrInvitedGuest(
        seasonId: UUID,
        eventId: UUID?,
        principal: SessionUserPrincipal,
    ) {
        val season = loadSeason(seasonId)
        requireMemberOrInvitedGuest(season, eventId, principal)
    }

    /** Uses a preloaded [season] (e.g. from JOIN FETCH on event) to avoid an extra season round-trip. */
    @Transactional(readOnly = true)
    fun requireMemberOrInvitedGuest(
        season: SeasonEntity,
        eventId: UUID?,
        principal: SessionUserPrincipal,
        activeSeasonRows: List<SeasonParticipantEntity>? = null,
    ) {
        if (season.archived) throw ResponseStatusException(HttpStatus.NOT_FOUND, "Saison inconnue")
        if (platformAdminService.isPlatformAdmin(principal)) {
            return
        }
        val userId = principal.userId
        val memberSync = activeSeasonRows?.any { row ->
            row.grantsMemberSeasonWorkspace() && (row.user?.id == userId ||
                (row.troupeMembership?.status == com.hatcast.api.troupe.TroupeMembershipStatus.ACTIVE &&
                    row.troupeMembership?.user?.id == userId))
        } ?: hasMemberSyncOnSeason(userId, season.id)
        if (memberSync) return
        val membership = membershipService.getActiveMembershipForUser(userId, season.troupe.id)
        if (membership != null && membership.baselineRole != TroupeBaselineRole.EXTERNE) {
            return
        }
        if (eventId != null) {
            if (!canAccessEventAsGuest(userId, season.id, eventId)) {
                throw ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé pour cet événement.")
            }
            return
        }
        if (resolveGuestSeasonWorkspaceMode(userId, season.id) == GuestSeasonWorkspaceMode.NONE) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé pour cette saison.")
        }
    }

    @Transactional(readOnly = true)
    fun resolveSeasonReadAccess(
        seasonId: UUID,
        principal: SessionUserPrincipal,
    ): GuestSeasonWorkspaceMode {
        val season = loadSeason(seasonId)
        if (platformAdminService.isPlatformAdmin(principal)) {
            return GuestSeasonWorkspaceMode.FULL
        }
        val userId = principal.userId
        if (hasMemberSyncOnSeason(userId, seasonId)) {
            return GuestSeasonWorkspaceMode.FULL
        }
        if (isActiveTroupeMember(userId, season.troupe.id)) {
            membershipService.requireActiveMemberMembership(userId, season.troupe.id)
            return GuestSeasonWorkspaceMode.FULL
        }
        resolveGuestSeasonWorkspaceMode(userId, seasonId).takeIf { it != GuestSeasonWorkspaceMode.NONE }
            ?.let { return it }
        throw ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé pour cette saison.")
    }

    @Transactional(readOnly = true)
    fun requireSeasonWorkspaceAccess(
        seasonId: UUID,
        principal: SessionUserPrincipal,
    ): GuestSeasonWorkspaceMode {
        val season = loadSeason(seasonId)
        if (platformAdminService.isPlatformAdmin(principal)) {
            return GuestSeasonWorkspaceMode.FULL
        }
        val userId = principal.userId
        if (hasMemberSyncOnSeason(userId, seasonId)) {
            return GuestSeasonWorkspaceMode.FULL
        }
        if (isActiveTroupeMember(userId, season.troupe.id)) {
            membershipService.requireActiveMemberMembership(userId, season.troupe.id)
            return GuestSeasonWorkspaceMode.FULL
        }
        return when (resolveGuestSeasonWorkspaceMode(userId, seasonId)) {
            GuestSeasonWorkspaceMode.AGENDA_ONLY -> GuestSeasonWorkspaceMode.AGENDA_ONLY
            GuestSeasonWorkspaceMode.EVENTS_ONLY -> GuestSeasonWorkspaceMode.EVENTS_ONLY
            GuestSeasonWorkspaceMode.FULL -> GuestSeasonWorkspaceMode.FULL
            GuestSeasonWorkspaceMode.NONE ->
                throw ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé pour cette saison.")
        }
    }

    @Transactional(readOnly = true)
    fun requireMemberOnlyPastAccess(
        seasonId: UUID,
        principal: SessionUserPrincipal,
    ) {
        if (platformAdminService.isPlatformAdmin(principal)) {
            return
        }
        val season = loadSeason(seasonId)
        if (hasMemberSyncOnSeason(principal.userId, seasonId)) {
            return
        }
        membershipService.requireActiveMemberMembership(principal.userId, season.troupe.id)
    }

    private fun hasMemberSyncOnSeason(
        userId: UUID,
        seasonId: UUID,
    ): Boolean =
        seasonParticipantRepository
            .findActiveForSeasonLinkedToUser(seasonId, ParticipantStatus.ACTIVE, userId)
            .any { it.grantsMemberSeasonWorkspace() }

    private fun canAccessEventAsGuest(
        userId: UUID,
        seasonId: UUID,
        eventId: UUID,
    ): Boolean {
        val seasonRows =
            seasonParticipantRepository.findActiveForSeasonLinkedToUser(
                seasonId,
                ParticipantStatus.ACTIVE,
                userId,
            )
        for (row in seasonRows) {
            when {
                row.grantsMemberSeasonWorkspace() || row.grantsGuestSeasonWorkspace() -> {
                    if (
                        !eventParticipantExclusionRepository.existsByIdEventIdAndIdSeasonParticipantId(
                            eventId,
                            row.id,
                        )
                    ) {
                        return true
                    }
                }
                row.grantsGuestEventWorkspace() -> {
                    val membershipId = row.troupeMembership?.id
                    if (membershipId != null) {
                        val linked =
                            eventParticipantRepository
                                .findByEvent_IdAndStatusAndSeasonParticipant_TroupeMembership_Id(
                                    eventId,
                                    ParticipantStatus.ACTIVE,
                                    membershipId,
                                )
                        if (linked.isNotEmpty()) {
                            return true
                        }
                    }
                }
            }
        }
        return eventParticipantRepository
            .findActiveForEventLinkedToUser(eventId, ParticipantStatus.ACTIVE, userId)
            .isNotEmpty() || matchesEventParticipantByAccountEmail(userId, eventId)
    }

    private fun matchesEventParticipantByAccountEmail(
        userId: UUID,
        eventId: UUID,
    ): Boolean {
        val email =
            userRepository.findById(userId).orElse(null)?.email?.trim()?.lowercase()
                ?: return false
        return eventParticipantRepository
            .findActiveForEventWithAssociations(eventId, ParticipantStatus.ACTIVE)
            .any { row ->
                row.user?.id == userId ||
                    row.normalizedEmail?.equals(email, ignoreCase = true) == true ||
                    row.seasonParticipant?.user?.id == userId ||
                    row.seasonParticipant?.troupeMembership?.user?.id == userId
            }
    }

    private fun isGuestEventAccessDenied(
        seasonId: UUID,
        eventId: UUID,
        principal: SessionUserPrincipal,
    ): Boolean {
        if (platformAdminService.isPlatformAdmin(principal)) {
            return false
        }
        val season = seasonRepository.findById(seasonId).orElse(null) ?: return false
        if (hasMemberSyncOnSeason(principal.userId, seasonId)) {
            return false
        }
        if (isActiveTroupeMember(principal.userId, season.troupe.id)) {
            return false
        }
        return !canAccessEventAsGuest(principal.userId, seasonId, eventId)
    }

    private fun loadSeason(seasonId: UUID): SeasonEntity =
        seasonRepository
            .findById(seasonId)
            .filter { !it.archived }
            .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Saison inconnue") }
}
