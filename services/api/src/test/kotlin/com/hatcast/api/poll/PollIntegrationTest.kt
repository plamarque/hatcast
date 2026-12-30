package com.hatcast.api.poll

import com.hatcast.api.notification.NotificationIntent
import com.fasterxml.jackson.databind.JsonNode
import com.fasterxml.jackson.databind.ObjectMapper
import com.hatcast.api.auth.GoogleIdTokenService
import com.hatcast.api.support.TestAuthSupport
import jakarta.servlet.http.Cookie
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.mockito.kotlin.whenever
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.mock.mockito.MockBean
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.TransactionTemplate
import java.time.Instant
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PollIntegrationTest {
    @Autowired private lateinit var mockMvc: MockMvc
    @Autowired private lateinit var jdbc: JdbcTemplate
    @Autowired private lateinit var notifications: PollNotifications
    @Autowired private lateinit var transactionManager: PlatformTransactionManager
    @MockBean private lateinit var googleIdTokenService: GoogleIdTokenService
    @MockBean private lateinit var clock: PollClock

    private val mapper = ObjectMapper()
    private val now = Instant.parse("2032-03-01T10:00:00Z")

    @BeforeEach
    fun setupClock() {
        whenever(clock.now()).thenReturn(now)
    }

    private fun session(label: String): Cookie =
        TestAuthSupport.sessionCookieFromGoogleSignIn(mockMvc, googleIdTokenService, "poll-$label-${UUID.randomUUID()}")

    private fun request(builder: MockHttpServletRequestBuilder, cookie: Cookie, expected: Int = 200, body: String? = null): JsonNode {
        val authenticated = builder.cookie(cookie)
        if (body != null) authenticated.with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body)
        val response = mockMvc.perform(authenticated).andExpect(status().`is`(expected)).andReturn().response
        return if (response.contentAsString.isBlank()) mapper.nullNode() else mapper.readTree(response.contentAsString)
    }

    private fun group(admin: Cookie): UUID = UUID.fromString(
        request(post("/v1/troupes"), admin, 201, """{"name":"Association ${UUID.randomUUID()}","creationProfile":"ASSOCIATION"}""")["id"].asText(),
    )

    private fun join(group: UUID, cookie: Cookie) {
        mockMvc.perform(post("/v1/troupes/$group/memberships/me").cookie(cookie).with(csrf()))
            .andExpect(status().isOk)
    }

    private fun create(group: UUID, admin: Cookie, multiple: Boolean = true, dated: Boolean = false): JsonNode {
        val deadline = if (dated) ""","deadlineDate":"2032-03-03","deadlineTime":"10:00"""" else ""
        return request(
            post("/v1/troupes/$group/polls"), admin, 201,
            """{"question":"Choix du repas ?","choices":["Pizza","Buffet","Restaurant"],"multiple":$multiple$deadline}""",
        )
    }

    private fun vote(group: UUID, poll: JsonNode, member: Cookie, vararg choices: JsonNode, expected: Int = 200): JsonNode {
        val body = mapper.writeValueAsString(mapOf("choiceIds" to choices.map { it["id"].asText() }))
        return request(put("/v1/troupes/$group/polls/${poll["id"].asText()}/response"), member, expected, body)
    }

    private fun detail(group: UUID, poll: JsonNode, cookie: Cookie, expected: Int = 200): JsonNode =
        request(get("/v1/troupes/$group/polls/${poll["id"].asText()}"), cookie, expected)

    private fun containsPoll(array: JsonNode, poll: JsonNode): Boolean =
        array.any { it["id"].asText() == poll["id"].asText() }

    private fun attempts(group: UUID, intent: NotificationIntent): Int =
        jdbc.queryForObject(
            """
            SELECT COUNT(*) FROM notification_delivery_log
            WHERE intent = ? AND channel = 'PUSH'
              AND user_id IN (SELECT user_id FROM troupe_memberships WHERE troupe_id = ?)
            """.trimIndent(), Int::class.java, intent.name, group,
        )!!

    @Test
    fun `poll reminders follow elapsed days and stop after three slots without a deadline`() {
        val admin = session("reminder-admin")
        val member = session("reminder-member")
        val group = group(admin)
        join(group, member)
        val poll = create(group, admin)
        val url = "/v1/troupes/$group/polls/${poll["id"].asText()}/remind"
        assertEquals(1, attempts(group, NotificationIntent.POLL_INVITATION))
        request(post(url), member, 403, """{"revision":0}""")
        assertEquals(2, request(post(url), admin, 200, """{"revision":0}""")["eligible"].asInt())
        vote(group, poll, member, poll["choices"][0])
        assertEquals(1, request(post(url), admin, 200, """{"revision":0}""")["eligible"].asInt())
        whenever(clock.now()).thenReturn(now.plusSeconds(86399))
        notifications.tick()
        assertEquals(0, attempts(group, NotificationIntent.POLL_AUTO_REMINDER))
        for (day in 1L..4L) {
            whenever(clock.now()).thenReturn(now.plusSeconds(day * 86400))
            notifications.tick()
            notifications.tick()
            assertEquals(minOf(day.toInt(), 3), attempts(group, NotificationIntent.POLL_AUTO_REMINDER))
        }
    }

    @Test
    fun `dated poll continues beyond three reminders and stops at the deadline`() {
        val admin = session("dated-reminder")
        val group = group(admin)
        request(
            post("/v1/troupes/$group/polls"), admin, 201,
            """{"question":"Choix ?","choices":["A","B"],"multiple":false,"deadlineDate":"2032-03-06","deadlineTime":"11:00"}""",
        )
        for (day in 1L..5L) {
            whenever(clock.now()).thenReturn(now.plusSeconds(day * 86400))
            notifications.tick()
            assertEquals(minOf(4, day.toInt()), attempts(group, NotificationIntent.POLL_AUTO_REMINDER))
        }
        assertEquals(1, attempts(group, NotificationIntent.POLL_CLOSED))
    }

    @Test
    fun `completion and closure are reported once per opening and reopening keeps votes`() {
        val admin = session("report-admin")
        val member = session("report-member")
        val group = group(admin)
        join(group, member)
        val poll = create(group, admin, dated = true)
        val url = "/v1/troupes/$group/polls/${poll["id"].asText()}"
        vote(group, poll, admin, poll["choices"][0])
        vote(group, poll, member, poll["choices"][1])
        vote(group, poll, member)
        vote(group, poll, member, poll["choices"][2])
        assertEquals(1, attempts(group, NotificationIntent.POLL_ALL_ANSWERED))
        whenever(clock.now()).thenReturn(now.plusSeconds(2 * 86400))
        notifications.tick()
        notifications.tick()
        assertEquals(1, attempts(group, NotificationIntent.POLL_CLOSED))
        val reopened = request(post("$url/reopen"), admin, 200, """{"revision":0}""")
        assertEquals(2, reopened["results"]["respondentCount"].asInt())
        assertEquals(2, attempts(group, NotificationIntent.POLL_ALL_ANSWERED))
        assertEquals(1, attempts(group, NotificationIntent.POLL_INVITATION))
        request(post("$url/close"), admin, 200, """{"revision":1}""")
        assertEquals(2, attempts(group, NotificationIntent.POLL_CLOSED))
        request(post("$url/remind"), admin, 409, """{"revision":2}""")
    }

    @Test
    fun `impro catalogue requires active membership and independent troupe activation`() {
        val admin = session("impro-admin")
        val member = session("impro-member")
        val first = group(admin)
        val second = group(admin)
        join(first, member)
        join(second, member)
        val firstUrl = "/v1/troupes/$first"
        val secondUrl = "/v1/troupes/$second"
        val enable = """{"enabled":true}"""
        request(get("$firstUrl/impro-catalogue"), member, 403)
        request(put("$firstUrl/impro-module"), member, 403, enable)
        request(put("$firstUrl/impro-module"), admin, 400, "{}")
        request(put("$firstUrl/impro-module"), admin, body = enable)
        val catalogue = request(get("$firstUrl/impro-catalogue"), member)
        assertEquals(358, catalogue.size())
        request(get("$firstUrl/impro-catalogue"), session("impro-outsider"), 403)
        request(get("$secondUrl/impro-catalogue"), member, 403)
        request(put("$secondUrl/impro-module"), admin, body = enable)
        assertEquals(catalogue, request(get("$secondUrl/impro-catalogue"), member))
        request(put("$firstUrl/impro-module"), admin, body = """{"enabled":false}""")
        request(get("$firstUrl/impro-catalogue"), member, 403)
        assertEquals(catalogue, request(get("$secondUrl/impro-catalogue"), member))
    }

    @Test
    fun `disabled module suspends all autonomous poll access and preserves votes and deadlines`() {
        val admin = session("module-admin")
        val member = session("module-member")
        val group = group(admin)
        val other = group(admin)
        join(group, member)
        join(other, member)
        val open = create(group, admin)
        val dated = create(group, admin, dated = true)
        val closed = create(group, admin)
        val unaffected = create(other, admin, dated = true)
        vote(group, open, member, open["choices"][0])
        vote(group, dated, member, dated["choices"][1])
        vote(group, closed, member, closed["choices"][2])
        val collection = "/v1/troupes/$group/polls"
        val moduleUrl = "/v1/troupes/$group/polls-module"
        val openUrl = "$collection/${open["id"].asText()}"
        val closedUrl = "$collection/${closed["id"].asText()}"
        request(post("$closedUrl/close"), admin, body = "{}")
        val before = detail(group, open, member)
        val beforeDated = detail(group, dated, member)
        val beforeClosed = detail(group, closed, member)
        assertTrue(request(get("/v1/troupes"), member).first { it["id"].asText() == group.toString() }["pollsEnabled"].asBoolean())
        request(put(moduleUrl), member, 403, """{"enabled":false}""")
        request(put(moduleUrl), admin, 400, "{}")
        assertFalse(request(put(moduleUrl), admin, body = """{"enabled":false}""")["enabled"].asBoolean())
        val groupState = request(get("/v1/troupes"), member).first { it["id"].asText() == group.toString() }
        assertFalse(groupState["pollsEnabled"].asBoolean())
        assertFalse(groupState["spectaclesEnabled"].asBoolean())
        assertTrue(request(get("/v1/polls/targets"), admin).none { it["id"].asText() == group.toString() })
        request(get(collection), member, 403)
        request(post(collection), admin, 403, """{"question":"Refus","choices":["A","B"],"multiple":false}""")
        detail(group, open, member, 403)
        detail(group, closed, admin, 403)
        vote(group, open, member, open["choices"][1], expected = 403)
        request(put(openUrl), admin, 403, "{}")
        request(post("$openUrl/remind"), admin, 403, """{"revision":0}""")
        request(post("$openUrl/close"), admin, 403, "{}")
        request(post("$closedUrl/reopen"), admin, 403, "{}")
        val inbox = request(get("/v1/me/inbox"), admin)["pollActions"]
        assertTrue(inbox.none { it["troupeId"].asText() == group.toString() })
        assertTrue(containsPoll(inbox, unaffected))
        val agendaUrl = "/v1/me/agenda?scope=range&fromDate=2032-03-03&toDate=2032-03-03"
        val agenda = request(get(agendaUrl), member)
        assertTrue(agenda["pollGroups"].none { it["id"].asText() == group.toString() })
        assertFalse(containsPoll(agenda["pollDeadlines"], dated))
        assertTrue(containsPoll(agenda["pollDeadlines"], unaffected))
        whenever(clock.now()).thenReturn(Instant.parse("2032-03-03T09:00:00Z"))
        assertTrue(request(put(moduleUrl), admin, body = """{"enabled":true}""")["enabled"].asBoolean())
        assertEquals(before, detail(group, open, member))
        assertEquals(beforeClosed, detail(group, closed, member))
        val elapsed = detail(group, dated, member)
        assertTrue(elapsed["closed"].asBoolean())
        assertFalse(elapsed["canAnswer"].asBoolean())
        for (field in listOf("choices", "results", "myChoiceIds", "deadline", "revision")) {
            assertEquals(beforeDated[field], elapsed[field])
        }
        assertTrue(containsPoll(request(get("/v1/me/inbox"), admin)["pollActions"], open))
        assertFalse(containsPoll(request(get("/v1/me/inbox"), admin)["pollActions"], dated))
        assertTrue(containsPoll(request(get(agendaUrl), member)["pollDeadlines"], dated))
    }

    @Test
    fun `a contact relinked to another account never inherits a vote`() {
        val admin = session("relink-admin")
        val original = session("relink-original")
        val replacement = session("relink-replacement")
        val group = group(admin)
        join(group, original)
        val originalUser = request(get("/v1/auth/me"), original)["user"]
        val replacementUser = request(get("/v1/auth/me"), replacement)["user"]
        val member = request(get("/v1/troupes/$group/members"), admin)["content"]
            .single { it["userId"].asText() == originalUser["id"].asText() }
        val memberPath = "/v1/troupes/$group/members/${member["id"].asText()}"
        val poll = create(group, admin, dated = true)
        val firstChoice = poll["choices"][0]
        val secondChoice = poll["choices"][1]
        vote(group, poll, original, firstChoice)

        request(post("$memberPath/convert-to-externe"), admin, body = "{}")
        val relinked = request(
            patch(memberPath), admin,
            body = mapper.writeValueAsString(mapOf("email" to replacementUser["email"].asText())),
        )
        assertEquals(member["id"].asText(), relinked["id"].asText())
        assertEquals(replacementUser["id"].asText(), relinked["userId"].asText())
        request(post("$memberPath/convert-to-member"), admin, body = "{}")

        assertFalse(detail(group, poll, replacement)["answered"].asBoolean())
        assertTrue(detail(group, poll, replacement)["myChoiceIds"].isEmpty)
        assertEquals(originalUser["id"].asText(),
            detail(group, poll, replacement)["results"]["choices"][0]["voters"].single()["userId"].asText())
        assertTrue(containsPoll(request(get("/v1/me/inbox"), replacement)["pollActions"], poll))
        val agenda = request(get("/v1/me/agenda?scope=range&fromDate=2032-03-03&toDate=2032-03-03"), replacement)
        assertFalse(agenda["pollDeadlines"].single { it["id"].asText() == poll["id"].asText() }["answered"].asBoolean())
        detail(group, poll, original, 403)

        // The original account can regain access through a new membership without a second vote.
        join(group, original)
        assertEquals(listOf(firstChoice["id"].asText()), detail(group, poll, original)["myChoiceIds"].map(JsonNode::asText))
        assertFalse(containsPoll(request(get("/v1/me/inbox"), original)["pollActions"], poll))
        vote(group, poll, replacement, secondChoice)
        val result = detail(group, poll, admin)["results"]
        assertEquals(2, result["respondentCount"].asInt())
        assertEquals(listOf(1, 1, 0), result["choices"].map { it["count"].asInt() })
    }

    @Test
    fun `dated poll exposes the sole season in an additive filter catalog`() {
        val admin = session("season-filter-admin")
        val member = session("season-filter-member")
        val group = group(admin)
        join(group, member)
        val seasonId = request(
            post("/v1/troupes/$group/seasons"), admin, body = """{"title":"Saison unique"}""",
        )["id"].asText()
        val range = "/v1/me/agenda?scope=range&fromDate=2032-03-03&toDate=2032-03-03"
        create(group, admin, dated = false)
        val undated = request(get(range), member)
        assertFalse(undated["noParticipation"].asBoolean())
        assertFalse(undated["filterBarVisible"].asBoolean())
        assertEquals(seasonId, undated["participationFilters"]["seasons"].single()["id"].asText())
        assertTrue(undated["pollEventFilters"].isNull)

        val poll = create(group, admin, dated = true)
        val unfiltered = request(get(range), member)
        assertFalse(unfiltered["filterBarVisible"].asBoolean())
        assertEquals(undated["participationFilters"], unfiltered["participationFilters"])
        assertEquals(seasonId, unfiltered["pollEventFilters"]["seasons"].single()["id"].asText())
        assertTrue(containsPoll(unfiltered["pollDeadlines"], poll))
        val filtered = request(get("$range&seasonId=$seasonId"), member)
        assertEquals(unfiltered["participationFilters"], filtered["participationFilters"])
        assertEquals(seasonId, filtered["pollEventFilters"]["seasons"].single()["id"].asText())
        assertFalse(containsPoll(filtered["pollDeadlines"], poll))
    }

    @Test
    fun `consultation sans saison respects rights and shows current named votes`() {
        val admin = session("admin")
        val member = session("member")
        val second = session("second")
        val outsider = session("outsider")
        val group = group(admin)
        join(group, member)
        join(group, second)
        val otherGroup = group(outsider)
        val groupUrl = "/v1/troupes/$group/polls"

        assertTrue(request(get("/v1/polls/targets"), admin).any { it["id"].asText() == group.toString() })
        assertFalse(request(get("/v1/polls/targets"), member).any { it["id"].asText() == group.toString() })
        assertFalse(request(get(groupUrl), member)["canCreate"].asBoolean())
        request(post(groupUrl), member, 403, """{"question":"Non","choices":["Oui","Non"],"multiple":false}""")
        request(get(groupUrl), outsider, 403)
        val poll = create(group, admin)
        val foreign = create(otherGroup, outsider)
        val choices = poll["choices"]
        val pizza = choices[0]
        val buffet = choices[1]
        val restaurant = choices[2]
        val pollId = poll["id"].asText()
        assertTrue(poll["deadline"].isNull)
        assertTrue(poll["canClose"].asBoolean())
        assertEquals(0, poll["results"]["respondentCount"].asInt())
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM seasons WHERE troupe_id = ?", Int::class.java, group))
        val inbox = request(get("/v1/me/inbox"), member)
        assertTrue(inbox["hasPollMembership"].asBoolean())
        assertTrue(containsPoll(inbox["pollActions"], poll))
        assertFalse(containsPoll(inbox["pollActions"], foreign))
        assertFalse(containsPoll(request(get("/v1/me/agenda"), member)["pollDeadlines"], poll))
        assertEquals(0, detail(group, poll, member)["results"]["respondentCount"].asInt())
        request(get("/v1/troupes/$otherGroup/polls/$pollId"), outsider, 404)
        detail(group, poll, outsider, 403)
        vote(group, poll, outsider, pizza, expected = 403)
        vote(group, poll, member, foreign["choices"][0], expected = 400)
        vote(group, poll, member, pizza, pizza, expected = 400)
        assertFalse(vote(group, poll, member)["answered"].asBoolean())
        request(put("$groupUrl/$pollId/response"), member, 400, """{"choiceIds":[null]}""")
        request(put("$groupUrl/$pollId/response"), member, 400, """{"choiceIds":null}""")
        vote(group, poll, member, pizza, buffet)
        assertFalse(containsPoll(request(get("/v1/me/inbox"), member)["pollActions"], poll))
        assertTrue(containsPoll(request(get("/v1/me/inbox"), second)["pollActions"], poll))
        val replacement = vote(group, poll, member, restaurant)
        val memberId = request(get("/v1/auth/me"), member)["user"]["id"].asText()
        assertEquals(memberId, replacement["results"]["choices"][2]["voters"].single()["userId"].asText())
        assertEquals(listOf(restaurant["id"].asText()), replacement["myChoiceIds"].map(JsonNode::asText))
        val cleared = vote(group, poll, member)
        assertFalse(cleared["answered"].asBoolean())
        assertTrue(cleared["myChoiceIds"].isEmpty)
        assertTrue(containsPoll(request(get("/v1/me/inbox"), member)["pollActions"], poll))
        assertEquals(0, detail(group, poll, admin)["results"]["respondentCount"].asInt())
        assertFalse(vote(group, poll, member)["answered"].asBoolean())
        vote(group, poll, member, restaurant)
        vote(group, poll, second, buffet, restaurant)
        val adminView = detail(group, poll, admin)
        assertEquals(2, adminView["results"]["respondentCount"].asInt())
        assertEquals(listOf(0, 1, 2), adminView["results"]["choices"].map { it["count"].asInt() })
        assertTrue(adminView["myChoiceIds"].isEmpty)
        val secondId = request(get("/v1/auth/me"), second)["user"]["id"].asText()
        val memberResults = detail(group, poll, member)["results"]
        assertEquals(setOf(memberId, secondId), memberResults["choices"][2]["voters"].map { it["userId"].asText() }.toSet())
        assertTrue(memberResults["choices"][2]["voters"].all { it["displayName"].asText().isNotBlank() && !it.has("email") })
        assertEquals(adminView["results"], memberResults)
        assertEquals(0, jdbc.queryForObject(
            "SELECT COUNT(*) FROM poll_audit WHERE poll_id = ? AND action = 'RESPONDED' AND actor_user_id IS NOT NULL",
            Int::class.java, UUID.fromString(pollId),
        ))

        request(post("$groupUrl/$pollId/close"), member, 403, "{}")
        request(post("$groupUrl/$pollId/close"), admin, body = "{}")
        val closed = request(post("$groupUrl/$pollId/close"), admin, body = "{}")
        assertTrue(closed["closed"].asBoolean())
        assertFalse(closed["canClose"].asBoolean())
        assertEquals(1, jdbc.queryForObject(
            "SELECT COUNT(*) FROM poll_audit WHERE poll_id = ? AND action = 'CLOSED'",
            Int::class.java, UUID.fromString(pollId),
        ))
        val finalView = detail(group, poll, member)
        assertFalse(finalView["canAnswer"].asBoolean())
        assertEquals(2, finalView["results"]["respondentCount"].asInt())
        vote(group, poll, member, pizza, expected = 409)
        vote(group, poll, member, expected = 409)
    }

    @Test
    fun `administrator edits and reopens without losing votes`() {
        val admin = session("management-admin")
        val member = session("management-member")
        val second = session("management-second")
        val group = group(admin)
        join(group, member)
        join(group, second)
        val poll = create(group, admin)
        val url = "/v1/troupes/$group/polls/${poll["id"].asText()}"
        val pizza = poll["choices"][0]
        val buffet = poll["choices"][1]
        vote(group, poll, member, pizza, buffet)
        val revision = poll["revision"].asLong()

        fun editBody(choices: List<Map<String, Any?>>, version: Long = revision): String =
            mapper.writeValueAsString(mapOf(
                "revision" to version, "question" to "Quel dîner ?", "choices" to choices,
                "deadlineDate" to "2032-03-03", "deadlineTime" to "11:00",
            ))

        val retained = listOf(
            mapOf("id" to buffet["id"].asText(), "label" to "Buffet partagé"),
            mapOf("id" to pizza["id"].asText(), "label" to "Pizzas"),
            mapOf("id" to null, "label" to "Dessert"),
        )
        request(put(url), member, 403, editBody(retained))
        request(put(url), admin, 409, editBody(retained.filterNot { it["id"] == pizza["id"].asText() }))
        val updated = request(put(url), admin, body = editBody(retained))
        assertEquals("Quel dîner ?", updated["question"].asText())
        assertEquals("2032-03-03T10:00:00Z", updated["deadline"].asText())
        assertEquals(listOf("Buffet partagé", "Pizzas", "Dessert"), updated["choices"].map { it["label"].asText() })
        assertEquals(listOf(1, 1, 0), updated["results"]["choices"].map { it["count"].asInt() })
        assertEquals(1, updated["results"]["respondentCount"].asInt())
        assertEquals(setOf(pizza["id"].asText(), buffet["id"].asText()), detail(group, poll, member)["myChoiceIds"].map(JsonNode::asText).toSet())
        request(put(url), admin, 409, editBody(retained))
        request(put("$url/response"), member, 409, mapper.writeValueAsString(mapOf("choiceIds" to listOf(pizza["id"].asText()), "revision" to revision)))

        val closed = request(post("$url/close"), admin, body = "{}")
        assertTrue(closed["canReopen"].asBoolean())
        assertFalse(detail(group, poll, member)["canReopen"].asBoolean())
        val reopenBody = mapper.writeValueAsString(mapOf("revision" to closed["revision"].asLong()))
        request(post("$url/reopen"), member, 403, reopenBody)
        val reopened = request(post("$url/reopen"), admin, body = reopenBody)
        assertFalse(reopened["closed"].asBoolean())
        assertTrue(reopened["canEdit"].asBoolean())
        assertTrue(reopened["deadline"].isNull)
        assertEquals(1, reopened["results"]["respondentCount"].asInt())
        assertEquals(1, detail(group, poll, member)["results"]["respondentCount"].asInt())
        assertFalse(containsPoll(request(get("/v1/me/inbox"), member)["pollActions"], poll))
        assertTrue(containsPoll(request(get("/v1/me/inbox"), second)["pollActions"], poll))
        request(post("$url/reopen"), admin, 409, reopenBody)
        request(post("$url/close"), admin, 409, reopenBody)
        vote(group, poll, second, buffet)
        assertEquals(2, detail(group, poll, admin)["results"]["respondentCount"].asInt())

        val expired = create(group, admin, dated = true)
        val expiredUrl = "/v1/troupes/$group/polls/${expired["id"].asText()}"
        whenever(clock.now()).thenReturn(Instant.parse("2032-03-03T09:00:00Z"))
        assertTrue(detail(group, expired, admin)["canReopen"].asBoolean())
        val reopenedExpired = request(post("$expiredUrl/reopen"), admin, body =
            """{"revision":0,"deadlineDate":"2032-03-04","deadlineTime":"10:00"}""")
        assertFalse(reopenedExpired["closed"].asBoolean())
        assertEquals("2032-03-04T09:00:00Z", reopenedExpired["deadline"].asText())
    }

    @Test
    fun `agenda inclusive bounds and deadline close without scheduled job`() {
        val admin = session("deadline-admin")
        val member = session("deadline-member")
        val firstGroup = group(admin)
        val secondGroup = group(admin)
        join(firstGroup, member)
        join(secondGroup, member)
        val first = create(firstGroup, admin, multiple = false, dated = true)
        val second = create(secondGroup, admin, dated = true)
        val choices = first["choices"]
        assertEquals("2032-03-03T09:00:00Z", first["deadline"].asText())
        val range = "/v1/me/agenda?scope=range&fromDate=2032-03-03&toDate=2032-03-03"
        val agenda = request(get(range), member)
        assertTrue(agenda["content"].isEmpty)
        assertTrue(containsPoll(agenda["pollDeadlines"], first))
        assertTrue(containsPoll(agenda["pollDeadlines"], second))
        assertTrue(agenda["pollGroups"].any { it["id"].asText() == firstGroup.toString() })
        assertTrue(agenda["pollGroups"].any { it["id"].asText() == secondGroup.toString() })
        val filtered = request(get("$range&troupeId=$firstGroup"), member)
        assertTrue(containsPoll(filtered["pollDeadlines"], first))
        assertFalse(containsPoll(filtered["pollDeadlines"], second))
        val previous = request(get("/v1/me/agenda?scope=range&fromDate=2032-03-02&toDate=2032-03-02"), member)
        assertFalse(containsPoll(previous["pollDeadlines"], first))
        assertTrue(request(get("$range&seasonId=${UUID.randomUUID()}"), member)["pollDeadlines"].isEmpty)
        assertTrue(request(get("$range&page=1"), member)["pollDeadlines"].isEmpty)
        vote(firstGroup, first, member, choices[0], choices[1], expected = 400)
        vote(firstGroup, first, member, choices[0])
        assertFalse(vote(firstGroup, first, member)["answered"].asBoolean())
        vote(firstGroup, first, member, choices[0])

        whenever(clock.now()).thenReturn(Instant.parse("2032-03-03T09:00:00Z"))
        val closed = detail(firstGroup, first, member)
        assertTrue(closed["closed"].asBoolean())
        assertEquals(1, closed["results"]["respondentCount"].asInt())
        assertFalse(containsPoll(request(get("/v1/me/inbox"), member)["pollActions"], second))
        vote(firstGroup, first, member, choices[1], expected = 409)
        assertTrue(containsPoll(request(get(range), member)["pollDeadlines"], first))
    }

    @Test
    fun `invalid publication rejected before any row is stored`() {
        val admin = session("invalid")
        val group = group(admin)
        val url = "/v1/troupes/$group/polls"
        val invalid = listOf(
            """{"question":" ","choices":["Oui","Non"],"multiple":false}""",
            """{"question":"Question","choices":["Oui"," oui "],"multiple":false}""",
            """{"question":"Question","choices":["Oui"],"multiple":false}""",
            """{"question":"Question","choices":["Oui",null],"multiple":false}""",
            """{"question":"Question","choices":null,"multiple":false}""",
            """{"question":"Question","choices":["Oui","Non"],"multiple":null}""",
            """{"question":"Question","choices":["Oui","Non"]}""",
            """{"question":"Question","choices":["Oui","Non"],"multiple":false,"deadlineDate":"2032-03-03"}""",
            """{"question":"Question","choices":["Oui","Non"],"multiple":false,"deadlineDate":"2030-01-01","deadlineTime":"10:00"}""",
            """{"question":"Question","choices":["Oui","Non"],"multiple":false,"deadlineDate":"2032-03-28","deadlineTime":"02:30"}""",
            """{"question":"Question","choices":["Oui","Non"],"multiple":false,"deadlineDate":"2032-10-31","deadlineTime":"02:30"}""",
        )
        invalid.forEach { request(post(url), admin, 400, it) }
        assertTrue(request(get(url), admin)["polls"].isEmpty)
    }

    @Test
    fun `concurrent manual closure and vote serialize at the poll lock`() {
        val admin = session("concurrent-close-admin")
        val member = session("concurrent-close-member")
        val group = group(admin)
        join(group, member)
        val poll = create(group, admin)
        val pollId = poll["id"].asText()
        val url = "/v1/troupes/$group/polls/$pollId"
        val body = mapper.writeValueAsString(mapOf("choiceIds" to listOf(poll["choices"][0]["id"].asText())))
        val pool = Executors.newFixedThreadPool(2)
        try {
            val barrier = CyclicBarrier(2)
            val vote = pool.submit<Int> {
                barrier.await(10, TimeUnit.SECONDS)
                mockMvc.perform(put("$url/response").cookie(member).with(csrf())
                    .contentType(MediaType.APPLICATION_JSON).content(body))
                    .andReturn().response.status
            }
            val close = pool.submit<JsonNode> {
                barrier.await(10, TimeUnit.SECONDS)
                request(post("$url/close"), admin, body = "{}")
            }
            val voteStatus = vote.get(20, TimeUnit.SECONDS)
            assertTrue(voteStatus == 200 || voteStatus == 409)
            val closed = close.get(20, TimeUnit.SECONDS)
            assertTrue(closed["closed"].asBoolean())
            val expectedCount = if (voteStatus == 200) 1 else 0
            assertEquals(expectedCount, closed["results"]["respondentCount"].asInt())
            assertEquals(expectedCount, detail(group, poll, member)["results"]["respondentCount"].asInt())
            request(put("$url/response"), member, 409, body)
        } finally {
            pool.shutdownNow()
        }
    }

    @Test
    fun `vote rechecks deadline after acquiring the poll lock`() {
        val admin = session("lock-admin")
        val member = session("lock-member")
        val group = group(admin)
        join(group, member)
        val poll = create(group, admin, dated = true)
        val pollId = UUID.fromString(poll["id"].asText())
        val pool = Executors.newSingleThreadExecutor()
        try {
            val started = CountDownLatch(1)
            lateinit var attempt: java.util.concurrent.Future<JsonNode>
            TransactionTemplate(transactionManager).executeWithoutResult {
                jdbc.queryForList("SELECT id FROM polls WHERE id = ? FOR UPDATE", UUID::class.java, pollId)
                attempt = pool.submit<JsonNode> {
                    started.countDown()
                    vote(group, poll, member, poll["choices"][0], expected = 409)
                }
                assertTrue(started.await(5, TimeUnit.SECONDS))
                // No vote can finish under the held lock. The clock moves across the cutoff while it is waiting.
                assertFalse(attempt.isDone)
                whenever(clock.now()).thenReturn(Instant.parse("2032-03-03T09:00:00Z"))
            }
            attempt.get(10, TimeUnit.SECONDS)
            assertEquals(0, detail(group, poll, member)["results"]["respondentCount"].asInt())
        } finally {
            pool.shutdownNow()
        }
    }
}
