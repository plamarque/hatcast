package com.hatcast.api.troupe

import com.hatcast.api.role.GroupRoleCatalog
import com.hatcast.api.role.GroupRoleCatalogJsonConverter
import jakarta.persistence.Column
import jakarta.persistence.Convert
import jakarta.persistence.Entity
import jakarta.persistence.EnumType
import jakarta.persistence.Enumerated
import jakarta.persistence.Id
import jakarta.persistence.Table
import java.time.Instant
import java.util.UUID

@Entity
@Table(name = "troupes")
class TroupeEntity(
    @Id
    val id: UUID,
    @Column(nullable = false, length = 255)
    var name: String,
    @Column(nullable = false, unique = true, length = 128)
    var slug: String,
    @Column(name = "created_at", nullable = false)
    val createdAt: Instant = Instant.now(),
    @Enumerated(EnumType.STRING)
    @Column(name = "join_policy", nullable = false, length = 16)
    var joinPolicy: TroupeJoinPolicy = TroupeJoinPolicy.OPEN,
    @Column(name = "is_demo", nullable = false)
    var isDemo: Boolean = false,
    @Column(name = "description")
    var description: String? = null,
    @Column(name = "logo_storage_key", length = 512)
    var logoStorageKey: String? = null,
    @Column(name = "logo_updated_at")
    var logoUpdatedAt: Instant? = null,
    @Column(name = "dark_logo_storage_key", length = 512)
    var darkLogoStorageKey: String? = null,
    @Column(name = "dark_logo_updated_at")
    var darkLogoUpdatedAt: Instant? = null,
    /**
     * When true, troupe appears in `GET /v1/public/troupes` (FR32 freemium default listed).
     * Admin opt-out UI deferred — column + default only in Story 4.1.
     */
    @Column(name = "listed_in_directory", nullable = false)
    var listedInDirectory: Boolean = true,
    /** Libellé affiché pour les spectacles sans `category` (compartiment principal). */
    @Column(name = "default_category_label", nullable = false, length = 128)
    var defaultCategoryLabel: String = DEFAULT_CATEGORY_LABEL,
    @Convert(converter = GroupRoleCatalogJsonConverter::class)
    // Catalog administration uses a dedicated column-only update; ordinary troupe updates must never overwrite its snapshot.
    @Column(name = "role_catalog", nullable = false, updatable = false, columnDefinition = "TEXT")
    val roleCatalog: GroupRoleCatalog = GroupRoleCatalog.historicalDefaults(),
    @Convert(converter = com.hatcast.api.event.GroupEventTypeCatalogConverter::class)
    @Column(name = "event_type_catalog", nullable = false, updatable = false, columnDefinition = "TEXT")
    val eventTypeCatalog: com.hatcast.api.event.GroupEventTypeCatalog =
        com.hatcast.api.event.GroupEventTypeCatalog.historicalDefaults(),
    @Column(name = "draw_enabled_default", nullable = false, updatable = false)
    val drawEnabledDefault: Boolean = true,
    @Column(name = "draw_role_priority", nullable = false, updatable = false, columnDefinition = "TEXT")
    val drawRolePriority: String = "[]",
    @Enumerated(EnumType.STRING)
    @Column(name = "creation_profile", nullable = false, updatable = false, length = 24)
    val creationProfile: GroupCreationProfile = GroupCreationProfile.SHOW_TROUPE,
    @Column(name = "spectacles_enabled", nullable = false, updatable = false)
    val spectaclesEnabled: Boolean = creationProfile == GroupCreationProfile.SHOW_TROUPE,
    @Column(name = "polls_enabled", nullable = false, updatable = false)
    val pollsEnabled: Boolean = true,
    @Column(name = "impro_enabled", nullable = false, updatable = false)
    val improEnabled: Boolean = false,
    @Column(name = "google_calendar_enabled", nullable = false)
    val googleCalendarEnabled: Boolean = false,
) {
    companion object {
        const val DEFAULT_CATEGORY_LABEL = "Spectacles ordinaires"
    }
}
