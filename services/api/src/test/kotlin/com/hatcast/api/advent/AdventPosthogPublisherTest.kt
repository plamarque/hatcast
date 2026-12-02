package com.hatcast.api.advent

import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test
import org.mockito.Mockito.*
import org.springframework.mock.env.MockEnvironment
import java.time.Instant
import java.util.UUID

class AdventPosthogPublisherTest {
    private val a = UUID.randomUUID(); private val b = UUID.randomUUID(); private val troupe = UUID.randomUUID()
    private fun snapshot() = OperatorSnapshot(Instant.parse("2026-12-02T12:00:00Z"), 1, 0,
        listOf(OperatorDay(1, 1, 1, null)), listOf(OperatorPlayer(a, "Fictif", 11, 1, 1)))
    private fun env(profile: String) = MockEnvironment().apply {
        setActiveProfiles(profile)
        setProperty("hatcast.advent.troupe-id", troupe.toString())
        setProperty("hatcast.advent.excluded-user-ids", "$a,$b")
        setProperty("hatcast.advent.posthog-project-token", "fictional-token")
    }
    @Test fun `batch is bounded and does not expose pending correctness or choices`() {
        val batch = adventPosthogBatch(snapshot(), "fictional-token")
        val events = batch["batch"] as List<*>
        assertEquals(3, events.size)
        assertFalse(batch.toString().contains("correctChoice"))
        assertFalse(batch.toString().contains("choice="))
        assertFalse(batch.toString().contains("correct="))
        assertTrue(batch.toString().contains("snapshot_rows=3"))
    }
    @Test fun `test profile remains disabled despite configuration`() {
        val metrics = mock(AdventOperatorMetrics::class.java); val transport = mock(AdventPosthogTransport::class.java)
        val publisher = AdventPosthogPublisher(env("test"), metrics, transport, mock(AdventRealClock::class.java))
        publisher.publishOnce()
        verifyNoInteractions(metrics, transport)
    }
    @Test fun `failed publication performs one send and no retry`() {
        val metrics = mock(AdventOperatorMetrics::class.java); val transport = mock(AdventPosthogTransport::class.java)
        `when`(metrics.snapshot(troupe, setOf(a, b))).thenReturn(snapshot())
        doThrow(IllegalStateException("fixture")).`when`(transport).send(anyMap())
        val publisher = AdventPosthogPublisher(env("prod"), metrics, transport, mock(AdventRealClock::class.java))
        assertThrows(IllegalStateException::class.java) { publisher.publishOnce() }
        verify(transport, times(1)).send(anyMap())
    }
    @Test fun `post commit publication does not wait for network`() {
        val metrics = mock(AdventOperatorMetrics::class.java); val transport = mock(AdventPosthogTransport::class.java)
        `when`(metrics.snapshot(troupe, setOf(a, b))).thenReturn(snapshot())
        val entered = java.util.concurrent.CountDownLatch(1); val release = java.util.concurrent.CountDownLatch(1)
        doAnswer { entered.countDown(); release.await(5, java.util.concurrent.TimeUnit.SECONDS); null }.`when`(transport).send(anyMap())
        val publisher = AdventPosthogPublisher(env("prod"), metrics, transport, mock(AdventRealClock::class.java))
        try {
            publisher.afterCommit(AdventMetricsChanged())
            assertTrue(entered.await(2, java.util.concurrent.TimeUnit.SECONDS))
            assertEquals(1L, release.count)
        } finally { release.countDown() }
    }
}
