package com.hatcast.api.event

import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.avatar.AvatarProperties
import com.hatcast.api.organizer.OrganizerAccessService
import com.hatcast.api.participant.GuestInvitationAccessService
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
data class ThumbnailLibraryEntry(val id: String, val name: String, val editable: Boolean, val temporary: Boolean = false)
data class ThumbnailLibrary(
    val entries: List<ThumbnailLibraryEntry>,
    val selectedId: String?,
    val defaultId: String?,
)

@Service
class PublicAgendaThumbnailService(
    private val jdbc: JdbcTemplate,
    private val events: EventRepository,
    private val categories: TroupeCategoryRepository,
    private val organizerAccess: OrganizerAccessService,
    private val guestAccess: GuestInvitationAccessService,
    private val troupeAccess: TroupeAccessService,
    private val troupes: TroupeRepository,
    private val avatarProperties: AvatarProperties,
    @Qualifier("publicAgendaClock") private val clock: Clock,
) {
    private val activityKeys = setOf("announcement", "stage", "training")
    private val formatKeys = setOf("cabaret", "longform", "freeform", "match", "catch", "deplacement", "custom") + activityKeys

    private fun defaultArtworkKey(event: EventEntity): String =
        if (event.eventNature == "EVENT") "custom" else event.eventNature.lowercase().takeIf { it in activityKeys } ?: event.templateType

    private fun presetKey(id: String): String? =
        id.takeIf { it.startsWith("format:") }?.substringAfter(':')?.takeIf { it in formatKeys }

    @Transactional(readOnly = true)
    fun readPublic(slug: String, eventId: UUID): AgendaThumbnail {
        val troupeId = troupes.findBySlugAndListedInDirectoryTrueAndIsDemoFalse(slug)?.id ?: throw notFound()
        val event = events.findById(eventId).orElseThrow { notFound() }
        val listing = event.publicListing()
        if (event.season.archived || event.season.troupe.id != troupeId || !PublicListingScope.eligible(event) || !event.isPublished() || listing == null || !listing.startsAt.isAfter(clock.instant())) {
            throw notFound()
        }
        return resolve(event)
    }

    @Transactional(readOnly = true)
    fun preview(seasonId: UUID, eventId: UUID, principal: SessionUserPrincipal): AgendaThumbnail {
        val event = events.findByIdAndSeason_IdWithSeason(eventId, seasonId) ?: throw notFound()
        guestAccess.requireMemberOrInvitedGuestForEventOrNotFound(seasonId, eventId, principal)
        return resolve(event)
    }

    @Transactional
    fun updateEvent(seasonId: UUID, eventId: UUID, principal: SessionUserPrincipal, file: MultipartFile?) {
        val event = events.findForPublicationUpdate(seasonId, eventId) ?: throw notFound()
        requireEventPermission(event, principal)
        update(ThumbnailTable.EVENT, event.id, file?.let(::prepareImage))
        jdbc.update("DELETE FROM event_thumbnail_selection WHERE event_id = ?", event.id)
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

    @Transactional(readOnly = true)
    fun library(seasonId: UUID, eventId: UUID, principal: SessionUserPrincipal): ThumbnailLibrary {
        val event = managedEvent(seasonId, eventId, principal)
        val entries = jdbc.query(
            "SELECT id, name FROM troupe_thumbnail_library WHERE troupe_id = ? ORDER BY LOWER(name), id",
            { row, _ -> ThumbnailLibraryEntry(row.getString(1), row.getString(2), editable = true) },
            event.season.troupe.id,
        )
        val selected = selection(event.id)
        val currentFormat = "format:${defaultArtworkKey(event)}"
        val automatic = selected == null && inheritedOverride(event) == null
        return ThumbnailLibrary(
            entries,
            if (selected == "format" || automatic) currentFormat else selected,
            currentFormat,
        )
    }

    @Transactional(readOnly = true)
    fun libraryImage(seasonId: UUID, eventId: UUID, principal: SessionUserPrincipal, id: String): AgendaThumbnail {
        val event = managedEvent(seasonId, eventId, principal)
        return when (id) {
            "format" -> formatThumbnail(defaultArtworkKey(event))
            "inherited" -> resolveInherited(event)
            else -> presetKey(id)?.let(::formatThumbnail) ?: readLibraryImage(event.season.troupe.id, imageId(id))
        }
    }

    @Transactional
    fun uploadLibrary(seasonId: UUID, eventId: UUID, principal: SessionUserPrincipal, name: String, file: MultipartFile) {
        val event = managedEvent(seasonId, eventId, principal, lock = true)
        val id = UUID.randomUUID()
        jdbc.update(
            "INSERT INTO troupe_thumbnail_library(id, troupe_id, name, image_bytes) VALUES (?, ?, ?, ?)",
            id, event.season.troupe.id, libraryName(name), prepareImage(file),
        )
        saveSelection(event, id)
    }

    @Transactional
    fun selectLibrary(seasonId: UUID, eventId: UUID, principal: SessionUserPrincipal, id: String?) {
        val event = managedEvent(seasonId, eventId, principal, lock = true)
        when (id) {
            null -> jdbc.update("DELETE FROM event_thumbnail_selection WHERE event_id = ?", event.id)
            "format" -> saveSelection(event, null)
            else -> {
                val format = presetKey(id)
                if (format != null) {
                    saveSelection(event, null, format)
                    return
                }
                val imageId = imageId(id)
                readLibraryImage(event.season.troupe.id, imageId)
                saveSelection(event, imageId)
            }
        }
    }

    @Transactional
    fun renameLibrary(seasonId: UUID, eventId: UUID, principal: SessionUserPrincipal, id: String, name: String) {
        val event = managedEvent(seasonId, eventId, principal)
        if (jdbc.update(
                "UPDATE troupe_thumbnail_library SET name = ? WHERE troupe_id = ? AND id = ?",
                libraryName(name), event.season.troupe.id, imageId(id),
            ) == 0
        ) throw notFound()
    }

    private fun managedEvent(seasonId: UUID, eventId: UUID, principal: SessionUserPrincipal, lock: Boolean = false): EventEntity {
        val event = (if (lock) events.findForPublicationUpdate(seasonId, eventId)
            else events.findByIdAndSeason_IdWithSeason(eventId, seasonId)) ?: throw notFound()
        if (event.templateType == "survey" || event.archived) throw notFound()
        if (!organizerAccess.canManageComposition(eventId, seasonId, principal)) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Droits insuffisants")
        }
        return event
    }

    private fun selection(eventId: UUID): String? =
        jdbc.query("SELECT image_id, format_key FROM event_thumbnail_selection WHERE event_id = ?", { row, _ ->
            row.getObject(1, UUID::class.java)?.toString()
                ?: row.getString(2)?.let { "format:$it" }
                ?: "format"
        }, eventId).firstOrNull()

    private fun saveSelection(event: EventEntity, imageId: UUID?, format: String? = null) {
        jdbc.update("DELETE FROM event_thumbnail_selection WHERE event_id = ?", event.id)
        jdbc.update(
            "INSERT INTO event_thumbnail_selection(event_id, troupe_id, image_id, format_key) VALUES (?, ?, ?, ?)",
            event.id, event.season.troupe.id, imageId, format,
        )
    }

    private fun readLibraryImage(troupeId: UUID, id: UUID): AgendaThumbnail =
        jdbc.query(
            "SELECT image_bytes FROM troupe_thumbnail_library WHERE troupe_id = ? AND id = ?",
            { row, _ -> row.getBytes(1)?.let { AgendaThumbnail(it, "library") }
                ?: AgendaThumbnail(ClassPathResource("public-agenda/aperock-cabaret.jpg").inputStream.use { it.readBytes() }, "library") },
            troupeId, id,
        ).firstOrNull() ?: throw notFound()

    private fun imageId(value: String): UUID = runCatching { UUID.fromString(value) }.getOrElse { throw notFound() }

    private fun libraryName(value: String): String = value.trim().takeIf { it.isNotEmpty() && it.length <= 60 && it.none(Char::isISOControl) }
        ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Saisis un nom de 1 à 60 caractères.")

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
        val selected = selection(event.id) ?: return resolveInherited(event)
        return when (selected) {
            "format" -> formatThumbnail(defaultArtworkKey(event))
            else -> presetKey(selected)?.let(::formatThumbnail)
                ?: readLibraryImage(event.season.troupe.id, imageId(selected))
        }
    }

    private fun resolveInherited(event: EventEntity): AgendaThumbnail =
        inheritedOverride(event) ?: formatThumbnail(defaultArtworkKey(event))

    private fun inheritedOverride(event: EventEntity): AgendaThumbnail? {
        read(ThumbnailTable.EVENT, event.id)?.let { return AgendaThumbnail(it, "event") }
        // The implicit show compartment must not replace the default for a non-show activity.
        if (event.eventNature != "SHOW" && event.category == null) return null
        val troupeId = event.season.troupe.id
        val category = categories.findByTroupe_IdAndSlug(troupeId, SpectacleCategory.slug(event))
        if (category != null) {
            read(ThumbnailTable.CATEGORY, category.id)?.let { return AgendaThumbnail(it, "category") }
        }
        return null
    }

    private fun formatThumbnail(templateType: String): AgendaThumbnail {
        val format = when (templateType) {
            "cabaret", "longform", "freeform", "match", "catch", "deplacement", "announcement", "stage", "training" -> templateType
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
                        return encodeJpeg(resize(reader.read(0), 1080), 524_288)
                    } finally {
                        reader.dispose()
                    }
                }
            }
        } catch (_: IOException) {
            throw invalidImage()
        }
    }

    fun small(thumbnail: AgendaThumbnail): AgendaThumbnail {
        val image = ImageIO.read(thumbnail.bytes.inputStream()) ?: throw notFound()
        if (image.width <= 256 && image.height <= 256) return thumbnail
        return thumbnail.copy(bytes = encodeJpeg(resize(image, 256), 524_288))
    }

    private fun resize(image: BufferedImage, maxSide: Int): BufferedImage {
        val scale = minOf(1.0, maxSide.toDouble() / maxOf(image.width, image.height))
        val resized = BufferedImage(
            (image.width * scale).roundToInt().coerceAtLeast(1),
            (image.height * scale).roundToInt().coerceAtLeast(1),
            BufferedImage.TYPE_INT_RGB,
        )
        val graphics = resized.createGraphics()
        try {
            graphics.color = Color.WHITE
            graphics.fillRect(0, 0, resized.width, resized.height)
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR)
            graphics.drawImage(image, 0, 0, resized.width, resized.height, null)
        } finally {
            graphics.dispose()
        }
        return resized
    }

    private fun encodeJpeg(image: BufferedImage, maxBytes: Int): ByteArray {
        val writer = ImageIO.getImageWritersByFormatName("jpeg").next()
        try {
            val params = writer.defaultWriteParam
            params.compressionMode = javax.imageio.ImageWriteParam.MODE_EXPLICIT
            for (quality in listOf(0.82f, 0.65f, 0.45f)) {
                val output = ByteArrayOutputStream()
                javax.imageio.stream.MemoryCacheImageOutputStream(output).use { stream ->
                    writer.output = stream
                    params.compressionQuality = quality
                    writer.write(null, javax.imageio.IIOImage(image, null, null), params)
                }
                if (output.size() <= maxBytes) return output.toByteArray()
            }
        } finally {
            writer.dispose()
        }
        throw invalidImage()
    }

    private enum class ThumbnailTable(val nameInDatabase: String, val key: String) {
        EVENT("public_event_thumbnails", "event_id"),
        CATEGORY("public_category_thumbnails", "category_id"),
    }

    private fun notFound() = ResponseStatusException(HttpStatus.NOT_FOUND, "Vignette introuvable.")

    private fun invalidImage() =
        ResponseStatusException(HttpStatus.BAD_REQUEST, "Choisis une image JPEG ou PNG valide de 12 mégapixels maximum.")
}
