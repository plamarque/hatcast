package com.hatcast.api.event

import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.avatar.AvatarProperties
import com.hatcast.api.organizer.OrganizerAccessService
import com.hatcast.api.troupe.TroupeAccessService
import com.hatcast.api.troupe.TroupeCategoryRepository
import com.hatcast.api.troupe.TroupeRepository
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.core.io.ClassPathResource
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.multipart.MultipartFile
import org.springframework.web.server.ResponseStatusException
import java.awt.Color
import java.awt.RenderingHints
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.time.Clock
import java.util.UUID
import javax.imageio.ImageIO
import javax.imageio.stream.MemoryCacheImageInputStream
import kotlin.math.roundToInt

data class AgendaThumbnail(val bytes: ByteArray, val source: String)

@Service
class PublicAgendaThumbnailService(
    private val jdbc: JdbcTemplate,
    private val events: EventRepository,
    private val categories: TroupeCategoryRepository,
    private val organizerAccess: OrganizerAccessService,
    private val troupeAccess: TroupeAccessService,
    private val troupes: TroupeRepository,
    private val avatarProperties: AvatarProperties,
    @Qualifier("publicAgendaClock") private val clock: Clock,
) {
    @Transactional(readOnly = true)
    fun readPublic(slug: String, eventId: UUID): AgendaThumbnail {
        val troupeId = troupes.findBySlugAndListedInDirectoryTrueAndIsDemoFalse(slug)?.id ?: throw notFound()
        val event = events.findById(eventId).orElseThrow { notFound() }
        val listing = event.publicListing()
        if (event.season.troupe.id != troupeId || !PublicListingScope.eligible(event) || !event.isAvailabilityOpen() || listing == null || !listing.startsAt.isAfter(clock.instant())) {
            throw notFound()
        }
        return resolve(event)
    }

    @Transactional(readOnly = true)
    fun preview(seasonId: UUID, eventId: UUID, principal: SessionUserPrincipal): AgendaThumbnail {
        val event = events.findByIdAndSeason_IdWithSeason(eventId, seasonId) ?: throw notFound()
        requireEventPermission(event, principal)
        return resolve(event)
    }

    @Transactional
    fun updateEvent(seasonId: UUID, eventId: UUID, principal: SessionUserPrincipal, file: MultipartFile?) {
        val event = events.findForPublicationUpdate(seasonId, eventId) ?: throw notFound()
        requireEventPermission(event, principal)
        update(ThumbnailTable.EVENT, event.id, file?.let(::prepareImage))
    }

    @Transactional(readOnly = true)
    fun readCategory(troupeId: UUID, slug: String, principal: SessionUserPrincipal): AgendaThumbnail {
        requireCategoryPermission(troupeId, principal)
        val category = categories.findByTroupe_IdAndSlug(troupeId, slug) ?: throw notFound()
        return AgendaThumbnail(read(ThumbnailTable.CATEGORY, category.id) ?: throw notFound(), "category")
    }

    @Transactional
    fun updateCategory(troupeId: UUID, slug: String, principal: SessionUserPrincipal, file: MultipartFile?) {
        requireCategoryPermission(troupeId, principal)
        val category = categories.findForThumbnailUpdate(troupeId, slug) ?: throw notFound()
        update(ThumbnailTable.CATEGORY, category.id, file?.let(::prepareImage))
    }

    private fun requireEventPermission(event: EventEntity, principal: SessionUserPrincipal) {
        if (!PublicListingScope.eligible(event)) throw notFound()
        if (!organizerAccess.canManageComposition(event.id, event.season.id, principal)) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Droits insuffisants")
        }
    }

    private fun requireCategoryPermission(troupeId: UUID, principal: SessionUserPrincipal) {
        if (troupes.findByIdAndListedInDirectoryTrueAndIsDemoFalse(troupeId) == null) throw notFound()
        troupeAccess.requireCanManageTroupe(principal, troupeId)
    }

    private fun resolve(event: EventEntity): AgendaThumbnail {
        read(ThumbnailTable.EVENT, event.id)?.let { return AgendaThumbnail(it, "event") }
        val troupeId = event.season.troupe.id
        val category = categories.findByTroupe_IdAndSlug(troupeId, SpectacleCategory.slug(event))
        if (category != null) {
            read(ThumbnailTable.CATEGORY, category.id)?.let { return AgendaThumbnail(it, "category") }
        }
        val format = when (event.templateType) {
            "cabaret", "longform", "freeform", "match", "catch", "deplacement" -> event.templateType
            else -> null
        }
        val resource = ClassPathResource("public-agenda/${format ?: "generic"}.jpg")
        return AgendaThumbnail(resource.inputStream.use { it.readBytes() }, if (format == null) "generic" else "format")
    }

    private fun read(table: ThumbnailTable, id: UUID): ByteArray? =
        jdbc.query("SELECT image_bytes FROM ${table.nameInDatabase} WHERE ${table.key} = ?", { row, _ -> row.getBytes(1) }, id)
            .firstOrNull()

    // Callers hold the parent event/category lock, including the first upload.
    private fun update(table: ThumbnailTable, id: UUID, image: ByteArray?) {
        if (image == null) {
            jdbc.update("DELETE FROM ${table.nameInDatabase} WHERE ${table.key} = ?", id)
            return
        }
        if (jdbc.update("UPDATE ${table.nameInDatabase} SET image_bytes = ? WHERE ${table.key} = ?", image, id) == 0) {
            jdbc.update("INSERT INTO ${table.nameInDatabase} (${table.key}, image_bytes) VALUES (?, ?)", id, image)
        }
    }

    private fun prepareImage(file: MultipartFile): ByteArray {
        if (file.isEmpty || file.size > minOf(1_048_576L, avatarProperties.maxBytes)) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Choisis une image JPEG ou PNG de 1 Mo maximum.")
        }
        val format = when (file.contentType) {
            "image/jpeg" -> "jpeg"
            "image/png" -> "png"
            else -> throw invalidImage()
        }
        try {
            file.inputStream.use { input ->
                MemoryCacheImageInputStream(input).use { imageInput ->
                    val reader = ImageIO.getImageReaders(imageInput).asSequence().firstOrNull() ?: throw invalidImage()
                    try {
                        if (!reader.formatName.equals(format, ignoreCase = true)) throw invalidImage()
                        reader.setInput(imageInput, true, true)
                        val width = reader.getWidth(0)
                        val height = reader.getHeight(0)
                        if (width <= 0 || height <= 0 || width.toLong() * height > 12_000_000L) throw invalidImage()
                        val scale = minOf(1.0, 640.0 / width, 480.0 / height)
                        val thumbnail = BufferedImage(
                            (width * scale).roundToInt().coerceAtLeast(1),
                            (height * scale).roundToInt().coerceAtLeast(1),
                            BufferedImage.TYPE_INT_RGB,
                        )
                        val graphics = thumbnail.createGraphics()
                        try {
                            graphics.color = Color.WHITE
                            graphics.fillRect(0, 0, thumbnail.width, thumbnail.height)
                            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR)
                            graphics.drawImage(reader.read(0), 0, 0, thumbnail.width, thumbnail.height, null)
                        } finally {
                            graphics.dispose()
                        }
                        val output = ByteArrayOutputStream()
                        if (!ImageIO.write(thumbnail, "jpeg", output) || output.size() > 524288) throw invalidImage()
                        return output.toByteArray()
                    } finally {
                        reader.dispose()
                    }
                }
            }
        } catch (_: IOException) {
            throw invalidImage()
        }
    }

    private enum class ThumbnailTable(val nameInDatabase: String, val key: String) {
        EVENT("public_event_thumbnails", "event_id"),
        CATEGORY("public_category_thumbnails", "category_id"),
    }

    private fun notFound() = ResponseStatusException(HttpStatus.NOT_FOUND, "Vignette introuvable.")

    private fun invalidImage() =
        ResponseStatusException(HttpStatus.BAD_REQUEST, "Choisis une image JPEG ou PNG valide de 12 mégapixels maximum.")
}
