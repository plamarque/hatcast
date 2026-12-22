package com.hatcast.api.troupe

import com.fasterxml.jackson.databind.JsonNode
import com.fasterxml.jackson.databind.ObjectMapper
import com.hatcast.api.auth.GoogleIdTokenService
import com.hatcast.api.auth.IdpIdTokenVerifier
import com.hatcast.api.draw.DrawFormulaIds
import com.hatcast.api.draw.DrawFormulaRepository
import com.hatcast.api.draw.DrawFormulaSeedConstants
import com.hatcast.api.draw.DrawFormulaStatus
import com.hatcast.api.event.EventPageService
import com.hatcast.api.event.EventPageTab
import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.participant.ParticipantStatus
import com.hatcast.api.participant.SeasonParticipantRepository
import com.hatcast.api.participant.SeasonParticipationMode
import com.hatcast.api.support.TestAuthSupport
import com.hatcast.api.role.GroupRoleCatalog
import com.hatcast.api.role.GroupRoleCatalogJsonConverter
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.ValueSource
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.mock.mockito.MockBean
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.TransactionDefinition
import org.springframework.transaction.support.TransactionTemplate
import org.springframework.transaction.interceptor.TransactionAttributeSource
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import java.util.UUID

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class TroupeCreationIntegrationTest {
    @Autowired
    private lateinit var mockMvc: MockMvc

    @Autowired
    private lateinit var troupeRepository: TroupeRepository

    @Autowired
    private lateinit var drawFormulaRepository: DrawFormulaRepository

    @Autowired
    private lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    private lateinit var transactionManager: PlatformTransactionManager

    @Autowired
    private lateinit var transactionAttributes: TransactionAttributeSource

    @Autowired
    private lateinit var catalogService: com.hatcast.api.role.GroupRoleCatalogService

    @Autowired
    private lateinit var participants: SeasonParticipantRepository

    @MockBean
    private lateinit var googleIdTokenService: GoogleIdTokenService

    @MockBean
    private lateinit var idpIdTokenVerifier: IdpIdTokenVerifier

    private val seedTroupeId: UUID = UUID.fromString("a0000001-0000-4000-8000-000000000001")
    private val mapper = ObjectMapper()

    @ParameterizedTest
    @ValueSource(booleans = [true, false])
    fun `event page initializes categories for new troupes`(bySlug: Boolean) {
        val cookie = TestAuthSupport.sessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, "event-page-$bySlug")
        fun write(builder: MockHttpServletRequestBuilder, body: String, expected: Int = 200): JsonNode {
            val response = mockMvc.perform(builder.cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().`is`(expected)).andReturn().response
            return mapper.readTree(response.contentAsString)
        }
        val troupe = write(post("/v1/troupes"), """{"name":"Event page $bySlug","creationProfile":"ASSOCIATION"}""", 201)
        val troupeId = UUID.fromString(troupe["id"].asText())
        val season = write(post("/v1/troupes/$troupeId/seasons"), """{"title":"Saison"}""")
        val events = "/v1/seasons/${season["id"].asText()}/events"
        val event = write(post(events), """{"title":"Meeting","eventNature":"EVENT","participationMode":"INFORMATION","schedule":{"startDate":"2032-01-03"}}""")
        fun categoryCount() = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM troupe_categories WHERE troupe_id = ? AND slug = 'deplacements'", Int::class.java, troupeId,
        )
        assertEquals(0, categoryCount())

        // H2 does not enforce PostgreSQL's read-only transaction restriction.
        val method = EventPageService::class.java.getMethod(
            if (bySlug) "loadPageBySlug" else "loadPageById",
            UUID::class.java, if (bySlug) String::class.java else UUID::class.java,
            EventPageTab::class.java, Boolean::class.javaPrimitiveType, SessionUserPrincipal::class.java,
        )
        assertFalse(requireNotNull(transactionAttributes.getTransactionAttribute(method, EventPageService::class.java)).isReadOnly)
        val eventUrl = "$events/${event["id"].asText()}"
        val pageUrl = if (bySlug) "$events/by-slug/${event["slug"].asText()}" else eventUrl
        mockMvc.perform(get("$pageUrl/page?tab=infos").cookie(cookie))
            .andExpect(status().isOk).andExpect(jsonPath("$.event.title").value("Meeting"))
        assertEquals(1, categoryCount())

        write(patch(eventUrl), """{"title":"Updated meeting"}""")
        mockMvc.perform(get("$eventUrl/page?tab=infos").cookie(cookie))
            .andExpect(status().isOk).andExpect(jsonPath("$.event.title").value("Updated meeting"))
        assertEquals(1, categoryCount())
    }

    @Test
    fun `season workspace initializes categories for a new troupe`() {
        val cookie = TestAuthSupport.sessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, "workspace-new-troupe")
        val troupe = mockMvc.perform(post("/v1/troupes").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"name":"Workspace new troupe","creationProfile":"ASSOCIATION"}"""))
            .andExpect(status().isCreated).andReturn().response.contentAsString
        val troupeId = UUID.fromString(mapper.readTree(troupe)["id"].asText())
        val season = mockMvc.perform(post("/v1/troupes/$troupeId/seasons").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"title":"Saison"}"""))
            .andExpect(status().isOk).andReturn().response.contentAsString
        val seasonId = mapper.readTree(season)["id"].asText()
        val categoryCountSql = "SELECT COUNT(*) FROM troupe_categories WHERE troupe_id = ? AND slug = 'deplacements'"
        assertEquals(0, jdbcTemplate.queryForObject(categoryCountSql, Int::class.java, troupeId))
        mockMvc.perform(get("/v1/seasons/$seasonId/workspace").cookie(cookie)).andExpect(status().isOk)
        assertEquals(1, jdbcTemplate.queryForObject(categoryCountSql, Int::class.java, troupeId))
    }

    @Test
    fun `POST creates troupe with admin membership lists and allows admin export`() {
        val cookie =
            TestAuthSupport.sessionCookieFromGoogleSignIn(
                mockMvc,
                googleIdTokenService,
                "sub-create-troupe-1",
            )

        val createBody =
            mockMvc
                .perform(
                    post("/v1/troupes")
                        .cookie(cookie)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""{"name":"  Ma Nouvelle Troupe  "}"""),
                ).andExpect(status().isCreated)
                .andExpect(jsonPath("$.name").value("Ma Nouvelle Troupe"))
                .andExpect(jsonPath("$.slug").value("ma-nouvelle-troupe"))
                .andExpect(jsonPath("$.joinPolicy").value("OPEN"))
                .andExpect(jsonPath("$.isDemo").value(false))
                .andExpect(jsonPath("$.membership.status").value("ACTIVE"))
                .andExpect(jsonPath("$.membership.baselineRole").value("TROUPE_ADMIN"))
                .andExpect(jsonPath("$.activeMemberCount").value(1))
                .andExpect(jsonPath("$.upcomingEventCount").value(0))
                .andReturn()
                .response
                .contentAsString

        val troupeId = UUID.fromString(mapper.readTree(createBody).get("id").asText())

        val persisted = troupeRepository.findById(troupeId).orElseThrow()
        assertEquals(TroupeJoinPolicy.OPEN, persisted.joinPolicy)
        assertEquals(false, persisted.isDemo)
        assertEquals(GroupRoleCatalog.historicalDefaults(), persisted.roleCatalog)

        mockMvc
            .perform(get("/v1/troupes").cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$.[0].slug").value("ma-nouvelle-troupe"))
            .andExpect(jsonPath("$.[0].joinPolicy").value("OPEN"))
            .andExpect(jsonPath("$.[0].isDemo").value(false))

        mockMvc
            .perform(get("/v1/troupes/$troupeId/members/export").cookie(cookie))
            .andExpect(status().isOk)
    }

    @Test
    fun `association module is reversible and ordinary choices have independent capacities`() {
        val admin = TestAuthSupport.sessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, "association-profile-admin")
        val outsider = TestAuthSupport.sessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, "association-profile-outsider")
        fun write(builder: MockHttpServletRequestBuilder, body: String, expected: Int = 200): JsonNode {
            val response = mockMvc.perform(builder.cookie(admin).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().`is`(expected)).andReturn().response
            return mapper.readTree(response.contentAsString)
        }
        val association = write(post("/v1/troupes"), """{"name":"Association 23.23","creationProfile":"ASSOCIATION"}""", 201)
        assertEquals(false, association["spectaclesEnabled"].asBoolean())
        val id = association["id"].asText()
        val group = "/v1/troupes/$id"
        val season = write(post("$group/seasons"), """{"title":"Saison"}""")
        val events = "/v1/seasons/${season["id"].asText()}/events"
        val day = java.time.LocalDate.now().plusDays(2)
        write(post(events), """{"title":"Spectacle refusé","schedule":{"startDate":"$day"}}""", 403)
        write(post(events), """{"title":"Association","eventNature":"EVENT","participationMode":"INFORMATION","schedule":{"startDate":"$day"}}""")
        write(post("$group/roles"), """{"label":"Rôle de spectacle"}""", 403)
        write(post("$group/event-types"), """{"label":"Format interdit","nature":"SHOW","roleSlots":{}}""", 403)
        write(post("$group/event-types"), """{"label":"Capacité invalide","nature":"EVENT","roleSlots":{},"newChoices":[{"label":"Choix","capacity":1.5}]}""", 400)
        val types = write(post("$group/event-types"), """{"label":"Stage samedi","nature":"EVENT","roleSlots":{},"newChoices":[{"label":"Groupe A","capacity":15},{"label":"Groupe B","capacity":15}]}""", 201)
        val first = types.fields().asSequence().first { it.value["label"].asText() == "Stage samedi" }
        val choiceKey = first.value["roleSlots"].fieldNames().next()
        val secondTypes = write(post("$group/event-types"), """{"label":"Stage mardi","nature":"EVENT","roleSlots":{"$choiceKey":1},"choiceCapacities":{"$choiceKey":12},"newChoices":[{"label":"Groupe C"}]}""", 201)
        val second = secondTypes.fields().asSequence().first { it.value["label"].asText() == "Stage mardi" }
        assertEquals(12, second.value["choiceCapacities"][choiceKey].asInt())
        assertEquals(15, secondTypes[first.key]["choiceCapacities"][choiceKey].asInt())
        assertEquals(2, second.value["roleSlots"].size())
        assertEquals(1, second.value["choiceCapacities"].size())
        val typedOccurrence = write(post(events), """{"title":"Stage typé","eventNature":"EVENT","participationMode":"SELECTION","templateType":"${second.key}","schedule":{"startDate":"$day"}}""")
        assertEquals("EVENT", typedOccurrence["eventNature"].asText())
        assertTrue(typedOccurrence["rolePoll"].asBoolean())
        assertEquals(12, typedOccurrence["roleCapacities"][choiceKey].asInt())
        assertEquals(1, typedOccurrence["roleCapacities"].size())
        write(post(events), """{"title":"Ancien client","eventNature":"EVENT","participationMode":"SELECTION","templateType":"${second.key}","roleSlots":{"$choiceKey":1},"schedule":{"startDate":"$day"}}""", 409)
        val sameLabel = write(post("$group/event-types"), """{"label":"Stage indépendant","nature":"EVENT","roleSlots":{},"newChoices":[{"label":"Groupe A","capacity":7}]}""", 201)
        val independent = sameLabel.fields().asSequence().first { it.value["label"].asText() == "Stage indépendant" }
        assertTrue(choiceKey !in independent.value["roleSlots"].fieldNames().asSequence().toSet())
        val other = write(post("/v1/troupes"), """{"name":"Autre association 23.23","creationProfile":"ASSOCIATION"}""", 201)
        write(post("/v1/troupes/${other["id"].asText()}/event-types"), """{"label":"Référence étrangère","nature":"EVENT","roleSlots":{"$choiceKey":1}}""", 400)
        write(patch("$group/event-types/${first.key}"), """{"label":"Ancien client","nature":"EVENT","roleSlots":{"$choiceKey":1}}""", 409)
        mockMvc.perform(put("$group/spectacles-module").cookie(outsider).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"enabled":true}""")).andExpect(status().isForbidden)
        assertTrue(write(put("$group/spectacles-module"), """{"enabled":true}""")["enabled"].asBoolean())
        val show = write(post(events), """{"title":"Cabaret","schedule":{"startDate":"$day"}}""")
        val before = troupeRepository.findById(UUID.fromString(id)).orElseThrow().eventTypeCatalog
        assertEquals(false, write(put("$group/spectacles-module"), """{"enabled":false}""")["enabled"].asBoolean())
        mockMvc.perform(get("$events/${show["id"].asText()}").cookie(admin)).andExpect(status().isOk)
        write(post(events), """{"title":"Second spectacle refusé","schedule":{"startDate":"$day"}}""", 403)
        assertTrue(write(put("$group/spectacles-module"), """{"enabled":true}""")["enabled"].asBoolean())
        assertEquals(before, troupeRepository.findById(UUID.fromString(id)).orElseThrow().eventTypeCatalog)
    }

    @ParameterizedTest
    @ValueSource(booleans = [true, false])
    fun `new season includes its admin from the first availability through selection`(draw: Boolean) {
        val cookie = TestAuthSupport.sessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, "sub-roster-$draw")
        fun request(
            builder: MockHttpServletRequestBuilder,
            body: String? = null,
        ): JsonNode {
            if (body != null) builder.contentType(MediaType.APPLICATION_JSON).content(body)
            val response = mockMvc.perform(builder.cookie(cookie).with(csrf()))
                .andExpect(status().is2xxSuccessful).andReturn().response
            return mapper.readTree(response.contentAsString)
        }

        val troupe = request(post("/v1/troupes"), """{"name":"Roster $draw"}""")
        val group = "/v1/troupes/${troupe["id"].asText()}"
        request(put("$group/draw-settings"), """{"enabledByDefault":$draw,"rolePriority":[]}""")
        val season = request(post("$group/seasons"), """{"title":"Première saison"}""")
        assertEquals(1, season["participantCount"].asInt())
        val seasonId = UUID.fromString(season["id"].asText())
        val row = participants.findActiveForSeasonWithAssociations(seasonId, ParticipantStatus.ACTIVE).single()
        assertEquals(SeasonParticipationMode.MEMBER_SYNC, row.participationMode)
        assertEquals(row.troupeMembership!!.user!!.id, row.user!!.id)
        val seasonPath = "/v1/seasons/$seasonId"
        assertEquals(1, request(get(seasonPath))["participantCount"].asInt())

        val event = request(
            post("$seasonPath/events"),
            """{"title":"Première","startsAt":"2035-01-01T10:00:00Z","roleSlots":{"player":1}}""",
        )
        assertEquals(draw, event["drawAllowed"].asBoolean())
        val root = "$seasonPath/events/${event["id"].asText()}"
        request(post("$root/actions/open-availability"))
        request(put("$root/availability/me"), """{"status":"available","roleKeys":["player"]}""")
        assertEquals("available", request(get("$root/availability/me"))["status"].asText())

        val summary = request(get("$root/availability/summary?includeChances=true"))
        val participant = summary["participants"].single()
        assertEquals("available", participant["status"].asText())
        assertEquals("player", participant["roleKeys"].single().asText())
        val id = row.id.toString()
        assertEquals(id, participant["participantId"].asText())
        assertEquals(row.user!!.id.toString(), participant["userId"].asText())
        val composition = "$root/composition"
        val candidate = request(get("$composition/candidates?roleKey=player&slotIndex=0"))["candidates"].single()
        assertEquals(id, candidate["participantId"].asText())
        val roleCandidate = summary["roles"].single()["candidates"].single()
        assertEquals(id, roleCandidate["participantId"].asText())
        if (draw) {
            assertEquals(100, candidate["chancePercent"].asInt())
            assertEquals(100, roleCandidate["chancePercent"].asInt())
            request(post("$composition/draw"))
        } else {
            assertTrue(summary.path("chanceSource").isNull)
            assertTrue(roleCandidate.path("chancePercent").isNull)
            assertTrue(candidate.path("chancePercent").isNull)
            assertTrue(candidate.path("pastSelectionCount").isNull)
            mockMvc.perform(post("$composition/draw").cookie(cookie).with(csrf())).andExpect(status().isConflict)
            request(put("$composition/slots/player/0"), """{"participantId":"$id"}""")
        }
        assertEquals(id, request(get(composition))["slots"].single()["participantId"].asText())
    }

    @Test
    fun `a stale troupe metadata update cannot overwrite the stored catalog`() {
        val id = UUID.randomUUID()
        troupeRepository.saveAndFlush(TroupeEntity(id = id, name = "Before", slug = "catalog-$id"))
        val original = GroupRoleCatalog.historicalDefaults()
        val changed = GroupRoleCatalog(original.definitions + ("player" to original.resolve("player")!!.copy(archived = true)))
        val independentWriter = TransactionTemplate(transactionManager).apply {
            propagationBehavior = TransactionDefinition.PROPAGATION_REQUIRES_NEW
        }
        TransactionTemplate(transactionManager).executeWithoutResult {
            val stale = troupeRepository.findById(id).orElseThrow()
            assertEquals(original, stale.roleCatalog)
            independentWriter.executeWithoutResult {
                jdbcTemplate.update("UPDATE troupes SET role_catalog = ? WHERE id = ?",
                    GroupRoleCatalogJsonConverter().convertToDatabaseColumn(changed), id)
            }
            stale.name = "After"
            troupeRepository.saveAndFlush(stale)
        }
        val persisted = troupeRepository.findById(id).orElseThrow()
        assertEquals("After", persisted.name)
        assertEquals(changed, persisted.roleCatalog)
    }

    @Test
    fun `event owner lock refreshes a catalog loaded before concurrent rename`() {
        val id = UUID.randomUUID()
        troupeRepository.saveAndFlush(TroupeEntity(id = id, name = "Before", slug = "catalog-refresh-$id"))
        val original = GroupRoleCatalog.historicalDefaults()
        val changed = GroupRoleCatalog(original.definitions + ("player" to original.resolve("player")!!.copy(label = "Interprète")))
        val independentWriter = TransactionTemplate(transactionManager).apply {
            propagationBehavior = TransactionDefinition.PROPAGATION_REQUIRES_NEW
        }
        TransactionTemplate(transactionManager).executeWithoutResult {
            val stale = troupeRepository.findById(id).orElseThrow()
            assertEquals(original, stale.roleCatalog)
            independentWriter.executeWithoutResult {
                jdbcTemplate.update("UPDATE troupes SET role_catalog = ? WHERE id = ?",
                    GroupRoleCatalogJsonConverter().convertToDatabaseColumn(changed), id)
            }
            assertEquals(changed, catalogService.lockCatalogForEvent(stale))
            assertEquals(changed, stale.roleCatalog)
        }
    }

    @Test
    fun `custom role belongs to one group and archived offers remain writable`() {
        val cookie = TestAuthSupport.sessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, "sub-catalog-owner")
        val outsider = TestAuthSupport.sessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, "sub-catalog-outsider")
        fun createGroup(name: String): String = mapper.readTree(mockMvc.perform(
            post("/v1/troupes").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("""{"name":"$name"}"""),
        ).andExpect(status().isCreated).andReturn().response.contentAsString).get("id").asText()
        fun createSeason(groupId: String): String = mapper.readTree(mockMvc.perform(
            post("/v1/troupes/$groupId/seasons").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("""{"title":"Role catalog test season"}"""),
        ).andExpect(status().isOk).andReturn().response.contentAsString).get("id").asText()
        val groupA = createGroup("Group catalog A")
        val groupB = createGroup("Group catalog B")
        val catalogA = "/v1/troupes/$groupA/roles"
        val catalogB = "/v1/troupes/$groupB/roles"
        val label = """{"label":"Photographe","emoji":"📸"}"""
        mockMvc.perform(post(catalogA).cookie(outsider).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(label))
            .andExpect(status().isForbidden)
        val created = mapper.readTree(mockMvc.perform(post(catalogA).cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(label))
            .andExpect(status().isCreated).andReturn().response.contentAsString)
        val key = created.fieldNames().asSequence().single { it.startsWith("role_") }
        assertEquals("Photographe", created.get(key).get("label").asText())
        assertEquals("📸", created.get(key).get("emoji").asText())
        mockMvc.perform(patch("$catalogA/$key").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"label":"Photographe","emoji":"abc"}"""))
            .andExpect(status().isBadRequest)
        mockMvc.perform(get(catalogB).cookie(cookie)).andExpect(status().isOk).andExpect(jsonPath("$.$key").doesNotExist())
        mockMvc.perform(patch("$catalogB/$key").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(label))
            .andExpect(status().isBadRequest)
        val seasonA = createSeason(groupA)
        val seasonB = createSeason(groupB)
        val eventBody = """{"title":"Catalog event","startsAt":"2035-01-01T10:00:00Z","roleSlots":{"$key":1}}"""
        mockMvc.perform(post("/v1/seasons/$seasonB/events").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(eventBody))
            .andExpect(status().isBadRequest)
        val event = mapper.readTree(mockMvc.perform(post("/v1/seasons/$seasonA/events").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(eventBody))
            .andExpect(status().isOk).andReturn().response.contentAsString)
        val eventPath = "/v1/seasons/$seasonA/events/${event.get("id").asText()}"
        val legacyEvent = mapper.readTree(mockMvc.perform(post("/v1/seasons/$seasonA/events").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content(eventBody.replace("Catalog event", "Legacy writer event")))
            .andExpect(status().isOk).andReturn().response.contentAsString)
        val legacyPath = "/v1/seasons/$seasonA/events/${legacyEvent.get("id").asText()}"
        mockMvc.perform(post("$legacyPath/actions/open-availability").cookie(cookie).with(csrf())).andExpect(status().isOk)
        mockMvc.perform(put("$legacyPath/availability/me").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"status":"available","roleKeys":["$key"],"roleCatalogAware":true}"""))
            .andExpect(status().isOk)
        mockMvc.perform(patch(legacyPath).cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"roleSlots":{"player":1,"$key":0}}"""))
            .andExpect(status().isOk)
        mockMvc.perform(put("$legacyPath/availability/me").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"status":"available","roleKeys":["player"]}"""))
            .andExpect(status().isConflict)
        mockMvc.perform(put("$legacyPath/availability/me").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"status":"unknown","roleCatalogAware":true}"""))
            .andExpect(status().isOk)
        mockMvc.perform(put("$legacyPath/availability/me").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"status":"available","roleKeys":["player"]}"""))
            .andExpect(status().isOk)
        mockMvc.perform(patch("$catalogA/$key").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""{"label":"Photo"}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.$key.label").value("Photo"))
        mockMvc.perform(post("$catalogA/$key/archive").cookie(cookie).with(csrf()))
            .andExpect(status().isOk).andExpect(jsonPath("$.$key.archived").value(true))
        mockMvc.perform(get(eventPath).cookie(cookie)).andExpect(status().isOk)
            .andExpect(jsonPath("$.roleCatalog.$key.label").value("Photo"))
            .andExpect(jsonPath("$.roleCatalog.$key.emoji").value("📸"))
            .andExpect(jsonPath("$.roleSlots.$key").value(1))
        mockMvc.perform(patch(eventPath).cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""{"roleSlots":{"$key":2}}"""))
            .andExpect(status().isBadRequest)
        mockMvc.perform(patch(eventPath).cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""{"roleSlots":{"player":1}}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.roleSlots.$key").value(1))
        mockMvc.perform(post("$eventPath/actions/open-availability").cookie(cookie).with(csrf()))
            .andExpect(status().isOk)
        mockMvc.perform(put("$eventPath/availability/me").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"status":"available","roleKeys":["$key"],"roleCatalogAware":true}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.roleKeys[0]").value(key))
        mockMvc.perform(put("$eventPath/availability/me").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"status":"available","roleKeys":["player"]}"""))
            .andExpect(status().isConflict)
        mockMvc.perform(get("$eventPath/availability/me").cookie(cookie)).andExpect(status().isOk)
            .andExpect(jsonPath("$.roleKeys[0]").value(key))
        // A custom role uses the event candidate pool and can be assigned and drawn after archiving.
        val summary = mapper.readTree(mockMvc.perform(get("$eventPath/availability/summary").cookie(cookie))
            .andExpect(status().isOk).andReturn().response.contentAsString)
        val customCandidates = summary.get("roles").single { it.get("roleKey").asText() == key }.get("candidates")
        val participantId = customCandidates.single { it.get("isCandidate").asBoolean() }.get("participantId").asText()
        mockMvc.perform(put("$eventPath/composition/slots/$key/0").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"participantId":"$participantId"}"""))
            .andExpect(status().isOk)
        mockMvc.perform(patch(eventPath).cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""{"roleSlots":{"player":0,"$key":1}}"""))
            .andExpect(status().isOk)
        val draw = mapper.readTree(mockMvc.perform(post("$eventPath/composition/draw").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"mode":"full"}"""))
            .andExpect(status().isOk).andReturn().response.contentAsString)
        assertEquals(key, draw.get("steps").single().get("roleKey").asText())
        assertEquals(participantId, draw.get("steps").single().get("selectedParticipantId").asText())
        mockMvc.perform(post("$eventPath/composition/validate").cookie(cookie).with(csrf())).andExpect(status().isOk)
        val statistics = mapper.readTree(mockMvc.perform(get("/v1/seasons/$seasonA/statistics").cookie(cookie))
            .andExpect(status().isOk).andReturn().response.contentAsString)
        val row = statistics.get("rows").single { it.get("participantId").asText() == participantId }
        assertEquals("Photo", statistics.get("roleCatalog").get(key).get("label").asText())
        assertEquals(1, row.get("roleCounts").get(key).get("dispos").asInt())
        assertEquals(1, row.get("roleCounts").get(key).get("selections").asInt())
        assertEquals(1, row.get("activityTotal").get("selections").asInt())
        assertEquals(0, row.get("annual").get("totalJeu").get("selections").asInt())
        val auditCount = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM audit_events WHERE troupe_id = ? AND action_type LIKE 'TROUPE_ROLE_%'", Int::class.java, UUID.fromString(groupA))
        assertEquals(3, auditCount)
        val eventId = UUID.fromString(event.get("id").asText())
        fun auditedLabel(action: String): String {
            val metadata = jdbcTemplate.queryForObject(
                "SELECT metadata_json FROM audit_events WHERE event_id = ? AND action_type = ?",
                String::class.java, eventId, action,
            )
            return mapper.readTree(metadata).get("roleLabels").get(key).asText()
        }
        assertEquals("Photographe", auditedLabel("EVENT_CREATED"))
        assertEquals("Photo", auditedLabel("COMPOSITION_DRAW_COMPLETED"))
        mockMvc.perform(patch("$catalogA/$key").cookie(cookie).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("""{"label":"Image","emoji":"🎥"}"""))
            .andExpect(status().isOk).andExpect(jsonPath("$.$key.label").value("Image"))
            .andExpect(jsonPath("$.$key.emoji").value("🎥"))
        mockMvc.perform(get(eventPath).cookie(cookie)).andExpect(status().isOk)
            .andExpect(jsonPath("$.roleCatalog.$key.emoji").value("🎥"))
        assertEquals("Photographe", auditedLabel("EVENT_CREATED"))
        assertEquals("Photo", auditedLabel("COMPOSITION_DRAW_COMPLETED"))
    }

    @Test
    fun `POST creates troupe with system V1 draw formula seeded`() {
        val cookie =
            TestAuthSupport.sessionCookieFromGoogleSignIn(
                mockMvc,
                googleIdTokenService,
                "sub-create-troupe-draw-seed",
            )

        val createBody =
            mockMvc
                .perform(
                    post("/v1/troupes")
                        .cookie(cookie)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""{"name":"Troupe Draw Seed"}"""),
                ).andExpect(status().isCreated)
                .andReturn()
                .response
                .contentAsString

        val troupeId = UUID.fromString(mapper.readTree(createBody).get("id").asText())
        val systemFormula =
            drawFormulaRepository
                .findById(DrawFormulaIds.systemV1(troupeId))
                .orElseThrow()

        assertEquals(DrawFormulaIds.systemV1(troupeId), systemFormula.id)
        assertEquals(troupeId, systemFormula.troupeId)
        assertTrue(systemFormula.isSystem)
        assertEquals(DrawFormulaStatus.PUBLISHED, systemFormula.status)
        assertEquals(DrawFormulaSeedConstants.SYSTEM_V1_NAME, systemFormula.name)
        assertEquals(DrawFormulaSeedConstants.SYSTEM_V1_FACTOR_CONFIG, systemFormula.factorConfig)
    }

    @Test
    fun `seed troupe has join policy OPEN and isDemo false after migration`() {
        val seed = troupeRepository.findById(seedTroupeId).orElseThrow()
        assertEquals(TroupeJoinPolicy.OPEN, seed.joinPolicy)
        assertEquals(false, seed.isDemo)
    }

    @Test
    fun `POST allocates slug suffix when seed slug collides`() {
        val cookie =
            TestAuthSupport.sessionCookieFromGoogleSignIn(
                mockMvc,
                googleIdTokenService,
                "sub-create-troupe-2",
            )
        val seedSlug = troupeRepository.findById(seedTroupeId).orElseThrow().slug
        assertEquals("les-improbots", seedSlug)

        mockMvc
            .perform(
                post("/v1/troupes")
                    .cookie(cookie)
                    .with(csrf())
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"name":"Les Improbots"}"""),
            ).andExpect(status().isCreated)
            .andExpect(jsonPath("$.slug").value("les-improbots-2"))
    }

    @Test
    fun `POST rejects blank name`() {
        val cookie =
            TestAuthSupport.sessionCookieFromGoogleSignIn(
                mockMvc,
                googleIdTokenService,
                "sub-create-troupe-3",
            )

        mockMvc
            .perform(
                post("/v1/troupes")
                    .cookie(cookie)
                    .with(csrf())
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"name":"   "}"""),
            ).andExpect(status().isBadRequest)

        mockMvc
            .perform(get("/v1/troupes").cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.length()").value(0))
    }

    @Test
    fun `POST without session returns unauthorized`() {
        mockMvc
            .perform(
                post("/v1/troupes")
                    .with(csrf())
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"name":"Sans session"}"""),
            ).andExpect(status().isUnauthorized)
    }

    @Test
    fun `POST requires csrf`() {
        val cookie =
            TestAuthSupport.sessionCookieFromGoogleSignIn(
                mockMvc,
                googleIdTokenService,
                "sub-create-troupe-csrf",
            )

        mockMvc
            .perform(
                post("/v1/troupes")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"name":"Sans CSRF"}"""),
            ).andExpect(status().isForbidden)

        mockMvc
            .perform(get("/v1/troupes").cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.length()").value(0))
    }

    @Test
    fun `POST rejects name that does not slugify`() {
        val cookie =
            TestAuthSupport.sessionCookieFromGoogleSignIn(
                mockMvc,
                googleIdTokenService,
                "sub-create-troupe-4",
            )

        mockMvc
            .perform(
                post("/v1/troupes")
                    .cookie(cookie)
                    .with(csrf())
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"name":"!!!"}"""),
            ).andExpect(status().isBadRequest)

        mockMvc
            .perform(get("/v1/troupes").cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.length()").value(0))
    }
}
