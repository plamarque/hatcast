package com.hatcast.api.composition

import com.hatcast.api.audit.AuditActionType
import com.hatcast.api.audit.AuditEventRecorder
import com.hatcast.api.audit.AuditEventRepository
import com.hatcast.api.audit.AuditRecordRequest
import com.hatcast.api.audit.AuditSnapshots
import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.availability.AvailabilityChanceCalculator
import com.hatcast.api.availability.AvailabilityRoleRules
import com.hatcast.api.availability.AvailabilityStatusMapper
import com.hatcast.api.availability.EventAvailabilityRepository
import com.hatcast.api.availability.toAvailabilityIndex
import com.hatcast.api.availability.StoredAvailabilityStatus
import com.hatcast.api.composition.dto.CompositionDeclineDto
import com.hatcast.api.composition.dto.CompositionResponseDto
import com.hatcast.api.composition.dto.CompositionReconciliationItemDto
import com.hatcast.api.composition.dto.CompositionSlotDto
import com.hatcast.api.event.EventDrawEligibility
import com.hatcast.api.event.EventEntity
import com.hatcast.api.event.EventRepository
import com.hatcast.api.event.RoleTemplates
import com.hatcast.api.organizer.OrganizerAccessRules
import com.hatcast.api.participant.EventParticipantRepository
import com.hatcast.api.participant.ParticipantRowPresentation
import com.hatcast.api.participant.ParticipantStatus
import com.hatcast.api.participant.GuestInvitationAccessService
import com.hatcast.api.participant.SeasonParticipantRepository
import com.hatcast.api.participant.SeasonParticipantService
import com.hatcast.api.troupe.TroupeAccessService
import com.hatcast.api.troupe.TroupeMembershipStatus
import org.springframework.context.ApplicationEventPublisher
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.time.Instant
import java.util.UUID

@Service
class CompositionService(
    private val eventRepository: EventRepository,
    private val compositionRepository: EventCompositionRepository,
    private val slotRepository: EventCompositionSlotRepository,
    private val seasonParticipantRepository: SeasonParticipantRepository,
    private val seasonParticipantService: SeasonParticipantService,
    private val eventParticipantRepository: EventParticipantRepository,
    private val availabilityRepository: EventAvailabilityRepository,
    private val selectionHistory: CompositionSelectionHistoryService,
    private val organizerAccess: OrganizerAccessRules,
    private val troupeAccess: TroupeAccessService,
    private val platformAdminService: com.hatcast.api.auth.PlatformAdminService,
    private val guestInvitationAccess: GuestInvitationAccessService,
    private val declineRepository: EventCompositionDeclineRepository,
    private val eventPublisher: ApplicationEventPublisher,
    private val drawChanceSnapshots: CompositionDrawChanceSnapshotService,
    private val auditRecorder: AuditEventRecorder,
    private val auditEventRepository: AuditEventRepository,
    private val lifecycleAuditRecorder: CompositionLifecycleAuditRecorder,
    private val consecutiveShowWarningService: ConsecutiveShowWarningService,
    private val multiRoleOnEventWarningService: MultiRoleOnEventWarningService,
) {
    @Transactional(readOnly = true)
    fun getComposition(
        seasonId: UUID,
        eventId: UUID,
        principal: SessionUserPrincipal,
    ): CompositionResponseDto {
        val rows = eventRepository.readComposition(seasonId, eventId, principal.userId)
        val first = rows.firstOrNull() ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Événement inconnu")
        val event = first.event
        if (event.season.archived || first.role == null || first.role == com.hatcast.api.troupe.TroupeBaselineRole.EXTERNE) {
            guestInvitationAccess.requireMemberOrInvitedGuest(event.season, eventId, principal)
        }
        EventDrawEligibility.requireSelectionMode(event)
        val canManage = if (first.role == null) {
            organizerAccess.canManageComposition(eventId, event.season, principal)
        } else {
            first.role == com.hatcast.api.troupe.TroupeBaselineRole.TROUPE_ADMIN || first.organizer ||
                platformAdminService.isPlatformAdmin(principal)
        }
        return buildResponse(event, principal, canManage, loadedRows = rows)
    }

    /**
     * Composition state after a mutation (assign, validate, draw, etc.).
     * Slot odds included when explainability is visible (story 19.7).
     */
    fun getCompositionStateAfterMutation(
        seasonId: UUID,
        eventId: UUID,
        principal: SessionUserPrincipal,
    ): CompositionResponseDto {
        val event = loadAuthorizedEvent(seasonId, eventId, principal)
        return buildResponse(event, principal, includeSlotExplainability = true)
    }

    @Transactional
    fun publishComposition(
        seasonId: UUID,
        eventId: UUID,
        principal: SessionUserPrincipal,
    ): CompositionResponseDto {
        val event = loadAuthorizedEvent(seasonId, eventId, principal, forUpdate = true)
        val canManage = organizerAccess.canManageComposition(eventId, seasonId, principal)
        if (!canManage) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé")
        }
        if (event.participationMode == "AVAILABILITY" && event.simpleTeamCapacity == null) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Cet événement ne prévoit pas de sélection.")
        }

        val composition =
            compositionRepository.findByEventIdForUpdate(eventId).orElseThrow {
                ResponseStatusException(HttpStatus.CONFLICT, "Aucune composition à publier")
            }
        if (composition.validatedAt != null) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Composition déjà validée")
        }

        val alreadyPublished = composition.publishedAt != null
        val beforeRawLifecycle = lifecycleAuditRecorder.captureRawLifecycle(eventId, event.roleSlots, event.manualSelection)
        if (!alreadyPublished) {
            val beforeLifecycle = AuditSnapshots.compositionLifecycle(composition)
            val slots = slotRepository.findByEventId(eventId)
            val assignedCount = slots.count { it.hasAssignee() }
            if (assignedCount == 0) {
                throw ResponseStatusException(HttpStatus.CONFLICT, "Aucun rôle assigné à publier")
            }
            val now = Instant.now()
            composition.publishedAt = now
            composition.updatedAt = now
            compositionRepository.save(composition)
            auditRecorder.record(
                AuditRecordRequest(
                    actionType = AuditActionType.COMPOSITION_PUBLISHED,
                    actorUserId = principal.userId,
                    troupeId = event.season.troupe.id,
                    seasonId = seasonId,
                    eventId = eventId,
                    before = beforeLifecycle,
                    after = AuditSnapshots.compositionLifecycle(composition),
                ),
            )
            eventPublisher.publishEvent(
                DraftCompositionSharedEvent(
                    eventId = eventId,
                    seasonId = seasonId,
                    actorUserId = principal.userId,
                ),
            )
        }

        lifecycleAuditRecorder.recordIfChanged(event, seasonId, beforeRawLifecycle)
        return buildResponse(event, principal, canManage = true, includeSlotExplainability = false)
    }

    /** The caller holds the event lock. Serialize with participation, unlock and validation. */
    @Transactional
    fun reopenAfterStartChange(event: EventEntity, previousStart: Instant, actorId: UUID) {
        val composition = compositionRepository.findByEventIdForUpdate(event.id).orElse(null) ?: return
        val affected = slotRepository.findByEventId(event.id).filter {
            it.hasAssignee() && !it.waived &&
                it.participationStatus == SlotParticipationStatus.CONFIRMED
        }
        if (affected.isEmpty()) return
        val seasonId = event.season.id
        val before = lifecycleAuditRecorder.captureRawLifecycle(event.id, event.roleSlots, event.manualSelection)
        val now = Instant.now()
        affected.forEach { slot ->
            slot.participationStatus = SlotParticipationStatus.PENDING
            slot.updatedAt = now
            val role = mapOf("roleKey" to slot.roleKey, "slotIndex" to slot.slotIndex)
            auditRecorder.record(
                AuditRecordRequest(
                    actionType = AuditActionType.PARTICIPATION_RESET,
                    actorUserId = actorId,
                    subjectSeasonParticipantId = slot.seasonParticipantId,
                    subjectEventParticipantId = slot.eventParticipantId,
                    troupeId = event.season.troupe.id,
                    seasonId = seasonId,
                    eventId = event.id,
                    before = AuditSnapshots.participationStatus(SlotParticipationStatus.CONFIRMED) + role,
                    after = AuditSnapshots.participationStatus(SlotParticipationStatus.PENDING) + role,
                    metadata = mapOf(
                        "assigneeParticipantId" to slot.assignedParticipantId().toString(),
                        "previousStart" to previousStart.toString(),
                        "newStart" to event.startsAt.toString(),
                    ),
                ),
            )
        }
        slotRepository.saveAll(affected)
        composition.updatedAt = now
        compositionRepository.save(composition)
        if (composition.validatedAt != null) {
            lifecycleAuditRecorder.recordIfChanged(event, seasonId, before)
            eventPublisher.publishEvent(
                CompositionReconfirmationRequestedEvent(
                    event.id, seasonId, actorId, affected.mapNotNull { it.assignedParticipantId() }.distinct(),
                ),
            )
        }
    }

    @Transactional
    fun validateComposition(
        seasonId: UUID,
        eventId: UUID,
        principal: SessionUserPrincipal,
    ): CompositionResponseDto {
        val event = loadAuthorizedEvent(seasonId, eventId, principal, forUpdate = true)
        val canManage = organizerAccess.canManageComposition(eventId, seasonId, principal)
        if (!canManage) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé")
        }
        if (event.participationMode == "AVAILABILITY" && event.simpleTeamCapacity == null) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Cet événement ne prévoit pas de sélection.")
        }

        val composition =
            compositionRepository.findByEventIdForUpdate(eventId).orElseThrow {
                ResponseStatusException(HttpStatus.CONFLICT, "Aucune composition à valider")
            }
        val slots = slotRepository.findByEventId(eventId)
        val assignedCount = slots.count { it.hasAssignee() }
        if (assignedCount == 0) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Aucun rôle assigné à valider")
        }

        val beforeRawLifecycle = lifecycleAuditRecorder.captureRawLifecycle(eventId, event.roleSlots, event.manualSelection)
        val alreadyValidated = composition.validatedAt != null
        if (!alreadyValidated) {
            val beforeLifecycle = AuditSnapshots.compositionLifecycle(composition)
            val now = Instant.now()
            composition.validatedAt = now
            composition.updatedAt = now
            compositionRepository.save(composition)
            val isRevalidation =
                auditEventRepository.existsByEventIdAndActionType(eventId, AuditActionType.COMPOSITION_VALIDATED)
            val pendingRemovalNotifications =
                if (isRevalidation) {
                    removalNotificationsSinceLatestUnlock(
                        eventId = eventId,
                        seasonId = seasonId,
                        actorUserId = principal.userId,
                        currentSlots = slots,
                    )
                } else {
                    emptyList()
                }
            val pendingSlots = slots.filter {
                it.hasAssignee() && !it.waived &&
                    it.participationStatus == SlotParticipationStatus.PENDING
            }
            val assigneesNeedingConfirm = pendingSlots.mapNotNull { it.assignedParticipantId() }.distinct()
            pendingSlots.forEach { it.updatedAt = now }
            if (pendingSlots.isNotEmpty()) {
                slotRepository.saveAll(pendingSlots)
            }
            if (assigneesNeedingConfirm.isNotEmpty()) {
                if (isRevalidation) {
                    eventPublisher.publishEvent(
                        CompositionReconfirmationRequestedEvent(
                            eventId = eventId,
                            seasonId = seasonId,
                            actorUserId = principal.userId,
                            assigneeParticipantIds = assigneesNeedingConfirm,
                        ),
                    )
                } else {
                    eventPublisher.publishEvent(
                        CompositionConfirmationRequestedEvent(
                            eventId = eventId,
                            seasonId = seasonId,
                            actorUserId = principal.userId,
                            assigneeParticipantIds = assigneesNeedingConfirm,
                        ),
                    )
                }
            }
            auditRecorder.record(
                AuditRecordRequest(
                    actionType = AuditActionType.COMPOSITION_VALIDATED,
                    actorUserId = principal.userId,
                    troupeId = event.season.troupe.id,
                    seasonId = seasonId,
                    eventId = eventId,
                    before = beforeLifecycle,
                    after = AuditSnapshots.compositionLifecycle(composition),
                ),
            )
            pendingRemovalNotifications.forEach(eventPublisher::publishEvent)
        }

        lifecycleAuditRecorder.recordIfChanged(event, seasonId, beforeRawLifecycle)
        return buildResponse(event, principal, canManage = true, includeSlotExplainability = false)
    }

    /**
     * Structural deletion is silent while an organizer edits an unlocked draft. The
     * latest unlock audit boundary supplies the persisted diff for revalidation.
     */
    private fun removalNotificationsSinceLatestUnlock(
        eventId: UUID,
        seasonId: UUID,
        actorUserId: UUID,
        currentSlots: List<EventCompositionSlotEntity>,
    ): List<CompositionAssigneeRemovedEvent> {
        val audits = auditEventRepository.findByEventIdOrderByOccurredAtDesc(eventId)
        val latestUnlockIndex = audits.indexOfFirst { it.actionType == AuditActionType.COMPOSITION_UNLOCKED }
        if (latestUnlockIndex < 0) {
            return emptyList()
        }

        val currentAssigneeIds = currentSlots.mapNotNull { it.assignedParticipantId() }.toSet()
        return audits
            .take(latestUnlockIndex)
            .asSequence()
            .filter {
                it.actionType == AuditActionType.SLOT_DELETED &&
                    it.metadataJson?.get("outsideModel") != true
            }
            .mapNotNull { audit ->
                val formerAssigneeId = audit.subjectSeasonParticipantId ?: audit.subjectEventParticipantId
                    ?: return@mapNotNull null
                if (formerAssigneeId in currentAssigneeIds) {
                    return@mapNotNull null
                }
                val roleKey = audit.metadataJson?.get("roleKey") as? String ?: return@mapNotNull null
                val slotIndex = (audit.metadataJson?.get("slotIndex") as? Number)?.toInt() ?: return@mapNotNull null
                CompositionAssigneeRemovedEvent(
                    eventId = eventId,
                    seasonId = seasonId,
                    actorUserId = actorUserId,
                    formerAssigneeParticipantId = formerAssigneeId,
                    roleKey = roleKey,
                    slotIndex = slotIndex,
                )
            }
            .distinctBy { it.formerAssigneeParticipantId }
            .toList()
    }

    @Transactional
    fun unlockComposition(
        seasonId: UUID,
        eventId: UUID,
        principal: SessionUserPrincipal,
    ): CompositionResponseDto {
        val event = loadAuthorizedEvent(seasonId, eventId, principal, forUpdate = true)
        val canManage = organizerAccess.canManageComposition(eventId, seasonId, principal)
        if (!canManage) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé")
        }
        if (event.participationMode == "AVAILABILITY" && event.simpleTeamCapacity == null) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Cet événement ne prévoit pas de sélection.")
        }

        val composition =
            compositionRepository.findByEventIdForUpdate(eventId).orElseThrow {
                ResponseStatusException(HttpStatus.CONFLICT, "Aucune composition à déverrouiller")
            }
        if (composition.validatedAt == null) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "La composition n'est pas validée")
        }

        val beforeRawLifecycle = lifecycleAuditRecorder.captureRawLifecycle(eventId, event.roleSlots, event.manualSelection)
        val beforeLifecycle = AuditSnapshots.compositionLifecycle(composition)
        val now = Instant.now()
        composition.validatedAt = null
        composition.updatedAt = now
        compositionRepository.save(composition)

        auditRecorder.record(
            AuditRecordRequest(
                actionType = AuditActionType.COMPOSITION_UNLOCKED,
                actorUserId = principal.userId,
                troupeId = event.season.troupe.id,
                seasonId = seasonId,
                eventId = eventId,
                before = beforeLifecycle,
                after = AuditSnapshots.compositionLifecycle(composition),
            ),
        )

        lifecycleAuditRecorder.recordIfChanged(
            event,
            seasonId,
            beforeRawLifecycle,
            CompositionLifecycleTransitionContext(reasonSummary = "composition déverrouillée"),
        )
        return buildResponse(event, principal, canManage = true, includeSlotExplainability = false)
    }

    private fun buildResponse(
        event: EventEntity,
        principal: SessionUserPrincipal,
        canManage: Boolean? = null,
        includeSlotExplainability: Boolean = true,
        loadedRows: List<com.hatcast.api.event.CompositionReadRow>? = null,
    ): CompositionResponseDto {
        val seasonId = event.season.id
        val eventId = event.id
        val resolvedCanManage = canManage ?: organizerAccess.canManageComposition(eventId, event.season, principal)
        val composition = if (loadedRows == null) compositionRepository.findById(eventId).orElse(null)
            else loadedRows.first().composition
        val storedSlots = loadedRows?.mapNotNull { it.slot } ?: slotRepository.findByEventId(eventId)
        val slots = storedSlots.filter { it.isRequiredBy(event) }
        val reconciliationSlots =
            if (resolvedCanManage) {
                storedSlots.filter { !it.isRequiredBy(event) && it.hasAssignee() }
            } else {
                emptyList()
            }
        // An organizer must still receive presentation data for assigned slots that
        // no longer belong to the current role model. Otherwise, the reconciliation
        // UI can only show a generic "Participant" label before its explicit action.
        val hasAssignedSlots =
            slots.any { it.hasAssignee() } || reconciliationSlots.any { it.hasAssignee() }
        val compositionValidated = composition?.validatedAt != null
        val visibilityContent = hasAssignedSlots || compositionValidated
        val visibility =
            CompositionVisibilityRules.resolveVisibility(composition, resolvedCanManage, visibilityContent)
        val canViewSlots =
            CompositionVisibilityRules.canViewSlotAssignments(composition, resolvedCanManage) &&
                visibilityContent

        val showExplainability =
            EventDrawEligibility.allowsDraw(event) && CompositionExplainabilityAccess.canShowExplainability(
                composition,
                slots,
                resolvedCanManage,
            )
        if (showExplainability && includeSlotExplainability) {
            seasonParticipantService.ensureMembershipParticipants(event.season)
        }
        val explainabilityByRoleAndParticipant =
            if (showExplainability && includeSlotExplainability) {
                buildExplainabilityLookup(event, seasonId, eventId, slots)
            } else {
                emptyMap()
            }

        val declineRows =
            if (canViewSlots) {
                declineRepository.findByEventIdOrderByDeclinedAtDesc(eventId)
            } else {
                emptyList()
            }
        val participantIdsForPresentation =
            if (canViewSlots) {
                val fromSlots = (slots + reconciliationSlots).mapNotNull { it.assignedParticipantId() }
                val fromDeclines =
                    declineRows.mapNotNull { row ->
                        row.seasonParticipantId ?: row.eventParticipantId
                    }
                (fromSlots + fromDeclines).toSet()
            } else {
                emptySet()
            }
        val presentation =
            if (participantIdsForPresentation.isEmpty()) {
                ParticipantPresentation.EMPTY
            } else {
                resolveParticipantPresentation(eventId, participantIdsForPresentation, loadedRows.orEmpty())
            }
        val displayNames = presentation.displayNames
        val gendersByParticipantId = presentation.genders
        val avatarUrlsByParticipantId = presentation.avatarUrls

        val slotDtos =
            if (canViewSlots) {
                val consecutiveWarningsBySlot =
                    if (resolvedCanManage) {
                        consecutiveShowWarningService.warningsBySlotKey(event, slots)
                    } else {
                        emptyMap()
                    }
                val multiRoleWarningsBySlot =
                    if (resolvedCanManage) {
                        multiRoleOnEventWarningService.warningsBySlotKey(slots)
                    } else {
                        emptyMap()
                    }
                slots.map { slot ->
                    val assignedId = slot.assignedParticipantId()
                    val odds =
                        assignedId?.let { pid ->
                            explainabilityByRoleAndParticipant[pid to slot.roleKey]
                        }
                    CompositionSlotDto(
                        roleKey = slot.roleKey,
                        slotIndex = slot.slotIndex,
                        participantId = assignedId,
                        participantDisplayName =
                            assignedId?.let { displayNames[it] },
                        participantAvatarUrl =
                            assignedId?.let { avatarUrlsByParticipantId[it] },
                        participantGender =
                            assignedId?.let { gendersByParticipantId[it] },
                        participationStatus = slot.participationStatus.name.lowercase(),
                        chancePercent = if (CompositionVisibilityRules.hasPublishedSelection(composition) && assignedId != null) {
                            if (showExplainability && includeSlotExplainability) slot.selectionChancePercent else null
                        } else {
                            odds?.first
                        },
                        selectionChanceAt = if (CompositionVisibilityRules.hasPublishedSelection(composition) && assignedId != null && showExplainability && includeSlotExplainability) slot.selectionChanceAt else null,
                        pastSelectionCount = if (CompositionVisibilityRules.hasPublishedSelection(composition) && assignedId != null) null else odds?.second,
                        consecutiveShowWarning =
                            consecutiveWarningsBySlot[slot.roleKey to slot.slotIndex],
                        multiRoleOnEventWarning =
                            multiRoleWarningsBySlot[slot.roleKey to slot.slotIndex],
                    )
                }
            } else {
                emptyList()
            }

        val reconciliationItems =
            reconciliationSlots.map { slot ->
                val participantId = slot.assignedParticipantId()
                    ?: error("Reconciliation slot must have an assignee")
                CompositionReconciliationItemDto(
                    roleKey = slot.roleKey,
                    slotIndex = slot.slotIndex,
                    participantId = participantId,
                    participantDisplayName = displayNames[participantId] ?: "Participant",
                    participationStatus = slot.participationStatus.name.lowercase(),
                )
            }

        val viewerParticipantIds =
            CompositionLinkedParticipantResolver.resolveViewerParticipantIds(
                season = event.season,
                eventId = eventId,
                userId = principal.userId,
                seasonParticipantRepository = seasonParticipantRepository,
                eventParticipantRepository = eventParticipantRepository,
            )
        val declineDtos =
            if (canViewSlots) {
                mapDeclines(
                    declineRows,
                    displayNames,
                    gendersByParticipantId,
                    avatarUrlsByParticipantId,
                )
            } else {
                emptyList()
            }

        return CompositionResponseDto(
            publishedAt = composition?.publishedAt,
            validatedAt = composition?.validatedAt,
            visibility = visibility.toApiValue(),
            slots = slotDtos,
            reconciliationItems = reconciliationItems,
            declines = declineDtos,
            viewerParticipantIds = viewerParticipantIds.toList(),
        )
    }

    private fun mapDeclines(
        rows: List<EventCompositionDeclineEntity>,
        displayNames: Map<UUID, String>,
        gendersByParticipantId: Map<UUID, String>,
        avatarUrlsByParticipantId: Map<UUID, String?>,
    ): List<CompositionDeclineDto> {
        if (rows.isEmpty()) {
            return emptyList()
        }
        return rows.map { row ->
            val participantId =
                row.seasonParticipantId ?: row.eventParticipantId
                    ?: throw IllegalStateException("Decline row missing participant reference")
            CompositionDeclineDto(
                id = row.id,
                participantId = participantId,
                participantDisplayName = displayNames[participantId] ?: "Participant",
                participantAvatarUrl = avatarUrlsByParticipantId[participantId],
                participantGender = gendersByParticipantId[participantId] ?: "non_specified",
                roleKey = row.roleKey,
                slotIndex = row.slotIndex,
                declinedAt = row.declinedAt,
                note = row.note,
            )
        }
    }

    private fun buildExplainabilityLookup(
        event: EventEntity,
        seasonId: UUID,
        eventId: UUID,
        assignedSlots: List<EventCompositionSlotEntity>,
    ): Map<Pair<UUID, String>, Pair<Int, Int>> {
        return buildExplainabilityLookupInner(event, seasonId, eventId, assignedSlots)
    }

    private fun buildExplainabilityLookupInner(
        event: EventEntity,
        seasonId: UUID,
        eventId: UUID,
        assignedSlots: List<EventCompositionSlotEntity>,
    ): Map<Pair<UUID, String>, Pair<Int, Int>> {
        val normalizedSlots = RoleTemplates.normalize(event.roleSlots)
        val roleKeysForOdds =
            assignedSlots
                .filter { it.hasAssignee() }
                .map { it.roleKey }
                .toSet()
        if (roleKeysForOdds.isEmpty()) {
            return emptyMap()
        }
        val historyMode = SelectionHistoryModeResolver.forEvent(event)
        val snapshotByRoleAndParticipant =
            if (historyMode == SelectionHistoryMode.RETROSPECTIVE) {
                drawChanceSnapshots
                    .findByEventId(eventId)
                    .associateBy { it.id.roleKey to it.id.participantId }
            } else {
                emptyMap()
            }
        val historyCounts =
            selectionHistory.pastSelectionCountByParticipantAndRole(event, historyMode)
        val eligible = loadEligibleForExplainability(seasonId, eventId)
        val availabilityIndex =
            availabilityRepository.findByEvent_Id(eventId).toAvailabilityIndex()

        val result = mutableMapOf<Pair<UUID, String>, Pair<Int, Int>>()
        for (roleKey in roleKeysForOdds) {
            val requiredCount = normalizedSlots[roleKey] ?: 0
            val assignedInRole =
                assignedSlots.filter { it.roleKey == roleKey && it.hasAssignee() }
            val needsLiveRecalc =
                assignedInRole.any { slot ->
                    val participantId = slot.assignedParticipantId() ?: return@any false
                    snapshotByRoleAndParticipant[roleKey to participantId] == null
                }
            val scoredByParticipant =
                if (needsLiveRecalc) {
                    val pastByParticipant =
                        selectionHistory.pastSelectionCountByParticipant(historyCounts, roleKey)
                    val pool =
                        eligible.filter { row ->
                            val availability =
                                availabilityIndex.forParticipant(row.participantId, row.userId)
                                    ?: return@filter false
                            if (availability.status != StoredAvailabilityStatus.AVAILABLE) {
                                return@filter false
                            }
                            AvailabilityRoleRules.isCandidateForRole(
                                AvailabilityStatusMapper.toApi(availability.status),
                                availability.roleKeys,
                                roleKey,
                            )
                        }
                    AvailabilityChanceCalculator
                        .scoreCandidates(
                            pool.map {
                                AvailabilityChanceCalculator.Candidate(it.participantId, it.displayName, null)
                            },
                            requiredCount,
                            pastByParticipant,
                            roleKey = roleKey,
                        ).associateBy { it.participantId }
                } else {
                    emptyMap()
                }
            for (slot in assignedInRole) {
                val participantId = slot.assignedParticipantId() ?: continue
                val snapshot = snapshotByRoleAndParticipant[roleKey to participantId]
                if (snapshot != null) {
                    result[participantId to roleKey] =
                        snapshot.chancePercent to snapshot.pastSelectionCount
                } else {
                    scoredByParticipant[participantId]?.let { candidate ->
                        result[participantId to roleKey] =
                            candidate.chancePercent to candidate.pastSelectionCount
                    }
                }
            }
        }
        return result
    }

    private data class ExplainabilityParticipantRow(
        val participantId: UUID,
        val userId: UUID?,
        val displayName: String,
    )

    private fun loadEligibleForExplainability(
        seasonId: UUID,
        eventId: UUID,
    ): List<ExplainabilityParticipantRow> {
        val seasonRows =
            seasonParticipantRepository
                .findActiveForSeasonWithAssociations(seasonId, ParticipantStatus.ACTIVE)
                .filter { row ->
                    row.troupeMembership == null ||
                        row.troupeMembership?.status == TroupeMembershipStatus.ACTIVE
                }
        val seasonParticipantIds = seasonRows.map { it.id }.toSet()
        val byId = linkedMapOf<UUID, ExplainabilityParticipantRow>()
        val seenUserIds = mutableSetOf<UUID>()
        for (row in seasonRows) {
            byId[row.id] = ExplainabilityParticipantRow(row.id, row.user?.id, row.displayName)
            row.user?.id?.let { seenUserIds.add(it) }
        }
        val eventRows =
            eventParticipantRepository.findActiveForEventWithAssociations(
                eventId,
                ParticipantStatus.ACTIVE,
            )
        for (row in eventRows) {
            val linkedSeasonId = row.seasonParticipant?.id
            if (linkedSeasonId != null && linkedSeasonId in seasonParticipantIds) {
                continue
            }
            val userId = row.user?.id
            if (userId != null && userId in seenUserIds) {
                continue
            }
            byId[row.id] = ExplainabilityParticipantRow(row.id, userId, row.displayName)
            userId?.let { seenUserIds.add(it) }
        }
        return byId.values.toList()
    }

    private data class ParticipantPresentation(
        val displayNames: Map<UUID, String>,
        val genders: Map<UUID, String>,
        val avatarUrls: Map<UUID, String?>,
    ) {
        companion object {
            val EMPTY = ParticipantPresentation(emptyMap(), emptyMap(), emptyMap())
        }
    }

    private fun resolveParticipantPresentation(
        eventId: UUID,
        participantIds: Set<UUID>,
        loadedRows: List<com.hatcast.api.event.CompositionReadRow>,
    ): ParticipantPresentation {
        val displayNames = linkedMapOf<UUID, String>()
        val genders = linkedMapOf<UUID, String>()
        val avatarUrls = linkedMapOf<UUID, String?>()
        val seasonRows = loadedRows.mapNotNull { it.seasonParticipant }.filter { it.id in participantIds }
        val eventRows = loadedRows.mapNotNull { it.eventParticipant }.filter { it.id in participantIds }
        val missing = participantIds - seasonRows.map { it.id }.toSet() - eventRows.map { it.id }.toSet()
        val additionalSeasonRows = if (missing.isEmpty()) emptyList() else
            seasonParticipantRepository.findAllByIdWithUserAssociations(missing)
        val resolvedSeasonIds = mutableSetOf<UUID>()
        for (row in seasonRows + additionalSeasonRows) {
            resolvedSeasonIds.add(row.id)
            displayNames[row.id] = row.displayName
            genders[row.id] = ParticipantRowPresentation.effectiveGenderWire(row)
            avatarUrls[row.id] =
                ParticipantRowPresentation.publicAvatarUrlIfStored(ParticipantRowPresentation.linkedUser(row))
        }
        val unresolved = missing - resolvedSeasonIds
        val additionalEventRows = if (unresolved.isEmpty()) emptyList() else
            eventParticipantRepository.findAllByIdWithUser(unresolved).filter { it.event.id == eventId }
        for (row in eventRows + additionalEventRows) {
            displayNames[row.id] = row.displayName
            genders[row.id] = ParticipantRowPresentation.effectiveGenderWire(row)
            avatarUrls[row.id] = ParticipantRowPresentation.publicAvatarUrlIfStored(row.user)
        }
        for (participantId in participantIds) {
            genders.putIfAbsent(participantId, "non_specified")
        }
        return ParticipantPresentation(displayNames, genders, avatarUrls)
    }

    private fun loadAuthorizedEvent(
        seasonId: UUID,
        eventId: UUID,
        principal: SessionUserPrincipal,
        forUpdate: Boolean = false,
    ): EventEntity {
        val event = if (forUpdate) {
            eventRepository.findForPublicationUpdate(seasonId, eventId)
        } else {
            eventRepository.findByIdAndSeason_IdWithSeason(eventId, seasonId)
        } ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Événement inconnu")
        guestInvitationAccess.requireMemberOrInvitedGuest(event.season, eventId, principal)
        EventDrawEligibility.requireSelectionMode(event)
        if (forUpdate) {
            com.hatcast.api.event.EventDrawEligibility.requireSelectionAvailable(event)
            WorkshopSelection.requireEditable(event)
        }
        return event
    }
}

fun EventCompositionSlotEntity.isRequiredBy(roleSlots: Map<String, Int>): Boolean =
    slotIndex in 0 until (roleSlots[roleKey] ?: 0)
