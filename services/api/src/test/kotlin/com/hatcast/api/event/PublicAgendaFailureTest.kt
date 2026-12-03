package com.hatcast.api.event

import com.hatcast.api.config.ApiExceptionHandler
import com.hatcast.api.troupe.TroupeEntity
import com.hatcast.api.troupe.TroupeRepository
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.mock
import org.mockito.kotlin.whenever
import org.springframework.dao.DataAccessResourceFailureException
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import org.springframework.test.web.servlet.setup.MockMvcBuilders
import java.time.Clock
import java.time.Instant
import java.time.ZoneOffset
import java.util.UUID

class PublicAgendaFailureTest {
    @Test
    fun `database failure is an HTTP error rather than an empty success`() {
        val events = mock<EventRepository>()
        whenever(events.findPublicAgenda(any(), any(), any(), any(), any(), any(), any(), any()))
            .thenThrow(DataAccessResourceFailureException("database unavailable"))
        val troupes = mock<TroupeRepository>()
        whenever(troupes.findBySlugAndListedInDirectoryTrueAndIsDemoFalse("fictive"))
            .thenReturn(TroupeEntity(id = UUID.randomUUID(), slug = "fictive", name = "Fictive"))
        val service = PublicAgendaService(
            events,
            troupes,
            Clock.fixed(Instant.parse("2032-01-03T11:00:00Z"), ZoneOffset.UTC),
        )
        MockMvcBuilders.standaloneSetup(PublicAgendaController(service))
            .setControllerAdvice(ApiExceptionHandler())
            .build()
            .perform(get("/v1/public/troupes/fictive/agenda"))
            .andExpect(status().isServiceUnavailable)
            .andExpect(jsonPath("$.events").doesNotExist())
    }
}
