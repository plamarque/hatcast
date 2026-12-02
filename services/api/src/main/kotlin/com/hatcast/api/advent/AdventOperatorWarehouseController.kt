package com.hatcast.api.advent

import com.hatcast.api.troupe.TroupeMembershipService
import org.springframework.core.env.Environment
import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.security.MessageDigest
import java.util.UUID

/** Machine-only, read-only projection for a private warehouse source. Disabled without a dedicated secret. */
@RestController
@RequestMapping("/v1/advent/operator-warehouse")
class AdventOperatorWarehouseController(private val environment: Environment, private val metrics: AdventOperatorMetrics, private val memberships: TroupeMembershipService) {
    @GetMapping
    fun read(@RequestHeader(value = "Authorization", required = false) authorization: String?): Map<String, List<Map<String, Any?>>> {
        val token = environment.getProperty("hatcast.advent.analytics-source-token", "")
        val supplied = authorization?.removePrefix("Bearer ") ?: ""
        if (!token.matches(Regex("[0-9a-f]{64}")) || authorization != "Bearer $supplied" ||
            !MessageDigest.isEqual(token.toByteArray(Charsets.UTF_8), supplied.toByteArray(Charsets.UTF_8)))
            throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val troupe = try { UUID.fromString(environment.getProperty("hatcast.advent.troupe-id", "")) }
            catch (_: IllegalArgumentException) { throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE) }
        val operator = try { UUID.fromString(environment.getProperty("hatcast.advent.analytics-operator-id", "")) }
            catch (_: IllegalArgumentException) { throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE) }
        memberships.requireActiveMemberMembership(operator, troupe)
        val excluded = try { environment.getProperty("hatcast.advent.excluded-user-ids", "").split(',').map { UUID.fromString(it.trim()) }.toSet() }
            catch (_: IllegalArgumentException) { throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE) }
        if (excluded.size != 2) throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE)
        return mapOf("rows" to warehouseRows(metrics.snapshot(troupe, excluded)))
    }
}

/** Stable keys prevent collisions across kinds and survive display-name changes. */
internal fun warehouseRows(snapshot: OperatorSnapshot): List<Map<String, Any?>> {
    val generatedAt = snapshot.generatedAt.toString()
    // A typed sentinel on non-applicable fields makes the first summary row sufficient
    // for schema discovery; consumers must filter by kind before interpreting values.
    fun row(values: Map<String, Any?>): Map<String, Any?> = mapOf(
        "row_id" to "", "kind" to "", "generated_at" to generatedAt,
        "active_members" to -1, "reminder_subscribers" to -1, "day" to -1,
        "respondents" to -1, "solved_revealed" to -1, "name" to "",
        "score" to -1, "days_answered" to -1, "longest_day_streak" to -1,
    ) + values
    val rows = mutableListOf(row(mapOf("row_id" to "summary", "kind" to "summary",
        "active_members" to snapshot.activeMembers, "reminder_subscribers" to snapshot.reminderSubscribers)))
    snapshot.days.forEach { rows.add(row(mapOf("row_id" to "day:${it.day}", "kind" to "day", "day" to it.day,
        "respondents" to it.respondents, "active_members" to it.activeMembers, "solved_revealed" to it.solvedRevealed))) }
    snapshot.players.forEach { rows.add(row(mapOf("row_id" to "player:${it.id}", "kind" to "player", "name" to it.name,
        "score" to it.score, "days_answered" to it.daysAnswered, "longest_day_streak" to it.longestDayStreak))) }
    return rows
}
