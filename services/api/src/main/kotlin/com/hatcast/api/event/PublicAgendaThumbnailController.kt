package com.hatcast.api.event

import com.hatcast.api.auth.SessionUserPrincipal
import org.springframework.http.CacheControl
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.multipart.MultipartFile
import java.util.UUID

@RestController
class PublicAgendaThumbnailController(private val thumbnails: PublicAgendaThumbnailService) {
    @GetMapping("/v1/public/troupes/{slug}/agenda/{eventId}/thumbnail")
    fun publicThumbnail(@PathVariable slug: String, @PathVariable eventId: UUID): ResponseEntity<ByteArray> =
        thumbnailResponse(thumbnails.readPublic(slug, eventId), includeSource = false)

    @GetMapping(EVENT_THUMBNAIL_PATH)
    fun preview(
        @PathVariable seasonId: UUID,
        @PathVariable eventId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): ResponseEntity<ByteArray> = thumbnailResponse(thumbnails.preview(seasonId, eventId, principal))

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

    @GetMapping(CATEGORY_THUMBNAIL_PATH)
    fun categoryThumbnail(
        @PathVariable troupeId: UUID,
        @PathVariable slug: String,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): ResponseEntity<ByteArray> = thumbnailResponse(thumbnails.readCategory(troupeId, slug, principal))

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

    private fun thumbnailResponse(thumbnail: AgendaThumbnail, includeSource: Boolean = true): ResponseEntity<ByteArray> {
        val response = ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG).cacheControl(CacheControl.noStore())
        if (includeSource) response.header("X-HatCast-Thumbnail-Source", thumbnail.source)
        return response.body(thumbnail.bytes)
    }

    private companion object {
        const val EVENT_THUMBNAIL_PATH = "/v1/seasons/{seasonId}/events/{eventId}/public-listing/thumbnail"
        const val CATEGORY_THUMBNAIL_PATH = "/v1/troupes/{troupeId}/categories/{slug}/public-thumbnail"
    }
}
