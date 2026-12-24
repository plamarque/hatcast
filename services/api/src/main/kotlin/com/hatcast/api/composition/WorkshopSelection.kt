package com.hatcast.api.composition

import com.hatcast.api.event.EventEntity
import com.hatcast.api.event.EventDrawEligibility
import com.hatcast.api.audit.AuditActionType
import com.hatcast.api.audit.AuditEventRecorder
import com.hatcast.api.audit.AuditRecordRequest
import java.time.Instant
import java.util.UUID
import org.springframework.http.HttpStatus
import org.springframework.web.server.ResponseStatusException

/** Slot indices are stable identifiers. Neither the highest index nor roleSlots measures occupancy. */
object WorkshopSelection {
    /** Internal slot discriminator, never a choice or catalog definition. */
    const val SIMPLE_TEAM_SLOT = "role_simple_team"

    fun slotCounts(event: EventEntity): Map<String, Int> =
        event.simpleTeamCapacity?.let { mapOf(SIMPLE_TEAM_SLOT to it) } ?: com.hatcast.api.event.RoleTemplates.normalize(event.roleSlots)

    fun requireRole(event: EventEntity, role: String) {
        if (event.simpleTeamCapacity != null && role == SIMPLE_TEAM_SLOT) return
        event.season.troupe.roleCatalog.requireRole(role)
    }

    private fun capacity(event: EventEntity, role: String): Int? =
        if (role == SIMPLE_TEAM_SLOT) event.simpleTeamCapacity else event.roleCapacities[role]?.takeIf { it > 0 }

    fun requireEditable(event: EventEntity) {
        if ((EventDrawEligibility.isRolePoll(event) || event.simpleTeamCapacity != null) && event.archived) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "La sélection de cet événement archivé est en lecture seule.")
        }
    }

    fun activate(event: EventEntity, actorUserId: UUID, auditRecorder: AuditEventRecorder) {
        if (event.manualSelection) return
        event.manualSelection = true
        event.updatedAt = Instant.now()
        auditRecorder.record(
            AuditRecordRequest(
                actionType = AuditActionType.EVENT_UPDATED,
                actorUserId = actorUserId,
                troupeId = event.season.troupe.id,
                seasonId = event.season.id,
                eventId = event.id,
                before = mapOf("manualSelection" to false),
                after = mapOf("manualSelection" to true) + (event.simpleTeamCapacity?.let { mapOf("simpleTeamCapacity" to it) } ?: emptyMap()),
            ),
        )
    }

    /** Bounded roles expose every available position. Unlimited roles expose the next free index. */
    fun requireFreeIndex(event: EventEntity, role: String, index: Int, slots: List<EventCompositionSlotEntity>) {
        val taken = slots.filter { it.roleKey == role && it.hasAssignee() }.mapTo(mutableSetOf()) { it.slotIndex }
        requireCapacity(event, role, taken.size + 1)
        val limit = capacity(event, role)
        val free = if (limit == null) {
            listOf((0..taken.size).first { it !in taken })
        } else {
            (0 until limit).filter { it !in taken }.take(limit - taken.size)
        }
        if (index !in free) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Cette place a changé. Actualise la sélection.")
        }
    }

    fun checkAssignee(event: EventEntity, expected: UUID?, current: UUID?) {
        if (event.manualSelection && expected != null && expected != current) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "La personne affectée à cette place a changé.")
        }
    }

    fun checkOccupancy(event: EventEntity, slots: List<EventCompositionSlotEntity>) {
        slots.filter { it.hasAssignee() }.groupingBy { it.roleKey }.eachCount().forEach { (role, count) ->
            requireCapacity(event, role, count)
        }
    }

    /** Called under the event lock for both manual assignment and restore. */
    fun nextIndex(event: EventEntity, role: String, slots: List<EventCompositionSlotEntity>): Int {
        val taken = slots.filter { it.roleKey == role && it.hasAssignee() }.mapTo(mutableSetOf()) { it.slotIndex }
        requireCapacity(event, role, taken.size + 1)
        return (0..taken.size).first { it !in taken }
    }

    private fun requireCapacity(event: EventEntity, role: String, count: Int) {
        if ((slotCounts(event)[role] ?: 0) <= 0) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Ce souhait ne peut pas être retiré avec des personnes sélectionnées.")
        }
        val limit = capacity(event, role)
        if (limit != null && count > limit) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "La capacité de ce rôle serait dépassée.")
        }
    }
}

fun EventCompositionSlotEntity.isRequiredBy(event: EventEntity): Boolean =
    if (event.manualSelection) hasAssignee() else isRequiredBy(event.roleSlots)
