package com.hatcast.api.advent

import com.fasterxml.jackson.annotation.JsonIgnore
import com.fasterxml.jackson.annotation.JsonInclude
import java.time.LocalDate
import java.util.UUID

internal val christmasMatchingDay: LocalDate = LocalDate.of(2026, 12, 25)
internal val christmasMatchingReveal: LocalDate = christmasMatchingDay.plusDays(1)
internal const val christmasMatchingSize = 8

// Keep the scale of a completed seven-pair grid when reading an older submission.
internal fun christmasPointsScale(pairCount: Int): List<Int> = when (pairCount) {
    7 -> listOf(0, 2, 4, 7, 10, 14, 19, 25)
    christmasMatchingSize -> listOf(0, 2, 4, 6, 9, 12, 16, 20, 25)
    else -> emptyList()
}

internal data class ChristmasScore(val correctCount: Int, val pairCount: Int) {
    val points: Int get() = christmasPointsScale(pairCount)[correctCount]
}

internal data class ChristmasEntry(
    val anecdoteId: UUID,
    val portraitId: UUID,
    val title: String,
    val portraitName: String,
    val portraitRef: String,
    val story: String? = null,
)

data class ChristmasPair(val anecdoteId: UUID, val portraitId: UUID)
data class ChristmasMatchingRequest(val pairs: List<ChristmasPair?>? = null)
data class ChristmasAnecdote(val id: UUID, val title: String, @get:com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL) val story: String? = null)
data class ChristmasPortrait(
    val id: UUID,
    val name: String,
    val url: String,
    @get:JsonIgnore val privateRef: String? = null,
)
data class ChristmasMatchResult(
    val choices: List<ChristmasPair>,
    val solution: List<ChristmasPair>,
    val correctCount: Int,
    val points: Int,
)

@JsonInclude(JsonInclude.Include.NON_NULL)
data class ChristmasMatchingView(
    val status: String,
    val priorityResult: AdventResult? = null,
    val anecdotes: List<ChristmasAnecdote>? = null,
    val portraits: List<ChristmasPortrait>? = null,
    val result: ChristmasMatchResult? = null,
    val pointsByCorrectCount: List<Int>? = null,
    val date: LocalDate? = null,
    val refreshAfterMs: Long? = null,
)

internal data class ChristmasSubmission(val pairs: List<ChristmasPair>, val correctCount: Int)

internal val fictionalChristmasPortraits = mapOf(
    "offline-christmas-ambre.png" to "/advent/welcome-elf-v1.webp",
    "offline-christmas-basile.png" to "/advent/elf-celebration-v1.webp",
    "offline-christmas-celeste.png" to "/advent/elf-encouragement-v1.webp",
    "offline-christmas-dorian.png" to "/advent/elf-sleeping-v1.webp",
    "offline-christmas-iris.png" to "/advent/elf-confirmation-v1.webp",
    "offline-christmas-louison.png" to "/advent/elf-disappointed-v1.png",
    "offline-christmas-noe.png" to "/advent/confirmation-scene-v2.png",
    "offline-christmas-sacha.png" to "/advent/elf-disappointed-v1.png",
)
