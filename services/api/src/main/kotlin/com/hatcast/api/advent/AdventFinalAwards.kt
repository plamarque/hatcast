package com.hatcast.api.advent

import java.time.Duration
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID

internal data class FinalAwardQuiz(val day: Int, val name: String, val portraitUrl: String?, val anecdote: String? = null)
internal data class FinalAwardParticipant(val id: UUID, val name: String, val portraitUrl: String?, val anecdote: String? = null)
internal data class FinalAwardAnswer(val user: UUID, val day: Int, val correct: Boolean, val answeredAt: java.time.Instant)
data class FinalAwardWinner(val name: String, val portraitUrl: String?, val anecdote: String? = null)
data class FinalAwardView(
    val key: String,
    val title: String,
    val performance: String,
    val explanation: String,
    val winners: List<FinalAwardWinner>,
)

/** Calculations use only timely daily answers of eligible players. */
data class FinalAwardsResponse(
    val awards: List<FinalAwardView> = emptyList(),
    val podium: List<AdventRankingEntry> = emptyList(),
    val priorityResult: AdventResult? = null,
)

internal object AdventFinalAwards {
    fun calculate(
        quizzes: List<FinalAwardQuiz>,
        members: List<FinalAwardParticipant>,
        answers: List<FinalAwardAnswer>,
        podium: Set<UUID>,
    ): List<FinalAwardView> {
        val membersById = members.associateBy { it.id }
        val eligible = answers.filter { it.user in membersById && it.day in 1..24 }
        val awards = mutableListOf<FinalAwardView>()

        val votes = eligible.groupBy { it.day }.mapNotNull { (day, rows) ->
            quizzes.firstOrNull { it.day == day }?.let { quiz ->
                Triple(quiz, rows.count { it.correct }, rows.size)
            }
        }
        fun anecdoteAward(key: String, title: String, least: Boolean) {
            if (votes.isEmpty()) return
            val extreme = if (least) votes.minOf { it.second.toDouble() / it.third } else votes.maxOf { it.second.toDouble() / it.third }
            val selected = votes.filter { it.second.toDouble() / it.third == extreme }.sortedBy { it.first.day }
            selected.groupBy { it.second to it.third }.forEach { (counts, tied) ->
                awards += FinalAwardView(key, title, "${counts.first} sur ${counts.second}",
                    "Bonnes réponses parmi les joueurs ayant répondu à cette anecdote",
                    tied.map { (quiz, _, _) -> FinalAwardWinner(quiz.name, quiz.portraitUrl, quiz.anecdote) })
            }
        }
        anecdoteAward("least-found", "L’anecdote la moins trouvée", true)
        anecdoteAward("most-found", "L’anecdote la plus trouvée", false)

        val byUser = eligible.groupBy { it.user }
        val totals = byUser.mapValues { (_, rows) -> rows.count { it.correct } }.filterValues { it > 0 }
        if (totals.isNotEmpty()) {
            val best = totals.maxOf { it.value }
            val winners = members.filter { totals[it.id] == best }.map { FinalAwardWinner(it.name, it.portraitUrl, it.anecdote) }
            awards += FinalAwardView("most-correct", "La meilleure tête chercheuse",
                "$best bonnes réponses", "Le plus grand nombre de bonnes réponses aux quiz quotidiens", winners)
        }

        data class Progress(val member: FinalAwardParticipant, val difference: Int)
        val progress = members.filter { it.id !in podium }.mapNotNull { member ->
            val rows = byUser[member.id].orEmpty()
            val first = rows.filter { it.day <= 12 }
            val second = rows.filter { it.day > 12 }
            if (first.size < 5 || second.size < 5) return@mapNotNull null
            Progress(member, second.count { it.correct } - first.count { it.correct })
        }
        if (progress.isNotEmpty()) {
            val best = progress.maxOf { it.difference }
            if (best > 0) {
                val winners = progress.filter { it.difference == best }
                val responseLabel = if (best == 1) "bonne réponse" else "bonnes réponses"
                awards += FinalAwardView("breakthrough", "La plus forte progression", "+$best $responseLabel en 12 jours",
                    "Par rapport aux 12 premiers jours de l’Avent",
                    winners.map { FinalAwardWinner(it.member.name, it.member.portraitUrl, it.member.anecdote) })
            }
        }

        val zone = ZoneId.of("Europe/Paris")
        val lastMinute = eligible.filter { it.correct && it.user !in podium }.mapNotNull { answer ->
            val deadline = LocalDate.of(2026, 12, answer.day).plusDays(1).atStartOfDay(zone).toInstant()
            val remaining = Duration.between(answer.answeredAt, deadline)
            if (remaining.isNegative || remaining.isZero) null else answer to remaining
        }
        if (lastMinute.isNotEmpty()) {
            val nearest = lastMinute.minOf { it.second }
            val winners = lastMinute.filter { it.second == nearest }.mapNotNull { membersById[it.first.user] }
                .distinctBy { it.id }.map { FinalAwardWinner(it.name, it.portraitUrl, it.anecdote) }
            val seconds = nearest.seconds
            val duration = if (seconds == 0L) "moins d’une seconde" else {
                val minutes = seconds / 60
                val remainder = seconds % 60
                listOfNotNull(
                    minutes.takeIf { it > 0 }?.let { "$it minute${if (it > 1) "s" else ""}" },
                    remainder.takeIf { it > 0 }?.let { "$it seconde${if (it > 1) "s" else ""}" },
                ).joinToString(" et ")
            }
            awards += FinalAwardView("last-minute", "Dernière minute", "Réponse envoyée $duration avant la fin",
                "La bonne réponse donnée à temps au plus près de minuit", winners)
        }
        return awards
    }
}
