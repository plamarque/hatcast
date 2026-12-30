package com.hatcast.api.availability

import com.fasterxml.jackson.databind.ObjectMapper
import com.hatcast.api.audit.AuditActionType
import com.hatcast.api.audit.AuditEventRecorder
import com.hatcast.api.audit.AuditRecordRequest
import com.hatcast.api.audit.AuditSnapshots
import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.availability.dto.EventAvailabilitySummaryResponse
import com.hatcast.api.availability.dto.MyAvailabilityResponse
import com.hatcast.api.availability.dto.SetMyAvailabilityRequest
import com.hatcast.api.availability.dto.SummaryParticipantDto
import com.hatcast.api.availability.dto.SummaryRoleCandidateDto
import com.hatcast.api.availability.dto.SummaryRoleDto
import com.hatcast.api.avatar.AvatarService
import com.hatcast.api.availability.draw.DrawWeightPipeline
import com.hatcast.api.draw.DrawPolicyResolutionService
import com.hatcast.api.participant.ParticipantRowPresentation
import com.hatcast.api.composition.CompositionDrawChanceSnapshotService
import com.hatcast.api.composition.CompositionVisibilityRules
import com.hatcast.api.composition.RoleChanceReconstructionRepository
import com.hatcast.api.composition.RoleChanceReconstructionEntryRepository
import com.hatcast.api.composition.RoleChanceBaselineRepository
import com.hatcast.api.composition.RoleChanceBaselineEntryRepository
import com.hatcast.api.composition.assignedParticipantId
import com.hatcast.api.composition.isRequiredBy
import com.hatcast.api.composition.CompositionParticipantPool
import com.hatcast.api.composition.CompositionSelectionHistoryService
import com.hatcast.api.composition.DrawImmediateReplaySupport
import com.hatcast.api.composition.DrawRoleRequestSupport
import com.hatcast.api.composition.EventCompositionRepository
import com.hatcast.api.composition.EventCompositionSlotRepository
import com.hatcast.api.composition.ImmediatePredecessorRoleReplayService
import com.hatcast.api.composition.SelectionHistoryMode
import com.hatcast.api.composition.SelectionHistoryModeResolver
import com.hatcast.api.composition.UnfulfilledRoleRequestService
import com.hatcast.api.event.EventDraftVisibility
import com.hatcast.api.event.EventDraftVisibility.Companion.DRAFT_AVAILABILITY_CLOSED_MESSAGE
import com.hatcast.api.event.EventDrawEligibility
import com.hatcast.api.event.EventEntity
import com.hatcast.api.event.EventRepository
import com.hatcast.api.event.SpectacleCategory
import com.hatcast.api.event.isAvailabilityOpen
import com.hatcast.api.organizer.OrganizerAccessService
import com.hatcast.api.participant.EventParticipantExclusionRepository
import com.hatcast.api.participant.EventParticipantEntity
import com.hatcast.api.participant.EventParticipantRepository
import com.hatcast.api.participant.GuestInvitationAccessService
import com.hatcast.api.participant.ParticipantStatus
import com.hatcast.api.participant.SeasonParticipantEntity
import com.hatcast.api.participant.SeasonParticipantRepository
import com.hatcast.api.season.SeasonRepository
import com.hatcast.api.text.sortedByFrenchDisplayName
import com.hatcast.api.troupe.TroupeAccessService
import com.hatcast.api.troupe.TroupeMembershipStatus
import com.hatcast.api.notification.ProxyAvailabilityRecordedEvent
import com.hatcast.api.notification.ProxyNotificationLabels
import com.hatcast.api.user.UserEntity
import com.hatcast.api.user.UserRepository
import org.springframework.context.ApplicationEventPublisher
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.time.Instant
import java.util.UUID

@Service
class AvailabilityService(
    private val objectMapper: ObjectMapper,
    private val availabilityRepository: EventAvailabilityRepository,
    private val eventRepository: EventRepository,
    private val seasonRepository: SeasonRepository,
    private val seasonParticipantRepository: SeasonParticipantRepository,
    private val eventParticipantRepository: EventParticipantRepository,
    private val eventParticipantExclusionRepository: EventParticipantExclusionRepository,
    private val troupeAccess: TroupeAccessService,
    private val organizerAccess: OrganizerAccessService,
    private val userRepository: UserRepository,
    private val selectionHistory: CompositionSelectionHistoryService,
    private val drawChanceSnapshots: CompositionDrawChanceSnapshotService,
    private val compositionRepository: EventCompositionRepository,
    private val compositionSlotRepository: EventCompositionSlotRepository,
    private val roleChanceReconstructionRepository: RoleChanceReconstructionRepository,
    private val roleChanceReconstructionEntryRepository: RoleChanceReconstructionEntryRepository,
    private val roleChanceBaselineRepository: RoleChanceBaselineRepository,
    private val roleChanceBaselineEntryRepository: RoleChanceBaselineEntryRepository,
    private val auditRecorder: AuditEventRecorder,
    private val draftVisibility: EventDraftVisibility,
    private val eventPublisher: ApplicationEventPublisher,
    private val avatarService: AvatarService,
    private val guestInvitationAccess: GuestInvitationAccessService,
    private val drawPolicyResolutionService: DrawPolicyResolutionService,
    private val unfulfilledRoleRequestService: UnfulfilledRoleRequestService,
    private val immediatePredecessorRoleReplayService: ImmediatePredecessorRoleReplayService,
    private val entityManager: jakarta.persistence.EntityManager,
) {
    @Transactional(readOnly = true)
    fun getMyStatus(
        seasonId: UUID,
        eventId: UUID,
        principal: SessionUserPrincipal,
    ): MyAvailabilityResponse {
        val event = loadAuthorizedEvent(seasonId, eventId, principal)
        requireEditableEvent(event)
        return toResponse(findRowForUser(event.id, principal.userId))
    }

    @Transactional(readOnly = true)
    fun eventForPersonalCalendar(seasonId: UUID, eventId: UUID, principal: SessionUserPrincipal): EventEntity {
        val event = loadAuthorizedEvent(seasonId, eventId, principal)
        guestInvitationAccess.requireParticipationAccess(seasonId, principal)
        requireEditableEvent(event)
        if (!event.isAvailabilityOpen() || loadEligibleParticipants(seasonId, eventId, includePresentation = false)
                .none { it.userId == principal.userId }) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN)
        }
        return event
    }

    @Transactional
    fun setMyStatus(
        seasonId: UUID,
        eventId: UUID,
        body: SetMyAvailabilityRequest,
        principal: SessionUserPrincipal,
    ): MyAvailabilityResponse {
        val event = loadAuthorizedEvent(seasonId, eventId, principal)
        guestInvitationAccess.requireParticipationAccess(seasonId, principal)
        if (event.eventNature != "SHOW") entityManager.refresh(event, jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
        requireAvailabilityOpenForWrite(event, seasonId, principal)
        val user =
            userRepository.findById(principal.userId).orElseThrow {
                ResponseStatusException(HttpStatus.UNAUTHORIZED, "Utilisateur inconnu")
            }
        if ((event.participationMode == "AVAILABILITY" || EventDrawEligibility.isRolePoll(event)) &&
            loadEligibleParticipants(seasonId, event.id, distinctUsers = true).none { it.userId == user.id }
        ) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Participant non éligible à cet événement")
        }
        val response = upsertForLinkedUser(
            event = event,
            user = user,
            body = body,
            actorUserId = principal.userId,
            recordedByUserId = null,
        )
        return response.copy(availabilityCounts = simpleAvailabilityCounts(event))
    }

    @Transactional
    fun setParticipantStatus(
        seasonId: UUID,
        eventId: UUID,
        participantId: UUID,
        body: SetMyAvailabilityRequest,
        principal: SessionUserPrincipal,
    ): MyAvailabilityResponse {
        val event = loadAuthorizedEvent(seasonId, eventId, principal)
        if (event.eventNature != "SHOW") entityManager.refresh(event, jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
        requireAvailabilityOpenForWrite(event, seasonId, principal)
        if (!organizerAccess.canManageComposition(eventId, seasonId, principal)) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Droits insuffisants")
        }
        val subject = resolveEligibleSubject(seasonId, event, participantId)
        val response = when (subject) {
            is AvailabilitySubject.LinkedUser ->
                upsertForLinkedUser(
                    event = event,
                    user = subject.user,
                    body = body,
                    actorUserId = principal.userId,
                    recordedByUserId = principal.userId,
                )
            is AvailabilitySubject.SeasonParticipant ->
                upsertForSeasonParticipant(
                    event = event,
                    participant = subject.participant,
                    body = body,
                    actorUserId = principal.userId,
                    recordedByUserId = principal.userId,
                )
            is AvailabilitySubject.EventParticipant ->
                upsertForEventParticipant(
                    event = event,
                    participant = subject.participant,
                    body = body,
                    actorUserId = principal.userId,
                    recordedByUserId = principal.userId,
                )
        }
        return response.copy(availabilityCounts = simpleAvailabilityCounts(event))
    }

    @Transactional(readOnly = true)
    fun myStatusByEventIds(
        eventIds: Collection<UUID>,
        userId: UUID,
    ): Map<UUID, String> {
        if (eventIds.isEmpty()) {
            return emptyMap()
        }
        val rows = availabilityRepository.findByEvent_IdInAndUser_Id(eventIds, userId)
        val byEvent = rows.associate { it.event.id to AvailabilityStatusMapper.toApi(it.status) }
        return eventIds.associateWith { byEvent[it] ?: AvailabilityStatusMapper.UNKNOWN }
    }

    /** Status for a season participant on listed events (Historique participant filter — story 3.6b). */
    @Transactional(readOnly = true)
    fun participantStatusByEventIds(
        seasonId: UUID,
        eventIds: Collection<UUID>,
        seasonParticipantId: UUID,
    ): Map<UUID, String> {
        if (eventIds.isEmpty()) {
            return emptyMap()
        }
        val sp =
            seasonParticipantRepository
                .findById(seasonParticipantId)
                .orElseThrow {
                    ResponseStatusException(HttpStatus.BAD_REQUEST, "Participant inconnu")
                }
        if (sp.season.id != seasonId) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Participant inconnu")
        }
        val linkedUserId = sp.user?.id ?: sp.troupeMembership?.user?.id
        val rows =
            if (linkedUserId != null) {
                availabilityRepository.findByEvent_IdInAndUser_Id(eventIds, linkedUserId)
            } else {
                availabilityRepository.findByEvent_IdInAndSeasonParticipant_Id(
                    eventIds,
                    seasonParticipantId,
                )
            }
        val byEvent = rows.associate { it.event.id to AvailabilityStatusMapper.toApi(it.status) }
        return eventIds.associateWith { byEvent[it] ?: AvailabilityStatusMapper.UNKNOWN }
    }

    @Transactional(readOnly = true)
    fun hasUnknownAvailability(
        seasonId: UUID,
        eventId: UUID,
        principal: SessionUserPrincipal,
    ): Boolean {
        val event = loadAuthorizedEvent(seasonId, eventId, principal)
        requireAvailabilitySummaryReadable(event, seasonId, principal)
        if (event.archived || !event.isAvailabilityOpen()) {
            return false
        }
        val eligible = loadEligibleParticipants(seasonId, event.id)
        if (eligible.isEmpty()) {
            return false
        }
        val availabilityIndex =
            availabilityRepository
                .findByEvent_IdWithAssociations(event.id)
                .toAvailabilityIndex()
        return eligible.any { row ->
            availabilityIndex.forParticipant(row.participantId, row.userId) == null
        }
    }

    @Transactional(readOnly = true)
    fun getSummary(
        seasonId: UUID,
        eventId: UUID,
        principal: SessionUserPrincipal,
        includeChances: Boolean = false,
        formulaId: UUID? = null,
    ): EventAvailabilitySummaryResponse {
        val event = eventRepository.findByIdAndSeason_IdWithSeason(eventId, seasonId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Événement inconnu")
        val roster = seasonParticipantRepository.findSummaryRoster(seasonId, event.id)
        val seasonRows = roster.map { it.participant }.filter { it.status == ParticipantStatus.ACTIVE }
        guestInvitationAccess.requireMemberOrInvitedGuest(event.season, eventId, principal, seasonRows)
        requireAvailabilitySummaryReadable(event, seasonId, principal)
        val drawAllowed = EventDrawEligibility.allowsDraw(event)
        val canManageComposition by lazy { organizerAccess.canManageComposition(event.id, event.season, principal) }
        val effectiveIncludeChances =
            includeChances && drawAllowed &&
                DisposExplainabilityAccess.canShowExplainability(event, canManageComposition)
        // A regular summary without chances needs neither the composition nor its management rights.
        val composition = if (effectiveIncludeChances || !drawAllowed) {
            compositionRepository.findById(event.id).orElse(null)
        } else null
        val visiblePublishedSelection = CompositionVisibilityRules.hasPublishedSelection(composition) &&
            CompositionVisibilityRules.canViewSlotAssignments(composition, canManageComposition)
        val visiblePublishedBaseline = effectiveIncludeChances && visiblePublishedSelection
        val operationalPipeline =
            if (effectiveIncludeChances && !visiblePublishedBaseline) {
                resolveOperationalDrawPipeline(event, formulaId)
            } else {
                null
            }
        val hasActiveSeasonRow = seasonRows.any { row ->
            row.user?.id == principal.userId ||
                (row.troupeMembership?.status == TroupeMembershipStatus.ACTIVE && row.troupeMembership?.user?.id == principal.userId)
        }
        val eligible = loadEligibleParticipants(
            seasonId, event.id, seasonRows,
            distinctUsers = event.participationMode == "AVAILABILITY" || EventDrawEligibility.isRolePoll(event),
            roster = SimpleRosterData(
                excluded = roster.filter { it.excluded }.map { it.participant.id }.toSet(),
                removedUsers = roster.mapNotNull { it.participant.takeIf { row -> row.status == ParticipantStatus.REMOVED }?.user?.id }.toSet(),
                eventRows = eventParticipantRepository.findActiveForEventWithAssociations(event.id, ParticipantStatus.ACTIVE),
            ),
        )
        val availabilityIndex =
            availabilityRepository
                .findByEvent_IdWithAssociations(event.id)
                .toAvailabilityIndex()
        val compositionEligible =
            if (effectiveIncludeChances && !visiblePublishedBaseline) {
                CompositionParticipantPool.loadEligibleParticipants(
                    seasonId,
                    event.id,
                    seasonParticipantRepository,
                    eventParticipantRepository,
                    eventParticipantExclusionRepository,
                )
            } else {
                emptyList()
            }
        val categorySlug = SpectacleCategory.slug(event)

        val participants =
            eligible.map { row ->
                val availability = availabilityIndex.forParticipant(row.participantId, row.userId)
                val apiStatus =
                    availability?.let { AvailabilityStatusMapper.toApi(it.status) }
                        ?: AvailabilityStatusMapper.UNKNOWN
                val roleKeys =
                    if (availability?.status == StoredAvailabilityStatus.AVAILABLE) {
                        availability.roleKeys
                    } else {
                        emptyList()
                    }
                SummaryParticipantDto(
                    participantId = row.participantId,
                    userId = row.userId,
                    displayName = row.displayName,
                    avatarUrl = row.avatarUrl,
                    gender = row.gender,
                    status = apiStatus,
                    roleKeys = roleKeys,
                    comment = availability?.comment?.takeIf { it.isNotBlank() },
                )
            }

        val publishedAssignments =
            if (visiblePublishedBaseline || (!drawAllowed && visiblePublishedSelection)) {
                compositionSlotRepository.findByEventId(event.id)
                    .filter { it.isRequiredBy(event) }
                    .mapNotNull { slot -> slot.assignedParticipantId()?.let { (slot.roleKey to it) to slot } }
                    .toMap()
            } else {
                emptyMap()
            }
        val baselineByRole = if (visiblePublishedBaseline) roleChanceBaselineRepository.findByIdEventId(event.id).associateBy { it.id.roleKey } else emptyMap()
        val baselineByRoleAndParticipant = if (visiblePublishedBaseline) roleChanceBaselineEntryRepository.findByIdEventId(event.id).associateBy { it.id.roleKey to it.id.participantId } else emptyMap()
        // A successful observed capture always wins; a null marker is not a capture.
        val reconstructions = if (visiblePublishedBaseline) roleChanceReconstructionRepository.findByIdEventId(event.id)
            .filter { it.supersededAt == null && baselineByRole[it.id.roleKey]?.capturedAt == null }.associateBy { it.id.roleKey } else emptyMap()
        val reconstructionEntries = if (visiblePublishedBaseline) roleChanceReconstructionEntryRepository.findByIdEventId(event.id)
            .filter { it.id.roleKey in reconstructions }.associateBy { it.id.roleKey to it.id.participantId } else emptyMap()
        val displayedHistoricalIds = publishedAssignments.keys.map { it.second }.toSet() + baselineByRoleAndParticipant.keys.map { it.second } + reconstructionEntries.keys.map { it.second }
        val missingAssigneeIds = displayedHistoricalIds - participants.map { it.participantId }.toSet()
        val missingSeasonRows = if (missingAssigneeIds.isEmpty()) emptyList() else
            seasonParticipantRepository.findAllByIdWithUserAssociations(missingAssigneeIds)
                .filter { it.season.id == seasonId }.map { toEligibleRow(it) }
        val missingEventIds = missingAssigneeIds - missingSeasonRows.map { it.participantId }.toSet()
        val missingEventRows = if (missingEventIds.isEmpty()) emptyList() else
            eventParticipantRepository.findAllByIdWithUser(missingEventIds)
                .filter { it.event.id == event.id }.map { toEligibleRow(it) }
        val extraAssignedParticipants = (missingSeasonRows + missingEventRows).map { row ->
            SummaryParticipantDto(participantId = row.participantId, displayName = row.displayName,
                avatarUrl = row.avatarUrl, gender = row.gender, status = AvailabilityStatusMapper.UNKNOWN)
        }
        val requiredRoles = AvailabilityRoleRules.rolesRequiredForEvent(event.roleSlots)
        val historyMode = SelectionHistoryMode.OPERATIONAL
        val snapshotByRoleAndParticipant =
            if (effectiveIncludeChances && historyMode == SelectionHistoryMode.RETROSPECTIVE) {
                drawChanceSnapshots
                    .findByEventId(event.id)
                    .associateBy { it.id.roleKey to it.id.participantId }
            } else {
                emptyMap()
            }
        val hasSnapshots = snapshotByRoleAndParticipant.isNotEmpty()
        // Retrospective fallback: candidates without a snapshot row are recalculated live.
        val historyCounts =
            if (effectiveIncludeChances && !visiblePublishedBaseline) {
                selectionHistory.pastSelectionCountByParticipantAndRole(event, historyMode)
            } else {
                emptyMap()
            }
        val roles =
            requiredRoles.map { roleKey ->
                val requiredCount = event.roleSlots[roleKey] ?: 0
                val roleCandidates =
                    participants.filter { participant ->
                        AvailabilityRoleRules.isCandidateForRole(
                            participant.status,
                            participant.roleKeys,
                            roleKey,
                        )
                    }
                // A visible assignee can have changed availability after selection. Keep the
                // scoring pool intact while still presenting their recorded assignment.
                val displayCandidates = roleCandidates + (participants + extraAssignedParticipants).filter { participant ->
                    participant !in roleCandidates && (publishedAssignments.containsKey(roleKey to participant.participantId) || baselineByRoleAndParticipant.containsKey(roleKey to participant.participantId) || reconstructionEntries.containsKey(roleKey to participant.participantId))
                }
                var roleUsedEstimatedFallback = false
                val candidates =
                    if (effectiveIncludeChances) {
                        // Per (roleKey, participant): prefer the draw snapshot, fall back to a
                        // retrospective recalc for candidates that have no snapshot row.
                        val roleHasMissingSnapshot =
                            historyMode == SelectionHistoryMode.RETROSPECTIVE &&
                                hasSnapshots &&
                                roleCandidates.any {
                                    snapshotByRoleAndParticipant[roleKey to it.participantId] == null
                                }
                        val needsScoring =
                            !visiblePublishedBaseline && (historyMode == SelectionHistoryMode.OPERATIONAL ||
                                !hasSnapshots || roleHasMissingSnapshot)
                        val scoredByParticipant =
                            if (needsScoring) {
                                val pastByParticipant =
                                    selectionHistory.pastSelectionCountByParticipant(historyCounts, roleKey)
                                val pipeline = checkNotNull(operationalPipeline)
                                val rolePool =
                                    CompositionParticipantPool.buildRolePool(
                                        eligible = compositionEligible,
                                        availabilityIndex = availabilityIndex,
                                        roleKey = roleKey,
                                        excluded = emptySet(),
                                    )
                                val replayInputs =
                                    DrawImmediateReplaySupport.replayInputsForRolePool(
                                        pipeline = pipeline,
                                        event = event,
                                        roleKey = roleKey,
                                        pool = rolePool,
                                        replayService = immediatePredecessorRoleReplayService,
                                    )
                                val unfulfilledCounts =
                                    DrawRoleRequestSupport.unfulfilledCountsForRolePool(
                                        pipeline = pipeline,
                                        event = event,
                                        roleKey = roleKey,
                                        pool = rolePool,
                                        roleRequestService = unfulfilledRoleRequestService,
                                    )
                                AvailabilityChanceCalculator
                                    .scoreCandidates(
                                        roleCandidates.map {
                                            AvailabilityChanceCalculator.Candidate(
                                                participantId = it.participantId,
                                                displayName = it.displayName,
                                                avatarUrl = it.avatarUrl,
                                            )
                                        },
                                        requiredCount,
                                        pastByParticipant,
                                        roleKey = roleKey,
                                        pipeline = pipeline,
                                        categorySlug = categorySlug,
                                        playedSameRoleOnImmediatePredecessorByParticipant = replayInputs.byParticipant,
                                        immediatePredecessorTitle = replayInputs.predecessorTitle,
                                        immediatePredecessorStartsAt = replayInputs.predecessorStartsAt,
                                        unfulfilledRoleRequestCountByParticipant = unfulfilledCounts,
                                    ).associateBy { it.participantId }
                            } else {
                                emptyMap()
                            }
                        displayCandidates.map { row ->
                            val snapshot = snapshotByRoleAndParticipant[roleKey to row.participantId]
                            val assignment = publishedAssignments[roleKey to row.participantId]
                            val chancePercent =
                                if (visiblePublishedBaseline) {
                                    val captured = if (roleKey in reconstructions) reconstructionEntries[roleKey to row.participantId]?.chancePercent
                                    else baselineByRoleAndParticipant[roleKey to row.participantId]?.chancePercent
                                    assignment?.selectionChancePercent ?: captured
                                } else if (snapshot != null) {
                                    snapshot.chancePercent
                                } else {
                                    if (historyMode == SelectionHistoryMode.RETROSPECTIVE && hasSnapshots) {
                                        roleUsedEstimatedFallback = true
                                    }
                                    scoredByParticipant[row.participantId]?.chancePercent
                                }
                            SummaryRoleCandidateDto(
                                participantId = row.participantId,
                                displayName = row.displayName,
                                avatarUrl = row.avatarUrl,
                                gender = row.gender,
                                chancePercent = chancePercent,
                                isCandidate = row in roleCandidates,
                                publishedAssignment = assignment != null,
                                participationStatus = assignment?.participationStatus?.name?.lowercase(),
                                selectionChanceAt = assignment?.selectionChanceAt,
                            )
                        }
                    } else {
                        displayCandidates.map { row ->
                            SummaryRoleCandidateDto(
                                participantId = row.participantId,
                                displayName = row.displayName,
                                avatarUrl = row.avatarUrl,
                                gender = row.gender,
                                chancePercent = null,
                                isCandidate = row in roleCandidates,
                                publishedAssignment = publishedAssignments.containsKey(roleKey to row.participantId),
                                participationStatus = publishedAssignments[roleKey to row.participantId]?.participationStatus?.name?.lowercase(),
                            )
                        }
                    }
                SummaryRoleDto(
                    roleKey = roleKey,
                    requiredCount = requiredCount,
                    candidates = candidates,
                    capacity = event.roleCapacities[roleKey]?.takeIf { it > 0 && EventDrawEligibility.isRolePoll(event) },
                    hasPartialEstimatedChances = roleUsedEstimatedFallback,
                    chanceSnapshotAt = reconstructions[roleKey]?.let { reconstruction ->
                        val partial = runCatching { objectMapper.readTree(reconstruction.evidence).path("partial").asBoolean(false) }.getOrDefault(false)
                        reconstruction.estimatedAt.takeUnless { partial }
                    } ?: baselineByRole[roleKey]?.capturedAt,
                    chanceProvenance = if (roleKey in reconstructions) "reconstructed" else if (baselineByRole[roleKey]?.capturedAt != null) "observed" else null,
                )
            }
        val chanceSource =
            if (!effectiveIncludeChances) {
                null
            } else if (visiblePublishedBaseline) {
                "baseline"
            } else if (historyMode == SelectionHistoryMode.OPERATIONAL) {
                "live"
            } else if (hasSnapshots) {
                "snapshot"
            } else {
                "estimated"
            }

        return EventAvailabilitySummaryResponse(
            participationReadOnly = !hasActiveSeasonRow && guestInvitationAccess.isEventOnlyReader(seasonId, principal),
            eventId = event.id,
            roleSlots = event.roleSlots,
            participants = participants,
            roles = roles,
            chanceSource = chanceSource,
            roleCatalog = event.season.troupe.roleCatalog.forEvent(event.id).definitions,
        )
    }

    private sealed class AvailabilitySubject {
        data class LinkedUser(val user: UserEntity) : AvailabilitySubject()

        data class SeasonParticipant(val participant: SeasonParticipantEntity) : AvailabilitySubject()

        data class EventParticipant(val participant: EventParticipantEntity) : AvailabilitySubject()
    }

    private data class AvailabilityIndex(
        private val byUserId: Map<UUID, EventAvailabilityEntity>,
        private val bySeasonParticipantId: Map<UUID, EventAvailabilityEntity>,
        private val byEventParticipantId: Map<UUID, EventAvailabilityEntity>,
    ) {
        fun forParticipant(
            participantId: UUID,
            userId: UUID?,
        ): EventAvailabilityEntity? =
            when {
                userId != null -> byUserId[userId]
                else ->
                    bySeasonParticipantId[participantId]
                        ?: byEventParticipantId[participantId]
            }
    }

    private fun buildAvailabilityIndex(eventId: UUID): AvailabilityIndex {
        val rows = availabilityRepository.findByEvent_IdWithAssociations(eventId)
        return AvailabilityIndex(
            byUserId = rows.mapNotNull { row -> row.user?.id?.let { it to row } }.toMap(),
            bySeasonParticipantId =
                rows.mapNotNull { row ->
                    row.seasonParticipant?.id?.let { it to row }
                }.toMap(),
            byEventParticipantId =
                rows.mapNotNull { row ->
                    row.eventParticipant?.id?.let { it to row }
                }.toMap(),
        )
    }

    private fun resolveEligibleSubject(
        seasonId: UUID,
        event: EventEntity,
        participantId: UUID,
    ): AvailabilitySubject {
        val eligible = loadEligibleParticipants(seasonId, event.id)
        val row =
            eligible.find { it.participantId == participantId }
                ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Participant inconnu")

        seasonParticipantRepository.findById(participantId).orElse(null)?.let { sp ->
            if (sp.season.id != seasonId || sp.status != ParticipantStatus.ACTIVE) {
                throw ResponseStatusException(HttpStatus.NOT_FOUND, "Participant inconnu")
            }
            sp.user?.let { return AvailabilitySubject.LinkedUser(it) }
            sp.troupeMembership?.user?.let { return AvailabilitySubject.LinkedUser(it) }
            return AvailabilitySubject.SeasonParticipant(sp)
        }

        eventParticipantRepository.findById(participantId).orElse(null)?.let { ep ->
            if (ep.event.id != event.id || ep.status != ParticipantStatus.ACTIVE) {
                throw ResponseStatusException(HttpStatus.NOT_FOUND, "Participant inconnu")
            }
            return if (ep.user != null) {
                AvailabilitySubject.LinkedUser(ep.user!!)
            } else {
                AvailabilitySubject.EventParticipant(ep)
            }
        }

        throw ResponseStatusException(HttpStatus.NOT_FOUND, "Participant inconnu")
    }

    private fun upsertForLinkedUser(
        event: EventEntity,
        user: UserEntity,
        body: SetMyAvailabilityRequest,
        actorUserId: UUID,
        recordedByUserId: UUID?,
    ): MyAvailabilityResponse {
        val stored = parseStoredStatus(body)
        validateComment(body.comment)
        val normalizedComment = normalizeComment(body.comment)
        val existing = findRowForUser(event.id, user.id)
        requireRoleCatalogAware(event, body, existing)
        if (stored == null) {
            if (existing != null) {
                val beforeSnapshot = AuditSnapshots.availability(existing)
                recordAvailabilityAudit(
                    event = event,
                    actorUserId = actorUserId,
                    subjectUserId = user.id,
                    before = beforeSnapshot,
                    after = null,
                    actionType = AuditActionType.AVAILABILITY_DELETED,
                )
                availabilityRepository.delete(existing)
                publishProxyAvailabilityIfEligible(
                    event = event,
                    user = user,
                    actorUserId = actorUserId,
                    recordedByUserId = recordedByUserId,
                    beforeSnapshot = beforeSnapshot,
                    afterSnapshot = null,
                )
            }
            return MyAvailabilityResponse(status = AvailabilityStatusMapper.UNKNOWN, roleKeys = emptyList())
        }
        val roleKeys = roleKeysForWrite(event, stored, body)
        val now = Instant.now()
        val beforeSnapshot = AuditSnapshots.availability(existing)
        val saved =
            if (existing != null) {
                existing.status = stored
                existing.roleKeys = roleKeys
                existing.comment = normalizedComment
                existing.updatedAt = now
                if (recordedByUserId != null) {
                    existing.recordedByUserId = recordedByUserId
                }
                availabilityRepository.save(existing)
            } else {
                availabilityRepository.save(
                    EventAvailabilityEntity(
                        event = event,
                        user = user,
                        status = stored,
                        roleKeys = roleKeys,
                        recordedByUserId = recordedByUserId,
                        now = now,
                    ).also { it.comment = normalizedComment },
                )
            }
        val afterSnapshot = AuditSnapshots.availability(saved)
        if (existing == null || beforeSnapshot != afterSnapshot) {
            recordAvailabilityAudit(
                event = event,
                actorUserId = actorUserId,
                subjectUserId = user.id,
                before = beforeSnapshot,
                after = afterSnapshot,
                actionType =
                    if (existing == null) {
                        AuditActionType.AVAILABILITY_CREATED
                    } else {
                        AuditActionType.AVAILABILITY_UPDATED
                    },
            )
            publishProxyAvailabilityIfEligible(
                event = event,
                user = user,
                actorUserId = actorUserId,
                recordedByUserId = recordedByUserId,
                beforeSnapshot = beforeSnapshot,
                afterSnapshot = afterSnapshot,
            )
        }
        return toResponse(saved)
    }

    private fun publishProxyAvailabilityIfEligible(
        event: EventEntity,
        user: UserEntity,
        actorUserId: UUID,
        recordedByUserId: UUID?,
        beforeSnapshot: Map<String, Any?>?,
        afterSnapshot: Map<String, Any?>?,
    ) {
        if (recordedByUserId == null || actorUserId == user.id) {
            return
        }
        val change = ProxyNotificationLabels.buildAvailabilityChangeFromAudit(beforeSnapshot, afterSnapshot, event.season.troupe.roleCatalog)
        if (ProxyNotificationLabels.shouldDeferProxyAvailabilityNotification(change)) {
            return
        }
        eventPublisher.publishEvent(
            ProxyAvailabilityRecordedEvent(
                eventId = event.id,
                seasonId = event.season.id,
                troupeId = event.season.troupe.id,
                actorUserId = actorUserId,
                subjectUserId = user.id,
                change = change,
            ),
        )
    }

    private fun upsertForSeasonParticipant(
        event: EventEntity,
        participant: SeasonParticipantEntity,
        body: SetMyAvailabilityRequest,
        actorUserId: UUID,
        recordedByUserId: UUID,
    ): MyAvailabilityResponse = upsertForParticipantScopedRow(
        event = event,
        existing = availabilityRepository.findByEvent_IdAndSeasonParticipant_Id(event.id, participant.id),
        body = body,
        stored = parseStoredStatus(body),
        roleKeys = { stored -> roleKeysForWrite(event, stored, body) },
        create = { stored, roleKeys, now ->
            EventAvailabilityEntity(
                event = event,
                seasonParticipant = participant,
                status = stored,
                roleKeys = roleKeys,
                recordedByUserId = recordedByUserId,
                now = now,
            )
        },
        actorUserId = actorUserId,
        subjectSeasonParticipantId = participant.id,
        displayName = participant.displayName,
        recordedByUserId = recordedByUserId,
    )

    private fun upsertForEventParticipant(
        event: EventEntity,
        participant: EventParticipantEntity,
        body: SetMyAvailabilityRequest,
        actorUserId: UUID,
        recordedByUserId: UUID,
    ): MyAvailabilityResponse = upsertForParticipantScopedRow(
        event = event,
        existing = availabilityRepository.findByEvent_IdAndEventParticipant_Id(event.id, participant.id),
        body = body,
        stored = parseStoredStatus(body),
        roleKeys = { stored -> roleKeysForWrite(event, stored, body) },
        create = { stored, roleKeys, now ->
            EventAvailabilityEntity(
                event = event,
                eventParticipant = participant,
                status = stored,
                roleKeys = roleKeys,
                recordedByUserId = recordedByUserId,
                now = now,
            )
        },
        actorUserId = actorUserId,
        subjectEventParticipantId = participant.id,
        displayName = participant.displayName,
        recordedByUserId = recordedByUserId,
    )

    private fun upsertForParticipantScopedRow(
        event: EventEntity,
        existing: EventAvailabilityEntity?,
        body: SetMyAvailabilityRequest,
        stored: StoredAvailabilityStatus?,
        roleKeys: (StoredAvailabilityStatus) -> List<String>,
        create: (StoredAvailabilityStatus, List<String>, Instant) -> EventAvailabilityEntity,
        actorUserId: UUID,
        subjectSeasonParticipantId: UUID? = null,
        subjectEventParticipantId: UUID? = null,
        displayName: String? = null,
        recordedByUserId: UUID,
    ): MyAvailabilityResponse {
        requireRoleCatalogAware(event, body, existing)
        validateComment(body.comment)
        val normalizedComment = normalizeComment(body.comment)
        if (stored == null) {
            if (existing != null) {
                recordAvailabilityAudit(
                    event = event,
                    actorUserId = actorUserId,
                    subjectSeasonParticipantId = subjectSeasonParticipantId,
                    subjectEventParticipantId = subjectEventParticipantId,
                    displayName = displayName,
                    before = AuditSnapshots.availability(existing),
                    after = null,
                    actionType = AuditActionType.AVAILABILITY_DELETED,
                )
                availabilityRepository.delete(existing)
            }
            return MyAvailabilityResponse(status = AvailabilityStatusMapper.UNKNOWN, roleKeys = emptyList())
        }
        val keys = roleKeys(stored)
        val now = Instant.now()
        val beforeSnapshot = AuditSnapshots.availability(existing)
        val saved =
            if (existing != null) {
                existing.status = stored
                existing.roleKeys = keys
                existing.comment = normalizedComment
                existing.updatedAt = now
                existing.recordedByUserId = recordedByUserId
                availabilityRepository.save(existing)
            } else {
                availabilityRepository.save(create(stored, keys, now).also { it.comment = normalizedComment })
            }
        val afterSnapshot = AuditSnapshots.availability(saved)
        if (existing == null || beforeSnapshot != afterSnapshot) {
            recordAvailabilityAudit(
                event = event,
                actorUserId = actorUserId,
                subjectSeasonParticipantId = subjectSeasonParticipantId,
                subjectEventParticipantId = subjectEventParticipantId,
                displayName = displayName,
                before = beforeSnapshot,
                after = afterSnapshot,
                actionType =
                    if (existing == null) {
                        AuditActionType.AVAILABILITY_CREATED
                    } else {
                        AuditActionType.AVAILABILITY_UPDATED
                    },
            )
        }
        return toResponse(saved)
    }

    private fun recordAvailabilityAudit(
        event: EventEntity,
        actorUserId: UUID,
        subjectUserId: UUID? = null,
        subjectSeasonParticipantId: UUID? = null,
        subjectEventParticipantId: UUID? = null,
        displayName: String? = null,
        before: Map<String, Any?>?,
        after: Map<String, Any?>?,
        actionType: AuditActionType,
    ) {
        auditRecorder.record(
            AuditRecordRequest(
                actionType = actionType,
                actorUserId = actorUserId,
                subjectUserId = subjectUserId,
                subjectSeasonParticipantId = subjectSeasonParticipantId,
                subjectEventParticipantId = subjectEventParticipantId,
                troupeId = event.season.troupe.id,
                seasonId = event.season.id,
                eventId = event.id,
                before = before,
                after = after,
                metadata = displayName?.let { AuditSnapshots.participantMetadata(it) },
            ),
        )
    }

    private fun validateComment(comment: String?) {
        if (comment != null && comment.length > MAX_AVAILABILITY_COMMENT_LENGTH) {
            throw ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Le commentaire ne peut pas dépasser $MAX_AVAILABILITY_COMMENT_LENGTH caractères",
            )
        }
    }

    private fun normalizeComment(comment: String?): String? = comment?.trim()?.takeIf { it.isNotEmpty() }

    private fun parseStoredStatus(body: SetMyAvailabilityRequest): StoredAvailabilityStatus? {
        val apiStatus =
            try {
                AvailabilityStatusMapper.parseApi(body.status)
            } catch (_: IllegalArgumentException) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "status invalide")
            }
        return AvailabilityStatusMapper.toStored(apiStatus)
    }

    private fun requireRoleCatalogAware(event: EventEntity, body: SetMyAvailabilityRequest, existing: EventAvailabilityEntity?) {
        val customOffered = event.roleSlots.any { (key, count) -> count > 0 && com.hatcast.api.event.RoleKeys.isCustom(key) }
        val customResponse = existing?.roleKeys.orEmpty().any(com.hatcast.api.event.RoleKeys::isCustom)
        if (!body.roleCatalogAware && (customOffered || customResponse)) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Actualise HatCast avant de modifier cette disponibilité.")
        }
    }

    /** Mode changes use the same event lock as responses, including proxy responses. */
    fun hasRecordedResponses(event: EventEntity): Boolean =
        availabilityRepository.findByEvent_Id(event.id).isNotEmpty()

    /** EventService holds the same event lock as wish responses. Preserve every existing requested choice. */
    fun requireNoWishVotesRemoved(event: EventEntity, nextSlots: Map<String, Int>) {
        val removed = event.roleSlots.filter { (key, count) -> count > 0 && (nextSlots[key] ?: 0) <= 0 }.keys
        if (removed.isEmpty()) return
        if (availabilityRepository.findByEvent_Id(event.id).any { row ->
                row.status == StoredAvailabilityStatus.AVAILABLE && row.roleKeys.any { it in removed }
            }) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Un souhait a déjà reçu des réponses et ne peut pas être retiré.")
        }
    }

    private fun roleKeysForWrite(
        event: EventEntity,
        stored: StoredAvailabilityStatus,
        body: SetMyAvailabilityRequest,
    ): List<String> {
        if (stored != StoredAvailabilityStatus.AVAILABLE) return emptyList()
        val roles = AvailabilityRoleRules.normalizeRoleKeys(
            event.roleSlots,
            body.roleKeys,
            mandatoryVolunteer = !EventDrawEligibility.isRolePoll(event),
        )
        if (roles.isEmpty() && AvailabilityRoleRules.rolesRequiredForEvent(event.roleSlots).isNotEmpty()) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Choisis au moins un rôle pour cet événement.")
        }
        roles.forEach { event.season.troupe.roleCatalog.requireRole(it) }
        return roles
    }

    private data class EligibleParticipantRow(
        val participantId: UUID,
        val userId: UUID?,
        val displayName: String,
        val avatarUrl: String?,
        val gender: String,
    )

    /** Same eligible roster and response lookup as the availability detail, in batches for list views. */
    @Transactional(readOnly = true)
    fun simpleAvailabilityCounts(event: EventEntity): com.hatcast.api.event.dto.AvailabilityCountsDto? =
        simpleAvailabilityCountsByEvent(listOf(event))[event.id]

    @Transactional(readOnly = true)
    fun simpleAvailabilityCountsByEvent(events: Collection<EventEntity>): Map<UUID, com.hatcast.api.event.dto.AvailabilityCountsDto> {
        val openEvents = events.filter { (it.participationMode == "AVAILABILITY" || EventDrawEligibility.isRolePoll(it)) && it.isAvailabilityOpen() }
        if (openEvents.isEmpty()) return emptyMap()
        val eventIds = openEvents.map { it.id }
        val seasonIds = openEvents.map { it.season.id }.distinct()
        val seasonRows = seasonIds.associateWith {
            seasonParticipantRepository.findActiveForSeasonWithAssociations(it, ParticipantStatus.ACTIVE)
        }
        val removedUsers = seasonIds.associateWith {
            seasonParticipantRepository.findRemovedUserIdsForSeason(it).toSet()
        }
        val exclusions = eventParticipantExclusionRepository.findByIdEventIdIn(eventIds).groupBy { it.id.eventId }
        val eventRows = eventParticipantRepository.findActiveForEventsWithAssociations(eventIds, ParticipantStatus.ACTIVE).groupBy { it.event.id }
        val responses = availabilityRepository.findByEvent_IdIn(eventIds).groupBy { it.event.id }
        return openEvents.associate { event ->
            val index = responses[event.id].orEmpty().toAvailabilityIndex()
            val eligible = loadEligibleParticipants(
                event.season.id, event.id, seasonRows.getValue(event.season.id), distinctUsers = true,
                roster = SimpleRosterData(exclusions[event.id].orEmpty().map { it.id.seasonParticipantId }.toSet(),
                    removedUsers.getValue(event.season.id), eventRows[event.id].orEmpty()), includePresentation = false,
            )
            val statuses = eligible.map { row ->
                index.forParticipant(row.participantId, row.userId)?.let { AvailabilityStatusMapper.toApi(it.status) }
                    ?: AvailabilityStatusMapper.UNKNOWN
            }
            event.id to com.hatcast.api.event.dto.AvailabilityCountsDto(
                available = statuses.count { it == AvailabilityStatusMapper.AVAILABLE },
                unavailable = statuses.count { it == AvailabilityStatusMapper.UNAVAILABLE },
                unknown = statuses.count { it == AvailabilityStatusMapper.UNKNOWN },
            )
        }
    }

    private data class SimpleRosterData(
        val excluded: Set<UUID>,
        val removedUsers: Set<UUID>,
        val eventRows: List<EventParticipantEntity>,
    )

    private fun loadEligibleParticipants(
        seasonId: UUID,
        eventId: UUID,
        activeSeasonRows: List<SeasonParticipantEntity>? = null,
        distinctUsers: Boolean = false,
        roster: SimpleRosterData? = null,
        includePresentation: Boolean = true,
    ): List<EligibleParticipantRow> {
        val seasonRows =
            (activeSeasonRows ?: seasonParticipantRepository
                .findActiveForSeasonWithAssociations(seasonId, ParticipantStatus.ACTIVE))
                .filter { row ->
                    row.troupeMembership == null ||
                        row.troupeMembership?.status == TroupeMembershipStatus.ACTIVE
                }
        val excluded = roster?.excluded ?:
            eventParticipantExclusionRepository
                .findByIdEventId(eventId)
                .map { it.id.seasonParticipantId }
                .toSet()
        val removedSeasonUserIds = roster?.removedUsers ?: seasonParticipantRepository.findRemovedUserIdsForSeason(seasonId).toSet()
        val byId = linkedMapOf<UUID, EligibleParticipantRow>()
        val seenUserIds = mutableSetOf<UUID>()
        val includedSeasonIds = mutableSetOf<UUID>()

        for (row in seasonRows) {
            if (row.id in excluded) {
                continue
            }
            includedSeasonIds.add(row.id)
            val user = row.user ?: row.troupeMembership?.user
            if (distinctUsers && user != null && user.id in seenUserIds) continue
            byId[row.id] = toEligibleRow(row, includePresentation)
            user?.id?.let { seenUserIds.add(it) }
        }

        val eventRows = roster?.eventRows ?:
            eventParticipantRepository.findActiveForEventWithAssociations(
                eventId,
                ParticipantStatus.ACTIVE,
            )
        for (row in eventRows) {
            val linkedSeasonId = row.seasonParticipant?.id
            // Skip only when the season row is already in the pool (not when excluded from this event).
            if (linkedSeasonId != null && linkedSeasonId in includedSeasonIds) {
                continue
            }
            if (row.seasonParticipant?.status == ParticipantStatus.REMOVED) {
                continue
            }
            val userId = row.user?.id
            if (userId != null && userId in seenUserIds) {
                continue
            }
            if (userId != null && userId in removedSeasonUserIds) {
                continue
            }
            byId[row.id] = toEligibleRow(row, includePresentation)
            userId?.let { seenUserIds.add(it) }
        }

        return if (includePresentation) byId.values.sortedByFrenchDisplayName { it.displayName } else byId.values.toList()
    }

    private fun toEligibleRow(row: SeasonParticipantEntity, includePresentation: Boolean = true): EligibleParticipantRow {
        val user = row.user ?: row.troupeMembership?.user
        val avatarUrl = if (includePresentation) ParticipantRowPresentation.avatarUrl(avatarService, user) else null
        return EligibleParticipantRow(
            participantId = row.id,
            userId = user?.id,
            displayName = row.displayName,
            avatarUrl = avatarUrl,
            gender = if (includePresentation) ParticipantRowPresentation.effectiveGenderWire(row) else "non_specified",
        )
    }

    private fun toEligibleRow(row: EventParticipantEntity, includePresentation: Boolean = true): EligibleParticipantRow {
        val user = row.user
        val avatarUrl = if (includePresentation) ParticipantRowPresentation.avatarUrl(avatarService, user) else null
        return EligibleParticipantRow(
            participantId = row.id,
            userId = user?.id,
            displayName = row.displayName,
            avatarUrl = avatarUrl,
            gender = if (includePresentation) ParticipantRowPresentation.effectiveGenderWire(row) else "non_specified",
        )
    }

    private fun loadAuthorizedEvent(
        seasonId: UUID,
        eventId: UUID,
        principal: SessionUserPrincipal,
    ): EventEntity {
        val event =
            eventRepository.findByIdAndSeason_IdWithSeason(eventId, seasonId)
                ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Événement inconnu")
        guestInvitationAccess.requireMemberOrInvitedGuest(event.season, eventId, principal)
        return event
    }

    private fun requireEditableEvent(event: EventEntity) {
        if (event.archived) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Événement archivé")
        }
    }

    private fun requireAvailabilityOpenForWrite(
        event: EventEntity,
        seasonId: UUID,
        principal: SessionUserPrincipal,
    ) {
        requireEditableEvent(event)
        if (event.participationMode == "INFORMATION") {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Cette annonce n’attend aucune réponse.")
        }
        if (event.participationMode != "AVAILABILITY" && event.templateType != "survey" && AvailabilityRoleRules.rolesRequiredForEvent(event.roleSlots).isEmpty()) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Aucun rôle n’est recherché pour ce spectacle.")
        }
        if (event.isAvailabilityOpen()) {
            return
        }
        if (draftVisibility.canViewDraftEvent(event.id, seasonId, principal)) {
            // Story 3.21 AC7: only non-organizer members are blocked on draft writes.
            return
        }
        throw ResponseStatusException(
            HttpStatus.FORBIDDEN,
            DRAFT_AVAILABILITY_CLOSED_MESSAGE,
        )
    }

    private fun resolveOperationalDrawPipeline(
        event: EventEntity,
        formulaId: UUID?,
    ): DrawWeightPipeline =
        drawPolicyResolutionService
            .resolveForEvent(
                event = event,
                requestedFormulaId = formulaId,
                validateForDraw = false,
            ).pipeline

    private fun requireAvailabilitySummaryReadable(
        event: EventEntity,
        seasonId: UUID,
        principal: SessionUserPrincipal,
    ) {
        if (draftVisibility.isDraft(event) &&
            !draftVisibility.canViewDraftEvent(event.id, seasonId, principal)
        ) {
            throw ResponseStatusException(
                HttpStatus.FORBIDDEN,
                DRAFT_AVAILABILITY_CLOSED_MESSAGE,
            )
        }
    }

    private fun findRowForUser(
        eventId: UUID,
        userId: UUID,
    ): EventAvailabilityEntity? = availabilityRepository.findByEvent_IdAndUser_Id(eventId, userId)

    private fun toResponse(row: EventAvailabilityEntity?): MyAvailabilityResponse =
        if (row == null) {
            MyAvailabilityResponse(status = AvailabilityStatusMapper.UNKNOWN)
        } else {
            MyAvailabilityResponse(
                status = AvailabilityStatusMapper.toApi(row.status),
                updatedAt = row.updatedAt,
                roleKeys = if (row.status == StoredAvailabilityStatus.AVAILABLE) row.roleKeys else emptyList(),
                comment = row.comment?.takeIf { it.isNotBlank() },
            )
        }

    companion object {
        private const val MAX_AVAILABILITY_COMMENT_LENGTH = 500
    }
}
