package com.hatcast.api.composition

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import java.util.UUID

class WorkshopAllocationTest {
    private val event = UUID(0, 42)
    private fun person(index: Int, vararg wishes: String, existing: List<String> = emptyList()) =
        WorkshopVolunteer(UUID(0, index.toLong()), "Person $index", wishes.toList(), existing)

    @Test
    fun `28 volunteers fill two groups of 14 without violating wishes`() {
        val people = (1..10).map { person(it, "a") } + (11..18).map { person(it, "b") } +
            (19..28).map { person(it, "a", "b") }
        val roles = listOf(WorkshopAllocationRole("a", 14), WorkshopAllocationRole("b", 14))
        val result = WorkshopAllocation.propose(event, roles, people)
        assertEquals(28, result.map { it.participantId }.distinct().size)
        assertEquals(mapOf("a" to 14, "b" to 14), result.groupingBy { it.roleKey }.eachCount())
        assertTrue(result.all { it.roleKey in people.single { p -> p.participantId == it.participantId }.wishes })
        assertEquals(result, WorkshopAllocation.propose(event, roles, people.reversed()))
    }

    @Test
    fun `flow can move flexible volunteers and prefers unique wishes under shortage`() {
        val roles = listOf(WorkshopAllocationRole("a", 2), WorkshopAllocationRole("b", 1), WorkshopAllocationRole("c", 1))
        val people = listOf(person(1, "a"), person(2, "c"), person(3, "a", "b"), person(4, "b", "c"), person(5, "a", "c"))
        val result = WorkshopAllocation.propose(event, roles, people)
        assertEquals(4, result.size)
        assertTrue(result.any { it.participantId == people[0].participantId })
        assertTrue(result.any { it.participantId == people[1].participantId })
    }

    @Test
    fun `unlimited roles balance headcounts without an artificial limit`() {
        val roles = listOf(WorkshopAllocationRole("a", 14), WorkshopAllocationRole("b", null))
        for ((size, expected) in listOf(20 to mapOf("a" to 10, "b" to 10), 32 to mapOf("a" to 14, "b" to 18))) {
            val result = WorkshopAllocation.propose(event, roles, (1..size).map { person(it, "a", "b") })
            assertEquals(expected, result.groupingBy { it.roleKey }.eachCount())
        }
    }

    @Test
    fun `different capacity balances occupancy and retains manual assignments`() {
        val roles = listOf(WorkshopAllocationRole("a", 10), WorkshopAllocationRole("b", 20))
        val fixed = person(1, "a", "b", existing = listOf("a"))
        val result = WorkshopAllocation.propose(event, roles, listOf(fixed) + (2..15).map { person(it, "a", "b") })
        assertEquals(mapOf("a" to 5, "b" to 10), result.groupingBy { it.roleKey }.eachCount())
        assertTrue(WorkshopRoleChoice(fixed.participantId, "a") in result)
    }
}
