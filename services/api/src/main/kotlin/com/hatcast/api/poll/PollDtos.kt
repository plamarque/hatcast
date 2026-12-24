package com.hatcast.api.poll

import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.util.UUID

data class PollTarget(
    val id: UUID,
    val name: String,
    val slug: String,
)

data class PollSummary(
    val id: UUID,
    val troupeId: UUID,
    val troupeName: String,
    val troupeSlug: String,
    val question: String,
    val multiple: Boolean,
    val deadline: Instant?,
    val closed: Boolean,
    val answered: Boolean,
)

data class PollList(
    val canCreate: Boolean,
    val polls: List<PollSummary>,
)

data class PollChoice(
    val id: UUID,
    val label: String,
)

data class PollVoter(
    val userId: UUID,
    val displayName: String,
    val avatarUrl: String?,
    val gender: String,
)

data class PollChoiceResult(
    val id: UUID,
    val count: Long,
    val voters: List<PollVoter> = emptyList(),
)

data class PollResults(
    val respondentCount: Long,
    val choices: List<PollChoiceResult>,
)

data class PollDetail(
    val id: UUID,
    val troupeId: UUID,
    val troupeName: String,
    val troupeSlug: String,
    val question: String,
    val multiple: Boolean,
    val deadline: Instant?,
    val closed: Boolean,
    val answered: Boolean,
    val choices: List<PollChoice>,
    val myChoiceIds: List<UUID>,
    val canAnswer: Boolean,
    val canClose: Boolean,
    val canEdit: Boolean,
    val canReopen: Boolean,
    val revision: Long,
    val results: PollResults?,
)

data class CreatePollRequest(
    val question: String?,
    val choices: List<String?>?,
    val multiple: Boolean?,
    val deadlineDate: LocalDate? = null,
    val deadlineTime: LocalTime? = null,
)

data class PollResponseRequest(
    val choiceIds: List<UUID?>?,
    val revision: Long? = null,
)

data class PollEditChoice(val id: UUID? = null, val label: String?)

data class UpdatePollRequest(
    val question: String?,
    val choices: List<PollEditChoice?>?,
    val deadlineDate: LocalDate? = null,
    val deadlineTime: LocalTime? = null,
    val revision: Long?,
)

data class ReopenPollRequest(
    val deadlineDate: LocalDate? = null,
    val deadlineTime: LocalTime? = null,
    val revision: Long?,
)

data class ClosePollRequest(val revision: Long? = null)
