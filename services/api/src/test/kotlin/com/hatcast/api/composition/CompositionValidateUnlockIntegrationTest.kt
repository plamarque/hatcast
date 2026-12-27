package com.hatcast.api.composition

import com.hatcast.api.auth.GoogleIdTokenService
import com.hatcast.api.auth.IdpIdTokenVerifier
import com.hatcast.api.participant.SeasonParticipantEntity
import com.hatcast.api.participant.SeasonParticipantRepository
import com.hatcast.api.participant.SeasonParticipantService
import com.hatcast.api.season.SeasonRepository
import com.hatcast.api.support.EventTestSupport
import com.hatcast.api.support.TestAuthSupport
import com.hatcast.api.troupe.TroupeBaselineRole
import com.hatcast.api.troupe.TroupeMembershipRepository
import com.hatcast.api.user.UserRepository
import com.fasterxml.jackson.databind.ObjectMapper
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNotNull
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.eq
import org.mockito.kotlin.times
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.mock.mockito.MockBean
import org.springframework.http.MediaType
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import java.time.Instant
import java.util.UUID

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CompositionValidateUnlockIntegrationTest {
    @Autowired
    private lateinit var mockMvc: MockMvc

    @MockBean
    private lateinit var googleIdTokenService: GoogleIdTokenService

    @MockBean
    private lateinit var idpIdTokenVerifier: IdpIdTokenVerifier

    @MockBean
    private lateinit var notificationPort: CompositionNotificationPort

    @Autowired
    private lateinit var membershipRepository: TroupeMembershipRepository

    @Autowired
    private lateinit var userRepository: UserRepository

    @Autowired
    private lateinit var seasonRepository: SeasonRepository

    @Autowired
    private lateinit var seasonParticipantRepository: SeasonParticipantRepository

    @Autowired
    private lateinit var seasonParticipantService: SeasonParticipantService

    @Autowired
    private lateinit var compositionRepository: EventCompositionRepository

    @Autowired
    private lateinit var slotRepository: EventCompositionSlotRepository

    @Autowired
    private lateinit var audit: com.hatcast.api.audit.AuditEventRepository

    private val seedTroupeId: UUID = UUID.fromString("a0000001-0000-4000-8000-000000000001")
    private val mapper = ObjectMapper()

    private fun memberCookie(googleSub: String, admin: Boolean = false): jakarta.servlet.http.Cookie {
        val cookie =
            TestAuthSupport.memberSessionCookieFromGoogleSignIn(
                mockMvc,
                googleIdTokenService,
                googleSub,
                email = "$googleSub@example.com",
                name = "Validate Unlock Test",
            )
        if (admin) {
            promoteToAdmin(googleSub)
        }
        return cookie
    }

    private fun promoteToAdmin(googleSub: String) {
        val user = userRepository.findByGoogleSub(googleSub) ?: error("Missing user")
        val membership =
            membershipRepository.findByTroupe_IdAndUser_Id(seedTroupeId, user.id)
                ?: error("Missing membership")
        membership.baselineRole = TroupeBaselineRole.TROUPE_ADMIN
        membershipRepository.save(membership)
    }

    private fun createSeason(cookie: jakarta.servlet.http.Cookie): UUID {
        val res =
            mockMvc
                .perform(
                    post("/v1/troupes/$seedTroupeId/seasons")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""{"title":"Validate season"}""")
                        .with(csrf()),
                ).andExpect(status().isOk)
                .andReturn()
        return UUID.fromString(mapper.readTree(res.response.contentAsString).get("id").asText())
    }

    private fun createEvent(
        cookie: jakarta.servlet.http.Cookie,
        seasonId: UUID,
        title: String,
        playerCount: Int = 2,
    ): UUID {
        val future = Instant.parse("2031-03-01T19:00:00Z")
        val res =
            mockMvc
                .perform(
                    post("/v1/seasons/$seasonId/events")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                            """
                            {
                              "title": "$title",
                              "startsAt": "$future",
                              "roleSlots": { "player": $playerCount }
                            }
                            """.trimIndent(),
                        ).with(csrf()),
                ).andExpect(status().isOk)
                .andReturn()
        val eventId = UUID.fromString(mapper.readTree(res.response.contentAsString).get("id").asText())
        EventTestSupport.openEventAvailability(mockMvc, cookie, seasonId, eventId)
        return eventId
    }

    private fun createSeasonParticipant(seasonId: UUID, label: String): UUID {
        val season = seasonRepository.findById(seasonId).orElseThrow()
        val saved =
            seasonParticipantRepository.save(
                SeasonParticipantEntity(
                    season = season,
                    displayName = label,
                ),
            )
        return saved.id
    }

    private fun signInOnly(googleSub: String): jakarta.servlet.http.Cookie {
        val jwt =
            Jwt
                .withTokenValue("header.payload.sig")
                .header("alg", "RS256")
                .claim("sub", googleSub)
                .claim("email", "$googleSub@example.com")
                .claim("name", "Outsider")
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(3600))
                .issuer("https://accounts.google.com")
                .build()
        whenever(googleIdTokenService.validateAndParse(any())).thenReturn(jwt)
        val result =
            mockMvc
                .perform(
                    post("/v1/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""{"idToken":"fake","rememberMe":true}"""),
                ).andExpect(status().isOk)
                .andReturn()
        return result.response.getCookie("HATCAST_SESSION")!!
    }

    private fun setAvailability(
        cookie: jakarta.servlet.http.Cookie,
        seasonId: UUID,
        eventId: UUID,
        status: String,
    ) {
        mockMvc
            .perform(
                put("/v1/seasons/$seasonId/events/$eventId/availability/me")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"$status","roleKeys":["player"]}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
    }

    private fun participantIdForUser(seasonId: UUID, googleSub: String): UUID {
        val season = seasonRepository.findById(seasonId).orElseThrow()
        seasonParticipantService.ensureMembershipParticipants(season)
        val user = userRepository.findByGoogleSub(googleSub) ?: error("Missing user")
        val membership =
            membershipRepository.findByTroupe_IdAndUser_Id(seedTroupeId, user.id)
                ?: error("Missing membership")
        return seasonParticipantRepository
            .findBySeason_IdAndTroupeMembership_Id(seasonId, membership.id)
            ?.id
            ?: error("Missing season participant")
    }

    private fun seedDraftComposition(
        eventId: UUID,
        participantId: UUID,
        participationStatus: SlotParticipationStatus = SlotParticipationStatus.CONFIRMED,
    ) {
        val now = Instant.now()
        compositionRepository.save(
            EventCompositionEntity(
                eventId = eventId,
                validatedAt = null,
                publishedAt = null,
                createdAt = now,
                updatedAt = now,
            ),
        )
        slotRepository.save(
            EventCompositionSlotEntity(
                eventId = eventId,
                roleKey = "player",
                slotIndex = 0,
                seasonParticipantId = participantId,
                participationStatus = participationStatus,
            ),
        )
    }

    @Test
    fun `concurrent identical moves produce one reset and one request after an end only edit`() {
        val admin = memberCookie("move-concurrent-admin", admin = true)
        val other = memberCookie("move-concurrent-other", admin = true)
        val season = createSeason(admin)
        val event = createEvent(admin, season, "Déplacement simultané", playerCount = 1)
        val alice = createSeasonParticipant(season, "Alice")
        seedDraftComposition(event, alice)
        val url = "/v1/seasons/$season/events/$event"
        mockMvc.perform(post("$url/composition/validate").cookie(admin).with(csrf())).andExpect(status().isOk)
        fun edit(cookie: jakarta.servlet.http.Cookie, schedule: String) {
            mockMvc.perform(patch(url).cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("""{"schedule":$schedule}""")).andExpect(status().isOk)
        }
        edit(admin, """{"startDate":"2031-03-01","startTime":"20:00","endTime":"23:00"}""")
        assertEquals(SlotParticipationStatus.CONFIRMED, slotRepository.findByEventId(event).single().participationStatus)
        val barrier = java.util.concurrent.CyclicBarrier(2)
        val edits = listOf(admin, other).map { cookie ->
            java.util.concurrent.CompletableFuture.runAsync {
                barrier.await(10, java.util.concurrent.TimeUnit.SECONDS)
                edit(cookie, """{"startDate":"2031-03-01","startTime":"21:00","endTime":"23:00"}""")
            }
        }
        edits.forEach { it.get(20, java.util.concurrent.TimeUnit.SECONDS) }
        assertEquals(SlotParticipationStatus.PENDING, slotRepository.findByEventId(event).single().participationStatus)
        assertEquals(1, audit.findByEventIdOrderByOccurredAtDesc(event).count {
            it.actionType == com.hatcast.api.audit.AuditActionType.PARTICIPATION_RESET
        })
        verify(notificationPort).notifyReconfirmationForAssignees(eq(event), eq(season), eq(listOf(alice)), any())
    }

    @Test
    fun `moving the start reopens confirmed roles once and defers draft requests`() {
        val admin = memberCookie("move-start-admin", admin = true)
        val season = createSeason(admin)
        val event = createEvent(admin, season, "Déplacement", playerCount = 3)
        val alice = createSeasonParticipant(season, "Alice")
        val bob = createSeasonParticipant(season, "Bob")
        seedDraftComposition(event, alice)
        slotRepository.save(EventCompositionSlotEntity(eventId = event, roleKey = "player", slotIndex = 1,
            seasonParticipantId = alice, participationStatus = SlotParticipationStatus.CONFIRMED))
        slotRepository.save(EventCompositionSlotEntity(eventId = event, roleKey = "player", slotIndex = 2,
            seasonParticipantId = bob, waived = true))
        val url = "/v1/seasons/$season/events/$event"
        fun composition(action: String) {
            mockMvc.perform(post("$url/composition/$action").cookie(admin).with(csrf())).andExpect(status().isOk)
        }
        fun edit(body: String) {
            mockMvc.perform(patch(url)
                .cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk)
        }
        composition("validate")
        edit("""{"title":"Nouveau titre","location":"Salle","description":"Détails","startsAt":"2031-03-01T19:00:00Z"}""")
        check(slotRepository.findByEventId(event).count { it.participationStatus == SlotParticipationStatus.CONFIRMED } == 2)
        edit("""{"startsAt":"2031-03-01T20:00:00Z"}""")
        edit("""{"startsAt":"2031-03-01T20:00:00Z"}""")
        check(slotRepository.findByEventId(event).all { it.participationStatus == SlotParticipationStatus.PENDING })
        verify(notificationPort).notifyReconfirmationForAssignees(
            eq(event), eq(season), eq(listOf(alice)), any(),
        )
        val resets = audit.findByEventIdOrderByOccurredAtDesc(event).filter {
            it.actionType == com.hatcast.api.audit.AuditActionType.PARTICIPATION_RESET
        }
        assertEquals(2, resets.size)
        resets.forEach {
            assertEquals(alice, it.subjectSeasonParticipantId)
            assertEquals(userRepository.findByGoogleSub("move-start-admin")!!.id, it.actorUserId)
            assertEquals("2031-03-01T19:00:00Z", it.metadataJson?.get("previousStart"))
            assertEquals("2031-03-01T20:00:00Z", it.metadataJson?.get("newStart"))
        }
        composition("unlock")
        val slot = slotRepository.findByEventId(event).first { it.slotIndex == 0 }
        slot.participationStatus = SlotParticipationStatus.CONFIRMED
        slotRepository.save(slot)
        edit("""{"startsAt":"2031-03-01T21:00:00Z"}""")
        check(slotRepository.findByEventId(event).all { it.participationStatus == SlotParticipationStatus.PENDING })
        verify(notificationPort).notifyReconfirmationForAssignees(
            eq(event), eq(season), eq(listOf(alice)), any(),
        )
        val removed = slotRepository.findByEventId(event).first { it.slotIndex == 1 }
        removed.seasonParticipantId = null
        slotRepository.save(removed)
        composition("validate")
        verify(notificationPort, times(2)).notifyReconfirmationForAssignees(
            eq(event), eq(season), eq(listOf(alice)), any(),
        )
    }

    @Test
    @Tag("FR23")
    fun `POST validate sets validatedAt and member sees slots without publish`() {
        val adminCookie = memberCookie("sub-validate-admin-1", admin = true)
        val memberCookie = memberCookie("sub-validate-member-1")
        val seasonId = createSeason(adminCookie)
        val eventId = createEvent(adminCookie, seasonId, "Validate flow")
        val participantId = createSeasonParticipant(seasonId, "Alice")
        seedDraftComposition(eventId, participantId, SlotParticipationStatus.PENDING)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/validate")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.visibility").value("validated"))
            .andExpect(jsonPath("$.validatedAt").isNotEmpty)
            .andExpect(jsonPath("$.slots[0].participationStatus").value("pending"))

        verify(notificationPort, times(1)).requestConfirmationForAssignees(
            eq(eventId),
            eq(seasonId),
            eq(listOf(participantId)),
            any(),
        )

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events/$eventId/composition").cookie(memberCookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.visibility").value("validated"))
            .andExpect(jsonPath("$.slots[0].participantDisplayName").value("Alice"))
    }

    @Test
    @Tag("FR28")
    fun `validate with empty required slot yields gapsToFill lifecycle`() {
        val adminCookie = memberCookie("sub-validate-gaps-admin", admin = true)
        val seasonId = createSeason(adminCookie)
        val eventId = createEvent(adminCookie, seasonId, "Validate gaps", playerCount = 2)
        val participantId = createSeasonParticipant(seasonId, "Bob")
        seedDraftComposition(eventId, participantId)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/validate")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events/$eventId").cookie(adminCookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.compositionLifecycle").value("gapsToFill"))
    }

    @Test
    fun `validate full composition yields awaitingConfirmations lifecycle`() {
        val adminCookie = memberCookie("sub-validate-await-admin", admin = true)
        val seasonId = createSeason(adminCookie)
        val eventId = createEvent(adminCookie, seasonId, "Validate awaiting", playerCount = 1)
        val p1 = createSeasonParticipant(seasonId, "Charlie")
        seedDraftComposition(eventId, p1, SlotParticipationStatus.PENDING)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/validate")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events/$eventId").cookie(adminCookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.compositionLifecycle").value("awaitingConfirmations"))
    }

    @Test
    fun `validate is idempotent and does not re-fire notification`() {
        val adminCookie = memberCookie("sub-validate-idem-admin", admin = true)
        val seasonId = createSeason(adminCookie)
        val eventId = createEvent(adminCookie, seasonId, "Idempotent validate")
        val participantId = createSeasonParticipant(seasonId, "Dana")
        seedDraftComposition(eventId, participantId, SlotParticipationStatus.PENDING)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/validate")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)

        val validatedAt =
            compositionRepository.findById(eventId).orElseThrow().validatedAt
        assertNotNull(validatedAt)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/validate")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)

        assertEquals(
            validatedAt,
            compositionRepository.findById(eventId).orElseThrow().validatedAt,
        )

        verify(notificationPort, times(1)).requestConfirmationForAssignees(
            eq(eventId),
            eq(seasonId),
            eq(listOf(participantId)),
            any(),
        )
    }

    @Test
    @Tag("FR23")
    fun `POST unlock clears validatedAt and preserves participation statuses`() {
        val adminCookie = memberCookie("sub-unlock-admin-1", admin = true)
        val memberCookie = memberCookie("sub-unlock-member-1")
        val seasonId = createSeason(adminCookie)
        val eventId = createEvent(adminCookie, seasonId, "Unlock flow", playerCount = 3)
        val confirmedId = createSeasonParticipant(seasonId, "Confirmed")
        val pendingId = createSeasonParticipant(seasonId, "Pending")
        val declinedId = createSeasonParticipant(seasonId, "Declined")
        val now = Instant.now()
        compositionRepository.save(
            EventCompositionEntity(
                eventId = eventId,
                validatedAt = null,
                publishedAt = null,
                createdAt = now,
                updatedAt = now,
            ),
        )
        slotRepository.save(
            EventCompositionSlotEntity(
                eventId = eventId,
                roleKey = "player",
                slotIndex = 0,
                seasonParticipantId = confirmedId,
                participationStatus = SlotParticipationStatus.CONFIRMED,
            ),
        )
        slotRepository.save(
            EventCompositionSlotEntity(
                eventId = eventId,
                roleKey = "player",
                slotIndex = 1,
                seasonParticipantId = pendingId,
                participationStatus = SlotParticipationStatus.PENDING,
            ),
        )
        slotRepository.save(
            EventCompositionSlotEntity(
                eventId = eventId,
                roleKey = "player",
                slotIndex = 2,
                seasonParticipantId = declinedId,
                participationStatus = SlotParticipationStatus.DECLINED,
            ),
        )

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/validate")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/slots/player/0/participation")
                    .cookie(adminCookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"confirmed"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)

        val declinedSlot =
            slotRepository.findByEventIdAndRoleKeyAndSlotIndex(eventId, "player", 2)
                ?: error("Missing declined slot")
        declinedSlot.participationStatus = SlotParticipationStatus.DECLINED
        slotRepository.save(declinedSlot)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/unlock")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.validatedAt").isEmpty)
            .andExpect(jsonPath("$.visibility").value("organizerDraft"))
            .andExpect(jsonPath("$.slots[0].participantDisplayName").value("Confirmed"))
            .andExpect(jsonPath("$.slots[0].participationStatus").value("confirmed"))
            .andExpect(jsonPath("$.slots[1].participantDisplayName").value("Pending"))
            .andExpect(jsonPath("$.slots[1].participationStatus").value("pending"))
            .andExpect(jsonPath("$.slots[2].participantDisplayName").value("Declined"))
            .andExpect(jsonPath("$.slots[2].participationStatus").value("declined"))

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events/$eventId/composition").cookie(memberCookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.visibility").value("none"))
            .andExpect(jsonPath("$.slots.length()").value(0))
    }

    @Test
    @Tag("FR23")
    fun `revalidate after draft proxy confirm preserves confirmed status`() {
        val adminCookie = memberCookie("sub-reval-draft-proxy-admin", admin = true)
        memberCookie("sub-reval-draft-proxy-alice")
        memberCookie("sub-reval-draft-proxy-bob")
        val seasonId = createSeason(adminCookie)
        val eventId = createEvent(adminCookie, seasonId, "Reval draft proxy", playerCount = 2)
        val aliceId = participantIdForUser(seasonId, "sub-reval-draft-proxy-alice")
        val bobId = participantIdForUser(seasonId, "sub-reval-draft-proxy-bob")
        seedDraftComposition(eventId, aliceId)
        slotRepository.save(
            EventCompositionSlotEntity(
                eventId = eventId,
                roleKey = "player",
                slotIndex = 1,
                seasonParticipantId = bobId,
                participationStatus = SlotParticipationStatus.PENDING,
            ),
        )

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/validate")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/unlock")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/slots/player/0/participation")
                    .cookie(adminCookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"confirmed"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.slots[0].participationStatus").value("confirmed"))

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/validate")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.slots[0].participationStatus").value("confirmed"))
            .andExpect(jsonPath("$.slots[1].participationStatus").value("pending"))
    }

    @Test
    @Tag("FR23")
    fun `first validate preserves draft proxy confirmed status`() {
        val adminCookie = memberCookie("sub-first-val-draft-proxy-admin", admin = true)
        memberCookie("sub-first-val-draft-proxy-member")
        val seasonId = createSeason(adminCookie)
        val eventId = createEvent(adminCookie, seasonId, "First val draft proxy")
        val memberId = participantIdForUser(seasonId, "sub-first-val-draft-proxy-member")
        seedDraftComposition(eventId, memberId)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/slots/player/0/participation")
                    .cookie(adminCookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"confirmed"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.slots[0].participationStatus").value("confirmed"))

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/validate")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.slots[0].participationStatus").value("confirmed"))
    }

    @Test
    @Tag("FR23")
    fun `unlock on unpublished validated draft hides slots from member`() {
        val adminCookie = memberCookie("sub-unlock-member-vis-admin", admin = true)
        val memberCookie = memberCookie("sub-unlock-member-vis-member")
        val seasonId = createSeason(adminCookie)
        val eventId = createEvent(adminCookie, seasonId, "Unlock member visibility")
        val participantId = createSeasonParticipant(seasonId, "MemberVis")
        seedDraftComposition(eventId, participantId)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/validate")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events/$eventId/composition").cookie(memberCookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.visibility").value("validated"))
            .andExpect(jsonPath("$.slots.length()").value(1))

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/unlock")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.validatedAt").isEmpty)
            .andExpect(jsonPath("$.publishedAt").isEmpty)
            .andExpect(jsonPath("$.visibility").value("organizerDraft"))

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events/$eventId/composition").cookie(memberCookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.visibility").value("none"))
            .andExpect(jsonPath("$.slots").isEmpty)
    }

    @Test
    @Tag("FR23")
    fun `unlock clears validation and hides slots from member even when publishedAt remains`() {
        val adminCookie = memberCookie("sub-unlock-publish-admin", admin = true)
        val memberCookie = memberCookie("sub-unlock-publish-member")
        val seasonId = createSeason(adminCookie)
        val eventId = createEvent(adminCookie, seasonId, "Unlock keeps publish")
        val participantId = createSeasonParticipant(seasonId, "PublishedKeep")
        seedDraftComposition(eventId, participantId)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/publish")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.publishedAt").isNotEmpty)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/validate")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.visibility").value("validated"))

        val unlock =
            mockMvc
                .perform(
                    post("/v1/seasons/$seasonId/events/$eventId/composition/unlock")
                        .cookie(adminCookie)
                        .with(csrf()),
                ).andExpect(status().isOk)
                .andExpect(jsonPath("$.validatedAt").isEmpty)
                .andExpect(jsonPath("$.publishedAt").isNotEmpty)
                .andExpect(jsonPath("$.visibility").value("organizerDraft"))
                .andReturn()
        val publishedAt = mapper.readTree(unlock.response.contentAsString).get("publishedAt").asText()

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events/$eventId/composition").cookie(memberCookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.visibility").value("none"))
            .andExpect(jsonPath("$.publishedAt").value(publishedAt))
            .andExpect(jsonPath("$.slots").isEmpty)
    }

    @Test
    fun `assign works after unlock`() {
        val adminCookie = memberCookie("sub-unlock-assign-admin", admin = true)
        val member1 = memberCookie("sub-unlock-assign-member-1")
        val member2 = memberCookie("sub-unlock-assign-member-2")
        val seasonId = createSeason(adminCookie)
        val eventId = createEvent(adminCookie, seasonId, "Unlock assign", playerCount = 1)
        setAvailability(member1, seasonId, eventId, "available")
        setAvailability(member2, seasonId, eventId, "available")
        val p1 = participantIdForUser(seasonId, "sub-unlock-assign-member-1")
        val p2 = participantIdForUser(seasonId, "sub-unlock-assign-member-2")
        seedDraftComposition(eventId, p1)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/validate")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/unlock")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(
                put("/v1/seasons/$seasonId/events/$eventId/composition/slots/player/0")
                    .cookie(adminCookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"participantId":"$p2"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.slots[0].participantId").value(p2.toString()))
    }

    @Test
    fun `validate without assignees returns 409`() {
        val adminCookie = memberCookie("sub-validate-empty-admin", admin = true)
        val seasonId = createSeason(adminCookie)
        val eventId = createEvent(adminCookie, seasonId, "Empty validate")
        val now = Instant.now()
        compositionRepository.save(
            EventCompositionEntity(
                eventId = eventId,
                validatedAt = null,
                publishedAt = null,
                createdAt = now,
                updatedAt = now,
            ),
        )

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/validate")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isConflict)
    }

    @Test
    fun `unlock when not validated returns 409`() {
        val adminCookie = memberCookie("sub-unlock-not-valid-admin", admin = true)
        val seasonId = createSeason(adminCookie)
        val eventId = createEvent(adminCookie, seasonId, "Unlock not valid")
        val participantId = createSeasonParticipant(seasonId, "Helen")
        seedDraftComposition(eventId, participantId)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/unlock")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isConflict)
    }

    @Test
    fun `non organizer cannot validate or unlock`() {
        val adminCookie = memberCookie("sub-validate-forbidden-admin", admin = true)
        val memberCookie = memberCookie("sub-validate-forbidden-member")
        val seasonId = createSeason(adminCookie)
        val eventId = createEvent(adminCookie, seasonId, "Forbidden validate")
        val participantId = createSeasonParticipant(seasonId, "Ivan")
        seedDraftComposition(eventId, participantId)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/validate")
                    .cookie(memberCookie)
                    .with(csrf()),
            ).andExpect(status().isForbidden)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/validate")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/unlock")
                    .cookie(memberCookie)
                    .with(csrf()),
            ).andExpect(status().isForbidden)
    }

    @Test
    fun `outsider cannot validate or unlock`() {
        val adminCookie = memberCookie("sub-validate-outsider-admin", admin = true)
        val seasonId = createSeason(adminCookie)
        val eventId = createEvent(adminCookie, seasonId, "Outsider validate")
        val participantId = createSeasonParticipant(seasonId, "Jane")
        seedDraftComposition(eventId, participantId)
        val outsider = signInOnly("sub-validate-outsider")

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/validate")
                    .cookie(outsider)
                    .with(csrf()),
            ).andExpect(status().isForbidden)
    }
}
