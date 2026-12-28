package com.hatcast.api.advent

import com.hatcast.api.auth.GoogleIdTokenService
import com.hatcast.api.auth.IdpIdTokenVerifier
import com.hatcast.api.support.TestAuthSupport
import org.junit.jupiter.api.Test
import org.hamcrest.Matchers.containsString
import org.hamcrest.Matchers.not
import com.fasterxml.jackson.databind.ObjectMapper
import org.mockito.Mockito.`when`
import org.mockito.Mockito.doReturn
import org.springframework.boot.test.mock.mockito.SpyBean
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.core.env.ConfigurableEnvironment
import org.springframework.core.env.MapPropertySource
import org.springframework.http.MediaType
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put
import java.time.Instant
import java.util.UUID
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.mock.mockito.MockBean
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.*

@SpringBootTest(properties = [
    "hatcast.advent.troupe-id=a0000001-0000-4000-8000-000000000001",
    "hatcast.advent.race-portraits=fd475817-6237-4833-b7e7-17b7855eceac=film-owner.png",
])
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AdventMemberSecurityTest {
    @Autowired lateinit var mvc: MockMvc
    @Autowired lateinit var reminders: com.hatcast.api.notification.AdventReminderJob
    @MockBean lateinit var google: GoogleIdTokenService
    @MockBean lateinit var idp: IdpIdTokenVerifier
    @MockBean lateinit var clock: AdventMemberClock
    @MockBean lateinit var portraitStorage: AdventMemberPortraitStorage
    @MockBean lateinit var realClock: AdventRealClock
    @SpyBean lateinit var databaseClock: AdventDatabaseClock
    @Autowired lateinit var jdbc: JdbcTemplate
    @Autowired lateinit var json: ObjectMapper
    @Autowired lateinit var environment: ConfigurableEnvironment

    @Test fun `only configured troupe admins can switch the module and existing sessions lose access`() {
        val admin = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "module-admin")
        val platform = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "module-platform", email = "platform-admin@hatcast.test")
        val member = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "module-member")
        val troupe = UUID.fromString("a0000001-0000-4000-8000-000000000001")
        jdbc.update("""INSERT INTO troupes (id, name, slug, created_at)
            SELECT ?, 'Fictif', 'module-troupe', CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM troupes WHERE id = ?)""", troupe, troupe)
        for ((subject, role) in listOf("module-admin" to "TROUPE_ADMIN", "module-member" to "MEMBER")) {
            jdbc.update("""INSERT INTO troupe_memberships (id, troupe_id, user_id, status, baseline_role, display_name, created_at, updated_at)
                SELECT ?, ?, id, 'ACTIVE', ?, 'Fictif', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP FROM users WHERE google_sub = ?""",
                UUID.randomUUID(), troupe, role, subject)
        }
        val route = "/v1/advent/module/$troupe"
        mvc.perform(get("/v1/advent/module/${UUID.randomUUID()}").cookie(admin)).andExpect(status().isNotFound)
        fun change(cookie: jakarta.servlet.http.Cookie, enabled: Boolean) =
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put(route)
                .cookie(cookie).with(csrf()).contentType("application/json").content("""{"enabled":$enabled}"""))
        mvc.perform(get(route).cookie(member)).andExpect(status().isForbidden)
        change(member, false).andExpect(status().isForbidden)
        change(platform, false).andExpect(status().isForbidden)
        mvc.perform(get(route).cookie(admin)).andExpect(jsonPath("$.enabled").value(true))
        try {
            change(admin, false).andExpect(status().isOk)
            mvc.perform(get(route).cookie(admin)).andExpect(jsonPath("$.enabled").value(false))
            for (endpoint in listOf("entry", "session", "preview-capability", "calendar", "ranking", "doors/1/history")) {
                mvc.perform(get("/v1/advent/$endpoint").cookie(member)).andExpect(status().isNotFound)
            }
        } finally {
            change(admin, true).andExpect(status().isOk)
        }
        mvc.perform(get(route).cookie(admin)).andExpect(jsonPath("$.enabled").value(true))
    }

    @Test fun `personal film requires current account session date membership and matching bonus portrait`() {
        val troupe = UUID.fromString("a0000001-0000-4000-8000-000000000001")
        val user = UUID.fromString("fd475817-6237-4833-b7e7-17b7855eceac")
        jdbc.update("""INSERT INTO troupes (id, name, slug, created_at)
            SELECT ?, 'Fictif', 'film-members', CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM troupes WHERE id = ?)""", troupe, troupe)
        jdbc.update("""INSERT INTO users (id, google_sub, slug, created_at, updated_at)
            VALUES (?, 'film-owner', 'film-owner', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)""", user)
        val owner = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "film-owner")
        val other = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "film-other")
        val stranger = jdbc.queryForObject("SELECT id FROM users WHERE google_sub = 'film-other'", UUID::class.java)!!
        for (id in listOf(user, stranger)) {
            jdbc.update("""INSERT INTO troupe_memberships (id, troupe_id, user_id, status, baseline_role, display_name, created_at, updated_at)
                VALUES (?, ?, ?, 'ACTIVE', 'MEMBER', 'Fictif', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)""", UUID.randomUUID(), troupe, id)
        }
        val instant = Instant.parse("2026-12-28T08:00:00Z")
        val occupied = jdbc.queryForList("SELECT quiz_day FROM advent_bonus_quizzes", Int::class.java)
        val day = (1..24).first { it !in occupied }
        val video = "0000ftypisom".toByteArray()
        val path = "/v1/advent/personal-film"
        `when`(clock.instant()).thenReturn(instant.minusSeconds(1))
        val session = json.readTree(mvc.perform(get("/v1/advent/session").cookie(owner)).andExpect(status().isOk)
            .andReturn().response.contentAsString)["sessionId"].asText()
        fun read(suffix: String = "", cookie: jakarta.servlet.http.Cookie = owner, id: UUID = user, token: String = session) =
            get(path + suffix).cookie(cookie).header("X-Advent-Test-Session", token).header("X-Advent-User", id)
        try {
            jdbc.update("""INSERT INTO advent_bonus_quizzes
                (quiz_day, character_key, display_name, portrait_ref, statement_0, statement_1, statement_2, false_choice)
                VALUES (?, 'film-bonus', 'Lutin', 'film-owner.png', 'A', 'B', 'C', 0)""", day)
            jdbc.update("""INSERT INTO advent_personal_films (user_id, quiz_day, bonus, display_name, publish_at, content)
                VALUES (?, ?, TRUE, 'Lutin', ?, ?)""", user, day, java.sql.Timestamp.from(instant), video)
            mvc.perform(read()).andExpect(status().isNoContent)
            mvc.perform(read("/video")).andExpect(status().isNotFound)
            mvc.perform(read("/video").header("X-Advent-Simulated-Date", "2027-01-03")).andExpect(status().isNotFound)
            `when`(clock.instant()).thenReturn(instant)
            mvc.perform(read()).andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(jsonPath("$.day").value(day)).andExpect(jsonPath("$.bonus").value(true))
                .andExpect(jsonPath("$.name").value("Lutin")).andExpect(jsonPath("$.content").doesNotExist())
            mvc.perform(read("/video")).andExpect(status().isOk).andExpect(content().contentType("video/mp4"))
                .andExpect(header().string("Cache-Control", "private, no-store")).andExpect(content().bytes(video))
            mvc.perform(read("/video").header("Range", "bytes=4-7")).andExpect(status().isPartialContent)
                .andExpect(content().bytes("ftyp".toByteArray()))
            mvc.perform(read("/video", other)).andExpect(status().isConflict)
            mvc.perform(read("/video", token = UUID.randomUUID().toString())).andExpect(status().isConflict)
            mvc.perform(read("", other, stranger)).andExpect(status().isNoContent)
            mvc.perform(read("/video", other, stranger)).andExpect(status().isNotFound)
            `when`(clock.instant()).thenReturn(Instant.parse("2027-01-15T23:00:00Z"))
            mvc.perform(read("/video")).andExpect(status().isNotFound)
            `when`(clock.instant()).thenReturn(instant)
            jdbc.update("UPDATE advent_bonus_quizzes SET portrait_ref = 'other.png' WHERE character_key = 'film-bonus'")
            mvc.perform(read()).andExpect(status().isNoContent)
            mvc.perform(read("/video")).andExpect(status().isNotFound)
            jdbc.update("DELETE FROM troupe_memberships WHERE user_id = ?", user)
            mvc.perform(read()).andExpect(status().isForbidden)
            mvc.perform(read("/video")).andExpect(status().isForbidden)
        } finally {
            jdbc.update("DELETE FROM advent_personal_films WHERE user_id = ?", user)
            jdbc.update("DELETE FROM advent_bonus_quizzes WHERE character_key = 'film-bonus'")
            jdbc.update("DELETE FROM troupe_memberships WHERE user_id IN (?, ?)", user, stranger)
        }
    }

    @Test fun `guest Advent access needs accepted invitation and persisted membership in the configured troupe`() {
        val troupe = UUID.fromString("a0000001-0000-4000-8000-000000000001")
        val foreignTroupe = UUID.randomUUID()
        jdbc.update("INSERT INTO troupes (id, name, slug, created_at) SELECT ?, 'Fictif', 'advent-guest', CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM troupes WHERE id = ?)", troupe, troupe)
        jdbc.update("INSERT INTO troupes (id, name, slug, created_at) VALUES (?, 'Autre troupe', 'advent-guest-other', CURRENT_TIMESTAMP)", foreignTroupe)
        val cookie = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "advent-guest", "guest@example.test", emailVerified = true)
        val user = jdbc.queryForObject("SELECT id FROM users WHERE google_sub = ?", UUID::class.java, "advent-guest")!!
        val otherOperator = UUID.randomUUID()
        val rankedMember = UUID.randomUUID()
        for (actor in listOf(otherOperator, rankedMember)) {
            jdbc.update("INSERT INTO users (id, google_sub, slug, created_at, updated_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)",
                actor, "guest-test-$actor", "guest-test-$actor")
        }
        jdbc.update("""INSERT INTO troupe_memberships (id, troupe_id, user_id, status, baseline_role, display_name, created_at, updated_at)
            VALUES (?, ?, ?, 'ACTIVE', 'MEMBER', 'Concurrent fictif', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)""",
            UUID.randomUUID(), troupe, rankedMember)
        val season = UUID.randomUUID()
        val participant = UUID.randomUUID()
        jdbc.update("INSERT INTO seasons (id, troupe_id, slug, title, created_at, updated_at) VALUES (?, ?, 'guest', 'Fictif', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", season, foreignTroupe)
        jdbc.update("""INSERT INTO season_participants (id, season_id, display_name, normalized_email, status, participation_mode, created_at, updated_at)
            VALUES (?, ?, 'Invité', 'guest@example.test', 'ACTIVE', 'GUEST_SEASON', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)""", participant, season)
        jdbc.update("""INSERT INTO troupe_memberships (id, troupe_id, user_id, status, baseline_role, display_name, created_at, updated_at)
            VALUES (?, ?, ?, 'ACTIVE', 'EXTERNE', 'Invité', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)""", UUID.randomUUID(), foreignTroupe, user)
        `when`(clock.instant()).thenReturn(Instant.parse("2026-12-01T12:00:00Z"))
        fun read(path: String) = mvc.perform(get("/v1/advent/$path").cookie(cookie))
        jdbc.update("UPDATE season_participants SET user_id = ? WHERE id = ?", user, participant)
        read("entry").andExpect(status().isForbidden)

        jdbc.update("UPDATE seasons SET troupe_id = ? WHERE id = ?", troupe, season)
        read("entry").andExpect(status().isForbidden) // Synthetic hub access is insufficient.
        jdbc.update("UPDATE troupe_memberships SET troupe_id = ? WHERE user_id = ?", troupe, user)
        read("personal-film").andExpect(status().isForbidden)
        read("personal-film/video").andExpect(status().isForbidden)
        jdbc.update("UPDATE season_participants SET user_id = NULL WHERE id = ?", participant)
        read("entry").andExpect(status().isForbidden)
        jdbc.update("UPDATE season_participants SET user_id = ? WHERE id = ?", user, participant)

        `when`(clock.isolatedControlsAllowed()).thenReturn(true)
        environment.propertySources.addFirst(MapPropertySource("advent-guest-operator", mapOf(
            "hatcast.advent.excluded-user-ids" to "$user,$otherOperator",
            "hatcast.advent-test.allowed-emails" to "guest@example.test,other@example.test",
            "hatcast.advent.preview-allowed-emails" to "guest@example.test,other@example.test",
        )))
        try {
            read("entry").andExpect(status().isOk)
            val session = read("session").andExpect(status().isOk)
                .andExpect(jsonPath("$.participationMode").value("guest"))
                .andExpect(jsonPath("$.testControls").value(false))
                .andExpect(jsonPath("$.productionPreview").value(false))
                .andExpect(jsonPath("$.quizEditing").value(false)).andReturn()
            val token = json.readTree(session.response.contentAsString)["sessionId"].asText()
            fun write(path: String, body: String = "{}") = mvc.perform(post("/v1/advent/$path")
                .cookie(cookie).with(csrf()).header("X-Advent-Test-Session", token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
            fun guestRead(path: String) = mvc.perform(get("/v1/advent/$path").cookie(cookie)
                .header("X-Advent-Test-Session", token))
            val ranking = guestRead("ranking").andExpect(status().isOk)
                .andExpect(jsonPath("$.ranking.score").doesNotExist())
                .andExpect(jsonPath("$.ranking.rank").doesNotExist()).andReturn()
            val entries = json.readTree(ranking.response.contentAsString)["ranking"]["entries"]
            org.junit.jupiter.api.Assertions.assertTrue(entries.any { it["name"].asText() == "Concurrent fictif" })
            org.junit.jupiter.api.Assertions.assertTrue(entries.none { it["mine"].asBoolean() })

            mvc.perform(post("/v1/advent/session/reset").cookie(cookie).with(csrf())
                .header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true"))
                .andExpect(status().isNotFound)
            mvc.perform(get("/v1/advent/calendar").cookie(cookie).header("X-Advent-Test-Session", token)
                .header("X-Advent-Preview", "true")).andExpect(status().isNotFound)
            read("editor/days").andExpect(status().isNotFound)
            mvc.perform(post("/v1/advent/doors/1/portrait").cookie(cookie).with(csrf()))
                .andExpect(status().isForbidden)
            jdbc.update("""INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice)
                SELECT 1, 'Fictif', 'A', 'B', 'C', 0 WHERE NOT EXISTS (SELECT 1 FROM advent_quizzes WHERE quiz_day = 1)""")
            val reconciliation = write("doors/1/answer/reconcile").andExpect(status().isOk).andReturn()
            val generation = json.readTree(reconciliation.response.contentAsString)["generation"].asText()
            val attempt = UUID.randomUUID()
            write("doors/1/answer/reserve", """{"attemptId":"$attempt","generation":"$generation"}""").andExpect(status().isOk)
            val answer = """{"attemptId":"$attempt","choice":0}"""
            write("doors/1/answer", answer).andExpect(status().isOk).andExpect(jsonPath("$.status").value("recorded"))
            guestRead("doors/1/result").andExpect(status().isNotFound)

            jdbc.update("UPDATE season_participants SET participation_mode = 'GUEST_EVENT' WHERE id = ?", participant)
            read("entry").andExpect(status().isForbidden)
            val event = UUID.randomUUID()
            val eventParticipant = UUID.randomUUID()
            jdbc.update("""INSERT INTO events (id, season_id, slug, title, starts_at, created_at, updated_at)
                VALUES (?, ?, 'guest-advent-event', 'Fictif', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)""", event, season)
            jdbc.update("""INSERT INTO event_participants (id, event_id, season_participant_id, display_name, status, created_at, updated_at)
                VALUES (?, ?, ?, 'Invité', 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)""", eventParticipant, event, participant)
            read("entry").andExpect(status().isOk)
            jdbc.update("UPDATE events SET archived = TRUE WHERE id = ?", event)
            read("entry").andExpect(status().isForbidden)
            jdbc.update("UPDATE events SET archived = FALSE WHERE id = ?", event)
            read("entry").andExpect(status().isOk)
            jdbc.update("UPDATE event_participants SET status = 'REMOVED' WHERE id = ?", eventParticipant)
            write("doors/1/answer", answer).andExpect(status().isForbidden)
            jdbc.update("UPDATE event_participants SET status = 'ACTIVE' WHERE id = ?", eventParticipant)
            jdbc.update("UPDATE season_participants SET status = 'REMOVED' WHERE id = ?", participant)
            read("entry").andExpect(status().isForbidden)
            read("session").andExpect(status().isForbidden)
            read("christmas-matching").andExpect(status().isForbidden)
        } finally {
            environment.propertySources.remove("advent-guest-operator")
            jdbc.update("DELETE FROM advent_member_answers WHERE user_id = ?", user)
            jdbc.update("DELETE FROM seasons WHERE id = ?", season)
            jdbc.update("DELETE FROM troupe_memberships WHERE user_id IN (?, ?)", user, rankedMember)
        }
    }

    @Test fun `Christmas matching uses the private member boundary for reads and submissions`() {
        mvc.perform(get("/v1/advent/final-awards"))
            .andExpect(status().isUnauthorized)
            .andExpect(header().string("Cache-Control", "private, no-store"))
        mvc.perform(get("/v1/advent/final-awards/portrait/1"))
            .andExpect(status().isUnauthorized)
            .andExpect(header().string("Cache-Control", "private, no-store"))
        mvc.perform(get("/v1/advent/christmas-matching"))
            .andExpect(status().isUnauthorized)
            .andExpect(header().string("Cache-Control", "private, no-store"))
        mvc.perform(get("/v1/advent/christmas-matching/portraits/${UUID.randomUUID()}"))
            .andExpect(status().isUnauthorized)
            .andExpect(header().string("Cache-Control", "private, no-store"))
        mvc.perform(post("/v1/advent/christmas-matching").with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"pairs":[]}"""))
            .andExpect(status().isUnauthorized)
            .andExpect(header().string("Cache-Control", "private, no-store"))
    }

    @Test fun `authorized Christmas portrait returns private PNG bytes only during play`() {
        val troupe = UUID.fromString("a0000001-0000-4000-8000-000000000001")
        jdbc.update("""INSERT INTO troupes (id, name, slug, created_at)
            SELECT ?, 'Fictif', 'advent-matching-portrait', CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM troupes WHERE id = ?)""",
            troupe, troupe)
        val cookie = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "advent-matching-portrait")
        val user = jdbc.queryForObject("SELECT id FROM users WHERE google_sub = ?", UUID::class.java, "advent-matching-portrait")!!
        jdbc.update("""INSERT INTO troupe_memberships (id, troupe_id, user_id, status, baseline_role, display_name, created_at, updated_at)
            VALUES (?, ?, ?, 'ACTIVE', 'MEMBER', 'Fictif', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)""", UUID.randomUUID(), troupe, user)
        val portraits = List(8) { UUID.randomUUID() }
        val bytes = checkNotNull(javaClass.getResourceAsStream("/advent/lutin-generique-net.png")).use { it.readBytes() }
        `when`(portraitStorage.read("impro-selector-avent-content-private", "portraits/fixture-matching-0.png")).thenReturn(bytes)
        `when`(clock.instant()).thenReturn(Instant.parse("2026-12-24T22:59:59Z"))
        val session = json.readTree(mvc.perform(get("/v1/advent/session").cookie(cookie))
            .andExpect(status().isOk).andReturn().response.contentAsString)["sessionId"].asText()
        fun read(path: String) = mvc.perform(get("/v1/advent/christmas-matching$path")
            .cookie(cookie).header("X-Advent-Test-Session", session))
        try {
            for ((i, portrait) in portraits.withIndex()) {
                jdbc.update("""INSERT INTO advent_christmas_matching_entries
                    (anecdote_id, portrait_id, title, portrait_name, portrait_ref) VALUES (?, ?, ?, ?, ?)""",
                    UUID.randomUUID(), portrait, "Anecdote $i", "Fictif $i", "fixture-matching-$i.png")
            }
            read("/portraits/${portraits.first()}").andExpect(status().isNotFound)
                .andExpect(header().string("Cache-Control", "private, no-store"))
            org.mockito.Mockito.verifyNoInteractions(portraitStorage)
            `when`(clock.instant()).thenReturn(Instant.parse("2026-12-24T23:00:00Z"))
            read("").andExpect(status().isOk).andExpect(jsonPath("$.status").value("play"))
                .andExpect(jsonPath("$.portraits.length()").value(8))
                .andExpect(jsonPath("$.pointsByCorrectCount[0]").value(0))
                .andExpect(jsonPath("$.pointsByCorrectCount[8]").value(25))
                .andExpect(jsonPath("$.portraits[0].privateRef").doesNotExist())
                .andExpect(jsonPath("$.result").doesNotExist())
            read("/portraits/${portraits.first()}").andExpect(status().isOk)
                .andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(content().contentType(MediaType.IMAGE_PNG)).andExpect(content().bytes(bytes))
            `when`(clock.instant()).thenReturn(Instant.parse("2026-12-25T23:00:00Z"))
            read("/portraits/${portraits.first()}").andExpect(status().isNotFound)
        } finally {
            jdbc.update("DELETE FROM advent_christmas_matching_entries")
        }
    }

    @Test fun `private operator snapshot requires configured verified active member and never caches`() {
        val troupe = UUID.fromString("a0000001-0000-4000-8000-000000000001")
        jdbc.update("INSERT INTO troupes (id, name, slug, created_at) SELECT ?, 'Fictif', 'operator-snapshot-http', CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM troupes WHERE id = ?)", troupe, troupe)
        val operator = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "operator-snapshot-http", "operator@example.test", emailVerified = true)
        val other = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "operator-snapshot-other", "other@example.test", emailVerified = true)
        val id = jdbc.queryForObject("SELECT id FROM users WHERE google_sub = ?", UUID::class.java, "operator-snapshot-http")!!
        val otherId = jdbc.queryForObject("SELECT id FROM users WHERE google_sub = ?", UUID::class.java, "operator-snapshot-other")!!
        jdbc.update("INSERT INTO troupe_memberships (id, troupe_id, user_id, status, baseline_role, display_name, created_at, updated_at) VALUES (?, ?, ?, 'ACTIVE', 'MEMBER', 'Fictif', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", UUID.randomUUID(), troupe, id)
        `when`(realClock.instant()).thenReturn(Instant.parse("2026-12-01T12:00:00Z"))
        mvc.perform(get("/v1/advent/operator-metrics")).andExpect(status().isUnauthorized).andExpect(header().string("Cache-Control", "private, no-store"))
        mvc.perform(get("/v1/advent/operator-metrics").cookie(operator)).andExpect(status().isNotFound)
        environment.propertySources.addFirst(MapPropertySource("operator-snapshot-http", mapOf("hatcast.advent.analytics-operator-id" to id.toString(), "hatcast.advent.analytics-source-token" to "a".repeat(64), "hatcast.advent.excluded-user-ids" to "$id,$otherId")))
        try {
            // The former warehouse machine route is retired, even with its former secret.
            mvc.perform(get("/v1/advent/operator-warehouse")).andExpect(status().isUnauthorized).andExpect(header().string("Cache-Control", "private, no-store"))
            mvc.perform(get("/v1/advent/operator-warehouse").header("Authorization", "Bearer ${"a".repeat(64)}")).andExpect(status().isUnauthorized)
            mvc.perform(get("/v1/advent/operator-warehouse").cookie(operator).header("Authorization", "Bearer ${"a".repeat(64)}")).andExpect(status().isForbidden)
            val before = json.readTree(mvc.perform(get("/v1/advent/operator-metrics").cookie(operator)).andExpect(status().isOk).andReturn().response.contentAsString)["reminderSubscribers"].asInt()
            jdbc.update("INSERT INTO advent_reminder_preferences (user_id, enabled) VALUES (?, TRUE)", id)
            mvc.perform(get("/v1/advent/operator-metrics").cookie(operator)).andExpect(jsonPath("$.reminderSubscribers").value(before))
            repeat(2) { index -> jdbc.update("INSERT INTO advent_reminder_devices (id, user_id, endpoint, p256dh_key, auth_key, created_at) VALUES (?, ?, ?, 'key', 'auth', CURRENT_TIMESTAMP)", UUID.randomUUID(), id, "https://fixture.invalid/$index-${UUID.randomUUID()}") }
            mvc.perform(get("/v1/advent/operator-metrics").cookie(operator)).andExpect(jsonPath("$.reminderSubscribers").value(before + 1))
            jdbc.update("UPDATE advent_reminder_preferences SET enabled = FALSE WHERE user_id = ?", id)
            mvc.perform(get("/v1/advent/operator-metrics").cookie(operator)).andExpect(jsonPath("$.reminderSubscribers").value(before))
            mvc.perform(get("/v1/advent/operator-metrics").cookie(other)).andExpect(status().isNotFound)
            mvc.perform(get("/v1/advent/operator-metrics").cookie(operator)).andExpect(status().isOk)
                .andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(jsonPath("$.generatedAt").value("2026-12-01T12:00:00Z"))
                .andExpect(jsonPath("$.days.length()").value(24))
                .andExpect(content().string(not(containsString("correctChoice"))))
            jdbc.update("UPDATE troupe_memberships SET status = 'INACTIVE' WHERE user_id = ? AND troupe_id = ?", id, troupe)
            mvc.perform(get("/v1/advent/operator-metrics").cookie(operator)).andExpect(status().isForbidden)
            mvc.perform(get("/v1/advent/operator-warehouse").cookie(operator).header("Authorization", "Bearer ${"a".repeat(64)}")).andExpect(status().isForbidden)
        } finally { environment.propertySources.remove("operator-snapshot-http") }
    }

    @Test fun `preview capability requires both verified identity and active membership`() {
        val troupe = UUID.fromString("a0000001-0000-4000-8000-000000000001")
        jdbc.update("INSERT INTO troupes (id, name, slug, created_at) SELECT ?, 'Fictif', 'advent-security', CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM troupes WHERE id = ?)", troupe, troupe)
        val first = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "preview-capability-one", "patrice.lamarque@gmail.com", emailVerified = true)
        val second = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "preview-capability-two", "brousseau.ant@gmail.com", emailVerified = true)
        val third = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "preview-capability-third", "third@example.com", emailVerified = true)
        val ids = listOf("preview-capability-one", "preview-capability-two", "preview-capability-third").map { sub ->
            val id = jdbc.queryForObject("SELECT id FROM users WHERE google_sub = ?", UUID::class.java, sub)!!
            jdbc.update("INSERT INTO troupe_memberships (id, troupe_id, user_id, status, baseline_role, display_name, created_at, updated_at) VALUES (?, ?, ?, 'ACTIVE', 'MEMBER', 'Fictif', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", UUID.randomUUID(), troupe, id)
            id
        }
        environment.propertySources.addFirst(MapPropertySource("advent-preview-test", mapOf("hatcast.advent.excluded-user-ids" to "${ids[0]},${ids[1]}", "hatcast.advent-test.allowed-emails" to "patrice.lamarque@gmail.com,brousseau.ant@gmail.com", "hatcast.advent.preview-allowed-emails" to "patrice.lamarque@gmail.com,brousseau.ant@gmail.com")))
        try {
            for (invalid in listOf("", "one@example.test", "same@example.test,SAME@example.test")) {
                environment.propertySources.addFirst(MapPropertySource("invalid-preview-emails", mapOf("hatcast.advent.preview-allowed-emails" to invalid)))
                mvc.perform(get("/v1/advent/preview-capability").cookie(first)).andExpect(status().isOk).andExpect(jsonPath("$.productionPreview").value(false))
                environment.propertySources.remove("invalid-preview-emails")
            }
            `when`(clock.instant()).thenReturn(Instant.parse("2026-11-30T22:59:59Z"))
            for (day in listOf(7, 23)) {
                jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = ?", day)
                jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice, explanation) VALUES (?, 'Fictif', 'A', 'B', 'C', 1, 'Explication fictive')", day)
            }
            jdbc.update("UPDATE advent_quizzes SET story_0 = ?, story_1 = NULL, story_2 = ? WHERE quiz_day IN (7, 23)", "Récit privé\n\nété", "Suite fictive")
            for (cookie in listOf(first, second)) mvc.perform(get("/v1/advent/session").cookie(cookie))
                .andExpect(status().isOk).andExpect(jsonPath("$.productionPreview").value(true))
                .andExpect(jsonPath("$.testControls").value(false))
            mvc.perform(get("/v1/advent/session").cookie(first)).andExpect(jsonPath("$.canPublishAwards").value(true))
            mvc.perform(get("/v1/advent/session").cookie(second)).andExpect(jsonPath("$.canPublishAwards").value(false))
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/v1/advent/final-awards/publication")
                .cookie(second).with(csrf()).contentType("application/json").content("""{"published":true}"""))
                .andExpect(status().isNotFound)
            mvc.perform(get("/v1/advent/session").cookie(third)).andExpect(jsonPath("$.productionPreview").value(false))
            for (cookie in listOf(first, second)) mvc.perform(get("/v1/advent/preview-capability").cookie(cookie))
                .andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(jsonPath("$.productionPreview").value(true)).andExpect(jsonPath("$.sessionId").doesNotExist())
            mvc.perform(get("/v1/advent/preview-capability").cookie(third)).andExpect(status().isOk).andExpect(jsonPath("$.productionPreview").value(false))
            val finale = "/v1/advent/christmas-matching"
            mvc.perform(get(finale).cookie(third).header("X-Advent-Preview", "true"))
                .andExpect(status().isNotFound)
            mvc.perform(get("$finale/portraits/${UUID.randomUUID()}").cookie(third).header("X-Advent-Preview", "true"))
                .andExpect(status().isNotFound)
            mvc.perform(post(finale).cookie(third).with(csrf()).header("X-Advent-Preview", "true")
                .contentType(MediaType.APPLICATION_JSON).content("""{"pairs":[]}"""))
                .andExpect(status().isNotFound)
            `when`(realClock.instant()).thenReturn(Instant.parse("2026-12-01T00:00:00Z"))
            doReturn("TIMESTAMP WITH TIME ZONE '2026-12-01 00:00:00+00'").`when`(databaseClock).expression
            mvc.perform(get("/v1/advent/editor/days").cookie(first)).andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(jsonPath("$.days", org.hamcrest.Matchers.hasItems(7, 23)))
            mvc.perform(get("/v1/advent/editor/days").cookie(third)).andExpect(status().isNotFound)
            mvc.perform(get("/v1/advent/editor/23").cookie(second)).andExpect(status().isOk)
            mvc.perform(get("/v1/advent/editor/25").cookie(first)).andExpect(status().isNotFound)
            val editorRead = mvc.perform(get("/v1/advent/editor/23").cookie(first)).andExpect(status().isOk)
                .andExpect(header().string("Cache-Control", "private, no-store")).andReturn()
            mvc.perform(get("/v1/advent/editor/23").cookie(third)).andExpect(status().isNotFound)
                .andExpect(content().string(not(containsString("Récit privé"))))
            val editorBody = json.readTree(editorRead.response.contentAsString)
            val editRequest = json.writeValueAsString(mapOf("version" to editorBody["version"].asText(), "content" to editorBody["content"]))
            mvc.perform(put("/v1/advent/editor/23").cookie(first).contentType(MediaType.APPLICATION_JSON).content(editRequest)).andExpect(status().isForbidden)
            mvc.perform(put("/v1/advent/editor/23").cookie(third).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(editRequest)).andExpect(status().isNotFound)
            mvc.perform(put("/v1/advent/editor/23").cookie(first).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(editRequest)).andExpect(status().isOk)
            mvc.perform(put("/v1/advent/editor/23").cookie(first).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(editRequest)).andExpect(status().isConflict)
            val secondView = json.readTree(mvc.perform(get("/v1/advent/editor/23").cookie(second)).andExpect(status().isOk).andReturn().response.contentAsString)
            val secondRequest = json.writeValueAsString(mapOf("version" to secondView["version"].asText(), "content" to secondView["content"]))
            mvc.perform(put("/v1/advent/editor/23").cookie(second).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(secondRequest)).andExpect(status().isOk)
            val token = json.readTree(mvc.perform(get("/v1/advent/session").cookie(first)).andReturn().response.contentAsString)["sessionId"].asText()
            fun awards(cookie: jakarta.servlet.http.Cookie, user: UUID, session: String = token) =
                get("/v1/advent/awards-preview").cookie(cookie).header("X-Advent-Test-Session", session)
                    .header("X-Advent-User", user.toString())
            mvc.perform(get("/v1/advent/awards-preview")).andExpect(status().isUnauthorized)
            mvc.perform(awards(first, ids[0])).andExpect(status().isNotFound)
            mvc.perform(awards(third, ids[2]).header("X-Advent-Preview", "true")).andExpect(status().isNotFound)
            for ((extra, value) in listOf("X-Advent-Test-Mode" to "true", "X-Advent-Simulated-Date" to "2026-12-13")) {
                mvc.perform(awards(first, ids[0]).header("X-Advent-Preview", "true").header(extra, value))
                    .andExpect(status().isNotFound)
            }
            mvc.perform(awards(first, ids[1]).header("X-Advent-Preview", "true")).andExpect(status().isConflict)
            mvc.perform(awards(first, ids[0], UUID.randomUUID().toString()).header("X-Advent-Preview", "true"))
                .andExpect(status().isConflict)
            org.mockito.Mockito.verifyNoInteractions(portraitStorage)
            mvc.perform(awards(first, ids[0]).header("X-Advent-Preview", "true")).andExpect(status().isServiceUnavailable)
            `when`(clock.instant()).thenReturn(Instant.parse("2026-12-25T12:00:00Z"))
            val filmId = UUID.randomUUID()
            val filmPath = "/v1/advent/final-awards/film/$filmId"
            val firstPart = ByteArray(FILM_BLOCK)
            "0000ftypisom".toByteArray().copyInto(firstPart)
            val lastPart = byteArrayOf(1, 2, 3)
            fun upload(part: Int, bytes: ByteArray) = put("$filmPath/$part?size=${FILM_BLOCK + 3}")
                .cookie(first).with(csrf()).header("X-Advent-Test-Session", token)
                .contentType(MediaType.APPLICATION_OCTET_STREAM).content(bytes)
            mvc.perform(upload(0, firstPart)).andExpect(status().isOk)
            mvc.perform(get("$filmPath?draft=true").cookie(first)).andExpect(status().isNotFound)
            mvc.perform(upload(1, lastPart)).andExpect(status().isOk)
            mvc.perform(get("$filmPath?draft=true").cookie(second)).andExpect(status().isNotFound)
            mvc.perform(get(filmPath).cookie(third)).andExpect(status().isNotFound)
            mvc.perform(get("$filmPath?draft=true").cookie(first).header("Range", "bytes=${FILM_BLOCK - 1}-"))
                .andExpect(status().isPartialContent).andExpect(content().bytes(byteArrayOf(0, 1, 2, 3)))
                .andExpect(header().string("Cache-Control", "private, no-store"))
            mvc.perform(put("$filmPath/previewed").cookie(first).with(csrf()).header("X-Advent-Test-Session", token))
                .andExpect(status().isOk)
            fun publish(value: Boolean) = put("/v1/advent/final-awards/publication").cookie(first).with(csrf())
                .header("X-Advent-Test-Session", token).contentType(MediaType.APPLICATION_JSON)
                .content("""{"published":$value,"filmId":"$filmId"}""")
            mvc.perform(publish(true)).andExpect(status().isConflict)
            val fictiveAwards = "<!doctype html><h1>Prix fictif</h1>".toByteArray()
            `when`(portraitStorage.readAwardsPreview("impro-selector-avent-content-private")).thenReturn(fictiveAwards)
            `when`(clock.instant()).thenReturn(Instant.parse("2026-12-26T12:00:00Z"))
            val morning = Instant.parse("2026-12-26T09:00:00Z")
            val recipient = ids[2]
            jdbc.update("INSERT INTO advent_reminder_preferences (user_id, enabled) VALUES (?, TRUE)", recipient)
            jdbc.update("INSERT INTO advent_reminder_devices (id, user_id, endpoint, p256dh_key, auth_key, created_at) VALUES (?, ?, ?, 'key', 'auth', CURRENT_TIMESTAMP)", UUID.randomUUID(), recipient, "https://fixture.invalid/$recipient")
            org.junit.jupiter.api.Assertions.assertTrue(reminders.reserveAwards(troupe, morning).isEmpty())
            mvc.perform(publish(true)).andExpect(status().isOk)
            org.junit.jupiter.api.Assertions.assertTrue(reminders.reserveAwards(troupe, morning.minusSeconds(1)).isEmpty())
            org.junit.jupiter.api.Assertions.assertTrue(reminders.reserveAwards(troupe, morning.plusSeconds(7200)).isEmpty())
            org.junit.jupiter.api.Assertions.assertEquals(listOf(recipient), reminders.reserveAwards(troupe, morning))
            org.junit.jupiter.api.Assertions.assertTrue(reminders.reserveAwards(troupe, morning.plusSeconds(300)).isEmpty())
            mvc.perform(get("$filmPath?download=true").cookie(third).header("Range", "bytes=-3"))
                .andExpect(header().string("Content-Disposition", "attachment; filename=palmares-avent.mp4"))
                .andExpect(status().isPartialContent).andExpect(content().bytes(lastPart))
            mvc.perform(publish(false)).andExpect(status().isOk)
            jdbc.update("DELETE FROM advent_awards_invitations WHERE user_id = ?", recipient)
            jdbc.update("DELETE FROM advent_reminder_devices WHERE user_id = ?", recipient)
            jdbc.update("DELETE FROM advent_reminder_preferences WHERE user_id = ?", recipient)
            mvc.perform(get("$filmPath?download=true").cookie(third)).andExpect(status().isNotFound)
            mvc.perform(get(filmPath).cookie(third)).andExpect(status().isNotFound)
            mvc.perform(awards(third, ids[2]).header("X-Advent-Preview", "true")).andExpect(status().isNotFound)
            mvc.perform(awards(second, ids[1]).header("X-Advent-Preview", "true"))
                .andExpect(status().isOk).andExpect(content().contentType(MediaType.APPLICATION_OCTET_STREAM))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(content().bytes(fictiveAwards))
            `when`(clock.instant()).thenReturn(Instant.parse("2026-11-30T22:59:59Z"))
            mvc.perform(get("/v1/advent/calendar").cookie(first).header("X-Advent-Test-Session", token).header("X-Advent-Preview", "true"))
                .andExpect(status().isOk).andExpect(jsonPath("$.days[24].state").value("christmas"))
                .andExpect(header().string("Cache-Control", "private, no-store"))
            mvc.perform(get("/v1/advent/calendar").cookie(third).header("X-Advent-Test-Session", token).header("X-Advent-Preview", "true"))
                .andExpect(status().isNotFound)
            mvc.perform(get("/v1/advent/entry").cookie(third)).andExpect(status().isNotFound)
            `when`(clock.instant()).thenReturn(Instant.parse("2026-11-30T23:00:00Z"))
            mvc.perform(get("/v1/advent/entry").cookie(third)).andExpect(status().isOk)
            val rankingBefore = json.readTree(mvc.perform(get("/v1/advent/ranking").cookie(third).header("X-Advent-Test-Session", token)).andExpect(status().isOk).andReturn().response.contentAsString)
            `when`(clock.instant()).thenReturn(Instant.parse("2026-11-30T22:59:59Z"))
            for ((cookie, day) in listOf(first to 23, first to 7, second to 7)) {
                val prefix = "/v1/advent/doors/$day"
                mvc.perform(get(prefix).cookie(cookie).header("X-Advent-Test-Session", token)).andExpect(status().isNotFound).andExpect(header().string("Cache-Control", "private, no-store")).andExpect(content().string(not(containsString("Récit privé"))))
                mvc.perform(get(prefix).cookie(cookie).header("X-Advent-Test-Session", token).header("X-Advent-Preview", "true"))
                    .andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store")).andExpect(jsonPath("$.statements[0]").value("A"))
                    .andExpect(jsonPath("$.stories[0]").value("Récit privé\n\nété")).andExpect(jsonPath("$.stories[1]").isEmpty).andExpect(jsonPath("$.stories[2]").value("Suite fictive"))
                    .andExpect(jsonPath("$.falseChoice").doesNotExist()).andExpect(jsonPath("$.explanation").doesNotExist()).andExpect(jsonPath("$.correct").doesNotExist()).andExpect(jsonPath("$.points").doesNotExist())
                val reconciliation = mvc.perform(post("$prefix/answer/reconcile").cookie(cookie).with(csrf()).header("X-Advent-Test-Session", token).header("X-Advent-Preview", "true"))
                    .andExpect(status().isOk).andExpect(jsonPath("$.status").value("available")).andReturn()
                val generation = json.readTree(reconciliation.response.contentAsString)["generation"].asText()
                val attempt = UUID.randomUUID()
                mvc.perform(post("$prefix/answer/reserve").cookie(cookie).with(csrf()).header("X-Advent-Test-Session", token).header("X-Advent-Preview", "true").contentType(MediaType.APPLICATION_JSON).content("""{"attemptId":"$attempt","generation":"$generation"}"""))
                    .andExpect(status().isOk)
                mvc.perform(post("$prefix/answer").cookie(cookie).with(csrf()).header("X-Advent-Test-Session", token).header("X-Advent-Preview", "true").contentType(MediaType.APPLICATION_JSON).content("""{"attemptId":"$attempt","choice":1}"""))
                    .andExpect(status().isOk).andExpect(jsonPath("$.status").value("recorded"))
                mvc.perform(post("$prefix/answer").cookie(cookie).with(csrf()).header("X-Advent-Test-Session", token).header("X-Advent-Preview", "true").contentType(MediaType.APPLICATION_JSON).content("""{"attemptId":"$attempt","choice":0}"""))
                    .andExpect(status().isOk).andExpect(jsonPath("$.status").value("recorded"))
                mvc.perform(get("$prefix/result").cookie(cookie).header("X-Advent-Test-Session", token).header("X-Advent-Preview", "true"))
                    .andExpect(status().isOk).andExpect(jsonPath("$.correct").value(true)).andExpect(jsonPath("$.explanation").value("Explication fictive"))
            }
            mvc.perform(get("/v1/advent/doors/23/result").cookie(first).header("X-Advent-Test-Session", token).header("X-Advent-Preview", "true"))
                .andExpect(status().isOk).andExpect(jsonPath("$.selectedChoice").value(1))
            mvc.perform(get("/v1/advent/doors/23/history").cookie(first).header("X-Advent-Test-Session", token).header("X-Advent-Preview", "true"))
                .andExpect(status().isOk).andExpect(jsonPath("$.priorityResult.selectedChoice").value(1))
            mvc.perform(get("/v1/advent/doors/23/history").cookie(third).header("X-Advent-Test-Session", token).header("X-Advent-Preview", "true"))
                .andExpect(status().isNotFound)
            mvc.perform(get("/v1/advent/doors/23/history").cookie(second).header("X-Advent-Test-Session", token).header("X-Advent-Preview", "true"))
                .andExpect(status().isOk).andExpect(jsonPath("$.priorityResult.day").value(7))
            org.mockito.Mockito.clearInvocations(portraitStorage)
            mvc.perform(awards(first, ids[0]).header("X-Advent-Preview", "true"))
                .andExpect(status().isPreconditionFailed)
                .andExpect(content().string(not(containsString("Prix fictif"))))
            org.mockito.Mockito.verifyNoInteractions(portraitStorage)
            // Preview identities cannot use the isolated opening-replay operation.
            mvc.perform(get("/v1/advent/entry/replay").cookie(first).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true").header("X-Advent-User", ids[0].toString())).andExpect(status().isNotFound)
            mvc.perform(post("/v1/advent/entry/replay").cookie(first).with(csrf()).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true").header("X-Advent-User", ids[0].toString()).contentType(MediaType.APPLICATION_JSON).content("""{"date":"2026-12-01"}""")).andExpect(status().isNotFound)
            // The operator prepares the ordinary day even when the tab simulates another day.
            `when`(clock.isolatedControlsAllowed()).thenReturn(true)
            `when`(clock.instant()).thenReturn(Instant.parse("2026-12-01T12:00:00Z"))
            jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = 1")
            jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (1, 'Fictif', 'A', 'B', 'C', 0)")
            jdbc.update("INSERT INTO advent_member_answers (user_id, quiz_day, answer_id, choice, correct_choice, answered_at, reveal_at) VALUES (?, 1, ?, 0, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", ids[0], UUID.randomUUID())
            jdbc.update("INSERT INTO advent_member_dismissals (user_id, dismissed_on) VALUES (?, ?)", ids[0], java.time.LocalDate.of(2026, 12, 1))
            val replayHeaders = mapOf("X-Advent-Test-Session" to token, "X-Advent-Test-Mode" to "true", "X-Advent-User" to ids[0].toString(), "X-Advent-Simulated-Date" to "2026-12-07")
            fun replayGet() = get("/v1/advent/entry/replay").cookie(first).also { request -> replayHeaders.forEach { (key, value) -> request.header(key, value) } }
            fun replayPost(date: String, user: String = ids[0].toString(), session: String = token) = post("/v1/advent/entry/replay").cookie(first).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""{"date":"$date"}""").also { request -> (replayHeaders + mapOf("X-Advent-User" to user, "X-Advent-Test-Session" to session)).forEach { (key, value) -> request.header(key, value) } }
            mvc.perform(replayGet()).andExpect(status().isOk).andExpect(jsonPath("$.date").value("2026-12-01")).andExpect(jsonPath("$.eligible").value(true))
            mvc.perform(replayPost("2026-12-07")).andExpect(status().isConflict)
            mvc.perform(replayPost("2026-12-01", user = ids[1].toString())).andExpect(status().isConflict)
            mvc.perform(replayPost("2026-12-01", session = UUID.randomUUID().toString())).andExpect(status().isConflict)
            mvc.perform(replayPost("2026-12-01")).andExpect(status().isOk)
            assert(jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_answers WHERE user_id = ? AND quiz_day = 1", Int::class.java, ids[0]) == 0)
            assert(jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_answers WHERE user_id = ? AND quiz_day = 7", Int::class.java, ids[0]) == 1)
            assert(jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_answers WHERE user_id = ? AND quiz_day = 7", Int::class.java, ids[1]) == 1)
            assert(jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_dismissals WHERE user_id = ? AND dismissed_on = ?", Int::class.java, ids[0], java.time.LocalDate.of(2026, 12, 1)) == 0)
            mvc.perform(get("/v1/advent/entry").cookie(first)).andExpect(status().isOk).andExpect(jsonPath("$.autoOpen").value(true))
            `when`(clock.isolatedControlsAllowed()).thenReturn(false)
            `when`(clock.instant()).thenReturn(Instant.parse("2026-11-30T22:59:59Z"))
            mvc.perform(post("/v1/advent/session/reset").cookie(first).with(csrf()).header("X-Advent-Test-Session", token).header("X-Advent-Preview", "true")).andExpect(status().isNotFound)
            val firstAnswer = json.readTree(mvc.perform(get("/v1/advent/doors/23/answer").cookie(first).header("X-Advent-Test-Session", token).header("X-Advent-Preview", "true")).andExpect(status().isOk).andReturn().response.contentAsString)["replayToken"].asText()
            fun previewReplay(cookie: jakarta.servlet.http.Cookie, day: Int, answer: String, close: Boolean = false) = post("/v1/advent/doors/$day/answer/replay").cookie(cookie).with(csrf()).header("X-Advent-Test-Session", token).header("X-Advent-Preview", "true").contentType(MediaType.APPLICATION_JSON).content("""{"replayToken":"$answer","close":$close}""")
            mvc.perform(previewReplay(first, 23, firstAnswer, true)).andExpect(status().isNotFound)
            mvc.perform(previewReplay(third, 23, firstAnswer)).andExpect(status().isNotFound)
            mvc.perform(previewReplay(second, 23, firstAnswer)).andExpect(status().isOk)
            assert(jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_answers WHERE user_id = ? AND quiz_day = 23", Int::class.java, ids[0]) == 1)
            mvc.perform(previewReplay(first, 23, firstAnswer)).andExpect(status().isOk).andExpect(jsonPath("$.status").value("available"))
            assert(jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_answers WHERE user_id = ? AND quiz_day = 7", Int::class.java, ids[0]) == 1)
            assert(jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_answers WHERE user_id = ? AND quiz_day = 7", Int::class.java, ids[1]) == 1)
            mvc.perform(get("/v1/advent/doors/23/result").cookie(second).header("X-Advent-Test-Session", token).header("X-Advent-Preview", "true")).andExpect(status().isNotFound)
            mvc.perform(get("/v1/advent/doors/23").cookie(third).header("X-Advent-Test-Session", token).header("X-Advent-Preview", "true")).andExpect(status().isNotFound)
            mvc.perform(get("/v1/advent/doors/23").cookie(first).header("X-Advent-Test-Session", token).header("X-Advent-Preview", "true").header("X-Advent-Simulated-Date", "2026-12-23")).andExpect(status().isNotFound)
            `when`(clock.instant()).thenReturn(Instant.parse("2026-11-30T23:00:00Z"))
            val rankingAfter = json.readTree(mvc.perform(get("/v1/advent/ranking").cookie(third).header("X-Advent-Test-Session", token)).andExpect(status().isOk).andReturn().response.contentAsString)
            assert(rankingBefore == rankingAfter)
            mvc.perform(get("/v1/advent/doors/23/result").cookie(third).header("X-Advent-Test-Session", token)).andExpect(status().isNotFound)
            val unverified = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "preview-capability-one", "patrice.lamarque@gmail.com", emailVerified = false)
            mvc.perform(awards(unverified, ids[0]).header("X-Advent-Preview", "true")).andExpect(status().isNotFound)
            mvc.perform(get("/v1/advent/session").cookie(unverified)).andExpect(status().isOk).andExpect(jsonPath("$.productionPreview").value(false))
            mvc.perform(get("/v1/advent/preview-capability").cookie(unverified)).andExpect(jsonPath("$.productionPreview").value(false))
            mvc.perform(get("/v1/advent/doors/23").cookie(unverified).header("X-Advent-Test-Session", token).header("X-Advent-Preview", "true")).andExpect(status().isNotFound)
            mvc.perform(previewReplay(unverified, 23, firstAnswer)).andExpect(status().isNotFound)
            mvc.perform(get("/v1/advent/editor/days").cookie(unverified)).andExpect(status().isNotFound)
            mvc.perform(get("/v1/advent/editor/23").cookie(unverified)).andExpect(status().isNotFound)
            mvc.perform(put("/v1/advent/editor/23").cookie(unverified).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(editRequest)).andExpect(status().isNotFound)
            jdbc.update("UPDATE troupe_memberships SET status = 'INACTIVE' WHERE troupe_id = ? AND user_id = ?", troupe, ids[0])
            mvc.perform(awards(first, ids[0]).header("X-Advent-Preview", "true")).andExpect(status().isForbidden)
            mvc.perform(get("/v1/advent/editor/days").cookie(first)).andExpect(status().isForbidden)
            mvc.perform(get("/v1/advent/editor/23").cookie(first)).andExpect(status().isForbidden)
            mvc.perform(put("/v1/advent/editor/23").cookie(first).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(editRequest)).andExpect(status().isForbidden)
            mvc.perform(get("/v1/advent/session").cookie(first)).andExpect(status().isForbidden)
            mvc.perform(get("/v1/advent/preview-capability").cookie(first)).andExpect(status().isForbidden).andExpect(header().string("Cache-Control", "private, no-store"))
        } finally {
            environment.propertySources.remove("advent-preview-test")
        }
    }
    @Test fun `anonymous and unrelated user cannot access member data and errors are not cached`() {
        val cookie = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "outsider-advent-member")
        for (path in listOf("/v1/advent/editor/days", "/v1/advent/editor/23", "/v1/advent/preview-capability", "/v1/advent/discovery", "/v1/advent/entry", "/v1/advent/clock", "/v1/advent/doors/1", "/v1/advent/doors/1/answer", "/v1/advent/doors/1/result", "/v1/advent/results/latest-unseen", "/v1/advent/ranking", "/v1/advent/calendar", "/v1/advent/doors/1/history", "/v1/advent/doors/1?bonus=true", "/v1/advent/doors/1/answer?bonus=true", "/v1/advent/doors/1/result?bonus=true", "/v1/advent/doors/1/history?bonus=true", "/v1/advent/editor/1?bonus=true", "/v1/advent/doors/1/bonus-elf-download")) {
            mvc.perform(get(path)).andExpect(status().isUnauthorized).andExpect(header().string("Cache-Control", "private, no-store"))
            mvc.perform(get(path).cookie(cookie)).andExpect(status().isForbidden).andExpect(header().string("Cache-Control", "private, no-store"))
        }
        val editorBody = """{"version":"fictional","content":{"statements":["A","B","C"],"stories":[null,null,null],"falseChoice":0,"explanation":null}}"""
        mvc.perform(put("/v1/advent/editor/23").with(csrf()).contentType(MediaType.APPLICATION_JSON).content(editorBody)).andExpect(status().isUnauthorized)
        mvc.perform(put("/v1/advent/editor/23").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(editorBody)).andExpect(status().isForbidden)
        mvc.perform(post("/v1/advent/discovery").with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""{"attemptId":"${UUID.randomUUID()}"}""")).andExpect(status().isUnauthorized).andExpect(header().string("Cache-Control", "private, no-store"))
        mvc.perform(post("/v1/advent/discovery").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""{"attemptId":"${UUID.randomUUID()}"}""")).andExpect(status().isForbidden).andExpect(header().string("Cache-Control", "private, no-store"))
    }
    @Test fun `authorized clock serializes coherent projection without caching`() {
        val troupe = UUID.fromString("a0000001-0000-4000-8000-000000000001")
        jdbc.update("INSERT INTO troupes (id, name, slug, created_at) SELECT ?, 'Fictif', 'advent-security', CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM troupes WHERE id = ?)", troupe, troupe)
        val cookie = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "clock-projection-http-member")
        val user = jdbc.queryForObject("SELECT id FROM users WHERE google_sub = ?", UUID::class.java, "clock-projection-http-member")!!
        jdbc.update("INSERT INTO troupe_memberships (id, troupe_id, user_id, status, baseline_role, display_name, created_at, updated_at) VALUES (?, ?, ?, 'ACTIVE', 'MEMBER', 'Fictif', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", UUID.randomUUID(), troupe, user)
        `when`(clock.instant()).thenReturn(Instant.parse("2026-12-24T22:59:59Z"))
        val session = json.readTree(mvc.perform(get("/v1/advent/session").cookie(cookie)).andExpect(status().isOk).andReturn().response.contentAsString)["sessionId"].asText()
        mvc.perform(get("/v1/advent/clock").cookie(cookie).header("X-Advent-Test-Session", session))
            .andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store"))
            .andExpect(jsonPath("$.date").value("2026-12-24"))
            .andExpect(jsonPath("$.effectiveInstant").value("2026-12-24T22:59:59Z"))
            .andExpect(jsonPath("$.nextMidnight").value("2026-12-24T23:00:00Z"))
            .andExpect(jsonPath("$.simulated").value(false))
    }
    @Test fun `discovery requires current authorized session and enforces mode`() {
        val troupe = UUID.fromString("a0000001-0000-4000-8000-000000000001")
        jdbc.update("INSERT INTO troupes (id, name, slug, created_at) SELECT ?, 'Fictif', 'advent-security', CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM troupes WHERE id = ?)", troupe, troupe)
        val cookie = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "discovery-http-member")
        val user = jdbc.queryForObject("SELECT id FROM users WHERE google_sub = ?", UUID::class.java, "discovery-http-member")!!
        jdbc.update("INSERT INTO troupe_memberships (id, troupe_id, user_id, status, baseline_role, display_name, created_at, updated_at) VALUES (?, ?, ?, 'ACTIVE', 'MEMBER', 'Fictif', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", UUID.randomUUID(), troupe, user)
        `when`(clock.instant()).thenReturn(Instant.parse("2026-12-01T12:00:00Z"))
        val session = json.readTree(mvc.perform(get("/v1/advent/session").cookie(cookie)).andExpect(status().isOk).andReturn().response.contentAsString)["sessionId"].asText()
        val issued = mvc.perform(get("/v1/advent/discovery").cookie(cookie).header("X-Advent-Test-Session", session))
            .andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store")).andExpect(jsonPath("$.discovered").value(false)).andReturn()
        val attempt = json.readTree(issued.response.contentAsString)["attemptId"].asText()
        val body = """{"attemptId":"$attempt"}"""
        mvc.perform(post("/v1/advent/discovery").cookie(cookie).with(csrf()).header("X-Advent-Test-Session", UUID.randomUUID().toString()).contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isConflict).andExpect(header().string("Cache-Control", "private, no-store"))
        mvc.perform(post("/v1/advent/discovery").cookie(cookie).with(csrf()).header("X-Advent-Test-Session", session).header("X-Advent-Simulated-Date", "2026-12-02").contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isNotFound).andExpect(header().string("Cache-Control", "private, no-store"))
        mvc.perform(post("/v1/advent/discovery").cookie(cookie).with(csrf()).header("X-Advent-Test-Session", session).header("X-Advent-Test-Mode", "true").contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isNotFound)
        jdbc.update("UPDATE advent_member_discovery_attempts SET expires_at = ? WHERE attempt_id = ?", java.sql.Timestamp.from(Instant.parse("2026-12-01T12:00:00Z")), UUID.fromString(attempt))
        mvc.perform(post("/v1/advent/discovery").cookie(cookie).with(csrf()).header("X-Advent-Test-Session", session).contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isConflict)
        assert(jdbc.queryForObject("SELECT COUNT(*) FROM advent_member_discovery_attempts WHERE attempt_id = ?", Int::class.java, UUID.fromString(attempt)) == 0)
        val renewed = mvc.perform(get("/v1/advent/discovery").cookie(cookie).header("X-Advent-Test-Session", session)).andExpect(status().isOk).andReturn()
        val renewedAttempt = json.readTree(renewed.response.contentAsString)["attemptId"].asText()
        val renewedBody = """{"attemptId":"$renewedAttempt"}"""
        mvc.perform(post("/v1/advent/discovery").cookie(cookie).with(csrf()).header("X-Advent-Test-Session", session).contentType(MediaType.APPLICATION_JSON).content(renewedBody))
            .andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store")).andExpect(jsonPath("$.days[0].day").value(1))
        mvc.perform(get("/v1/advent/discovery").cookie(cookie).header("X-Advent-Test-Session", session))
            .andExpect(status().isOk).andExpect(jsonPath("$.discovered").value(true))
    }
    @Test fun `late mode and history projection remain private across authenticated members`() {
        val troupe = UUID.fromString("a0000001-0000-4000-8000-000000000001")
        jdbc.update("INSERT INTO troupes (id, name, slug, created_at) SELECT ?, 'Troupe fictive', 'advent-security', CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM troupes WHERE id = ?)", troupe, troupe)
        val alice = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "late-http-alice")
        val bob = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "late-http-bob")
        for (sub in listOf("late-http-alice", "late-http-bob")) {
            val user = jdbc.queryForObject("SELECT id FROM users WHERE google_sub = ?", UUID::class.java, sub)!!
            jdbc.update("INSERT INTO troupe_memberships (id, troupe_id, user_id, status, baseline_role, display_name, created_at, updated_at) VALUES (?, ?, ?, 'ACTIVE', 'MEMBER', 'Fictif', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", UUID.randomUUID(), troupe, user)
        }
        jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = 12")
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (12, 'Fictif', 'A', 'B', 'C', 1)")
        `when`(clock.instant()).thenReturn(Instant.parse("2026-12-13T12:00:00Z"))
        val token = json.readTree(mvc.perform(get("/v1/advent/session").cookie(alice)).andExpect(status().isOk).andReturn().response.contentAsString)["sessionId"].asText()
        val history = "/v1/advent/doors/12/history"
        val prefix = "/v1/advent/doors/12/answer"
        mvc.perform(get(history).cookie(alice).header("X-Advent-Test-Session", token))
            .andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store"))
            .andExpect(jsonPath("$.falseChoice").doesNotExist()).andExpect(jsonPath("$.result").doesNotExist())
        mvc.perform(post("$prefix/reconcile").cookie(alice).with(csrf()).header("X-Advent-Test-Session", token))
            .andExpect(status().isOk).andExpect(jsonPath("$.status").value("closed"))
        val late = mvc.perform(post("$prefix/reconcile").cookie(alice).with(csrf()).header("X-Advent-Test-Session", token).contentType(MediaType.APPLICATION_JSON).content("""{"late":true}"""))
            .andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store")).andExpect(jsonPath("$.status").value("available")).andReturn()
        val generation = json.readTree(late.response.contentAsString)["generation"].asText()
        val attempt = UUID.randomUUID()
        mvc.perform(post("$prefix/reserve").cookie(alice).with(csrf()).header("X-Advent-Test-Session", token).contentType(MediaType.APPLICATION_JSON).content("""{"attemptId":"$attempt","generation":"$generation"}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.status").value("available"))
        mvc.perform(post(prefix).cookie(bob).with(csrf()).header("X-Advent-Test-Session", token).contentType(MediaType.APPLICATION_JSON).content("""{"attemptId":"$attempt","choice":1}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.status").value("stale"))
        mvc.perform(post(prefix).cookie(alice).with(csrf()).header("X-Advent-Test-Session", token).contentType(MediaType.APPLICATION_JSON).content("""{"attemptId":"$attempt","choice":1}"""))
            .andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store")).andExpect(jsonPath("$.late").value(true))
        mvc.perform(get("/v1/advent/doors/12/result").cookie(alice).header("X-Advent-Test-Session", token))
            .andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store"))
            .andExpect(jsonPath("$.late").value(true)).andExpect(jsonPath("$.responsePoints").value(0)).andExpect(jsonPath("$.participationPoints").value(0)).andExpect(jsonPath("$.bonusPoints").value(0))
        mvc.perform(get(history).cookie(bob).header("X-Advent-Test-Session", token))
            .andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store"))
            .andExpect(jsonPath("$.falseChoice").doesNotExist()).andExpect(jsonPath("$.result").doesNotExist())
        mvc.perform(get("/v1/advent/doors/12/result").cookie(bob).header("X-Advent-Test-Session", token))
            .andExpect(status().isNotFound).andExpect(header().string("Cache-Control", "private, no-store"))
        val votes = "/v1/advent/doors/12/result/votes"
        mvc.perform(get(votes)).andExpect(status().isUnauthorized)
        mvc.perform(get(votes).cookie(bob).header("X-Advent-Test-Session", token)).andExpect(status().isNotFound)
        mvc.perform(get(votes).cookie(alice).header("X-Advent-Test-Session", token))
            .andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store"))
            .andExpect(content().json("""{"total":0,"counts":[0,0,0]}""", org.springframework.test.json.JsonCompareMode.STRICT))
        jdbc.update("INSERT INTO advent_bonus_quizzes (quiz_day, character_key, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (12, 'http-votes-bonus', 'Bonus', 'D', 'E', 'F', 2)")
        val aliceId = jdbc.queryForObject("SELECT id FROM users WHERE google_sub = 'late-http-alice'", UUID::class.java)!!
        jdbc.update("INSERT INTO advent_bonus_answers (user_id, quiz_day, answer_id, choice, correct_choice, answered_at, reveal_at, late) VALUES (?, 12, ?, 2, 2, ?, ?, FALSE)",
            aliceId, UUID.randomUUID(), java.sql.Timestamp.from(Instant.parse("2026-12-12T12:00:00Z")), java.sql.Timestamp.from(Instant.parse("2026-12-12T23:00:00Z")))
        mvc.perform(get(votes).param("bonus", "true").cookie(alice).header("X-Advent-Test-Session", token))
            .andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store"))
            .andExpect(content().json("""{"total":1,"counts":[0,0,1]}""", org.springframework.test.json.JsonCompareMode.STRICT))
        jdbc.update("UPDATE troupe_memberships SET status = 'INACTIVE' WHERE troupe_id = ? AND user_id = (SELECT id FROM users WHERE google_sub = 'late-http-alice')", troupe)
        mvc.perform(get(votes).cookie(alice).header("X-Advent-Test-Session", token)).andExpect(status().isForbidden)
    }

    @Test fun `ordinary members cannot invoke controls or the old test API`() {
        val troupe = UUID.fromString("a0000001-0000-4000-8000-000000000001")
        jdbc.update("INSERT INTO troupes (id, name, slug, created_at) SELECT ?, 'Troupe fictive', 'advent-security', CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM troupes WHERE id = ?)", troupe, troupe)
        val cookie = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "advent-ordinary-controls")
        val user = jdbc.queryForObject("SELECT id FROM users WHERE google_sub = ?", UUID::class.java, "advent-ordinary-controls")!!
        jdbc.update("INSERT INTO troupe_memberships (id, troupe_id, user_id, status, baseline_role, display_name, created_at, updated_at) VALUES (?, ?, ?, 'ACTIVE', 'MEMBER', 'Fictif', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", UUID.randomUUID(), troupe, user)
        val session = mvc.perform(get("/v1/advent/session").cookie(cookie)).andExpect(status().isOk).andExpect(jsonPath("$.testControls").value(false)).andExpect(header().string("Cache-Control", "private, no-store")).andReturn()
        val token = json.readTree(session.response.contentAsString).get("sessionId").asText()
        mvc.perform(get("/v1/advent/clock").cookie(cookie).header("X-Advent-Test-Session", token).header("X-Advent-Simulated-Date", "2026-12-02"))
            .andExpect(status().isNotFound).andExpect(header().string("Cache-Control", "private, no-store"))
        mvc.perform(post("/v1/advent/doors/1/answer/reconcile").cookie(cookie).with(csrf()).header("X-Advent-Test-Session", token).header("X-Advent-Simulated-Date", "2026-12-02"))
            .andExpect(status().isNotFound).andExpect(header().string("Cache-Control", "private, no-store"))
        for (path in listOf("/v1/advent/clock/next-day", "/v1/advent/clock/previous-day", "/v1/advent/session/reset", "/v1/advent/doors/1/answer/replay"))
            mvc.perform(post(path).cookie(cookie).with(csrf()).header("X-Advent-Test-Session", UUID.randomUUID().toString()).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isNotFound).andExpect(header().string("Cache-Control", "private, no-store"))
        mvc.perform(post("/v1/advent/doors/1/answer/replay").cookie(cookie).with(csrf()).header("X-Advent-Test-Session", token).contentType(MediaType.APPLICATION_JSON).content("""{"replayToken":"${UUID.randomUUID()}","close":true}"""))
            .andExpect(status().isNotFound).andExpect(header().string("Cache-Control", "private, no-store"))
        mvc.perform(get("/v1/advent-test/session").cookie(cookie)).andExpect(status().isForbidden)
    }
    @Test fun `two verified operators and ordinary member share game and protected controls`() {
        val troupe = UUID.fromString("a0000001-0000-4000-8000-000000000001")
        jdbc.update("INSERT INTO troupes (id, name, slug, created_at) SELECT ?, 'Troupe fictive', 'advent-security', CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM troupes WHERE id = ?)", troupe, troupe)
        val first = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "shared-op-one", "op-one@example.com", emailVerified = true)
        val second = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "shared-op-two", "op-two@example.com", emailVerified = true)
        val member = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "shared-member")
        val ids = listOf("shared-op-one", "shared-op-two", "shared-member").map { sub ->
            val id = jdbc.queryForObject("SELECT id FROM users WHERE google_sub = ?", UUID::class.java, sub)!!
            jdbc.update("INSERT INTO troupe_memberships (id, troupe_id, user_id, status, baseline_role, display_name, created_at, updated_at) VALUES (?, ?, ?, 'ACTIVE', 'MEMBER', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", UUID.randomUUID(), troupe, id, "Fictif $sub")
            id
        }
        environment.propertySources.addFirst(MapPropertySource("advent-shared-test", mapOf("hatcast.advent.excluded-user-ids" to "${ids[0]},${ids[1]}", "hatcast.advent-test.allowed-emails" to "op-one@example.com,op-two@example.com")))
        `when`(clock.isolatedControlsAllowed()).thenReturn(true)
        `when`(clock.instant()).thenReturn(Instant.parse("2026-12-01T12:00:00Z"))
        jdbc.update("UPDATE advent_member_lock SET test_offset_seconds = 456 WHERE id = 1")
        try {
            val a = mvc.perform(get("/v1/advent/session").cookie(first)).andExpect(status().isOk).andExpect(jsonPath("$.testControls").value(true)).andReturn()
            val b = mvc.perform(get("/v1/advent/session").cookie(second)).andExpect(status().isOk).andExpect(jsonPath("$.testControls").value(true)).andReturn()
            val token = json.readTree(a.response.contentAsString).get("sessionId").asText()
            assert(token == json.readTree(b.response.contentAsString).get("sessionId").asText())
            val memberSession = mvc.perform(get("/v1/advent/session").cookie(member)).andExpect(jsonPath("$.testControls").value(false)).andReturn()
            assert(token == json.readTree(memberSession.response.contentAsString).get("sessionId").asText())
            jdbc.update("DELETE FROM advent_quizzes WHERE quiz_day = 1")
            jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) VALUES (1, 'Fictif', 'A', 'B', 'C', 0)")
            jdbc.update("INSERT INTO advent_bonus_quizzes (quiz_day, character_key, display_name, statement_0, statement_1, statement_2, false_choice) SELECT 1, 'security-bonus', 'Bonus fictif', 'A', 'B', 'C', 0 WHERE NOT EXISTS (SELECT 1 FROM advent_bonus_quizzes WHERE quiz_day=1)")
            mvc.perform(get("/v1/advent/doors/1?bonus=true").cookie(member).header("X-Advent-Test-Session", token)).andExpect(status().isNotFound)
            mvc.perform(get("/v1/advent/entry").cookie(member)).andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store")).andExpect(jsonPath("$.autoOpen").value(true)).andExpect(jsonPath("$.answer").doesNotExist()).andExpect(jsonPath("$.score").doesNotExist())
            mvc.perform(post("/v1/advent/entry/dismiss").cookie(member).with(csrf()).header("X-Advent-Test-Session", token)).andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store"))
            mvc.perform(get("/v1/advent/entry").cookie(member)).andExpect(jsonPath("$.autoOpen").value(false))
            mvc.perform(get("/v1/advent/entry").cookie(first)).andExpect(jsonPath("$.autoOpen").value(true))
            val reconciliation = mvc.perform(post("/v1/advent/doors/1/answer/reconcile").cookie(member).with(csrf()).header("X-Advent-Test-Session", token)).andExpect(status().isOk).andReturn()
            val generation = json.readTree(reconciliation.response.contentAsString).get("generation").asText()
            val attempt = UUID.randomUUID()
            mvc.perform(post("/v1/advent/doors/1/answer/reserve").cookie(member).with(csrf()).header("X-Advent-Test-Session", token).contentType(MediaType.APPLICATION_JSON).content("""{"attemptId":"$attempt","generation":"$generation"}""")).andExpect(status().isOk)
            mvc.perform(post("/v1/advent/doors/1/answer").cookie(member).with(csrf()).header("X-Advent-Test-Session", token).contentType(MediaType.APPLICATION_JSON).content("""{"attemptId":"$attempt","choice":0}""")).andExpect(status().isOk)
            mvc.perform(get("/v1/advent/doors/1?bonus=true").cookie(member).header("X-Advent-Test-Session", token)).andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store")).andExpect(jsonPath("$.name").value("Bonus fictif"))
            val bonusReconciliation = mvc.perform(post("/v1/advent/doors/1/answer/reconcile?bonus=true").cookie(member).with(csrf()).header("X-Advent-Test-Session", token)).andExpect(status().isOk).andReturn()
            val bonusGeneration = json.readTree(bonusReconciliation.response.contentAsString)["generation"].asText()
            val bonusAttempt = UUID.randomUUID()
            mvc.perform(post("/v1/advent/doors/1/answer/reserve?bonus=true").cookie(member).with(csrf()).header("X-Advent-Test-Session", token).contentType(MediaType.APPLICATION_JSON).content("""{"attemptId":"$bonusAttempt","generation":"$bonusGeneration"}""")).andExpect(status().isOk)
            mvc.perform(post("/v1/advent/doors/1/answer?bonus=true").cookie(member).with(csrf()).header("X-Advent-Test-Session", token).contentType(MediaType.APPLICATION_JSON).content("""{"attemptId":"$bonusAttempt","choice":0}""")).andExpect(status().isOk).andExpect(jsonPath("$.status").value("recorded"))
            mvc.perform(get("/v1/advent/doors/1/result?bonus=true").cookie(member).header("X-Advent-Test-Session", token)).andExpect(status().isNotFound).andExpect(header().string("Cache-Control", "private, no-store"))
            mvc.perform(get("/v1/advent/calendar").cookie(member).header("X-Advent-Test-Session", token))
                .andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(jsonPath("$.days[0].state").value("played")).andExpect(jsonPath("$.days[1].state").value("locked"))
            mvc.perform(get("/v1/advent/doors/2/history").cookie(member).header("X-Advent-Test-Session", token))
                .andExpect(status().isNotFound).andExpect(header().string("Cache-Control", "private, no-store"))
            val memberBoard = mvc.perform(get("/v1/advent/ranking").cookie(member).header("X-Advent-Test-Session", token)).andExpect(status().isOk).andExpect(jsonPath("$.ranking.score").value(0)).andReturn()
            val defaultBoard = mvc.perform(get("/v1/advent/ranking").cookie(first).header("X-Advent-Test-Session", token)).andExpect(status().isOk).andReturn()
            assert(json.readTree(defaultBoard.response.contentAsString)["ranking"]["entries"].first { it["name"].asText() == "Fictif shared-member" }["score"].asInt() == 0)
            mvc.perform(get("/v1/advent/ranking").cookie(member).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true")).andExpect(status().isNotFound)
            mvc.perform(post("/v1/advent/session/reset").cookie(second).with(csrf()).header("X-Advent-Test-Session", token)).andExpect(status().isNotFound)
            val operatorBoard = mvc.perform(get("/v1/advent/ranking").cookie(first).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true")).andExpect(status().isOk).andReturn()
            val memberJson = json.readTree(memberBoard.response.contentAsString)
            val operatorJson = json.readTree(operatorBoard.response.contentAsString)
            val pendingEntry = memberJson["ranking"]["entries"].first { it["mine"].asBoolean() }
            val operatorEntry = operatorJson["ranking"]["entries"].first { it["name"].asText() == "Fictif shared-member" }
            assert(pendingEntry["score"].asInt() == 0)
            assert(pendingEntry["pointTimeline"].isArray && pendingEntry["pointTimeline"].isEmpty)
            assert(operatorEntry["score"].asInt() == 27)
            assert(!operatorEntry.has("pointTimeline"))
            assert(!memberBoard.response.contentAsString.contains("correct"))
            jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) SELECT 2, 'Fictif', 'A', 'B', 'C', 0 WHERE NOT EXISTS (SELECT 1 FROM advent_quizzes WHERE quiz_day = 2)")
            jdbc.update("UPDATE advent_quizzes SET story_0 = ?, story_1 = NULL, story_2 = ? WHERE quiz_day = 2", "Récit futur\n\nété", "Fin fictive")
            mvc.perform(post("/v1/advent/doors/2/answer/reconcile").cookie(first).with(csrf()).header("X-Advent-Test-Session", token)).andExpect(status().isOk)
            mvc.perform(get("/v1/advent/doors/2").cookie(first).header("X-Advent-Test-Session", token)).andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store")).andExpect(jsonPath("$.stories[0]").value("Récit futur\n\nété")).andExpect(jsonPath("$.falseChoice").doesNotExist())
            mvc.perform(get("/v1/advent/doors/2").cookie(member).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true")).andExpect(status().isNotFound).andExpect(header().string("Cache-Control", "private, no-store")).andExpect(content().string(not(containsString("Récit futur"))))
            mvc.perform(get("/v1/advent/doors/2").cookie(first).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true")).andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store")).andExpect(jsonPath("$.stories[0]").value("Récit futur\n\nété")).andExpect(jsonPath("$.falseChoice").doesNotExist())
            jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) SELECT 3, 'Fictif', 'A', 'B', 'C', 0 WHERE NOT EXISTS (SELECT 1 FROM advent_quizzes WHERE quiz_day = 3)")
            mvc.perform(get("/v1/advent/doors/3").cookie(first).header("X-Advent-Test-Session", token)).andExpect(status().isOk)
            mvc.perform(get("/v1/advent/doors/3").cookie(member).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true")).andExpect(status().isNotFound)
            mvc.perform(get("/v1/advent/calendar").cookie(first).header("X-Advent-Test-Session", token)).andExpect(status().isOk).andExpect(jsonPath("$.days[1].state").value("today"))
            val future = mvc.perform(post("/v1/advent/doors/3/answer/reconcile").cookie(first).with(csrf()).header("X-Advent-Test-Session", token)).andExpect(status().isOk).andExpect(jsonPath("$.status").value("available")).andReturn()
            val futureGeneration = json.readTree(future.response.contentAsString)["generation"].asText()
            val futureAttempt = UUID.randomUUID()
            val futureBody = """{"attemptId":"$futureAttempt","generation":"$futureGeneration"}"""
            mvc.perform(post("/v1/advent/doors/3/answer/reserve").cookie(member).with(csrf()).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true").contentType(MediaType.APPLICATION_JSON).content(futureBody)).andExpect(status().isNotFound)
            mvc.perform(post("/v1/advent/doors/3/answer/reserve").cookie(first).with(csrf()).header("X-Advent-Test-Session", token).contentType(MediaType.APPLICATION_JSON).content(futureBody)).andExpect(status().isOk).andExpect(jsonPath("$.status").value("available"))
            val confirmBody = """{"attemptId":"$futureAttempt","choice":0}"""
            mvc.perform(post("/v1/advent/doors/3/answer").cookie(member).with(csrf()).header("X-Advent-Test-Session", token).contentType(MediaType.APPLICATION_JSON).content(confirmBody)).andExpect(status().isNotFound)
            val recordedFuture = mvc.perform(post("/v1/advent/doors/3/answer").cookie(first).with(csrf()).header("X-Advent-Test-Session", token).contentType(MediaType.APPLICATION_JSON).content(confirmBody)).andExpect(status().isOk).andExpect(jsonPath("$.status").value("recorded")).andReturn()
            mvc.perform(get("/v1/advent/doors/3/result").cookie(first).header("X-Advent-Test-Session", token)).andExpect(status().isNotFound)
            mvc.perform(get("/v1/advent/doors/3/result").cookie(member).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true")).andExpect(status().isNotFound)
            mvc.perform(get("/v1/advent/doors/3/result").cookie(second).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true")).andExpect(status().isNotFound)
            mvc.perform(get("/v1/advent/doors/3/result").cookie(first).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true")).andExpect(status().isNotFound)
            val answerId = json.readTree(recordedFuture.response.contentAsString)["replayToken"].asText()
            val acknowledgeBody = """{"answerId":"$answerId"}"""
            val replayBody = """{"replayToken":"$answerId"}"""
            mvc.perform(post("/v1/advent/doors/3/result/acknowledge").cookie(first).with(csrf()).header("X-Advent-Test-Session", token).contentType(MediaType.APPLICATION_JSON).content(acknowledgeBody)).andExpect(status().isNotFound)
            mvc.perform(post("/v1/advent/doors/3/answer/replay").cookie(member).with(csrf()).header("X-Advent-Test-Session", token).contentType(MediaType.APPLICATION_JSON).content(replayBody)).andExpect(status().isNotFound)
            mvc.perform(post("/v1/advent/doors/3/answer/replay").cookie(member).with(csrf()).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true").contentType(MediaType.APPLICATION_JSON).content(replayBody)).andExpect(status().isNotFound)
            mvc.perform(post("/v1/advent/doors/3/answer/replay").cookie(second).with(csrf()).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true").contentType(MediaType.APPLICATION_JSON).content(replayBody)).andExpect(status().isOk).andExpect(jsonPath("$.status").value("available"))
            mvc.perform(get("/v1/advent/doors/3/result").cookie(first).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true")).andExpect(status().isNotFound)
            mvc.perform(post("/v1/advent/doors/3/answer/replay").cookie(first).with(csrf()).header("X-Advent-Test-Session", token).contentType(MediaType.APPLICATION_JSON).content(replayBody)).andExpect(status().isOk).andExpect(jsonPath("$.status").value("available"))
            val replayGeneration = mvc.perform(post("/v1/advent/doors/3/answer/reconcile").cookie(first).with(csrf()).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true")).andExpect(status().isOk).andExpect(jsonPath("$.status").value("available")).andReturn()
            val nextGeneration = json.readTree(replayGeneration.response.contentAsString)["generation"].asText()
            val nextAttempt = UUID.randomUUID()
            mvc.perform(post("/v1/advent/doors/3/answer/reserve").cookie(first).with(csrf()).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true").contentType(MediaType.APPLICATION_JSON).content("""{"attemptId":"$nextAttempt","generation":"$nextGeneration"}""")).andExpect(status().isOk).andExpect(jsonPath("$.status").value("available"))
            mvc.perform(post("/v1/advent/doors/3/answer").cookie(first).with(csrf()).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true").contentType(MediaType.APPLICATION_JSON).content("""{"attemptId":"$nextAttempt","choice":1}""")).andExpect(status().isOk).andExpect(jsonPath("$.status").value("recorded"))
            mvc.perform(get("/v1/advent/doors/3/result").cookie(first).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true")).andExpect(status().isNotFound)
            mvc.perform(get("/v1/advent/doors/3/result").cookie(first).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true").header("X-Advent-Simulated-Date", "2026-12-04")).andExpect(status().isOk).andExpect(jsonPath("$.correct").value(false)).andExpect(jsonPath("$.seen").value(false))
            val simulated = "2026-12-02"
            val simulatedReconcile = mvc.perform(post("/v1/advent/doors/2/answer/reconcile").cookie(first).with(csrf()).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true").header("X-Advent-Simulated-Date", simulated)).andExpect(status().isOk).andExpect(jsonPath("$.status").value("available")).andReturn()
            val simulatedGeneration = json.readTree(simulatedReconcile.response.contentAsString).get("generation").asText()
            val simulatedAttempt = UUID.randomUUID()
            mvc.perform(post("/v1/advent/doors/2/answer/reserve").cookie(first).with(csrf()).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true").header("X-Advent-Simulated-Date", simulated).contentType(MediaType.APPLICATION_JSON).content("""{"attemptId":"$simulatedAttempt","generation":"$simulatedGeneration"}""")).andExpect(status().isOk).andExpect(jsonPath("$.status").value("available"))
            mvc.perform(post("/v1/advent/doors/2/answer").cookie(first).with(csrf()).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true").header("X-Advent-Simulated-Date", simulated).contentType(MediaType.APPLICATION_JSON).content("""{"attemptId":"$simulatedAttempt","choice":0}""")).andExpect(status().isOk).andExpect(jsonPath("$.status").value("recorded"))
            mvc.perform(get("/v1/advent/doors/2/answer").cookie(member).header("X-Advent-Test-Session", token)).andExpect(status().isNotFound).andExpect(header().string("Cache-Control", "private, no-store"))
            mvc.perform(get("/v1/advent/ranking").cookie(member).header("X-Advent-Test-Session", token)).andExpect(status().isOk).andExpect(jsonPath("$.ranking.score").value(0))
            mvc.perform(get("/v1/advent/clock").cookie(first).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true").header("X-Advent-Simulated-Date", "2026-12-02")).andExpect(status().isOk).andExpect(jsonPath("$.date").value("2026-12-02"))
            mvc.perform(get("/v1/advent/clock").cookie(second).header("X-Advent-Test-Session", token)).andExpect(status().isOk).andExpect(jsonPath("$.date").value("2026-12-01"))
            mvc.perform(get("/v1/advent/clock").cookie(member).header("X-Advent-Test-Session", token)).andExpect(status().isOk).andExpect(jsonPath("$.date").value("2026-12-01"))
            mvc.perform(get("/v1/advent/clock").cookie(second).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true").header("X-Advent-Simulated-Date", "2026-12-03")).andExpect(status().isOk).andExpect(jsonPath("$.date").value("2026-12-03"))
            mvc.perform(get("/v1/advent/clock").cookie(member).header("X-Advent-Test-Session", token).header("X-Advent-Simulated-Date", "2026-12-02")).andExpect(status().isNotFound)
            mvc.perform(get("/v1/advent/clock").cookie(first).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true").header("X-Advent-Simulated-Date", "2027-01-16")).andExpect(status().isBadRequest)
            mvc.perform(post("/v1/advent/clock/next-day").cookie(first).with(csrf()).header("X-Advent-Test-Session", token)).andExpect(status().isNotFound)
            `when`(clock.isolatedControlsAllowed()).thenReturn(false)
            mvc.perform(get("/v1/advent/ranking").cookie(first).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true")).andExpect(status().isNotFound)
            mvc.perform(get("/v1/advent/doors/2").cookie(first).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true")).andExpect(status().isNotFound)
            mvc.perform(get("/v1/advent/clock").cookie(first).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true").header("X-Advent-Simulated-Date", "2026-12-02"))
                .andExpect(status().isNotFound).andExpect(header().string("Cache-Control", "private, no-store"))
            `when`(clock.isolatedControlsAllowed()).thenReturn(true)
            assert(jdbc.queryForObject("SELECT test_offset_seconds FROM advent_member_lock WHERE id = 1", Long::class.java) == 456L)
            `when`(clock.instant()).thenReturn(Instant.parse("2026-12-01T23:00:00Z"))
            val atMidnight = mvc.perform(get("/v1/advent/ranking").cookie(second).header("X-Advent-Test-Session", token))
                .andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store")).andReturn()
            val revealedEntry = json.readTree(atMidnight.response.contentAsString)["ranking"]["entries"].first { it["name"].asText() == "Fictif shared-member" }
            val timeline = revealedEntry["pointTimeline"]
            assert(timeline.size() == 2)
            assert(timeline[0]["bonus"].asBoolean() == false && timeline[1]["bonus"].asBoolean())
            val fields = setOf("day", "bonus", "correct", "responsePoints", "participationPoints", "streakPoints", "quizPoints", "cumulativePoints")
            assert(timeline.all { it.fieldNames().asSequence().toSet() == fields })
            assert(timeline[1]["cumulativePoints"].asInt() == revealedEntry["score"].asInt())
            `when`(clock.instant()).thenReturn(Instant.parse("2026-12-01T12:00:00Z"))
            mvc.perform(post("/v1/advent/session/reset").cookie(second).with(csrf()).header("X-Advent-Test-Session", token).header("X-Advent-Test-Mode", "true")).andExpect(status().isOk)
            assert(jdbc.queryForObject("SELECT test_offset_seconds FROM advent_member_lock WHERE id = 1", Long::class.java) == 456L)
            mvc.perform(get("/v1/advent/clock").cookie(first).header("X-Advent-Test-Session", token)).andExpect(status().isConflict)
            mvc.perform(get("/v1/advent/clock").cookie(member).header("X-Advent-Test-Session", token)).andExpect(status().isConflict)
            mvc.perform(post("/v1/advent/doors/1/answer/reconcile").cookie(member).with(csrf()).header("X-Advent-Test-Session", token)).andExpect(status().isConflict)
            val fresh = mvc.perform(get("/v1/advent/session").cookie(member)).andExpect(status().isOk).andReturn()
            val freshToken = json.readTree(fresh.response.contentAsString).get("sessionId").asText()
            assert(freshToken != token)
            mvc.perform(post("/v1/advent/doors/1/answer/reconcile").cookie(member).with(csrf()).header("X-Advent-Test-Session", freshToken)).andExpect(status().isOk).andExpect(jsonPath("$.status").value("available"))
        } finally {
            environment.propertySources.remove("advent-shared-test")
            jdbc.update("UPDATE advent_member_lock SET test_offset_seconds = 0 WHERE id = 1")
        }
    }
    @Test fun `post commands enforce membership and isolate answers and acknowledgements`() {
        val troupe = UUID.fromString("a0000001-0000-4000-8000-000000000001")
        jdbc.update("INSERT INTO troupes (id, name, slug, created_at) SELECT ?, 'Troupe fictive', 'advent-security', CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM troupes WHERE id = ?)", troupe, troupe)
        val alice = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "advent-security-alice")
        val bob = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "advent-security-bob")
        val outsider = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "advent-security-outsider")
        for (sub in listOf("advent-security-alice", "advent-security-bob")) {
            val id = jdbc.queryForObject("SELECT id FROM users WHERE google_sub = ?", UUID::class.java, sub)!!
            jdbc.update("INSERT INTO troupe_memberships (id, troupe_id, user_id, status, baseline_role, display_name, created_at, updated_at) VALUES (?, ?, ?, 'ACTIVE', 'MEMBER', 'Fictif', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", UUID.randomUUID(), troupe, id)
        }
        val token = json.readTree(mvc.perform(get("/v1/advent/session").cookie(alice)).andExpect(status().isOk).andReturn().response.contentAsString).get("sessionId").asText()
        jdbc.update("INSERT INTO advent_quizzes (quiz_day, display_name, statement_0, statement_1, statement_2, false_choice) SELECT 1, 'Fictif', 'A', 'B', 'C', 0 WHERE NOT EXISTS (SELECT 1 FROM advent_quizzes WHERE quiz_day = 1)")
        `when`(clock.instant()).thenReturn(Instant.parse("2026-12-01T12:00:00Z"))
        val attempt = UUID.randomUUID()
        val paths = listOf(
            "/v1/advent/doors/1/answer/reconcile" to "{}",
            "/v1/advent/doors/1/answer/reserve" to """{"attemptId":"$attempt","generation":"${UUID.randomUUID()}"}""",
            "/v1/advent/doors/1/answer" to """{"choice":0,"attemptId":"$attempt"}""",
            "/v1/advent/doors/1/result/acknowledge" to """{"answerId":"${UUID.randomUUID()}"}""",
        )
        for ((path, body) in paths) {
            mvc.perform(post(path).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnauthorized).andExpect(header().string("Cache-Control", "private, no-store"))
            mvc.perform(post(path).cookie(outsider).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden).andExpect(header().string("Cache-Control", "private, no-store"))
        }
        val reconciliation = mvc.perform(post(paths[0].first).cookie(alice).header("X-Advent-Test-Session", token).with(csrf()))
            .andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store"))
            .andExpect(jsonPath("$.status").value("available")).andReturn()
        val generation = json.readTree(reconciliation.response.contentAsString).get("generation").asText()
        val reservation = """{"attemptId":"$attempt","generation":"$generation"}"""
        mvc.perform(post(paths[1].first).cookie(alice).header("X-Advent-Test-Session", token).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(reservation))
            .andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store")).andExpect(jsonPath("$.status").value("available"))
        mvc.perform(post(paths[2].first).cookie(bob).header("X-Advent-Test-Session", token).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(paths[2].second))
            .andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store")).andExpect(jsonPath("$.status").value("stale"))
        mvc.perform(post(paths[2].first).cookie(alice).header("X-Advent-Test-Session", token).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(paths[2].second))
            .andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store")).andExpect(jsonPath("$.status").value("recorded"))
        mvc.perform(get("/v1/advent/doors/1/result").cookie(alice).header("X-Advent-Test-Session", token))
            .andExpect(status().isNotFound).andExpect(header().string("Cache-Control", "private, no-store"))
        `when`(clock.instant()).thenReturn(Instant.parse("2026-12-01T23:00:00Z"))
        val result = mvc.perform(get("/v1/advent/doors/1/result").cookie(alice).header("X-Advent-Test-Session", token))
            .andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store")).andReturn()
        val answerId = json.readTree(result.response.contentAsString).get("answerId").asText()
        val acknowledgement = """{"answerId":"$answerId"}"""
        mvc.perform(post(paths[3].first).cookie(bob).header("X-Advent-Test-Session", token).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(acknowledgement))
            .andExpect(status().isNotFound).andExpect(header().string("Cache-Control", "private, no-store"))
        mvc.perform(post(paths[3].first).cookie(alice).header("X-Advent-Test-Session", token).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(acknowledgement))
            .andExpect(status().isOk).andExpect(header().string("Cache-Control", "private, no-store"))
    }

}
