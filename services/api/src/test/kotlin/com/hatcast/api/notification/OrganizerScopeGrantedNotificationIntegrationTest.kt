package com.hatcast.api.notification

import com.fasterxml.jackson.databind.ObjectMapper
import com.hatcast.api.auth.GoogleIdTokenService
import com.hatcast.api.auth.IdpIdTokenVerifier
import com.hatcast.api.organizer.EventOrganizerRepository
import com.hatcast.api.organizer.OrganizerScopeGrantedEvent
import com.hatcast.api.organizer.OrganizerScopeKind
import com.hatcast.api.organizer.SeasonOrganizerRepository
import com.hatcast.api.support.TestAuthSupport
import com.hatcast.api.troupe.TroupeBaselineRole
import com.hatcast.api.troupe.TroupeMembershipRepository
import com.hatcast.api.user.UserRepository
import jakarta.mail.Session
import jakarta.mail.internet.MimeMessage
import jakarta.servlet.http.Cookie
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.anyOrNull
import org.mockito.kotlin.argumentCaptor
import org.mockito.kotlin.eq
import org.mockito.kotlin.isNull
import org.mockito.kotlin.never
import org.mockito.kotlin.times
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.mock.mockito.MockBean
import org.springframework.context.ApplicationEventPublisher
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.mail.javamail.JavaMailSender
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import org.springframework.transaction.support.TransactionTemplate
import java.util.Properties
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/** BUG-233: run the real after-commit listener, mark service and email builder against H2. */
@SpringBootTest(properties = [
    "hatcast.notification.email.enabled=true",
    "hatcast.notification.email.from=HatCast <test@hatcast.test>",
    "hatcast.notification.email.cloudflare.account-id=",
    "hatcast.notification.email.cloudflare.api-token=",
])
@AutoConfigureMockMvc
@ActiveProfiles("test")
class OrganizerScopeGrantedNotificationIntegrationTest {
    @Autowired
    private lateinit var mockMvc: MockMvc

    @MockBean
    private lateinit var googleIdTokenService: GoogleIdTokenService

    @MockBean
    private lateinit var idpIdTokenVerifier: IdpIdTokenVerifier

    // Only the external transports are mocked. No message can leave the test process.
    @MockBean
    private lateinit var mailSender: JavaMailSender

    @MockBean
    private lateinit var pushSender: WebPushNotificationSender

    @Autowired
    private lateinit var seasonOrganizerRepository: SeasonOrganizerRepository

    @Autowired
    private lateinit var eventOrganizerRepository: EventOrganizerRepository

    @Autowired
    private lateinit var userRepository: UserRepository

    @Autowired
    private lateinit var membershipRepository: TroupeMembershipRepository

    @Autowired
    private lateinit var subscriptionRepository: UserPushSubscriptionRepository

    @Autowired
    private lateinit var markService: NotificationReminderMarkService

    @Autowired
    private lateinit var markRepository: NotificationReminderMarkRepository

    @Autowired
    private lateinit var jdbc: JdbcTemplate

    @Autowired
    private lateinit var eventPublisher: ApplicationEventPublisher

    @Autowired
    private lateinit var transactionTemplate: TransactionTemplate

    private val seedTroupeId: UUID = UUID.fromString("a0000001-0000-4000-8000-000000000001")
    private val mapper = ObjectMapper()

    @BeforeEach
    fun prepareTransports() {
        whenever(mailSender.createMimeMessage()).thenAnswer { MimeMessage(Session.getInstance(Properties())) }
        whenever(pushSender.sendPush(any(), any(), any(), anyOrNull())).thenReturn(
            NotificationDeliveryResult(NotificationChannel.PUSH, NotificationDeliveryStatus.SENT),
        )
    }

    @Test
    fun `season grant commits and sends one email even without an event or opt-in`() {
        val admin = adminCookie("scope-season-admin")
        val target = member("scope-season-target")
        val seasonId = createSeason(admin)
        configurePush(target, categoryEnabled = false)
        val path = "/v1/seasons/$seasonId/organizers"

        grant(admin, path, target)
        grant(admin, path, target)
        mockMvc.perform(delete("$path/$target").cookie(admin).with(csrf())).andExpect(status().isNoContent)
        grant(admin, path, target)

        assertTrue(seasonOrganizerRepository.existsBySeason_IdAndUser_Id(seasonId, target))
        val mark = grantMarks(target).single()
        assertEquals(seasonId, mark.seasonId)
        assertEquals(null, mark.eventId)
        assertEquals(null, mark.troupeId)
        assertEmails("scope-season-target@example.test", listOf("organisateur de saison" to "Scope grant notifications"))
        verify(pushSender, never()).sendPush(any(), any(), eq(NotificationIntent.ORGANIZER_SCOPE_GRANTED), anyOrNull())
    }

    @Test
    fun `event and troupe admin grants each send an email and opted in push to the promoted user`() {
        val admin = adminCookie("scope-event-admin")
        val target = member("scope-event-target")
        val seasonId = createSeason(admin)
        val eventId = createEvent(admin, seasonId)
        configurePush(target, categoryEnabled = true)
        val membership = membershipRepository.findByTroupe_IdAndUser_Id(seedTroupeId, target)!!
        val eventPath = "/v1/seasons/$seasonId/events/$eventId/organizers"

        grant(admin, eventPath, target)
        grant(admin, eventPath, target)
        val promote = patch("/v1/troupes/$seedTroupeId/members/${membership.id}")
            .cookie(admin).contentType(MediaType.APPLICATION_JSON)
            .content("""{"baselineRole":"TROUPE_ADMIN"}""").with(csrf())
        mockMvc.perform(promote).andExpect(status().isOk)
        mockMvc.perform(promote).andExpect(status().isOk)

        assertTrue(eventOrganizerRepository.existsByEvent_IdAndUser_Id(eventId, target))
        assertEquals(TroupeBaselineRole.TROUPE_ADMIN, membershipRepository.findById(membership.id).orElseThrow().baselineRole)
        val marks = grantMarks(target)
        assertEquals(2, marks.size)
        assertEquals(eventId, marks.single { it.eventId != null }.eventId)
        assertEquals(seedTroupeId, marks.single { it.troupeId != null }.troupeId)
        assertEmails("scope-event-target@example.test", listOf(
            "organisateur du spectacle" to "Scope grant event",
            "admin de la troupe" to "Les Improbots",
        ))
        val payloads = argumentCaptor<NotificationPayload>()
        verify(pushSender).sendPush(eq(target), payloads.capture(), eq(NotificationIntent.ORGANIZER_SCOPE_GRANTED), eq(eventId))
        verify(pushSender).sendPush(eq(target), payloads.capture(), eq(NotificationIntent.ORGANIZER_SCOPE_GRANTED), isNull())
        assertTrue(payloads.allValues[0].body.contains("Scope grant event"))
        assertTrue(payloads.allValues[1].body.contains("Les Improbots"))
        assertTrue(payloads.allValues.all { it.url == "/compte/notifications" })
        verify(pushSender, times(2)).sendPush(any(), any(), eq(NotificationIntent.ORGANIZER_SCOPE_GRANTED), anyOrNull())
    }

    @Test
    fun `legacy event grant mark still prevents a duplicate notification`() {
        val admin = adminCookie("scope-legacy-admin")
        val target = member("scope-legacy-target")
        val seasonId = createSeason(admin)
        val eventId = createEvent(admin, seasonId)
        val legacyId = UUID.randomUUID()
        jdbc.update(
            """INSERT INTO notification_reminder_marks (id, intent, event_id, user_id, reminder_window)
                VALUES (?, 'ORGANIZER_SCOPE_GRANTED', ?, ?, 'ONCE')""".trimIndent(),
            legacyId, eventId, target,
        )

        grant(admin, "/v1/seasons/$seasonId/events/$eventId/organizers", target)

        assertTrue(eventOrganizerRepository.existsByEvent_IdAndUser_Id(eventId, target))
        assertEquals(legacyId, grantMarks(target).single().id)
        verify(mailSender, never()).send(any<MimeMessage>())
        verify(pushSender, never()).sendPush(any(), any(), eq(NotificationIntent.ORGANIZER_SCOPE_GRANTED), anyOrNull())
    }

    @Test
    fun `forbidden or rolled back grants do not dispatch or reserve a mark`() {
        val admin = adminCookie("scope-denied-admin")
        val outsider = memberCookie("scope-denied-actor")
        val target = member("scope-denied-target")
        val seasonId = createSeason(admin)
        val path = "/v1/seasons/$seasonId/organizers"
        mockMvc.perform(post(path).cookie(outsider).contentType(MediaType.APPLICATION_JSON)
            .content("""{"email":"scope-denied-target@example.test"}""").with(csrf())).andExpect(status().isForbidden)
        transactionTemplate.executeWithoutResult { transaction ->
            eventPublisher.publishEvent(OrganizerScopeGrantedEvent(target, OrganizerScopeKind.SEASON, seasonId, "Scope grant notifications"))
            transaction.setRollbackOnly()
        }

        assertTrue(grantMarks(target).isEmpty())
        assertTrue(!seasonOrganizerRepository.existsBySeason_IdAndUser_Id(seasonId, target))
        verify(mailSender, never()).send(any<MimeMessage>())
        verify(pushSender, never()).sendPush(any(), any(), eq(NotificationIntent.ORGANIZER_SCOPE_GRANTED), anyOrNull())
    }

    @Test
    fun `concurrent claims reserve once and invalid scope still fails`() {
        val admin = adminCookie("scope-claim-admin")
        val target = member("scope-claim-target")
        val seasonId = createSeason(admin)
        assertThrows(DataIntegrityViolationException::class.java) {
            markService.tryClaimOrganizerScopeGrantedMark(OrganizerScopeKind.SEASON, UUID.randomUUID(), target)
        }
        val start = CountDownLatch(1)
        Executors.newFixedThreadPool(2).use { pool ->
            val claims = List(2) {
                pool.submit<Boolean> {
                    start.await()
                    markService.tryClaimOrganizerScopeGrantedMark(OrganizerScopeKind.SEASON, seasonId, target)
                }
            }
            start.countDown()
            assertEquals(1, claims.count { it.get(15, TimeUnit.SECONDS) })
        }
        assertEquals(seasonId, grantMarks(target).single().seasonId)
    }

    private fun assertEmails(email: String, expected: List<Pair<String, String>>) {
        val messages = argumentCaptor<MimeMessage>()
        verify(mailSender, times(expected.size)).send(messages.capture())
        messages.allValues.zip(expected).forEach { (message, labels) ->
            val (role, scope) = labels
            assertEquals(listOf(email), message.allRecipients.map { it.toString() })
            assertEquals("Tu es désormais $role sur HatCast", message.subject)
            val html = message.content.toString()
            assertTrue(html.contains(role))
            assertTrue(html.contains(scope))
            assertTrue(html.contains("/compte/notifications"))
        }
    }

    private fun grantMarks(userId: UUID): List<NotificationReminderMarkEntity> =
        markRepository.findAll().filter { it.intent == NotificationIntent.ORGANIZER_SCOPE_GRANTED && it.userId == userId }

    private fun configurePush(userId: UUID, categoryEnabled: Boolean) {
        val user = userRepository.findById(userId).orElseThrow()
        user.pushNotificationsEnabled = true
        user.notificationPreferences = mapOf(NotificationCategory.ORG_SCOPE_GRANTED.name to NotificationPreference(push = categoryEnabled, email = false))
        userRepository.save(user)
        subscriptionRepository.save(UserPushSubscriptionEntity(
            user = user, endpoint = "https://push.example.test/$userId", p256dhKey = "test", authKey = "test",
        ))
    }

    private fun grant(cookie: Cookie, path: String, target: UUID) {
        val email = userRepository.findById(target).orElseThrow().email!!
        mockMvc.perform(post(path).cookie(cookie).contentType(MediaType.APPLICATION_JSON)
            .content(mapper.writeValueAsString(mapOf("email" to email))).with(csrf())).andExpect(status().isOk)
    }

    private fun adminCookie(googleSub: String): Cookie {
        val cookie = memberCookie(googleSub)
        val user = userRepository.findByGoogleSub(googleSub) ?: error("Missing user")
        val membership = membershipRepository.findByTroupe_IdAndUser_Id(seedTroupeId, user.id) ?: error("Missing membership")
        membership.baselineRole = TroupeBaselineRole.TROUPE_ADMIN
        membershipRepository.save(membership)
        return cookie
    }

    private fun member(googleSub: String): UUID {
        memberCookie(googleSub)
        return userRepository.findByGoogleSub(googleSub)!!.id
    }

    private fun memberCookie(googleSub: String): Cookie = TestAuthSupport.memberSessionCookieFromGoogleSignIn(
        mockMvc, googleIdTokenService, googleSub, email = "$googleSub@example.test", name = "Scope Grant Test",
    )

    private fun createSeason(cookie: Cookie): UUID {
        val res = mockMvc.perform(post("/v1/troupes/$seedTroupeId/seasons").cookie(cookie)
            .contentType(MediaType.APPLICATION_JSON).content("""{"title":"Scope grant notifications"}""").with(csrf()))
            .andExpect(status().isOk).andReturn()
        return UUID.fromString(mapper.readTree(res.response.contentAsString).get("id").asText())
    }

    private fun createEvent(cookie: Cookie, seasonId: UUID): UUID {
        val res = mockMvc.perform(post("/v1/seasons/$seasonId/events").cookie(cookie)
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Scope grant event","startsAt":"2031-04-01T19:00:00Z","roleSlots":{"player":1}}""").with(csrf()))
            .andExpect(status().isOk).andReturn()
        return UUID.fromString(mapper.readTree(res.response.contentAsString).get("id").asText())
    }
}
