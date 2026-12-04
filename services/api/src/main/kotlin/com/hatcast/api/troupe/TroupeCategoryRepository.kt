package com.hatcast.api.troupe

import jakarta.persistence.LockModeType
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Lock
import org.springframework.data.jpa.repository.Query
import java.util.UUID

interface TroupeCategoryRepository : JpaRepository<TroupeCategoryEntity, UUID> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM TroupeCategoryEntity c WHERE c.troupe.id = :troupeId AND c.slug = :slug")
    fun findForThumbnailUpdate(troupeId: UUID, slug: String): TroupeCategoryEntity?

    fun findByTroupe_IdOrderByLabelAsc(troupeId: UUID): List<TroupeCategoryEntity>

    fun existsByTroupe_IdAndSlug(
        troupeId: UUID,
        slug: String,
    ): Boolean

    fun findByTroupe_IdAndSlug(
        troupeId: UUID,
        slug: String,
    ): TroupeCategoryEntity?
}
