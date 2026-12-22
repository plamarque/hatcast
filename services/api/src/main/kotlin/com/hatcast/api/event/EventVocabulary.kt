package com.hatcast.api.event

/** Resolve generated wording from the event nature, independently of its group's module. */
class EventVocabulary(val show: Boolean) {
    val event = if (show) "spectacle" else "événement"
    val newEvent = if (show) "nouveau spectacle" else "nouvel événement"
    val newEventTitle = newEvent.replaceFirstChar { it.uppercase() }
    val definiteEvent = if (show) "le spectacle" else "l’événement"
    val ofEvent = if (show) "du spectacle" else "de l’événement"
    val thisEvent = if (show) "ce spectacle" else "cet événement"
    val selection = if (show) "composition" else "sélection"
    val shortSelection = if (show) "compo" else "sélection"
    val choices = if (show) "Rôles" else "Choix"
    val eventTitle = event.replaceFirstChar { it.uppercase() }
    val selectionTitle = selection.replaceFirstChar { it.uppercase() }
    val shortSelectionTitle = shortSelection.replaceFirstChar { it.uppercase() }

    companion object {
        fun forEvent(event: EventEntity) = EventVocabulary(event.eventNature !in setOf("EVENT", "ANNOUNCEMENT", "STAGE", "TRAINING"))
    }
}
