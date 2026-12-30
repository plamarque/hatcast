package com.hatcast.api.poll

import com.hatcast.api.agenda.AgendaTimeBoundary
import com.hatcast.api.auth.PlatformAdminService
import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.avatar.AvatarService
import com.hatcast.api.user.MemberGender
import com.hatcast.api.troupe.PollsModuleService
import com.hatcast.api.troupe.TroupeBaselineRole
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.RowMapper
import org.springframework.stereotype.Component
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.sql.ResultSet
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.util.UUID

@Component
class PollClock {
    fun now(): Instant = Instant.now()
}

@Service
class PollService(
    private val jdbc: JdbcTemplate,
    private val platformAdmin: PlatformAdminService,
    private val clock: PollClock,
    private val module: PollsModuleService,
    private val notifications: PollNotifications,
) {
    private data class Membership(val userId: UUID, val admin: Boolean)

    private data class Consultation(
        val id: UUID,
        val target: PollTarget,
        val question: String,
        val multiple: Boolean,
        val deadline: Instant?,
        val closedAt: Instant?,
        val answered: Boolean,
        val revision: Long,
    ) {
        fun isClosed(now: Instant): Boolean =
            closedAt != null || deadline?.let { !now.isBefore(it) } == true

        fun summary(now: Instant) = PollSummary(
            id, target.id, target.name, target.slug, question, multiple, deadline, isClosed(now), answered,
        )
    }

    private val pollMapper = RowMapper { rs: ResultSet, _: Int ->
        Consultation(
            rs.getObject("id", UUID::class.java),
            PollTarget(rs.getObject("troupe_id", UUID::class.java), rs.getString("name"), rs.getString("slug")),
            rs.getString("question"),
            rs.getBoolean("multiple_choices"),
            rs.getObject("deadline", OffsetDateTime::class.java)?.toInstant(),
            rs.getObject("closed_at", OffsetDateTime::class.java)?.toInstant(),
            rs.getBoolean("answered"),
            rs.getLong("revision"),
        )
    }

    private val targetMapper = RowMapper { rs: ResultSet, _: Int ->
        PollTarget(rs.getObject("id", UUID::class.java), rs.getString("name"), rs.getString("slug"))
    }

    @Transactional(readOnly = true)
    fun targets(principal: SessionUserPrincipal): List<PollTarget> =
        if (platformAdmin.isPlatformAdmin(principal)) {
            jdbc.query("SELECT id, name, slug FROM troupes WHERE polls_enabled = TRUE ORDER BY name, id", targetMapper)
        } else {
            jdbc.query(
                """
                SELECT t.id, t.name, t.slug FROM troupes t
                JOIN troupe_memberships m ON m.troupe_id = t.id
                WHERE t.polls_enabled = TRUE AND m.user_id = ? AND m.status = 'ACTIVE' AND m.baseline_role = 'TROUPE_ADMIN'
                ORDER BY t.name, t.id
                """.trimIndent(),
                targetMapper,
                principal.userId,
            )
        }

    @Transactional(readOnly = true)
    fun memberGroups(principal: SessionUserPrincipal): List<PollTarget> = jdbc.query(
        """
        SELECT t.id, t.name, t.slug FROM troupes t
        JOIN troupe_memberships m ON m.troupe_id = t.id
        WHERE t.polls_enabled = TRUE AND m.user_id = ? AND m.status = 'ACTIVE' AND m.baseline_role <> 'EXTERNE'
        ORDER BY t.name, t.id
        """.trimIndent(),
        targetMapper,
        principal.userId,
    )

    @Transactional(readOnly = true)
    fun agendaPolls(
        principal: SessionUserPrincipal,
        troupeId: UUID?,
        from: Instant,
        until: Instant?,
        includeDeadlines: Boolean,
    ): AgendaPolls {
        val conditions = mutableListOf("p.troupe_id = t.id", "p.deadline >= ?")
        val args = mutableListOf<Any>(from.sqlTime())
        if (!includeDeadlines) conditions.add("1 = 0")
        if (troupeId != null) {
            conditions.add("p.troupe_id = ?")
            args.add(troupeId)
        }
        if (until != null) {
            conditions.add("p.deadline < ?")
            args.add(until.sqlTime())
        }
        args.add(principal.userId)
        val now = clock.now()
        val rows = jdbc.query(
            """
            SELECT t.id AS group_id, t.name, t.slug, p.*,
              EXISTS (SELECT 1 FROM polls dated WHERE dated.troupe_id = t.id AND dated.deadline IS NOT NULL) AS dated,
              EXISTS (SELECT 1 FROM poll_responses r WHERE r.poll_id = p.id AND r.respondent_user_id = m.user_id) AS answered
            FROM troupes t JOIN troupe_memberships m ON m.troupe_id = t.id
            LEFT JOIN polls p ON ${conditions.joinToString(" AND ")}
            WHERE t.polls_enabled = TRUE AND m.user_id = ? AND m.status = 'ACTIVE' AND m.baseline_role <> 'EXTERNE'
            ORDER BY t.name, t.id, p.deadline, p.id
            """.trimIndent(),
            { rs, index ->
                val group = PollTarget(rs.getObject("group_id", UUID::class.java), rs.getString("name"), rs.getString("slug"))
                val deadline = if (rs.getObject("id") != null) pollMapper.mapRow(rs, index)?.summary(now) else null
                AgendaPollRow(group, rs.getBoolean("dated"), deadline)
            },
            *args.toTypedArray(),
        )
        return AgendaPolls(
            groups = rows.map { it.group }.distinct(),
            hasDatedPolls = rows.any { it.dated },
            deadlines = rows.mapNotNull { it.deadline }.sortedWith(compareBy({ it.deadline }, { it.id })),
        )
    }

    private data class AgendaPollRow(val group: PollTarget, val dated: Boolean, val deadline: PollSummary?)

    data class AgendaPolls(val groups: List<PollTarget>, val hasDatedPolls: Boolean, val deadlines: List<PollSummary>)

    @Transactional(readOnly = true)
    fun list(troupeId: UUID, principal: SessionUserPrincipal): PollList {
        val member = membership(troupeId, principal)
        val admin = requireAccess(member, principal)
        module.requireEnabled(troupeId)
        val now = clock.now()
        val polls = jdbc.query(
            """
            SELECT p.*, t.name, t.slug,
                EXISTS (SELECT 1 FROM poll_responses r WHERE r.poll_id = p.id AND r.respondent_user_id = ?) AS answered
            FROM polls p JOIN troupes t ON t.id = p.troupe_id
            WHERE p.troupe_id = ?
            ORDER BY p.created_at DESC, p.id
            """.trimIndent(),
            pollMapper,
            member?.userId, troupeId,
        ).map { it.summary(now) }
        return PollList(admin, polls)
    }

    @Transactional
    fun create(troupeId: UUID, principal: SessionUserPrincipal, body: CreatePollRequest): PollDetail {
        requireAdmin(membership(troupeId, principal), principal)
        module.requireEnabled(troupeId, lock = true)
        val member = membership(troupeId, principal, lock = true)
        requireAdmin(member, principal)
        val question = body.question.orEmpty().trim()
        val choices = body.choices.orEmpty().map { it.orEmpty().trim() }
        val multiple = body.multiple ?: badRequest("Indique si une ou plusieurs réponses sont autorisées.")
        validateContent(question, choices)
        val now = clock.now()
        val deadline = futureDeadline(body.deadlineDate, body.deadlineTime, now)
        val pollId = UUID.randomUUID()
        jdbc.update(
            "INSERT INTO polls (id, troupe_id, question, multiple_choices, deadline, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            pollId, troupeId, question, multiple, deadline?.sqlTime(), now.sqlTime(),
        )
        choices.forEachIndexed { index, label ->
            jdbc.update(
                "INSERT INTO poll_choices (poll_id, id, label, position) VALUES (?, ?, ?, ?)",
                pollId, UUID.randomUUID(), label, index,
            )
        }
        audit(pollId, "CREATED", principal.userId, now)
        notifications.open(pollId, principal.userId, now)
        return detail(load(troupeId, pollId, member), member, true, now)
    }

    @Transactional(readOnly = true)
    fun get(troupeId: UUID, pollId: UUID, principal: SessionUserPrincipal): PollDetail {
        val member = membership(troupeId, principal)
        val admin = requireAccess(member, principal)
        module.requireEnabled(troupeId)
        return detail(load(troupeId, pollId, member), member, admin, clock.now())
    }

    @Transactional
    fun update(troupeId: UUID, pollId: UUID, principal: SessionUserPrincipal, body: UpdatePollRequest): PollDetail {
        requireAdmin(membership(troupeId, principal), principal)
        module.requireEnabled(troupeId, lock = true)
        lockPoll(troupeId, pollId)
        val member = membership(troupeId, principal, lock = true)
        requireAdmin(member, principal)
        val poll = load(troupeId, pollId, member)
        val now = clock.now()
        requireRevision(poll, body.revision)
        if (poll.isClosed(now)) throw ResponseStatusException(HttpStatus.CONFLICT, "Réouvre le sondage avant de le modifier.")

        val question = body.question.orEmpty().trim()
        val submitted = body.choices ?: badRequest("Indique les choix de réponse.")
        val entries = submitted.map { it ?: badRequest("Un choix est invalide.") }
        val labels = entries.map { it.label.orEmpty().trim() }
        validateContent(question, labels)
        val deadline = futureDeadline(body.deadlineDate, body.deadlineTime, now)
        val existing = choices(pollId)
        val existingIds = existing.map { it.id }.toSet()
        val retained = entries.mapNotNull { it.id }
        if (retained.distinct().size != retained.size || !existingIds.containsAll(retained)) {
            badRequest("Un choix est inconnu ou répété dans ce sondage.")
        }
        val removed = existingIds - retained.toSet()
        val votedChoices = results(pollId).choices.filter { it.count > 0 }.map { it.id }.toSet()
        if (removed.any { it in votedChoices }) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Un choix ayant reçu des votes ne peut pas être supprimé.")
        }

        // Move old positions out of the way before writing the new order.
        jdbc.update("UPDATE poll_choices SET position = position + 30 WHERE poll_id = ?", pollId)
        removed.forEach { id ->
            jdbc.update("DELETE FROM poll_choices WHERE poll_id = ? AND id = ?", pollId, id)
        }
        entries.forEachIndexed { index, choice ->
            val id = choice.id
            if (id == null) {
                jdbc.update("INSERT INTO poll_choices (poll_id, id, label, position) VALUES (?, ?, ?, ?)",
                    pollId, UUID.randomUUID(), labels[index], index)
            } else {
                jdbc.update("UPDATE poll_choices SET label = ?, position = ? WHERE poll_id = ? AND id = ?",
                    labels[index], index, pollId, id)
            }
        }
        jdbc.update("UPDATE polls SET question = ?, deadline = ?, revision = revision + 1 WHERE id = ?",
            question, deadline?.sqlTime(), pollId)
        audit(pollId, "UPDATED", principal.userId, now)
        return detail(load(troupeId, pollId, member), member, true, now)
    }

    @Transactional
    fun reopen(troupeId: UUID, pollId: UUID, principal: SessionUserPrincipal, body: ReopenPollRequest): PollDetail {
        requireAdmin(membership(troupeId, principal), principal)
        module.requireEnabled(troupeId, lock = true)
        lockPoll(troupeId, pollId)
        val member = membership(troupeId, principal, lock = true)
        requireAdmin(member, principal)
        val poll = load(troupeId, pollId, member)
        val now = clock.now()
        requireRevision(poll, body.revision)
        if (!poll.isClosed(now)) throw ResponseStatusException(HttpStatus.CONFLICT, "Ce sondage est déjà ouvert.")
        val deadline = futureDeadline(body.deadlineDate, body.deadlineTime, now)
        notifications.check(pollId, now, closing = true)
        jdbc.update("UPDATE polls SET closed_at = NULL, deadline = ?, revision = revision + 1 WHERE id = ?",
            deadline?.sqlTime(), pollId)
        audit(pollId, "REOPENED", principal.userId, now)
        notifications.open(pollId, principal.userId, now)
        return detail(load(troupeId, pollId, member), member, true, now)
    }

    @Transactional
    fun respond(
        troupeId: UUID,
        pollId: UUID,
        principal: SessionUserPrincipal,
        body: PollResponseRequest,
    ): PollDetail {
        membership(troupeId, principal) ?: forbidden()
        module.requireEnabled(troupeId, lock = true)
        lockPoll(troupeId, pollId)
        val member = membership(troupeId, principal, lock = true) ?: forbidden()
        val poll = load(troupeId, pollId, member)
        val now = clock.now()
        if (poll.isClosed(now)) throw ResponseStatusException(HttpStatus.CONFLICT, "Ce sondage est clôturé.")
        body.revision?.let { requireRevision(poll, it) }
        val submitted = body.choiceIds ?: badRequest("Indique les choix de réponse.")
        val ids = submitted.filterNotNull()
        if (ids.size != submitted.size || ids.size != ids.distinct().size || (!poll.multiple && ids.size > 1)) {
            badRequest("Choisis un nombre de réponses autorisé.")
        }
        if (ids.isEmpty()) {
            if (poll.answered) {
                // Cascades only to the authenticated account's choices in this poll.
                jdbc.update(
                    "DELETE FROM poll_responses WHERE poll_id = ? AND respondent_user_id = ?",
                    pollId, member.userId,
                )
                audit(pollId, "RESPONDED", null, now)
            }
            return detail(poll.copy(answered = false), member, member.admin || platformAdmin.isPlatformAdmin(principal), now)
        }
        val choices = choices(pollId)
        if (!choices.map { it.id }.containsAll(ids)) badRequest("Un choix n’appartient pas à ce sondage.")
        // The poll lock serializes replacement with every response and manual closure.
        // Identity is the authenticated account, since an external membership can be relinked.
        if (poll.answered) {
            jdbc.update(
                "DELETE FROM poll_response_choices WHERE poll_id = ? AND respondent_user_id = ?",
                pollId, member.userId,
            )
            jdbc.update(
                "UPDATE poll_responses SET updated_at = ? WHERE poll_id = ? AND respondent_user_id = ?",
                now.sqlTime(), pollId, member.userId,
            )
        } else {
            jdbc.update(
                "INSERT INTO poll_responses (poll_id, respondent_user_id, updated_at) VALUES (?, ?, ?)",
                pollId, member.userId, now.sqlTime(),
            )
        }
        ids.forEach { id ->
            jdbc.update(
                "INSERT INTO poll_response_choices (poll_id, respondent_user_id, choice_id) VALUES (?, ?, ?)",
                pollId, member.userId, id,
            )
        }
        audit(pollId, "RESPONDED", null, now)
        notifications.check(pollId, now)
        return detail(poll.copy(answered = true), member, member.admin || platformAdmin.isPlatformAdmin(principal), now)
    }

    @Transactional
    fun remind(troupeId: UUID, pollId: UUID, principal: SessionUserPrincipal, revision: Long?): PollReminderResult {
        requireAdmin(membership(troupeId, principal), principal)
        module.requireEnabled(troupeId, lock = true)
        lockPoll(troupeId, pollId)
        val member = membership(troupeId, principal, lock = true)
        requireAdmin(member, principal)
        val poll = load(troupeId, pollId, member)
        requireRevision(poll, revision)
        if (poll.isClosed(clock.now())) throw ResponseStatusException(HttpStatus.CONFLICT, "Le sondage est clôturé.")
        return notifications.remind(pollId)
    }

    @Transactional
    fun close(troupeId: UUID, pollId: UUID, principal: SessionUserPrincipal, revision: Long? = null): PollDetail {
        requireAdmin(membership(troupeId, principal), principal)
        module.requireEnabled(troupeId, lock = true)
        lockPoll(troupeId, pollId)
        val member = membership(troupeId, principal, lock = true)
        requireAdmin(member, principal)
        val poll = load(troupeId, pollId, member)
        val now = clock.now()
        if (poll.isClosed(now)) return detail(poll, member, true, now)
        revision?.let { requireRevision(poll, it) }
        jdbc.update("UPDATE polls SET closed_at = ?, revision = revision + 1 WHERE id = ?", now.sqlTime(), pollId)
        audit(pollId, "CLOSED", principal.userId, now)
        notifications.check(pollId, now, closing = true)
        return detail(poll.copy(closedAt = now, revision = poll.revision + 1), member, true, now)
    }

    @Transactional(readOnly = true)
    fun pending(principal: SessionUserPrincipal): List<PollSummary> {
        val now = clock.now()
        return jdbc.query(
            """
            SELECT p.*, t.name, t.slug, FALSE AS answered
            FROM polls p JOIN troupes t ON t.id = p.troupe_id
            JOIN troupe_memberships m ON m.troupe_id = t.id
            WHERE t.polls_enabled = TRUE AND m.user_id = ? AND m.status = 'ACTIVE' AND m.baseline_role <> 'EXTERNE'
              AND p.closed_at IS NULL AND (p.deadline IS NULL OR p.deadline > ?)
              AND NOT EXISTS (SELECT 1 FROM poll_responses r WHERE r.poll_id = p.id AND r.respondent_user_id = m.user_id)
            ORDER BY CASE WHEN p.deadline IS NULL THEN 1 ELSE 0 END, p.deadline, p.created_at, p.id
            """.trimIndent(),
            pollMapper,
            principal.userId, now.sqlTime(),
        ).map { it.summary(now) }
    }

    private fun membership(troupeId: UUID, principal: SessionUserPrincipal, lock: Boolean = false): Membership? =
        jdbc.query(
            """
            SELECT user_id, baseline_role FROM troupe_memberships
            WHERE troupe_id = ? AND user_id = ? AND status = 'ACTIVE' AND baseline_role <> 'EXTERNE'
            """.trimIndent() + if (lock) " FOR UPDATE" else "",
            RowMapper { rs, _ ->
                Membership(rs.getObject("user_id", UUID::class.java), rs.getString("baseline_role") == TroupeBaselineRole.TROUPE_ADMIN.name)
            },
            troupeId, principal.userId,
        ).singleOrNull()

    private fun requireAccess(member: Membership?, principal: SessionUserPrincipal): Boolean {
        val admin = member?.admin == true || platformAdmin.isPlatformAdmin(principal)
        if (member == null && !admin) forbidden()
        return admin
    }

    private fun requireAdmin(member: Membership?, principal: SessionUserPrincipal) {
        if (!requireAccess(member, principal)) forbidden()
    }

    private fun lockPoll(troupeId: UUID, pollId: UUID) {
        if (jdbc.queryForList(
                "SELECT id FROM polls WHERE id = ? AND troupe_id = ? FOR UPDATE",
                UUID::class.java, pollId, troupeId,
            ).isEmpty()
        ) throw ResponseStatusException(HttpStatus.NOT_FOUND, "Sondage introuvable.")
    }

    private fun load(troupeId: UUID, pollId: UUID, member: Membership?): Consultation =
        jdbc.query(
            """
            SELECT p.*, t.name, t.slug,
                EXISTS (SELECT 1 FROM poll_responses r WHERE r.poll_id = p.id AND r.respondent_user_id = ?) AS answered
            FROM polls p JOIN troupes t ON t.id = p.troupe_id
            WHERE p.id = ? AND p.troupe_id = ?
            """.trimIndent(),
            pollMapper,
            member?.userId, pollId, troupeId,
        ).singleOrNull() ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Sondage introuvable.")

    private fun choices(pollId: UUID): List<PollChoice> = jdbc.query(
        "SELECT id, label FROM poll_choices WHERE poll_id = ? ORDER BY position",
        RowMapper { rs, _ -> PollChoice(rs.getObject("id", UUID::class.java), rs.getString("label")) },
        pollId,
    )

    private fun detail(poll: Consultation, member: Membership?, admin: Boolean, now: Instant): PollDetail {
        val choices = choices(poll.id)
        val myChoiceIds = if (member != null) jdbc.query(
            """
            SELECT c.id FROM poll_response_choices r JOIN poll_choices c ON c.poll_id = r.poll_id AND c.id = r.choice_id
            WHERE r.poll_id = ? AND r.respondent_user_id = ? ORDER BY c.position
            """.trimIndent(),
            RowMapper { rs, _ -> rs.getObject("id", UUID::class.java) }, poll.id, member.userId,
        ) else emptyList()
        val closed = poll.isClosed(now)
        return PollDetail(
            poll.id, poll.target.id, poll.target.name, poll.target.slug, poll.question, poll.multiple,
            poll.deadline, closed, myChoiceIds.isNotEmpty(), choices, myChoiceIds,
            member != null && !closed, admin && !closed, admin && !closed, admin && closed, poll.revision,
            namedResults(poll.id, poll.target.id),
        )
    }

    private fun results(pollId: UUID): PollResults {
        // One statement provides a coherent count of respondents and current selections.
        val counts = jdbc.query(
            """
            SELECT c.id, COUNT(v.respondent_user_id) AS vote_count,
                (SELECT COUNT(*) FROM poll_responses r WHERE r.poll_id = ?) AS respondent_count
            FROM poll_choices c
            LEFT JOIN poll_response_choices v ON v.poll_id = c.poll_id AND v.choice_id = c.id
            WHERE c.poll_id = ?
            GROUP BY c.id, c.position
            ORDER BY c.position
            """.trimIndent(),
            RowMapper { rs, _ ->
                rs.getLong("respondent_count") to PollChoiceResult(rs.getObject("id", UUID::class.java), rs.getLong("vote_count"))
            },
            pollId, pollId,
        )
        return PollResults(counts.firstOrNull()?.first ?: 0L, counts.map { it.second })
    }

    private fun namedResults(pollId: UUID, troupeId: UUID): PollResults {
        data class ChoiceVoterRow(val choiceId: UUID, val respondentCount: Long, val voter: PollVoter?)

        // Count and voter roster come from one snapshot. Membership is linked by account,
        // never by a contact id that may have been reassigned to another person.
        val rows = jdbc.query(
            """
            SELECT c.id AS choice_id, v.respondent_user_id AS voter_id,
                COALESCE(NULLIF(TRIM(m.display_name), ''), NULLIF(TRIM(u.member_display_name), ''),
                    NULLIF(TRIM(u.display_name), ''), 'Membre') AS voter_name,
                u.avatar_url, u.avatar_updated_at, u.gender,
                (SELECT COUNT(*) FROM poll_responses r WHERE r.poll_id = ?) AS respondent_count
            FROM poll_choices c
            LEFT JOIN poll_response_choices v ON v.poll_id = c.poll_id AND v.choice_id = c.id
            LEFT JOIN users u ON u.id = v.respondent_user_id
            LEFT JOIN troupe_memberships m ON m.troupe_id = ? AND m.user_id = v.respondent_user_id
            WHERE c.poll_id = ?
            ORDER BY c.position, LOWER(COALESCE(m.display_name, u.member_display_name, u.display_name, 'Membre')), v.respondent_user_id
            """.trimIndent(),
            RowMapper { rs, _ ->
                val voterId = rs.getObject("voter_id", UUID::class.java)
                val voter = voterId?.let {
                    val updatedAt = rs.getTimestamp("avatar_updated_at")?.toInstant()
                    PollVoter(
                        it, rs.getString("voter_name"),
                        if (!rs.getString("avatar_url").isNullOrBlank()) AvatarService.publicAvatarUrl(it, updatedAt) else null,
                        MemberGender.effective(MemberGender.fromWireOrNull(rs.getString("gender"))).wireValue,
                    )
                }
                ChoiceVoterRow(rs.getObject("choice_id", UUID::class.java), rs.getLong("respondent_count"), voter)
            },
            pollId, troupeId, pollId,
        )
        return PollResults(
            rows.firstOrNull()?.respondentCount ?: 0L,
            rows.groupBy { it.choiceId }.map { (id, entries) ->
                val voters = entries.mapNotNull { it.voter }
                PollChoiceResult(id, voters.size.toLong(), voters)
            },
        )
    }

    private fun requireRevision(poll: Consultation, revision: Long?) {
        if (revision == null) badRequest("Version du sondage manquante.")
        if (poll.revision != revision) throw ResponseStatusException(HttpStatus.CONFLICT, "Le sondage a changé. Recharge-le avant de réessayer.")
    }

    private fun validateContent(question: String, choices: List<String>) {
        if (question.isEmpty() || question.length > 500 || '\u0000' in question) {
            badRequest("La question doit contenir de 1 à 500 caractères valides.")
        }
        if (choices.size !in 2..30 || choices.any { it.isEmpty() || it.length > 255 || '\u0000' in it } ||
            choices.map { it.lowercase() }.distinct().size != choices.size
        ) badRequest("Indique entre 2 et 30 choix distincts, de 1 à 255 caractères.")
    }

    private fun futureDeadline(date: LocalDate?, time: LocalTime?, now: Instant): Instant? {
        if (date == null && time == null) return null
        if (date == null || time == null || date.year !in 1..9998) badRequest("Indique une date et une heure d’échéance.")
        val local = date.atTime(time)
        val offsets = AgendaTimeBoundary.ZONE.rules.getValidOffsets(local)
        if (offsets.size != 1) badRequest("Cette heure est inexistante ou ambiguë en raison du changement d’heure. Choisis une autre heure.")
        val deadline = local.toInstant(offsets.single())
        if (!deadline.isAfter(now)) badRequest("L’échéance doit être dans le futur.")
        return deadline
    }

    private fun audit(pollId: UUID, action: String, actorUserId: UUID?, now: Instant) {
        jdbc.update(
            "INSERT INTO poll_audit (id, poll_id, action, actor_user_id, occurred_at) VALUES (?, ?, ?, ?, ?)",
            UUID.randomUUID(), pollId, action, actorUserId, now.sqlTime(),
        )
    }

    private fun Instant.sqlTime(): OffsetDateTime = atOffset(ZoneOffset.UTC)

    private fun forbidden(): Nothing = throw ResponseStatusException(HttpStatus.FORBIDDEN, "Accès au sondage refusé.")

    private fun badRequest(message: String): Nothing = throw ResponseStatusException(HttpStatus.BAD_REQUEST, message)
}
