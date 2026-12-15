package com.hatcast.api.troupe

import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.notification.*
import com.hatcast.api.participant.*
import com.hatcast.api.event.EventEntity
import com.hatcast.api.event.EventRepository
import jakarta.servlet.http.HttpSession
import org.springframework.core.env.Environment
import org.springframework.http.HttpStatus.*
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.*
import org.springframework.web.server.ResponseStatusException
import java.security.MessageDigest
import java.time.Instant
import java.time.temporal.ChronoUnit
import java.util.UUID

data class InvitationRequest(val source: String, val id: UUID, val eventId: UUID? = null,
    val destination: String? = null, val email: String? = null)

private data class Target(val key: String, val label: String, val path: String,
    val seasonId: UUID? = null, val eventId: UUID? = null)

@RestController
@RequestMapping("/v1/invitations")
@Transactional
class InvitationController(
    private val members: TroupeMembershipRepository,
    private val admin: TroupeMembershipService,
    private val seasons: SeasonParticipantRepository,
    private val participants: EventParticipantRepository,
    private val events: EventRepository,
    private val access: ParticipantAccessService,
    private val guests: GuestInvitationAccessService,
    private val mail: EmailNotificationSender,
    private val builder: NotificationEmailBodyBuilder,
    private val db: JdbcTemplate,
    private val env: Environment,
) {
    private fun unavailable(): Nothing = throw ResponseStatusException(GONE)
    private fun hash(email: String) = MessageDigest.getInstance("SHA-256")
        .digest(email.trim().lowercase().toByteArray()).joinToString("") { "%02x".format(it) }

    private fun address(m: TroupeMembershipEntity) = (m.user?.email ?: m.normalizedEmail)?.trim()?.lowercase()

    private fun eventTarget(e: EventEntity): Target {
        val s = e.season
        return Target("event/${e.id}", e.title, "/saison/${s.troupe.slug}/${s.slug}/event/${e.slug}", s.id, e.id)
    }

    private fun targets(m: TroupeMembershipEntity, request: InvitationRequest? = null): List<Target> {
        if (m.status != TroupeMembershipStatus.ACTIVE || m.user?.deletedAt != null) unavailable()
        val t = m.troupe
        if (request?.source == "member" && m.baselineRole != TroupeBaselineRole.EXTERNE)
            return listOf(Target("troupe", t.name, "/troupes/${t.slug}"))
        val result = mutableListOf<Target>()
        if (m.baselineRole != TroupeBaselineRole.EXTERNE) result.add(Target("troupe", t.name, "/troupes/${t.slug}"))
        for (row in seasons.findByTroupeMembership_Id(m.id)) {
            val s = row.season
            if (row.status != ParticipantStatus.ACTIVE || s.archived || s.troupe.id != t.id) continue
            if (row.grantsGuestSeasonWorkspace() || row.grantsMemberSeasonWorkspace()) {
                result.add(Target("season/${s.id}", s.title, "/saison/${t.slug}/${s.slug}", s.id))
            }
        }
        for (p in participants.invitationEvents(t.id, m.id, m.user?.id, address(m))) {
            if (!p.event.archived && !p.event.season.archived) result.add(eventTarget(p.event))
        }
        if (result.isEmpty() && m.baselineRole == TroupeBaselineRole.EXTERNE) {
            result.add(Target("guest", "${t.name} · Lecture seule", ""))
        }
        return result.distinctBy { it.key }
    }

    private fun resolve(r: InvitationRequest, actor: SessionUserPrincipal): Pair<TroupeMembershipEntity, List<Target>> {
        if (r.source == "member") {
            val m = members.findById(r.id).orElse(null) ?: unavailable()
            admin.requireCanManageTroupeMembers(actor, m.troupe.id)
            return m to targets(m, r)
        }
        val p = if (r.source == "event") participants.findById(r.id).orElse(null) ?: unavailable() else null
        if (p != null && p.status != ParticipantStatus.ACTIVE) unavailable()
        if (p != null && p.seasonParticipant == null) {
            val e = p.event
            val s = e.season
            access.requireCanManageEventParticipants(e.id, s.id, actor)
            if (e.archived || s.archived) unavailable()
            val m = p.user?.let { members.findByTroupe_IdAndUser_Id(s.troupe.id, it.id) }
                ?: p.normalizedEmail?.let {
                    members.findFirstByTroupe_IdAndBaselineRoleAndStatusAndNormalizedEmailIgnoreCase(
                        s.troupe.id, TroupeBaselineRole.EXTERNE, TroupeMembershipStatus.ACTIVE, it)
                } ?: unavailable()
            if (m.status != TroupeMembershipStatus.ACTIVE || m.user?.deletedAt != null ||
                address(m) != (p.user?.email ?: p.normalizedEmail)?.trim()?.lowercase()) unavailable()
            return m to listOf(eventTarget(e))
        }
        val row = if (p != null) p.seasonParticipant else seasons.findById(r.id).orElse(null)
        val m = row?.troupeMembership ?: unavailable()
        val s = row.season
        if (row.status != ParticipantStatus.ACTIVE || s.archived || s.troupe.id != m.troupe.id ||
            m.status != TroupeMembershipStatus.ACTIVE || m.user?.deletedAt != null) unavailable()
        val e = p?.event ?: r.eventId?.let { events.findById(it).orElse(null) ?: unavailable() }
        if (e != null) {
            if (e.season.id != s.id || e.archived) unavailable()
            access.requireCanManageEventParticipants(e.id, s.id, actor)
            if (p == null && !row.grantsGuestSeasonWorkspace() && !row.grantsMemberSeasonWorkspace()) unavailable()
            return m to listOf(eventTarget(e))
        }
        access.requireCanManageSeasonParticipants(s.id, actor)
        return m to targets(m).filter { it.key == "season/${s.id}" }
    }

    @PostMapping("/preview")
    fun preview(@RequestBody r: InvitationRequest, @AuthenticationPrincipal actor: SessionUserPrincipal): Map<String, Any?> {
        val (m, choices) = resolve(r, actor)
        return mapOf("editable" to (r.source != "event" && r.eventId == null && m.baselineRole == TroupeBaselineRole.EXTERNE && m.user == null),
            "memberId" to m.id, "troupeId" to m.troupe.id, "name" to m.displayName, "email" to address(m),
            "choices" to choices.map { mapOf("key" to it.key, "label" to it.label) })
    }

    @PostMapping("/send")
    fun send(@RequestBody r: InvitationRequest, @AuthenticationPrincipal actor: SessionUserPrincipal): Map<String, String> {
        val (m, choices) = resolve(r, actor)
        val target = choices.singleOrNull { it.key == r.destination } ?: unavailable()
        val email = address(m)?.takeIf { it.isNotBlank() && it == r.email } ?: throw ResponseStatusException(CONFLICT)
        val id = UUID.randomUUID()
        val path = "/invitation/$id"
        val troupe = m.troupe.name.replace(Regex("[\\r\\n]"), " ")
        val html = builder.buildInvitationHtml(m.displayName, troupe, path, target.label.takeUnless { target.key in setOf("troupe", "guest") }, readOnly = target.key == "guest")
        db.update("DELETE FROM email_invitations WHERE expires_at <= CURRENT_TIMESTAMP")
        db.update("INSERT INTO email_invitations(id,membership_id,destination,address_hash,expires_at) VALUES (?,?,?,?,?)",
            id, m.id, target.key, hash(email), java.sql.Timestamp.from(Instant.now().plus(7, ChronoUnit.DAYS)))
        if (env.matchesProfiles("offline") && env.getProperty("HATCAST_OFFLINE_MAILPIT") != "true") return mapOf("preview" to html.replace(Regex("href=\"[^\"]*\""), "href=\"$path\"").replace(Regex("src=\"[^\"]*\""), "src=\"/icons/logo-hatcast-email.png\""), "path" to path)
        val subject = "$troupe t’invite sur HatCast"
        val outcome = if (env.matchesProfiles("offline")) {
            mail.captureInvitation(email, subject, html, env.getRequiredProperty("SPRING_MAIL_PORT").toInt())
        } else mail.sendInvitation(m.user?.id, email, subject, html)
        if (outcome.status != NotificationDeliveryStatus.SENT) throw ResponseStatusException(SERVICE_UNAVAILABLE)
        return mapOf("status" to "sent")
    }

    @GetMapping("/{id}")
    fun open(@PathVariable id: UUID, @AuthenticationPrincipal actor: SessionUserPrincipal, session: HttpSession): Map<String, String> {
        val record = db.query("SELECT membership_id,destination,address_hash FROM email_invitations WHERE id=? AND expires_at>CURRENT_TIMESTAMP",
            { rs, _ -> Triple(rs.getObject(1, UUID::class.java), rs.getString(2), rs.getString(3)) }, id).singleOrNull() ?: unavailable()
        val m = members.findById(record.first).orElse(null) ?: unavailable()
        if (m.status != TroupeMembershipStatus.ACTIVE || m.user?.deletedAt != null ||
            address(m)?.let(::hash) != record.third) unavailable()
        if (actor.email?.let(::hash) != record.third || (m.user != null && m.user?.id != actor.userId))
            throw ResponseStatusException(CONFLICT)
        if (session.getAttribute("hatcast.auth.verified-email") != true) throw ResponseStatusException(FORBIDDEN)
        if (record.second == "guest") {
            return mapOf("troupeName" to m.troupe.name, "troupeSlug" to m.troupe.slug)
        }
        val target = if (record.second.startsWith("event/")) {
            val e = events.findById(UUID.fromString(record.second.substringAfter('/'))).orElse(null) ?: unavailable()
            if (e.archived || e.season.archived || e.season.troupe.id != m.troupe.id ||
                !guests.canAccessEvent(actor.userId, e.season.id, e.id)) unavailable()
            if (m.baselineRole == TroupeBaselineRole.EXTERNE &&
                targets(m).none { it.key == record.second || it.key == "season/${e.season.id}" }) unavailable()
            eventTarget(e)
        } else targets(m).singleOrNull { it.key == record.second } ?: unavailable()
        if (target.seasonId != null && target.eventId == null &&
            guests.resolveGuestSeasonWorkspaceMode(actor.userId, target.seasonId) == GuestSeasonWorkspaceMode.NONE) unavailable()
        return mapOf("path" to target.path)
    }
}
