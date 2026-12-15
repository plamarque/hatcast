package com.hatcast.api.troupe

import com.hatcast.api.auth.GoogleIdTokenService
import com.hatcast.api.notification.*
import com.hatcast.api.support.TestAuthSupport
import com.hatcast.api.user.UserRepository
import org.junit.jupiter.api.Test
import org.mockito.kotlin.*
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.mock.mockito.MockBean
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.*
import java.util.UUID

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class InvitationIntegrationTest {
    @Autowired lateinit var troupes: TroupeRepository
    @Autowired lateinit var seasons: com.hatcast.api.season.SeasonRepository
    @Autowired lateinit var events: com.hatcast.api.event.EventRepository
    @Autowired lateinit var mvc: MockMvc
    @Autowired lateinit var users: UserRepository
    @Autowired lateinit var members: TroupeMembershipRepository
    @Autowired lateinit var db: JdbcTemplate
    @MockBean lateinit var google: GoogleIdTokenService
    @MockBean lateinit var sender: EmailNotificationSender

    @Test
    fun `only admin sends and only verified recipient opens while access and link are current`() {
        val troupe = UUID.fromString("a0000001-0000-4000-8000-000000000001")
        fun join(name: String) = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, name, "$name@example.test", name, true)
            .also { TestAuthSupport.joinSeedTroupe(mvc, it, troupe) }
        fun member(name: String) = members.findByTroupe_IdAndUser_Id(troupe, users.findByGoogleSub(name)!!.id)!!
        val admin = join("invite-admin")
        val guest = join("invite-guest")
        members.save(member("invite-admin").apply { baselineRole = TroupeBaselineRole.TROUPE_ADMIN })
        val m = member("invite-guest")
        fun send() = post("/v1/invitations/send").with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"source":"member","id":"${m.id}","destination":"troupe","email":"invite-guest@example.test"}""")
        mvc.perform(send().cookie(guest)).andExpect(status().isForbidden)
        verifyNoInteractions(sender)
        val html = argumentCaptor<String>()
        whenever(sender.sendInvitation(anyOrNull(), eq("invite-guest@example.test"), any(), html.capture()))
            .thenReturn(NotificationDeliveryResult(NotificationChannel.EMAIL, NotificationDeliveryStatus.FAILED))
            .thenReturn(NotificationDeliveryResult(NotificationChannel.EMAIL, NotificationDeliveryStatus.SENT))
        mvc.perform(send().cookie(admin)).andExpect(status().isServiceUnavailable)
        mvc.perform(send().cookie(admin)).andExpect(status().isOk)
        val id = UUID.fromString(Regex("/invitation/([a-f0-9-]+)").find(html.lastValue)!!.groupValues[1])
        fun open() = get("/v1/invitations/$id")
        mvc.perform(open().cookie(admin)).andExpect(status().isConflict)
        mvc.perform(open().cookie(guest)).andExpect(status().isOk).andExpect(jsonPath("$.path").isString)
        val season = seasons.save(com.hatcast.api.season.SeasonEntity(
            troupe = troupes.findById(troupe).orElseThrow(), slug = "invite-season", title = "Invite Season", isActive = true))
        val event = events.save(com.hatcast.api.event.EventEntity(
            season = season, slug = "invite-event", title = "Invite Event", startsAt = java.time.Instant.now().plusSeconds(86400),
            availabilityOpenedAt = java.time.Instant.now()))
        val contact = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "only-contact", "contact@example.test", "Contact", true)
        mvc.perform(post("/v1/troupes/$troupe/externes").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"displayName":"Contact","email":"contact@example.test"}"""))
            .andExpect(status().is2xxSuccessful)
        val contactId = member("only-contact").id
        whenever(sender.sendInvitation(anyOrNull(), eq("contact@example.test"), any(), html.capture()))
            .thenReturn(NotificationDeliveryResult(NotificationChannel.EMAIL, NotificationDeliveryStatus.SENT))
        mvc.perform(post("/v1/invitations/send").with(csrf()).cookie(admin).contentType(MediaType.APPLICATION_JSON)
            .content("""{"source":"member","id":"$contactId","destination":"guest","email":"contact@example.test"}"""))
            .andExpect(status().isOk)
        val link = Regex("/invitation/([a-f0-9-]+)").find(html.lastValue)!!.groupValues[1]
        mvc.perform(get("/v1/invitations/$link").cookie(contact)).andExpect(status().isOk)
            .andExpect(jsonPath("$.troupeName").isString).andExpect(jsonPath("$.path").doesNotExist())
        mvc.perform(put("/v1/seasons/${season.id}/events/${event.id}/availability/me").cookie(contact).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"available","roleKeys":["player"]}"""))
            .andExpect(status().isForbidden)
        for (scope in listOf("season", "event")) {
            val suffix = if (scope == "event") "/events/${event.id}" else ""
            val email = "test-$scope@example.test"
            val person = TestAuthSupport.sessionCookieFromGoogleSignIn(mvc, google, "test-$scope", email, scope, true)
            val added = mvc.perform(post("/v1/seasons/${season.id}$suffix/participants").cookie(admin).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("""{"displayName":"Test $scope","email":"$email"}"""))
                .andExpect(status().is2xxSuccessful).andReturn().response.contentAsString
            val row = com.fasterxml.jackson.databind.ObjectMapper().readTree(added).get("id").asText()
            val dest = if (scope == "event") "event/${event.id}" else "season/${season.id}"
            whenever(sender.sendInvitation(anyOrNull(), eq(email), any(), html.capture()))
                .thenReturn(NotificationDeliveryResult(NotificationChannel.EMAIL, NotificationDeliveryStatus.SENT))
            mvc.perform(post("/v1/invitations/send").with(csrf()).cookie(admin).contentType(MediaType.APPLICATION_JSON)
                .content("""{"source":"$scope","id":"$row","destination":"$dest","email":"$email"}"""))
                .andExpect(status().isOk)
            val token = Regex("/invitation/([a-f0-9-]+)").find(html.lastValue)!!.groupValues[1]
            val path = "/saison/${troupes.findById(troupe).orElseThrow().slug}/invite-season" +
                if (scope == "event") "/event/invite-event" else ""
            mvc.perform(get("/v1/invitations/$token").cookie(person)).andExpect(status().isOk)
                .andExpect(jsonPath("$.path").value(path))
        }
        db.update("UPDATE email_invitations SET expires_at = CURRENT_TIMESTAMP WHERE id = ?", id)
        mvc.perform(open().cookie(guest)).andExpect(status().isGone)
    }
}
