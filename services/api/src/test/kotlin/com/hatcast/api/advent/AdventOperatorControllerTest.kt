package com.hatcast.api.advent

import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.troupe.TroupeMembershipService
import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test
import org.mockito.Mockito.*
import org.springframework.mock.env.MockEnvironment
import org.springframework.mock.web.MockHttpServletRequest
import org.springframework.web.server.ResponseStatusException
import java.util.UUID

class AdventOperatorControllerTest {
    @Test fun `operator access is closed without identity and denies unverified or other users`() {
        val id = UUID.randomUUID()
        val environment = MockEnvironment()
        val memberships = mock(TroupeMembershipService::class.java)
        val metrics = mock(AdventOperatorMetrics::class.java)
        val controller = AdventOperatorController(environment, memberships, metrics)
        val request = MockHttpServletRequest()
        val principal = SessionUserPrincipal(id, "fixture", null, "fixture@example.test")
        assertEquals(404, assertThrows(ResponseStatusException::class.java) { controller.read(principal, request) }.statusCode.value())
        environment.setProperty("hatcast.advent.analytics-operator-id", id.toString())
        assertEquals(404, assertThrows(ResponseStatusException::class.java) { controller.read(principal, request) }.statusCode.value())
        request.session!!.setAttribute("hatcast.auth.verified-email", true)
        val other = SessionUserPrincipal(UUID.randomUUID(), "other", null, "other@example.test")
        assertEquals(404, assertThrows(ResponseStatusException::class.java) { controller.read(other, request) }.statusCode.value())
        verifyNoInteractions(memberships, metrics)
    }
}
