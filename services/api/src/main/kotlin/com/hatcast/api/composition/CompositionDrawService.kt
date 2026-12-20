package com.hatcast.api.composition

import com.hatcast.api.audit.AuditActionType
import com.hatcast.api.audit.AuditEventRecorder
import com.hatcast.api.audit.AuditRecordRequest
import com.hatcast.api.audit.AuditSnapshots
import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.availability.AvailabilityChanceCalculator
import com.hatcast.api.availability.AvailabilityRoleRules
import com.hatcast.api.availability.EventAvailabilityIndex
import com.hatcast.api.availability.EventAvailabilityRepository
import com.hatcast.api.availability.draw.DrawWeightPipeline
import com.hatcast.api.availability.toAvailabilityIndex
import com.hatcast.api.composition.dto.CompositionDrawResponseDto
import com.hatcast.api.composition.dto.CompositionDrawStepCandidateDto
import com.hatcast.api.composition.dto.CompositionDrawStepDto
import com.hatcast.api.composition.dto.CompositionResponseDto
import com.hatcast.api.composition.dto.DrawCompositionRequestDto
import com.hatcast.api.event.EventEntity
import com.hatcast.api.event.EventDrawEligibility
import com.hatcast.api.event.EventRepository
import com.hatcast.api.event.RoleTemplates
import com.hatcast.api.event.SpectacleCategory
import com.hatcast.api.organizer.OrganizerAccessRules
import com.hatcast.api.participant.EventParticipantExclusionRepository
import com.hatcast.api.participant.EventParticipantRepository
import com.hatcast.api.participant.SeasonParticipantRepository
import com.hatcast.api.participant.SeasonParticipantService
import com.hatcast.api.season.SeasonRepository
import com.hatcast.api.draw.DrawPolicyResolutionService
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
import kotlin.random.Random

@Service
class CompositionDrawService(
    private val seasonRepository: SeasonRepository,
    private val eventRepository: EventRepository,
    private val compositionRepository: EventCompositionRepository,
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
    private val eventPublisher: ApplicationEventPublisher,
    private val drawChanceSnapshots: CompositionDrawChanceSnapshotService,
    private val roleChanceBaselines: RoleChanceBaselineCaptureService,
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
        body: DrawCompositionRequestDto?,
    ): DrawWeightPipeline =
        drawWeightPipelineProvider.getIfAvailable()
            ?: drawPolicyResolutionService
                .resolveForEvent(
                    event = event,
                    requestedFormulaId = body?.formulaId,
                    validateForDraw = true,
                ).pipeline
    @Transactional
    fun drawComposition(
        seasonId: UUID,
        eventId: UUID,
        body: DrawCompositionRequestDto?,
        principal: SessionUserPrincipal,
        random: Random = Random.Default,
    ): CompositionDrawResponseDto {
        val event = loadAuthorizedEvent(seasonId, eventId, principal)
        if (!organizerAccess.canManageComposition(eventId, seasonId, principal)) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé")
        }

        EventDrawEligibility.requireDraw(event)

        val drawPipeline = resolveDrawPipeline(event, body)
        val mode = parseDrawMode(body?.mode)
        val normalizedSlots = RoleTemplates.normalize(event.roleSlots)
        val requiredRoles = com.hatcast.api.draw.DrawRolePriority.forEvent(
            event.season.troupe, AvailabilityRoleRules.rolesRequiredForEvent(normalizedSlots),
        )
        requiredRoles.forEach { event.season.troupe.roleCatalog.requireRole(it) }

        val composition =
            compositionRepository.findByEventIdForUpdate(eventId).orElse(null)
        val isLocked = composition?.validatedAt != null
        if (isLocked) {
            if (mode != DrawMode.FILL_EMPTY) {
                throw ResponseStatusException(HttpStatus.CONFLICT, "Composition verrouillée")
            }
            val existingSlots = slotRepository.findByEventId(eventId)
            if (!CompositionGapFillRules.hasEmptyRequiredSlot(normalizedSlots, existingSlots)) {
                throw ResponseStatusException(HttpStatus.CONFLICT, "Composition verrouillée")
            }
        }

        val now = Instant.now()
        val beforeLifecycle = lifecycleAuditRecorder.captureRawLifecycle(eventId, event.roleSlots)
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

        seasonParticipantService.ensureMembershipParticipants(event.season)
        val eligible =
            CompositionParticipantPool.loadEligibleParticipants(
                seasonId,
                eventId,
                seasonParticipantRepository,
                eventParticipantRepository,
                eventParticipantExclusionRepository,
            )
        val availabilityIndex =
            availabilityRepository.findByEvent_Id(eventId).toAvailabilityIndex()
        val historyCounts =
            selectionHistory.pastSelectionCountByParticipantAndRole(
                event,
                SelectionHistoryMode.OPERATIONAL,
            )

        val allSlots = slotRepository.findByEventId(eventId)
        val beforeDrawSnapshot = AuditSnapshots.drawAssignments(allSlots)
        val slotsByRole =
            allSlots
                .filter { slot ->
                    val count = normalizedSlots[slot.roleKey] ?: 0
                    slot.slotIndex in 0 until count
                }.groupBy { it.roleKey }

        val eligibleById = eligible.associateBy { it.participantId }
        val genderByParticipantId =
            participantGenderResolver.resolveByParticipantIds(
                eventId,
                eligible.map { it.participantId }.toSet(),
            )
        val avatarByParticipantId =
            participantAvatarResolver.resolveByParticipantIds(eventId, eligible.map { it.participantId }.toSet())
        val openingCrossRoleExcluded =
            allSlots.mapNotNull { it.assignedParticipantId() }.toMutableSet()
        // Seed from all pre-existing assignees so roles drawn earlier in priority order still
        // exclude participants already placed on roles processed later (e.g. player before dj).
        val crossRoleExcluded = openingCrossRoleExcluded.toMutableSet()
        val steps = mutableListOf<CompositionDrawStepDto>()
        val newlyAssignedParticipantIds = mutableListOf<UUID>()
        val slotsToPersist = mutableListOf<EventCompositionSlotEntity>()
        // Last draw step wins when the same participant appears in multiple slots for one role.
        val snapshotAccumulator = linkedMapOf<Pair<String, UUID>, DrawChanceSnapshotInput>()
        // Roles whose existing snapshot rows are safe to replace (fully cleared and redrawn).
        val fullyRedrawnRoleKeys = mutableSetOf<String>()
        val recapturedRoleKeys = mutableSetOf<String>()

        captureOpeningDrawSnapshots(
            event = event,
            requiredRoles = requiredRoles,
            normalizedSlots = normalizedSlots,
            eligible = eligible,
            availabilityIndex = availabilityIndex,
            historyCounts = historyCounts,
            crossRoleExcluded = openingCrossRoleExcluded,
            snapshotAccumulator = snapshotAccumulator,
            categorySlug = SpectacleCategory.slug(event),
            drawPipeline = drawPipeline,
        )

        for (roleKey in requiredRoles) {
            val requiredCount = normalizedSlots[roleKey] ?: 0
            if (requiredCount <= 0) continue

            val roleSlots = slotsByRole[roleKey].orEmpty().associateBy { it.slotIndex }
            val filledCount = (0 until requiredCount).count { roleSlots[it]?.hasAssignee() == true }
            val isFullRedraw =
                mode == DrawMode.FULL && filledCount >= requiredCount
            if (isFullRedraw) {
                fullyRedrawnRoleKeys.add(roleKey)
            }

            if (isFullRedraw) {
                for (index in 0 until requiredCount) {
                    roleSlots[index]?.let { slot ->
                        slot.assignedParticipantId()?.let { participantId ->
                            if (!isAssignedOnAnotherRole(participantId, roleKey, allSlots)) {
                                crossRoleExcluded.remove(participantId)
                            }
                        }
                        if (slot.hasAssignee()) {
                            slot.clearAssignee()
                            slot.updatedAt = now
                            slotsToPersist.add(slot)
                        }
                    }
                }
            }

            val withinRoleExcluded = mutableSetOf<UUID>()
            if (!isFullRedraw) {
                for (index in 0 until requiredCount) {
                    roleSlots[index]?.assignedParticipantId()?.let {
                        withinRoleExcluded.add(it)
                        crossRoleExcluded.add(it)
                    }
                }
            }

            val indicesToFill =
                when {
                    mode == DrawMode.FILL_EMPTY ->
                        (0 until requiredCount).filter { roleSlots[it]?.hasAssignee() != true }
                    isFullRedraw -> (0 until requiredCount).toList()
                    else -> (0 until requiredCount).filter { roleSlots[it]?.hasAssignee() != true }
                }

            val pastByParticipant =
                selectionHistory.pastSelectionCountByParticipant(historyCounts, roleKey)
            val categorySlug = SpectacleCategory.slug(event)

            for (slotIndex in indicesToFill) {
                val pool =
                    CompositionParticipantPool.buildRolePool(
                        eligible = eligible,
                        availabilityIndex = availabilityIndex,
                        roleKey = roleKey,
                        excluded = crossRoleExcluded + withinRoleExcluded,
                    )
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
                val weighted =
                    AvailabilityChanceCalculator.toWeightedCandidates(
                        pool.map {
                            AvailabilityChanceCalculator.Candidate(
                                participantId = it.participantId,
                                displayName = it.displayName,
                                avatarUrl = null,
                            )
                        },
                        requiredCount,
                        pastByParticipant,
                        roleKey = roleKey,
                        pipeline = drawPipeline,
                        categorySlug = categorySlug,
                        playedSameRoleOnImmediatePredecessorByParticipant = replayInputs.byParticipant,
                        immediatePredecessorTitle = replayInputs.predecessorTitle,
                        immediatePredecessorStartsAt = replayInputs.predecessorStartsAt,
                        unfulfilledRoleRequestCountByParticipant = unfulfilledCounts,
                    )
                val scored =
                    AvailabilityChanceCalculator.scoreCandidates(
                        pool.map {
                            AvailabilityChanceCalculator.Candidate(
                                it.participantId,
                                it.displayName,
                                null,
                            )
                        },
                        requiredCount,
                        pastByParticipant,
                        roleKey = roleKey,
                        pipeline = drawPipeline,
                        categorySlug = categorySlug,
                        playedSameRoleOnImmediatePredecessorByParticipant = replayInputs.byParticipant,
                        immediatePredecessorTitle = replayInputs.predecessorTitle,
                        immediatePredecessorStartsAt = replayInputs.predecessorStartsAt,
                        unfulfilledRoleRequestCountByParticipant = unfulfilledCounts,
                    )
                val baselineAt = Instant.now()
                val drawResult = AvailabilityChanceCalculator.performWeightedDraw(weighted, random)

                if (drawResult == null) {
                    steps.add(
                        CompositionDrawStepDto(
                            roleKey = roleKey,
                            slotIndex = slotIndex,
                            candidates =
                                scored.map {
                                    CompositionDrawStepCandidateDto(
                                        participantId = it.participantId,
                                        displayName = it.displayName,
                                        chancePercent = it.chancePercent,
                                        weight = it.weight,
                                        avatarUrl = avatarByParticipantId[it.participantId],
                                        gender =
                                            genderByParticipantId[it.participantId]
                                                ?: "non_specified",
                                    )
                                },
                            selectedParticipantId = null,
                            randomValue = null,
                            totalWeight = weighted.sumOf { it.weight },
                        ),
                    )
                    continue
                }

                // The role reference covers every available volunteer for the role.
                // Actual draw steps still use the excluded pool and keep their own chance.
                if (recapturedRoleKeys.add(roleKey)) {
                    val referencePool = CompositionParticipantPool.buildRolePool(
                        eligible = eligible,
                        availabilityIndex = availabilityIndex,
                        roleKey = roleKey,
                        excluded = emptySet(),
                    )
                    val referenceReplayInputs = DrawImmediateReplaySupport.replayInputsForRolePool(
                        pipeline = drawPipeline, event = event, roleKey = roleKey, pool = referencePool,
                        replayService = immediatePredecessorRoleReplayService,
                    )
                    val referenceUnfulfilled = DrawRoleRequestSupport.unfulfilledCountsForRolePool(
                        pipeline = drawPipeline, event = event, roleKey = roleKey, pool = referencePool,
                        roleRequestService = unfulfilledRoleRequestService,
                    )
                    val reference = AvailabilityChanceCalculator.scoreCandidates(
                        referencePool.map { AvailabilityChanceCalculator.Candidate(it.participantId, it.displayName, null) },
                        requiredCount, pastByParticipant, roleKey = roleKey, pipeline = drawPipeline,
                        categorySlug = categorySlug,
                        playedSameRoleOnImmediatePredecessorByParticipant = referenceReplayInputs.byParticipant,
                        immediatePredecessorTitle = referenceReplayInputs.predecessorTitle,
                        immediatePredecessorStartsAt = referenceReplayInputs.predecessorStartsAt,
                        unfulfilledRoleRequestCountByParticipant = referenceUnfulfilled,
                    )
                    val roleBaseline = RoleChanceBaselineCaptureService.Prepared(
                        mapOf(roleKey to reference.map { it.participantId to it.chancePercent }), baselineAt,
                    )
                    roleChanceBaselines.replaceAfterDraw(eventId, roleKey, roleBaseline)
                }
                val selectedId = drawResult.selected.participantId
                val selectedParticipant =
                    eligibleById[selectedId]
                        ?: throw ResponseStatusException(
                            HttpStatus.CONFLICT,
                            "Participant non éligible pour ce rôle",
                        )
                val slotEntity =
                    roleSlots[slotIndex]
                        ?: EventCompositionSlotEntity(
                            eventId = eventId,
                            roleKey = roleKey,
                            slotIndex = slotIndex,
                        )
                slotEntity.setAssignee(selectedParticipant)
                slotEntity.selectionChancePercent = kotlin.math.round(100.0 * drawResult.selected.weight / drawResult.totalWeight).toInt()
                slotEntity.selectionChanceAt = now.takeIf { slotEntity.selectionChancePercent != null }
                slotEntity.selectionChanceSource = "draw"
                slotEntity.participationStatus = SlotParticipationStatus.PENDING
                slotEntity.updatedAt = now
                slotsToPersist.add(slotEntity)

                withinRoleExcluded.add(selectedId)
                crossRoleExcluded.add(selectedId)
                newlyAssignedParticipantIds.add(selectedId)

                steps.add(
                    CompositionDrawStepDto(
                        roleKey = roleKey,
                        slotIndex = slotIndex,
                        candidates =
                            scored.map {
                                CompositionDrawStepCandidateDto(
                                    participantId = it.participantId,
                                    displayName = it.displayName,
                                    chancePercent = it.chancePercent,
                                    weight = it.weight,
                                    avatarUrl = avatarByParticipantId[it.participantId],
                                    gender =
                                        genderByParticipantId[it.participantId]
                                            ?: "non_specified",
                                )
                            },
                        selectedParticipantId = selectedId,
                        randomValue = drawResult.randomValue,
                        totalWeight = drawResult.totalWeight,
                    ),
                )
            }
        }

        if (slotsToPersist.isNotEmpty()) {
            slotRepository.saveAll(slotsToPersist.distinctBy { it.id })
            val afterDrawSnapshot = AuditSnapshots.drawAssignments(slotRepository.findByEventId(eventId))
            auditRecorder.record(
                AuditRecordRequest(
                    actionType = AuditActionType.COMPOSITION_DRAW_COMPLETED,
                    actorUserId = principal.userId,
                    troupeId = event.season.troupe.id,
                    seasonId = seasonId,
                    eventId = eventId,
                    before = beforeDrawSnapshot,
                    after = afterDrawSnapshot,
                ),
            )
        }

        // Record provenance even when the first draw produced no assignment.
        roleChanceBaselines.persist(eventId, null, emptySet(), composition == null)
        val snapshotRows = snapshotAccumulator.values.toList()
        when (mode) {
            DrawMode.FULL ->
                drawChanceSnapshots.replaceForFullDraw(eventId, fullyRedrawnRoleKeys, snapshotRows, now)
            DrawMode.FILL_EMPTY -> drawChanceSnapshots.upsertForFillEmpty(eventId, snapshotRows, now)
        }

        compositionRow.updatedAt = now
        compositionRepository.save(compositionRow)

        if (isLocked && newlyAssignedParticipantIds.isNotEmpty()) {
            eventPublisher.publishEvent(
                CompositionConfirmationRequestedEvent(
                    eventId = eventId,
                    seasonId = seasonId,
                    actorUserId = principal.userId,
                    assigneeParticipantIds = newlyAssignedParticipantIds.distinct(),
                ),
            )
        }

        val compositionResponse =
            compositionService.getCompositionStateAfterMutation(seasonId, eventId, principal)
        lifecycleAuditRecorder.recordIfChanged(event, seasonId, beforeLifecycle)
        return CompositionDrawResponseDto(composition = compositionResponse, steps = steps)
    }

    private fun loadAuthorizedEvent(
        seasonId: UUID,
        eventId: UUID,
        principal: SessionUserPrincipal,
    ): EventEntity {
        val season =
            seasonRepository
                .findById(seasonId)
                .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Saison inconnue") }
        troupeAccess.requireActiveMember(principal, season.troupe.id)
        val event =
            eventRepository
                .findById(eventId)
                .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Événement inconnu") }
        if (event.season.id != seasonId) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Événement inconnu")
        }
        return event
    }

    /**
     * True when [participantId] still holds a slot on a role other than [roleKeyBeingRedrawn].
     * Used before un-excluding assignees cleared by a full role redraw — manual multi-role stacks
     * must stay cross-role excluded so auto-draw never re-picks the same person twice.
     */
    private fun isAssignedOnAnotherRole(
        participantId: UUID,
        roleKeyBeingRedrawn: String,
        slots: List<EventCompositionSlotEntity>,
    ): Boolean =
        slots.any { slot ->
            slot.hasAssignee() &&
                slot.assignedParticipantId() == participantId &&
                slot.roleKey != roleKeyBeingRedrawn
        }

    private enum class DrawMode {
        FULL,
        FILL_EMPTY,
    }

    private fun parseDrawMode(raw: String?): DrawMode =
        when (raw?.trim()?.lowercase()) {
            null, "", "full" -> DrawMode.FULL
            "fillempty", "fill_empty", "fill-empty" -> DrawMode.FILL_EMPTY
            else -> throw ResponseStatusException(HttpStatus.BAD_REQUEST, "mode de tirage invalide")
        }

    /**
     * Freeze % for every role at draw opening — before cross-role exclusions accumulate during
     * the same request (dj → mc → player order). Matches Dispos « Tous » fairness narrative.
     */
    private fun captureOpeningDrawSnapshots(
        event: EventEntity,
        requiredRoles: List<String>,
        normalizedSlots: Map<String, Int>,
        eligible: List<CompositionEligibleParticipant>,
        availabilityIndex: EventAvailabilityIndex,
        historyCounts: Map<Pair<UUID, String>, Int>,
        crossRoleExcluded: Set<UUID>,
        snapshotAccumulator: MutableMap<Pair<String, UUID>, DrawChanceSnapshotInput>,
        categorySlug: String,
        drawPipeline: DrawWeightPipeline,
    ) {
        for (roleKey in requiredRoles) {
            val requiredCount = normalizedSlots[roleKey] ?: 0
            if (requiredCount <= 0) {
                continue
            }
            val pool =
                CompositionParticipantPool.buildRolePool(
                    eligible = eligible,
                    availabilityIndex = availabilityIndex,
                    roleKey = roleKey,
                    excluded = crossRoleExcluded,
                )
            if (pool.isEmpty()) {
                continue
            }
            val pastByParticipant =
                selectionHistory.pastSelectionCountByParticipant(historyCounts, roleKey)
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
            val scored =
                AvailabilityChanceCalculator.scoreCandidates(
                    pool.map {
                        AvailabilityChanceCalculator.Candidate(
                            participantId = it.participantId,
                            displayName = it.displayName,
                            avatarUrl = null,
                        )
                    },
                    requiredCount,
                    pastByParticipant,
                    roleKey = roleKey,
                    pipeline = drawPipeline,
                    categorySlug = categorySlug,
                    playedSameRoleOnImmediatePredecessorByParticipant = replayInputs.byParticipant,
                    immediatePredecessorTitle = replayInputs.predecessorTitle,
                    immediatePredecessorStartsAt = replayInputs.predecessorStartsAt,
                    unfulfilledRoleRequestCountByParticipant = unfulfilledCounts,
                )
            for (candidate in scored) {
                snapshotAccumulator[roleKey to candidate.participantId] =
                    DrawChanceSnapshotInput(
                        roleKey = roleKey,
                        participantId = candidate.participantId,
                        chancePercent = candidate.chancePercent,
                        pastSelectionCount = candidate.pastSelectionCount,
                        requiredCount = requiredCount,
                        candidateCount = pool.size,
                    )
            }
        }
    }
}
