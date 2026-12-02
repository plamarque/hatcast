package com.hatcast.api.advent

import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test
import java.time.Instant
import java.util.UUID

class AdventOperatorMetricsTest {
    @Test fun `snapshot uses pending timely scores and distinct day streaks, with late play excluded from score`() {
        val a = UUID.randomUUID(); val b = UUID.randomUUID(); val excluded = UUID.randomUUID()
        val members = listOf(RankingMember(a, "Alice"), RankingMember(b, "Bob"), RankingMember(excluded, "Operator"))
        val now = Instant.parse("2026-12-04T12:00:00Z")
        fun answer(user: UUID, day: Int, correct: Boolean, bonus: Boolean = false, late: Boolean = false, pending: Boolean = false) =
            MetricAnswer(RankingAnswer(user, day, correct, if (pending) now.plusSeconds(3600) else now.minusSeconds(1), now, bonus), late)
        val rows = listOf(answer(a, 1, true), answer(a, 1, true, bonus = true), answer(a, 2, true), answer(a, 4, true, late = true), answer(b, 4, false, pending = true))
        val snapshot = calculateOperatorSnapshot(now, members, rows, setOf(excluded), 1, setOf(1, 2, 3, 4))
        val alice = snapshot.players.single { it.name == "Alice" }
        assertEquals(35, alice.score)
        assertEquals(3, alice.daysAnswered)
        assertEquals(2, alice.longestDayStreak)
        assertEquals(1, snapshot.days[0].respondents)
        assertEquals(3, snapshot.days[0].activeMembers)
        assertEquals(1, snapshot.days[0].solvedRevealed)
        assertEquals(0, snapshot.days[2].solvedRevealed)
        assertNull(snapshot.days[3].solvedRevealed)
        assertFalse(snapshot.players.any { it.name == "Operator" })
        assertEquals(1, snapshot.reminderSubscribers)
    }
    @Test fun `warehouse keys are unique and stable across refresh and rename`() {
        val first = UUID.randomUUID(); val second = UUID.randomUUID()
        fun snapshot(name: String, now: Instant) = OperatorSnapshot(now, 2, 1,
            listOf(OperatorDay(1, 2, 2, 1), OperatorDay(2, 0, 2, null)),
            listOf(OperatorPlayer(first, name, 11, 1, 1), OperatorPlayer(second, name, 0, 0, 0)))
        val before = warehouseRows(snapshot("Alice", Instant.parse("2026-12-01T10:00:00Z")))
        val after = warehouseRows(snapshot("Renamed", Instant.parse("2026-12-01T11:00:00Z")))
        val keys = before.map { it["row_id"] }
        assertEquals(keys.size, keys.toSet().size)
        assertTrue(before.all { it.keys == before.first().keys })
        assertEquals(-1, before.first()["day"])
        assertEquals(-1, before.first()["solved_revealed"])
        assertNull(before[2]["solved_revealed"])
        assertEquals("", before.first()["name"])
        assertEquals(keys, after.map { it["row_id"] })
        assertEquals(listOf("summary", "day:1", "day:2", "player:$first", "player:$second"), keys)
        assertEquals("Renamed", after[3]["name"])
        assertTrue(before.all { it.keys.intersect(setOf("choice", "correctChoice", "answer", "correct")).isEmpty() })
    }
}
