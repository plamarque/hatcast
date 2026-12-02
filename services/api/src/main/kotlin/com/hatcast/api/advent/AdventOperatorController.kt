package com.hatcast.api.advent

import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.troupe.TroupeMembershipService
import jakarta.servlet.http.HttpServletRequest
import org.springframework.core.env.Environment
import org.springframework.http.HttpStatus
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.util.UUID

@RestController
@RequestMapping("/v1/advent/operator-metrics")
class AdventOperatorController(private val environment: Environment, private val memberships: TroupeMembershipService, private val metrics: AdventOperatorMetrics) {
    @GetMapping
    fun read(@AuthenticationPrincipal principal: SessionUserPrincipal, request: HttpServletRequest): OperatorSnapshot {
        val operator = try { UUID.fromString(environment.getProperty("hatcast.advent.analytics-operator-id", "")) }
            catch (_: IllegalArgumentException) { throw ResponseStatusException(HttpStatus.NOT_FOUND) }
        if (principal.userId != operator || request.getSession(false)?.getAttribute("hatcast.auth.verified-email") != true)
            throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val troupe = try { UUID.fromString(environment.getProperty("hatcast.advent.troupe-id", "")) }
            catch (_: IllegalArgumentException) { throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE) }
        memberships.requireActiveMemberMembership(principal.userId, troupe)
        val excluded = try { environment.getProperty("hatcast.advent.excluded-user-ids", "").split(',').map { UUID.fromString(it.trim()) }.toSet() }
            catch (_: IllegalArgumentException) { throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE) }
        if (excluded.size != 2) throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE)
        return metrics.snapshot(troupe, excluded)
    }
}
