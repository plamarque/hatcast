package com.hatcast.api.composition

import com.hatcast.api.audit.AuditActionType
import com.hatcast.api.audit.AuditEventRecorder
import com.hatcast.api.audit.AuditRecordRequest
import com.hatcast.api.audit.AuditSnapshots
import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.availability.AvailabilityChanceCalculator
import com.hatcast.api.availability.EventAvailabilityRepository
import com.hatcast.api.availability.EventAvailabilityIndex
import com.hatcast.api.availability.draw.DrawWeightPipeline
import com.hatcast.api.availability.draw.DrawWeightPipelines
import com.hatcast.api.availability.toAvailabilityIndex
import com.hatcast.api.composition.dto.AssignSlotRequestDto
import com.hatcast.api.composition.dto.CompositionCandidateDto
import com.hatcast.api.composition.dto.CompositionCandidateListResponseDto
import com.hatcast.api.composition.dto.CompositionResponseDto
import com.hatcast.api.event.EventDrawEligibility
import com.hatcast.api.event.EventEntity
import com.hatcast.api.event.EventRepository
import com.hatcast.api.event.RoleTemplates
import com.hatcast.api.event.SpectacleCategory
import com.hatcast.api.draw.DrawPolicyResolutionService
import com.hatcast.api.organizer.OrganizerAccessRules
import com.hatcast.api.participant.EventParticipantExclusionRepository
import com.hatcast.api.participant.EventParticipantRepository
import com.hatcast.api.participant.SeasonParticipantRepository
import com.hatcast.api.participant.SeasonParticipantService
import com.hatcast.api.season.SeasonRepository
import com.hatcast.api.text.FrenchCollator
import com.hatcast.api.troupe.TroupeAccessService
import com.hatcast.api.user.ParticipantAvatarResolver
import com.hatcast.api.user.ParticipantGenderResolver
import org.springframework.beans.factory.ObjectProvider
import org.springframework.context.ApplicationEventPublisher
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.time.Instant
import java.util.UUID

@Service
class CompositionSlotAssignmentService(
    private val seasonRepository: SeasonRepository,
    private val eventRepository: EventRepository,
    private val compositionRepository: EventCompositionRepository,
    private val declineRepository: EventCompositionDeclineRepository,
    private val slotRepository: EventCompositionSlotRepository,
    private val seasonParticipantRepository: SeasonParticipantRepository,
    private val seasonParticipantService: SeasonParticipantService,
    private val eventParticipantRepository: EventParticipantRepository,
    private val eventParticipantExclusionRepository: EventParticipantExclusionRepository,
    private val availabilityRepository: EventAvailabilityRepository,
    private val organizerAccess: OrganizerAccessRules,
    private val troupeAccess: TroupeAccessService,
    private val selectionHistory: CompositionSelectionHistoryService,
    private val compositionService: CompositionService,
    private val roleChanceBaselines: RoleChanceBaselineCaptureService,
    private val eventPublisher: ApplicationEventPublisher,
    private val auditRecorder: AuditEventRecorder,
    private val lifecycleAuditRecorder: CompositionLifecycleAuditRecorder,
    private val participantGenderResolver: ParticipantGenderResolver,
    private val participantAvatarResolver: ParticipantAvatarResolver,
    private val immediatePredecessorRoleReplayService: ImmediatePredecessorRoleReplayService,
    private val unfulfilledRoleRequestService: UnfulfilledRoleRequestService,
    private val drawWeightPipelineProvider: ObjectProvider<DrawWeightPipeline>,
    private val drawPolicyResolutionService: DrawPolicyResolutionService,
) {
    private fun resolveDrawPipeline(
        event: EventEntity,
        formulaId: UUID? = null,
    ): DrawWeightPipeline =
        drawWeightPipelineProvider.getIfAvailable()
            ?: drawPolicyResolutionService
                .resolveForEvent(
                    event = event,
                    requestedFormulaId = formulaId,
                    validateForDraw = false,
                ).pipeline
    @Transactional(readOnly = true)
    fun getCandidates(
        seasonId: UUID,
        eventId: UUID,
        roleKey: String,
        slotIndex: Int?,
        formulaId: UUID?,
        principal: SessionUserPrincipal,
        restoringDeclineId: UUID? = null,
    ): CompositionCandidateListResponseDto {
        val event = loadAuthorizedEvent(seasonId, eventId, principal)
        requireManageComposition(eventId, seasonId, principal)
        val composition = compositionRepository.findById(eventId).orElse(null)
        val normalizedSlots = WorkshopSelection.slotCounts(event)
        if (composition?.validatedAt != null && !EventDrawEligibility.isRolePoll(event) && event.simpleTeamCapacity == null) {
            if (slotIndex != null) {
                if (!CompositionGapFillRules.isTargetSlotEmpty(eventId, roleKey, slotIndex, slotRepository)) {
                    throw ResponseStatusException(HttpStatus.CONFLICT, "Composition verrouillée")
                }
            } else {
                val slots = slotRepository.findByEventId(eventId)
                if (!CompositionGapFillRules.hasEmptySlotForRole(roleKey, normalizedSlots, slots)) {
                    throw ResponseStatusException(HttpStatus.CONFLICT, "Composition verrouillée")
                }
            }
        }
        val requiredCount = normalizedSlots[roleKey]
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Rôle inconnu pour cet événement")
        if (requiredCount <= 0) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Rôle inconnu pour cet événement")
        }
        WorkshopSelection.requireRole(event, roleKey)

        val eligible =
            CompositionParticipantPool.loadEligibleParticipants(
                seasonId,
                eventId,
                seasonParticipantRepository,
                eventParticipantRepository,
                eventParticipantExclusionRepository,
                distinctUsers = EventDrawEligibility.isRolePoll(event) || event.simpleTeamCapacity != null,
            )
        val availabilityIndex =
            availabilityRepository.findByEvent_Id(eventId).toAvailabilityIndex()
        val sameRoleExcluded = sameRoleAssignedParticipantIds(
            eventId, roleKey, slotIndex, if (EventDrawEligibility.isRolePoll(event) || event.simpleTeamCapacity != null) eligible else emptyList(),
        )
        // A validated workshop has a dedicated restore action. Re-adding via the picker
        // would leave a decline and an active assignment for the same person and role.
        val declined = if ((EventDrawEligibility.isRolePoll(event) || event.simpleTeamCapacity != null) && composition?.validatedAt != null) {
            declineRepository.findByEventIdOrderByDeclinedAtDesc(eventId)
                .filter { it.roleKey == roleKey && it.id != restoringDeclineId }
                .mapNotNull { it.seasonParticipantId ?: it.eventParticipantId }
        } else emptyList()
        val pool =
            CompositionParticipantPool.buildRolePool(
                eligible = eligible,
                availabilityIndex = availabilityIndex,
                roleKey = roleKey,
                excluded = sameRoleExcluded + declined,
            )
        val drawAllowed = EventDrawEligibility.allowsDraw(event)
        val scored = if (drawAllowed) {
            val historyCounts =
                selectionHistory.pastSelectionCountByParticipantAndRole(
                    event,
                    SelectionHistoryMode.OPERATIONAL,
                )
            val pastByParticipant =
                selectionHistory.pastSelectionCountByParticipant(historyCounts, roleKey)

            val drawPipeline = resolveDrawPipeline(event, formulaId)
            val replayInputs =
                DrawImmediateReplaySupport.replayInputsForRolePool(
                    pipeline = drawPipeline,
                    event = event,
                    roleKey = roleKey,
                    pool = pool,
                    replayService = immediatePredecessorRoleReplayService,
                )
            val unfulfilledCounts =
                DrawRoleRequestSupport.unfulfilledCountsForRolePool(
                    pipeline = drawPipeline,
                    event = event,
                    roleKey = roleKey,
                    pool = pool,
                    roleRequestService = unfulfilledRoleRequestService,
                )
            AvailabilityChanceCalculator.scoreCandidates(
                pool.map {
                    AvailabilityChanceCalculator.Candidate(it.participantId, it.displayName, null)
                },
                requiredCount,
                pastByParticipant,
                roleKey = roleKey,
                pipeline = drawPipeline,
                categorySlug = SpectacleCategory.slug(event),
                playedSameRoleOnImmediatePredecessorByParticipant = replayInputs.byParticipant,
                immediatePredecessorTitle = replayInputs.predecessorTitle,
                immediatePredecessorStartsAt = replayInputs.predecessorStartsAt,
                unfulfilledRoleRequestCountByParticipant = unfulfilledCounts,
            )
        } else {
            emptyList()
        }
        val scoredById = scored.associateBy { it.participantId }
        val assignedRoleKeysByParticipant = assignedRoleKeysByParticipant(eventId)
        val eligibleByParticipantId = eligible.associateBy { it.participantId }

        val participantIds = pool.map { it.participantId }.toSet()
        val gendersByParticipantId =
            participantGenderResolver.resolveByParticipantIds(eventId, participantIds)
        val avatarUrlsByParticipantId =
            participantAvatarResolver.resolveByParticipantIds(eventId, participantIds)
        val candidates =
            pool
                .sortedWith(
                    compareByDescending<CompositionEligibleParticipant> { scoredById[it.participantId]?.chancePercent ?: 0 }
                        .thenComparator { a, b -> FrenchCollator.compare(a.displayName, b.displayName) },
                ).map { row ->
                    CompositionCandidateDto(
                        participantId = row.participantId,
                        displayName = row.displayName,
                        chancePercent = scoredById[row.participantId]?.chancePercent,
                        pastSelectionCount = scoredById[row.participantId]?.pastSelectionCount,
                        alreadyAssignedRoleKeys =
                            assignedRoleKeysByParticipant[row.participantId]?.takeIf { it.isNotEmpty() },
                        avatarUrl = avatarUrlsByParticipantId[row.participantId],
                        gender = gendersByParticipantId[row.participantId] ?: "non_specified",
                        availabilityComment =
                            availabilityIndex
                                .forParticipant(
                                    row.participantId,
                                    eligibleByParticipantId[row.participantId]?.userId,
                                )?.comment
                                ?.trim()
                                ?.takeIf { it.isNotEmpty() },
                    )
                }

        return CompositionCandidateListResponseDto(
            roleKey = roleKey,
            requiredCount = requiredCount,
            candidates = candidates,
        )
    }

    @Transactional
    fun assignSlot(
        seasonId: UUID,
        eventId: UUID,
        roleKey: String,
        slotIndex: Int,
        body: AssignSlotRequestDto,
        principal: SessionUserPrincipal,
    ): CompositionResponseDto {
        val event = loadAuthorizedEvent(seasonId, eventId, principal, forUpdate = true)
        requireManageComposition(eventId, seasonId, principal)
        WorkshopSelection.requireEditable(event)
        if (EventDrawEligibility.isRolePoll(event) && !event.manualSelection) {
            if (body.participantId == null) {
                throw ResponseStatusException(HttpStatus.CONFLICT, "Aucune sélection à modifier.")
            }
            // The assignment and activation commit together under the same event lock.
            WorkshopSelection.activate(event, principal.userId, auditRecorder)
            eventRepository.save(event)
        }
        // Role polls use the existing roster. Synchronizing it here would change season statistics.
        if (!event.manualSelection) seasonParticipantService.ensureMembershipParticipants(event.season)

        val normalizedSlots = WorkshopSelection.slotCounts(event)
        val requiredCount = normalizedSlots[roleKey]
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Rôle inconnu pour cet événement")
        if (requiredCount <= 0 || slotIndex < 0 || (!event.manualSelection && slotIndex >= requiredCount)) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Index de slot invalide")
        }
        WorkshopSelection.requireRole(event, roleKey)

        val composition =
            compositionRepository.findByEventIdForUpdate(eventId).orElse(null)
        val beforeLifecycle = lifecycleAuditRecorder.captureRawLifecycle(eventId, event.roleSlots, event.manualSelection)
        val isLocked = composition?.validatedAt != null
        var slotCleared = false
        val now = Instant.now()
        val participantId = body.participantId
        val beforeSlot = slotRepository.findByEventIdAndRoleKeyAndSlotIndex(eventId, roleKey, slotIndex)
        val beforeSnapshot = AuditSnapshots.slotAssignment(beforeSlot)
        val formerAssigneeId = beforeSlot?.assignedParticipantId()
        WorkshopSelection.checkAssignee(event, body.expectedParticipantId, formerAssigneeId)
        if (event.manualSelection && participantId != null && participantId != formerAssigneeId) {
            // An obsolete picker must never silently replace the winner of a concurrent write.
            WorkshopSelection.requireFreeIndex(event, roleKey, slotIndex, slotRepository.findByEventId(eventId))
        }
        val candidatesAtSelection = if (participantId != null && participantId != formerAssigneeId) {
            getCandidates(seasonId, eventId, roleKey, slotIndex, body.formulaId, principal).candidates
        } else {
            null
        }
        if (event.manualSelection && candidatesAtSelection != null &&
            candidatesAtSelection.none { it.participantId == participantId }
        ) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Participant non éligible pour ce rôle")
        }
        // Use the exact list and values shown by the slot picker, including its
        // same-role exclusion and its deliberate multi-role warnings.
        val preparedBaselines = candidatesAtSelection?.takeIf { EventDrawEligibility.allowsDraw(event) && it.isNotEmpty() }?.let { candidates ->
            RoleChanceBaselineCaptureService.Prepared(
                mapOf(roleKey to candidates.map { it.participantId to requireNotNull(it.chancePercent) }), now,
            )
        }
        val selectionChance = candidatesAtSelection?.firstOrNull { it.participantId == participantId }?.chancePercent

        if (isLocked) {
            if (participantId == null) {
                if (beforeSlot?.hasAssignee() != true) {
                    throw ResponseStatusException(HttpStatus.CONFLICT, "Composition verrouillée")
                }
                val compositionRow =
                    composition
                        ?: throw ResponseStatusException(HttpStatus.CONFLICT, "Composition verrouillée")
                slotCleared = clearSlot(eventId, roleKey, slotIndex, now)
                if (slotCleared) {
                    compositionRow.updatedAt = now
                    compositionRepository.save(compositionRow)
                    recordSlotAudit(
                        event,
                        seasonId,
                        eventId,
                        principal.userId,
                        roleKey,
                        slotIndex,
                        null,
                        beforeSnapshot,
                        AuditActionType.SLOT_CLEARED,
                    )
                }
            } else if (!CompositionGapFillRules.isTargetSlotEmpty(eventId, roleKey, slotIndex, slotRepository)) {
                throw ResponseStatusException(HttpStatus.CONFLICT, "Composition verrouillée")
            } else {
                val compositionRow =
                    composition
                        ?: throw ResponseStatusException(HttpStatus.CONFLICT, "Composition verrouillée")
                assignParticipant(event, seasonId, eventId, roleKey, slotIndex, participantId, now)
                compositionRow.updatedAt = now
                compositionRepository.save(compositionRow)
                eventPublisher.publishEvent(
                    CompositionConfirmationRequestedEvent(
                        eventId = eventId,
                        seasonId = seasonId,
                        actorUserId = principal.userId,
                        assigneeParticipantIds = listOf(participantId),
                    ),
                )
                recordSlotAudit(
                    event,
                    seasonId,
                    eventId,
                    principal.userId,
                    roleKey,
                    slotIndex,
                    participantId,
                    beforeSnapshot,
                    AuditActionType.SLOT_ASSIGNED,
                )
            }
        } else if (participantId == null) {
            slotCleared = clearSlot(eventId, roleKey, slotIndex, now)
            if (composition != null && slotCleared) {
                composition.updatedAt = now
                compositionRepository.save(composition)
            }
            if (slotCleared) {
                recordSlotAudit(event, seasonId, eventId, principal.userId, roleKey, slotIndex, null, beforeSnapshot, AuditActionType.SLOT_CLEARED)
            }
        } else {
            val compositionRow =
                composition
                    ?: compositionRepository.save(
                        EventCompositionEntity(
                            eventId = eventId,
                            validatedAt = null,
                            publishedAt = null,
                            createdAt = now,
                            updatedAt = now,
                        ),
                    )
            assignParticipant(event, seasonId, eventId, roleKey, slotIndex, participantId, now)
            compositionRow.updatedAt = now
            compositionRepository.save(compositionRow)
            recordSlotAudit(event, seasonId, eventId, principal.userId, roleKey, slotIndex, participantId, beforeSnapshot, AuditActionType.SLOT_ASSIGNED)
        }

        if (participantId != null && participantId != formerAssigneeId) {
            val assigned = slotRepository.findByEventIdAndRoleKeyAndSlotIndex(eventId, roleKey, slotIndex)
            if (assigned?.assignedParticipantId() == participantId && EventDrawEligibility.allowsDraw(event)) {
                assigned.selectionChancePercent = selectionChance
                assigned.selectionChanceAt = now
                assigned.selectionChanceSource = "manual"
                slotRepository.save(assigned)
                roleChanceBaselines.persist(eventId, preparedBaselines, setOf(roleKey), composition == null)
            }
        }

        val lifecycleTransitionContext =
            if (participantId == null && slotCleared && beforeLifecycle == CompositionLifecycle.COMPLETE) {
                CompositionLifecycleTransitionContext(reasonSummary = "place à pourvoir")
            } else {
                null
            }
        lifecycleAuditRecorder.recordIfChanged(event, seasonId, beforeLifecycle, lifecycleTransitionContext)
        return compositionService.getCompositionStateAfterMutation(seasonId, eventId, principal)
    }

    @Transactional
    fun allocateWorkshop(
        seasonId: UUID, eventId: UUID, body: WorkshopAllocationRequest, principal: SessionUserPrincipal,
    ): WorkshopAllocationResponse {
        val event = loadAuthorizedEvent(seasonId, eventId, principal, forUpdate = true)
        requireManageComposition(eventId, seasonId, principal)
        WorkshopSelection.requireEditable(event)
        if (!EventDrawEligibility.isRolePoll(event)) workshopConflict("Ce sondage ne permet pas une répartition d’atelier.")
        val composition = compositionRepository.findByEventIdForUpdate(eventId).orElse(null)
        if (composition?.validatedAt != null) workshopConflict("Déverrouille la composition avant de la répartir.")
        val roleKeys = body.roleKeys.distinct().sorted()
        if (roleKeys.size < 2 || roleKeys.any { it == "coach" || (event.roleSlots[it] ?: 0) <= 0 }) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Choisis au moins deux groupes proposés. Le Coach reste géré manuellement.")
        }
        val roles = roleKeys.map { WorkshopAllocationRole(it, event.roleCapacities[it]?.takeIf { cap -> cap > 0 }) }
        val eligible = CompositionParticipantPool.loadEligibleParticipants(
            seasonId, eventId, seasonParticipantRepository, eventParticipantRepository,
            eventParticipantExclusionRepository, distinctUsers = true,
        )
        val availability = availabilityRepository.findByEvent_Id(eventId).toAvailabilityIndex()
        val wishes = roleKeys.associateWith { key ->
            CompositionParticipantPool.buildRolePool(eligible, availability, key, emptySet())
                .filter { key in availability.forParticipant(it.participantId, it.userId)?.roleKeys.orEmpty() }
                .map { it.participantId }.toSet()
        }
        val slots = slotRepository.findByEventId(eventId).filter { it.hasAssignee() }
            .sortedWith(compareBy({ it.roleKey }, { it.slotIndex }))
        val identities = CompositionParticipantIdentityResolver.identitiesForSlots(
            slots, seasonParticipantRepository, eventParticipantRepository,
        )
        val byId = eligible.associateBy { it.participantId }
        val existing = slots.filter { it.roleKey in roleKeys }.map { slot ->
            val id = requireNotNull(slot.assignedParticipantId())
            val identity = identities[id]
            val canonical = byId[id] ?: eligible.firstOrNull {
                it.participantId == identity?.seasonParticipantId || (it.userId != null && it.userId == identity?.userId)
            }
            slot to (canonical?.participantId ?: id)
        }
        // Keep compatible occupants in their exact slots. Existing duplicate assignments
        // across the chosen alternatives consume at most one place, using the stable slot order.
        val capacityByRole = roles.associate { it.roleKey to it.capacity }
        val retainedIds = mutableSetOf<UUID>()
        val retainedCounts = mutableMapOf<String, Int>()
        val retained = existing.filter { (slot, personId) ->
            val count = retainedCounts[slot.roleKey] ?: 0
            val capacity = capacityByRole[slot.roleKey]
            val keep = personId in wishes.getValue(slot.roleKey) &&
                personId !in retainedIds && (capacity == null || count < capacity)
            if (keep) {
                retainedIds.add(personId)
                retainedCounts[slot.roleKey] = count + 1
            }
            keep
        }
        val current = retained.groupBy({ it.second }, { it.first.roleKey })
        val volunteers = eligible.map { person ->
            WorkshopVolunteer(person.participantId, person.displayName,
                roleKeys.filter { person.participantId in wishes.getValue(it) }, current[person.participantId].orEmpty())
        }.filter { it.wishes.isNotEmpty() || it.existingRoles.isNotEmpty() }
        val assignments = WorkshopAllocation.propose(eventId, roles, volunteers)
        val alreadyAssigned = retained.mapTo(mutableSetOf()) { (slot, personId) ->
            WorkshopRoleChoice(personId, slot.roleKey)
        }
        val retainedSlotIds = retained.mapTo(mutableSetOf()) { (slot, _) -> slot.id }
        // Clear incompatible choices before filling, including those originally made manually.
        // Reuse the audited manual slot mutation so the whole operation can be rolled back.
        for ((slot, _) in existing.filterNot { (slot, _) -> slot.id in retainedSlotIds }) {
            assignSlot(
                seasonId, eventId, slot.roleKey, slot.slotIndex,
                AssignSlotRequestDto(expectedParticipantId = slot.assignedParticipantId()), principal,
            )
        }
        // The entire calculation and all writes share the event lock of manual selection.
        for (choice in assignments.filterNot { it in alreadyAssigned }) {
            val index = WorkshopSelection.nextIndex(event, choice.roleKey, slotRepository.findByEventId(eventId))
            assignSlot(seasonId, eventId, choice.roleKey, index, AssignSlotRequestDto(participantId = choice.participantId), principal)
        }
        val assignedIds = assignments.mapTo(mutableSetOf()) { it.participantId }
        val unassigned = volunteers.filter { it.participantId !in assignedIds }.map { it.displayName }
        return WorkshopAllocationResponse(
            compositionService.getCompositionStateAfterMutation(seasonId, eventId, principal), unassigned,
        )
    }

    private fun workshopConflict(message: String): Nothing =
        throw ResponseStatusException(HttpStatus.CONFLICT, message)

    private fun recordSlotAudit(
        event: EventEntity,
        seasonId: UUID,
        eventId: UUID,
        actorUserId: UUID,
        roleKey: String,
        slotIndex: Int,
        participantId: UUID?,
        beforeSnapshot: Map<String, Any?>,
        actionType: AuditActionType,
    ) {
        val afterSlot = slotRepository.findByEventIdAndRoleKeyAndSlotIndex(eventId, roleKey, slotIndex)
        val afterSnapshot = AuditSnapshots.slotAssignment(afterSlot)
        val (beforeDiff, afterDiff) = AuditSnapshots.mapDiff(beforeSnapshot, afterSnapshot)
        if (beforeDiff == null || afterDiff == null) {
            return
        }
        auditRecorder.record(
            AuditRecordRequest(
                actionType = actionType,
                actorUserId = actorUserId,
                subjectSeasonParticipantId = afterSlot?.seasonParticipantId ?: beforeSlotSeasonParticipantId(beforeSnapshot),
                subjectEventParticipantId = afterSlot?.eventParticipantId ?: beforeSlotEventParticipantId(beforeSnapshot),
                troupeId = event.season.troupe.id,
                seasonId = seasonId,
                eventId = eventId,
                before = beforeDiff,
                after = afterDiff,
                metadata =
                    mapOf(
                        "roleKey" to roleKey,
                        "slotIndex" to slotIndex,
                        "participantId" to participantId?.toString(),
                    ),
            ),
        )
    }

    private fun beforeSlotSeasonParticipantId(beforeSnapshot: Map<String, Any?>): UUID? =
        beforeSnapshot["seasonParticipantId"]?.toString()?.let(UUID::fromString)

    private fun beforeSlotEventParticipantId(beforeSnapshot: Map<String, Any?>): UUID? =
        beforeSnapshot["eventParticipantId"]?.toString()?.let(UUID::fromString)

    private fun assignParticipant(
        event: EventEntity,
        seasonId: UUID,
        eventId: UUID,
        roleKey: String,
        slotIndex: Int,
        participantId: UUID,
        now: Instant,
    ) {
        val eligible =
            CompositionParticipantPool.loadEligibleParticipants(
                seasonId,
                eventId,
                seasonParticipantRepository,
                eventParticipantRepository,
                eventParticipantExclusionRepository,
                distinctUsers = event.manualSelection,
            )
        val eligibleRow = resolveAssignee(seasonId, eventId, participantId, eligible)

        val availabilityIndex =
            availabilityRepository.findByEvent_Id(eventId).toAvailabilityIndex()
        val pool =
            CompositionParticipantPool.buildRolePool(
                eligible = eligible,
                availabilityIndex = availabilityIndex,
                roleKey = roleKey,
                excluded = emptySet(),
            )
        if (pool.none { it.participantId == participantId }) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Participant non éligible pour ce rôle")
        }

        val sameRoleConflict =
            slotRepository
                .findByEventId(eventId)
                .any { slot ->
                    slot.roleKey == roleKey &&
                        slot.slotIndex != slotIndex &&
                        slot.assignedParticipantId() == participantId
                }
        if (sameRoleConflict) {
            throw ResponseStatusException(
                HttpStatus.CONFLICT,
                "Ce participant occupe déjà un autre slot pour ce rôle",
            )
        }

        val slotEntity =
            slotRepository.findByEventIdAndRoleKeyAndSlotIndex(eventId, roleKey, slotIndex)
                ?: slotRepository.save(
                    EventCompositionSlotEntity(
                        eventId = eventId,
                        roleKey = roleKey,
                        slotIndex = slotIndex,
                    ),
                )
        val previousAssigneeId = slotEntity.assignedParticipantId()
        slotEntity.setAssignee(eligibleRow)
        if (previousAssigneeId != participantId) {
            slotEntity.participationStatus = SlotParticipationStatus.PENDING
        }
        slotEntity.updatedAt = now
        slotRepository.save(slotEntity)
    }

    private fun clearSlot(
        eventId: UUID,
        roleKey: String,
        slotIndex: Int,
        now: Instant,
    ): Boolean {
        val slotEntity = slotRepository.findByEventIdAndRoleKeyAndSlotIndex(eventId, roleKey, slotIndex)
        if (slotEntity != null) {
            if (!slotEntity.hasAssignee()) {
                return false
            }
            slotEntity.clearAssignee()
            slotEntity.participationStatus = SlotParticipationStatus.PENDING
            slotEntity.updatedAt = now
            slotRepository.save(slotEntity)
            return true
        }
        return false
    }

    private fun sameRoleAssignedParticipantIds(
        eventId: UUID,
        roleKey: String,
        editingSlotIndex: Int?,
        workshopRoster: List<CompositionEligibleParticipant>,
    ): Set<UUID> {
        val assigned = slotRepository
            .findByEventId(eventId)
            .filter { slot ->
                slot.roleKey == roleKey &&
                    slot.hasAssignee() &&
                    (editingSlotIndex == null || slot.slotIndex != editingSlotIndex)
            }
        val excluded = assigned.mapNotNullTo(mutableSetOf()) { it.assignedParticipantId() }
        if (workshopRoster.isEmpty() || assigned.isEmpty()) return excluded

        // A roster merge can change which participant row represents an already assigned user.
        val rosterIds = workshopRoster.mapTo(mutableSetOf()) { it.participantId }
        val users = mutableSetOf<UUID>()
        val missing = assigned.filter { it.assignedParticipantId() !in rosterIds }
        if (missing.isNotEmpty()) {
            val seasonIds = missing.mapNotNull { it.seasonParticipantId }
            val eventIds = missing.mapNotNull { it.eventParticipantId }
            seasonParticipantRepository.findAllById(seasonIds).mapNotNullTo(users) {
                it.user?.id ?: it.troupeMembership?.user?.id
            }
            eventParticipantRepository.findAllById(eventIds).forEach {
                it.seasonParticipant?.id?.let(excluded::add)
                (it.user?.id ?: it.seasonParticipant?.user?.id ?: it.seasonParticipant?.troupeMembership?.user?.id)?.let(users::add)
            }
        }
        workshopRoster.filter { it.userId in users }.mapTo(excluded) { it.participantId }
        return excluded
    }

    private fun assignedRoleKeysByParticipant(eventId: UUID): Map<UUID, List<String>> =
        slotRepository
            .findByEventId(eventId)
            .filter { it.hasAssignee() }
            .groupBy { it.assignedParticipantId()!! }
            .mapValues { (_, slots) -> slots.map { it.roleKey }.distinct().sorted() }

    private fun resolveAssignee(
        seasonId: UUID,
        eventId: UUID,
        participantId: UUID,
        eligible: List<CompositionEligibleParticipant>,
    ): CompositionEligibleParticipant {
        eligible.firstOrNull { it.participantId == participantId }?.let { return it }

        val eventRow =
            eventParticipantRepository.findByIdAndEvent_Id(participantId, eventId)
                ?: throw ResponseStatusException(HttpStatus.CONFLICT, "Participant inconnu pour cet événement")

        eventRow.user?.id?.let { userId ->
            eligible.firstOrNull { it.userId == userId }?.let { return it }
        }

        return CompositionEligibleParticipant(
            eventRow.id,
            eventRow.user?.id,
            eventRow.displayName,
            CompositionParticipantSource.EVENT,
        )
    }

    private fun requireManageComposition(
        eventId: UUID,
        seasonId: UUID,
        principal: SessionUserPrincipal,
    ) {
        if (!organizerAccess.canManageComposition(eventId, seasonId, principal)) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé")
        }
    }

    private fun loadAuthorizedEvent(
        seasonId: UUID,
        eventId: UUID,
        principal: SessionUserPrincipal,
        forUpdate: Boolean = false,
    ): EventEntity {
        val season =
            seasonRepository
                .findById(seasonId)
                .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Saison inconnue") }
        troupeAccess.requireActiveMember(principal, season.troupe.id)
        val event = if (forUpdate) {
            eventRepository.findForPublicationUpdate(seasonId, eventId)
        } else {
            eventRepository.findById(eventId).orElse(null)
        }
        if (event == null || event.season.id != seasonId) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Événement inconnu")
        }
        EventDrawEligibility.requireSelectionMode(event)
        return event
    }
}
