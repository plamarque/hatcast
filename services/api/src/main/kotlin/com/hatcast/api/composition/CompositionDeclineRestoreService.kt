package com.hatcast.api.composition

import com.hatcast.api.audit.AuditActionType
import com.hatcast.api.audit.AuditEventRecorder
import com.hatcast.api.audit.AuditRecordRequest
import com.hatcast.api.audit.AuditSnapshots
import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.composition.dto.CompositionResponseDto
import com.hatcast.api.event.EventDrawEligibility
import com.hatcast.api.event.EventEntity
import com.hatcast.api.event.EventRepository
import com.hatcast.api.event.RoleTemplates
import com.hatcast.api.organizer.OrganizerAccessRules
import com.hatcast.api.availability.EventAvailabilityRepository
import com.hatcast.api.availability.toAvailabilityIndex
import com.hatcast.api.participant.EventParticipantExclusionRepository
import com.hatcast.api.participant.EventParticipantRepository
import com.hatcast.api.participant.SeasonParticipantRepository
import com.hatcast.api.participant.SeasonParticipantService
import com.hatcast.api.season.SeasonRepository
import com.hatcast.api.troupe.TroupeAccessService
import org.springframework.context.ApplicationEventPublisher
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.time.Instant
import java.util.UUID

@Service
class CompositionDeclineRestoreService(
    private val seasonRepository: SeasonRepository,
    private val eventRepository: EventRepository,
    private val compositionRepository: EventCompositionRepository,
    private val slotRepository: EventCompositionSlotRepository,
    private val declineRepository: EventCompositionDeclineRepository,
    private val seasonParticipantRepository: SeasonParticipantRepository,
    private val seasonParticipantService: SeasonParticipantService,
    private val eventParticipantRepository: EventParticipantRepository,
    private val eventParticipantExclusionRepository: EventParticipantExclusionRepository,
    private val availabilityRepository: EventAvailabilityRepository,
    private val organizerAccess: OrganizerAccessRules,
    private val troupeAccess: TroupeAccessService,
    private val compositionService: CompositionService,
    private val eventPublisher: ApplicationEventPublisher,
    private val auditRecorder: AuditEventRecorder,
    private val lifecycleAuditRecorder: CompositionLifecycleAuditRecorder,
    private val assignmentService: CompositionSlotAssignmentService,
) {
    @Transactional
    fun restoreDecline(
        seasonId: UUID,
        eventId: UUID,
        declineId: UUID,
        principal: SessionUserPrincipal,
        formulaId: UUID? = null,
    ): CompositionResponseDto {
        val event = loadAuthorizedEvent(seasonId, eventId, principal)
        requireManageComposition(eventId, seasonId, principal)
        WorkshopSelection.requireEditable(event)

        val composition =
            compositionRepository.findByEventIdForUpdate(eventId).orElse(null)
                ?: throw ResponseStatusException(HttpStatus.CONFLICT, "Composition verrouillée")
        if (composition.validatedAt == null) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Composition verrouillée")
        }

        val beforeLifecycle = lifecycleAuditRecorder.captureRawLifecycle(eventId, event.roleSlots, event.manualSelection)
        val decline =
            declineRepository.findById(declineId).orElseThrow {
                ResponseStatusException(HttpStatus.NOT_FOUND, "Retrait inconnu")
            }
        if (decline.eventId != eventId) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Retrait inconnu")
        }

        val normalizedSlots = RoleTemplates.normalize(event.roleSlots)
        val slots = slotRepository.findByEventId(eventId)
        val emptySlotIndex =
            if (event.manualSelection) WorkshopSelection.nextIndex(event, decline.roleKey, slots)
            else CompositionGapFillRules.firstEmptySlotIndexForRole(decline.roleKey, normalizedSlots, slots)
                ?: throw ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Aucun créneau vide pour ce rôle",
                )

        event.season.troupe.roleCatalog.requireRole(decline.roleKey)
        val declineParticipantId =
            decline.seasonParticipantId ?: decline.eventParticipantId
                ?: throw ResponseStatusException(HttpStatus.CONFLICT, "Retrait sans participant")

        val now = Instant.now()
        // Role polls use the existing roster. Synchronizing it here would change season statistics.
        if (!event.manualSelection) seasonParticipantService.ensureMembershipParticipants(event.season)
        val eligible =
            CompositionParticipantPool.loadEligibleParticipants(
                seasonId,
                eventId,
                seasonParticipantRepository,
                eventParticipantRepository,
                eventParticipantExclusionRepository,
                distinctUsers = event.manualSelection,
            )
        val eligibleRow = resolveAssignee(seasonId, eventId, declineParticipantId, eligible)
        ensureEligibleForRoleAssign(eventId, decline.roleKey, emptySlotIndex, eligibleRow, eligible)

        val candidate = assignmentService.getCandidates(
            seasonId, eventId, decline.roleKey, emptySlotIndex, formulaId, principal, restoringDeclineId = declineId,
        ).candidates.firstOrNull { it.participantId == eligibleRow.participantId }
        if (event.manualSelection && candidate == null) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Participant non éligible pour ce rôle")
        }
        val chanceAtRestore = candidate?.chancePercent

        val slotEntity =
            slotRepository.findByEventIdAndRoleKeyAndSlotIndex(
                eventId,
                decline.roleKey,
                emptySlotIndex,
            )
                ?: slotRepository.save(
                    EventCompositionSlotEntity(
                        eventId = eventId,
                        roleKey = decline.roleKey,
                        slotIndex = emptySlotIndex,
                    ),
                )
        val beforeSnapshot =
            mapOf(
                "roleKey" to decline.roleKey,
                "slotIndex" to decline.slotIndex,
                "seasonParticipantId" to decline.seasonParticipantId?.toString(),
                "eventParticipantId" to decline.eventParticipantId?.toString(),
                "participantId" to declineParticipantId.toString(),
                "participationStatus" to SlotParticipationStatus.DECLINED.name.lowercase(),
            )
        slotEntity.setAssignee(eligibleRow)
        slotEntity.selectionChancePercent = chanceAtRestore
        slotEntity.selectionChanceAt = now.takeIf { chanceAtRestore != null }
        slotEntity.selectionChanceSource = "manual".takeIf { EventDrawEligibility.allowsDraw(event) }
        slotEntity.participationStatus = SlotParticipationStatus.PENDING
        slotEntity.updatedAt = now
        slotRepository.save(slotEntity)

        declineRepository.delete(decline)
        composition.updatedAt = now
        compositionRepository.save(composition)

        auditRecorder.record(
            AuditRecordRequest(
                actionType = AuditActionType.DECLINE_RESTORED,
                actorUserId = principal.userId,
                subjectSeasonParticipantId = decline.seasonParticipantId,
                subjectEventParticipantId = decline.eventParticipantId,
                troupeId = event.season.troupe.id,
                seasonId = seasonId,
                eventId = eventId,
                before = beforeSnapshot,
                after = AuditSnapshots.slotAssignment(slotEntity),
                metadata =
                    mapOf(
                        "roleKey" to decline.roleKey,
                        "slotIndex" to emptySlotIndex,
                        "declineId" to declineId.toString(),
                    ),
            ),
        )

        eventPublisher.publishEvent(
            CompositionConfirmationRequestedEvent(
                eventId = eventId,
                seasonId = seasonId,
                actorUserId = principal.userId,
                assigneeParticipantIds = listOf(eligibleRow.participantId),
            ),
        )

        lifecycleAuditRecorder.recordIfChanged(event, seasonId, beforeLifecycle)
        return compositionService.getCompositionStateAfterMutation(seasonId, eventId, principal)
    }

    private fun ensureEligibleForRoleAssign(
        eventId: UUID,
        roleKey: String,
        slotIndex: Int,
        eligibleRow: CompositionEligibleParticipant,
        eligible: List<CompositionEligibleParticipant>,
    ) {
        val availabilityIndex =
            availabilityRepository.findByEvent_Id(eventId).toAvailabilityIndex()
        val pool =
            CompositionParticipantPool.buildRolePool(
                eligible = eligible,
                availabilityIndex = availabilityIndex,
                roleKey = roleKey,
                excluded = emptySet(),
            )
        if (pool.none { it.participantId == eligibleRow.participantId }) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Participant non éligible pour ce rôle")
        }

        val sameRoleConflict =
            slotRepository
                .findByEventId(eventId)
                .any { slot ->
                    slot.roleKey == roleKey &&
                        slot.slotIndex != slotIndex &&
                        slot.assignedParticipantId() == eligibleRow.participantId
                }
        if (sameRoleConflict) {
            throw ResponseStatusException(
                HttpStatus.CONFLICT,
                "Ce participant occupe déjà un autre slot pour ce rôle",
            )
        }
    }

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
    ): EventEntity {
        val season =
            seasonRepository
                .findById(seasonId)
                .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Saison inconnue") }
        troupeAccess.requireActiveMember(principal, season.troupe.id)
        val event =
            eventRepository.findForPublicationUpdate(seasonId, eventId)
                ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Événement inconnu")
        com.hatcast.api.event.EventDrawEligibility.requireSelectionAvailable(event)
        return event
    }
}
