package com.hatcast.api.advent

import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test
import com.fasterxml.jackson.module.kotlin.jacksonObjectMapper
import java.time.Instant
import java.util.UUID

class AdventFinalAwardsTest {
    @Test
    fun `public podium does not serialize internal member identity`() {
        val memberId = UUID.randomUUID()
        val response = FinalAwardsResponse(podium = listOf(AdventRankingEntry("Joueur", 42, 1, false, memberId = memberId)))
        val json = jacksonObjectMapper().writeValueAsString(response)
        assertFalse(json.contains(memberId.toString()))
        assertFalse(json.contains("memberId"))
    }

    @Test
    fun `awards use eligible answers preserve ties and exclude the podium where required`() {
        val first = FinalAwardParticipant(UUID.randomUUID(), "Premier", null)
        val second = FinalAwardParticipant(UUID.randomUUID(), "Autre", null)
        val third = FinalAwardParticipant(UUID.randomUUID(), "Égalité", null)
        val outsiders = UUID.randomUUID()
        val members = listOf(first, second, third)
        val answers = mutableListOf<FinalAwardAnswer>()
        for (day in 1..24) {
            val time = Instant.parse("2026-12-${day.toString().padStart(2, '0')}T22:59:30Z")
            answers += FinalAwardAnswer(first.id, day, true, time)
            answers += FinalAwardAnswer(second.id, day, day > 12, time)
            answers += FinalAwardAnswer(third.id, day, day > 12, time)
            answers += FinalAwardAnswer(outsiders, day, false, time)
        }
        val awards = AdventFinalAwards.calculate((1..24).map { FinalAwardQuiz(it, "Lutin $it", null) }, members, answers, setOf(first.id))
        assertEquals(12, awards.single { it.key == "least-found" }.winners.size)
        assertEquals("1 sur 3", awards.first { it.key == "least-found" }.performance)
        assertEquals("3 sur 3", awards.first { it.key == "most-found" }.performance)
        assertEquals(listOf("Premier"), awards.first { it.key == "most-correct" }.winners.map { it.name })
        val breakthrough = awards.single { it.key == "breakthrough" }
        assertEquals("La plus forte progression", breakthrough.title)
        assertEquals("+12 bonnes réponses en 12 jours", breakthrough.performance)
        assertEquals(setOf("Autre", "Égalité"), breakthrough.winners.map { it.name }.toSet())
        val minute = awards.single { it.key == "last-minute" }
        assertEquals(setOf("Autre", "Égalité"), minute.winners.map { it.name }.toSet())
        assertEquals("Réponse envoyée 30 secondes avant la fin", minute.performance)
    }

    @Test
    fun `missing answers do not generate meaningless awards`() {
        assertTrue(AdventFinalAwards.calculate(emptyList(), emptyList(), emptyList(), emptySet()).isEmpty())
    }
}
