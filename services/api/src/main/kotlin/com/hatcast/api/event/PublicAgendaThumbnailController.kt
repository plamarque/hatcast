package com.hatcast.api.event

import com.fasterxml.jackson.annotation.JsonProperty

import com.hatcast.api.auth.SessionUserPrincipal
import org.springframework.http.CacheControl
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.PatchMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.multipart.MultipartFile
import java.util.UUID

@RestController
class PublicAgendaThumbnailController(private val thumbnails: PublicAgendaThumbnailService) {
    @GetMapping("/v1/public/troupes/{slug}/agenda/{eventId}/thumbnail")
    fun publicThumbnail(
        @PathVariable slug: String,
        @PathVariable eventId: UUID,
        @RequestParam(required = false) size: String?,
    ): ResponseEntity<ByteArray> = thumbnailResponse(thumbnails.readPublic(slug, eventId), size, includeSource = false)

    @GetMapping(EVENT_THUMBNAIL_PATH)
    fun preview(
        @PathVariable seasonId: UUID,
        @PathVariable eventId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        @RequestParam(required = false) size: String?,
    ): ResponseEntity<ByteArray> = thumbnailResponse(thumbnails.preview(seasonId, eventId, principal), size)

    @PostMapping(EVENT_THUMBNAIL_PATH, consumes = [MediaType.MULTIPART_FORM_DATA_VALUE])
    fun upload(
        @PathVariable seasonId: UUID,
        @PathVariable eventId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        @RequestParam file: MultipartFile,
    ): ResponseEntity<Void> {
        thumbnails.updateEvent(seasonId, eventId, principal, file)
        return ResponseEntity.noContent().build()
    }

    @DeleteMapping(EVENT_THUMBNAIL_PATH)
    fun remove(
        @PathVariable seasonId: UUID,
        @PathVariable eventId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): ResponseEntity<Void> {
        thumbnails.updateEvent(seasonId, eventId, principal, null)
        return ResponseEntity.noContent().build()
    }

    @GetMapping(LIBRARY_PATH)
    fun library(
        @PathVariable seasonId: UUID,
        @PathVariable eventId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): ThumbnailLibrary = thumbnails.library(seasonId, eventId, principal)

    @GetMapping("$LIBRARY_PATH/{id}")
    fun libraryImage(
        @PathVariable seasonId: UUID,
        @PathVariable eventId: UUID,
        @PathVariable id: String,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        @RequestParam(required = false) size: String?,
    ): ResponseEntity<ByteArray> = thumbnailResponse(thumbnails.libraryImage(seasonId, eventId, principal, id), size)

    @PostMapping(LIBRARY_PATH, consumes = [MediaType.MULTIPART_FORM_DATA_VALUE])
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun uploadLibrary(
        @PathVariable seasonId: UUID,
        @PathVariable eventId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        @RequestParam name: String,
        @RequestParam file: MultipartFile,
    ) = thumbnails.uploadLibrary(seasonId, eventId, principal, name, file)

    @PutMapping("$LIBRARY_PATH/selection")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun selectLibrary(
        @PathVariable seasonId: UUID,
        @PathVariable eventId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        @RequestBody selection: ThumbnailSelection,
    ) = thumbnails.selectLibrary(seasonId, eventId, principal, selection.id)

    @PatchMapping("$LIBRARY_PATH/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun renameLibrary(
        @PathVariable seasonId: UUID,
        @PathVariable eventId: UUID,
        @PathVariable id: String,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        @RequestBody entry: ThumbnailName,
    ) = thumbnails.renameLibrary(seasonId, eventId, principal, id, entry.name)

    data class ThumbnailSelection(@JsonProperty(required = true) val id: String?)
    data class ThumbnailName(val name: String)

    @GetMapping(CATEGORY_THUMBNAIL_PATH)
    fun categoryThumbnail(
        @PathVariable troupeId: UUID,
        @PathVariable slug: String,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        @RequestParam(required = false) size: String?,
    ): ResponseEntity<ByteArray> = thumbnailResponse(thumbnails.readCategory(troupeId, slug, principal), size)

    @PostMapping(CATEGORY_THUMBNAIL_PATH, consumes = [MediaType.MULTIPART_FORM_DATA_VALUE])
    fun uploadCategory(
        @PathVariable troupeId: UUID,
        @PathVariable slug: String,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        @RequestParam file: MultipartFile,
    ): ResponseEntity<Void> {
        thumbnails.updateCategory(troupeId, slug, principal, file)
        return ResponseEntity.noContent().build()
    }

    @DeleteMapping(CATEGORY_THUMBNAIL_PATH)
    fun removeCategory(
        @PathVariable troupeId: UUID,
        @PathVariable slug: String,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): ResponseEntity<Void> {
        thumbnails.updateCategory(troupeId, slug, principal, null)
        return ResponseEntity.noContent().build()
    }

    private fun thumbnailResponse(thumbnail: AgendaThumbnail, size: String?, includeSource: Boolean = true): ResponseEntity<ByteArray> {
        val response = ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG).cacheControl(CacheControl.noStore())
        if (includeSource) response.header("X-HatCast-Thumbnail-Source", thumbnail.source)
        return response.body(if (size == "small") thumbnails.small(thumbnail).bytes else thumbnail.bytes)
    }

    private companion object {
        const val EVENT_THUMBNAIL_PATH = "/v1/seasons/{seasonId}/events/{eventId}/public-listing/thumbnail"
        const val LIBRARY_PATH = "$EVENT_THUMBNAIL_PATH/library"
        const val CATEGORY_THUMBNAIL_PATH = "/v1/troupes/{troupeId}/categories/{slug}/public-thumbnail"
    }
}
