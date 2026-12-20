package com.hatcast.api.composition

import com.hatcast.api.audit.AuditEventRecorder
import com.hatcast.api.event.EventEntity
import com.hatcast.api.season.SeasonEntity
import com.hatcast.api.troupe.TroupeEntity
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.mock
import org.mockito.kotlin.verify
import org.mockito.kotlin.verifyNoInteractions
import org.mockito.kotlin.whenever
import org.springframework.context.ApplicationEventPublisher
import java.time.Instant
import java.util.Optional

class CompositionLifecycleAuditRecorderTest {
    @Test
    fun `last confirmed workshop withdrawal is audited without a vacancy notification`() {
        val troupe = TroupeEntity(id = java.util.UUID.randomUUID(), name = "Troupe", slug = "troupe")
        val season = SeasonEntity(troupe = troupe, title = "Saison", slug = "saison")
        val event = EventEntity(
            season = season, title = "Atelier", slug = "atelier", startsAt = Instant.now(),
            eventNature = "STAGE", rolePoll = true, manualSelection = true, roleSlots = mapOf("player" to 12),
        )
        val compositions = mock<EventCompositionRepository>()
        val slots = mock<EventCompositionSlotRepository>()
        val audit = mock<AuditEventRecorder>()
        val publisher = mock<ApplicationEventPublisher>()
        whenever(compositions.findById(event.id)).thenReturn(
            Optional.of(EventCompositionEntity(eventId = event.id, validatedAt = Instant.now())),
        )
        whenever(slots.findByEventId(event.id)).thenReturn(emptyList())
        val recorder = CompositionLifecycleAuditRecorder(compositions, slots, CompositionLifecycleService(), audit, publisher)
        recorder.recordIfChanged(event, season.id, CompositionLifecycle.COMPLETE)
        verify(audit).record(any())
        verifyNoInteractions(publisher)
    }
}
