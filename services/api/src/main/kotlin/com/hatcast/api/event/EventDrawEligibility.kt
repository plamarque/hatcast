package com.hatcast.api.event

import org.springframework.http.HttpStatus
import org.springframework.web.server.ResponseStatusException

/** Effective event rule: group defaults cannot enable draw for other activities. */
object EventDrawEligibility {
    /** Legacy surveys without roles collect simple availability, including those written by an old server. */
    fun resolvedMode(event: EventEntity): String =
        if (event.eventNature == "SHOW" && event.participationMode == "SELECTION" && event.templateType == "survey" &&
            event.roleSlots.values.none { it > 0 }
        ) "AVAILABILITY" else event.participationMode

    /** Choice-based ordinary events collect wishes until the explicit selection workflow is enabled. */
    fun isRolePoll(event: EventEntity): Boolean =
        event.rolePoll && event.eventNature in setOf("EVENT", "STAGE", "TRAINING") && event.participationMode == "SELECTION"

    fun requireSelectionMode(event: EventEntity) {
        if (event.eventNature != "SHOW" && event.participationMode != "SELECTION" && event.simpleTeamCapacity == null) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Cet événement ne prévoit pas de sélection.")
        }
    }

    fun requireSelectionAvailable(event: EventEntity) {
        requireSelectionMode(event)
        if (isRolePoll(event) && !event.manualSelection) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Cet événement collecte uniquement des souhaits.")
        }
    }

    fun allowsDraw(event: EventEntity): Boolean =
        event.eventNature == "SHOW" && resolvedMode(event) == "SELECTION" && event.drawEnabled

    fun requireDraw(event: EventEntity) {
        if (!allowsDraw(event)) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Le tirage n’est pas disponible pour cet événement")
        }
    }
}
