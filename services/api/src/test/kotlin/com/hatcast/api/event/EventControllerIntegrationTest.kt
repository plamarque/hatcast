package com.hatcast.api.event

import com.hatcast.api.auth.GoogleIdTokenService
import com.hatcast.api.auth.IdpIdTokenVerifier
import com.hatcast.api.audit.AuditActionType
import com.hatcast.api.audit.AuditEventRepository
import com.hatcast.api.composition.EventCompositionEntity
import com.hatcast.api.composition.EventCompositionRepository
import com.hatcast.api.composition.EventCompositionSlotEntity
import com.hatcast.api.composition.EventCompositionSlotRepository
import com.hatcast.api.composition.SlotParticipationStatus
import com.hatcast.api.composition.hasAssignee
import com.hatcast.api.organizer.SeasonOrganizerEntity
import com.hatcast.api.organizer.SeasonOrganizerRepository
import com.hatcast.api.participant.SeasonParticipantEntity
import com.hatcast.api.participant.SeasonParticipantRepository
import com.hatcast.api.season.SeasonRepository
import com.hatcast.api.support.TestAuthSupport
import com.fasterxml.jackson.databind.ObjectMapper
import com.hatcast.api.role.GroupRoleCatalog
import com.hatcast.api.role.GroupRoleCatalogJsonConverter
import com.hatcast.api.troupe.TroupeBaselineRole
import com.hatcast.api.troupe.TroupeMembershipRepository
import com.hatcast.api.user.UserRepository
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.whenever
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.mock.mockito.MockBean
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put
import org.hamcrest.Matchers.nullValue
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.util.UUID

@org.springframework.test.context.event.RecordApplicationEvents
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class EventControllerIntegrationTest {
    @Autowired
    private lateinit var requests: com.hatcast.api.notification.NotificationRecipientResolver

    @Autowired
    private lateinit var published: org.springframework.test.context.event.ApplicationEvents

    @Test
    fun `workshop confirmations survive revalidation and refusals allow a targeted replacement`() {
        val admin = memberCookie("stage-confirm-admin")
        fun login(sub: String) = TestAuthSupport.memberSessionCookieFromGoogleSignIn(
            mockMvc, googleIdTokenService, sub, email = "$sub@example.com", name = sub,
        )
        val member = login("stage-confirm-member")
        val other = login("stage-confirm-other")
        val seasonId = createSeasonForEventsTests(admin)
        val collection = "/v1/seasons/$seasonId/events"
        val created = mockMvc.perform(post(collection).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Stage","eventNature":"STAGE","participationMode":"SELECTION","roleSlots":{"coach":1,"player":1},"roleCapacities":{"player":5},"schedule":{"startDate":"2032-01-03"}}"""))
            .andExpect(status().isOk).andReturn()
        val id = UUID.fromString(mapper.readTree(created.response.contentAsString)["id"].asText())
        val url = "$collection/$id"
        fun action(path: String) = mockMvc.perform(post("$url/$path").cookie(admin).with(csrf())).andExpect(status().isOk)
        action("actions/open-availability")
        fun volunteer(cookie: jakarta.servlet.http.Cookie, sub: String): UUID {
            mockMvc.perform(put("$url/availability/me").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("""{"status":"available","roleKeys":["player","coach"],"roleCatalogAware":true}""")).andExpect(status().isOk)
            return seasonParticipantRepository.findActiveForSeasonLinkedToUser(
                seasonId, com.hatcast.api.participant.ParticipantStatus.ACTIVE, userRepository.findByGoogleSub(sub)!!.id,
            ).single().id
        }
        val first = volunteer(member, "stage-confirm-member")
        val second = volunteer(other, "stage-confirm-other")
        fun assign(place: String, person: UUID) = mockMvc.perform(put("$url/composition/slots/$place").cookie(admin)
            .with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""{"participantId":"$person"}""")).andExpect(status().isOk)
        fun answer(cookie: jakarta.servlet.http.Cookie, place: String, person: UUID, answer: String) =
            mockMvc.perform(post("$url/composition/slots/$place/participation").cookie(cookie).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("""{"status":"$answer","expectedParticipantId":"$person"}"""))
        fun confirmations() = published.stream(com.hatcast.api.composition.CompositionConfirmationRequestedEvent::class.java)
            .filter { it.eventId == id }.map { it.assigneeParticipantIds }.toList()
        assign("player/3", first)
        assign("coach/0", first)
        action("composition/validate")
        action("composition/validate")
        assertEquals(listOf(listOf(first)), confirmations())
        assertEquals(null, requests.resolveWorkshopRequests(id, listOf(first)).single().pendingRoleKey)
        answer(other, "player/3", first, "confirmed").andExpect(status().isForbidden)
        answer(member, "coach/0", first, "confirmed").andExpect(status().isOk)
        action("composition/unlock")
        assertEquals(0, requests.resolveWorkshopRequests(id, listOf(first)).size)
        action("composition/validate")
        assertEquals(listOf(listOf(first)), published.stream(com.hatcast.api.composition.CompositionReconfirmationRequestedEvent::class.java)
            .filter { it.eventId == id }.map { it.assigneeParticipantIds }.toList())
        assertEquals("player", requests.resolveWorkshopRequests(id, listOf(first)).single().pendingRoleKey)
        assertEquals(SlotParticipationStatus.CONFIRMED, slotRepository.findByEventIdAndRoleKeyAndSlotIndex(id, "coach", 0)?.participationStatus)
        answer(member, "player/3", first, "declined").andExpect(status().isOk)
        assign("player/3", second)
        assertEquals(listOf(listOf(first), listOf(second)), confirmations())
        assertEquals(0, requests.resolveWorkshopRequests(id, listOf(first)).size)
        answer(admin, "player/3", first, "confirmed").andExpect(status().isConflict)
        answer(admin, "player/3", second, "confirmed").andExpect(status().isOk)
        assertEquals(0, requests.resolveWorkshopRequests(id, listOf(second)).size)
        val audit = auditEventRepository.findByEventIdOrderByOccurredAtDesc(id)
        assertEquals(first, audit.single { it.actionType == AuditActionType.PARTICIPATION_DECLINED }.subjectSeasonParticipantId)
        assertEquals(userRepository.findByGoogleSub("stage-confirm-admin")!!.id,
            audit.single { it.actionType == AuditActionType.PARTICIPATION_CONFIRMED && it.subjectSeasonParticipantId == second }.actorUserId)
        assertEquals(1L, published.stream(com.hatcast.api.notification.ProxyParticipationRecordedEvent::class.java)
            .filter { it.eventId == id }.count())
    }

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
    private lateinit var seasonParticipantService: com.hatcast.api.participant.SeasonParticipantService

    @Autowired
    private lateinit var compositionRepository: EventCompositionRepository

    @Autowired
    private lateinit var slotRepository: EventCompositionSlotRepository

    @Autowired
    private lateinit var auditEventRepository: AuditEventRepository

    @Autowired
    private lateinit var seasonOrganizerRepository: SeasonOrganizerRepository

    @Autowired
    private lateinit var jdbcTemplate: JdbcTemplate

    private val seedTroupeId: UUID = UUID.fromString("a0000001-0000-4000-8000-000000000001")
    private val seedSeasonId: UUID = UUID.fromString("b0000001-0000-4000-8000-000000000001")
    private val seedSeasonSlug = "les-improbots-2026-2027"

    private val mapper = ObjectMapper()

    private fun memberCookie(googleSub: String): jakarta.servlet.http.Cookie {
        val cookie =
            TestAuthSupport.memberSessionCookieFromGoogleSignIn(
            mockMvc,
            googleIdTokenService,
            googleSub,
            email = "$googleSub@example.com",
            name = "Event Test",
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

    private fun createSeasonForEventsTests(cookie: jakarta.servlet.http.Cookie): UUID {
        val createRes =
            mockMvc
                .perform(
                    post("/v1/troupes/$seedTroupeId/seasons")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                            """
                            {
                              "title": "Saison events tests"
                            }
                            """.trimIndent(),
                        ).with(csrf()),
                ).andExpect(status().isOk)
                .andReturn()
        val id = mapper.readTree(createRes.response.contentAsString).get("id").asText()
        return UUID.fromString(id)
    }

    @Test
    fun `season by slug and events crud list scopes`() {
        val cookie = memberCookie("sub-event-1")

        mockMvc
            .perform(
                get("/v1/troupes/$seedTroupeId/seasons/by-slug/$seedSeasonSlug").cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.id").value(seedSeasonId.toString()))
            .andExpect(jsonPath("$.slug").value(seedSeasonSlug))

        val seasonId = createSeasonForEventsTests(cookie)

        val future = Instant.parse("2030-06-15T18:00:00Z")
        val past = Instant.parse("2020-01-10T18:00:00Z")

        val createFuture =
            mockMvc
                .perform(
                    post("/v1/seasons/$seasonId/events")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                            """
                            {
                              "title": "Match futur",
                              "startsAt": "${future}",
                              "description": "Détail",
                              "location": "Salle A"
                            }
                            """.trimIndent(),
                        ).with(csrf()),
                ).andExpect(status().isOk)
                .andExpect(jsonPath("$.title").value("Match futur"))
                .andExpect(jsonPath("$.slug").value("match-futur"))
                .andExpect(jsonPath("$.archived").value(false))
                .andReturn()
        val eventFutureId =
            mapper.readTree(createFuture.response.contentAsString).get("id").asText()
        val eventFutureSlug =
            mapper.readTree(createFuture.response.contentAsString).get("slug").asText()

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events/by-slug/$eventFutureSlug").cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.id").value(eventFutureId))
            .andExpect(jsonPath("$.slug").value("match-futur"))

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {
                          "title": "Vieux spectacle",
                          "startsAt": "${past}"
                        }
                        """.trimIndent(),
                    ).with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events?page=0&size=10&scope=all").cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.totalElements").value(2))

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events?page=0&size=10&scope=upcoming").cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.totalElements").value(1))
            .andExpect(jsonPath("$.content[0].title").value("Match futur"))

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events?page=0&size=10&scope=past").cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.totalElements").value(1))
            .andExpect(jsonPath("$.content[0].title").value("Vieux spectacle"))

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventFutureId/actions/archive")
                    .cookie(cookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.archived").value(true))

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events?scope=upcoming").cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.totalElements").value(0))

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events?scope=past").cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.totalElements").value(1))
            .andExpect(jsonPath("$.content[0].title").value("Vieux spectacle"))
    }

    @Test
    fun `scope past excludes archived past events`() {
        val cookie = memberCookie("sub-event-past-archived")
        val seasonId = createSeasonForEventsTests(cookie)
        val past = Instant.parse("2020-01-10T18:00:00Z")

        val createPast =
            mockMvc
                .perform(
                    post("/v1/seasons/$seasonId/events")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                            """
                            {
                              "title": "Passé archivable",
                              "startsAt": "${past}"
                            }
                            """.trimIndent(),
                        ).with(csrf()),
                ).andExpect(status().isOk)
                .andReturn()
        val pastEventId = mapper.readTree(createPast.response.contentAsString).get("id").asText()

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events?scope=past").cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.totalElements").value(1))

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$pastEventId/actions/archive")
                    .cookie(cookie)
                    .with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events?scope=past").cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.totalElements").value(0))
    }

    @Test
    fun `unarchive restores event in upcoming scope and scope all keeps archived flag`() {
        val cookie = memberCookie("sub-event-unarchive")
        val seasonId = createSeasonForEventsTests(cookie)
        val future = Instant.parse("2030-06-01T19:00:00Z")

        val createFuture =
            mockMvc
                .perform(
                    post("/v1/seasons/$seasonId/events")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                            """
                            {
                              "title": "Spectacle réactivable",
                              "startsAt": "${future}"
                            }
                            """.trimIndent(),
                        ).with(csrf()),
                ).andExpect(status().isOk)
                .andReturn()
        val eventId = mapper.readTree(createFuture.response.contentAsString).get("id").asText()

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/actions/archive")
                    .cookie(cookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.archived").value(true))

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events?scope=all").cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.content[?(@.id == '$eventId')].archived").value(true))

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/actions/unarchive")
                    .cookie(cookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.archived").value(false))

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events?scope=upcoming").cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.totalElements").value(1))
            .andExpect(jsonPath("$.content[0].id").value(eventId))
    }

    @Test
    fun `scope past with participantId returns focus availability for that participant`() {
        val cookie = memberCookie("sub-event-past-participant")
        val seasonId = createSeasonForEventsTests(cookie)
        val past = Instant.parse("2020-02-15T18:00:00Z")
        val otherParticipantId = createSeasonParticipantForTests(seasonId, "Autre joueur")

        val createPast =
            mockMvc
                .perform(
                    post("/v1/seasons/$seasonId/events")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                            """
                            {
                              "title": "Spectacle passé filtré",
                              "startsAt": "${past}"
                            }
                            """.trimIndent(),
                        ).with(csrf()),
                ).andExpect(status().isOk)
                .andReturn()
        val pastEventId = mapper.readTree(createPast.response.contentAsString).get("id").asText()

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$pastEventId/actions/open-availability")
                    .cookie(cookie)
                    .with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(
                put("/v1/seasons/$seasonId/events/$pastEventId/availability/me")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"status":"available","roleKeys":["player"]}""")
                    .with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events?scope=past&participantId=$otherParticipantId")
                    .cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.content[0].myAvailabilityStatus").value("unknown"))
            .andExpect(jsonPath("$.content[0].participantFocus.availabilityStatus").value("unknown"))
            .andExpect(jsonPath("$.content[0].participantFocus.inTeam").value(false))
    }

    @Test
    fun `scope past returns participantFocus inTeam when composition is published`() {
        val cookie = memberCookie("sub-event-past-inteam")
        val seasonId = createSeasonForEventsTests(cookie)
        val past = Instant.parse("2019-08-01T18:00:00Z")
        val participantId = createSeasonParticipantForTests(seasonId, "Joueur passé")

        val createPast =
            mockMvc
                .perform(
                    post("/v1/seasons/$seasonId/events")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                            """
                            {
                              "title": "Passé avec équipe",
                              "startsAt": "${past}",
                              "roleSlots": { "player": 1 }
                            }
                            """.trimIndent(),
                        ).with(csrf()),
                ).andExpect(status().isOk)
                .andReturn()
        val pastEventId =
            UUID.fromString(mapper.readTree(createPast.response.contentAsString).get("id").asText())
        seedPublishedCompositionForTests(pastEventId, participantId)

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events?scope=past&participantId=$participantId")
                    .cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.content[0].participantFocus.inTeam").value(true))
            .andExpect(jsonPath("$.content[0].participantFocus.compositionRoleKey").value("player"))
    }

    private fun createSeasonParticipantForTests(seasonId: UUID, label: String): UUID {
        val season = seasonRepository.findById(seasonId).orElseThrow()
        return seasonParticipantRepository
            .save(
                SeasonParticipantEntity(
                    season = season,
                    displayName = label,
                ),
            ).id
    }

    private fun seedPublishedCompositionForTests(eventId: UUID, participantId: UUID) {
        val now = Instant.now()
        compositionRepository.save(
            EventCompositionEntity(
                eventId = eventId,
                validatedAt = null,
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
                seasonParticipantId = participantId,
                participationStatus = SlotParticipationStatus.CONFIRMED,
            ),
        )
    }

    @Test
    fun `patch clears optional fields with explicit null`() {
        val cookie = memberCookie("sub-event-3")
        val seasonId = createSeasonForEventsTests(cookie)
        val future = Instant.parse("2030-06-15T18:00:00Z")

        val createRes =
            mockMvc
                .perform(
                    post("/v1/seasons/$seasonId/events")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                            """
                            {
                              "title": "Avec détails",
                              "startsAt": "${future}",
                              "description": "Texte",
                              "location": "Salle B"
                            }
                            """.trimIndent(),
                        ).with(csrf()),
                ).andExpect(status().isOk)
                .andReturn()
        val eventId = mapper.readTree(createRes.response.contentAsString).get("id").asText()

        mockMvc
            .perform(
                patch("/v1/seasons/$seasonId/events/$eventId")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {
                          "description": null,
                          "location": null
                        }
                        """.trimIndent(),
                    ).with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.description").doesNotExist())
            .andExpect(jsonPath("$.location").doesNotExist())
    }

    @Test
    fun `custom event types match their nature and preserve historic references`() {
        val admin = memberCookie("type-nature-admin")
        val seasonId = createSeasonForEventsTests(admin)
        val catalog = "/v1/troupes/$seedTroupeId/event-types"
        val events = "/v1/seasons/$seasonId/events"
        val type = mockMvc.perform(post(catalog).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"label":"Atelier de recette","nature":"STAGE","roleSlots":{"coach":1,"player":14}}"""))
            .andExpect(status().isCreated).andReturn()
        val key = mapper.readTree(type.response.contentAsString).fields().asSequence()
            .first { it.value["label"].asText() == "Atelier de recette" }.key
        mockMvc.perform(patch("$catalog/$key").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"label":"Atelier de recette","nature":"TRAINING","roleSlots":{"coach":1,"player":14}}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.$key.roleSlots.player").value(14))
        mockMvc.perform(patch("$catalog/$key").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"label":"Atelier de recette","nature":"STAGE","roleSlots":{"coach":1,"player":14}}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.$key.roleSlots.coach").value(1))
        val base = """{"title":"Stage de recette","startsAt":"2030-06-15T18:00:00Z","templateType":"$key"}"""
        mockMvc.perform(post(events).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(base))
            .andExpect(status().isBadRequest)
        mockMvc.perform(post(events).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content(base.dropLast(1) + ""","eventNature":"STAGE","participationMode":"SELECTION"}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.roleSlots.player").value(14))
            .andExpect(jsonPath("$.roleCapacities.coach").value(1)).andExpect(jsonPath("$.roleCapacities.player").value(14))
        val stage = mockMvc.perform(post(events).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON)
            .content(base.dropLast(1) + ""","eventNature":"STAGE","participationMode":"AVAILABILITY"}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.templateType").value(key))
            .andExpect(jsonPath("$.eventNature").value("STAGE")).andExpect(jsonPath("$.drawAllowed").value(false))
            .andExpect(jsonPath("$.roleSlots.player").value(0)).andReturn()
        val eventId = mapper.readTree(stage.response.contentAsString)["id"].asText()
        mockMvc.perform(patch("$catalog/$key").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"label":"Atelier de recette","nature":"SHOW","roleSlots":{}}"""))
            .andExpect(status().isConflict)
        mockMvc.perform(patch("$events/$eventId").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"templateType":"cabaret","eventTypeCatalogAware":true}"""))
            .andExpect(status().isBadRequest)
        mockMvc.perform(get("$events/$eventId").cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.templateType").value(key)).andExpect(jsonPath("$.eventNature").value("STAGE"))
        // A legacy type may become generic without changing the historical event or its identity.
        mockMvc.perform(patch("$catalog/$key").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"label":"Atelier de recette","nature":"EVENT","roleSlots":{"coach":1,"player":14},"choiceCapacities":{"coach":1,"player":14}}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.$key.nature").value("EVENT"))
        mockMvc.perform(patch("$events/$eventId").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"templateType":"$key","eventTypeCatalogAware":true}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.templateType").value(key))
            .andExpect(jsonPath("$.eventNature").value("STAGE")).andExpect(jsonPath("$.participationMode").value("AVAILABILITY"))
        mockMvc.perform(post(events).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content(base.dropLast(1) + ""","eventNature":"EVENT","participationMode":"SELECTION"}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.eventNature").value("EVENT"))
            .andExpect(jsonPath("$.rolePoll").value(true)).andExpect(jsonPath("$.drawAllowed").value(false))
            .andExpect(jsonPath("$.roleCapacities.player").value(14))
        mockMvc.perform(patch("$events/$eventId").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"templateType":"custom","eventTypeCatalogAware":true}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.templateType").value("custom"))
        mockMvc.perform(post(catalog).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"label":"Annonce avec rôle","nature":"ANNOUNCEMENT","roleSlots":{"player":1}}"""))
            .andExpect(status().isBadRequest)
    }

    @Test
    fun `group event types retain identities and copy default needs only on creation`() {
        val admin = memberCookie("type-catalog-admin")
        val seasonId = createSeasonForEventsTests(admin)
        val catalog = "/v1/troupes/$seedTroupeId/event-types"
        val events = "/v1/seasons/$seasonId/events"
        val createdType = mockMvc.perform(post(catalog).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"label":"Hockey","roleSlots":{"player":6}}"""))
            .andExpect(status().isCreated).andReturn()
        val key = mapper.readTree(createdType.response.contentAsString).fields().asSequence()
            .first { it.value["label"].asText() == "Hockey" }.key
        val body = """{"title":"Activité hockey","startsAt":"2030-06-15T18:00:00Z","templateType":"$key"}"""
        val otherGroup = mockMvc.perform(post("/v1/troupes").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"name":"Groupe types ${UUID.randomUUID()}"}"""))
            .andExpect(status().isCreated).andReturn()
        val otherId = mapper.readTree(otherGroup.response.contentAsString)["id"].asText()
        val otherCatalog = "/v1/troupes/$otherId/event-types"
        mockMvc.perform(get(otherCatalog).cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.cabaret.label").value("Cabaret"))
            .andExpect(jsonPath("$.$key").doesNotExist())
        mockMvc.perform(patch("$otherCatalog/$key").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"label":"Autre","roleSlots":{}}"""))
            .andExpect(status().isBadRequest)
        val otherSeason = mockMvc.perform(post("/v1/troupes/$otherId/seasons").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"title":"Autre saison"}"""))
            .andExpect(status().isOk).andReturn()
        val otherSeasonId = mapper.readTree(otherSeason.response.contentAsString)["id"].asText()
        mockMvc.perform(post("/v1/seasons/$otherSeasonId/events").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isBadRequest)

        val created = mockMvc.perform(post(events).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isOk).andExpect(jsonPath("$.roleSlots.player").value(6)).andReturn()
        val id = mapper.readTree(created.response.contentAsString)["id"].asText()
        mockMvc.perform(patch("$catalog/$key").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"label":"Hockey sur glace","roleSlots":{"player":8}}"""))
            .andExpect(status().isOk)
        mockMvc.perform(get("$events/$id").cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.eventTypeCatalog.$key.label").value("Hockey sur glace"))
            .andExpect(jsonPath("$.roleSlots.player").value(6))
        mockMvc.perform(post(events).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isOk).andExpect(jsonPath("$.roleSlots.player").value(8))
        mockMvc.perform(post(events).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content(body.dropLast(1) + ""","roleSlots":{"player":3}}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.roleSlots.player").value(3))
        mockMvc.perform(post("$catalog/$key/archive").cookie(admin).with(csrf())).andExpect(status().isOk)
        mockMvc.perform(post(events).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isBadRequest)
        mockMvc.perform(patch("$events/$id").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"templateType":"cabaret"}""")).andExpect(status().isConflict)
        mockMvc.perform(patch("$events/$id").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"templateType":"cabaret","eventTypeCatalogAware":true}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.roleSlots.player").value(6))
        mockMvc.perform(patch("$events/$id").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"templateType":"$key","eventTypeCatalogAware":true}"""))
            .andExpect(status().isBadRequest)
    }

    @Test
    fun `draw default applies only to newly created shows and priority is group owned`() {
        val admin = memberCookie("draw-settings-admin")
        val group = mockMvc.perform(post("/v1/troupes").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"name":"Groupe tirage ${UUID.randomUUID()}"}"""))
            .andExpect(status().isCreated).andReturn()
        val groupId = mapper.readTree(group.response.contentAsString)["id"].asText()
        val settings = "/v1/troupes/$groupId/draw-settings"
        val season = mockMvc.perform(post("/v1/troupes/$groupId/seasons").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"title":"Saison tirage"}"""))
            .andExpect(status().isOk).andReturn()
        val seasonId = mapper.readTree(season.response.contentAsString)["id"].asText()
        val events = "/v1/seasons/$seasonId/events"
        fun create(title: String, allowed: Boolean): String {
            val result = mockMvc.perform(post(events).cookie(admin).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"title":"$title","startsAt":"2031-07-12T18:00:00Z","roleSlots":{"player":1,"mc":1}}"""))
                .andExpect(status().isOk).andExpect(jsonPath("$.drawAllowed").value(allowed)).andReturn()
            return mapper.readTree(result.response.contentAsString)["id"].asText()
        }
        mockMvc.perform(get(settings).cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.enabledByDefault").value(true)).andExpect(jsonPath("$.roles[0].key").value("referee"))
        val old = create("Spectacle historique", true)
        val legacySurvey = mockMvc.perform(post(events).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Sondage historique compatible","startsAt":"2031-07-12T18:00:00Z","templateType":"survey","roleSlots":{}}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.drawAllowed").value(false)).andReturn()
        val surveyId = mapper.readTree(legacySurvey.response.contentAsString)["id"].asText()
        assertEquals(false, jdbcTemplate.queryForObject("SELECT draw_enabled FROM events WHERE id = ?", Boolean::class.java, UUID.fromString(surveyId)))
        mockMvc.perform(put(settings).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"enabledByDefault":false,"rolePriority":["player","mc"]}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.enabledByDefault").value(false))
            .andExpect(jsonPath("$.roles[0].key").value("player"))
        val manual = create("Sélection manuelle", false)
        val root = "$events/$manual"
        mockMvc.perform(post("$root/composition/draw").cookie(admin).with(csrf())).andExpect(status().isConflict)
        mockMvc.perform(get("$root/draw-policy/effective").cookie(admin)).andExpect(status().isConflict)
        mockMvc.perform(get("$events/$old").cookie(admin)).andExpect(jsonPath("$.drawAllowed").value(true))
        mockMvc.perform(put(settings).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"rolePriority":["player"]}""")).andExpect(status().isBadRequest)
        mockMvc.perform(put(settings).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"enabledByDefault":true,"rolePriority":["unknown"]}""")).andExpect(status().isBadRequest)
        mockMvc.perform(put(settings).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"enabledByDefault":true,"rolePriority":["player","player"]}""")).andExpect(status().isBadRequest)
        mockMvc.perform(put(settings).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"enabledByDefault":true,"rolePriority":["player","mc"]}""")).andExpect(status().isOk)
        create("Nouveau spectacle", true)
        mockMvc.perform(get(root).cookie(admin)).andExpect(jsonPath("$.drawAllowed").value(false))
        val unauthorized = memberCookie("draw-settings-other-admin")
        mockMvc.perform(get(settings).cookie(unauthorized)).andExpect(status().isForbidden)
        mockMvc.perform(put(settings).cookie(unauthorized).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"enabledByDefault":false,"rolePriority":[]}""")).andExpect(status().isForbidden)
    }

    @Test
    fun `create event with cabaret type and role slots`() {
        val cookie = memberCookie("sub-event-4")
        val seasonId = createSeasonForEventsTests(cookie)
        val future = Instant.parse("2030-06-15T18:00:00Z")

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {
                          "title": "Soirée cab",
                          "startsAt": "${future}",
                          "templateType": "cabaret",
                          "roleSlots": {
                            "player": 5,
                            "mc": 1,
                            "dj": 1
                          }
                        }
                        """.trimIndent(),
                    ).with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.templateType").value("cabaret"))
            .andExpect(jsonPath("$.roleSlots.player").value(5))
            .andExpect(jsonPath("$.roleSlots.mc").value(1))
            .andExpect(jsonPath("$.roleSlots.dj").value(1))
            .andExpect(jsonPath("$.roleSlots.referee").value(0))
    }

    @Test
    fun `booking is limited to shows and existing non-show links are preserved but hidden`() {
        val admin = memberCookie("sub-event-booking-nature")
        val seasonId = createSeasonForEventsTests(admin)
        val base = "/v1/seasons/$seasonId/events"
        val link = "https://example.test/tickets"
        mockMvc.perform(post(base).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Spectacle avec billetterie","startsAt":"2030-06-15T18:00:00Z","bookingUrl":"$link"}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.bookingUrl").value(link))
        for (nature in listOf("ANNOUNCEMENT", "STAGE", "TRAINING")) {
            val body = """{"title":"Activité $nature","startsAt":"2030-06-16T18:00:00Z","eventNature":"$nature","participationMode":"AVAILABILITY"}"""
            mockMvc.perform(post(base).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(body.dropLast(1) + ""","bookingUrl":"$link"}"""))
                .andExpect(status().isBadRequest)
            val created = mockMvc.perform(post(base).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk).andReturn()
            val id = mapper.readTree(created.response.contentAsString).get("id").asText()
            val url = "$base/$id"
            mockMvc.perform(patch(url).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("""{"bookingUrl":"$link"}"""))
                .andExpect(status().isBadRequest)
            eventRepository.findById(UUID.fromString(id)).orElseThrow().also {
                it.bookingUrl = link
                eventRepository.save(it)
            }
            mockMvc.perform(get(url).cookie(admin)).andExpect(status().isOk)
                .andExpect(jsonPath("$.bookingUrl").value(nullValue()))
            mockMvc.perform(patch(url).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("""{"description":"Informations corrigées"}"""))
                .andExpect(status().isOk).andExpect(jsonPath("$.bookingUrl").value(nullValue()))
            assertEquals(link, eventRepository.findById(UUID.fromString(id)).orElseThrow().bookingUrl)
        }
    }

    @Test
    fun `create event rejects invalid format`() {
        val cookie = memberCookie("sub-event-5")
        val seasonId = createSeasonForEventsTests(cookie)
        val future = Instant.parse("2030-06-15T18:00:00Z")

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {
                          "title": "Bad type",
                          "startsAt": "${future}",
                          "templateType": "invalid"
                        }
                        """.trimIndent(),
                    ).with(csrf()),
            ).andExpect(status().isBadRequest)
    }

    @Test
    fun `create event rejects invalid role count`() {
        val cookie = memberCookie("sub-event-6")
        val seasonId = createSeasonForEventsTests(cookie)
        val future = Instant.parse("2030-06-15T18:00:00Z")

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {
                          "title": "Bad count",
                          "startsAt": "${future}",
                          "roleSlots": { "player": 101 }
                        }
                        """.trimIndent(),
                    ).with(csrf()),
            ).andExpect(status().isBadRequest)
    }

    @Test
    fun `seed season events expose templateType after migration`() {
        val cookie = memberCookie("sub-event-7")
        val seedMatchEventId = "c0000002-0000-4000-8000-000000000002"
        mockMvc
            .perform(
                get("/v1/seasons/$seedSeasonId/events?page=0&size=100&scope=all").cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.content[?(@.id == '$seedMatchEventId')].templateType").value("match"))
            .andExpect(jsonPath("$.content[?(@.id == '$seedMatchEventId')].roleSlots.player").value(5))
    }

    @Test
    fun `patch updates templateType and roleSlots`() {
        val cookie = memberCookie("sub-event-8")
        val seasonId = createSeasonForEventsTests(cookie)
        val future = Instant.parse("2030-06-15T18:00:00Z")

        val createRes =
            mockMvc
                .perform(
                    post("/v1/seasons/$seasonId/events")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                            """
                            {
                              "title": "Avant patch",
                              "startsAt": "${future}",
                              "templateType": "cabaret",
                              "roleSlots": { "player": 5, "mc": 1, "dj": 1 }
                            }
                            """.trimIndent(),
                        ).with(csrf()),
                ).andExpect(status().isOk)
                .andReturn()
        val eventId = mapper.readTree(createRes.response.contentAsString).get("id").asText()

        mockMvc
            .perform(
                patch("/v1/seasons/$seasonId/events/$eventId")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {
                          "templateType": "deplacement",
                          "roleSlots": { "player": 5, "mc": 0, "dj": 0, "volunteer": 0, "referee": 0, "assistant_referee": 0, "lighting": 0, "coach": 0, "stage_manager": 0 }
                        }
                        """.trimIndent(),
                    ).with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.templateType").value("deplacement"))
            .andExpect(jsonPath("$.roleSlots.player").value(5))
            .andExpect(jsonPath("$.roleSlots.mc").value(0))
            .andExpect(jsonPath("$.title").value("Avant patch"))
    }

    @Test
    fun `catalog isolation and activation boundary preserve existing archived offers`() {
        val googleSub = "catalog-boundary-${UUID.randomUUID()}"
        val cookie = memberCookie(googleSub)
        val group = mockMvc.perform(post("/v1/troupes").cookie(cookie).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"name":"Groupe catalogue ${UUID.randomUUID()}"}"""))
            .andExpect(status().isCreated).andReturn()
        val groupId = UUID.fromString(mapper.readTree(group.response.contentAsString).get("id").asText())
        val season = mockMvc.perform(post("/v1/troupes/$groupId/seasons").cookie(cookie).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"title":"Saison catalogue"}"""))
            .andExpect(status().isOk).andReturn()
        val seasonId = UUID.fromString(mapper.readTree(season.response.contentAsString).get("id").asText())
        val otherSeasonId = createSeasonForEventsTests(cookie)
        val url = "/v1/seasons/$seasonId/events"
        val created = mockMvc.perform(post(url).cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Offre existante","startsAt":"2030-06-15T18:00:00Z","roleSlots":{"player":2}}"""))
            .andExpect(status().isOk).andReturn()
        val eventId = mapper.readTree(created.response.contentAsString).get("id").asText()
        val defaults = GroupRoleCatalog.historicalDefaults()
        val player = defaults.resolve("player")!!
        val prepared = GroupRoleCatalog(defaults.definitions + ("player" to player.copy(archived = true)) +
            ("workshop" to player.copy(label = "Atelier")))
        jdbcTemplate.update("UPDATE troupes SET role_catalog = ? WHERE id = ?",
            GroupRoleCatalogJsonConverter().convertToDatabaseColumn(prepared), groupId)
        val newNeeds = """{"title":"Nouvelle offre","startsAt":"2030-06-16T18:00:00Z","roleSlots":{"workshop":1}}"""
        for (target in listOf(url, "/v1/seasons/$otherSeasonId/events")) {
            mockMvc.perform(post(target).cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(newNeeds))
                .andExpect(status().isBadRequest)
        }
        mockMvc.perform(post(url).cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content(newNeeds.replace("workshop", "player"))).andExpect(status().isBadRequest)
        mockMvc.perform(post("/v1/seasons/$otherSeasonId/events").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content(newNeeds.replace("workshop", "player"))).andExpect(status().isOk)
        val implicitNeeds = """{"title":"Besoins du type","startsAt":"2030-06-16T18:00:00Z","templateType":"cabaret"}"""
        mockMvc.perform(post(url).cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(implicitNeeds))
            .andExpect(status().isOk).andExpect(jsonPath("$.roleSlots.player").value(0))
        mockMvc.perform(post("/v1/seasons/$otherSeasonId/events").cookie(cookie).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content(implicitNeeds)).andExpect(status().isOk)
        val foreignAdmin = memberCookie("foreign-catalog-admin-${UUID.randomUUID()}")
        mockMvc.perform(post(url).cookie(foreignAdmin).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(implicitNeeds))
            .andExpect(status().isForbidden)
        mockMvc.perform(patch("$url/$eventId").cookie(foreignAdmin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"roleSlots":{"player":1}}""")).andExpect(status().isForbidden)
        mockMvc.perform(patch("$url/$eventId").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"roleSlots":{"workshop":1}}""")).andExpect(status().isBadRequest)
        mockMvc.perform(patch("$url/$eventId").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"roleSlots":{"player":3}}""")).andExpect(status().isBadRequest)
        mockMvc.perform(patch("$url/$eventId").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"roleSlots":{"player":2}}""")).andExpect(status().isOk)
            .andExpect(jsonPath("$.roleSlots.player").value(2))
        mockMvc.perform(get("$url/$eventId").cookie(cookie)).andExpect(status().isOk)
            .andExpect(jsonPath("$.roleSlots.player").value(2))
        mockMvc.perform(patch("$url/$eventId").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"roleSlots":{"player":1}}""")).andExpect(status().isOk)
            .andExpect(jsonPath("$.roleSlots.player").value(1))
        mockMvc.perform(post("$url/$eventId/actions/open-availability").cookie(cookie).with(csrf()))
            .andExpect(status().isOk)
        seasonParticipantService.ensureMembershipParticipants(seasonRepository.findById(seasonId).orElseThrow())
        val user = userRepository.findByGoogleSub(googleSub)!!
        val membership = membershipRepository.findByTroupe_IdAndUser_Id(groupId, user.id)!!
        val participant = seasonParticipantRepository.findBySeason_IdAndTroupeMembership_Id(seasonId, membership.id)!!
        mockMvc.perform(put("$url/$eventId/availability/me").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"status":"available","roleKeys":["workshop"]}""")).andExpect(status().isBadRequest)
        mockMvc.perform(put("$url/$eventId/availability/me").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"status":"available","roleKeys":["player"]}""")).andExpect(status().isOk)
        mockMvc.perform(put("$url/$eventId/composition/slots/workshop/0").cookie(cookie).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"participantId":"${participant.id}"}"""))
            .andExpect(status().isBadRequest)
        mockMvc.perform(put("$url/$eventId/composition/slots/player/0").cookie(cookie).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"participantId":"${participant.id}"}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.slots[0].participantId").value(participant.id.toString()))
        mockMvc.perform(patch("/v1/me/preferences").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"preferredRoleKeys":["workshop"]}""")).andExpect(status().isBadRequest)
        mockMvc.perform(put("/v1/troupes/$groupId/memberships/me/preferred-roles").cookie(cookie).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"preferredRoleKeys":["workshop"]}"""))
            .andExpect(status().isBadRequest)

        // Simulate an incomplete snapshot, never achievable through the current public API.
        // Existing references are readable, but new role references must be resolved in this group.
        val incomplete = GroupRoleCatalog(prepared.definitions - "player")
        jdbcTemplate.update("UPDATE troupes SET role_catalog = ? WHERE id = ?",
            GroupRoleCatalogJsonConverter().convertToDatabaseColumn(incomplete), groupId)
        mockMvc.perform(get("$url/$eventId").cookie(cookie)).andExpect(status().isOk)
            .andExpect(jsonPath("$.roleSlots.player").value(1))
        mockMvc.perform(post(url).cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content(newNeeds.replace("workshop", "mc"))).andExpect(status().isBadRequest)
        mockMvc.perform(patch("$url/$eventId").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"roleSlots":{"mc":1}}""")).andExpect(status().isBadRequest)
        mockMvc.perform(put("$url/$eventId/availability/me").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"status":"available","roleKeys":["player"]}""")).andExpect(status().isBadRequest)
        mockMvc.perform(put("$url/$eventId/availability/participants/${participant.id}").cookie(cookie).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"available","roleKeys":["player"]}"""))
            .andExpect(status().isBadRequest)
        mockMvc.perform(get("$url/$eventId/composition/candidates").cookie(cookie).param("roleKey", "player"))
            .andExpect(status().isBadRequest)
        mockMvc.perform(put("$url/$eventId/composition/slots/player/0").cookie(cookie).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"participantId":"${participant.id}"}"""))
            .andExpect(status().isBadRequest)
        mockMvc.perform(post("$url/$eventId/composition/draw").cookie(cookie).with(csrf()))
            .andExpect(status().isBadRequest)
        mockMvc.perform(patch("/v1/me/preferences").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"preferredRoleKeys":["player"]}""")).andExpect(status().isBadRequest)
        // Information and simple availability use no catalog roles, as before V110.
        for ((nature, mode) in listOf("ANNOUNCEMENT" to "INFORMATION", "TRAINING" to "AVAILABILITY")) {
            mockMvc.perform(post(url).cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("""{"title":"Sans rôles $mode","startsAt":"2030-06-16T18:00:00Z","eventNature":"$nature","participationMode":"$mode","roleSlots":{"obsolete":0}}"""))
                .andExpect(status().isOk).andExpect(jsonPath("$.roleSlots.player").value(0))
        }
    }

    @Test
    fun `event organizer may patch only format on their own event`() {
        val adminCookie = memberCookie("format-admin-${UUID.randomUUID()}")
        val seasonId = createSeasonForEventsTests(adminCookie)
        fun createEvent(title: String): String {
            val response = mockMvc.perform(
                post("/v1/seasons/$seasonId/events").cookie(adminCookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"title":"$title","startsAt":"2032-06-01T19:00:00Z","templateType":"cabaret"}""")
                    .with(csrf()),
            ).andExpect(status().isOk).andReturn()
            return mapper.readTree(response.response.contentAsString).get("id").asText()
        }
        val eventId = createEvent("Authorized event")
        val otherId = createEvent("Other event")
        val organizerSub = "format-organizer-${UUID.randomUUID()}"
        val organizerCookie = TestAuthSupport.memberSessionCookieFromGoogleSignIn(
            mockMvc, googleIdTokenService, organizerSub,
            email = "$organizerSub@example.com", name = "Organizer",
        )
        mockMvc.perform(
            post("/v1/seasons/$seasonId/events/$eventId/organizers").cookie(adminCookie)
                .contentType(MediaType.APPLICATION_JSON).content("""{"email":"$organizerSub@example.com"}""")
                .with(csrf()),
        ).andExpect(status().isOk)
        fun patchAs(cookie: jakarta.servlet.http.Cookie, id: String, body: String) =
            mockMvc.perform(patch("/v1/seasons/$seasonId/events/$id").cookie(cookie)
                .contentType(MediaType.APPLICATION_JSON).content(body).with(csrf()))
        val format = """{"templateType":"deplacement","roleSlots":{"player":5}}"""
        patchAs(organizerCookie, eventId, format).andExpect(status().isOk)
            .andExpect(jsonPath("$.templateType").value("deplacement"))
        patchAs(organizerCookie, otherId, format).andExpect(status().isForbidden)
        patchAs(organizerCookie, eventId, """{"title":"Forbidden"}""").andExpect(status().isForbidden)
        patchAs(organizerCookie, eventId, """{"templateType":"cabaret","category":null}""").andExpect(status().isForbidden)
        patchAs(organizerCookie, eventId, """{"templateType":"cabaret","title":"Forbidden"}""").andExpect(status().isForbidden)
        mockMvc.perform(get("/v1/seasons/$seasonId/events/$eventId").cookie(adminCookie))
            .andExpect(status().isOk).andExpect(jsonPath("$.title").value("Authorized event"))
            .andExpect(jsonPath("$.templateType").value("deplacement"))
        val memberCookie = TestAuthSupport.memberSessionCookieFromGoogleSignIn(
            mockMvc, googleIdTokenService, "format-member-${UUID.randomUUID()}",
        )
        patchAs(memberCookie, eventId, format).andExpect(status().isForbidden)
        patchAs(adminCookie, eventId, """{"title":"Admin edit","templateType":"cabaret"}""")
            .andExpect(status().isOk).andExpect(jsonPath("$.title").value("Admin edit"))
    }

    @Test
    fun `information draft archive is reversible and checks season rights and publication`() {
        val admin = memberCookie("draft-archive-admin")
        val seasonId = createSeasonForEventsTests(admin)
        val sub = "draft-archive-organizer"
        val organizer = TestAuthSupport.memberSessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, sub)
        val member = TestAuthSupport.memberSessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, "draft-archive-member")
        seasonOrganizerRepository.save(
            SeasonOrganizerEntity(
                season = seasonRepository.findById(seasonId).orElseThrow(),
                user = userRepository.findByGoogleSub(sub)!!,
                grantedBy = null,
            ),
        )
        val events = "/v1/seasons/$seasonId/events"
        val created = mockMvc.perform(
            post(events).cookie(organizer).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("""{"title":"Annonce","description":"Rendez-vous","eventNature":"EVENT","participationMode":"INFORMATION","schedule":{"startDate":"2032-01-03"}}"""),
        ).andExpect(status().isOk).andReturn()
        val id = mapper.readTree(created.response.contentAsString)["id"].asText()
        val actions = "$events/$id/actions"
        fun change(cookie: jakarta.servlet.http.Cookie, action: String) =
            mockMvc.perform(post("$actions/$action?informationDraft=true").cookie(cookie).with(csrf()))

        change(member, "archive").andExpect(status().isForbidden)
        mockMvc.perform(post("$actions/archive").cookie(organizer).with(csrf())).andExpect(status().isForbidden)
        change(organizer, "archive").andExpect(status().isOk).andExpect(jsonPath("$.archived").value(true))
        mockMvc.perform(get("$events?scope=upcoming").cookie(organizer)).andExpect(jsonPath("$.content.length()").value(0))
        mockMvc.perform(get("/v1/seasons/$seasonId").cookie(admin)).andExpect(jsonPath("$.eventCount").value(0))
        change(member, "unarchive").andExpect(status().isForbidden)
        change(organizer, "unarchive").andExpect(status().isOk)
            .andExpect(jsonPath("$.archived").value(false))
            .andExpect(jsonPath("$.description").value("Rendez-vous"))
            .andExpect(jsonPath("$.availabilityOpenedAt").doesNotExist())
        mockMvc.perform(get("$events?scope=upcoming").cookie(organizer)).andExpect(jsonPath("$.content[0].id").value(id))
        mockMvc.perform(get("/v1/seasons/$seasonId").cookie(admin)).andExpect(jsonPath("$.eventCount").value(1))

        mockMvc.perform(post("$actions/open-availability").cookie(organizer).with(csrf())).andExpect(status().isOk)
        change(organizer, "archive").andExpect(status().isConflict)
        change(admin, "archive").andExpect(status().isConflict)
        mockMvc.perform(get("$events/$id").cookie(admin)).andExpect(jsonPath("$.archived").value(false))
    }

    @Test
    fun `season organizer can create dated drafts and edit all events only in their season`() {
        val admin = memberCookie("schedule-admin")
        val ownSeason = createSeasonForEventsTests(admin)
        val otherSeason = createSeasonForEventsTests(admin)
        val sub = "schedule-organizer"
        val organizer = TestAuthSupport.memberSessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, sub)
        val user = userRepository.findByGoogleSub(sub) ?: error("Missing test user")
        seasonOrganizerRepository.save(
            SeasonOrganizerEntity(
                season = seasonRepository.findById(ownSeason).orElseThrow(),
                user = user,
                grantedBy = null,
            ),
        )

        fun create(cookie: jakarta.servlet.http.Cookie, season: UUID, body: String) =
            mockMvc.perform(post("/v1/seasons/$season/events").cookie(cookie)
                .contentType(MediaType.APPLICATION_JSON).content(body).with(csrf()))
        fun patchAsOrganizer(url: String, body: String) =
            mockMvc.perform(patch(url).cookie(organizer)
                .contentType(MediaType.APPLICATION_JSON).content(body).with(csrf()))
        fun id(response: org.springframework.test.web.servlet.ResultActions) =
            mapper.readTree(response.andExpect(status().isOk).andReturn().response.contentAsString)["id"].asText()

        val dateOnly = """{"title":"Week-end","schedule":{"startDate":"2032-06-01"}}"""
        val draft = create(organizer, ownSeason, dateOnly)
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.startsAt").value("2032-05-31T22:00:00Z"))
            .andExpect(jsonPath("$.schedule.endDate").value("2032-06-01"))
            .andExpect(jsonPath("$.schedule.startTime").value(nullValue()))
            .andExpect(jsonPath("$.availabilityOpenedAt").value(nullValue()))
            .andExpect(jsonPath("$.publicListing").value(nullValue()))
        val draftId = id(draft)
        create(organizer, otherSeason, dateOnly).andExpect(status().isForbidden)
        create(organizer, ownSeason, dateOnly.replace("Week-end", "舞台"))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.slug").value("evenement"))

        val legacy = """{"title":"Créé par l’admin","startsAt":"2032-05-31T22:00:00Z"}"""
        val adminId = id(create(admin, ownSeason, legacy).andExpect(jsonPath("$.schedule").value(nullValue())))
        val outsideId = id(create(admin, otherSeason, legacy))
        val url = "/v1/seasons/$ownSeason/events/$adminId"
        val calendar = """{"startDate":"2032-06-01","startTime":"00:00","endDate":"2032-06-03","endTime":"18:00"}"""
        patchAsOrganizer(url, """{"title":"Modifié","schedule":$calendar}""")
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.title").value("Modifié"))
            .andExpect(jsonPath("$.schedule.startTime").value("00:00:00"))
            .andExpect(jsonPath("$.schedule.endDate").value("2032-06-03"))
        patchAsOrganizer(url, """{"title":"Ancienne PWA","startsAt":"2032-05-31T22:00:00Z"}""")
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.schedule.endDate").value("2032-06-03"))
        patchAsOrganizer(url, """{"title":"À rejeter","startsAt":"2032-06-04T22:00:00Z"}""")
            .andExpect(status().isConflict)
        patchAsOrganizer("/v1/seasons/$otherSeason/events/$outsideId", """{"title":"Interdit","schedule":$calendar}""")
            .andExpect(status().isForbidden)
        patchAsOrganizer("/v1/seasons/$otherSeason/events/$adminId", """{"schedule":$calendar}""")
            .andExpect(status().isNotFound)
        mockMvc.perform(post("$url/actions/archive").cookie(organizer).with(csrf()))
            .andExpect(status().isForbidden)
        mockMvc.perform(get(url).cookie(admin))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.title").value("Ancienne PWA"))
            .andExpect(jsonPath("$.schedule.startTime").value("00:00:00"))
            .andExpect(jsonPath("$.schedule.endDate").value("2032-06-03"))

        // Check the SQL civil values independently of Hibernate's round trip.
        jdbcTemplate.queryForObject(
            "SELECT schedule_start_date, schedule_start_time, schedule_end_time FROM events WHERE id = ?",
            { row, _ ->
                assertEquals(LocalDate.parse("2032-06-01"), row.getObject(1, LocalDate::class.java))
                assertEquals(LocalTime.MIDNIGHT, row.getObject(2, LocalTime::class.java))
                assertEquals(LocalTime.of(18, 0), row.getObject(3, LocalTime::class.java))
            },
            UUID.fromString(adminId),
        )

        val records = auditEventRepository.findAll()
        assertEquals(true, records.any {
            it.eventId.toString() == draftId && it.actionType == AuditActionType.EVENT_CREATED &&
                it.actorUserId == user.id
        })
        assertEquals(true, records.any {
            it.eventId.toString() == adminId && it.actionType == AuditActionType.EVENT_UPDATED &&
                it.actorUserId == user.id && it.afterJson?.get("scheduleEndDate") == "2032-06-03"
        })
    }

    @Test
    fun `schedule rejects invalid limits and Paris clock gaps`() {
        val cookie = memberCookie("schedule-validation")
        val season = createSeasonForEventsTests(cookie)
        val invalid = listOf(
            """{"startDate":"2030-06-12","endDate":"2030-06-11"}""",
            """{"startDate":"2030-06-12","startTime":"21:00","endTime":"20:00"}""",
            """{"startDate":"2030-03-31","startTime":"02:30"}""",
            """{"startDate":"2030-06-31"}""",
            """{"startDate":"0000-01-01"}""",
            """{"startTime":"20:00"}""",
        ).map { """{"title":"Valide","schedule":$it}""" } + listOf(
            """{"title":" ","schedule":{"startDate":"2030-06-01"}}""",
            """{"title":"${"a".repeat(256)}","schedule":{"startDate":"2030-06-01"}}""",
            """{"title":"Valide"}""",
        )
        invalid.forEach { body ->
            mockMvc.perform(post("/v1/seasons/$season/events").cookie(cookie)
                .contentType(MediaType.APPLICATION_JSON).content(body).with(csrf()))
                .andExpect(status().isBadRequest)
        }
    }

    @Test
    fun `create event with explicit slug and collision suffix`() {
        val cookie = memberCookie("sub-event-slug-1")
        val seasonId = createSeasonForEventsTests(cookie)
        val future = Instant.parse("2030-06-15T18:00:00Z")

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {
                          "title": "Premier cabaret",
                          "startsAt": "${future}"
                        }
                        """.trimIndent(),
                    ).with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.slug").value("premier-cabaret"))

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {
                          "title": "Premier cabaret",
                          "startsAt": "${future}"
                        }
                        """.trimIndent(),
                    ).with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.slug").value("premier-cabaret-2"))
    }

    @Test
    fun `patch slug updates url identifier`() {
        val cookie = memberCookie("sub-event-slug-2")
        val seasonId = createSeasonForEventsTests(cookie)
        val future = Instant.parse("2030-06-15T18:00:00Z")

        val createRes =
            mockMvc
                .perform(
                    post("/v1/seasons/$seasonId/events")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                            """
                            {
                              "title": "Renommable",
                              "startsAt": "${future}"
                            }
                            """.trimIndent(),
                        ).with(csrf()),
                ).andExpect(status().isOk)
                .andReturn()
        val eventId = mapper.readTree(createRes.response.contentAsString).get("id").asText()

        mockMvc
            .perform(
                patch("/v1/seasons/$seasonId/events/$eventId")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{ "slug": "nouveau-slug" }""".trimIndent())
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.slug").value("nouveau-slug"))
            .andExpect(jsonPath("$.title").value("Renommable"))

        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events/by-slug/nouveau-slug").cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.id").value(eventId))
    }

    @Test
    fun `seed season events have unique slugs after migration`() {
        val cookie = memberCookie("sub-event-slug-3")
        mockMvc
            .perform(
                get("/v1/seasons/$seedSeasonId/events?page=0&size=100&scope=all").cookie(cookie),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.content[?(@.id == 'c0000002-0000-4000-8000-000000000002')].slug").value("match-vs-bruxelles"))
    }

    @Test
    fun `by-slug returns 404 for unknown slug`() {
        val cookie = memberCookie("sub-event-slug-4")
        mockMvc
            .perform(
                get("/v1/seasons/$seedSeasonId/events/by-slug/inconnu-xyz").cookie(cookie),
            ).andExpect(status().isNotFound)
    }

    @Test
    fun `invalid scope returns 400`() {
        val cookie = memberCookie("sub-event-2")
        val seasonId = createSeasonForEventsTests(cookie)
        mockMvc
            .perform(
                get("/v1/seasons/$seasonId/events?scope=wrong").cookie(cookie),
            ).andExpect(status().isBadRequest)
    }

    @Test
    fun `category create get patch clear and reject multi`() {
        val cookie = memberCookie("sub-event-category-1")
        val seasonId = createSeasonForEventsTests(cookie)
        val future = Instant.parse("2030-07-01T20:00:00Z")

        mockMvc
            .perform(
                post("/v1/troupes/$seedTroupeId/categories")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{ "label": "Apérock", "slug": "aperock-event-it" }""")
                    .with(csrf()),
            ).andExpect(status().isCreated)
            .andExpect(jsonPath("$.slug").value("aperock-event-it"))
            .andExpect(jsonPath("$.label").value("Apérock"))

        val createRes =
            mockMvc
                .perform(
                    post("/v1/seasons/$seasonId/events")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                            """
                            {
                              "title": "Apérock extérieur",
                              "startsAt": "$future",
                              "category": "aperock-event-it"
                            }
                            """.trimIndent(),
                        ).with(csrf()),
                ).andExpect(status().isOk)
                .andExpect(jsonPath("$.category").value("aperock-event-it"))
                .andReturn()
        val eventId = mapper.readTree(createRes.response.contentAsString).get("id").asText()

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events/$eventId").cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.category").value("aperock-event-it"))

        mockMvc
            .perform(
                patch("/v1/seasons/$seasonId/events/$eventId")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{ "category": null }""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.category").value(nullValue()))

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {
                          "title": "Sans glossaire",
                          "startsAt": "${future.plusSeconds(3600)}",
                          "category": "fantome"
                        }
                        """.trimIndent(),
                    ).with(csrf()),
            ).andExpect(status().isBadRequest)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {
                          "title": "Multi tag",
                          "startsAt": "$future",
                          "category": ["deplacements"]
                        }
                        """.trimIndent(),
                    ).with(csrf()),
            ).andExpect(status().isBadRequest)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {
                          "title": "Virgule tag",
                          "startsAt": "${future.plusSeconds(7200)}",
                          "category": "deplacements,aperock-event-it"
                        }
                        """.trimIndent(),
                    ).with(csrf()),
            ).andExpect(status().isBadRequest)
    }

    @Autowired
    private lateinit var eventRepository: EventRepository

    @Test
    fun `informational weekend publishes without opening availability and remains upcoming on day two`() {
        val admin = memberCookie("sub-info-admin")
        val member = TestAuthSupport.memberSessionCookieFromGoogleSignIn(
            mockMvc, googleIdTokenService, "sub-info-member",
            email = "sub-info-member@example.com", name = "Information Member",
        )
        val seasonId = createSeasonForEventsTests(admin)
        seasonParticipantService.ensureMembershipParticipants(seasonRepository.findById(seasonId).orElseThrow())
        val today = LocalDate.now(EventService.AGENDA_ZONE)
        val result = mockMvc.perform(
            post("/v1/seasons/$seasonId/events").cookie(admin).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"title":"Week-end associatif","eventNature":"ANNOUNCEMENT","participationMode":"INFORMATION","schedule":{"startDate":"${today.minusDays(1)}","endDate":"$today"}}"""),
        ).andExpect(status().isOk)
            .andExpect(jsonPath("$.participationMode").value("INFORMATION"))
            .andExpect(jsonPath("$.drawAllowed").value(false))
            .andExpect(jsonPath("$.availabilityOpenedAt").value(nullValue()))
            .andReturn()
        val eventId = mapper.readTree(result.response.contentAsString).get("id").asText()
        val url = "/v1/seasons/$seasonId/events/$eventId"
        mockMvc.perform(get("/v1/seasons/$seasonId/events?scope=upcoming").cookie(member))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.content[?(@.id == '$eventId')]").isEmpty)
        mockMvc.perform(post("$url/actions/open-availability").cookie(member).with(csrf()))
            .andExpect(status().isForbidden)
        mockMvc.perform(post("$url/actions/open-availability").cookie(admin).with(csrf()))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.publicListing").value(nullValue()))
        mockMvc.perform(get("/v1/seasons/$seasonId/events?scope=upcoming").cookie(member))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.content[?(@.id == '$eventId')].id").value(eventId))
        mockMvc.perform(get("/v1/seasons/$seasonId/events?scope=past").cookie(member))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.content[?(@.id == '$eventId')]").isEmpty)
        mockMvc.perform(get("/v1/me/agenda?seasonId=$seasonId").cookie(member))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.content[?(@.eventId == '$eventId')].participationMode").value("INFORMATION"))
            .andExpect(jsonPath("$.content[?(@.eventId == '$eventId')].endDate").value(today.toString()))
        for (nature in listOf("STAGE", "TRAINING")) {
            val futureInfo = mockMvc.perform(
                post("/v1/seasons/$seasonId/events").cookie(admin).with(csrf())
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"title":"Activité $nature","eventNature":"$nature","participationMode":"INFORMATION","schedule":{"startDate":"${today.plusDays(1)}"}}"""),
            ).andExpect(status().isOk).andReturn()
            val futureInfoId = mapper.readTree(futureInfo.response.contentAsString).get("id").asText()
            val futureUrl = "/v1/seasons/$seasonId/events/$futureInfoId"
            mockMvc.perform(post("$futureUrl/actions/open-availability").cookie(admin).with(csrf()))
                .andExpect(status().isOk)
            mockMvc.perform(post("$futureUrl/composition/draw").cookie(admin).with(csrf()))
                .andExpect(status().isConflict)
            mockMvc.perform(get("$futureUrl/composition/pool-preview?roleKey=player").cookie(admin))
                .andExpect(status().isConflict)
            mockMvc.perform(get("/v1/me/inbox").cookie(member))
                .andExpect(status().isOk)
                .andExpect(jsonPath("$.actions[?(@.eventId == '$futureInfoId')]").isEmpty)
        }
        mockMvc.perform(put("$url/availability/me").cookie(member).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"available"}"""))
            .andExpect(status().isConflict)
        mockMvc.perform(put("$url/public-listing").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Week-end","description":"","location":"","startsAt":"2030-01-01T14:00:00Z"}"""))
            .andExpect(status().isBadRequest)
        mockMvc.perform(put("$url/public-listing").cookie(member).with(csrf())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Week-end","description":"Une annonce","location":"Salle","startsAt":"2030-01-01T14:00:00Z"}"""))
            .andExpect(status().isForbidden)
        mockMvc.perform(put("$url/public-listing").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Week-end","description":"Une annonce","location":"Salle","startsAt":"2030-01-01T14:00:00Z"}"""))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.publicListing.title").value("Week-end"))
        val proxyId = createSeasonParticipantForTests(seasonId, "Autre membre")
        mockMvc.perform(put("$url/availability/participants/$proxyId").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"unavailable"}"""))
            .andExpect(status().isConflict)
        val event = eventRepository.findById(UUID.fromString(eventId)).orElseThrow()
        assertEquals(true, event.isPublished())
        assertEquals(false, event.isAvailabilityOpen())
        val rangeStart = today.minusDays(2).atStartOfDay(EventService.AGENDA_ZONE).toInstant()
        val rangeEnd = today.plusDays(2).atStartOfDay(EventService.AGENDA_ZONE).toInstant()
        assertEquals(false, eventRepository.findPublishedEventsCollectingAvailability(rangeStart, rangeEnd).any { it.id == event.id })
    }

    @Test
    fun `simple availability uses one response per person without selection or survey format`() {
        val admin = memberCookie("sub-simple-admin")
        val member = TestAuthSupport.memberSessionCookieFromGoogleSignIn(
            mockMvc, googleIdTokenService, "sub-simple-member",
            email = "sub-simple-member@example.com", name = "Simple Member",
        )
        val seasonId = createSeasonForEventsTests(admin)
        seasonParticipantService.ensureMembershipParticipants(seasonRepository.findById(seasonId).orElseThrow())
        val proxyId = createSeasonParticipantForTests(seasonId, "Proxy simple")
        val unknownId = createSeasonParticipantForTests(seasonId, "Sans réponse")
        val day = LocalDate.now(EventService.AGENDA_ZONE).plusDays(1)
        val collection = "/v1/seasons/$seasonId/events"
        mockMvc.perform(post(collection).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Rôles interdits","eventNature":"TRAINING","participationMode":"AVAILABILITY","roleSlots":{"player":1},"schedule":{"startDate":"$day"}}"""))
            .andExpect(status().isBadRequest)
        mockMvc.perform(post(collection).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Format interdit","eventNature":"TRAINING","participationMode":"AVAILABILITY","templateType":"survey","schedule":{"startDate":"$day"}}"""))
            .andExpect(status().isBadRequest)
        val create = mockMvc.perform(post(collection).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Entraînement ouvert","eventNature":"TRAINING","participationMode":"AVAILABILITY","schedule":{"startDate":"$day"}}"""))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.participationMode").value("AVAILABILITY"))
            .andExpect(jsonPath("$.drawAllowed").value(false))
            .andReturn()
        val id = mapper.readTree(create.response.contentAsString).get("id").asText()
        val stored = eventRepository.findById(UUID.fromString(id)).orElseThrow()
        assertEquals(false, stored.templateType == "survey")
        assertEquals(true, stored.roleSlots.values.all { it == 0 })
        val url = "$collection/$id"
        mockMvc.perform(put("$url/availability/me").cookie(member).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"available"}"""))
            .andExpect(status().isForbidden)
        mockMvc.perform(post("$url/actions/open-availability").cookie(admin).with(csrf()))
            .andExpect(status().isOk)
        mockMvc.perform(put("$url/availability/me").cookie(member).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"available"}"""))
            .andExpect(status().isOk)
        mockMvc.perform(put("$url/availability/participants/$proxyId").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"unavailable"}"""))
            .andExpect(status().isOk)
        mockMvc.perform(put("$url/availability/participants/$proxyId").cookie(member).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"available"}"""))
            .andExpect(status().isForbidden)
        mockMvc.perform(get("$url/availability/summary").cookie(admin))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.participants[?(@.participantId == '$proxyId')].status").value("unavailable"))
            .andExpect(jsonPath("$.participants[?(@.participantId == '$unknownId')].status").value("unknown"))
        mockMvc.perform(get(url).cookie(member))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.myAvailabilityStatus").value("available"))
            .andExpect(jsonPath("$.availabilityCounts.available").value(1))
            .andExpect(jsonPath("$.availabilityCounts.unavailable").value(1))
            .andExpect(jsonPath("$.teamStatusBadge").value(nullValue()))
        mockMvc.perform(get("/v1/me/agenda?seasonId=$seasonId").cookie(member))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.content[?(@.eventId == '$id')].availabilityCounts.available").value(1))
        mockMvc.perform(post("$url/composition/draw").cookie(admin).with(csrf()))
            .andExpect(status().isConflict)
        mockMvc.perform(put("$url/availability/me").cookie(member).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"unknown"}"""))
            .andExpect(status().isOk)
        mockMvc.perform(get(url).cookie(member))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.availabilityCounts.available").value(0))
        val memberUser = userRepository.findByGoogleSub("sub-simple-member")!!
        val linked = seasonParticipantRepository.findActiveForSeasonLinkedToUser(
            seasonId, com.hatcast.api.participant.ParticipantStatus.ACTIVE, memberUser.id,
        ).single()
        mockMvc.perform(delete("$url/participants/roster/season/${linked.id}").cookie(admin).with(csrf()))
            .andExpect(status().isNoContent)
        mockMvc.perform(put("$url/availability/me").cookie(member).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"available"}"""))
            .andExpect(status().isForbidden)
        mockMvc.perform(put("$url/availability/participants/${linked.id}").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"available"}"""))
            .andExpect(status().isNotFound)

    }

    @Test
    fun `stage role wishes count a participant once and reject selection`() {
        val admin = memberCookie("stage-wishes-admin")
        val member = TestAuthSupport.memberSessionCookieFromGoogleSignIn(
            mockMvc, googleIdTokenService, "stage-wishes-member",
            email = "stage-wishes-member@example.com", name = "Stage Member",
        )
        val seasonId = createSeasonForEventsTests(admin)
        seasonParticipantService.ensureMembershipParticipants(seasonRepository.findById(seasonId).orElseThrow())
        val rolesUrl = "/v1/troupes/$seedTroupeId/roles"
        fun createChoice(label: String): String {
            mockMvc.perform(post("/v1/troupes/$seedTroupeId/event-types").cookie(admin).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("""{"label":"$label","nature":"STAGE","roleSlots":{},"newChoices":[{"label":"$label"}]}"""))
                .andExpect(status().isCreated)
            val response = mockMvc.perform(get(rolesUrl).cookie(admin)).andExpect(status().isOk).andReturn()
            return mapper.readTree(response.response.contentAsString).fields().asSequence().first { it.value["label"].asText() == label }.key
        }
        val first = createChoice("Groupe 18 h 20")
        val second = createChoice("Groupe 20 h 30")
        val proxyId = createSeasonParticipantForTests(seasonId, "Stage proxy")
        val day = LocalDate.now(EventService.AGENDA_ZONE).plusDays(1)
        val collection = "/v1/seasons/$seasonId/events"
        mockMvc.perform(post(collection).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Clé étrangère","eventNature":"STAGE","participationMode":"SELECTION","roleSlots":{"role_0000000010_ffffffffffffffffffffffffffffffff":1},"schedule":{"startDate":"$day"}}"""))
            .andExpect(status().isBadRequest)
        val created = mockMvc.perform(post(collection).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Atelier à deux créneaux","eventNature":"STAGE","participationMode":"SELECTION","roleSlots":{"$first":14,"$second":14,"volunteer":14},"roleCapacities":{"$first":14},"schedule":{"startDate":"$day"}}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.drawAllowed").value(false))
            .andExpect(jsonPath("$.roleCapacities.$first").value(14)).andReturn()
        val id = mapper.readTree(created.response.contentAsString)["id"].asText()
        val url = "$collection/$id"
        mockMvc.perform(post("$url/actions/open-availability").cookie(admin).with(csrf())).andExpect(status().isOk)
        mockMvc.perform(put("$url/availability/me").cookie(member).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"available","roleKeys":["$first","$second"],"roleCatalogAware":true}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.roleKeys.length()").value(2))
            .andExpect(jsonPath("$.availabilityCounts.available").value(1))
        mockMvc.perform(put("$url/availability/participants/$proxyId").cookie(member).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"available","roleKeys":["$first","$second"],"roleCatalogAware":true}"""))
            .andExpect(status().isForbidden)
        mockMvc.perform(put("$url/availability/participants/$proxyId").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"available","roleKeys":["$first","$second"],"roleCatalogAware":true}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.roleKeys.length()").value(2))
            .andExpect(jsonPath("$.availabilityCounts.available").value(2))
        mockMvc.perform(put("$url/availability/participants/$proxyId").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"unavailable","roleCatalogAware":true}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.availabilityCounts.unavailable").value(1))
        mockMvc.perform(get("$url/availability/summary").cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.roles[?(@.roleKey == '$first')].candidates.length()").value(1))
            .andExpect(jsonPath("$.roles[?(@.roleKey == '$second')].candidates.length()").value(1))
            .andExpect(jsonPath("$.roles[?(@.roleKey == 'volunteer')].candidates.length()").value(0))
            .andExpect(jsonPath("$.roles[?(@.roleKey == '$first')].capacity").value(14))
        mockMvc.perform(patch(url).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"roleSlots":{"$first":0,"$second":14,"volunteer":14}}"""))
            .andExpect(status().isConflict)
        mockMvc.perform(delete("$url/composition/slots/$first/0").cookie(admin).with(csrf()))
            .andExpect(status().isConflict)
        mockMvc.perform(patch(url).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"roleCapacities":{"$second":8}}"""))
            .andExpect(status().isOk)
        mockMvc.perform(get(url).cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.roleCapacities.$first").doesNotExist())
            .andExpect(jsonPath("$.roleCapacities.$second").value(8))
            .andExpect(jsonPath("$.roleSlots.$first").value(14))
        mockMvc.perform(patch(url).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"roleCapacities":{"$second":8.5}}"""))
            .andExpect(status().isBadRequest)
        mockMvc.perform(patch(url).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"newWishes":[null]}"""))
            .andExpect(status().isBadRequest)
        mockMvc.perform(patch(url).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"newWishes":[{"label":"Pas dispo"}]}"""))
            .andExpect(status().isBadRequest)
        mockMvc.perform(patch("/v1/troupes/$seedTroupeId/choices/$first").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"label":"Groupe 18 h 25"}"""))
            .andExpect(status().isOk)
        mockMvc.perform(get("$url/availability/summary").cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.roleCatalog.$first.label").value("Groupe 18 h 25"))
            .andExpect(jsonPath("$.roles[?(@.roleKey == '$first')].candidates.length()").value(1))
        mockMvc.perform(get(url).cookie(member)).andExpect(status().isOk)
            .andExpect(jsonPath("$.availabilityCounts.available").value(1))
            .andExpect(jsonPath("$.teamStatusBadge").value(nullValue()))
        mockMvc.perform(get("/v1/me/agenda?seasonId=$seasonId").cookie(member)).andExpect(status().isOk)
            .andExpect(jsonPath("$.content[?(@.eventId == '$id')].availabilityCounts.available").value(1))
        mockMvc.perform(get("$url/composition").cookie(admin)).andExpect(status().isOk).andExpect(jsonPath("$.slots.length()").value(0))
        mockMvc.perform(post("$url/composition/draw").cookie(admin).with(csrf())).andExpect(status().isConflict)
        mockMvc.perform(put("$url/availability/me").cookie(member).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"unknown","roleCatalogAware":true}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.availabilityCounts.available").value(0))
    }

    @Test
    fun `workshop availability mode can be enabled and disabled after creation`() {
        val admin = memberCookie("workshop-mode-admin")
        val seasonId = createSeasonForEventsTests(admin)
        val collection = "/v1/seasons/$seasonId/events"
        val created = mockMvc.perform(post(collection).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Stage adaptable","eventNature":"STAGE","participationMode":"INFORMATION","schedule":{"startDate":"2032-01-02"}}"""))
            .andExpect(status().isOk).andReturn()
        val id = mapper.readTree(created.response.contentAsString)["id"].asText()
        val url = "$collection/$id"
        fun update(body: String) = mockMvc.perform(patch(url).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content(body))
        mockMvc.perform(post("$url/actions/open-availability").cookie(admin).with(csrf())).andExpect(status().isOk)
        update("""{"participationMode":"AVAILABILITY"}""").andExpect(status().isOk)
            .andExpect(jsonPath("$.participationMode").value("AVAILABILITY"))
            .andExpect(jsonPath("$.availabilityOpenedAt").exists())
        update("""{"participationMode":"SELECTION","roleSlots":{"coach":1,"player":1},"roleCapacities":{"coach":1,"player":1}}""")
            .andExpect(status().isOk).andExpect(jsonPath("$.rolePoll").value(true))
        mockMvc.perform(put("$url/availability/me").cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"status":"available","roleKeys":["coach"]}""")).andExpect(status().isOk)
        update("""{"participationMode":"INFORMATION"}""").andExpect(status().isOk)
            .andExpect(jsonPath("$.participationMode").value("INFORMATION"))
            .andExpect(jsonPath("$.rolePoll").value(false))
            .andExpect(jsonPath("$.roleCapacities.coach").value(1))
            .andExpect(jsonPath("$.availabilityOpenedAt").exists())
        mockMvc.perform(get("$url/composition/candidates?roleKey=coach").cookie(admin)).andExpect(status().isConflict)
        mockMvc.perform(put("$url/availability/me").cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"status":"available","roleKeys":["coach"]}""")).andExpect(status().isConflict)
        update("""{"participationMode":"AVAILABILITY"}""").andExpect(status().isConflict)
        update("""{"participationMode":"SELECTION"}""").andExpect(status().isOk)
            .andExpect(jsonPath("$.rolePoll").value(true))
            .andExpect(jsonPath("$.roleSlots.coach").value(1))
            .andExpect(jsonPath("$.roleCapacities.coach").value(1))
        mockMvc.perform(get("$url/availability/me").cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.status").value("available"))
            .andExpect(jsonPath("$.roleKeys[0]").value("coach"))

        val candidates = mockMvc.perform(get("$url/composition/candidates?roleKey=coach").cookie(admin))
            .andExpect(status().isOk).andReturn().response.contentAsString
        val adminParticipant = mapper.readTree(candidates)["candidates"][0]["participantId"].asText()
        val other = createSeasonParticipantForTests(seasonId, "Participant confirmé")
        mockMvc.perform(put("$url/availability/participants/$other").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"available","roleKeys":["player"]}"""))
            .andExpect(status().isOk)
        mockMvc.perform(put("$url/composition/slots/coach/0").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"participantId":"$adminParticipant"}"""))
            .andExpect(status().isOk)
        mockMvc.perform(put("$url/composition/slots/player/0").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"participantId":"$other"}"""))
            .andExpect(status().isOk)
        mockMvc.perform(post("$url/composition/validate").cookie(admin).with(csrf())).andExpect(status().isOk)
        mockMvc.perform(post("$url/composition/slots/player/0/participation").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"confirmed"}"""))
            .andExpect(status().isOk)
        fun read(path: String) = mapper.readTree(mockMvc.perform(get(path).cookie(admin))
            .andExpect(status().isOk).andReturn().response.contentAsString)
        val before = read("$url/composition")
        val activityStats = read("/v1/seasons/$seasonId/statistics")["rows"]
        val confirmAction = "$.actions[?(@.eventId == '$id' && @.type == 'composition_confirm_pending')]"
        mockMvc.perform(get("/v1/me/inbox").cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath(confirmAction).isNotEmpty)
        update("""{"participationMode":"INFORMATION"}""").andExpect(status().isOk)
            .andExpect(jsonPath("$.manualSelection").value(false))
            .andExpect(jsonPath("$.teamStatusBadge").doesNotExist())
        assertEquals(activityStats, read("/v1/seasons/$seasonId/statistics")["rows"])
        mockMvc.perform(get("/v1/me/inbox").cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath(confirmAction).isEmpty)
        mockMvc.perform(get("$url/composition").cookie(admin)).andExpect(status().isConflict)
        mockMvc.perform(post("$url/composition/slots/coach/0/participation").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"confirmed"}""")).andExpect(status().isConflict)
        update("""{"participationMode":"SELECTION"}""").andExpect(status().isOk)
            .andExpect(jsonPath("$.manualSelection").value(true))
        val after = read("$url/composition")
        assertEquals(before["validatedAt"], after["validatedAt"])
        assertEquals(before["publishedAt"], after["publishedAt"])
        assertEquals(before["slots"], after["slots"])
        assertEquals(activityStats, read("/v1/seasons/$seasonId/statistics")["rows"])
        mockMvc.perform(get("/v1/me/inbox").cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath(confirmAction).isNotEmpty)

    }

    @Test
    fun `manual workshop selects only volunteers within concurrent limits and preserves show statistics`() {
        val admin = memberCookie("manual-workshop-admin")
        val member = TestAuthSupport.memberSessionCookieFromGoogleSignIn(
            mockMvc, googleIdTokenService, "manual-workshop-member",
            email = "manual-workshop-member@example.com", name = "Workshop Member",
        )
        val seasonId = createSeasonForEventsTests(admin)
        val people = List(20) { createSeasonParticipantForTests(seasonId, "Workshop $it") }
        val collection = "/v1/seasons/$seasonId/events"
        val created = mockMvc.perform(post(collection).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Stage","eventNature":"STAGE","participationMode":"SELECTION","roleSlots":{"player":1},"roleCapacities":{"player":12},"schedule":{"startDate":"2032-01-02"}}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.manualSelection").value(false)).andReturn()
        val id = mapper.readTree(created.response.contentAsString)["id"].asText()
        val url = "$collection/$id"
        fun assign(index: Int, person: UUID) = mockMvc.perform(
            put("$url/composition/slots/player/$index").cookie(admin).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("""{"participantId":"$person"}"""),
        )
        fun race(slot: Int, left: Int, right: Int): UUID {
            val pool = java.util.concurrent.Executors.newFixedThreadPool(2)
            try {
                val barrier = java.util.concurrent.CyclicBarrier(2)
                val attempts = listOf(people[left], people[right]).associateWith { person ->
                    pool.submit<Int> {
                        barrier.await(10, java.util.concurrent.TimeUnit.SECONDS)
                        assign(slot, person).andReturn().response.status
                    }
                }
                val results = attempts.mapValues { it.value.get(20, java.util.concurrent.TimeUnit.SECONDS) }
                assertEquals(listOf(200, 409), results.values.sorted())
                val winner = results.entries.single { it.value == 200 }.key
                val saved = slotRepository.findByEventIdAndRoleKeyAndSlotIndex(UUID.fromString(id), "player", slot)
                assertEquals(winner, saved?.seasonParticipantId)
                return winner
            } finally {
                pool.shutdownNow()
            }
        }
        fun stats() = mapper.readTree(
            mockMvc.perform(get("/v1/seasons/$seasonId/statistics").cookie(admin))
                .andExpect(status().isOk).andReturn().response.contentAsString,
        )["rows"]
        fun showStats() = stats().associate { it["participantId"].asText() to listOf(it["annual"], it["byMonth"], it["eventCells"]) }

        mockMvc.perform(post("$url/actions/open-availability").cookie(admin).with(csrf())).andExpect(status().isOk)
        people.forEach { person ->
            mockMvc.perform(put("$url/availability/participants/$person").cookie(admin).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("""{"status":"available","roleKeys":["player"]}"""))
                .andExpect(status().isOk)
        }
        val before = showStats()
        mockMvc.perform(get("$url/page?tab=equipe").cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.event.manualSelection").value(false))
            .andExpect(jsonPath("$.composition.slots.length()").value(0))
        assign(12, people[0]).andExpect(status().isConflict)
        mockMvc.perform(get(url).cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.manualSelection").value(false))
        mockMvc.perform(post("$url/actions/start-selection").cookie(member).with(csrf())).andExpect(status().isForbidden)
        mockMvc.perform(get("$url/composition/candidates?roleKey=player").cookie(admin))
            .andExpect(status().isOk).andExpect(jsonPath("$.candidates.length()").value(20))
            .andExpect(jsonPath("$.candidates[0].chancePercent").doesNotExist())
        mockMvc.perform(post("$url/composition/draw").cookie(admin).with(csrf())).andExpect(status().isConflict)
        mockMvc.perform(get(url).cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.manualSelection").value(false))
        val winner = race(0, 0, 19)
        mockMvc.perform(get(url).cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.manualSelection").value(true))
            .andExpect(jsonPath("$.availabilityCounts.available").value(20))
        assign(10, people[17]).andExpect(status().isOk)
        mockMvc.perform(put("$url/composition/slots/player/10").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"participantId":null,"expectedParticipantId":"${people[17]}"}"""))
            .andExpect(status().isOk)
        fun clear(expected: UUID) = mockMvc.perform(put("$url/composition/slots/player/0").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"participantId":null,"expectedParticipantId":"$expected"}"""))
        clear(winner).andExpect(status().isOk)
        assign(0, people[18]).andExpect(status().isOk)
        clear(winner).andExpect(status().isConflict)
        mockMvc.perform(post("$url/composition/slots/player/0/participation").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"confirmed","expectedParticipantId":"$winner"}"""))
            .andExpect(status().isConflict)
        val reused = slotRepository.findByEventIdAndRoleKeyAndSlotIndex(UUID.fromString(id), "player", 0)
        assertEquals(people[18], reused?.seasonParticipantId)
        assertEquals(SlotParticipationStatus.PENDING, reused?.participationStatus)
        for (index in 1..8) assign(index, people[index]).andExpect(status().isOk)
        mockMvc.perform(post("$url/composition/validate").cookie(admin).with(csrf()))
            .andExpect(status().isOk).andExpect(jsonPath("$.slots.length()").value(9))
            .andExpect(jsonPath("$.slots[0].participationStatus").value("pending"))
            .andExpect(jsonPath("$.slots[0].chancePercent").doesNotExist())
        mockMvc.perform(get("$url/page?tab=equipe").cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.event.compositionLifecycle").value("awaitingConfirmations"))
            .andExpect(jsonPath("$.composition.slots.length()").value(9))
            .andExpect(jsonPath("$.composition.reconciliationItems.length()").value(0))
        assertEquals(before, showStats())
        val ninth = stats().single { it["participantId"].asText() == people[8].toString() }
        assertEquals(1, ninth["roleCounts"]["player"]["selections"].asInt())
        assertEquals(1, ninth["activityTotal"]["selections"].asInt())
        val summary = mockMvc.perform(get("$url/availability/summary?includeChances=true").cookie(admin))
            .andExpect(status().isOk).andReturn()
        val candidate = mapper.readTree(summary.response.contentAsString)["roles"]
            .single { it["roleKey"].asText() == "player" }["candidates"]
            .single { it["participantId"].asText() == people[8].toString() }
        assertEquals(true, candidate["publishedAssignment"].asBoolean())
        assertEquals(false, candidate.hasNonNull("chancePercent"))
        assertEquals(false, candidate.hasNonNull("selectionChanceAt"))
        mockMvc.perform(patch(url).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"roleCapacities":{"player":8}}""")).andExpect(status().isConflict)
        assign(9, people[9]).andExpect(status().isOk)
        assign(10, people[10]).andExpect(status().isOk)
        race(11, 11, 12)
        assign(12, people[13]).andExpect(status().isConflict)
        val slots = slotRepository.findByEventId(UUID.fromString(id))
        assertEquals(12, slots.size)
        assertEquals(true, slots.all { it.selectionChancePercent == null && it.selectionChanceAt == null })
        mockMvc.perform(post("$url/actions/archive").cookie(admin).with(csrf())).andExpect(status().isOk)
        clear(people[18]).andExpect(status().isConflict)
        mockMvc.perform(post("$url/composition/unlock").cookie(admin).with(csrf())).andExpect(status().isConflict)
        mockMvc.perform(post("$url/composition/slots/player/0/participation").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"confirmed"}""")).andExpect(status().isConflict)
        mockMvc.perform(get("$url/composition").cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.slots.length()").value(12))
    }

    @Test
    fun `workshop allocation fills places atomically from current wishes and preserves manual assignments`() {
        val admin = memberCookie("workshop-proposal-admin")
        val member = TestAuthSupport.memberSessionCookieFromGoogleSignIn(
            mockMvc, googleIdTokenService, "workshop-proposal-member",
            email = "workshop-proposal-member@example.com", name = "Workshop Member",
        )
        val seasonId = createSeasonForEventsTests(admin)
        val people = List(31) { createSeasonParticipantForTests(seasonId, "Workshop proposal $it") }
        val collection = "/v1/seasons/$seasonId/events"
        val created = mockMvc.perform(post(collection).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Stage 14 + 14","eventNature":"STAGE","participationMode":"SELECTION","roleSlots":{"coach":1,"player":1,"volunteer":1},"roleCapacities":{"coach":1,"player":14,"volunteer":14},"schedule":{"startDate":"2032-01-03"}}"""))
            .andExpect(status().isOk).andReturn()
        val id = mapper.readTree(created.response.contentAsString)["id"].asText()
        val url = "$collection/$id"
        mockMvc.perform(post("$url/actions/open-availability").cookie(admin).with(csrf())).andExpect(status().isOk)
        fun wish(index: Int, roles: List<String>, available: Boolean = true) {
            mockMvc.perform(put("$url/availability/participants/${people[index]}").cookie(admin).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(mapOf(
                    "status" to if (available) "available" else "unavailable", "roleKeys" to roles,
                    "roleCatalogAware" to true,
                )))).andExpect(status().isOk)
        }
        for (i in 0 until 28) wish(i, when {
            i < 10 -> listOf("player")
            i < 18 -> listOf("volunteer")
            else -> listOf("player", "volunteer")
        })
        wish(28, listOf("coach"))
        wish(29, emptyList(), false)
        val roleKeys = listOf("player", "volunteer")
        fun allocate(cookie: jakarta.servlet.http.Cookie = admin, roles: List<String> = roleKeys) =
            mockMvc.perform(post("$url/composition/workshop/allocate").cookie(cookie).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(mapOf("roleKeys" to roles))))
        fun assign(role: String, index: Int, person: UUID?) = mockMvc.perform(
            put("$url/composition/slots/$role/$index").cookie(admin).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(mapOf("participantId" to person))),
        )
        fun saved() = slotRepository.findByEventId(UUID.fromString(id)).filter { it.hasAssignee() }
        fun showStats() = mapper.readTree(mockMvc.perform(get("/v1/seasons/$seasonId/statistics").cookie(admin))
            .andExpect(status().isOk).andReturn().response.contentAsString)["rows"]
            .associate { it["participantId"].asText() to listOf(it["annual"], it["byMonth"], it["eventCells"]) }
        val statsBefore = showStats()
        allocate(member).andExpect(status().isForbidden)
        allocate(roles = listOf("coach", "player")).andExpect(status().isBadRequest)
        mockMvc.perform(get("$url/page?tab=equipe").cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.event.manualSelection").value(false))
            .andExpect(jsonPath("$.composition.slots.length()").value(0))
        assign("coach", 0, people[28]).andExpect(status().isOk)
        assign("player", 0, people[0]).andExpect(status().isOk)
        // The current wishes and capacity are used under the event lock.
        mockMvc.perform(patch(url).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"roleCapacities":{"coach":1,"player":13,"volunteer":14}}""")).andExpect(status().isOk)
        val pool = java.util.concurrent.Executors.newFixedThreadPool(2)
        try {
            val barrier = java.util.concurrent.CyclicBarrier(2)
            val attempts = (1..2).map {
                pool.submit<org.springframework.test.web.servlet.MvcResult> {
                    barrier.await(10, java.util.concurrent.TimeUnit.SECONDS)
                    allocate().andReturn()
                }
            }.map { it.get(30, java.util.concurrent.TimeUnit.SECONDS).response }
            assertEquals(listOf(200, 200), attempts.map { it.status }.sorted())
            for (attempt in attempts) {
                val result = mapper.readTree(attempt.contentAsString)
                val draft = result["composition"]
                assertTrue(draft["validatedAt"] == null || draft["validatedAt"].isNull)
                assertTrue(draft["publishedAt"] == null || draft["publishedAt"].isNull)
                assertEquals(28, draft["slots"].size())
                assertEquals(1, result["unassigned"].size())
            }
        } finally {
            pool.shutdownNow()
        }
        val reduced = saved()
        assertEquals(mapOf("coach" to 1, "player" to 13, "volunteer" to 14), reduced.groupingBy { it.roleKey }.eachCount())
        assertEquals(28, reduced.map { it.seasonParticipantId }.distinct().size)
        assertTrue((0 until 18).all { index -> reduced.any { it.seasonParticipantId == people[index] } })
        assertTrue(reduced.none { it.seasonParticipantId in people.subList(29, 31) })
        mockMvc.perform(patch(url).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"roleCapacities":{"coach":1,"player":14,"volunteer":14}}""")).andExpect(status().isOk)
        allocate().andExpect(status().isOk).andExpect(jsonPath("$.unassigned.length()").value(0))
            .andExpect(jsonPath("$.composition.slots.length()").value(29)).andReturn()
        assertEquals(mapOf("coach" to 1, "player" to 14, "volunteer" to 14), saved().groupingBy { it.roleKey }.eachCount())
        val flexibleIds = people.subList(18, 28).toSet()
        val morning = saved().first { it.roleKey == "player" && it.seasonParticipantId in flexibleIds }
        val evening = saved().first { it.roleKey == "volunteer" && it.seasonParticipantId in flexibleIds }
        val morningId = morning.seasonParticipantId
        val eveningId = evening.seasonParticipantId
        assign("player", morning.slotIndex, null).andExpect(status().isOk)
        assign("volunteer", evening.slotIndex, null).andExpect(status().isOk)
        assign("player", morning.slotIndex, eveningId).andExpect(status().isOk)
        assign("volunteer", evening.slotIndex, morningId).andExpect(status().isOk)
        // Re-running only fills vacant places and preserves these manual adjustments.
        allocate().andExpect(status().isOk)
        val slots = saved()
        assertEquals(29, slots.map { it.seasonParticipantId }.distinct().size)
        assertEquals(people[0], slots.single { it.roleKey == "player" && it.slotIndex == 0 }.seasonParticipantId)
        assertEquals(people[28], slots.single { it.roleKey == "coach" }.seasonParticipantId)
        assertEquals("volunteer", slots.single { it.seasonParticipantId == morningId }.roleKey)
        assertEquals("player", slots.single { it.seasonParticipantId == eveningId }.roleKey)
        assertTrue(slots.filter { it.roleKey == "player" }.none { it.seasonParticipantId in people.subList(10, 18) })
        assertTrue(slots.filter { it.roleKey == "volunteer" }.none { it.seasonParticipantId in people.subList(0, 10) })
        assertTrue(slots.all { it.selectionChancePercent == null && it.participationStatus == SlotParticipationStatus.PENDING })

        // Recette BUG-245: a manually placed volunteer withdraws, and another manually
        // placed volunteer still wants one group but has withdrawn the other wish.
        val beforeChanges = saved().associate { it.seasonParticipantId to (it.roleKey to it.slotIndex) }
        wish(0, emptyList(), false)
        wish(people.indexOf(morningId), listOf("player"))
        allocate().andExpect(status().isOk).andExpect(jsonPath("$.unassigned.length()").value(0))
            .andExpect(jsonPath("$.composition.slots.length()").value(28))
        val afterChanges = saved()
        assertTrue(afterChanges.none { it.seasonParticipantId == people[0] })
        assertEquals("player", afterChanges.single { it.seasonParticipantId == morningId }.roleKey)
        assertEquals(mapOf("coach" to 1, "player" to 14, "volunteer" to 13), afterChanges.groupingBy { it.roleKey }.eachCount())
        for ((personId, place) in beforeChanges.filterKeys { it != people[0] && it != morningId }) {
            val retained = afterChanges.single { it.seasonParticipantId == personId }
            assertEquals(place, retained.roleKey to retained.slotIndex)
        }

        // If a manual adjustment assigns the same person to both alternatives,
        // automatic allocation keeps one compatible place and releases the duplicate.
        val compatible = afterChanges.first {
            it.roleKey == "player" && it.seasonParticipantId in flexibleIds && it.seasonParticipantId != morningId
        }
        val takenEvening = afterChanges.filter { it.roleKey == "volunteer" }.map { it.slotIndex }.toSet()
        assign("volunteer", (0 until 14).first { it !in takenEvening }, compatible.seasonParticipantId)
            .andExpect(status().isOk)
        allocate().andExpect(status().isOk)
        val finalSlots = saved()
        assertEquals(28, finalSlots.map { it.seasonParticipantId }.distinct().size)
        assertEquals(28, finalSlots.size)
        assertEquals("player", finalSlots.single { it.seasonParticipantId == compatible.seasonParticipantId }.roleKey)
        assertTrue(finalSlots.all { it.selectionChancePercent == null && it.participationStatus == SlotParticipationStatus.PENDING })
        mockMvc.perform(post("$url/composition/validate").cookie(admin).with(csrf()))
            .andExpect(status().isOk).andExpect(jsonPath("$.validatedAt").exists())
        allocate().andExpect(status().isConflict)
        assertEquals(statsBefore, showStats())
    }

    @Test
    fun `manual training supports uncapped local sessions with sparse indices and scoped coach wishes`() {
        val admin = memberCookie("manual-training-admin")
        val seasonId = createSeasonForEventsTests(admin)
        val people = List(3) { createSeasonParticipantForTests(seasonId, "Training $it") }
        val collection = "/v1/seasons/$seasonId/events"
        val created = mockMvc.perform(post(collection).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Entraînement","eventNature":"TRAINING","participationMode":"SELECTION","roleSlots":{"coach":1},"roleCapacities":{"coach":1},"newWishes":[{"label":"Créneau du soir"}],"schedule":{"startDate":"2032-01-03"}}"""))
            .andExpect(status().isOk).andReturn()
        val event = mapper.readTree(created.response.contentAsString)
        val session = event["roleSlots"].fields().asSequence().single { it.key.startsWith("role_") }.key
        val url = "$collection/${event["id"].asText()}"
        fun wish(index: Int, vararg roles: String) {
            mockMvc.perform(put("$url/availability/participants/${people[index]}").cookie(admin).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"status":"available","roleKeys":${mapper.writeValueAsString(roles)},"roleCatalogAware":true}""")).andExpect(status().isOk)
        }
        fun assign(role: String, slot: Int, index: Int?) = mockMvc.perform(
            put("$url/composition/slots/$role/$slot").cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(mapOf("participantId" to index?.let { people[it] }))),
        )
        mockMvc.perform(post("$url/actions/open-availability").cookie(admin).with(csrf())).andExpect(status().isOk)
        wish(0, session)
        assign(session, 0, 0).andExpect(status().isOk)
        wish(1, session)
        wish(2, "coach", session)
        assign("coach", 0, 1).andExpect(status().isConflict)
        assign("coach", 0, 2).andExpect(status().isOk)
        assign(session, 1, 1).andExpect(status().isOk)
        assign(session, 0, null).andExpect(status().isOk)
            .andExpect(jsonPath("$.slots.length()").value(2))
            .andExpect(jsonPath("$.slots[?(@.roleKey == '$session')].slotIndex").value(1))
        mockMvc.perform(delete("$url/composition/slots/$session/1").cookie(admin).with(csrf())).andExpect(status().isConflict)
        mockMvc.perform(post("$url/composition/validate").cookie(admin).with(csrf())).andExpect(status().isOk)
        val removed = mockMvc.perform(post("$url/composition/slots/$session/1/participation").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"declined"}""")).andExpect(status().isOk).andReturn()
        val declineId = mapper.readTree(removed.response.contentAsString)["declines"][0]["id"].asText()
        assign(session, 0, 1).andExpect(status().isConflict)
        assign(session, 0, 0).andExpect(status().isOk)
        mockMvc.perform(patch(url).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"roleCapacities":{"coach":1,"$session":1}}""")).andExpect(status().isOk)
        mockMvc.perform(post("$url/composition/declines/$declineId/restore").cookie(admin).with(csrf()))
            .andExpect(status().isConflict)
        mockMvc.perform(patch(url).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"roleCapacities":{"coach":1}}""")).andExpect(status().isOk)
        mockMvc.perform(post("$url/composition/declines/$declineId/restore").cookie(admin).with(csrf()))
            .andExpect(status().isOk).andExpect(jsonPath("$.slots.length()").value(3))
        mockMvc.perform(get("/v1/seasons/$seasonId/statistics").cookie(admin))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.roleCatalog.$session.label").value("Créneau du soir"))
            .andExpect(jsonPath("$.events.length()").value(0))
        assign(session, 2, 2).andExpect(status().isOk)
        mockMvc.perform(post("$url/composition/slots/$session/2/participation").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"declined"}""")).andExpect(status().isOk)
        mockMvc.perform(get("$collection?scope=upcoming&participantId=${people[2]}").cookie(admin))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.content[0].participantFocus.inTeam").value(true))
            .andExpect(jsonPath("$.content[0].participantFocus.compositionRoleKey").value("coach"))
    }

    @Test
    fun `event wishes stay private to their event until explicitly made reusable`() {
        val admin = memberCookie("wish-scope-admin")
        val seasonId = createSeasonForEventsTests(admin)
        val events = "/v1/seasons/$seasonId/events"
        val rolesUrl = "/v1/troupes/$seedTroupeId/roles"
        val created = mockMvc.perform(post(events).cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Atelier unique","eventNature":"STAGE","participationMode":"SELECTION","schedule":{"startDate":"2032-01-01"},"roleSlots":{},"newWishes":[{"label":"Créneau ponctuel","capacity":12},{"label":"Créneau réutilisable","reusable":true}]}"""))
            .andExpect(status().isOk).andReturn()
        val event = mapper.readTree(created.response.contentAsString)
        val id = event["id"].asText()
        val local = event["roleCatalog"].fields().asSequence().first { it.value["label"].asText() == "Créneau ponctuel" }.key
        val shared = event["roleCatalog"].fields().asSequence().first { it.value["label"].asText() == "Créneau réutilisable" }.key
        assertEquals(id, event["roleCatalog"][local]["wishEventId"].asText())
        assertEquals(12, event["roleCapacities"][local].asInt())
        mockMvc.perform(get(rolesUrl).cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.$local").doesNotExist()).andExpect(jsonPath("$.$shared.label").value("Créneau réutilisable"))
        mockMvc.perform(post(events).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Autre atelier","eventNature":"STAGE","participationMode":"SELECTION","schedule":{"startDate":"2032-01-02"},"roleSlots":{"$local":1}}"""))
            .andExpect(status().isBadRequest)
        mockMvc.perform(post("/v1/troupes/$seedTroupeId/event-types").cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"label":"Modèle non autorisé","nature":"STAGE","roleSlots":{"$local":1}}"""))
            .andExpect(status().isBadRequest)
        mockMvc.perform(patch("$events/$id").cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"renamedWishLabels":{"$local":"Créneau exceptionnel"}}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.roleCatalog.$local.label").value("Créneau exceptionnel"))
            .andExpect(jsonPath("$.roleSlots.$local").value(12))
        mockMvc.perform(patch("$events/$id").cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"reusableWishKeys":["$local"]}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.roleSlots.$local").value(12))
        mockMvc.perform(get(rolesUrl).cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.$local.label").value("Créneau exceptionnel"))
    }

    @Test
    fun `new ordinary event choice can also update its selected type with separate capacity`() {
        val admin = memberCookie("typed-occurrence-admin")
        val seasonId = createSeasonForEventsTests(admin)
        val events = "/v1/seasons/$seasonId/events"
        val types = "/v1/troupes/$seedTroupeId/event-types"
        val label = "Type occurrence ${UUID.randomUUID()}"
        val createdType = mockMvc.perform(post(types).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"label":"$label","nature":"EVENT","roleSlots":{},"choiceCapacities":{},"newChoices":[{"label":"Matin 2324","capacity":15}]}"""))
            .andExpect(status().isCreated).andReturn()
        val type = mapper.readTree(createdType.response.contentAsString).fields().asSequence().single { it.value["label"].asText() == label }
        val key = type.key
        val morning = type.value["roleSlots"].fieldNames().next()
        fun create(title: String, wishes: String = "[]") = mockMvc.perform(post(events).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"$title","eventNature":"EVENT","participationMode":"SELECTION","schedule":{"startDate":"2032-01-03"},"templateType":"$key","choiceCatalogAware":true,"roleSlots":{"$morning":15},"roleCapacities":{"$morning":15},"newWishes":$wishes}"""))
            .andExpect(status().isOk).andReturn().let { mapper.readTree(it.response.contentAsString) }
        val previous = create("Ancien atelier")
        val organizerSub = "typed-occurrence-organizer"
        val organizer = TestAuthSupport.memberSessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, organizerSub)
        seasonOrganizerRepository.save(SeasonOrganizerEntity(season = seasonRepository.findById(seasonId).orElseThrow(),
            user = userRepository.findByGoogleSub(organizerSub)!!, grantedBy = null))
        mockMvc.perform(post(events).cookie(organizer).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Choix refusé","eventNature":"EVENT","participationMode":"SELECTION","schedule":{"startDate":"2032-01-03"},"templateType":"$key","choiceCatalogAware":true,"newWishes":[{"label":"Choix non autorisé 2324","addToType":true}]}"""))
            .andExpect(status().isForbidden)
        val added = create("Atelier actuel", """[{"label":"Soir 2324","capacity":10,"addToType":true,"typeCapacity":15},{"label":"Ponctuel 2324","capacity":3}]""")
        val newChoice = added["roleCatalog"].fields().asSequence().single { it.value["label"].asText() == "Soir 2324" }.key
        val local = added["roleCatalog"].fields().asSequence().single { it.value["label"].asText() == "Ponctuel 2324" }.key
        assertEquals(10, added["roleCapacities"][newChoice].asInt())
        assertEquals(15, added["eventTypeCatalog"][key]["choiceCapacities"][newChoice].asInt())
        assertEquals(false, added["roleCatalog"][newChoice].hasNonNull("wishEventId"))
        assertEquals(added["id"].asText(), added["roleCatalog"][local]["wishEventId"].asText())
        assertEquals(false, added["eventTypeCatalog"][key]["roleSlots"].has(local))
        mockMvc.perform(get("$events/${previous["id"].asText()}").cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.roleSlots.$newChoice").doesNotExist())
        mockMvc.perform(patch("$events/${added["id"].asText()}").cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"newWishes":[{"label":"Demain 2324","capacity":7,"addToType":true,"typeCapacity":12}]}"""))
            .andExpect(status().isOk).andReturn().let { updated ->
                val body = mapper.readTree(updated.response.contentAsString)
                val tomorrow = body["roleCatalog"].fields().asSequence().single { it.value["label"].asText() == "Demain 2324" }.key
                assertEquals(7, body["roleCapacities"][tomorrow].asInt())
                assertEquals(12, body["eventTypeCatalog"][key]["choiceCapacities"][tomorrow].asInt())
            }
        mockMvc.perform(post(events).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Standard","eventNature":"EVENT","participationMode":"SELECTION","schedule":{"startDate":"2032-01-04"},"newWishes":[{"label":"Sans modèle 2324","addToType":true}]}"""))
            .andExpect(status().isBadRequest)
    }

    @Test
    fun `simple availability can activate a capped team without offering roles`() {
        val admin = memberCookie("simple-team-admin")
        val seasonId = createSeasonForEventsTests(admin)
        val people = List(20) { createSeasonParticipantForTests(seasonId, "Simple team $it") }
        val events = "/v1/seasons/$seasonId/events"
        val created = mockMvc.perform(post(events).cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Randonnée","eventNature":"EVENT","participationMode":"AVAILABILITY","schedule":{"startDate":"2032-01-03"}}"""))
            .andExpect(status().isOk).andReturn()
        val id = UUID.fromString(mapper.readTree(created.response.contentAsString)["id"].asText())
        val url = "$events/$id"
        val role = com.hatcast.api.composition.WorkshopSelection.SIMPLE_TEAM_SLOT
        fun vote(person: UUID, state: String) = mockMvc.perform(put("$url/availability/participants/$person").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"status":"$state","roleKeys":[]}""")).andExpect(status().isOk)
        fun assign(index: Int, person: UUID) = mockMvc.perform(put("$url/composition/slots/$role/$index").cookie(admin).with(csrf())
            .contentType(MediaType.APPLICATION_JSON).content("""{"participantId":"$person"}"""))
        mockMvc.perform(post("$url/actions/open-availability").cookie(admin).with(csrf())).andExpect(status().isOk)
        people.forEach { vote(it, "available") }
        assign(0, people[0]).andExpect(status().isConflict)
        mockMvc.perform(post("$url/actions/start-selection").cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"capacity":12}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.simpleTeamCapacity").value(12)).andExpect(jsonPath("$.manualSelection").value(true))
            .andExpect(jsonPath("$.participationMode").value("AVAILABILITY")).andExpect(jsonPath("$.roleSlots.$role").doesNotExist())
            .andExpect(jsonPath("$.roleCatalog.$role").doesNotExist()).andExpect(jsonPath("$.drawAllowed").value(false))
        mockMvc.perform(get("$url/composition/candidates?roleKey=$role").cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.candidates.length()").value(20))
        vote(people[19], "unavailable")
        assign(0, people[19]).andExpect(status().isConflict)
        for (index in 0..10) assign(index, people[index]).andExpect(status().isOk)
        assign(11, people[0]).andExpect(status().isConflict)
        val pool = java.util.concurrent.Executors.newFixedThreadPool(2)
        try {
            val barrier = java.util.concurrent.CyclicBarrier(2)
            val attempts = listOf(people[11], people[12]).map { person -> pool.submit<Int> {
                barrier.await(10, java.util.concurrent.TimeUnit.SECONDS)
                assign(11, person).andReturn().response.status
            } }
            assertEquals(listOf(200, 409), attempts.map { it.get(20, java.util.concurrent.TimeUnit.SECONDS) }.sorted())
        } finally { pool.shutdownNow() }
        assign(12, people[13]).andExpect(status().isConflict)
        mockMvc.perform(post("$url/composition/validate").cookie(admin).with(csrf())).andExpect(status().isOk)
            .andExpect(jsonPath("$.slots.length()").value(12))
        mockMvc.perform(post("$url/composition/slots/$role/0/participation").cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"status":"confirmed","expectedParticipantId":"${people[0]}"}"""))
            .andExpect(status().isOk)
        mockMvc.perform(get("$url/page?tab=equipe").cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.composition.slots.length()").value(12))
        mockMvc.perform(get("$url/availability/summary").cookie(admin)).andExpect(status().isOk)
            .andExpect(jsonPath("$.roles.length()").value(0))
        assertEquals(12, slotRepository.findByEventId(id).count { it.hasAssignee() })
    }

    @Test
    fun `event draft lifecycle open availability and visibility`() {
        val admin = memberCookie("sub-event-draft-admin")
        val member =
            TestAuthSupport.memberSessionCookieFromGoogleSignIn(
                mockMvc,
                googleIdTokenService,
                "sub-event-draft-member",
                email = "sub-event-draft-member@example.com",
                name = "Draft Member",
            )
        val seasonId = createSeasonForEventsTests(admin)
        val future = Instant.parse("2032-08-01T20:00:00Z")

        val createRes =
            mockMvc
                .perform(
                    post("/v1/seasons/$seasonId/events")
                        .cookie(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                            """
                            {
                              "title": "Brouillon test",
                              "startsAt": "$future"
                            }
                            """.trimIndent(),
                        ).with(csrf()),
                ).andExpect(status().isOk)
                .andExpect(jsonPath("$.availabilityOpenedAt").value(nullValue()))
                .andReturn()
        val eventId = mapper.readTree(createRes.response.contentAsString).get("id").asText()
        val eventSlug = mapper.readTree(createRes.response.contentAsString).get("slug").asText()

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events?scope=upcoming&size=50").cookie(member))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.content[?(@.id == '$eventId')]").isEmpty)
            .andExpect(jsonPath("$.totalElements").value(0))

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events/by-slug/$eventSlug").cookie(member))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.availabilityOpenedAt").value(nullValue()))

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events/$eventId").cookie(member))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.availabilityOpenedAt").value(nullValue()))

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events?scope=upcoming&size=50").cookie(admin))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.content[?(@.id == '$eventId')].teamStatusBadge.key").value("draft"))

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/actions/open-availability")
                    .cookie(member)
                    .with(csrf()),
            ).andExpect(status().isForbidden)

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/actions/open-availability")
                    .cookie(admin)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.availabilityOpenedAt").exists())

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/actions/open-availability")
                    .cookie(admin)
                    .with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events?scope=upcoming&size=50").cookie(member))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.content[?(@.id == '$eventId')].id").value(eventId))

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/actions/close-availability")
                    .cookie(admin)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.availabilityOpenedAt").value(nullValue()))

        mockMvc
            .perform(
                post("/v1/seasons/$seasonId/events/$eventId/actions/close-availability")
                    .cookie(admin)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.availabilityOpenedAt").value(nullValue()))

        val closedAuditCount =
            auditEventRepository
                .findByEventIdOrderByOccurredAtDesc(UUID.fromString(eventId))
                .count { it.actionType == AuditActionType.EVENT_AVAILABILITY_CLOSED }
        assertEquals(1, closedAuditCount)

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events?scope=upcoming&size=50").cookie(member))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.content[?(@.id == '$eventId')]").isEmpty)

        mockMvc
            .perform(get("/v1/seasons/$seasonId/events/$eventId").cookie(member))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.availabilityOpenedAt").value(nullValue()))
    }
}
