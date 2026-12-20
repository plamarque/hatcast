package com.hatcast.api.composition

import java.security.MessageDigest
import java.util.UUID

data class WorkshopVolunteer(
    val participantId: UUID,
    val displayName: String,
    val wishes: List<String>,
    val existingRoles: List<String>,
)

data class WorkshopAllocationRole(val roleKey: String, val capacity: Int?)
data class WorkshopRoleChoice(val participantId: UUID, val roleKey: String)
data class WorkshopAllocationRequest(val roleKeys: List<String>)

data class WorkshopAllocationResponse(
    val composition: com.hatcast.api.composition.dto.CompositionResponseDto,
    val unassigned: List<String>,
)

internal fun workshopDigest(value: String): String =
    MessageDigest.getInstance("SHA-256").digest(value.toByteArray()).joinToString("") { "%02x".format(it) }

/** Maximum flow with minimum cost. Reverse edges allow earlier choices to be reconsidered. */
internal object WorkshopAllocation {
    private class Edge(val to: Int, val reverse: Int, var capacity: Int, val cost: Double)

    fun propose(eventId: UUID, roles: List<WorkshopAllocationRole>, volunteers: List<WorkshopVolunteer>): List<WorkshopRoleChoice> {
        val existing = volunteers.flatMap { person ->
            person.existingRoles.map { WorkshopRoleChoice(person.participantId, it) }
        }
        val candidates = volunteers.filter { it.existingRoles.isEmpty() && it.wishes.isNotEmpty() }
            .sortedBy { workshopDigest("$eventId:${it.participantId}") }
        val source = 0
        val firstRole = candidates.size + 1
        val sink = firstRole + roles.size
        val graph = List(sink + 1) { mutableListOf<Edge>() }
        fun edge(from: Int, to: Int, cost: Double): Edge {
            val forward = Edge(to, graph[to].size, 1, cost)
            graph[to].add(Edge(from, graph[from].size, 0, -cost))
            graph[from].add(forward)
            return forward
        }
        val choices = mutableListOf<Pair<WorkshopRoleChoice, Edge>>()
        // The entire balancing cost is smaller than the reward for one unique wish.
        val total = (volunteers.size + existing.size + 1).toDouble()
        val uniqueWishReward = total * total * 4
        candidates.forEachIndexed { index, person ->
            val node = index + 1
            edge(source, node, if (person.wishes.size == 1) -uniqueWishReward else 0.0)
            roles.forEachIndexed { roleIndex, role ->
                if (role.roleKey in person.wishes) {
                    choices.add(WorkshopRoleChoice(person.participantId, role.roleKey) to edge(node, firstRole + roleIndex, 0.0))
                }
            }
        }
        val equalHeadcounts = roles.any { it.capacity == null }
        roles.forEachIndexed { index, role ->
            val occupied = existing.count { it.roleKey == role.roleKey }
            val free = ((role.capacity ?: (occupied + candidates.size)) - occupied).coerceIn(0, candidates.size)
            val denominator = if (equalHeadcounts) 1.0 else requireNotNull(role.capacity).toDouble()
            repeat(free) { additional ->
                // Increasing marginal cost minimizes squared occupancy (weighted by capacity).
                edge(firstRole + index, sink, (2.0 * (occupied + additional) + 1) / denominator)
            }
        }

        while (true) {
            val distance = DoubleArray(graph.size) { Double.POSITIVE_INFINITY }
            val previousNode = IntArray(graph.size) { -1 }
            val previousEdge = IntArray(graph.size)
            distance[source] = 0.0
            // Bellman-Ford handles negative reverse edges. Stable traversal resolves equal costs.
            for (pass in 1 until graph.size) {
                var changed = false
                for (from in graph.indices) {
                    if (!distance[from].isFinite()) continue
                    graph[from].forEachIndexed { index, e ->
                        val next = distance[from] + e.cost
                        if (e.capacity > 0 && next < distance[e.to] - 1e-8) {
                            distance[e.to] = next
                            previousNode[e.to] = from
                            previousEdge[e.to] = index
                            changed = true
                        }
                    }
                }
                if (!changed) break
            }
            if (previousNode[sink] == -1) break
            var node = sink
            while (node != source) {
                val from = previousNode[node]
                val e = graph[from][previousEdge[node]]
                e.capacity--
                graph[node][e.reverse].capacity++
                node = from
            }
        }
        return existing + choices.filter { it.second.capacity == 0 }.map { it.first }
    }
}
