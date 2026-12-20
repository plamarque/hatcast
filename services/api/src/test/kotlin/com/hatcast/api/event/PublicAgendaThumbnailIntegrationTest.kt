package com.hatcast.api.event

import com.hatcast.api.organizer.OrganizerAccessService
import com.hatcast.api.season.SeasonEntity
import com.hatcast.api.season.SeasonRepository
import com.hatcast.api.support.TestAuthSupport
import com.hatcast.api.troupe.TroupeCategoryEntity
import com.hatcast.api.troupe.TroupeCategoryRepository
import com.hatcast.api.troupe.TroupeEntity
import com.hatcast.api.troupe.TroupeRepository
import com.hatcast.api.troupe.TroupeMembershipEntity
import com.hatcast.api.troupe.TroupeMembershipRepository
import com.hatcast.api.troupe.TroupeMembershipStatus
import com.hatcast.api.user.UserEntity
import com.hatcast.api.user.UserRepository
import com.fasterxml.jackson.databind.ObjectMapper
import org.junit.jupiter.api.Assertions.assertArrayEquals
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Test
import org.mockito.kotlin.whenever
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.mock.mockito.MockBean
import org.springframework.http.MediaType
import org.springframework.mock.web.MockMultipartFile
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.content
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.header
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import org.springframework.transaction.annotation.Transactional
import java.awt.Color
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import java.time.Clock
import java.time.Instant
import java.util.UUID
import javax.imageio.ImageIO

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class PublicAgendaThumbnailIntegrationTest {
    @Autowired private lateinit var mvc: MockMvc
    @Autowired private lateinit var events: EventRepository
    @Autowired private lateinit var seasons: SeasonRepository
    @Autowired private lateinit var troupes: TroupeRepository
    @Autowired private lateinit var categories: TroupeCategoryRepository
    @Autowired private lateinit var users: UserRepository
    @Autowired private lateinit var memberships: TroupeMembershipRepository
    @Autowired private lateinit var mapper: ObjectMapper
    @MockBean(name = "publicAgendaClock") private lateinit var clock: Clock
    @MockBean private lateinit var organizerAccess: OrganizerAccessService

    private val now = Instant.parse("2032-01-03T11:00:00Z")
    private val principal = TestAuthSupport.testPrincipal()
    private val session = authentication(UsernamePasswordAuthenticationToken(principal, null, emptyList()))
    private val firstTroupeId = UUID.fromString("abbc4e05-317d-48e8-8730-d3d2c61ce707")

    @Test
    fun `resolve event then category then format then generic and hide images after withdrawal`() {
        whenever(clock.instant()).thenReturn(now)
        val troupe = troupes.save(TroupeEntity(id = firstTroupeId, slug = "fictive-a", name = "Troupe fictive"))
        val category = categories.save(TroupeCategoryEntity(troupe = troupe, slug = "aperock", label = "Apérock"))
        val season = seasons.save(SeasonEntity(troupe = troupe, slug = "fictive", title = "Saison fictive"))
        val local = saveEvent(season, category.slug)
        val principalUrl = "/v1/seasons/${season.id}/events/${local.id}/public-listing/thumbnail"
        val categoryUrl = "/v1/troupes/${troupe.id}/categories/${category.slug}/public-thumbnail"
        val publicUrl = "/v1/public/troupes/fictive-a/agenda/${local.id}/thumbnail"

        val fallback = mvc.perform(get(publicUrl)).andExpect(status().isOk)
            .andExpect(content().contentType(MediaType.IMAGE_JPEG)).andExpect(header().string("Cache-Control", "no-store"))
            .andReturn().response.contentAsByteArray
        mvc.perform(get(principalUrl).with(session)).andExpect(status().isNotFound)

        addMembership(troupe)
        mvc.perform(get(principalUrl).with(session)).andExpect(status().isOk)
        mvc.perform(get("$principalUrl/library").with(session)).andExpect(status().isForbidden)

        whenever(organizerAccess.canManageComposition(local.id, season.id, principal)).thenReturn(true)
        mvc.perform(get(principalUrl).with(session)).andExpect(header().string("X-HatCast-Thumbnail-Source", "format"))
        // Seed the category thumbnail through JDBC to isolate troupe-admin auth from this controller test.
        val encoded = jpeg(Color.BLUE)
        categoryImage(category.id, encoded)
        mvc.perform(get(principalUrl).with(session)).andExpect(header().string("X-HatCast-Thumbnail-Source", "category"))
        assertArrayEquals(encoded, mvc.perform(get(publicUrl)).andReturn().response.contentAsByteArray)
        mvc.perform(get(categoryUrl)).andExpect(status().isUnauthorized)
        mvc.perform(multipart(principalUrl).file(MockMultipartFile("file", "fake.png", "image/png", byteArrayOf(1, 2, 3)))
            .with(session).with(csrf()))
            .andExpect(status().isBadRequest)
        mvc.perform(multipart(principalUrl).file(MockMultipartFile("file", "show.jpg", "image/jpeg", jpeg(Color.RED)))
            .with(session).with(csrf()))
            .andExpect(status().isNoContent)
        mvc.perform(get(principalUrl).with(session)).andExpect(header().string("X-HatCast-Thumbnail-Source", "event"))
        val dedicated = mvc.perform(get(publicUrl)).andReturn().response.contentAsByteArray
        assertFalse(dedicated.contentEquals(encoded))
        mvc.perform(delete(principalUrl).with(session).with(csrf())).andExpect(status().isNoContent)
        assertArrayEquals(encoded, mvc.perform(get(publicUrl)).andReturn().response.contentAsByteArray)

        local.category = null
        assertArrayEquals(fallback, mvc.perform(get(publicUrl)).andReturn().response.contentAsByteArray)
        local.templateType = "custom"
        mvc.perform(get(principalUrl).with(session)).andExpect(header().string("X-HatCast-Thumbnail-Source", "generic"))
        local.setPublicListing(null)
        mvc.perform(get(publicUrl)).andExpect(status().isNotFound)
        assertEquals(now, local.availabilityOpenedAt)
    }

    @Test
    fun `past drafts or another troupe cannot use the anonymous image URL`() {
        whenever(clock.instant()).thenReturn(now)
        val troupe = troupes.save(TroupeEntity(id = firstTroupeId, slug = "fictive-a", name = "Troupe fictive"))
        val other = troupes.save(TroupeEntity(id = UUID.randomUUID(), slug = "fictive-b", name = "Autre troupe fictive"))
        val season = seasons.save(SeasonEntity(troupe = troupe, slug = "fictive", title = "Saison fictive"))
        val otherSeason = seasons.save(SeasonEntity(troupe = other, slug = "fictive", title = "Saison fictive"))
        val draft = saveEvent(season).also { it.availabilityOpenedAt = null }
        val past = saveEvent(season).also { it.publicStartsAt = now.minusSeconds(1) }
        val archived = saveEvent(season).also { it.archived = true }
        val otherEvent = saveEvent(otherSeason)
        val privateTroupe = troupes.save(TroupeEntity(
            id = UUID.randomUUID(), slug = "fictive-private", name = "Privée", listedInDirectory = false,
        ))
        val demo = troupes.save(TroupeEntity(
            id = UUID.randomUUID(), slug = "fictive-demo", name = "Démo", isDemo = true,
        ))
        for (hidden in listOf(draft, past, archived, otherEvent)) {
            mvc.perform(get("/v1/public/troupes/fictive-a/agenda/${hidden.id}/thumbnail")).andExpect(status().isNotFound)
        }
        mvc.perform(get("/v1/public/troupes/fictive-b/agenda/${otherEvent.id}/thumbnail")).andExpect(status().isOk)
        for (troupeWithoutAgenda in listOf(privateTroupe, demo)) {
            val hiddenSeason = seasons.save(SeasonEntity(troupe = troupeWithoutAgenda, slug = "fictive", title = "Saison fictive"))
            val hiddenEvent = saveEvent(hiddenSeason)
            mvc.perform(get("/v1/public/troupes/${troupeWithoutAgenda.slug}/agenda/${hiddenEvent.id}/thumbnail"))
                .andExpect(status().isNotFound)
        }
    }

    @Test
    fun `upload is atomic and shared images stay scoped and linked after rename`() {
        val troupe = troupes.save(TroupeEntity(id = firstTroupeId, slug = "fictive-a", name = "Troupe fictive"))
        val other = troupes.save(TroupeEntity(id = UUID.randomUUID(), slug = "fictive-b", name = "Autre troupe"))
        addMembership(troupe)
        addMembership(other)
        val season = seasons.save(SeasonEntity(troupe = troupe, slug = "fictive", title = "Saison fictive"))
        val otherSeason = seasons.save(SeasonEntity(troupe = other, slug = "fictive", title = "Saison fictive"))
        val first = saveEvent(season)
        val second = saveEvent(season)
        val foreign = saveEvent(otherSeason)
        for (event in listOf(first, second, foreign)) {
            whenever(organizerAccess.canManageComposition(event.id, event.season.id, principal)).thenReturn(true)
        }
        fun path(event: EventEntity) = "/v1/seasons/${event.season.id}/events/${event.id}/public-listing/thumbnail"
        val firstLibrary = "${path(first)}/library"
        val secondLibrary = "${path(second)}/library"
        val foreignLibrary = "${path(foreign)}/library"

        mvc.perform(multipart(firstLibrary).file(MockMultipartFile("file", "x.png", "image/png", byteArrayOf(1)))
            .param("name", "Image brisée").with(session).with(csrf())).andExpect(status().isBadRequest)
        mvc.perform(get(firstLibrary).with(session))
            .andExpect(jsonPath("$.entries").isEmpty).andExpect(jsonPath("$.selectedId").value("format:cabaret"))
        mvc.perform(multipart(firstLibrary).file(MockMultipartFile("file", "x.jpg", "image/jpeg", jpeg(Color.RED)))
            .param("name", "Affiche de Noël").with(session).with(csrf())).andExpect(status().isNoContent)
        val library = mvc.perform(get(firstLibrary).with(session)).andExpect(jsonPath("$.entries[0].name").value("Affiche de Noël"))
            .andReturn().response.contentAsByteArray
        val id = mapper.readTree(library)["selectedId"].asText()
        fun select(endpoint: String) = put("$endpoint/selection").contentType(MediaType.APPLICATION_JSON)
            .content("""{"id":"$id"}""").with(session).with(csrf())
        mvc.perform(select(secondLibrary)).andExpect(status().isNoContent)
        mvc.perform(put("$secondLibrary/selection").contentType(MediaType.APPLICATION_JSON)
            .content("{}").with(session).with(csrf())).andExpect(status().isBadRequest)
        mvc.perform(get("$foreignLibrary/$id").with(session)).andExpect(status().isNotFound)
        mvc.perform(select(foreignLibrary)).andExpect(status().isNotFound)
        mvc.perform(get(foreignLibrary).with(session)).andExpect(jsonPath("$.selectedId").value("format:cabaret"))
        mvc.perform(patch("$secondLibrary/$id").contentType(MediaType.APPLICATION_JSON)
            .content("""{"name":"Affiche partagée"}""").with(session).with(csrf())).andExpect(status().isNoContent)
        mvc.perform(get(firstLibrary).with(session)).andExpect(jsonPath("$.entries[0].name").value("Affiche partagée"))
        val image = mvc.perform(get("$firstLibrary/$id").with(session))
            .andExpect(status().isOk).andReturn().response.contentAsByteArray
        for (event in listOf(first, second)) {
            assertArrayEquals(image, mvc.perform(get(path(event)).with(session))
                .andExpect(status().isOk).andReturn().response.contentAsByteArray)
        }
    }

    @Test
    fun `each activity has a default standard artwork and all presets are selectable`() {
        val troupe = troupes.saveAndFlush(TroupeEntity(id = firstTroupeId, slug = "fictive-activities", name = "Troupe fictive"))
        addMembership(troupe)
        val season = seasons.save(SeasonEntity(troupe = troupe, slug = "fictive", title = "Saison fictive"))
        for (nature in listOf("ANNOUNCEMENT", "STAGE", "TRAINING")) {
            val event = saveEvent(season).also {
                it.eventNature = nature
                it.participationMode = "INFORMATION"
                it.templateType = "custom"
                events.saveAndFlush(it)
            }
            whenever(organizerAccess.canManageComposition(event.id, season.id, principal)).thenReturn(true)
            val endpoint = "/v1/seasons/${season.id}/events/${event.id}/public-listing/thumbnail"
            val key = nature.lowercase()
            val expected = javaClass.getResourceAsStream("/public-agenda/$key.jpg")!!.use { it.readBytes() }
            mvc.perform(get("$endpoint/library").with(session))
                .andExpect(status().isOk)
                .andExpect(jsonPath("$.defaultId").value("format:$key"))
                .andExpect(jsonPath("$.selectedId").value("format:$key"))
            assertArrayEquals(expected, mvc.perform(get(endpoint).with(session))
                .andExpect(status().isOk).andReturn().response.contentAsByteArray)
            for (choice in listOf("announcement", "stage", "training")) {
                mvc.perform(put("$endpoint/library/selection").contentType(MediaType.APPLICATION_JSON)
                    .content("""{"id":"format:$choice"}""").with(session).with(csrf()))
                    .andExpect(status().isNoContent)
                val image = javaClass.getResourceAsStream("/public-agenda/$choice.jpg")!!.use { it.readBytes() }
                assertArrayEquals(image, mvc.perform(get(endpoint).with(session))
                    .andExpect(status().isOk).andReturn().response.contentAsByteArray)
            }
            mvc.perform(put("$endpoint/library/selection").contentType(MediaType.APPLICATION_JSON)
                .content("""{"id":null}""").with(session).with(csrf())).andExpect(status().isNoContent)
            assertArrayEquals(expected, mvc.perform(get(endpoint).with(session))
                .andExpect(status().isOk).andReturn().response.contentAsByteArray)
        }
    }

    @Test
    fun `packaged Aperock artwork is ready to select and used by the show`() {
        val troupe = troupes.saveAndFlush(TroupeEntity(id = firstTroupeId, slug = "fictive-aperock", name = "Troupe fictive"))
        addMembership(troupe)
        val season = seasons.save(SeasonEntity(troupe = troupe, slug = "fictive", title = "Saison fictive"))
        val event = saveEvent(season)
        whenever(organizerAccess.canManageComposition(event.id, season.id, principal)).thenReturn(true)
        val id = UUID.randomUUID()
        jdbc.update("INSERT INTO troupe_thumbnail_library(id, troupe_id, name) VALUES (?, ?, ?)", id, troupe.id, "Cabaret à l’Apérock")

        val endpoint = "/v1/seasons/${season.id}/events/${event.id}/public-listing/thumbnail"
        mvc.perform(get("$endpoint/library").with(session))
            .andExpect(jsonPath("$.entries[0].temporary").value(false))
        mvc.perform(put("$endpoint/library/selection").contentType(MediaType.APPLICATION_JSON)
            .content("""{"id":"format:match"}""").with(session).with(csrf())).andExpect(status().isNoContent)
        mvc.perform(get("$endpoint/library").with(session))
            .andExpect(jsonPath("$.selectedId").value("format:match"))
            .andExpect(jsonPath("$.defaultId").value("format:cabaret"))
        val match = javaClass.getResourceAsStream("/public-agenda/match.jpg")!!.use { it.readBytes() }
        assertArrayEquals(match, mvc.perform(get(endpoint).with(session))
            .andExpect(status().isOk).andReturn().response.contentAsByteArray)
        val expected = javaClass.getResourceAsStream("/public-agenda/aperock-cabaret.jpg")!!.use { it.readBytes() }
        val preview = mvc.perform(get("$endpoint/library/$id").with(session))
            .andExpect(status().isOk).andReturn().response.contentAsByteArray
        assertArrayEquals(expected, preview)
        mvc.perform(put("$endpoint/library/selection").contentType(MediaType.APPLICATION_JSON)
            .content("""{"id":"$id"}""").with(session).with(csrf())).andExpect(status().isNoContent)
        val selected = mvc.perform(get(endpoint).with(session))
            .andExpect(status().isOk).andReturn().response.contentAsByteArray
        assertArrayEquals(expected, selected)
        val mobile = mvc.perform(get(endpoint).param("size", "small").with(session))
            .andExpect(status().isOk).andReturn().response.contentAsByteArray
        val decoded = ImageIO.read(mobile.inputStream())
        org.junit.jupiter.api.Assertions.assertEquals(256, maxOf(decoded.width, decoded.height))
        org.junit.jupiter.api.Assertions.assertTrue(mobile.size * 3 < selected.size)
    }

    private fun addMembership(troupe: TroupeEntity) {
        val user = users.findById(principal.userId).orElseGet {
            users.save(UserEntity(id = principal.userId, googleSub = principal.googleSub, email = principal.email))
        }
        memberships.save(TroupeMembershipEntity(troupe = troupe, user = user, status = TroupeMembershipStatus.ACTIVE, displayName = "Membre"))
    }

    @Autowired private lateinit var jdbc: org.springframework.jdbc.core.JdbcTemplate

    private fun categoryImage(categoryId: UUID, image: ByteArray) {
        categories.flush()
        jdbc.update("INSERT INTO public_category_thumbnails (category_id, image_bytes) VALUES (?, ?)", categoryId, image)
    }

    private fun saveEvent(season: SeasonEntity, category: String? = null) =
        events.save(EventEntity(
            season = season,
            title = "Spectacle",
            slug = UUID.randomUUID().toString(),
            templateType = "cabaret",
            category = category,
            startsAt = now,
            availabilityOpenedAt = now,
            publicTitle = "Spectacle fictif",
            description = "Description publique",
            publicLocation = "Salle fictive",
            publicStartsAt = now.plusSeconds(86400),
        ))

    private fun jpeg(color: Color): ByteArray {
        val image = BufferedImage(10, 10, BufferedImage.TYPE_INT_RGB)
        val graphics = image.createGraphics()
        graphics.color = color
        graphics.fillRect(0, 0, image.width, image.height)
        graphics.dispose()
        return ByteArrayOutputStream().also { ImageIO.write(image, "jpeg", it) }.toByteArray()
    }
}
