package com.hatcast.api.composition

import com.hatcast.api.event.EventEntity
import java.util.UUID
import org.springframework.http.HttpStatus
import org.springframework.web.server.ResponseStatusException

/** Slot indices are stable identifiers. Neither the highest index nor roleSlots measures occupancy. */
object WorkshopSelection {
    fun requireEditable(event: EventEntity) {
        if (event.manualSelection && event.archived) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "La sélection de cet événement archivé est en lecture seule.")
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
        if ((event.roleSlots[role] ?: 0) <= 0) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Ce souhait ne peut pas être retiré avec des personnes sélectionnées.")
        }
        val limit = event.roleCapacities[role]?.takeIf { it > 0 }
        if (limit != null && count > limit) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "La capacité de ce rôle serait dépassée.")
        }
    }
}

fun EventCompositionSlotEntity.isRequiredBy(event: EventEntity): Boolean =
    if (event.manualSelection) hasAssignee() else isRequiredBy(event.roleSlots)
