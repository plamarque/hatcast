package com.hatcast.api.availability

import com.hatcast.api.composition.EventCompositionEntity
import com.hatcast.api.composition.EventCompositionRepository
import com.hatcast.api.composition.EventCompositionSlotEntity
import com.hatcast.api.composition.EventCompositionSlotRepository
import com.hatcast.api.composition.SlotParticipationStatus
import com.hatcast.api.event.EventRepository
import com.hatcast.api.auth.GoogleIdTokenService
import com.hatcast.api.auth.IdpIdTokenVerifier
import com.hatcast.api.participant.ParticipantStatus
import com.hatcast.api.participant.SeasonParticipantEntity
import com.hatcast.api.participant.SeasonParticipantRepository
import com.hatcast.api.participant.SeasonParticipantService
import com.hatcast.api.season.SeasonRepository
import com.hatcast.api.support.TestAuthSupport
import com.hatcast.api.troupe.TroupeBaselineRole
import com.hatcast.api.troupe.TroupeMembershipRepository
import com.hatcast.api.user.MemberGender
import com.hatcast.api.user.UserRepository
import com.fasterxml.jackson.databind.ObjectMapper
import org.hamcrest.Matchers.empty
import org.hamcrest.Matchers.greaterThanOrEqualTo
import org.hamcrest.Matchers.not
import org.hamcrest.Matchers.nullValue
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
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
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import java.time.Instant
import java.util.UUID

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AvailabilityControllerIntegrationTest {
    @Autowired
    private lateinit var mockMvc: MockMvc

    @MockBean
    private lateinit var googleIdTokenService: GoogleIdTokenService

    @MockBean
    private lateinit var idpIdTokenVerifier: IdpIdTokenVerifier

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
    private lateinit var availabilityRepository: EventAvailabilityRepository

    @Autowired
    private lateinit var eventRepository: EventRepository

    @Autowired
    private lateinit var compositionRepository: EventCompositionRepository

    @Autowired
    private lateinit var slotRepository: EventCompositionSlotRepository

    private val seedTroupeId: UUID = UUID.fromString("a0000001-0000-4000-8000-000000000001")
    private val mapper = ObjectMapper()

    private fun memberCookie(googleSub: String): jakarta.servlet.http.Cookie {
        val cookie =
            TestAuthSupport.memberSessionCookieFromGoogleSignIn(
                mockMvc,
                googleIdTokenService,
                googleSub,
                email = "$googleSub@example.com",
                name = "Availability Test",
            )
        promoteSeedMemberToAdmin(googleSub)
        return cookie
    }

    private fun promoteSeedMemberToAdmin(googleSub: String) {
        val user = userRepository.findByGoogleSub(googleSub) ?: error("Missing test user $googleSub")
        val membership = membershipRepository.findByTroupe_IdAndUser_Id(seedTroupeId, user.id) ?: error("Missing seed membership")
        membership.baselineRole = TroupeBaselineRole.TROUPE_ADMIN
        membershipRepository.save(membership)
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
                    org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .post("/v1/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""{"idToken":"fake","rememberMe":true}"""),
                ).andExpect(status().isOk)
                .andReturn()
        return result.response.getCookie("HATCAST_SESSION")!!
    }

    private fun createSeasonAndEvent(
        cookie: jakarta.servlet.http.Cookie,
        eventBody: String =
            """
            {
              "title": "Spectacle dispo",
              "startsAt": "2031-03-20T19:00:00Z"
            }
            """.trimIndent(),
    ): Pair<UUID, UUID> {
        val createSeason =
            mockMvc
                .perform(
                    org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .post("/v1/troupes/$seedTroupeId/seasons")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""{"title":"Saison dispos"}""")
                        .with(csrf()),
                ).andExpect(status().isOk)
                .andReturn()
        val seasonId = UUID.fromString(mapper.readTree(createSeason.response.contentAsString).get("id").asText())

        val createEvent =
            mockMvc
                .perform(
                    org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .post("/v1/seasons/$seasonId/events")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(eventBody)
                        .with(csrf()),
                ).andExpect(status().isOk)
                .andReturn()
        val eventId = UUID.fromString(mapper.readTree(createEvent.response.contentAsString).get("id").asText())
        openEventAvailability(seasonId, eventId, cookie)
        return seasonId to eventId
    }

    private fun openEventAvailability(
        seasonId: UUID,
        eventId: UUID,
        cookie: jakarta.servlet.http.Cookie,
    ) {
        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/actions/open-availability")
                    .cookie(cookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
    }

    private fun createSeasonAndDraftEvent(
        cookie: jakarta.servlet.http.Cookie,
        eventBody: String =
            """
            {
              "title": "Spectacle brouillon",
              "startsAt": "2031-04-20T19:00:00Z"
            }
            """.trimIndent(),
    ): Pair<UUID, UUID> {
        val createSeason =
            mockMvc
                .perform(
                    org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .post("/v1/troupes/$seedTroupeId/seasons")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""{"title":"Saison brouillon dispos"}""")
                        .with(csrf()),
                ).andExpect(status().isOk)
                .andReturn()
        val seasonId = UUID.fromString(mapper.readTree(createSeason.response.contentAsString).get("id").asText())

        val createEvent =
            mockMvc
                .perform(
                    org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .post("/v1/seasons/$seasonId/events")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(eventBody)
                        .with(csrf()),
                ).andExpect(status().isOk)
                .andExpect(jsonPath("$.availabilityOpenedAt").value(nullValue()))
                .andReturn()
        val eventId = UUID.fromString(mapper.readTree(createEvent.response.contentAsString).get("id").asText())
        return seasonId to eventId
    }

    private fun syncSeasonParticipants(seasonId: UUID) {
        val season = seasonRepository.findById(seasonId).orElseThrow()
        seasonParticipantService.ensureMembershipParticipants(season)
    }

    @Test
    fun googleCalendarModuleIsDisabledForAuthenticatedOrganizersByDefault() {
        val admin = memberCookie("sub-calendar-preview-disabled")
        val path = "/v1/me/google-calendar?troupeId=$seedTroupeId"
        mockMvc.perform(get(path).cookie(admin)).andExpect(status().isNotFound)
        mockMvc.perform(post("/v1/me/google-calendar/connect?troupeId=$seedTroupeId").cookie(admin).with(csrf())).andExpect(status().isNotFound)
        val (seasonId, eventId) = createSeasonAndEvent(admin)
        val eventPath = "/v1/seasons/$seasonId/events/$eventId/google-calendar/availability"
        mockMvc.perform(get(eventPath).cookie(admin)).andExpect(status().isNotFound)
        val module = "/v1/troupes/$seedTroupeId/google-calendar-module"
        val member = signInOnly("sub-calendar-not-admin")
        TestAuthSupport.joinSeedTroupe(mockMvc, member, seedTroupeId)
        fun toggle(cookie: jakarta.servlet.http.Cookie, enabled: Boolean) = mockMvc.perform(
            put(module).cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""{"enabled":$enabled}"""),
        )
        toggle(member, true).andExpect(status().isForbidden)
        toggle(admin, true).andExpect(status().isOk).andExpect(jsonPath("$.enabled").value(true))
        try {
            mockMvc.perform(post("$module/connect").cookie(member).with(csrf())).andExpect(status().isForbidden)
        } finally {
            toggle(admin, false).andExpect(status().isOk)
        }
    }

    @Test
    @Tag("FR24")
    fun `member includeChances on published event without composition returns chances`() {
        val admin = memberCookie("sub-avail-dispos-chances-admin")
        val member = signInOnly("sub-avail-dispos-chances-member")
        TestAuthSupport.joinSeedTroupe(mockMvc, member, seedTroupeId)

        val (seasonId, eventId) =
            createSeasonAndEvent(
                admin,
                """
                {
                  "title": "Dispos chances sans compo",
                  "startsAt": "2031-04-01T19:00:00Z",
                  "roleSlots": { "player": 1 }
                }
                """.trimIndent(),
            )

        setAvailabilityForMember(seasonId, eventId, admin, "available", listOf("player"))
        setAvailabilityForMember(seasonId, eventId, member, "available", listOf("player"))
        syncSeasonParticipants(seasonId)

        assert(compositionRepository.findById(eventId).isEmpty) {
            "precondition: no event_compositions row"
        }

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events/$eventId/availability/summary?includeChances=true")
                    .cookie(member),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'player')].candidates[0].chancePercent").exists())
    }

    @Test
    @Tag("FR24")
    fun `organizer includeChances on draft event returns chances`() {
        val admin = memberCookie("sub-avail-dispos-orga-draft-admin")
        val (seasonId, eventId) =
            createSeasonAndDraftEvent(
                admin,
                """
                {
                  "title": "Brouillon chances orga",
                  "startsAt": "2031-04-20T19:00:00Z",
                  "roleSlots": { "player": 1 }
                }
                """.trimIndent(),
            )

        setAvailabilityForMember(seasonId, eventId, admin, "available", listOf("player"))
        syncSeasonParticipants(seasonId)

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events/$eventId/availability/summary?includeChances=true")
                    .cookie(admin),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'player')].candidates[0].chancePercent").exists())
    }

    @Test
    @Tag("FR24")
    fun `archived event member summary omits chance percents when includeChances true`() {
        val admin = memberCookie("sub-avail-dispos-archived-admin")
        val member = signInOnly("sub-avail-dispos-archived-member")
        TestAuthSupport.joinSeedTroupe(mockMvc, member, seedTroupeId)

        val (seasonId, eventId) =
            createSeasonAndEvent(
                admin,
                """
                {
                  "title": "Dispos chances archivé",
                  "startsAt": "2031-06-01T19:00:00Z",
                  "roleSlots": { "player": 1 }
                }
                """.trimIndent(),
            )

        setAvailabilityForMember(seasonId, eventId, admin, "available", listOf("player"))
        setAvailabilityForMember(seasonId, eventId, member, "available", listOf("player"))
        syncSeasonParticipants(seasonId)
        val now = Instant.parse("2026-01-02T12:00:00Z")
        compositionRepository.save(EventCompositionEntity(eventId, now, now, now, now))
        slotRepository.save(EventCompositionSlotEntity(
            eventId = eventId, roleKey = "player", slotIndex = 0,
            seasonParticipantId = participantIdForUser(seasonId, "sub-avail-dispos-archived-member"),
            selectionChancePercent = 37, selectionChanceAt = now,
        ))

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/actions/archive")
                    .cookie(admin)
                    .with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events/$eventId/availability/summary?includeChances=true")
                    .cookie(member),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.chanceSource").value(nullValue()))
            .andExpect(jsonPath("$.roles[0].candidates[*].chancePercent").value(org.hamcrest.Matchers.everyItem(nullValue())))
            .andExpect(jsonPath("$.roles[0].candidates[*].selectionChanceAt").value(org.hamcrest.Matchers.everyItem(nullValue())))
            .andExpect(jsonPath("$.roles[0].candidates[*].publishedAssignment").value(org.hamcrest.Matchers.everyItem(org.hamcrest.Matchers.`is`(false))))
    }

    @Test
    @Tag("FR24")
    fun `draft event member summary omits chance percents when includeChances true`() {
        val admin = memberCookie("sub-avail-dispos-draft-admin")
        val member = signInOnly("sub-avail-dispos-draft-member")
        TestAuthSupport.joinSeedTroupe(mockMvc, member, seedTroupeId)

        val (seasonId, eventId) = createSeasonAndDraftEvent(admin)

        setAvailabilityForMember(seasonId, eventId, admin, "available", listOf("player"))
        syncSeasonParticipants(seasonId)

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events/$eventId/availability/summary?includeChances=true")
                    .cookie(member),
            ).andExpect(status().isForbidden)
    }

    @Test
    @Tag("FR23")
    fun `unlock hides equipe slots but dispos includeChances still returns chances`() {
        val admin = memberCookie("sub-avail-unlock-dispos-admin")
        val member = signInOnly("sub-avail-unlock-dispos-member")
        TestAuthSupport.joinSeedTroupe(mockMvc, member, seedTroupeId)

        val (seasonId, eventId) = createSeasonAndEvent(admin, """{"title":"Unlock dispos","startsAt":"2031-05-01T19:00:00Z","roleSlots":{"player":1}}""".trimIndent())

        setAvailabilityForMember(seasonId, eventId, admin, "available", listOf("player"))
        setAvailabilityForMember(seasonId, eventId, member, "available", listOf("player"))
        syncSeasonParticipants(seasonId)

        val participantId = participantIdForUser(seasonId, "sub-avail-unlock-dispos-member")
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
                participationStatus = SlotParticipationStatus.PENDING,
            ),
        )

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/validate")
                    .cookie(admin)
                    .with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events/$eventId/composition").cookie(member))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.slots.length()").value(1))

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/composition/unlock")
                    .cookie(admin)
                    .with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events/$eventId/composition").cookie(member))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.visibility").value("none"))
            .andExpect(jsonPath("$.slots").isEmpty)

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events/$eventId/availability/summary?includeChances=true")
                    .cookie(member),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'player')].candidates[0].chancePercent").exists())
    }

    @Test
    fun `availability three states persist and list includes myAvailabilityStatus`() {
        val cookie = memberCookie("sub-avail-1")
        val (seasonId, eventId) = createSeasonAndEvent(cookie)
        val base = "/v1/seasons/$seasonId/events/$eventId/availability/me"

        mockMvc
            .perform(get(base).cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.status").value("unknown"))
            .andExpect(jsonPath("$.roleKeys").isArray)

        mockMvc
            .perform(
                put(base)
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","roleKeys":["player"]}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.status").value("available"))
            .andExpect(jsonPath("$.roleKeys").isArray)
            .andExpect(jsonPath("$.updatedAt").exists())

        mockMvc
            .perform(get(base).cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.status").value("available"))
            .andExpect(jsonPath("$.roleKeys").isArray)

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events?scope=all&size=20")
                    .cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.content[?(@.id == '$eventId')].myAvailabilityStatus").value("available"))

        mockMvc
            .perform(
                put(base)
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"unavailable"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.status").value("unavailable"))
            .andExpect(jsonPath("$.roleKeys").isArray)

        mockMvc
            .perform(
                put(base)
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"unknown"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.status").value("unknown"))
            .andExpect(jsonPath("$.roleKeys").isArray)

        mockMvc
            .perform(get(base).cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.status").value("unknown"))
            .andExpect(jsonPath("$.roleKeys").isArray)

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events?scope=all&size=20")
                    .cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.content[?(@.id == '$eventId')].myAvailabilityStatus").value("unknown"))
    }

    @Test
    fun `non member cannot read or write availability`() {
        val member = memberCookie("sub-avail-member")
        val outsider = signInOnly("sub-avail-outsider")
        val (seasonId, eventId) = createSeasonAndEvent(member)
        val base = "/v1/seasons/$seasonId/events/$eventId/availability/me"

        mockMvc
            .perform(get(base).cookie(outsider))
            .andExpect(status().isForbidden)

        mockMvc
            .perform(
                put(base)
                    .cookie(outsider)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","roleKeys":["player"]}""")
                    .with(csrf()),
            ).andExpect(status().isForbidden)
    }

    @Test
    fun `available role keys are persisted and invalid keys are rejected`() {
        val cookie = memberCookie("sub-avail-roles")
        val (seasonId, eventId) = createSeasonAndEvent(cookie)
        val base = "/v1/seasons/$seasonId/events/$eventId/availability/me"

        mockMvc
            .perform(
                put(base)
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","roleKeys":["player","mc"]}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.status").value("available"))
            .andExpect(jsonPath("$.roleKeys[0]").value("player"))
            .andExpect(jsonPath("$.roleKeys[1]").value("mc"))

        mockMvc
            .perform(get(base).cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.status").value("available"))
            .andExpect(jsonPath("$.roleKeys[0]").value("player"))
            .andExpect(jsonPath("$.roleKeys[1]").value("mc"))

        mockMvc
            .perform(
                put(base)
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","roleKeys":["referee"]}""")
                    .with(csrf()),
            ).andExpect(status().isBadRequest)
    }

    @Test
    fun `unavailable clears roles and unknown deletes row`() {
        val cookie = memberCookie("sub-avail-clear-roles")
        val (seasonId, eventId) = createSeasonAndEvent(cookie)
        val base = "/v1/seasons/$seasonId/events/$eventId/availability/me"

        mockMvc
            .perform(
                put(base)
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","roleKeys":["player","mc"]}""")
                    .with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(
                put(base)
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"unavailable","roleKeys":["player"]}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.status").value("unavailable"))
            .andExpect(jsonPath("$.roleKeys").isEmpty)

        mockMvc
            .perform(
                put(base)
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"unknown","roleKeys":["player"]}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.status").value("unknown"))
            .andExpect(jsonPath("$.roleKeys").isEmpty)
    }

    @Test
    fun `volunteer role is mandatory despite legacy false flag`() {
        val cookie = memberCookie("sub-avail-volunteer")
        val (seasonId, eventId) =
            createSeasonAndEvent(
                cookie,
                """
                {
                  "title": "Match bénévole",
                  "startsAt": "2031-03-20T19:00:00Z",
                  "templateType": "match"
                }
                """.trimIndent(),
            )
        val base = "/v1/seasons/$seasonId/events/$eventId/availability/me"

        mockMvc
            .perform(
                put(base)
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","roleKeys":["player"]}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.roleKeys[0]").value("player"))
            .andExpect(jsonPath("$.roleKeys[1]").value("volunteer"))

        mockMvc
            .perform(
                put(base)
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","roleKeys":["player"],"applyVolunteerRule":false}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.roleKeys.length()").value(2))
            .andExpect(jsonPath("$.roleKeys[0]").value("player"))
            .andExpect(jsonPath("$.roleKeys[1]").value("volunteer"))
    }

    @Test
    fun `self and proxy available writes include volunteer for empty and optional roles`() {
        val admin = memberCookie("sub-mandatory-volunteer")
        val (seasonId, eventId) = createSeasonAndEvent(admin,
            """{"title":"Volunteer", "startsAt":"2031-03-20T19:00:00Z", "templateType":"match"}""")
        val participantId = createSeasonParticipant(seasonId, "Volunteer proxy")
        for (suffix in listOf("me", "participants/$participantId")) {
            val path = "/v1/seasons/$seasonId/events/$eventId/availability/$suffix"
            for (roles in listOf("[]", "[\"mc\"]")) {
                mockMvc.perform(put(path).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","roleKeys":$roles,"applyVolunteerRule":false,"comment":"Preserved"}"""))
                    .andExpect(status().isOk)
                    .andExpect(jsonPath("$.roleKeys").value(org.hamcrest.Matchers.hasItem("volunteer")))
            }
            mockMvc.perform(put(path).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("""{"status":"available","roleKeys":["invalid"],"applyVolunteerRule":false}"""))
                .andExpect(status().isBadRequest)
            if (suffix == "me") {
                mockMvc.perform(get(path).cookie(admin))
                    .andExpect(status().isOk)
                    .andExpect(jsonPath("$.status").value("available"))
                    .andExpect(jsonPath("$.roleKeys").value(org.hamcrest.Matchers.contains("mc", "volunteer")))
                    .andExpect(jsonPath("$.comment").value("Preserved"))
            } else {
                mockMvc.perform(get("/v1/seasons/$seasonId/events/$eventId/availability/summary").cookie(admin))
                    .andExpect(status().isOk)
                    .andExpect(jsonPath("$.participants[?(@.participantId == '$participantId')].status").value(org.hamcrest.Matchers.contains("available")))
                    .andExpect(jsonPath("$.participants[?(@.participantId == '$participantId')].roleKeys").value(org.hamcrest.Matchers.contains(listOf("mc", "volunteer"))))
                    .andExpect(jsonPath("$.participants[?(@.participantId == '$participantId')].comment").value(org.hamcrest.Matchers.contains("Preserved")))
            }
            for (state in listOf("unavailable", "unknown")) {
                mockMvc.perform(put(path).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"$state","roleKeys":["volunteer"]}"""))
                    .andExpect(status().isOk)
                    .andExpect(jsonPath("$.roleKeys").isEmpty)
            }
        }
    }

    @Test
    fun `summary aggregates participants and role candidates with equal chances`() {
        val admin = memberCookie("sub-avail-summary-admin")
        val member = signInOnly("sub-avail-summary-member")
        TestAuthSupport.joinSeedTroupe(mockMvc, member, seedTroupeId)

        val (seasonId, eventId) =
            createSeasonAndEvent(
                admin,
                """
                {
                  "title": "Summary roles",
                  "startsAt": "2031-04-01T19:00:00Z",
                  "roleSlots": { "player": 5, "mc": 1, "dj": 1 }
                }
                """.trimIndent(),
            )

        mockMvc
            .perform(
                put("/v1/seasons/$seasonId/events/$eventId/availability/me")
                    .cookie(admin)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","roleKeys":["player","mc"]}""")
                    .with(csrf()),
            ).andExpect(status().isOk)

        val legacyUser = userRepository.findByGoogleSub("sub-avail-summary-member")!!
        availabilityRepository.save(EventAvailabilityEntity(
            event = eventRepository.findById(eventId).orElseThrow(),
            user = legacyUser,
            status = StoredAvailabilityStatus.AVAILABLE,
            roleKeys = emptyList(),
            now = Instant.now(),
        ))

        syncSeasonParticipants(seasonId)

        val summaryPath = "/v1/seasons/$seasonId/events/$eventId/availability/summary"
        mockMvc
            .perform(get("$summaryPath?includeChances=true").cookie(member))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.eventId").value(eventId.toString()))
            .andExpect(jsonPath("$.participants.length()").value(greaterThanOrEqualTo(2)))
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'mc')].candidates.length()").value(2))
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'mc')].candidates[0].chancePercent").value(50))
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'player')].candidates.length()").value(2))
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'dj')].candidates.length()").value(1))

        mockMvc
            .perform(get(summaryPath).cookie(signInOnly("sub-avail-summary-outsider")))
            .andExpect(status().isForbidden)
    }

    @Test
    @Tag("G-003")
    fun `summary GET does not sync membership participants`() {
        val admin = memberCookie("sub-avail-summary-readonly-admin")
        val (seasonId, eventId) = createSeasonAndEvent(admin)

        val newcomerSub = "sub-avail-summary-readonly-newcomer"
        val newcomer = signInOnly(newcomerSub)
        TestAuthSupport.joinSeedTroupe(mockMvc, newcomer, seedTroupeId)

        val newcomerUser = userRepository.findByGoogleSub(newcomerSub)!!
        val newcomerMembership =
            membershipRepository.findByTroupe_IdAndUser_Id(seedTroupeId, newcomerUser.id)
                ?: error("Missing membership for newcomer")

        // Deliberately simulate a legacy unsynchronized roster after the normal join sync.
        val synchronizedParticipant = seasonParticipantRepository.findBySeason_IdAndTroupeMembership_Id(
            seasonId, newcomerMembership.id,
        ) ?: error("Joining must synchronize the newcomer before establishing the legacy fixture")
        seasonParticipantRepository.delete(synchronizedParticipant)
        seasonParticipantRepository.flush()

        val unsyncedParticipant =
            seasonParticipantRepository.findBySeason_IdAndTroupeMembership_Id(
                seasonId,
                newcomerMembership.id,
            )
        assert(unsyncedParticipant == null) {
            "precondition: newcomer must not yet have a season participant row"
        }

        val countBefore =
            seasonParticipantRepository.countBySeason_IdAndStatus(seasonId, ParticipantStatus.ACTIVE)

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events/$eventId/availability/summary").cookie(admin),
            ).andExpect(status().isOk)
            .andExpect(
                jsonPath("$.participants[?(@.userId == '${newcomerUser.id}')]").value(empty<Any>()),
            )

        val countAfter =
            seasonParticipantRepository.countBySeason_IdAndStatus(seasonId, ParticipantStatus.ACTIVE)
        assert(countBefore == countAfter) {
            "GET summary must not create season participant rows (was $countBefore, now $countAfter)"
        }

        val stillUnsynced =
            seasonParticipantRepository.findBySeason_IdAndTroupeMembership_Id(
                seasonId,
                newcomerMembership.id,
            )
        assert(stillUnsynced == null)
    }

    @Test
    fun `summary exposes participant gender for linked users`() {
        val cookie = memberCookie("sub-avail-summary-gender")
        val user = userRepository.findByGoogleSub("sub-avail-summary-gender")!!
        user.gender = MemberGender.FEMALE
        userRepository.save(user)
        val (seasonId, eventId) = createSeasonAndEvent(cookie)
        syncSeasonParticipants(seasonId)

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events/$eventId/availability/summary").cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.participants[?(@.userId == '${user.id}')].gender").value("female"))

        val nameOnlyId = createSeasonParticipant(seasonId, "Sans compte")
        mockMvc
            .perform(get("/v1/seasons/$seasonId/events/$eventId/availability/summary").cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(
                jsonPath("$.participants[?(@.participantId == '$nameOnlyId')].gender").value("non_specified"),
            )
    }

    @Test
    fun `summary omits avatarUrl when avatar bytes missing`() {
        val cookie = memberCookie("sub-avail-summary-avatar-guard")
        val user = userRepository.findByGoogleSub("sub-avail-summary-avatar-guard")!!
        user.gender = MemberGender.MALE
        user.avatarUpdatedAt = Instant.now()
        userRepository.save(user)
        val (seasonId, eventId) = createSeasonAndEvent(cookie)
        syncSeasonParticipants(seasonId)

        val response =
            mockMvc
                .perform(get("/v1/seasons/$seasonId/events/$eventId/availability/summary").cookie(cookie))
                .andExpect(status().isOk)
                .andReturn()
        val participant =
            mapper.readTree(response.response.contentAsString).get("participants").first {
                it.get("userId").asText() == user.id.toString()
            }
        assert(participant.get("gender").asText() == "male")
        assert(participant.get("avatarUrl").isNull)
    }

    @Test
    fun `summary excludes unavailable participants from role candidates`() {
        val cookie = memberCookie("sub-avail-summary-unavail")
        val user = userRepository.findByGoogleSub("sub-avail-summary-unavail")!!
        val (seasonId, eventId) = createSeasonAndEvent(cookie)
        syncSeasonParticipants(seasonId)

        mockMvc
            .perform(
                put("/v1/seasons/$seasonId/events/$eventId/availability/me")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"unavailable"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events/$eventId/availability/summary").cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(
                jsonPath("$.participants[?(@.userId == '${user.id}')].status").value("unavailable"),
            ).andExpect(jsonPath("$.roles[?(@.candidates.length() > 0)]").isEmpty)
    }

    @Test
    fun `seed season match event exposes template roles and mixed availability summary`() {
        val seedSeasonId = UUID.fromString("b0000001-0000-4000-8000-000000000001")
        val matchEventId = UUID.fromString("c0000002-0000-4000-8000-000000000002")
        val cookie =
            TestAuthSupport.sessionCookieFromGoogleSignIn(
                mockMvc,
                googleIdTokenService,
                "seed-improbots-22",
                email = "patrice@seed.improbots.test",
                name = "Patrice",
            )

        mockMvc
            .perform(
                get("/v1/seasons/$seedSeasonId/events?scope=all&size=100").cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.content[?(@.id == '$matchEventId')].templateType").value("match"))
            .andExpect(jsonPath("$.content[?(@.id == '$matchEventId')].roleSlots.player").value(5))
            .andExpect(jsonPath("$.content[?(@.id == '$matchEventId')].roleSlots.volunteer").value(5))
            .andExpect(jsonPath("$.content[?(@.id == '$matchEventId')].roleSlots.coach").value(1))

        mockMvc
            .perform(
                get("/v1/seasons/$seedSeasonId/events/$matchEventId/availability/summary")
                    .cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.eventId").value(matchEventId.toString()))
            .andExpect(jsonPath("$.participants[?(@.displayName == 'Angie')]").exists())
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'player')].requiredCount").value(5))
            .andExpect(jsonPath("$.participants[?(@.status == 'available')]").value(not(empty<Any>())))
            .andExpect(jsonPath("$.participants[?(@.status == 'unavailable')]").value(not(empty<Any>())))
            .andExpect(jsonPath("$.participants[?(@.status == 'unknown')]").value(not(empty<Any>())))
    }

    private fun createSeasonParticipant(seasonId: UUID, label: String): UUID {
        val season = seasonRepository.findById(seasonId).orElseThrow()
        return seasonParticipantRepository
            .save(
                SeasonParticipantEntity(
                    season = season,
                    displayName = label,
                ),
            ).id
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
            ?: error("Missing season participant for $googleSub")
    }

    @Test
    @Tag("FR17")
    fun `organizer proxy sets availability for linked member`() {
        val admin = memberCookie("sub-avail-proxy-admin")
        val member = signInOnly("sub-avail-proxy-member")
        TestAuthSupport.joinSeedTroupe(mockMvc, member, seedTroupeId)
        val (seasonId, eventId) = createSeasonAndEvent(admin)
        val memberParticipantId = participantIdForUser(seasonId, "sub-avail-proxy-member")
        val adminUser = userRepository.findByGoogleSub("sub-avail-proxy-admin")!!
        val proxyPath =
            "/v1/seasons/$seasonId/events/$eventId/availability/participants/$memberParticipantId"

        mockMvc
            .perform(
                put(proxyPath)
                    .cookie(admin)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","roleKeys":["player","mc"]}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.status").value("available"))
            .andExpect(jsonPath("$.roleKeys[0]").value("player"))

        val row = availabilityRepository.findByEvent_IdAndUser_Id(eventId, userRepository.findByGoogleSub("sub-avail-proxy-member")!!.id)
        assert(row != null)
        assert(row!!.recordedByUserId == adminUser.id)

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events/$eventId/availability/summary").cookie(member))
            .andExpect(status().isOk)
            .andExpect(
                jsonPath("$.participants[?(@.participantId == '$memberParticipantId')].status").value("available"),
            )
    }

    @Test
    @Tag("FR17")
    fun `organizer proxy sets availability for name-only participant`() {
        val admin = memberCookie("sub-avail-proxy-nameonly-admin")
        val (seasonId, eventId) = createSeasonAndEvent(admin)
        val nameOnlyId = createSeasonParticipant(seasonId, "Proxy Name Only")
        val adminUser = userRepository.findByGoogleSub("sub-avail-proxy-nameonly-admin")!!
        val proxyPath = "/v1/seasons/$seasonId/events/$eventId/availability/participants/$nameOnlyId"

        mockMvc
            .perform(
                put(proxyPath)
                    .cookie(admin)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"unavailable"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.status").value("unavailable"))

        val row = availabilityRepository.findByEvent_IdAndSeasonParticipant_Id(eventId, nameOnlyId)
        assert(row != null)
        assert(row!!.user == null)
        assert(row.recordedByUserId == adminUser.id)

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events/$eventId/availability/summary").cookie(admin))
            .andExpect(status().isOk)
            .andExpect(
                jsonPath("$.participants[?(@.participantId == '$nameOnlyId')].status").value("unavailable"),
            )
    }

    @Test
    @Tag("FR17")
    fun `non organizer cannot proxy availability`() {
        val admin = memberCookie("sub-avail-proxy-forbidden-admin")
        val member = signInOnly("sub-avail-proxy-forbidden-member")
        TestAuthSupport.joinSeedTroupe(mockMvc, member, seedTroupeId)
        val (seasonId, eventId) = createSeasonAndEvent(admin)
        val otherId = participantIdForUser(seasonId, "sub-avail-proxy-forbidden-admin")
        val proxyPath = "/v1/seasons/$seasonId/events/$eventId/availability/participants/$otherId"

        mockMvc
            .perform(
                put(proxyPath)
                    .cookie(member)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","roleKeys":["player"]}""")
                    .with(csrf()),
            ).andExpect(status().isForbidden)
    }

    @Test
    @Tag("FR17")
    fun `self me path unchanged when member sets own availability`() {
        val cookie = memberCookie("sub-avail-proxy-me-regression")
        val (seasonId, eventId) = createSeasonAndEvent(cookie)
        val user = userRepository.findByGoogleSub("sub-avail-proxy-me-regression")!!
        val base = "/v1/seasons/$seasonId/events/$eventId/availability/me"

        mockMvc
            .perform(
                put(base)
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","roleKeys":["mc"]}""")
                    .with(csrf()),
            ).andExpect(status().isOk)

        val row = availabilityRepository.findByEvent_IdAndUser_Id(eventId, user.id)
        assert(row != null)
        assert(row!!.recordedByUserId == null)
    }

    @Test
    @Tag("FR18")
    fun `comment is persisted and returned up to 500 characters`() {
        val cookie = memberCookie("sub-avail-comment")
        val (seasonId, eventId) = createSeasonAndEvent(cookie)
        val base = "/v1/seasons/$seasonId/events/$eventId/availability/me"
        val comment = "Dispo seulement en début de soirée."

        mockMvc
            .perform(
                put(base)
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","roleKeys":["mc"],"comment":"$comment"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.comment").value(comment))

        mockMvc
            .perform(get(base).cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.comment").value(comment))

        syncSeasonParticipants(seasonId)

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events/$eventId/availability/summary").cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.participants[?(@.comment == '$comment')]").isNotEmpty)

        val tooLong = "x".repeat(501)
        mockMvc
            .perform(
                put(base)
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","comment":"$tooLong"}""")
                    .with(csrf()),
            ).andExpect(status().isBadRequest)
    }

    @Test
    @Tag("FR18")
    fun `organizer proxy can set and update member comment`() {
        val admin = memberCookie("sub-avail-proxy-comment-admin")
        val member = signInOnly("sub-avail-proxy-comment-member")
        TestAuthSupport.joinSeedTroupe(mockMvc, member, seedTroupeId)
        val (seasonId, eventId) = createSeasonAndEvent(admin)
        val memberParticipantId = participantIdForUser(seasonId, "sub-avail-proxy-comment-member")
        val memberUser = userRepository.findByGoogleSub("sub-avail-proxy-comment-member")!!
        val adminUser = userRepository.findByGoogleSub("sub-avail-proxy-comment-admin")!!
        val proxyPath =
            "/v1/seasons/$seasonId/events/$eventId/availability/participants/$memberParticipantId"
        val proxyComment = "Saisi par l'orga : dispo dès 19h."

        mockMvc
            .perform(
                put(proxyPath)
                    .cookie(admin)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """{"status":"available","roleKeys":["mc"],"comment":"$proxyComment"}""",
                    )
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.comment").value(proxyComment))

        val row = availabilityRepository.findByEvent_IdAndUser_Id(eventId, memberUser.id)
        assert(row != null)
        assert(row!!.comment == proxyComment)
        assert(row.recordedByUserId == adminUser.id)
    }

    @Test
    @Tag("FR17")
    fun `cannot set availability on archived event`() {
        val admin = memberCookie("sub-avail-archived-admin")
        val member = signInOnly("sub-avail-archived-member")
        TestAuthSupport.joinSeedTroupe(mockMvc, member, seedTroupeId)
        val (seasonId, eventId) = createSeasonAndEvent(admin)
        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/actions/archive")
                    .cookie(admin)
                    .with(csrf()),
            ).andExpect(status().isOk)

        val mePath = "/v1/seasons/$seasonId/events/$eventId/availability/me"
        mockMvc
            .perform(
                put(mePath)
                    .cookie(admin)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","roleKeys":["player"]}""")
                    .with(csrf()),
            ).andExpect(status().isForbidden)

        val memberParticipantId = participantIdForUser(seasonId, "sub-avail-archived-member")
        val proxyPath =
            "/v1/seasons/$seasonId/events/$eventId/availability/participants/$memberParticipantId"
        mockMvc
            .perform(
                put(proxyPath)
                    .cookie(admin)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","roleKeys":["player"]}""")
                    .with(csrf()),
            ).andExpect(status().isForbidden)
    }

    @Test
    @Tag("FR19")
    fun `future event summary with chances uses live source`() {
        val admin = memberCookie("sub-avail-chance-live-admin")
        val (seasonId, eventId) =
            createSeasonAndEvent(
                admin,
                """
                {
                  "title": "Future chances",
                  "startsAt": "2031-04-01T19:00:00Z",
                  "roleSlots": { "player": 1 }
                }
                """.trimIndent(),
            )
        mockMvc
            .perform(
                put("/v1/seasons/$seasonId/events/$eventId/availability/me")
                    .cookie(admin)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","roleKeys":["player"]}""")
                    .with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events/$eventId/availability/summary?includeChances=true")
                    .cookie(admin),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.chanceSource").value("live"))
    }

    @Test
    @Tag("FR19")
    fun `past published event without reliable baseline does not invent chances`() {
        val admin = memberCookie("sub-avail-chance-estimated-admin")
        val member = memberCookie("sub-avail-chance-estimated-member")
        val (seasonId, eventId) =
            createSeasonAndEvent(
                admin,
                """
                {
                  "title": "Past migrated",
                  "startsAt": "2020-03-01T19:00:00Z",
                  "roleSlots": { "player": 1 }
                }
                """.trimIndent(),
            )
        setAvailabilityForMember(seasonId, eventId, member, "available", listOf("player"))
        syncSeasonParticipants(seasonId)
        val assigneeId = participantIdForUser(seasonId, "sub-avail-chance-estimated-member")
        val now = Instant.now()
        compositionRepository.save(
            EventCompositionEntity(
                eventId = eventId,
                validatedAt = now,
                publishedAt = now,
                createdAt = now,
                updatedAt = now,
            ),
        )
        slotRepository.save(
            EventCompositionSlotEntity(
                eventId = eventId,
                roleKey = "player",
                slotIndex = 0,
                seasonParticipantId = assigneeId,
            ),
        )

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events/$eventId/availability/summary?includeChances=true")
                    .cookie(admin),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.chanceSource").value("baseline"))
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'player')].candidates[0].chancePercent").value(org.hamcrest.Matchers.contains(org.hamcrest.Matchers.nullValue())))
    }

    @Test
    fun `legacy published assignment never invents a baseline and preserves visibility`() {
        val admin = memberCookie("sub-avail-recorded-admin")
        val member = signInOnly("sub-avail-recorded-member")
        TestAuthSupport.joinSeedTroupe(mockMvc, member, seedTroupeId)
        val (seasonId, eventId) = createSeasonAndEvent(admin)
        setAvailabilityForMember(seasonId, eventId, member, "available", listOf("player"))
        syncSeasonParticipants(seasonId)
        val assigneeId = participantIdForUser(seasonId, "sub-avail-recorded-member")
        val now = Instant.parse("2026-01-02T12:00:00Z")
        val composition = compositionRepository.save(EventCompositionEntity(eventId, null, null, now, now))
        val slot = slotRepository.save(EventCompositionSlotEntity(eventId = eventId, roleKey = "player", slotIndex = 0, seasonParticipantId = assigneeId, selectionChancePercent = 37, selectionChanceAt = now))
        val path = "/v1/seasons/$seasonId/events/$eventId/availability/summary?includeChances=true"
        mockMvc.perform(get(path).cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'player')].candidates[0].publishedAssignment").value(false))
        val hiddenBeforePublication = mapper.readTree(
            mockMvc.perform(get(path).cookie(member)).andExpect(status().isOk).andReturn().response.contentAsString,
        )["roles"]
        composition.publishedAt = now
        compositionRepository.saveAndFlush(composition)
        mockMvc.perform(get(path).cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'player')].candidates[0].publishedAssignment").value(true))
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'player')].candidates[0].participationStatus").value("pending"))
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'player')].candidates[0].chancePercent").value(37))
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'player')].candidates[0].selectionChanceAt").value("2026-01-02T12:00:00Z"))
        val hiddenAfterPublication = mapper.readTree(
            mockMvc.perform(get(path).cookie(member)).andExpect(status().isOk).andReturn().response.contentAsString,
        )["roles"]
        org.junit.jupiter.api.Assertions.assertEquals(hiddenBeforePublication, hiddenAfterPublication)
        mockMvc.perform(get(path).cookie(member)).andExpect(status().isOk)
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'player')].candidates[0].participationStatus").value(org.hamcrest.Matchers.contains(org.hamcrest.Matchers.nullValue())))
        mockMvc.perform(get("/v1/seasons/$seasonId/events/$eventId/availability/summary").cookie(admin))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'player')].candidates[0].publishedAssignment").value(false))
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'player')].candidates[0].selectionChanceAt").value(org.hamcrest.Matchers.contains(org.hamcrest.Matchers.nullValue())))
        composition.publishedAt = null
        compositionRepository.saveAndFlush(composition)
        mockMvc.perform(post("/v1/seasons/$seasonId/events/$eventId/composition/validate").cookie(admin).with(csrf()))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.publishedAt").isEmpty)
            .andExpect(jsonPath("$.validatedAt").isNotEmpty)
        mockMvc.perform(get(path).cookie(member)).andExpect(status().isOk)
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'player')].candidates[0].publishedAssignment").value(true))
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'player')].candidates[0].chancePercent").value(37))
        mockMvc.perform(get("/v1/seasons/$seasonId/events/$eventId/composition").cookie(member))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.slots[0].chancePercent").value(37))
            .andExpect(jsonPath("$.slots[0].selectionChanceAt").value("2026-01-02T12:00:00Z"))
        slot.selectionChancePercent = null
        slot.selectionChanceAt = null
        slotRepository.saveAndFlush(slot)
        mockMvc.perform(get(path).cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'player')].candidates[0].chancePercent").value(org.hamcrest.Matchers.contains(org.hamcrest.Matchers.nullValue())))
        slot.seasonParticipantId = null
        slotRepository.saveAndFlush(slot)
        mockMvc.perform(get(path).cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'player')].candidates[0].publishedAssignment").value(false))
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'player')].candidates[0].chancePercent").value(org.hamcrest.Matchers.contains(org.hamcrest.Matchers.nullValue())))
    }

    @Test
    fun `legacy composition keeps missing photographs unavailable after availability changes`() {
        val admin = memberCookie("sub-avail-recorded-roles-admin")
        val member = signInOnly("sub-avail-recorded-roles-member")
        TestAuthSupport.joinSeedTroupe(mockMvc, member, seedTroupeId)
        val (seasonId, eventId) = createSeasonAndEvent(
            admin,
            """{"title":"Recorded roles","startsAt":"2031-04-01T19:00:00Z","roleSlots":{"player":1,"mc":1}}""",
        )
        setAvailabilityForMember(seasonId, eventId, admin, "available", listOf("player"))
        setAvailabilityForMember(seasonId, eventId, member, "available", listOf("player", "mc"))
        syncSeasonParticipants(seasonId)
        val assigneeId = participantIdForUser(seasonId, "sub-avail-recorded-roles-member")
        val adminId = participantIdForUser(seasonId, "sub-avail-recorded-roles-admin")
        val now = Instant.parse("2026-01-02T12:00:00Z")
        compositionRepository.save(EventCompositionEntity(eventId, now, now, now, now))
        slotRepository.save(EventCompositionSlotEntity(
            eventId = eventId, roleKey = "player", slotIndex = 0,
            seasonParticipantId = assigneeId, selectionChancePercent = 37, selectionChanceAt = now,
        ))
        val path = "/v1/seasons/$seasonId/events/$eventId/availability/summary?includeChances=true"
        fun candidates(role: String): List<com.fasterxml.jackson.databind.JsonNode> {
            val response = mockMvc.perform(get(path).cookie(admin)).andExpect(status().isOk).andReturn()
            return mapper.readTree(response.response.contentAsString)["roles"]
                .first { it["roleKey"].asText() == role }["candidates"].toList()
        }
        val otherRole = candidates("mc").single { it["participantId"].asText() == assigneeId.toString() }
        org.junit.jupiter.api.Assertions.assertFalse(otherRole["publishedAssignment"].asBoolean())
        org.junit.jupiter.api.Assertions.assertTrue(otherRole["chancePercent"].isNull)
        org.junit.jupiter.api.Assertions.assertTrue(otherRole["selectionChanceAt"].isNull)

        setAvailabilityForMember(seasonId, eventId, member, "available", listOf("mc"))
        val playerCandidates = candidates("player")
        val selected = playerCandidates.single { it["participantId"].asText() == assigneeId.toString() }
        val other = playerCandidates.single { it["participantId"].asText() == adminId.toString() }
        org.junit.jupiter.api.Assertions.assertTrue(selected["publishedAssignment"].asBoolean())
        org.junit.jupiter.api.Assertions.assertEquals(37, selected["chancePercent"].asInt())
        org.junit.jupiter.api.Assertions.assertEquals("2026-01-02T12:00:00Z", selected["selectionChanceAt"].asText())
        org.junit.jupiter.api.Assertions.assertTrue(other["chancePercent"].isNull)
        org.junit.jupiter.api.Assertions.assertFalse(other["publishedAssignment"].asBoolean())
        org.junit.jupiter.api.Assertions.assertFalse(selected["isCandidate"].asBoolean())
        org.junit.jupiter.api.Assertions.assertTrue(other["isCandidate"].asBoolean())

        val removed = seasonParticipantRepository.findById(assigneeId).orElseThrow()
        removed.status = ParticipantStatus.REMOVED
        seasonParticipantRepository.saveAndFlush(removed)
        val removedAssignee = candidates("player").single { it["participantId"].asText() == assigneeId.toString() }
        org.junit.jupiter.api.Assertions.assertTrue(removedAssignee["publishedAssignment"].asBoolean())
        org.junit.jupiter.api.Assertions.assertFalse(removedAssignee["isCandidate"].asBoolean())
        org.junit.jupiter.api.Assertions.assertEquals(37, removedAssignee["chancePercent"].asInt())
    }

    @Test
    fun `draft event blocks member availability write until opened`() {
        val admin = memberCookie("sub-avail-draft-admin")
        val member =
            TestAuthSupport.memberSessionCookieFromGoogleSignIn(
                mockMvc,
                googleIdTokenService,
                "sub-avail-draft-member",
                email = "sub-avail-draft-member@example.com",
                name = "Draft Member",
            )
        val (seasonId, eventId) = createSeasonAndDraftEvent(admin)

        mockMvc
            .perform(
                put("/v1/seasons/$seasonId/events/$eventId/availability/me")
                    .cookie(member)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","roleKeys":["player"]}""")
                    .with(csrf()),
            ).andExpect(status().isForbidden)

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events/$eventId/availability/summary").cookie(member))
            .andExpect(status().isForbidden)

        openEventAvailability(seasonId, eventId, admin)

        mockMvc
            .perform(
                put("/v1/seasons/$seasonId/events/$eventId/availability/me")
                    .cookie(member)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","roleKeys":["player"]}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
    }

    @Test
    fun `draft event allows organizer availability write before opened`() {
        val admin = memberCookie("sub-avail-draft-admin-write")
        val (seasonId, eventId) = createSeasonAndDraftEvent(admin)

        mockMvc
            .perform(
                put("/v1/seasons/$seasonId/events/$eventId/availability/me")
                    .cookie(admin)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","roleKeys":["player"]}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.status").value("available"))

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events/$eventId/availability/summary").cookie(admin))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.availabilityOpenedAt").doesNotExist())
    }

    @Test
    fun `self and proxy reject missing empty and blank roles without changing storage`() {
        val admin = memberCookie("sub-explicit-roles")
        val (seasonId, eventId) = createSeasonAndEvent(admin)
        val user = userRepository.findByGoogleSub("sub-explicit-roles")!!
        val participantId = createSeasonParticipant(seasonId, "Explicit roles proxy")
        val self = "/v1/seasons/$seasonId/events/$eventId/availability/me"
        val proxy = "/v1/seasons/$seasonId/events/$eventId/availability/participants/$participantId"
        val invalidRoles = listOf("", ",\"roleKeys\":[]", ",\"roleKeys\":[\"  \",\"\"]")
        for (path in listOf(self, proxy)) {
            for (roles in invalidRoles) {
                mockMvc.perform(put(path).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available"$roles,"comment":"rejected"}"""))
                    .andExpect(status().isBadRequest)
            }
        }
        org.junit.jupiter.api.Assertions.assertNull(availabilityRepository.findByEvent_IdAndUser_Id(eventId, user.id))
        org.junit.jupiter.api.Assertions.assertNull(availabilityRepository.findByEvent_IdAndSeasonParticipant_Id(eventId, participantId))
        for (path in listOf(self, proxy)) {
            mockMvc.perform(put(path).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("""{"status":"available","roleKeys":[" mc ","mc","dj"],"comment":"keep"}"""))
                .andExpect(status().isOk)
                .andExpect(jsonPath("$.roleKeys.length()").value(2))
            for (roles in invalidRoles) {
                mockMvc.perform(put(path).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available"$roles,"comment":"rejected"}"""))
                    .andExpect(status().isBadRequest)
            }
        }
        val rows = listOf(
            availabilityRepository.findByEvent_IdAndUser_Id(eventId, user.id)!!,
            availabilityRepository.findByEvent_IdAndSeasonParticipant_Id(eventId, participantId)!!,
        )
        rows.forEach {
            org.junit.jupiter.api.Assertions.assertEquals(listOf("mc", "dj"), it.roleKeys)
            org.junit.jupiter.api.Assertions.assertEquals("keep", it.comment)
        }
    }

    @Test
    fun `events without roles accept general availability for self and proxy`() {
        val admin = memberCookie("sub-roleless-write")
        val (seasonId, eventId) = createSeasonAndEvent(admin,
            """{"title":"Roleless", "startsAt":"2031-03-20T19:00:00Z", "templateType":"survey", "roleSlots":{}}""")
        val participantId = createSeasonParticipant(seasonId, "Roleless proxy")
        for (suffix in listOf("me", "participants/$participantId")) {
            mockMvc.perform(put("/v1/seasons/$seasonId/events/$eventId/availability/$suffix")
                .cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("""{"status":"available","roleKeys":[]}"""))
                .andExpect(status().isOk)
                .andExpect(jsonPath("$.roleKeys").isEmpty)
        }
    }

    @Test
    fun `spectacle without required roles rejects availability writes for self and proxy`() {
        val admin = memberCookie("sub-roleless-match")
        val (seasonId, eventId) = createSeasonAndEvent(admin,
            """{"title":"Match sans places", "startsAt":"2031-03-20T19:00:00Z", "templateType":"match", "roleSlots":{}}""")
        val participantId = createSeasonParticipant(seasonId, "Roleless match proxy")
        for (suffix in listOf("me", "participants/$participantId")) {
            for (status in listOf("available", "unavailable", "unknown")) {
                mockMvc.perform(put("/v1/seasons/$seasonId/events/$eventId/availability/$suffix")
                    .cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"$status","roleKeys":[]}"""))
                    .andExpect(status().isConflict)
            }
        }
    }

    private fun setAvailabilityForMember(
        seasonId: UUID,
        eventId: UUID,
        member: jakarta.servlet.http.Cookie,
        status: String,
        roleKeys: List<String>,
    ) {
        val roleKeysJson = roleKeys.joinToString(prefix = "[", postfix = "]") { "\"$it\"" }
        mockMvc
            .perform(
                put("/v1/seasons/$seasonId/events/$eventId/availability/me")
                    .cookie(member)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"$status","roleKeys":$roleKeysJson}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
    }
}
