package com.hatcast.api.event

import com.fasterxml.jackson.databind.ObjectMapper
import com.hatcast.api.season.SeasonEntity
import com.hatcast.api.season.SeasonRepository
import com.hatcast.api.troupe.TroupeEntity
import com.hatcast.api.troupe.TroupeRepository
import org.junit.jupiter.api.Test
import org.mockito.kotlin.whenever
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.mock.mockito.MockBean
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.content
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.time.Instant
import java.util.UUID

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class PublicAgendaIntegrationTest {
    @Autowired private lateinit var mvc: MockMvc
    @Autowired private lateinit var mapper: ObjectMapper
    @Autowired private lateinit var events: EventRepository
    @Autowired private lateinit var seasons: SeasonRepository
    @Autowired private lateinit var troupes: TroupeRepository
    @MockBean(name = "publicAgendaClock") private lateinit var clock: Clock

    private val now = Instant.parse("2032-01-03T11:00:00Z")
    private val route = "/v1/public/troupes/fictive-a/agenda"

    @Test
    fun `anonymous projected feed pages across seasons and Paris offsets`() {
        whenever(clock.instant()).thenReturn(now)
        val troupe = troupes.save(TroupeEntity(
            id = UUID.fromString("abbc4e05-317d-48e8-8730-d3d2c61ce707"),
            name = "Troupe fictive A",
            slug = "fictive-a",
        ))
        val home = season(troupe, "home")
        val nextSeason = season(troupe, "second")
        val other = season(troupes.save(TroupeEntity(id = UUID.randomUUID(), name = "Troupe fictive B", slug = "fictive-b")), "other")
        val winter = save(home, "winter", "2032-01-04T19:00:00Z", id = UUID(0, 1))
        val bookingUrl = "https://example.test/tickets"
        val sameStart = save(home, "tie", "2032-01-04T19:00:00Z", id = UUID(0, 2), bookingUrl = bookingUrl)
        val summer = save(nextSeason, "summer", "2032-04-04T18:00:00Z", publicEnd = "2032-04-04T19:45:00Z")
        val otherEvent = save(other, "another-troupe", "2032-01-04T19:00:00Z")
        save(home, "open-without-opt-in", "2032-01-04T19:00:00Z").setPublicListing(null)
        save(home, "draft", "2032-01-04T19:00:00Z", open = false)
        save(home, "archived", "2032-01-04T19:00:00Z", archived = true)
        save(home, "survey", "2032-01-04T19:00:00Z", type = "survey")
        save(home, "past", "2032-01-03T10:59:59Z")
        save(home, "missing", "2032-01-04T19:00:00Z", description = null)
        save(home, "boundary", "2032-04-04T22:00:00Z")

        val first = mvc.perform(get(route).param("to", "2032-04-05").param("limit", "1"))
            .andExpect(status().isOk)
            .andExpect(content().json("""
                {"events":[{"id":"${winter.id}","title":"winter","description":"Texte public","location":"Salle",
                "startsAt":"2032-01-04T20:00:00+01:00","endsAt":"2032-01-05T00:00:00+01:00","timeZone":"Europe/Paris",
                "thumbnailUrl":"https://localhost/v1/public/troupes/fictive-a/agenda/${winter.id}/thumbnail"}]}
            """.trimIndent()))
            .andExpect(jsonPath("$.events[0].length()").value(8))
            .andReturn()
        val cursor = mapper.readTree(first.response.contentAsByteArray).get("nextCursor").asText()
        mvc.perform(get(route).param("cursor", cursor).param("limit", "1")).andExpect(status().isBadRequest)
        val otherRoute = "/v1/public/troupes/fictive-b/agenda"
        mvc.perform(get(otherRoute).param("cursor", cursor)).andExpect(status().isBadRequest)
        mvc.perform(get(otherRoute))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.events.length()").value(1))
            .andExpect(jsonPath("$.events[0].id").value(otherEvent.id.toString()))
        val second = mvc.perform(get(route).param("cursor", cursor))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.events[0].id").value(sameStart.id.toString()))
            .andExpect(jsonPath("$.events[0].bookingUrl").value(bookingUrl))
            .andReturn()
        val next = mapper.readTree(second.response.contentAsByteArray).get("nextCursor").asText()
        mvc.perform(get(route).param("cursor", next))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.events[0].id").value(summer.id.toString()))
            .andExpect(jsonPath("$.events[0].startsAt").value("2032-04-04T20:00:00+02:00"))
            .andExpect(jsonPath("$.events[0].endsAt").value("2032-04-04T21:45:00+02:00"))
            .andExpect(jsonPath("$.nextCursor").doesNotExist())
        mvc.perform(get(route))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.events.length()").value(2))
    }

    @Test
    fun `public activity remains listed without exposing a legacy booking URL`() {
        whenever(clock.instant()).thenReturn(now)
        val troupe = troupes.save(TroupeEntity(id = UUID.randomUUID(), name = "Troupe fictive A", slug = "fictive-a"))
        val event = save(season(troupe, "home"), "atelier", "2032-01-04T19:00:00Z", bookingUrl = "https://example.test/tickets")
        event.eventNature = "TRAINING"
        event.participationMode = "AVAILABILITY"
        events.save(event)
        mvc.perform(get(route))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.events[0].id").value(event.id.toString()))
            .andExpect(jsonPath("$.events[0].bookingUrl").doesNotExist())
    }

    @Test
    fun `invalid parameters fail and a successful empty response has no cursor`() {
        whenever(clock.instant()).thenReturn(now)
        troupes.save(TroupeEntity(id = UUID.randomUUID(), name = "Troupe fictive A", slug = "fictive-a"))
        mvc.perform(get(route)).andExpect(status().isOk).andExpect(content().json("{\"events\":[]}", true))
        for ((key, value) in listOf(
            "cursor" to "not-a-cursor", "cursor" to "", "from" to "2032-02-31",
            "limit" to "0", "limit" to "101", "to" to "2032-01-03", "to" to "2032-07-03",
        )) {
            mvc.perform(get(route).param(key, value)).andExpect(status().isBadRequest)
        }
        mvc.perform(get(route).param("limit", "1", "2")).andExpect(status().isBadRequest)
    }

    @Test
    fun `default end adds elapsed hours across the Paris daylight saving transition`() {
        whenever(clock.instant()).thenReturn(now)
        val troupe = troupes.save(TroupeEntity(
            id = UUID.fromString("abbc4e05-317d-48e8-8730-d3d2c61ce707"),
            name = "Troupe fictive A",
            slug = "fictive-a",
        ))
        save(season(troupe, "home"), "dst", "2032-03-27T22:00:00Z")
        mvc.perform(get(route).param("from", "2032-03-27").param("to", "2032-03-28"))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.events[0].startsAt").value("2032-03-27T23:00:00+01:00"))
            .andExpect(jsonPath("$.events[0].endsAt").value("2032-03-28T04:00:00+02:00"))
    }

    @Test
    fun `unknown private and demo troupes return not found even when dates were confirmed`() {
        whenever(clock.instant()).thenReturn(now)
        val privateTroupe = troupes.save(TroupeEntity(
            id = UUID.randomUUID(), name = "Troupe privée", slug = "fictive-private", listedInDirectory = false,
        ))
        val demoTroupe = troupes.save(TroupeEntity(
            id = UUID.randomUUID(), name = "Démo", slug = "fictive-demo", isDemo = true,
        ))
        for (troupe in listOf(privateTroupe, demoTroupe)) {
            save(season(troupe, "home"), "confirmed", "2032-01-04T19:00:00Z")
        }
        for (slug in listOf(privateTroupe.slug, demoTroupe.slug, "unknown-troupe")) {
            mvc.perform(get("/v1/public/troupes/$slug/agenda")).andExpect(status().isNotFound)
            mvc.perform(get("/v1/public/troupes/$slug/agenda").param("unknown", "invalid"))
                .andExpect(status().isNotFound)
        }
    }

    private fun season(troupe: TroupeEntity, slug: String) =
        seasons.save(SeasonEntity(troupe = troupe, slug = slug, title = slug))

    private fun save(
        season: SeasonEntity,
        slug: String,
        publicStart: String,
        id: UUID = UUID.randomUUID(),
        open: Boolean = true,
        archived: Boolean = false,
        type: String = "cabaret",
        description: String? = "Texte public",
        publicEnd: String? = null,
        bookingUrl: String? = null,
    ) = events.save(EventEntity(
        id = id,
        season = season,
        slug = slug,
        title = "Titre interne",
        description = description,
        bookingUrl = bookingUrl,
        location = "Lieu de rendez-vous",
        startsAt = now,
        archived = archived,
        templateType = type,
        availabilityOpenedAt = now.takeIf { open },
        publicTitle = slug,
        publicDescription = "Ancienne description publique à ignorer",
        publicLocation = "Salle",
        publicStartsAt = Instant.parse(publicStart),
        publicEndsAt = publicEnd?.let(Instant::parse),
    ))
}
