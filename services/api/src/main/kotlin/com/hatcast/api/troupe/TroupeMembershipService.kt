package com.hatcast.api.troupe

import com.hatcast.api.calendar.CalendarChanged
import com.hatcast.api.audit.AuditActionType
import com.hatcast.api.audit.AuditEventRecorder
import com.hatcast.api.audit.AuditRecordRequest
import com.hatcast.api.audit.AuditSnapshots
import com.hatcast.api.auth.PlatformAdminService
import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.troupe.dto.AddTroupeExterneRequest
import com.hatcast.api.troupe.dto.AddTroupeMemberRequest
import com.hatcast.api.troupe.dto.MemberImportResultDto
import com.hatcast.api.troupe.dto.MemberImportSummaryDto
import com.hatcast.api.troupe.dto.MembershipSummaryDto
import com.hatcast.api.troupe.dto.PagedTroupeMembersResponse
import com.hatcast.api.participant.ParticipantRowPresentation
import com.hatcast.api.troupe.dto.TroupePortrait
import com.hatcast.api.troupe.dto.TroupeMemberAdminDto
import com.hatcast.api.troupe.dto.TroupeListItemDto
import com.hatcast.api.troupe.dto.UpdateMyMembershipRequest
import com.hatcast.api.troupe.dto.UpdateTroupeMemberRequest
import com.hatcast.api.agenda.AgendaTimeBoundary
import com.hatcast.api.avatar.AvatarService
import com.hatcast.api.participant.SeasonParticipantMembershipSync
import com.hatcast.api.participant.SeasonParticipantRepository
import com.hatcast.api.season.SeasonRepository
import com.hatcast.api.user.UserAccountService
import com.hatcast.api.user.UserEntity
import com.hatcast.api.organizer.OrganizerScopeGrantedEvent
import com.hatcast.api.organizer.OrganizerScopeKind
import com.hatcast.api.user.UserMemberPreferencesService
import com.hatcast.api.user.UserRepository
import org.springframework.context.ApplicationEventPublisher
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.data.domain.Page
import org.springframework.data.domain.PageImpl
import org.springframework.data.domain.PageRequest
import org.springframework.data.domain.Pageable
import org.springframework.data.domain.Sort
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.time.Instant
import java.util.UUID

@Service
class TroupeMembershipService(
    private val membershipRepository: TroupeMembershipRepository,
    private val troupeListStatsRepository: TroupeListStatsRepository,
    private val troupeRepository: TroupeRepository,
    private val userRepository: UserRepository,
    private val userAccountService: UserAccountService,
    private val csvImportService: TroupeMemberCsvImportService,
    private val platformAdminService: PlatformAdminService,
    private val seasonRepository: SeasonRepository,
    private val membershipSync: SeasonParticipantMembershipSync,
    private val userMemberPreferencesService: UserMemberPreferencesService,
    private val seasonParticipantRepository: SeasonParticipantRepository,
    private val auditRecorder: AuditEventRecorder,
    private val avatarService: AvatarService,
    private val troupeExterneCarnetService: TroupeExterneCarnetService,
    private val eventPublisher: ApplicationEventPublisher,
) {
    @Transactional(readOnly = true)
    fun listActiveTroupesForUser(userId: UUID): List<TroupeListItemDto> {
        val memberMemberships = membershipRepository.findActiveByUserId(userId)
        val externeMemberships =
            membershipRepository
                .findActiveExterneByUserId(userId)
                .filter { hasGuestInvitationInTroupe(userId, it.troupe.id) }
        val memberships =
            (memberMemberships + externeMemberships)
                .associateBy { it.troupe.id }
                .values
                .sortedBy { it.troupe.name }
        val guestTroupeIds = seasonRepository.findTroupeIdsWithGuestInvitationForUser(userId).toSet()
        val coveredTroupeIds = memberships.map { it.troupe.id }.toSet()
        val guestOnlyTroupeIds = guestTroupeIds - coveredTroupeIds
        if (memberships.isEmpty() && guestOnlyTroupeIds.isEmpty()) {
            return emptyList()
        }
        val allTroupeIds = coveredTroupeIds + guestOnlyTroupeIds
        val memberCounts =
            membershipRepository
                .countActiveMembersByTroupeIds(allTroupeIds)
                .associate { it.troupeId to it.memberCount }
        val fromInclusive = AgendaTimeBoundary.startOfTodayInclusive()
        val upcomingCounts =
            troupeListStatsRepository
                .countUpcomingEventsByTroupeIdsForUser(userId, allTroupeIds, fromInclusive)
                .associate { it.troupeId to it.eventCount }
        val userRef = userRepository.getReferenceById(userId)
        val fromMemberships =
            memberships.map { membership ->
                val troupeId = membership.troupe.id
                TroupeListItemDto.from(
                    troupe = membership.troupe,
                    membership = membership,
                    activeMemberCount = memberCounts[troupeId] ?: 0L,
                    upcomingEventCount = upcomingCounts[troupeId] ?: 0L,
                )
            }
        val fromGuestOnly =
            guestOnlyTroupeIds.mapNotNull { troupeId ->
                val troupe = troupeRepository.findById(troupeId).orElse(null) ?: return@mapNotNull null
                buildTroupeListItemForMembership(
                    userId,
                    troupe,
                    guestInvitationPlaceholderMembership(troupe, userRef),
                )
            }
        return (fromMemberships + fromGuestOnly).sortedBy { it.name }
    }

    /** Résumé troupe pour l'utilisateur courant après mutation (adhésion active ou admin plateforme). */
    @Transactional(readOnly = true)
    fun buildTroupeListItemForViewer(
        principal: SessionUserPrincipal,
        troupe: TroupeEntity,
    ): TroupeListItemDto {
        val membership = getActiveMembershipForUser(principal.userId, troupe.id)
        if (membership != null) {
            return buildTroupeListItemForMembership(principal.userId, troupe, membership)
        }
        if (!platformAdminService.isPlatformAdmin(principal)) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Accès réservé aux administrateurs de troupe.")
        }
        val memberCount =
            membershipRepository
                .countActiveMembersByTroupeIds(listOf(troupe.id))
                .firstOrNull()
                ?.memberCount ?: 0L
        return TroupeListItemDto.from(
            troupe = troupe,
            membership =
                platformAdminPlaceholderMembership(
                    troupe,
                    userRepository.getReferenceById(principal.userId),
                ),
            activeMemberCount = memberCount,
            upcomingEventCount = 0L,
        )
    }

    /**
     * Contexte hub troupe par slug pour membres actifs et invités liés (carnet EXTERNE ou participation
     * saison/événement) — hors liste [listMyTroupes] pour les externes (ADR-0021).
     */
    @Transactional(readOnly = true)
    fun resolveContextBySlug(
        slug: String,
        principal: SessionUserPrincipal,
    ): TroupeListItemDto {
        val normalized = slug.trim()
        if (normalized.isEmpty()) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Slug de troupe invalide.")
        }
        val troupe =
            troupeRepository.findBySlug(normalized)
                ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Troupe inconnue")
        val membership = getActiveMembershipForUser(principal.userId, troupe.id)
        if (membership != null) {
            if (
                membership.baselineRole == TroupeBaselineRole.EXTERNE &&
                !hasGuestInvitationInTroupe(principal.userId, troupe.id)
            ) {
                throw ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé pour cette troupe.")
            }
            return buildTroupeListItemForMembership(principal.userId, troupe, membership)
        }
        if (platformAdminService.isPlatformAdmin(principal)) {
            return buildTroupeListItemForViewer(principal, troupe)
        }
        if (hasGuestInvitationInTroupe(principal.userId, troupe.id)) {
            return buildTroupeListItemForMembership(
                principal.userId,
                troupe,
                guestInvitationPlaceholderMembership(
                    troupe,
                    userRepository.getReferenceById(principal.userId),
                ),
            )
        }
        throw ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé pour cette troupe.")
    }

    private fun hasGuestInvitationInTroupe(
        userId: UUID,
        troupeId: UUID,
    ): Boolean = seasonRepository.findInvitedForUserInTroupe(troupeId, userId).isNotEmpty()

    private fun guestInvitationPlaceholderMembership(
        troupe: TroupeEntity,
        user: UserEntity,
    ): TroupeMembershipEntity =
        TroupeMembershipEntity(
            id = GUEST_INVITATION_PLACEHOLDER_MEMBERSHIP_ID,
            troupe = troupe,
            user = user,
            status = TroupeMembershipStatus.ACTIVE,
            baselineRole = TroupeBaselineRole.EXTERNE,
            displayName = "Invitation",
            createdAt = Instant.EPOCH,
            updatedAt = Instant.EPOCH,
        )

    private fun platformAdminPlaceholderMembership(
        troupe: TroupeEntity,
        user: UserEntity,
    ): TroupeMembershipEntity =
        TroupeMembershipEntity(
            id = PLATFORM_ADMIN_PLACEHOLDER_MEMBERSHIP_ID,
            troupe = troupe,
            user = user,
            status = TroupeMembershipStatus.ACTIVE,
            baselineRole = TroupeBaselineRole.MEMBER,
            displayName = "Administration plateforme",
            createdAt = Instant.EPOCH,
            updatedAt = Instant.EPOCH,
        )

    private fun buildTroupeListItemForMembership(
        userId: UUID,
        troupe: TroupeEntity,
        membership: TroupeMembershipEntity,
    ): TroupeListItemDto {
        val troupeId = troupe.id
        val memberCount =
            membershipRepository
                .countActiveMembersByTroupeIds(listOf(troupeId))
                .firstOrNull()
                ?.memberCount ?: 0L
        val fromInclusive = AgendaTimeBoundary.startOfTodayInclusive()
        val upcomingCount =
            troupeListStatsRepository
                .countUpcomingEventsByTroupeIdsForUser(userId, listOf(troupeId), fromInclusive)
                .firstOrNull()
                ?.eventCount ?: 0L
        return TroupeListItemDto.from(
            troupe = troupe,
            membership = membership,
            activeMemberCount = memberCount,
            upcomingEventCount = upcomingCount,
        )
    }

    @Transactional(readOnly = true)
    fun getActiveMembershipForUser(
        userId: UUID,
        troupeId: UUID,
    ): TroupeMembershipEntity? {
        val membership = membershipRepository.findByTroupe_IdAndUser_Id(troupeId, userId) ?: return null
        return membership.takeIf { it.status == TroupeMembershipStatus.ACTIVE }
    }

    @Transactional(readOnly = true)
    fun isActiveMember(
        userId: UUID,
        troupeId: UUID,
    ): Boolean {
        val membership = getActiveMembershipForUser(userId, troupeId) ?: return false
        return membership.baselineRole != TroupeBaselineRole.EXTERNE
    }

    @Transactional(readOnly = true)
    fun isTroupeAdmin(
        userId: UUID,
        troupeId: UUID,
    ): Boolean =
        getActiveMembershipForUser(userId, troupeId)?.baselineRole == TroupeBaselineRole.TROUPE_ADMIN

    @Transactional(readOnly = true)
    fun requireTroupeAdmin(
        userId: UUID,
        troupeId: UUID,
    ): TroupeMembershipEntity {
        val membership = requireActiveMembership(userId, troupeId)
        if (membership.baselineRole != TroupeBaselineRole.TROUPE_ADMIN) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Accès réservé aux administrateurs de troupe.")
        }
        return membership
    }

    @Transactional(readOnly = true)
    fun listPortraits(troupeId: UUID, principal: SessionUserPrincipal): List<TroupePortrait> {
        if (!platformAdminService.isPlatformAdmin(principal)) {
            requireActiveMemberMembership(principal.userId, troupeId)
        }
        return membershipRepository.findActiveMembersWithUsers(troupeId).map { member ->
            TroupePortrait(
                id = member.id,
                displayName = member.displayName,
                avatarUrl = member.user?.let { ParticipantRowPresentation.avatarUrl(avatarService, it) },
                userSlug = member.user?.slug?.trim()?.takeIf { it.isNotEmpty() },
            )
        }
    }

    @Transactional(readOnly = true)
    fun listMembersForAdmin(
        troupeId: UUID,
        page: Int,
        size: Int,
        principal: SessionUserPrincipal,
    ): PagedTroupeMembersResponse {
        requireCanManageTroupeMembers(principal, troupeId)
        if (size < 1 || size > 100) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "size doit être entre 1 et 100")
        }
        if (page < 0) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "page invalide")
        }
        val pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.ASC, "displayName"))
        val p = fetchMembershipPageWithUsers(troupeId, pageable)
        return PagedTroupeMembersResponse(
            content = p.content.map { TroupeMemberAdminDto.from(it, avatarService) },
            page = p.number,
            size = p.size,
            totalElements = p.totalElements,
            totalPages = p.totalPages,
        )
    }

    @Transactional
    fun selfJoin(
        userId: UUID,
        troupeId: UUID,
    ): TroupeMembershipEntity {
        requireOpenJoinPolicy(troupeId)
        val prior = membershipRepository.findByTroupe_IdAndUser_Id(troupeId, userId)
        val wasNew = prior == null
        val wasReactivated = prior != null && prior.status != TroupeMembershipStatus.ACTIVE
        val beforeSnapshot = prior?.let { AuditSnapshots.membership(it) }
        val membership = ensureActiveMembership(userId, troupeId)
        when {
            wasNew ->
                auditRecorder.record(
                    AuditRecordRequest(
                        actionType = AuditActionType.TROUPE_MEMBER_ADDED,
                        actorUserId = userId,
                        subjectUserId = userId,
                        troupeId = troupeId,
                        after = AuditSnapshots.membership(membership),
                    ),
                )
            wasReactivated ->
                auditRecorder.record(
                    AuditRecordRequest(
                        actionType = AuditActionType.TROUPE_MEMBER_UPDATED,
                        actorUserId = userId,
                        subjectUserId = userId,
                        troupeId = troupeId,
                        before = beforeSnapshot,
                        after = AuditSnapshots.membership(membership),
                    ),
                )
        }
        return membership
    }

    @Transactional
    fun ensureActiveMembership(
        userId: UUID,
        troupeId: UUID,
    ): TroupeMembershipEntity {
        val troupe =
            troupeRepository
                .findByIdForMembershipJoin(troupeId)
                ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Troupe inconnue")
        val user =
            userRepository
                .findById(userId)
                .orElseThrow { ResponseStatusException(HttpStatus.UNAUTHORIZED, "Utilisateur inconnu") }
        val existing = membershipRepository.findByTroupe_IdAndUser_Id(troupeId, userId)
        val now = Instant.now()
        if (existing != null) {
            if (existing.status != TroupeMembershipStatus.ACTIVE) {
                existing.status = TroupeMembershipStatus.ACTIVE
                applyAccountPreferences(existing, user, now)
                existing.updatedAt = now
            }
            val saved = membershipRepository.save(existing)
            membershipSync.ensureForMembershipAcrossTroupe(saved)
            return saved
        }
        val membership =
            TroupeMembershipEntity(
                troupe = troupe,
                user = user,
                status = TroupeMembershipStatus.ACTIVE,
                baselineRole = TroupeBaselineRole.MEMBER,
                displayName = resolveDefaultDisplayName(user),
                preferredRoleKeys = user.preferredRoleKeys,
                createdAt = now,
                updatedAt = now,
            )
        return try {
            membershipRepository.saveAndFlush(membership).also {
                membershipSync.ensureForMembershipAcrossTroupe(it)
            }
        } catch (ex: DataIntegrityViolationException) {
            membershipRepository.findByTroupe_IdAndUser_Id(troupeId, userId)
                ?: throw ex
        }
    }

    @Transactional
    fun addMemberByEmail(
        troupeId: UUID,
        body: AddTroupeMemberRequest,
        principal: SessionUserPrincipal,
    ): TroupeMemberAdminDto {
        requireCanManageTroupeMembers(principal, troupeId)
        if (body.baselineRole == TroupeBaselineRole.EXTERNE) {
            throw ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Utilisez l'ajout Externe pour les entrées carnet.",
            )
        }
        val troupe =
            troupeRepository
                .findByIdForMembershipJoin(troupeId)
                ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Troupe inconnue")
        val user = resolveUserByEmail(body.email)
        val now = Instant.now()
        val existing = membershipRepository.findByTroupe_IdAndUser_Id(troupeId, user.id)
        if (existing != null) {
            if (existing.baselineRole == TroupeBaselineRole.EXTERNE) {
                throw ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Utilisez l'ajout Externe pour les entrées carnet.",
                )
            }
            val previousStatus = existing.status
            val previousRole = existing.baselineRole
            val beforeSnapshot = AuditSnapshots.membership(existing)
            val targetStatus =
                if (existing.status != TroupeMembershipStatus.ACTIVE) {
                    TroupeMembershipStatus.ACTIVE
                } else {
                    existing.status
                }
            val targetRole =
                when {
                    existing.status != TroupeMembershipStatus.ACTIVE ->
                        body.baselineRole ?: TroupeBaselineRole.MEMBER
                    body.baselineRole != null -> body.baselineRole
                    else -> existing.baselineRole
                }
            ensureLastAdminRemains(existing, targetStatus, targetRole)
            existing.status = targetStatus
            existing.baselineRole = targetRole
            val displayName = normalizeDisplayName(body.displayName)
            if (targetStatus == TroupeMembershipStatus.ACTIVE && displayName == null) {
                applyAccountPreferences(existing, user, now)
            }
            existing.updatedAt = now
            var saved = membershipRepository.save(existing)
            if (displayName != null) {
                userMemberPreferencesService.updateMemberDisplayName(user.id, displayName)
                saved = membershipRepository.findByTroupe_IdAndUser_Id(troupeId, user.id) ?: saved
            }
            syncSeasonParticipantsAfterStatusChange(saved, previousStatus, targetStatus)
            val (beforeDiff, afterDiff) = AuditSnapshots.mapDiff(beforeSnapshot, AuditSnapshots.membership(saved))
            if (beforeDiff != null && afterDiff != null) {
                auditRecorder.record(
                    AuditRecordRequest(
                        actionType =
                            if (previousStatus != TroupeMembershipStatus.ACTIVE &&
                                targetStatus == TroupeMembershipStatus.ACTIVE
                            ) {
                                AuditActionType.TROUPE_MEMBER_ADDED
                            } else {
                                AuditActionType.TROUPE_MEMBER_UPDATED
                            },
                        actorUserId = principal.userId,
                        subjectUserId = saved.user?.id,
                        troupeId = troupeId,
                        before = beforeDiff,
                        after = afterDiff,
                    ),
                )
            }
            publishTroupeAdminScopeGrantedIfPromoted(previousRole, saved)
            return TroupeMemberAdminDto.from(saved, avatarService)
        }
        val displayName = normalizeDisplayName(body.displayName)
        if (displayName != null) {
            userMemberPreferencesService.updateMemberDisplayName(user.id, displayName)
        }
        val membership =
            TroupeMembershipEntity(
                troupe = troupe,
                user = user,
                status = TroupeMembershipStatus.ACTIVE,
                baselineRole = body.baselineRole ?: TroupeBaselineRole.MEMBER,
                displayName = displayName ?: resolveDefaultDisplayName(user),
                preferredRoleKeys = user.preferredRoleKeys,
                createdAt = now,
                updatedAt = now,
            )
        return try {
            val saved = membershipRepository.saveAndFlush(membership)
            membershipSync.ensureForMembershipAcrossTroupe(saved)
            auditRecorder.record(
                AuditRecordRequest(
                    actionType = AuditActionType.TROUPE_MEMBER_ADDED,
                    actorUserId = principal.userId,
                    subjectUserId = saved.user?.id,
                    troupeId = troupeId,
                    after = AuditSnapshots.membership(saved),
                ),
            )
            publishTroupeAdminScopeGrantedIfPromoted(null, saved)
            TroupeMemberAdminDto.from(saved, avatarService)
        } catch (ex: DataIntegrityViolationException) {
            val concurrent = membershipRepository.findByTroupe_IdAndUser_Id(troupeId, user.id) ?: throw ex
            TroupeMemberAdminDto.from(concurrent, avatarService)
        }
    }

    @Transactional
    fun updateMyMembership(
        userId: UUID,
        troupeId: UUID,
        body: UpdateMyMembershipRequest,
    ): MembershipSummaryDto {
        requireActiveMemberMembership(userId, troupeId)
        val displayName =
            normalizeDisplayName(body.displayName)
                ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Le nom affiché ne peut pas être vide.")
        userMemberPreferencesService.updateMemberDisplayName(userId, displayName)
        return MembershipSummaryDto.from(requireActiveMemberMembership(userId, troupeId))
    }

    @Transactional
    fun addExterne(
        troupeId: UUID,
        body: AddTroupeExterneRequest,
        principal: SessionUserPrincipal,
    ): TroupeMemberAdminDto {
        requireCanManageTroupeMembers(principal, troupeId)
        val displayName =
            normalizeDisplayName(body.displayName)
                ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Le nom affiché ne peut pas être vide.")
        val saved =
            troupeExterneCarnetService.upsertActiveExterne(
                troupeId = troupeId,
                displayName = displayName,
                email = body.email,
                actorUserId = principal.userId,
            )
        return TroupeMemberAdminDto.from(saved, avatarService)
    }

    @Transactional
    fun updateMember(
        troupeId: UUID,
        membershipId: UUID,
        body: UpdateTroupeMemberRequest,
        principal: SessionUserPrincipal,
    ): TroupeMemberAdminDto {
        requireCanManageTroupeMembers(principal, troupeId)
        val membership =
            membershipRepository.findByIdAndTroupe_Id(membershipId, troupeId)
                ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Adhésion introuvable.")
        val targetStatus = if (body.status.isPresent) body.status.get() else membership.status
        val targetRole = if (body.baselineRole.isPresent) body.baselineRole.get() else membership.baselineRole
        if (targetStatus == null) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Le statut ne peut pas être effacé.")
        }
        if (targetRole == null) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Le rôle ne peut pas être effacé.")
        }
        if (membership.baselineRole == TroupeBaselineRole.EXTERNE &&
            targetRole != TroupeBaselineRole.EXTERNE
        ) {
            throw ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Utilisez « Réintégrer comme membre » pour promouvoir un externe.",
            )
        }
        if (targetRole == TroupeBaselineRole.EXTERNE &&
            membership.baselineRole != TroupeBaselineRole.EXTERNE
        ) {
            throw ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Utilisez « Passer en externe » pour convertir un membre en externe.",
            )
        }
        ensureLastAdminRemains(membership, targetStatus, targetRole)
        if (body.displayName.isPresent) {
            val raw = body.displayName.get()
            normalizeDisplayName(raw)
                ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Le nom affiché ne peut pas être vide.")
        }
        if (body.email.isPresent) {
            if (membership.baselineRole != TroupeBaselineRole.EXTERNE) {
                throw ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "L'email carnet ne peut être modifié que pour un externe.",
                )
            }
            applyExterneEmailUpdate(membership, troupeId, body.email.get())
        }
        val previousStatus = membership.status
        val previousRole = membership.baselineRole
        val beforeSnapshot = AuditSnapshots.membership(membership)
        membership.status = targetStatus
        membership.baselineRole = targetRole
        if (targetStatus == TroupeMembershipStatus.ACTIVE && !body.displayName.isPresent) {
            membership.user?.let { applyAccountPreferences(membership, it, Instant.now()) }
        }
        membership.updatedAt = Instant.now()
        var saved = membershipRepository.save(membership)
        if (body.displayName.isPresent) {
            val displayName = normalizeDisplayName(body.displayName.get())!!
            if (membership.baselineRole == TroupeBaselineRole.EXTERNE || membership.user == null) {
                membership.displayName = displayName
                saved = membershipRepository.save(membership)
            } else {
                userMemberPreferencesService.updateMemberDisplayName(membership.user!!.id, displayName)
                saved = membershipRepository.findByIdAndTroupe_Id(membershipId, troupeId) ?: saved
            }
        }
        syncSeasonParticipantsAfterStatusChange(saved, previousStatus, targetStatus)
        if (saved.baselineRole == TroupeBaselineRole.EXTERNE) {
            propagateExterneCarnetToSeasonParticipants(saved)
        }
        val (beforeDiff, afterDiff) = AuditSnapshots.mapDiff(beforeSnapshot, AuditSnapshots.membership(saved))
        if (beforeDiff != null && afterDiff != null) {
            auditRecorder.record(
                AuditRecordRequest(
                    actionType = AuditActionType.TROUPE_MEMBER_UPDATED,
                    actorUserId = principal.userId,
                    subjectUserId = saved.user?.id,
                    troupeId = troupeId,
                    before = beforeDiff,
                    after = afterDiff,
                ),
            )
        }
        if (saved.status != TroupeMembershipStatus.ACTIVE || saved.baselineRole == TroupeBaselineRole.EXTERNE) {
            saved.user?.let { eventPublisher.publishEvent(CalendarChanged(troupeId, departedUser = it.id)) }
        }
        publishTroupeAdminScopeGrantedIfPromoted(previousRole, saved)
        return TroupeMemberAdminDto.from(saved, avatarService)
    }

    private fun publishTroupeAdminScopeGrantedIfPromoted(
        previousRole: TroupeBaselineRole?,
        membership: TroupeMembershipEntity,
    ) {
        if (membership.baselineRole != TroupeBaselineRole.TROUPE_ADMIN) {
            return
        }
        if (previousRole == TroupeBaselineRole.TROUPE_ADMIN) {
            return
        }
        val userId = membership.user?.id ?: return
        eventPublisher.publishEvent(
            OrganizerScopeGrantedEvent(
                userId = userId,
                scopeKind = OrganizerScopeKind.TROUPE_ADMIN,
                scopeId = membership.troupe.id,
                scopeName = membership.troupe.name,
                association = membership.troupe.creationProfile == GroupCreationProfile.ASSOCIATION,
            ),
        )
    }

    private fun propagateExterneCarnetToSeasonParticipants(membership: TroupeMembershipEntity) {
        val normalizedEmail =
            membership.user?.email?.trim()?.lowercase()?.takeIf { it.isNotEmpty() }
                ?: membership.normalizedEmail
        val now = Instant.now()
        val linked =
            seasonParticipantRepository
                .findByTroupeMembership_Id(membership.id)
                .filter { !it.season.archived && it.status == com.hatcast.api.participant.ParticipantStatus.ACTIVE }
        if (linked.isEmpty()) {
            return
        }
        for (participant in linked) {
            participant.displayName = membership.displayName
            participant.normalizedEmail = normalizedEmail
            participant.user = membership.user
            participant.updatedAt = now
        }
        seasonParticipantRepository.saveAll(linked)
    }

    @Transactional(readOnly = true)
    fun exportActiveMembersCsv(
        troupeId: UUID,
        principal: SessionUserPrincipal,
    ): String {
        requireCanManageTroupeMembers(principal, troupeId)
        val sort = Sort.by(Sort.Direction.ASC, "displayName")
        val memberships =
            sequence {
                var page = 0
                while (true) {
                    val idBatch =
                        membershipRepository.findIdsByTroupe_Id(
                            troupeId,
                            PageRequest.of(page, EXPORT_BATCH_SIZE, sort),
                        )
                    if (idBatch.isEmpty) break
                    val fetched =
                        membershipRepository.findByIdInWithUser(
                            idBatch.content,
                        )
                    val byId = fetched.associateBy { it.id }
                    idBatch.content.forEach { id -> byId[id]?.let { yield(it) } }
                    if (!idBatch.hasNext()) break
                    page++
                }
            }
        return TroupeMemberCsvCodec.formatExport(memberships)
    }

    @Transactional
    fun importMembersCsv(
        troupeId: UUID,
        csvContent: String,
        principal: SessionUserPrincipal,
    ): MemberImportResultDto {
        requireCanManageTroupeMembers(principal, troupeId)
        troupeRepository.findByIdForMembershipJoin(troupeId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Troupe inconnue")
        val parsed = TroupeMemberCsvCodec.parse(csvContent)
        parsed.fileError?.let { error ->
            val message =
                when (error) {
                    MemberCsvFileError.EMPTY_FILE -> "Le fichier CSV est vide."
                    MemberCsvFileError.MISSING_EMAIL_COLUMN -> "La colonne email est obligatoire dans l'en-tête."
                    MemberCsvFileError.TOO_MANY_ROWS ->
                        "Le fichier dépasse la limite de ${TroupeMemberCsvCodec.MAX_IMPORT_ROWS} lignes."
                }
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, message)
        }
        val rowResults = parsed.rows.map { row -> csvImportService.importRow(troupeId, row) }
        return MemberImportResultDto(
            summary =
                MemberImportSummaryDto(
                    success = rowResults.count { it.outcome == MemberImportRowOutcome.SUCCESS },
                    skipped = rowResults.count { it.outcome == MemberImportRowOutcome.SKIPPED },
                    error = rowResults.count { it.outcome == MemberImportRowOutcome.ERROR },
                ),
            rows = rowResults,
        )
    }

    @Transactional
    fun deactivateMember(
        troupeId: UUID,
        membershipId: UUID,
        principal: SessionUserPrincipal,
    ) {
        requireCanManageTroupeMembers(principal, troupeId)
        val membership =
            membershipRepository.findByIdAndTroupe_Id(membershipId, troupeId)
                ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Adhésion introuvable.")
        ensureLastAdminRemains(membership, TroupeMembershipStatus.INACTIVE, membership.baselineRole)
        if (membership.status != TroupeMembershipStatus.INACTIVE) {
            val beforeSnapshot = AuditSnapshots.membership(membership)
            val impactedSeasonParticipantIds =
                seasonParticipantRepository
                    .findByTroupeMembership_Id(membership.id)
                    .filter { it.status == com.hatcast.api.participant.ParticipantStatus.ACTIVE }
                    .map { it.id.toString() }
            membership.status = TroupeMembershipStatus.INACTIVE
            membership.updatedAt = Instant.now()
            val saved = membershipRepository.save(membership)
            saved.user?.let { eventPublisher.publishEvent(CalendarChanged(troupeId, departedUser = it.id)) }
            if (membership.baselineRole != TroupeBaselineRole.EXTERNE) {
                membershipSync.removeForMembershipAcrossTroupe(saved)
            }
            auditRecorder.record(
                AuditRecordRequest(
                    actionType = AuditActionType.TROUPE_MEMBER_DEACTIVATED,
                    actorUserId = principal.userId,
                    subjectUserId = saved.user?.id,
                    troupeId = troupeId,
                    before = beforeSnapshot,
                    after = AuditSnapshots.membership(saved),
                    metadata =
                        if (membership.baselineRole != TroupeBaselineRole.EXTERNE &&
                            impactedSeasonParticipantIds.isNotEmpty()
                        ) {
                            mapOf("seasonParticipantIds" to impactedSeasonParticipantIds)
                        } else {
                            null
                        },
                ),
            )
        }
    }

    private fun syncSeasonParticipantsAfterStatusChange(
        membership: TroupeMembershipEntity,
        previousStatus: TroupeMembershipStatus,
        targetStatus: TroupeMembershipStatus,
    ) {
        if (membership.baselineRole == TroupeBaselineRole.EXTERNE) {
            return
        }
        when (targetStatus) {
            TroupeMembershipStatus.INACTIVE ->
                if (previousStatus != targetStatus) {
                    membershipSync.removeForMembershipAcrossTroupe(membership)
                }
            TroupeMembershipStatus.ACTIVE -> membershipSync.ensureForMembershipAcrossTroupe(membership)
            else -> Unit
        }
    }

    @Transactional(readOnly = true)
    fun requireActiveMembership(
        userId: UUID,
        troupeId: UUID,
    ): TroupeMembershipEntity {
        val membership = getActiveMembershipForUser(userId, troupeId)
        if (membership == null) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé pour cette troupe.")
        }
        return membership
    }

    /** Advent guests need both a persisted active membership and accepted access in this troupe. */
    @Transactional(readOnly = true)
    fun adventParticipationRole(userId: UUID, troupeId: UUID): TroupeBaselineRole? {
        val role = getActiveMembershipForUser(userId, troupeId)?.baselineRole ?: return null
        return role.takeIf {
            it != TroupeBaselineRole.EXTERNE ||
                seasonRepository.findInvitedForUserInTroupe(troupeId, userId, requireActiveEvent = true).isNotEmpty()
        }
    }

    /** Member read guard — rejects carnet-only [TroupeBaselineRole.EXTERNE] (ADR-0021). */
    @Transactional(readOnly = true)
    fun requireActiveMemberMembership(
        userId: UUID,
        troupeId: UUID,
    ): TroupeMembershipEntity {
        val membership = requireActiveMembership(userId, troupeId)
        if (membership.baselineRole == TroupeBaselineRole.EXTERNE) {
            throw ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "Accès membre refusé pour cette troupe.",
            )
        }
        return membership
    }

    fun resolveDefaultDisplayName(user: UserEntity): String =
        userMemberPreferencesService.resolvedMemberDisplayName(user)

    private fun applyAccountPreferences(
        membership: TroupeMembershipEntity,
        user: UserEntity,
        now: Instant,
    ) {
        membership.displayName = resolveDefaultDisplayName(user)
        membership.preferredRoleKeys = user.preferredRoleKeys
        membership.updatedAt = now
    }

    private fun resolveUserByEmail(rawEmail: String): UserEntity {
        val email = rawEmail.trim().lowercase()
        if (email.isEmpty() || !email.contains("@")) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Email invalide.")
        }
        return userAccountService.ensureUserByEmail(email)
    }

    private fun normalizeDisplayName(value: String?): String? = value?.trim()?.takeIf { it.isNotEmpty() }

    private fun applyExterneEmailUpdate(
        membership: TroupeMembershipEntity,
        troupeId: UUID,
        rawEmail: String?,
    ) {
        val normalizedEmail = TroupeExterneEmailSupport.validateOptional(rawEmail)
        val linkedUser = normalizedEmail?.let { userRepository.findFirstByEmailIgnoreCase(it) }
        if (linkedUser != null) {
            ensureNoActiveNonExterneMembershipForUser(
                troupeId = troupeId,
                userId = linkedUser.id,
                excludeMembershipId = membership.id,
            )
        }
        membership.normalizedEmail = normalizedEmail
        membership.user = linkedUser
    }

    private fun ensureNoActiveNonExterneMembershipForUser(
        troupeId: UUID,
        userId: UUID,
        excludeMembershipId: UUID? = null,
    ) {
        val existing = membershipRepository.findByTroupe_IdAndUser_Id(troupeId, userId) ?: return
        if (excludeMembershipId != null && existing.id == excludeMembershipId) {
            return
        }
        if (existing.status == TroupeMembershipStatus.ACTIVE &&
            existing.baselineRole != TroupeBaselineRole.EXTERNE
        ) {
            throw ResponseStatusException(
                HttpStatus.CONFLICT,
                "Cet utilisateur a déjà une adhésion active dans cette troupe.",
            )
        }
    }

    private fun findInactiveExterneForReactivation(
        troupeId: UUID,
        linkedUserId: UUID?,
        normalizedEmail: String?,
        displayName: String,
    ): TroupeMembershipEntity? {
        if (linkedUserId != null) {
            membershipRepository
                .findByTroupe_IdAndUser_Id(troupeId, linkedUserId)
                ?.takeIf {
                    it.baselineRole == TroupeBaselineRole.EXTERNE &&
                        it.status == TroupeMembershipStatus.INACTIVE
                }
                ?.let { return it }
        }
        if (normalizedEmail != null) {
            membershipRepository
                .findFirstByTroupe_IdAndBaselineRoleAndStatusAndNormalizedEmailIgnoreCase(
                    troupeId,
                    TroupeBaselineRole.EXTERNE,
                    TroupeMembershipStatus.INACTIVE,
                    normalizedEmail,
                )
                ?.let { return it }
        }
        return membershipRepository.findFirstByTroupe_IdAndBaselineRoleAndStatusAndDisplayNameIgnoreCase(
            troupeId,
            TroupeBaselineRole.EXTERNE,
            TroupeMembershipStatus.INACTIVE,
            displayName,
        )
    }

    private fun requireOpenJoinPolicy(troupeId: UUID): TroupeEntity {
        val troupe =
            troupeRepository.findById(troupeId).orElse(null)
                ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Troupe inconnue")
        if (troupe.joinPolicy != TroupeJoinPolicy.OPEN) {
            throw ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "Adhésion directe non autorisée pour cette troupe.",
            )
        }
        return troupe
    }

    fun requireCanManageTroupeMembers(
        principal: SessionUserPrincipal,
        troupeId: UUID,
    ) {
        if (platformAdminService.isPlatformAdmin(principal)) {
            return
        }
        requireTroupeAdmin(principal.userId, troupeId)
    }

    companion object {
        private const val EXPORT_BATCH_SIZE = 100
        private val PLATFORM_ADMIN_PLACEHOLDER_MEMBERSHIP_ID =
            UUID.fromString("00000000-0000-4000-8000-000000000001")
        private val GUEST_INVITATION_PLACEHOLDER_MEMBERSHIP_ID =
            UUID.fromString("00000000-0000-4000-8000-000000000002")
    }

    private fun fetchMembershipPageWithUsers(
        troupeId: UUID,
        pageable: Pageable,
    ): Page<TroupeMembershipEntity> {
        val idPage = membershipRepository.findIdsByTroupe_Id(troupeId, pageable)
        if (idPage.isEmpty) {
            return PageImpl(emptyList(), pageable, idPage.totalElements)
        }
        val fetched = membershipRepository.findByIdInWithUser(idPage.content)
        val byId = fetched.associateBy { it.id }
        val ordered = idPage.content.mapNotNull { byId[it] }
        return PageImpl(ordered, pageable, idPage.totalElements)
    }

    private fun ensureLastAdminRemains(
        membership: TroupeMembershipEntity,
        targetStatus: TroupeMembershipStatus?,
        targetRole: TroupeBaselineRole?,
    ) {
        val isCurrentlyActiveAdmin =
            membership.status == TroupeMembershipStatus.ACTIVE &&
                membership.baselineRole == TroupeBaselineRole.TROUPE_ADMIN
        val remainsActiveAdmin =
            targetStatus == TroupeMembershipStatus.ACTIVE &&
                targetRole == TroupeBaselineRole.TROUPE_ADMIN
        if (isCurrentlyActiveAdmin && !remainsActiveAdmin) {
            val adminCount =
                membershipRepository.countByTroupe_IdAndStatusAndBaselineRole(
                    membership.troupe.id,
                    TroupeMembershipStatus.ACTIVE,
                    TroupeBaselineRole.TROUPE_ADMIN,
                )
            if (adminCount <= 1) {
                throw ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Impossible de retirer le dernier administrateur actif de la troupe.",
                )
            }
        }
    }
}
