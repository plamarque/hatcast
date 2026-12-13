package com.hatcast.api.advent

import com.fasterxml.jackson.databind.ObjectMapper
import org.slf4j.LoggerFactory
import org.springframework.core.env.Environment
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component
import org.springframework.transaction.event.TransactionPhase
import org.springframework.transaction.event.TransactionalEventListener
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration
import java.time.Instant
import java.util.UUID
import java.util.concurrent.CompletableFuture

class AdventMetricsChanged

data class AdventPortraitAdopted(val userId: UUID, val awardedAt: Instant)

/** Best-effort publication after commit. No queue, replay, or application retry. */
@Component
class AdventPosthogPublisher(private val environment: Environment, private val metrics: AdventOperatorMetrics,
    private val transport: AdventPosthogTransport, private val clock: AdventRealClock) {
    private val log = LoggerFactory.getLogger(javaClass)

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    fun afterCommit(event: AdventMetricsChanged) { launch(::publishOnce) }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    fun afterPortraitCommit(event: AdventPortraitAdopted) = launch {
        transport.send(mapOf(
            "api_key" to environment.getProperty("hatcast.advent.posthog-project-token", ""),
            "batch" to listOf(mapOf(
                "event" to "advent_elf_portrait_adopted",
                "timestamp" to event.awardedAt.toString(),
                "properties" to mapOf("distinct_id" to event.userId.toString()),
            )),
        ))
    }

    /** Refresh after the Paris reveal boundary, independently of event delivery. */
    @Scheduled(cron = "0 1 0 * * *", zone = "Europe/Paris", scheduler = "adventReminderScheduler")
    fun dailyRefresh() {
        val date = clock.instant().atZone(java.time.ZoneId.of("Europe/Paris")).toLocalDate()
        if (date >= java.time.LocalDate.of(2026, 12, 1) && date <= java.time.LocalDate.of(2027, 1, 16)) launch(::publishOnce)
    }

    internal fun enabled(): Boolean {
        val profiles = environment.activeProfiles.toSet()
        if (profiles.any { it in setOf("test", "dev", "offline") }) return false
        if ("prod" !in profiles && !(profiles == setOf("cloud") && environment.getProperty("K_SERVICE") == "hatcast-v2")) return false
        return environment.getProperty("hatcast.advent.posthog-project-token", "").isNotBlank()
    }

    private fun launch(publish: () -> Unit) {
        try {
            if (!enabled()) return
            CompletableFuture.runAsync {
                try { publish() } catch (_: Exception) { log.warn("Advent analytics publication failed") }
            }
        } catch (_: Exception) {
            // Even executor/configuration failures must not change the committed game response.
            log.warn("Advent analytics publication not scheduled")
        }
    }

    internal fun publishOnce() {
        if (!enabled()) return
        val troupe = UUID.fromString(environment.getProperty("hatcast.advent.troupe-id", ""))
        val excluded = environment.getProperty("hatcast.advent.excluded-user-ids", "").split(',').map { UUID.fromString(it.trim()) }.toSet()
        require(excluded.size == 2)
        val snapshot = metrics.snapshot(troupe, excluded)
        val payload = adventPosthogBatch(snapshot, environment.getProperty("hatcast.advent.posthog-project-token", ""))
        transport.send(payload)

    }
}

/** One network call per publication; never retries or logs request contents. */
@Component
class AdventPosthogTransport(private val json: ObjectMapper) {
    private val http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build()
    fun send(payload: Map<String, Any>) {
        val request = HttpRequest.newBuilder(URI.create("https://eu.i.posthog.com/batch/"))
            .timeout(Duration.ofSeconds(10)).header("Content-Type", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload))).build()
        val response = http.send(request, HttpResponse.BodyHandlers.discarding())
        if (response.statusCode() !in 200..299) throw IllegalStateException("PostHog rejected snapshot")
    }
}

/** All rows share one snapshot ID. Never include answer choices or correctness. */
internal fun adventPosthogBatch(snapshot: OperatorSnapshot, token: String): Map<String, Any> {
    val snapshotId = UUID.randomUUID().toString()
    val rows = warehouseRows(snapshot)
    val batch = rows.map { row ->
        mapOf("event" to "advent_server_snapshot_row", "timestamp" to snapshot.generatedAt.toString(),
            "uuid" to UUID.randomUUID().toString(), "properties" to (row + mapOf(
                "snapshot_id" to snapshotId, "snapshot_rows" to rows.size,
                "distinct_id" to "hatcast-advent-private-snapshot", "$" + "process_person_profile" to false)))
    }
    return mapOf("api_key" to token, "batch" to batch)
}
