package com.hatcast.api.calendar

import com.hatcast.api.auth.SessionUserPrincipal
import jakarta.servlet.http.HttpSession
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.beans.factory.annotation.Value
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.stereotype.Service
import org.springframework.util.LinkedMultiValueMap
import org.springframework.web.bind.annotation.*
import org.springframework.web.client.RestClient
import org.springframework.web.server.ResponseStatusException
import org.springframework.web.util.UriComponentsBuilder
import java.net.URI
import java.security.MessageDigest
import java.security.SecureRandom
import java.time.Instant
import java.util.Base64
import java.util.UUID

private const val READ_SCOPE = "https://www.googleapis.com/auth/calendar.events.owned.readonly"
private const val BUSY_SCOPE = "https://www.googleapis.com/auth/calendar.freebusy"
private const val WRITE_SCOPE = "https://www.googleapis.com/auth/calendar.app.created"
private const val ACL_SCOPE = "https://www.googleapis.com/auth/calendar.acls"
private const val EMAIL_SCOPE = "https://www.googleapis.com/auth/userinfo.email"
private const val OAUTH_WRITER = "calendar-oauth-writer"
private const val OAUTH_TROUPE = "calendar-oauth-troupe"
private const val OAUTH_STATE = "calendar-oauth-state"
private const val OAUTH_VERIFIER = "calendar-oauth-verifier"
private const val OAUTH_USER = "calendar-oauth-user"
private const val OAUTH_TIME = "calendar-oauth-time"
private const val OAUTH_GENERATION = "calendar-oauth-generation"

@Service
class GoogleCalendarOAuth(
    @Value("\${hatcast.calendar.client-id:}") private val clientId: String,
    @Value("\${hatcast.calendar.client-secret:}") private val clientSecret: String,
    @Value("\${hatcast.calendar.redirect-uri:}") private val redirectUri: String,
    private val grants: GoogleCalendarGrantStore,
    private val crypto: CalendarCrypto,
    @Qualifier("calendarRestClient") private val client: RestClient,
    private val module: TroupeCalendarModule,
) {
    fun configured() = clientId.isNotBlank() && clientSecret.isNotBlank() && redirectUri.isNotBlank() && crypto.isConfigured()
    private fun random(): String = Base64.getUrlEncoder().withoutPadding().encodeToString(ByteArray(32).also { SecureRandom().nextBytes(it) })

    fun start(session: HttpSession, userId: UUID, writer: CalendarWriterTarget? = null, troupeId: UUID? = null): String {
        clearSession(session)
        session.setAttribute(OAUTH_WRITER, writer)
        session.setAttribute(OAUTH_TROUPE, troupeId)
        if (!configured()) throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Google Agenda indisponible")
        val state = random()
        val verifier = random()
        val challenge = Base64.getUrlEncoder().withoutPadding().encodeToString(MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray(Charsets.US_ASCII)))
        session.setAttribute(OAUTH_STATE, state)
        session.setAttribute(OAUTH_VERIFIER, verifier)
        session.setAttribute(OAUTH_USER, userId.toString())
        session.setAttribute(OAUTH_TIME, Instant.now().epochSecond)
        if (writer == null) session.setAttribute(OAUTH_GENERATION, grants.oauthGeneration(userId))
        val scopes = scopes(writer).joinToString(" ")
        return UriComponentsBuilder.fromUriString("https://accounts.google.com/o/oauth2/v2/auth")
            .queryParam("client_id", clientId).queryParam("redirect_uri", redirectUri)
            .queryParam("response_type", "code").queryParam("access_type", "offline")
            .queryParam("prompt", "consent select_account")
            .queryParam("scope", "openid $scopes $EMAIL_SCOPE")
            .queryParam("state", state).queryParam("code_challenge", challenge).queryParam("code_challenge_method", "S256")
            .build().encode().toUriString()
    }

    private fun scopes(writer: CalendarWriterTarget?) = when {
        writer == null -> setOf(BUSY_SCOPE, READ_SCOPE)
        writer.sharing -> setOf(WRITE_SCOPE, ACL_SCOPE)
        else -> setOf(WRITE_SCOPE)
    }

    fun complete(session: HttpSession, userId: UUID, state: String?, code: String?): Boolean {
        val writer = session.getAttribute(OAUTH_WRITER) as? CalendarWriterTarget
        val troupeId = session.getAttribute(OAUTH_TROUPE) as? UUID
        val expected = session.getAttribute(OAUTH_STATE) as? String
        val verifier = session.getAttribute(OAUTH_VERIFIER) as? String
        val owner = session.getAttribute(OAUTH_USER) as? String
        val time = session.getAttribute(OAUTH_TIME) as? Long
        val generation = session.getAttribute(OAUTH_GENERATION) as? Long
        clearSession(session)
        if (expected == null || verifier == null || state == null || code == null || owner != userId.toString() || time == null || (writer == null && generation == null) || Instant.now().epochSecond - time !in 0..600 || !MessageDigest.isEqual(expected.toByteArray(), state.toByteArray())) return false
        return try {
            val form = LinkedMultiValueMap<String, String>().apply {
                add("client_id", clientId); add("client_secret", clientSecret); add("redirect_uri", redirectUri)
                add("grant_type", "authorization_code"); add("code", code); add("code_verifier", verifier)
            }
            val response = client.post().uri("https://oauth2.googleapis.com/token").contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form).retrieve().body(Map::class.java) ?: return false
            val grantedScopes = (response["scope"] as? String)?.split(' ')?.toSet() ?: return false
            val required = scopes(writer) + EMAIL_SCOPE
            if (!grantedScopes.containsAll(required)) return false
            val refreshToken = response["refresh_token"] as? String ?: return false
            val accessToken = response["access_token"] as? String ?: return false
            val info = try {
                client.get().uri("https://www.googleapis.com/oauth2/v3/userinfo").headers { it.setBearerAuth(accessToken) }.retrieve().body(Map::class.java)
            } catch (_: Exception) { null } ?: return false
            val subject = info["sub"] as? String ?: return false
            if (info["email_verified"] != true || subject.isBlank()) return false
            val identifier = (info["email"] as? String)?.takeIf { it.isNotBlank() } ?: return false
            if (writer != null) {
                module.saveWriter(writer, userId, refreshToken, identifier, subject)
            } else {
                if (troupeId != null) module.requireEnabled(troupeId)
                grants.saveIfCurrent(userId, refreshToken, identifier, subject, generation!!)
            }
        } catch (_: Exception) { false }
    }

    fun clearSession(session: HttpSession) {
        listOf(OAUTH_STATE, OAUTH_VERIFIER, OAUTH_USER, OAUTH_TIME, OAUTH_GENERATION, OAUTH_WRITER, OAUTH_TROUPE)
            .forEach(session::removeAttribute)
    }

    internal fun accessToken(userId: UUID, grant: CalendarGrant): String {
        if (grant.expired) throw ResponseStatusException(HttpStatus.UNAUTHORIZED, "Reconnecte Google Agenda")
        return refresh(grant.refreshToken) { grants.markExpired(userId, grant.subject) }
    }

    internal fun writerToken(refreshToken: String): String = refresh(refreshToken) {}

    private fun refresh(refreshToken: String, onExpired: () -> Unit): String {
        try {
            val form = LinkedMultiValueMap<String, String>().apply {
                add("client_id", clientId); add("client_secret", clientSecret); add("refresh_token", refreshToken); add("grant_type", "refresh_token")
            }
            val response = client.post().uri("https://oauth2.googleapis.com/token").contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form).retrieve().body(Map::class.java)
            return response?.get("access_token") as? String ?: throw IllegalStateException()
        } catch (ex: org.springframework.web.client.HttpClientErrorException.BadRequest) {
            // Google uses invalid_grant for revoked or expired refresh tokens.
            if (ex.responseBodyAsString.contains("invalid_grant")) {
                onExpired()
                throw ResponseStatusException(HttpStatus.UNAUTHORIZED, "Reconnecte Google Agenda")
            }
            throw ResponseStatusException(HttpStatus.BAD_GATEWAY, "Google Agenda indisponible")
        } catch (_: Exception) {
            throw ResponseStatusException(HttpStatus.BAD_GATEWAY, "Google Agenda indisponible")
        }
    }
}

@RestController
@RequestMapping("/v1/me/google-calendar")
class GoogleCalendarOAuthController(
    private val oauth: GoogleCalendarOAuth,
    private val sync: TroupeCalendarSync,
    private val grants: GoogleCalendarGrantStore,
    private val module: TroupeCalendarModule,
) {
    @GetMapping
    fun status(
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        @RequestParam(required = false) troupeId: UUID?,
    ): Map<String, Any?> {
        module.requireMember(principal, troupeId)
        if (!oauth.configured()) throw ResponseStatusException(HttpStatus.NOT_FOUND)
        val grant = grants.find(principal.userId)
        val status = mutableMapOf<String, Any?>("connected" to (grant != null), "account" to grant?.account, "expired" to (grant?.expired ?: false))
        if (module.sharingEnabled && troupeId == null && grant != null) status["follows"] = sync.follows(principal.userId)
        return status
    }

    @PutMapping("/follows/{troupeId}")
    fun follow(@AuthenticationPrincipal principal: SessionUserPrincipal, @PathVariable troupeId: UUID) =
        sync.follow(principal, troupeId, true)

    @DeleteMapping("/follows/{troupeId}")
    fun unfollow(@AuthenticationPrincipal principal: SessionUserPrincipal, @PathVariable troupeId: UUID) =
        sync.follow(principal, troupeId, false)

    @PostMapping("/connect")
    fun connect(
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        session: HttpSession,
        @RequestParam(required = false) troupeId: UUID?,
    ): Map<String, String> {
        module.requireMember(principal, troupeId)
        return synchronized(session) { mapOf("url" to oauth.start(session, principal.userId, troupeId = troupeId)) }
    }

    @GetMapping("/callback")
    fun callback(
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        session: HttpSession,
        @RequestParam(required = false) state: String?,
        @RequestParam(required = false) code: String?,
    ): ResponseEntity<Void> {
        val (writer, success) = synchronized(session) {
            val target = session.getAttribute(OAUTH_WRITER) as? CalendarWriterTarget
            if (target == null) module.requireMember(principal, session.getAttribute(OAUTH_TROUPE) as? UUID)
            target to oauth.complete(session, principal.userId, state, code)
        }
        val result = if (success) "connected" else "failed"
        val path = if (writer == null) "/compte/preferences" else "/troupes/" + writer.slug + "/admin/parametres"
        return ResponseEntity.status(HttpStatus.SEE_OTHER)
            .location(URI.create("$path?calendar=$result")).build()
    }

    @DeleteMapping
    fun disconnect(@AuthenticationPrincipal principal: SessionUserPrincipal, session: HttpSession): ResponseEntity<Void> {
        synchronized(session) {
            oauth.clearSession(session)
            grants.delete(principal.userId)
        }
        return ResponseEntity.noContent().build()
    }
}
