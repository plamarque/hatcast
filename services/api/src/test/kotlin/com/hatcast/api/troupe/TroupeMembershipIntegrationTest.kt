package com.hatcast.api.troupe

import com.hatcast.api.auth.GoogleIdTokenService
import com.hatcast.api.auth.IdpIdTokenVerifier
import com.hatcast.api.event.EventEntity
import com.hatcast.api.event.EventRepository
import com.hatcast.api.participant.ParticipantStatus
import com.hatcast.api.participant.SeasonParticipantEntity
import com.hatcast.api.participant.SeasonParticipantRemovalSource
import com.hatcast.api.participant.SeasonParticipantRepository
import com.hatcast.api.season.SeasonEntity
import com.hatcast.api.season.SeasonRepository
import com.hatcast.api.support.TestAuthSupport
import com.hatcast.api.user.UserRepository
import com.fasterxml.jackson.databind.JsonNode
import com.fasterxml.jackson.databind.ObjectMapper
import jakarta.persistence.EntityManagerFactory
import jakarta.servlet.http.Cookie
import org.hibernate.SessionFactory
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNotNull
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.whenever
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.mock.mockito.MockBean
import org.springframework.http.MediaType
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.content
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.header
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import java.time.Instant
import java.util.UUID

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class TroupeMembershipIntegrationTest {
    @Autowired
    private lateinit var mockMvc: MockMvc

    @Autowired
    private lateinit var troupeRepository: TroupeRepository

    @Autowired
    private lateinit var membershipRepository: TroupeMembershipRepository

    @Autowired
    private lateinit var userRepository: UserRepository

    @Autowired
    private lateinit var seasonRepository: SeasonRepository

    @Autowired
    private lateinit var eventRepository: EventRepository

    @Autowired
    private lateinit var seasonParticipantRepository: SeasonParticipantRepository

    @Autowired
    private lateinit var entityManagerFactory: EntityManagerFactory

    @MockBean
    private lateinit var googleIdTokenService: GoogleIdTokenService

    @MockBean
    private lateinit var idpIdTokenVerifier: IdpIdTokenVerifier

    private val seedTroupeId: UUID = UUID.fromString("a0000001-0000-4000-8000-000000000001")
    private val seedSeasonId: UUID = UUID.fromString("b0000001-0000-4000-8000-000000000001")
    private val seedSeasonSlug = "les-improbots-2026-2027"
    private val mapper = ObjectMapper()

    @Test
    fun `portraits are available to active members without administrative details`() {
        val member = signInAndJoin("sub-portraits", "portraits@example.com", "Portrait Test")
        val outsider = TestAuthSupport.sessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, "sub-portrait-outsider")
        val url = "/v1/troupes/$seedTroupeId/portraits"
        mockMvc.perform(get(url).cookie(outsider)).andExpect(status().isForbidden)
        mockMvc.perform(get(url).cookie(member))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$[*].displayName").isNotEmpty)
            .andExpect(jsonPath("$[*].email").doesNotExist())
            .andExpect(jsonPath("$[*].baselineRole").doesNotExist())
        mockMvc.perform(get("/v1/troupes/$seedTroupeId/members").cookie(member))
            .andExpect(status().isForbidden)
    }

    @Test
    fun `join seed troupe is idempotent and lists membership troupes only`() {
        val cookie = TestAuthSupport.sessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, "sub-membership-1")

        mockMvc
            .perform(get("/v1/troupes").cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.length()").value(0))

        mockMvc
            .perform(
                post("/v1/troupes/$seedTroupeId/memberships/me")
                    .cookie(cookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.status").value("ACTIVE"))
            .andExpect(jsonPath("$.baselineRole").value("MEMBER"))
            .andExpect(jsonPath("$.displayName").exists())

        mockMvc
            .perform(
                post("/v1/troupes/$seedTroupeId/memberships/me")
                    .cookie(cookie)
                    .with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(get("/v1/troupes").cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$.[0].id").value(seedTroupeId.toString()))
            .andExpect(jsonPath("$.[0].slug").value("les-improbots"))
            .andExpect(jsonPath("$.[0].joinPolicy").value("OPEN"))
            .andExpect(jsonPath("$.[0].isDemo").value(false))
            .andExpect(jsonPath("$.[0].membership.status").value("ACTIVE"))
            .andExpect(jsonPath("$.[0].membership.baselineRole").value("MEMBER"))

        val user = userRepository.findByGoogleSub("sub-membership-1")!!
        val membership = membershipRepository.findByTroupe_IdAndUser_Id(seedTroupeId, user.id)!!
        val participants =
            seasonParticipantRepository.findBySeason_IdAndTroupeMembership_IdIn(
                seedSeasonId,
                listOf(membership.id),
            )
        assertEquals(1, participants.size)
        assertEquals(ParticipantStatus.ACTIVE, participants.single().status)
    }

    @Test
    fun `troupe admin add enrolls the member in the troupe season`() {
        val adminCookie = signInAndJoin("sub-admin-add-season", "admin-add-season@example.com", "Season Admin")
        promoteSeedMemberToAdmin("sub-admin-add-season")
        signIn("sub-member-add-season", "member-add-season@example.com", "Season Member")

        mockMvc
            .perform(
                post("/v1/troupes/$seedTroupeId/members")
                    .cookie(adminCookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"email":"member-add-season@example.com"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)

        val member = userRepository.findByGoogleSub("sub-member-add-season")!!
        val membership = membershipRepository.findByTroupe_IdAndUser_Id(seedTroupeId, member.id)!!
        val participant =
            seasonParticipantRepository.findBySeason_IdAndTroupeMembership_Id(seedSeasonId, membership.id)
                ?: error("Admin member add must synchronize the season participant")
        assertEquals(ParticipantStatus.ACTIVE, participant.status)

        seasonParticipantRepository.delete(participant)
        seasonParticipantRepository.flush()

        mockMvc
            .perform(
                post("/v1/troupes/$seedTroupeId/members")
                    .cookie(adminCookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"email":"member-add-season@example.com"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)

        assertNotNull(
            seasonParticipantRepository.findBySeason_IdAndTroupeMembership_Id(seedSeasonId, membership.id),
            "Re-adding an active member must heal a missing season participant",
        )
    }

    @Test
    fun `troupe list returns batched member and upcoming counts for two troupes`() {
        val cookie = signIn("sub-troupe-list-two", "troupe-list-two@example.com", "Two Troupes")
        TestAuthSupport.joinSeedTroupe(mockMvc, cookie, seedTroupeId)

        val otherTroupe =
            troupeRepository.save(
                TroupeEntity(
                    id = UUID.randomUUID(),
                    name = "List Counts Other",
                    slug = "list-counts-other-${UUID.randomUUID().toString().take(8)}",
                ),
            )
        val user = userRepository.findByGoogleSub("sub-troupe-list-two")!!
        membershipRepository.save(
            TroupeMembershipEntity(
                troupe = otherTroupe,
                user = user,
                status = TroupeMembershipStatus.ACTIVE,
                baselineRole = TroupeBaselineRole.MEMBER,
                displayName = "Two Troupes",
            ),
        )
        val season =
            seasonRepository.save(
                SeasonEntity(
                    troupe = otherTroupe,
                    slug = "list-counts-season-${UUID.randomUUID().toString().take(8)}",
                    title = "List counts season",
                ),
            )
        eventRepository.save(
            EventEntity(
                season = season,
                title = "Upcoming for list",
                slug = "upcoming-for-list",
                startsAt = Instant.parse("2030-06-15T18:00:00Z"),
            ),
        )
        seasonParticipantRepository.save(
            SeasonParticipantEntity(
                season = season,
                displayName = "Two Troupes",
                normalizedEmail = requireNotNull(user.email).lowercase(),
                user = user,
                status = ParticipantStatus.ACTIVE,
            ),
        )

        mockMvc
            .perform(get("/v1/troupes").cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.length()").value(2))
            .andExpect(
                jsonPath("$.[?(@.slug == 'les-improbots')].upcomingEventCount")
                    .value(org.hamcrest.Matchers.everyItem(org.hamcrest.Matchers.greaterThan(0))),
            )
            .andExpect(
                jsonPath("$.[?(@.slug == 'les-improbots')].activeMemberCount")
                    .value(org.hamcrest.Matchers.everyItem(org.hamcrest.Matchers.greaterThanOrEqualTo(1))),
            )
            .andExpect(
                jsonPath("$.[?(@.id == '${otherTroupe.id}')].activeMemberCount")
                    .value(org.hamcrest.Matchers.contains(1)),
            )
            .andExpect(
                jsonPath("$.[?(@.id == '${otherTroupe.id}')].upcomingEventCount")
                    .value(org.hamcrest.Matchers.contains(1)),
            )

        val outsider = signIn("sub-troupe-list-outsider", "outsider@example.com", "Outsider")
        mockMvc
            .perform(get("/v1/troupes").cookie(outsider))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.length()").value(0))
    }

    @Test
    fun `non member cannot list seasons for troupe`() {
        val cookie = TestAuthSupport.sessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, "sub-membership-2")

        mockMvc
            .perform(get("/v1/troupes/$seedTroupeId/seasons").cookie(cookie))
            .andExpect(status().isForbidden)
    }

    @Test
    fun `non member cannot access member only season event and permission routes`() {
        val cookie = TestAuthSupport.sessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, "sub-membership-4")

        mockMvc
            .perform(get("/v1/troupes/$seedTroupeId/seasons/by-slug/$seedSeasonSlug").cookie(cookie))
            .andExpect(status().isForbidden)

        mockMvc
            .perform(get("/v1/seasons/$seedSeasonId/events").cookie(cookie))
            .andExpect(status().isForbidden)

        mockMvc
            .perform(get("/v1/seasons/$seedSeasonId/permissions/me").cookie(cookie))
            .andExpect(status().isForbidden)
    }

    @Test
    fun `membership lookup returns not found for non member`() {
        val cookie = TestAuthSupport.sessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, "sub-membership-5")

        mockMvc
            .perform(get("/v1/troupes/$seedTroupeId/memberships/me").cookie(cookie))
            .andExpect(status().isNotFound)
    }

    @Test
    fun `direct join succeeds for OPEN non-seed troupe`() {
        val cookie = TestAuthSupport.sessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, "sub-membership-6")
        val otherTroupeId = UUID.randomUUID()
        troupeRepository.save(
            TroupeEntity(
                id = otherTroupeId,
                name = "Open ${otherTroupeId.toString().take(8)}",
                slug = "open-${otherTroupeId.toString().take(8)}",
                joinPolicy = TroupeJoinPolicy.OPEN,
            ),
        )

        mockMvc
            .perform(
                post("/v1/troupes/$otherTroupeId/memberships/me")
                    .cookie(cookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.status").value("ACTIVE"))
            .andExpect(jsonPath("$.baselineRole").value("MEMBER"))
    }

    @Test
    fun `direct join returns 403 for INVITE_ONLY troupe`() {
        val cookie = TestAuthSupport.sessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, "sub-membership-invite")
        val closedTroupeId = UUID.randomUUID()
        troupeRepository.save(
            TroupeEntity(
                id = closedTroupeId,
                name = "Closed ${closedTroupeId.toString().take(8)}",
                slug = "closed-${closedTroupeId.toString().take(8)}",
                joinPolicy = TroupeJoinPolicy.INVITE_ONLY,
            ),
        )

        mockMvc
            .perform(
                post("/v1/troupes/$closedTroupeId/memberships/me")
                    .cookie(cookie)
                    .with(csrf()),
            ).andExpect(status().isForbidden)
    }

    @Test
    fun `demo self-join enrolls active season participant`() {
        val cookie = TestAuthSupport.sessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, "sub-demo-join-1")
        val demoTroupeId = UUID.randomUUID()
        val demoTroupe =
            troupeRepository.save(
                TroupeEntity(
                    id = demoTroupeId,
                    name = "Démo test",
                    slug = "demo-join-${demoTroupeId.toString().take(8)}",
                    joinPolicy = TroupeJoinPolicy.OPEN,
                    isDemo = true,
                ),
            )
        val season =
            seasonRepository.save(
                SeasonEntity(
                    troupe = demoTroupe,
                    slug = "demo-season-${demoTroupeId.toString().take(8)}",
                    title = "Saison démo",
                    isActive = true,
                ),
            )

        mockMvc
            .perform(
                post("/v1/troupes/$demoTroupeId/memberships/me")
                    .cookie(cookie)
                    .with(csrf()),
            ).andExpect(status().isOk)

        val user = userRepository.findByGoogleSub("sub-demo-join-1")!!
        val membership = membershipRepository.findByTroupe_IdAndUser_Id(demoTroupeId, user.id)!!
        val participants =
            seasonParticipantRepository.findBySeason_IdAndTroupeMembership_IdIn(
                season.id,
                listOf(membership.id),
            )
        assertEquals(1, participants.size)
        assertEquals(ParticipantStatus.ACTIVE, participants.single().status)
        assertEquals(membership.id, participants.single().troupeMembership?.id)
    }

    @Test
    fun `self-join on flyway demo troupe enrolls saison 2026-2027 participant`() {
        val demoId = UUID.fromString("a0000001-0000-4000-8000-000000000099")
        val demoSeasonId = UUID.fromString("b0000001-0000-4000-8000-000000000099")
        val cookie =
            TestAuthSupport.sessionCookieFromGoogleSignIn(
                mockMvc,
                googleIdTokenService,
                "sub-bootstrap-demo-join",
            )

        mockMvc
            .perform(
                post("/v1/troupes/$demoId/memberships/me")
                    .cookie(cookie)
                    .with(csrf()),
            ).andExpect(status().isOk)

        val user = userRepository.findByGoogleSub("sub-bootstrap-demo-join")!!
        val membership = membershipRepository.findByTroupe_IdAndUser_Id(demoId, user.id)!!
        val participants =
            seasonParticipantRepository.findBySeason_IdAndTroupeMembership_IdIn(
                demoSeasonId,
                listOf(membership.id),
            )
        assertEquals(1, participants.size)
        assertEquals(ParticipantStatus.ACTIVE, participants.single().status)
        assertEquals(
            "saison-2026-2027",
            seasonRepository.findById(demoSeasonId).orElseThrow().slug,
        )
    }

    @Test
    fun `join seed troupe requires csrf`() {
        val cookie = TestAuthSupport.sessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, "sub-membership-7")

        mockMvc
            .perform(
                post("/v1/troupes/$seedTroupeId/memberships/me")
                    .cookie(cookie),
            ).andExpect(status().isForbidden)
    }

    @Test
    fun `member can list seasons after join`() {
        val cookie = TestAuthSupport.sessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, "sub-membership-3")
        TestAuthSupport.joinSeedTroupe(mockMvc, cookie, seedTroupeId)

        mockMvc
            .perform(get("/v1/troupes/$seedTroupeId/seasons?page=0&size=5").cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.content").isArray)
    }

    @Test
    fun `member can patch own display name via memberships me`() {
        val cookie = signInAndJoin("sub-self-pseudo-1", "self-pseudo-1@example.com", "Self Pseudo")

        mockMvc
            .perform(
                patch("/v1/troupes/$seedTroupeId/memberships/me")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"displayName":"  Patou  "}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.displayName").value("Patou"))
            .andExpect(jsonPath("$.status").value("ACTIVE"))
            .andExpect(jsonPath("$.baselineRole").value("MEMBER"))

        mockMvc
            .perform(get("/v1/troupes/$seedTroupeId/memberships/me").cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.displayName").value("Patou"))
    }

    @Test
    fun `empty display name on self patch returns 400`() {
        val cookie = signInAndJoin("sub-self-pseudo-empty", "self-pseudo-empty@example.com", "Self Empty")

        mockMvc
            .perform(
                patch("/v1/troupes/$seedTroupeId/memberships/me")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"displayName":"   "}""")
                    .with(csrf()),
            ).andExpect(status().isBadRequest)

        mockMvc
            .perform(get("/v1/troupes/$seedTroupeId/memberships/me").cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.displayName").value("Self Empty"))
    }

    @Test
    fun `display name longer than 255 on self patch returns 400`() {
        val cookie = signInAndJoin("sub-self-pseudo-long", "self-pseudo-long@example.com", "Self Long")
        val tooLong = "x".repeat(256)

        mockMvc
            .perform(
                patch("/v1/troupes/$seedTroupeId/memberships/me")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"displayName":"$tooLong"}""")
                    .with(csrf()),
            ).andExpect(status().isBadRequest)
    }

    @Test
    fun `non member cannot patch own membership display name`() {
        val cookie = TestAuthSupport.sessionCookieFromGoogleSignIn(
            mockMvc,
            googleIdTokenService,
            "sub-self-pseudo-nonmember",
        )

        mockMvc
            .perform(
                patch("/v1/troupes/$seedTroupeId/memberships/me")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"displayName":"Hacker"}""")
                    .with(csrf()),
            ).andExpect(status().isForbidden)
    }

    @Test
    fun `self patch display name syncs account pseudo across active troupes`() {
        val troupeBId = UUID.randomUUID()
        val troupeB =
            troupeRepository.save(
                TroupeEntity(
                    id = troupeBId,
                    name = "Other ${troupeBId.toString().take(8)}",
                    slug = "other-${troupeBId.toString().take(8)}",
                ),
            )
        val cookie = signIn("sub-self-pseudo-cross", "self-pseudo-cross@example.com", "Cross User")
        val user = userRepository.findByGoogleSub("sub-self-pseudo-cross")!!
        TestAuthSupport.joinSeedTroupe(mockMvc, cookie, seedTroupeId)
        membershipRepository.save(
            TroupeMembershipEntity(
                troupe = troupeB,
                user = user,
                status = TroupeMembershipStatus.ACTIVE,
                baselineRole = TroupeBaselineRole.MEMBER,
                displayName = "Troupe B Name",
            ),
        )

        mockMvc
            .perform(
                patch("/v1/troupes/$seedTroupeId/memberships/me")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"displayName":"Troupe A Name"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.displayName").value("Troupe A Name"))

        val troupeBMembership = membershipRepository.findByTroupe_IdAndUser_Id(troupeBId, user.id)!!
        org.junit.jupiter.api.Assertions.assertEquals("Troupe A Name", troupeBMembership.displayName)
        org.junit.jupiter.api.Assertions.assertEquals(
            "Troupe A Name",
            userRepository.findById(user.id).orElseThrow().memberDisplayName,
        )
    }

    @Test
    fun `self patch ignores role and status fields`() {
        val cookie = signInAndJoin("sub-self-pseudo-fields", "self-pseudo-fields@example.com", "Self Fields")

        mockMvc
            .perform(
                patch("/v1/troupes/$seedTroupeId/memberships/me")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {
                          "displayName":"Updated Name",
                          "baselineRole":"TROUPE_ADMIN",
                          "status":"INACTIVE"
                        }
                        """.trimIndent(),
                    ).with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.displayName").value("Updated Name"))
            .andExpect(jsonPath("$.status").value("ACTIVE"))
            .andExpect(jsonPath("$.baselineRole").value("MEMBER"))
    }

    @Test
    fun `list members does not N+1 user email`() {
        val fixture = createN1GuardTroupe("n1-list", memberCount = 8)
        val stats = hibernateStats()
        stats.clear()

        val response =
            mockMvc
                .perform(
                    get("/v1/troupes/${fixture.troupeId}/members")
                        .param("page", "0")
                        .param("size", "25")
                        .cookie(fixture.adminCookie),
                ).andExpect(status().isOk)
                .andReturn()

        val content = mapper.readTree(response.response.contentAsString).get("content")
        assertEquals(9, content.size())
        assertTrue(content.all { !it.get("email").asText().isNullOrBlank() })
        assertTrue(content.all { it.get("userSlug").asText().isNotBlank() })
        // Baseline (2026-05-29, H2, 9 members via GET): auth lookup + count + id page + batch JOIN FETCH users.
        // N+1 would add one SELECT per member (~11+ total); cap at 6 leaves headroom without masking regression.
        assertTrue(
            stats.prepareStatementCount <= 6,
            "expected batched user fetch, got ${stats.prepareStatementCount} SQL statements",
        )
    }

    @Test
    fun `export members csv does not N+1 user email`() {
        val fixture = createN1GuardTroupe("n1-export", memberCount = 8)
        val stats = hibernateStats()
        stats.clear()

        val response =
            mockMvc
                .perform(get("/v1/troupes/${fixture.troupeId}/members/export").cookie(fixture.adminCookie))
                .andExpect(status().isOk)
                .andExpect(content().contentTypeCompatibleWith("text/csv"))
                .andReturn()

        val exportedCsv = response.response.contentAsString
        assertTrue(exportedCsv.contains("email,displayName,baselineRole,status"))
        assertTrue(exportedCsv.contains("n1-export-member-0@example.com"))
        // Baseline mirrors the list endpoint: authorization + ID page/count + one JOIN FETCH user batch.
        assertTrue(
            stats.prepareStatementCount <= 6,
            "expected batched export user fetch, got ${stats.prepareStatementCount} SQL statements",
        )
    }

    @Test
    fun `troupe admin can list add update and deactivate members`() {
        val adminCookie = signInAndJoin("sub-admin-members-1", "admin-members-1@example.com", "Admin Members")
        promoteSeedMemberToAdmin("sub-admin-members-1")
        signIn("sub-target-members-1", "target-members-1@example.com", "Target Member")

        val addResult =
            mockMvc
                .perform(
                    post("/v1/troupes/$seedTroupeId/members")
                        .cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                            """
                            {
                              "email": " TARGET-MEMBERS-1@example.com ",
                              "displayName": "Pseudo cible"
                            }
                            """.trimIndent(),
                        ).with(csrf()),
                ).andExpect(status().isOk)
                .andExpect(jsonPath("$.email").value("target-members-1@example.com"))
                .andExpect(jsonPath("$.displayName").value("Pseudo cible"))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.baselineRole").value("MEMBER"))
                .andReturn()

        val membershipId = UUID.fromString(mapper.readTree(addResult.response.contentAsString).path("id").asText())

        assertEquals("target-members-1@example.com", findMemberInAdminList(adminCookie, "target-members-1@example.com").get("email").asText())

        mockMvc
            .perform(
                patch("/v1/troupes/$seedTroupeId/members/$membershipId")
                    .cookie(adminCookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"displayName":"Pseudo modifié","baselineRole":"TROUPE_ADMIN"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.displayName").value("Pseudo modifié"))
            .andExpect(jsonPath("$.baselineRole").value("TROUPE_ADMIN"))

        mockMvc
            .perform(
                delete("/v1/troupes/$seedTroupeId/members/$membershipId")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)

        assertEquals(
            "INACTIVE",
            findMemberInAdminList(adminCookie, "target-members-1@example.com").get("status").asText(),
        )
    }

    @Test
    fun `non admin member cannot manage members or create seasons`() {
        val cookie = signInAndJoin("sub-ordinary-members-1", "ordinary-members-1@example.com", "Ordinary Member")

        mockMvc
            .perform(get("/v1/troupes/$seedTroupeId/members").cookie(cookie))
            .andExpect(status().isForbidden)

        mockMvc
            .perform(
                post("/v1/troupes/$seedTroupeId/seasons")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"title":"Forbidden season"}""")
                    .with(csrf()),
            ).andExpect(status().isForbidden)
    }

    private val platformAdminEmail = "platform-members-admin@hatcast.test"
    private val platformAdminGoogleSub = "sub-platform-troupe-nav"

    @Test
    fun `platform admin can patch troupe join policy`() {
        val cookie =
            TestAuthSupport.sessionCookieFromGoogleSignIn(
                mockMvc,
                googleIdTokenService,
                platformAdminGoogleSub,
                email = platformAdminEmail,
                name = "Platform Join Policy",
            )
        val troupeId = UUID.randomUUID()
        troupeRepository.save(
            TroupeEntity(
                id = troupeId,
                name = "Policy ${troupeId.toString().take(8)}",
                slug = "policy-${troupeId.toString().take(8)}",
                joinPolicy = TroupeJoinPolicy.OPEN,
            ),
        )

        mockMvc
            .perform(
                patch("/v1/admin/troupes/$troupeId")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"joinPolicy":"INVITE_ONLY"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.joinPolicy").value("INVITE_ONLY"))
            .andExpect(jsonPath("$.isDemo").value(false))
    }

    @Test
    fun `troupe admin cannot patch join policy without platform admin`() {
        val cookie = signInAndJoin("sub-troupe-admin-policy", "troupe-admin-policy@example.com", "Troupe Admin Policy")
        promoteSeedMemberToAdmin("sub-troupe-admin-policy")

        mockMvc
            .perform(
                patch("/v1/admin/troupes/$seedTroupeId")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"joinPolicy":"INVITE_ONLY"}""")
                    .with(csrf()),
            ).andExpect(status().isForbidden)
    }

    @Test
    fun `OPEN to INVITE_ONLY preserves active member count`() {
        val platformCookie =
            TestAuthSupport.sessionCookieFromGoogleSignIn(
                mockMvc,
                googleIdTokenService,
                platformAdminGoogleSub,
                email = platformAdminEmail,
                name = "Platform Preserve",
            )
        val troupeId = UUID.randomUUID()
        val troupe =
            troupeRepository.save(
                TroupeEntity(
                    id = troupeId,
                    name = "Preserve ${troupeId.toString().take(8)}",
                    slug = "preserve-${troupeId.toString().take(8)}",
                    joinPolicy = TroupeJoinPolicy.OPEN,
                ),
            )
        val user = userRepository.findByGoogleSub(platformAdminGoogleSub)!!
        membershipRepository.save(
            TroupeMembershipEntity(
                troupe = troupe,
                user = user,
                status = TroupeMembershipStatus.ACTIVE,
                baselineRole = TroupeBaselineRole.MEMBER,
                displayName = "Platform Preserve",
            ),
        )
        fun activeMemberCount() =
            membershipRepository
                .countActiveMembersByTroupeIds(listOf(troupeId))
                .firstOrNull()
                ?.memberCount ?: 0L
        val countBefore = activeMemberCount()

        mockMvc
            .perform(
                patch("/v1/admin/troupes/$troupeId")
                    .cookie(platformCookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"joinPolicy":"INVITE_ONLY"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)

        assertEquals(countBefore, activeMemberCount())
    }

    @Test
    fun `platform admin can manage members without troupe admin role`() {
        val cookie =
            TestAuthSupport.sessionCookieFromGoogleSignIn(
                mockMvc,
                googleIdTokenService,
                platformAdminGoogleSub,
                email = platformAdminEmail,
                name = "Platform Admin",
            )

        mockMvc
            .perform(get("/v1/auth/me").cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.platformAdmin").value(true))

        mockMvc
            .perform(get("/v1/troupes/$seedTroupeId/members").cookie(cookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.content").isArray)
    }

    @Test
    fun `last active troupe admin cannot be demoted or deactivated`() {
        val troupeId = UUID.randomUUID()
        val cookie = signIn("sub-last-admin-1", "last-admin-1@example.com", "Last Admin")
        val troupe =
            troupeRepository.save(
                TroupeEntity(
                    id = troupeId,
                    name = "Guard ${troupeId.toString().take(8)}",
                    slug = "guard-${troupeId.toString().take(8)}",
                ),
            )
        val user = userRepository.findByGoogleSub("sub-last-admin-1")!!
        val membership =
            membershipRepository.save(
                TroupeMembershipEntity(
                    troupe = troupe,
                    user = user,
                    status = TroupeMembershipStatus.ACTIVE,
                    baselineRole = TroupeBaselineRole.TROUPE_ADMIN,
                    displayName = "Last Admin",
                ),
            )

        mockMvc
            .perform(
                patch("/v1/troupes/$troupeId/members/${membership.id}")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"baselineRole":"MEMBER"}""")
                    .with(csrf()),
            ).andExpect(status().isConflict)

        mockMvc
            .perform(
                delete("/v1/troupes/$troupeId/members/${membership.id}")
                    .cookie(cookie)
                    .with(csrf()),
            ).andExpect(status().isConflict)
    }

    @Test
    fun `last active troupe admin cannot be demoted via add member`() {
        val troupeId = UUID.randomUUID()
        val cookie = signIn("sub-last-admin-add-1", "last-admin-add-1@example.com", "Last Admin Add")
        val troupe =
            troupeRepository.save(
                TroupeEntity(
                    id = troupeId,
                    name = "Guard Add ${troupeId.toString().take(8)}",
                    slug = "guard-add-${troupeId.toString().take(8)}",
                ),
            )
        val user = userRepository.findByGoogleSub("sub-last-admin-add-1")!!
        membershipRepository.save(
            TroupeMembershipEntity(
                troupe = troupe,
                user = user,
                status = TroupeMembershipStatus.ACTIVE,
                baselineRole = TroupeBaselineRole.TROUPE_ADMIN,
                displayName = "Last Admin Add",
            ),
        )

        mockMvc
            .perform(
                post("/v1/troupes/$troupeId/members")
                    .cookie(cookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"email":"last-admin-add-1@example.com","baselineRole":"MEMBER"}""")
                    .with(csrf()),
            ).andExpect(status().isConflict)
    }

    @Test
    fun `troupe admin can reactivate inactive member via add`() {
        val adminCookie = signInAndJoin("sub-reactivate-admin-1", "reactivate-admin-1@example.com", "Reactivate Admin")
        promoteSeedMemberToAdmin("sub-reactivate-admin-1")
        signIn("sub-reactivate-target-1", "reactivate-target-1@example.com", "Reactivate Target")
        val targetUser = userRepository.findByGoogleSub("sub-reactivate-target-1")!!
        val inactiveMembership =
            membershipRepository.save(
                TroupeMembershipEntity(
                    troupe = troupeRepository.findById(seedTroupeId).orElseThrow(),
                    user = targetUser,
                    status = TroupeMembershipStatus.INACTIVE,
                    baselineRole = TroupeBaselineRole.MEMBER,
                    displayName = "Inactive Target",
                ),
            )

        mockMvc
            .perform(
                post("/v1/troupes/$seedTroupeId/members")
                    .cookie(adminCookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"email":"reactivate-target-1@example.com","displayName":"Reactivated"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.id").value(inactiveMembership.id.toString()))
            .andExpect(jsonPath("$.status").value("ACTIVE"))
            .andExpect(jsonPath("$.displayName").value("Reactivated"))
            .andExpect(jsonPath("$.baselineRole").value("MEMBER"))
    }

    @Test
    fun `troupe admin can export and import members csv`() {
        val adminCookie = signInAndJoin("sub-csv-admin-1", "csv-admin-1@example.com", "CSV Admin")
        promoteSeedMemberToAdmin("sub-csv-admin-1")
        signIn("sub-csv-target-1", "csv-target-1@example.com", "CSV Target")
        signIn("sub-csv-target-2", "csv-target-2@example.com", "CSV Target 2")

        mockMvc
            .perform(
                post("/v1/troupes/$seedTroupeId/members")
                    .cookie(adminCookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"email":"csv-target-1@example.com","displayName":"Export Target"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)

        val exportResult =
            mockMvc
                .perform(get("/v1/troupes/$seedTroupeId/members/export").cookie(adminCookie))
                .andExpect(status().isOk)
                .andExpect(header().string("Content-Disposition", org.hamcrest.Matchers.containsString("attachment")))
                .andExpect(content().contentTypeCompatibleWith("text/csv"))
                .andReturn()

        val exportedCsv = exportResult.response.contentAsString
        assertTrue(exportedCsv.contains("email,displayName,baselineRole,status"))
        assertTrue(exportedCsv.contains("csv-target-1@example.com"))

        val importCsv =
            """
            email,displayName,baselineRole,status
            csv-target-1@example.com,Export Target Updated,MEMBER,active
            csv-target-2@example.com,Nouveau membre,MEMBER,active
            unknown-user@example.com,Missing,,active
            """.trimIndent()

        mockMvc
            .perform(
                multipart("/v1/troupes/$seedTroupeId/members/import")
                    .file(
                        org.springframework.mock.web.MockMultipartFile(
                            "file",
                            "members.csv",
                            "text/csv",
                            importCsv.toByteArray(),
                        ),
                    ).cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.summary.success").value(2))
            .andExpect(jsonPath("$.summary.error").value(1))
            .andExpect(jsonPath("$.rows[?(@.email == 'unknown-user@example.com')].code").value("USER_NOT_FOUND"))

        assertEquals(
            "Nouveau membre",
            findMemberInAdminList(adminCookie, "csv-target-2@example.com").get("displayName").asText(),
        )
        assertEquals(
            "Export Target Updated",
            findMemberInAdminList(adminCookie, "csv-target-1@example.com").get("displayName").asText(),
        )
        val firstMembership =
            membershipRepository.findByTroupe_IdAndUser_Id(
                seedTroupeId,
                userRepository.findFirstByEmailIgnoreCase("csv-target-1@example.com")!!.id,
            )!!
        val secondMembership =
            membershipRepository.findByTroupe_IdAndUser_Id(
                seedTroupeId,
                userRepository.findFirstByEmailIgnoreCase("csv-target-2@example.com")!!.id,
            )!!
        val participants =
            seasonParticipantRepository.findBySeason_IdAndTroupeMembership_IdIn(
                seedSeasonId,
                listOf(firstMembership.id, secondMembership.id),
            )
        assertEquals(2, participants.size)
        assertTrue(participants.all { it.status == ParticipantStatus.ACTIVE })
        assertEquals(
            "Export Target Updated",
            participants.single { it.troupeMembership?.id == firstMembership.id }.displayName,
        )
        assertEquals(
            "Nouveau membre",
            participants.single { it.troupeMembership?.id == secondMembership.id }.displayName,
        )
        assertEquals(
            setOf(firstMembership.id, secondMembership.id),
            participants.mapNotNull { it.troupeMembership?.id }.toSet(),
        )

        val firstParticipant =
            seasonParticipantRepository.findBySeason_IdAndTroupeMembership_Id(seedSeasonId, firstMembership.id)!!
        seasonParticipantRepository.delete(firstParticipant)
        seasonParticipantRepository.flush()
        importMembersCsv(
            adminCookie,
            """
            email,displayName,baselineRole,status
            csv-target-1@example.com,Export Target Updated,MEMBER,active
            """.trimIndent(),
            expectedOutcome = "SKIPPED",
        )
        assertNotNull(
            seasonParticipantRepository.findBySeason_IdAndTroupeMembership_Id(seedSeasonId, firstMembership.id),
            "An unchanged CSV row must heal a missing season participant",
        )

        val inactiveCsv =
            """
            email,displayName,baselineRole,status
            csv-target-2@example.com,Nouveau membre,MEMBER,inactive
            """.trimIndent()
        importMembersCsv(adminCookie, inactiveCsv)
        var secondParticipant =
            seasonParticipantRepository.findBySeason_IdAndTroupeMembership_Id(seedSeasonId, secondMembership.id)!!
        assertEquals(ParticipantStatus.REMOVED, secondParticipant.status)
        assertEquals(SeasonParticipantRemovalSource.MEMBERSHIP_INACTIVE, secondParticipant.removalSource)

        val activeCsv =
            """
            email,displayName,baselineRole,status
            csv-target-2@example.com,Nouveau membre,MEMBER,active
            """.trimIndent()
        importMembersCsv(adminCookie, activeCsv)
        secondParticipant =
            seasonParticipantRepository.findBySeason_IdAndTroupeMembership_Id(seedSeasonId, secondMembership.id)!!
        assertEquals(ParticipantStatus.ACTIVE, secondParticipant.status)

        secondParticipant.status = ParticipantStatus.REMOVED
        secondParticipant.removalSource = SeasonParticipantRemovalSource.SEASON_ADMIN
        secondParticipant.removedAt = Instant.now()
        seasonParticipantRepository.save(secondParticipant)
        val renamedActiveCsv =
            """
            email,displayName,baselineRole,status
            csv-target-2@example.com,Nouveau membre renommé,MEMBER,active
            """.trimIndent()
        importMembersCsv(adminCookie, renamedActiveCsv)
        secondParticipant =
            seasonParticipantRepository.findBySeason_IdAndTroupeMembership_Id(seedSeasonId, secondMembership.id)!!
        assertEquals(ParticipantStatus.REMOVED, secondParticipant.status)
        assertEquals(SeasonParticipantRemovalSource.SEASON_ADMIN, secondParticipant.removalSource)
    }

    @Test
    fun `non admin cannot export or import members csv`() {
        val cookie = signInAndJoin("sub-csv-ordinary-1", "csv-ordinary-1@example.com", "CSV Ordinary")

        mockMvc
            .perform(get("/v1/troupes/$seedTroupeId/members/export").cookie(cookie))
            .andExpect(status().isForbidden)

        mockMvc
            .perform(
                multipart("/v1/troupes/$seedTroupeId/members/import")
                    .file(
                        org.springframework.mock.web.MockMultipartFile(
                            "file",
                            "members.csv",
                            "text/csv",
                            "email\ntest@example.com\n".toByteArray(),
                        ),
                    ).cookie(cookie)
                    .with(csrf()),
            ).andExpect(status().isForbidden)
    }

    @Test
    fun `import duplicate email is idempotent update`() {
        val adminCookie = signInAndJoin("sub-csv-idempotent-1", "csv-idempotent-admin@example.com", "CSV Idempotent Admin")
        promoteSeedMemberToAdmin("sub-csv-idempotent-1")
        signIn("sub-csv-idempotent-target", "csv-idempotent-target@example.com", "CSV Idempotent Target")

        mockMvc
            .perform(
                post("/v1/troupes/$seedTroupeId/members")
                    .cookie(adminCookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"email":"csv-idempotent-target@example.com","displayName":"Original"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)

        val importCsv =
            """
            email,displayName,baselineRole,status
            csv-idempotent-target@example.com,Updated Name,MEMBER,active
            """.trimIndent()

        mockMvc
            .perform(
                multipart("/v1/troupes/$seedTroupeId/members/import")
                    .file(
                        org.springframework.mock.web.MockMultipartFile(
                            "file",
                            "members.csv",
                            "text/csv",
                            importCsv.toByteArray(),
                        ),
                    ).cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.summary.success").value(1))

        mockMvc
            .perform(
                multipart("/v1/troupes/$seedTroupeId/members/import")
                    .file(
                        org.springframework.mock.web.MockMultipartFile(
                            "file",
                            "members.csv",
                            "text/csv",
                            importCsv.toByteArray(),
                        ),
                    ).cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.summary.skipped").value(1))
    }

    @Test
    fun `last active troupe admin cannot be demoted via members csv import`() {
        val troupeId = UUID.randomUUID()
        val cookie = signIn("sub-last-admin-csv-1", "last-admin-csv-1@example.com", "Last Admin CSV")
        val troupe =
            troupeRepository.save(
                TroupeEntity(
                    id = troupeId,
                    name = "Guard CSV ${troupeId.toString().take(8)}",
                    slug = "guard-csv-${troupeId.toString().take(8)}",
                ),
            )
        val user = userRepository.findByGoogleSub("sub-last-admin-csv-1")!!
        membershipRepository.save(
            TroupeMembershipEntity(
                troupe = troupe,
                user = user,
                status = TroupeMembershipStatus.ACTIVE,
                baselineRole = TroupeBaselineRole.TROUPE_ADMIN,
                displayName = "Last Admin CSV",
            ),
        )

        val importCsv =
            """
            email,displayName,baselineRole,status
            last-admin-csv-1@example.com,Last Admin CSV,MEMBER,active
            """.trimIndent()

        mockMvc
            .perform(
                multipart("/v1/troupes/$troupeId/members/import")
                    .file(
                        org.springframework.mock.web.MockMultipartFile(
                            "file",
                            "members.csv",
                            "text/csv",
                            importCsv.toByteArray(),
                        ),
                    ).cookie(cookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.summary.error").value(1))
            .andExpect(jsonPath("$.rows[0].code").value("LAST_ADMIN_VIOLATION"))
    }

    @Test
    fun `troupe admin can import users then members csv`() {
        val adminCookie = signInAndJoin("sub-csv-users-admin", "csv-users-admin@example.com", "Users Admin")
        promoteSeedMemberToAdmin("sub-csv-users-admin")

        val usersCsv =
            """
            email,displayName
            csv-migrated-1@example.com,Migré Un
            csv-migrated-2@example.com,Migré Deux
            """.trimIndent()

        mockMvc
            .perform(
                multipart("/v1/troupes/$seedTroupeId/users/import")
                    .file(
                        org.springframework.mock.web.MockMultipartFile(
                            "file",
                            "users.csv",
                            "text/csv",
                            usersCsv.toByteArray(),
                        ),
                    ).cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.summary.success").value(2))

        val membersCsv =
            """
            email,displayName,baselineRole,status
            csv-migrated-1@example.com,Migré Un,MEMBER,active
            csv-migrated-2@example.com,Migré Deux,TROUPE_ADMIN,active
            """.trimIndent()

        mockMvc
            .perform(
                multipart("/v1/troupes/$seedTroupeId/members/import")
                    .file(
                        org.springframework.mock.web.MockMultipartFile(
                            "file",
                            "members.csv",
                            "text/csv",
                            membersCsv.toByteArray(),
                        ),
                    ).cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.summary.success").value(2))

        assertEquals(
            "TROUPE_ADMIN",
            findMemberInAdminList(adminCookie, "csv-migrated-2@example.com").get("baselineRole").asText(),
        )
    }

    @Test
    fun `troupe admin import users csv with gender persists on user`() {
        val adminCookie = signInAndJoin("sub-csv-users-gender", "csv-users-gender@example.com", "Users Gender Admin")
        promoteSeedMemberToAdmin("sub-csv-users-gender")

        val usersCsv =
            """
            email,displayName,gender
            csv-gender-1@example.com,Genre Un,female
            """.trimIndent()

        mockMvc
            .perform(
                multipart("/v1/troupes/$seedTroupeId/users/import")
                    .file(
                        org.springframework.mock.web.MockMultipartFile(
                            "file",
                            "users.csv",
                            "text/csv",
                            usersCsv.toByteArray(),
                        ),
                    ).cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.summary.success").value(1))

        val user = userRepository.findFirstByEmailIgnoreCase("csv-gender-1@example.com")
        assertNotNull(user)
        assertEquals(com.hatcast.api.user.MemberGender.FEMALE, user!!.gender)
    }

    @Test
    fun `troupe admin import users csv backfills gender on activated user`() {
        val userEmail = "csv-gender-active@example.com"
        signInAndJoin("sub-csv-gender-active", userEmail, "Active Gender User")
        val userBefore = userRepository.findFirstByEmailIgnoreCase(userEmail)
        assertNotNull(userBefore)
        assertNull(userBefore!!.gender)

        val adminCookie = signInAndJoin("sub-csv-users-gender-active-admin", "csv-users-gender-active-admin@example.com", "Users Gender Active Admin")
        promoteSeedMemberToAdmin("sub-csv-users-gender-active-admin")

        val usersCsv =
            """
            email,displayName,gender
            $userEmail,Ignored Name,male
            """.trimIndent()

        mockMvc
            .perform(
                multipart("/v1/troupes/$seedTroupeId/users/import")
                    .file(
                        org.springframework.mock.web.MockMultipartFile(
                            "file",
                            "users.csv",
                            "text/csv",
                            usersCsv.toByteArray(),
                        ),
                    ).cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.summary.success").value(1))
            .andExpect(jsonPath("$.rows[0].message").value("Genre complété depuis l'import V1."))

        val userAfter = userRepository.findFirstByEmailIgnoreCase(userEmail)
        assertNotNull(userAfter)
        assertEquals(com.hatcast.api.user.MemberGender.MALE, userAfter!!.gender)
        assertEquals("Active Gender User", userAfter.displayName)
    }

    @Test
    fun `troupe admin import users csv does not overwrite gender on activated user`() {
        val userEmail = "csv-gender-no-overwrite@example.com"
        signInAndJoin("sub-csv-gender-no-overwrite", userEmail, "No Overwrite User")
        val userBefore = userRepository.findFirstByEmailIgnoreCase(userEmail)
        assertNotNull(userBefore)
        userBefore!!.gender = com.hatcast.api.user.MemberGender.FEMALE
        userRepository.save(userBefore)

        val adminCookie =
            signInAndJoin(
                "sub-csv-gender-no-overwrite-admin",
                "csv-gender-no-overwrite-admin@example.com",
                "No Overwrite Admin",
            )
        promoteSeedMemberToAdmin("sub-csv-gender-no-overwrite-admin")

        val usersCsv =
            """
            email,displayName,gender
            $userEmail,Ignored Name,male
            """.trimIndent()

        mockMvc
            .perform(
                multipart("/v1/troupes/$seedTroupeId/users/import")
                    .file(
                        org.springframework.mock.web.MockMultipartFile(
                            "file",
                            "users.csv",
                            "text/csv",
                            usersCsv.toByteArray(),
                        ),
                    ).cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.summary.skipped").value(1))
            .andExpect(jsonPath("$.rows[0].message").value("Compte déjà actif — genre déjà renseigné."))

        val userAfter = userRepository.findFirstByEmailIgnoreCase(userEmail)
        assertNotNull(userAfter)
        assertEquals(com.hatcast.api.user.MemberGender.FEMALE, userAfter!!.gender)
        assertEquals("No Overwrite User", userAfter.displayName)
    }

    @Test
    fun `troupe admin import users csv skips unchanged activated user without gender column`() {
        val userEmail = "csv-gender-active-unchanged@example.com"
        signInAndJoin("sub-csv-gender-active-unchanged", userEmail, "Active Unchanged User")
        val userBefore = userRepository.findFirstByEmailIgnoreCase(userEmail)
        assertNotNull(userBefore)
        assertNull(userBefore!!.gender)

        val adminCookie =
            signInAndJoin(
                "sub-csv-gender-active-unchanged-admin",
                "csv-gender-active-unchanged-admin@example.com",
                "Active Unchanged Admin",
            )
        promoteSeedMemberToAdmin("sub-csv-gender-active-unchanged-admin")

        val usersCsv =
            """
            email,displayName
            $userEmail,Ignored Name
            """.trimIndent()

        mockMvc
            .perform(
                multipart("/v1/troupes/$seedTroupeId/users/import")
                    .file(
                        org.springframework.mock.web.MockMultipartFile(
                            "file",
                            "users.csv",
                            "text/csv",
                            usersCsv.toByteArray(),
                        ),
                    ).cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.summary.skipped").value(1))
            .andExpect(jsonPath("$.rows[0].message").value("Compte déjà actif — inchangé."))

        val userAfter = userRepository.findFirstByEmailIgnoreCase(userEmail)
        assertNotNull(userAfter)
        assertNull(userAfter!!.gender)
        assertEquals("Active Unchanged User", userAfter.displayName)
    }

    @Test
    fun `troupe admin import users csv skips activated user with gender when csv has no gender column`() {
        val userEmail = "csv-gender-active-no-col@example.com"
        signInAndJoin("sub-csv-gender-active-no-col", userEmail, "Active Has Gender User")
        val userBefore = userRepository.findFirstByEmailIgnoreCase(userEmail)
        assertNotNull(userBefore)
        userBefore!!.gender = com.hatcast.api.user.MemberGender.FEMALE
        userRepository.save(userBefore)

        val adminCookie =
            signInAndJoin(
                "sub-csv-gender-active-no-col-admin",
                "csv-gender-active-no-col-admin@example.com",
                "Active No Col Admin",
            )
        promoteSeedMemberToAdmin("sub-csv-gender-active-no-col-admin")

        val usersCsv =
            """
            email,displayName
            $userEmail,Ignored Name
            """.trimIndent()

        mockMvc
            .perform(
                multipart("/v1/troupes/$seedTroupeId/users/import")
                    .file(
                        org.springframework.mock.web.MockMultipartFile(
                            "file",
                            "users.csv",
                            "text/csv",
                            usersCsv.toByteArray(),
                        ),
                    ).cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.summary.skipped").value(1))
            .andExpect(jsonPath("$.rows[0].message").value("Compte déjà actif — inchangé."))

        val userAfter = userRepository.findFirstByEmailIgnoreCase(userEmail)
        assertNotNull(userAfter)
        assertEquals(com.hatcast.api.user.MemberGender.FEMALE, userAfter!!.gender)
        assertEquals("Active Has Gender User", userAfter.displayName)
    }

    @Test
    fun `admin member list omits avatarUrl when avatar bytes missing`() {
        val userEmail = "avatar-guard-list@example.com"
        signInAndJoin("sub-avatar-guard-list", userEmail, "Avatar Guard Member")
        val user = userRepository.findByGoogleSub("sub-avatar-guard-list")!!
        user.gender = com.hatcast.api.user.MemberGender.FEMALE
        user.avatarUpdatedAt = Instant.now()
        userRepository.save(user)

        val adminCookie =
            signInAndJoin(
                "sub-avatar-guard-admin",
                "avatar-guard-admin@example.com",
                "Avatar Guard Admin",
            )
        promoteSeedMemberToAdmin("sub-avatar-guard-admin")

        val member = findMemberInAdminList(adminCookie, userEmail)
        assertTrue(member.get("avatarUrl").isNull)
        assertEquals("female", member.get("gender").asText())
    }

    @Test
    fun `troupe admin can add name-only externe and linked externe`() {
        val adminCookie = signInAndJoin("sub-externe-admin-1", "externe-admin-1@example.com", "Externe Admin")
        promoteSeedMemberToAdmin("sub-externe-admin-1")
        signIn("sub-externe-linked-1", "externe-linked-1@example.com", "Linked Externe")

        mockMvc
            .perform(
                post("/v1/troupes/$seedTroupeId/externes")
                    .cookie(adminCookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"displayName":"DJ local"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.displayName").value("DJ local"))
            .andExpect(jsonPath("$.baselineRole").value("EXTERNE"))
            .andExpect(jsonPath("$.status").value("ACTIVE"))
            .andExpect(jsonPath("$.userId").isEmpty)

        mockMvc
            .perform(
                post("/v1/troupes/$seedTroupeId/externes")
                    .cookie(adminCookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {
                          "displayName": "Invité récurrent",
                          "email": " EXTERNE-LINKED-1@example.com "
                        }
                        """.trimIndent(),
                    ).with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.email").value("externe-linked-1@example.com"))
            .andExpect(jsonPath("$.userId").isNotEmpty)
    }

    @Test
    fun `externe-only linked user is excluded from troupe list and member read`() {
        val adminCookie = signInAndJoin("sub-externe-only-admin", "externe-only-admin@example.com", "Externe Only Admin")
        promoteSeedMemberToAdmin("sub-externe-only-admin")
        val externeCookie = signIn("sub-externe-only-user", "externe-only-user@example.com", "Externe Only User")

        mockMvc
            .perform(
                post("/v1/troupes/$seedTroupeId/externes")
                    .cookie(adminCookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        """
                        {"displayName":"Carnet seul","email":"externe-only-user@example.com"}
                        """.trimIndent(),
                    ).with(csrf()),
            ).andExpect(status().isOk)

        mockMvc
            .perform(get("/v1/troupes").cookie(externeCookie))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.length()").value(0))

        mockMvc
            .perform(get("/v1/troupes/$seedTroupeId/seasons").cookie(externeCookie))
            .andExpect(status().isForbidden)
    }

    @Test
    fun `deactivating externe does not cascade season participant removal but member does`() {
        val adminCookie = signInAndJoin("sub-externe-cascade-admin", "externe-cascade-admin@example.com", "Cascade Admin")
        promoteSeedMemberToAdmin("sub-externe-cascade-admin")
        signIn("sub-externe-cascade-member", "externe-cascade-member@example.com", "Cascade Member")

        val externeResult =
            mockMvc
                .perform(
                    post("/v1/troupes/$seedTroupeId/externes")
                        .cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""{"displayName":"Cascade Externe"}""")
                        .with(csrf()),
                ).andExpect(status().isOk)
                .andReturn()
        val externeMembershipId =
            UUID.fromString(mapper.readTree(externeResult.response.contentAsString).path("id").asText())

        mockMvc
            .perform(
                post("/v1/troupes/$seedTroupeId/members")
                    .cookie(adminCookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"email":"externe-cascade-member@example.com","displayName":"Cascade Member"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
        val memberMembership =
            membershipRepository.findByTroupe_IdAndUser_Id(
                seedTroupeId,
                userRepository.findByGoogleSub("sub-externe-cascade-member")!!.id,
            )!!

        val season = seasonRepository.findById(seedSeasonId).orElseThrow()
        val now = Instant.now()
        val externeParticipant =
            seasonParticipantRepository.save(
                SeasonParticipantEntity(
                    season = season,
                    displayName = "Cascade Externe",
                    troupeMembership = membershipRepository.findById(externeMembershipId).orElseThrow(),
                    status = ParticipantStatus.ACTIVE,
                    createdAt = now,
                    updatedAt = now,
                ),
            )
        val memberParticipant =
            seasonParticipantRepository.findBySeason_IdAndTroupeMembership_Id(
                season.id,
                memberMembership.id,
            ) ?: error("Member creation must synchronize its season participant")

        mockMvc
            .perform(
                delete("/v1/troupes/$seedTroupeId/members/$externeMembershipId")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)

        assertEquals(
            ParticipantStatus.ACTIVE,
            seasonParticipantRepository.findById(externeParticipant.id).orElseThrow().status,
        )

        mockMvc
            .perform(
                delete("/v1/troupes/$seedTroupeId/members/${memberMembership.id}")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)

        assertEquals(
            ParticipantStatus.REMOVED,
            seasonParticipantRepository.findById(memberParticipant.id).orElseThrow().status,
        )
    }

    @Test
    fun `patch externe to troupe admin is rejected`() {
        val adminCookie = signInAndJoin("sub-externe-role-admin", "externe-role-admin@example.com", "Externe Role Admin")
        promoteSeedMemberToAdmin("sub-externe-role-admin")

        val created =
            mockMvc
                .perform(
                    post("/v1/troupes/$seedTroupeId/externes")
                        .cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""{"displayName":"Role Guard Externe"}""")
                        .with(csrf()),
                ).andExpect(status().isOk)
                .andReturn()
        val membershipId =
            UUID.fromString(mapper.readTree(created.response.contentAsString).path("id").asText())

        mockMvc
            .perform(
                patch("/v1/troupes/$seedTroupeId/members/$membershipId")
                    .cookie(adminCookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"baselineRole":"TROUPE_ADMIN"}""")
                    .with(csrf()),
            ).andExpect(status().isBadRequest)
    }

    @Test
    fun `patch externe email links user when account exists`() {
        val adminCookie = signInAndJoin("sub-externe-email-admin", "externe-email-admin@example.com", "Externe Email Admin")
        promoteSeedMemberToAdmin("sub-externe-email-admin")
        signIn("sub-externe-email-target", "externe-email-target@example.com", "Externe Email Target")

        val created =
            mockMvc
                .perform(
                    post("/v1/troupes/$seedTroupeId/externes")
                        .cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""{"displayName":"Email Patch Externe"}""")
                        .with(csrf()),
                ).andExpect(status().isOk)
                .andReturn()
        val membershipId =
            UUID.fromString(mapper.readTree(created.response.contentAsString).path("id").asText())

        mockMvc
            .perform(
                patch("/v1/troupes/$seedTroupeId/members/$membershipId")
                    .cookie(adminCookie)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""{"email":"externe-email-target@example.com"}""")
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.email").value("externe-email-target@example.com"))
            .andExpect(jsonPath("$.userId").isNotEmpty)
    }

    @Test
    fun `members csv import rejects externe row without display name`() {
        val adminCookie = signInAndJoin("sub-externe-csv-reject", "externe-csv-reject@example.com", "Externe CSV Reject")
        promoteSeedMemberToAdmin("sub-externe-csv-reject")
        val csv =
            """
            email,displayName,baselineRole,status
            externe-no-name@example.com,,EXTERNE,active
            """.trimIndent()
        mockMvc
            .perform(
                multipart("/v1/troupes/$seedTroupeId/members/import")
                    .file(
                        org.springframework.mock.web.MockMultipartFile(
                            "file",
                            "members.csv",
                            "text/csv",
                            csv.toByteArray(),
                        ),
                    ).cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.summary.error").value(1))
            .andExpect(jsonPath("$.rows[0].message").value("Un externe doit avoir un nom affiché."))
    }

    @Test
    fun `members csv export includes inactive externe`() {
        val adminCookie = signInAndJoin("sub-externe-export-admin", "externe-export-admin@example.com", "Externe Export Admin")
        promoteSeedMemberToAdmin("sub-externe-export-admin")

        val created =
            mockMvc
                .perform(
                    post("/v1/troupes/$seedTroupeId/externes")
                        .cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""{"displayName":"Export Inactive Externe"}""")
                        .with(csrf()),
                ).andExpect(status().isOk)
                .andReturn()
        val membershipId =
            UUID.fromString(mapper.readTree(created.response.contentAsString).path("id").asText())

        mockMvc
            .perform(
                delete("/v1/troupes/$seedTroupeId/members/$membershipId")
                    .cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)

        val exported =
            mockMvc
                .perform(get("/v1/troupes/$seedTroupeId/members/export").cookie(adminCookie))
                .andExpect(status().isOk)
                .andReturn()
                .response
                .contentAsString
        assertTrue(exported.contains("Export Inactive Externe"))
        assertTrue(exported.contains("EXTERNE"))
        assertTrue(exported.contains("inactive"))
    }

    @Test
    fun `members csv import can create name-only externe`() {
        val adminCookie = signInAndJoin("sub-externe-csv-admin", "externe-csv-admin@example.com", "Externe CSV Admin")
        promoteSeedMemberToAdmin("sub-externe-csv-admin")
        val csv =
            """
            email,displayName,baselineRole,status
            ,Carnet CSV,EXTERNE,active
            """.trimIndent()
        mockMvc
            .perform(
                multipart("/v1/troupes/$seedTroupeId/members/import")
                    .file(
                        org.springframework.mock.web.MockMultipartFile(
                            "file",
                            "members.csv",
                            "text/csv",
                            csv.toByteArray(),
                        ),
                    ).cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.summary.success").value(1))

        val listed =
            findMemberInAdminListByDisplayName(adminCookie, "Carnet CSV")
        assertEquals("EXTERNE", listed.get("baselineRole").asText())
        assertTrue(listed.get("userId").isNull)
    }

    private fun findMemberInAdminListByDisplayName(
        adminCookie: Cookie,
        displayName: String,
    ): JsonNode {
        var page = 0
        while (true) {
            val res =
                mockMvc
                    .perform(
                        get("/v1/troupes/$seedTroupeId/members?page=$page&size=100")
                            .cookie(adminCookie),
                    ).andExpect(status().isOk)
                    .andReturn()
            val body = mapper.readTree(res.response.contentAsString)
            val match =
                (0 until body.get("content").size())
                    .map { body.get("content").get(it) }
                    .firstOrNull { it.get("displayName").asText() == displayName }
            if (match != null) {
                return match
            }
            if (page + 1 >= body.get("totalPages").asInt()) {
                error("Member $displayName not found in troupe member list")
            }
            page++
        }
    }

    private fun findMemberInAdminList(
        adminCookie: Cookie,
        email: String,
    ): JsonNode {
        var page = 0
        while (true) {
            val res =
                mockMvc
                    .perform(
                        get("/v1/troupes/$seedTroupeId/members?page=$page&size=100")
                            .cookie(adminCookie),
                    ).andExpect(status().isOk)
                    .andReturn()
            val body = mapper.readTree(res.response.contentAsString)
            val match =
                (0 until body.get("content").size())
                    .map { body.get("content").get(it) }
                    .firstOrNull { it.get("email").asText() == email }
            if (match != null) {
                return match
            }
            if (page + 1 >= body.get("totalPages").asInt()) {
                error("Member $email not found in troupe member list")
            }
            page++
        }
    }

    private data class N1GuardFixture(
        val troupeId: UUID,
        val adminCookie: Cookie,
    )

    private fun createN1GuardTroupe(
        prefix: String,
        memberCount: Int,
    ): N1GuardFixture {
        val troupeId = UUID.randomUUID()
        val suffix = troupeId.toString().take(8)
        val troupe =
            troupeRepository.save(
                TroupeEntity(
                    id = troupeId,
                    name = "N+1 guard $suffix",
                    slug = "$prefix-$suffix",
                ),
            )
        val adminSub = "sub-$prefix-admin-$suffix"
        val adminCookie = signIn(adminSub, "$prefix-admin-$suffix@example.com", "N1 Guard Admin")
        val adminUser = userRepository.findByGoogleSub(adminSub)!!
        membershipRepository.save(
            TroupeMembershipEntity(
                troupe = troupe,
                user = adminUser,
                status = TroupeMembershipStatus.ACTIVE,
                baselineRole = TroupeBaselineRole.TROUPE_ADMIN,
                displayName = "N1 Guard Admin",
            ),
        )
        repeat(memberCount) { index ->
            val sub = "sub-$prefix-member-$index-$suffix"
            signIn(sub, "$prefix-member-$index@example.com", "N1 Member $index")
            val memberUser = userRepository.findByGoogleSub(sub)!!
            membershipRepository.save(
                TroupeMembershipEntity(
                    troupe = troupe,
                    user = memberUser,
                    status = TroupeMembershipStatus.ACTIVE,
                    baselineRole = TroupeBaselineRole.MEMBER,
                    displayName = "N1 Member ${index.toString().padStart(2, '0')}",
                ),
            )
        }
        return N1GuardFixture(troupeId, adminCookie)
    }

    private fun hibernateStats() =
        entityManagerFactory.unwrap(SessionFactory::class.java).statistics.also {
            it.isStatisticsEnabled = true
        }

    private fun signInAndJoin(
        googleSub: String,
        email: String,
        name: String,
    ) = signIn(googleSub, email, name).also { cookie ->
        TestAuthSupport.joinSeedTroupe(mockMvc, cookie, seedTroupeId)
    }

    private fun signIn(
        googleSub: String,
        email: String,
        name: String,
    ) = TestAuthSupport.sessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, googleSub, email, name)

    private fun importMembersCsv(
        adminCookie: Cookie,
        csv: String,
        expectedOutcome: String = "SUCCESS",
    ) {
        mockMvc
            .perform(
                multipart("/v1/troupes/$seedTroupeId/members/import")
                    .file(
                        org.springframework.mock.web.MockMultipartFile(
                            "file",
                            "members.csv",
                            "text/csv",
                            csv.toByteArray(),
                        ),
                    ).cookie(adminCookie)
                    .with(csrf()),
            ).andExpect(status().isOk)
            .andExpect(jsonPath("$.rows[0].outcome").value(expectedOutcome))
    }

    private fun promoteSeedMemberToAdmin(googleSub: String) {
        val user = userRepository.findByGoogleSub(googleSub) ?: error("Missing test user $googleSub")
        val membership = membershipRepository.findByTroupe_IdAndUser_Id(seedTroupeId, user.id) ?: error("Missing seed membership")
        membership.baselineRole = TroupeBaselineRole.TROUPE_ADMIN
        membershipRepository.save(membership)
    }
}
