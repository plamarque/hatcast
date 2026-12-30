package com.hatcast.api.event

import com.hatcast.api.participant.GuestEventAccessJpql
import jakarta.persistence.LockModeType
import org.springframework.data.jpa.repository.Lock
import org.springframework.data.domain.Page
import org.springframework.data.domain.Pageable
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Modifying
import org.springframework.data.jpa.repository.Query
import org.springframework.data.repository.query.Param
import java.time.Instant
import java.util.UUID

interface EventRepository : JpaRepository<EventEntity, UUID> {
    fun findBySeason_IdOrderByStartsAtAsc(seasonId: UUID): List<EventEntity>

    @Query("SELECT e FROM EventEntity e JOIN FETCH e.season s JOIN FETCH s.troupe WHERE s.troupe.id = :troupeId AND e.availabilityOpenedAt IS NOT NULL AND e.archived = false AND s.archived = false")
    fun publishedForCalendar(troupeId: UUID): List<EventEntity>

    @Query("SELECT e FROM EventEntity e JOIN FETCH e.season s JOIN FETCH s.troupe WHERE s.troupe.id = :troupeId AND e.id = :eventId AND e.availabilityOpenedAt IS NOT NULL AND e.archived = false AND s.archived = false")
    fun publishedForCalendar(troupeId: UUID, eventId: UUID): List<EventEntity>

    @Query(
        """
        SELECT e FROM EventEntity e
        JOIN FETCH e.season s
        JOIN FETCH s.troupe
        WHERE e.id = :eventId AND s.id = :seasonId
        """,
    )
    fun findByIdAndSeason_IdWithSeason(
        @Param("eventId") eventId: UUID,
        @Param("seasonId") seasonId: UUID,
    ): EventEntity?

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT e FROM EventEntity e WHERE e.id = :eventId AND e.season.id = :seasonId")
    fun findForPublicationUpdate(seasonId: UUID, eventId: UUID): EventEntity?

    @Query(
        """
        SELECT new com.hatcast.api.event.PublicAgendaRow(e.id, e.publicTitle, e.description, e.publicLocation, e.publicStartsAt, e.publicEndsAt, CASE WHEN e.eventNature = 'SHOW' THEN e.bookingUrl ELSE NULL END)
        FROM EventEntity e
        WHERE e.season.troupe.id = :troupeId
          AND e.season.troupe.listedInDirectory = true AND e.season.troupe.isDemo = false
          AND e.season.archived = false AND e.archived = false AND e.availabilityOpenedAt IS NOT NULL AND e.templateType IN :showTypes
          AND TRIM(e.publicTitle) <> '' AND TRIM(e.description) <> '' AND TRIM(e.publicLocation) <> ''
          AND e.publicStartsAt >= :fromInclusive AND e.publicStartsAt < :toExclusive
          AND e.publicStartsAt > :now
          AND (e.publicStartsAt > :afterStart
               OR (e.publicStartsAt = :afterStart AND e.id > :afterId))
        ORDER BY e.publicStartsAt, e.id
        """,
    )
    fun findPublicAgenda(
        troupeId: UUID,
        showTypes: Set<String>,
        fromInclusive: Instant,
        toExclusive: Instant,
        now: Instant,
        afterStart: Instant,
        afterId: UUID,
        pageable: Pageable,
    ): List<PublicAgendaRow>

    fun findBySeason_IdAndSlug(
        seasonId: UUID,
        slug: String,
    ): EventEntity?

    fun existsBySeason_Troupe_IdAndTemplateType(troupeId: UUID, templateType: String): Boolean

    fun existsBySeason_IdAndSlug(
        seasonId: UUID,
        slug: String,
    ): Boolean

    fun existsBySeason_IdAndSlugAndIdNot(
        seasonId: UUID,
        slug: String,
        id: UUID,
    ): Boolean

    @Query(
        """
        SELECT e FROM EventEntity e
        WHERE e.season.id = :seasonId
          AND $EVENT_LIST_VISIBILITY_JPQL
        ORDER BY e.startsAt ASC
        """,
        countQuery =
        """
        SELECT COUNT(e) FROM EventEntity e
        WHERE e.season.id = :seasonId
          AND $EVENT_LIST_VISIBILITY_JPQL
        """,
    )
    fun findBySeason_IdOrderByStartsAtAsc(
        @Param("seasonId") seasonId: UUID,
        @Param("viewerUserId") viewerUserId: UUID,
        @Param("applyDraftVisibility") applyDraftVisibility: Boolean,
        pageable: Pageable,
    ): Page<EventEntity>

    @Query(
        """
        SELECT e FROM EventEntity e
        WHERE e.season.id = :seasonId
          AND e.archived = false
          AND (e.startsAt >= :fromInclusive OR COALESCE(e.scheduleEndDate, e.scheduleStartDate) >= :fromDate)
          AND $EVENT_LIST_VISIBILITY_JPQL
        ORDER BY e.startsAt ASC
        """,
        countQuery =
        """
        SELECT COUNT(e) FROM EventEntity e
        WHERE e.season.id = :seasonId
          AND e.archived = false
          AND (e.startsAt >= :fromInclusive OR COALESCE(e.scheduleEndDate, e.scheduleStartDate) >= :fromDate)
          AND $EVENT_LIST_VISIBILITY_JPQL
        """,
    )
    fun findUpcomingNonArchived(
        @Param("seasonId") seasonId: UUID,
        @Param("fromInclusive") fromInclusive: Instant,
        @Param("viewerUserId") viewerUserId: UUID,
        @Param("applyDraftVisibility") applyDraftVisibility: Boolean,
        pageable: Pageable,
        @Param("fromDate") fromDate: java.time.LocalDate = fromInclusive.atZone(EventService.AGENDA_ZONE).toLocalDate(),
    ): Page<EventEntity>

    @Query(
        """
        SELECT e FROM EventEntity e
        WHERE e.season.id = :seasonId
          AND e.archived = false
          AND e.startsAt < :beforeExclusive AND (COALESCE(e.scheduleEndDate, e.scheduleStartDate) IS NULL OR COALESCE(e.scheduleEndDate, e.scheduleStartDate) < :beforeDate)
          AND $EVENT_LIST_VISIBILITY_JPQL
        ORDER BY e.startsAt DESC
        """,
        countQuery =
        """
        SELECT COUNT(e) FROM EventEntity e
        WHERE e.season.id = :seasonId
          AND e.archived = false
          AND e.startsAt < :beforeExclusive AND (COALESCE(e.scheduleEndDate, e.scheduleStartDate) IS NULL OR COALESCE(e.scheduleEndDate, e.scheduleStartDate) < :beforeDate)
          AND $EVENT_LIST_VISIBILITY_JPQL
        """,
    )
    fun findPastNonArchived(
        @Param("seasonId") seasonId: UUID,
        @Param("beforeExclusive") beforeExclusive: Instant,
        @Param("viewerUserId") viewerUserId: UUID,
        @Param("applyDraftVisibility") applyDraftVisibility: Boolean,
        pageable: Pageable,
        @Param("beforeDate") beforeDate: java.time.LocalDate = beforeExclusive.atZone(EventService.AGENDA_ZONE).toLocalDate(),
    ): Page<EventEntity>

    @Query(
        """
        SELECT e FROM EventEntity e
        WHERE e.season.id = :seasonId
          AND e.archived = false
          AND (e.startsAt >= :fromInclusive OR COALESCE(e.scheduleEndDate, e.scheduleStartDate) >= :fromDate)
          AND ${GuestEventAccessJpql.GUEST_ACCESSIBLE_EVENT}
          AND $EVENT_LIST_VISIBILITY_JPQL
        ORDER BY e.startsAt ASC
        """,
        countQuery =
        """
        SELECT COUNT(e) FROM EventEntity e
        WHERE e.season.id = :seasonId
          AND e.archived = false
          AND (e.startsAt >= :fromInclusive OR COALESCE(e.scheduleEndDate, e.scheduleStartDate) >= :fromDate)
          AND ${GuestEventAccessJpql.GUEST_ACCESSIBLE_EVENT}
          AND $EVENT_LIST_VISIBILITY_JPQL
        """,
    )
    fun findUpcomingNonArchivedForGuest(
        @Param("seasonId") seasonId: UUID,
        @Param("fromInclusive") fromInclusive: Instant,
        @Param("guestUserId") guestUserId: UUID,
        @Param("viewerUserId") viewerUserId: UUID,
        @Param("applyDraftVisibility") applyDraftVisibility: Boolean,
        pageable: Pageable,
        @Param("fromDate") fromDate: java.time.LocalDate = fromInclusive.atZone(EventService.AGENDA_ZONE).toLocalDate(),
    ): Page<EventEntity>

    @Query(
        """
        SELECT e FROM EventEntity e
        WHERE e.season.id = :seasonId
          AND ${GuestEventAccessJpql.GUEST_ACCESSIBLE_EVENT}
          AND $EVENT_LIST_VISIBILITY_JPQL
        ORDER BY e.startsAt ASC
        """,
        countQuery =
        """
        SELECT COUNT(e) FROM EventEntity e
        WHERE e.season.id = :seasonId
          AND ${GuestEventAccessJpql.GUEST_ACCESSIBLE_EVENT}
          AND $EVENT_LIST_VISIBILITY_JPQL
        """,
    )
    fun findBySeason_IdForGuestOrderByStartsAtAsc(
        @Param("seasonId") seasonId: UUID,
        @Param("guestUserId") guestUserId: UUID,
        @Param("viewerUserId") viewerUserId: UUID,
        @Param("applyDraftVisibility") applyDraftVisibility: Boolean,
        pageable: Pageable,
    ): Page<EventEntity>

    @Query(
        """
        SELECT e FROM EventEntity e
        WHERE e.season.id = :seasonId
          AND e.archived = false
          AND e.startsAt < :beforeExclusive AND (COALESCE(e.scheduleEndDate, e.scheduleStartDate) IS NULL OR COALESCE(e.scheduleEndDate, e.scheduleStartDate) < :beforeDate)
          AND ${GuestEventAccessJpql.GUEST_ACCESSIBLE_EVENT}
          AND $EVENT_LIST_VISIBILITY_JPQL
        ORDER BY e.startsAt DESC
        """,
        countQuery =
        """
        SELECT COUNT(e) FROM EventEntity e
        WHERE e.season.id = :seasonId
          AND e.archived = false
          AND e.startsAt < :beforeExclusive AND (COALESCE(e.scheduleEndDate, e.scheduleStartDate) IS NULL OR COALESCE(e.scheduleEndDate, e.scheduleStartDate) < :beforeDate)
          AND ${GuestEventAccessJpql.GUEST_ACCESSIBLE_EVENT}
          AND $EVENT_LIST_VISIBILITY_JPQL
        """,
    )
    fun findPastNonArchivedForGuest(
        @Param("seasonId") seasonId: UUID,
        @Param("beforeExclusive") beforeExclusive: Instant,
        @Param("guestUserId") guestUserId: UUID,
        @Param("viewerUserId") viewerUserId: UUID,
        @Param("applyDraftVisibility") applyDraftVisibility: Boolean,
        pageable: Pageable,
        @Param("beforeDate") beforeDate: java.time.LocalDate = beforeExclusive.atZone(EventService.AGENDA_ZONE).toLocalDate(),
    ): Page<EventEntity>

    fun countBySeason_IdAndArchivedFalse(seasonId: UUID): Long

    @Query(
        """
        SELECT COUNT(e) FROM EventEntity e
        WHERE e.season.troupe.id = :troupeId
          AND e.season.archived = false
          AND e.archived = false
          AND e.category = :categorySlug
        """,
    )
    fun countByTroupeIdAndCategory(
        @Param("troupeId") troupeId: UUID,
        @Param("categorySlug") categorySlug: String,
    ): Long

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(
        """
        UPDATE EventEntity e SET e.category = NULL
        WHERE e.season.troupe.id = :troupeId
          AND e.category = :categorySlug
          AND e.archived = false
        """,
    )
    fun clearCategoryForTroupe(
        @Param("troupeId") troupeId: UUID,
        @Param("categorySlug") categorySlug: String,
    ): Int

    @Query(
        """
        SELECT e FROM EventEntity e
        WHERE e.season.id = :seasonId
          AND e.archived = false
        ORDER BY e.startsAt ASC
        """,
    )
    fun findNonArchivedBySeasonId(
        @Param("seasonId") seasonId: UUID,
    ): List<EventEntity>

    @Query(
        """
        SELECT DISTINCT e FROM EventEntity e
        JOIN FETCH e.season s
        JOIN FETCH s.troupe
        INNER JOIN EventCompositionEntity c ON c.eventId = e.id
        WHERE e.archived = false AND s.archived = false
          AND e.availabilityOpenedAt IS NOT NULL
          AND e.participationMode <> 'INFORMATION'
          AND c.validatedAt IS NOT NULL
          AND e.startsAt >= :fromInclusive
        ORDER BY e.startsAt ASC
        """,
    )
    fun findValidatedOpenEventsStartingFrom(
        @Param("fromInclusive") fromInclusive: Instant,
    ): List<EventEntity>

    @Query(
        """
        SELECT DISTINCT e FROM EventEntity e
        JOIN FETCH e.season s
        JOIN FETCH s.troupe
        LEFT JOIN EventCompositionEntity c ON c.eventId = e.id
        WHERE e.archived = false AND s.archived = false
          AND e.availabilityOpenedAt IS NOT NULL
          AND e.participationMode <> 'INFORMATION'
          AND (c IS NULL OR c.validatedAt IS NULL)
          AND e.startsAt >= :fromInclusive
          AND e.startsAt < :toExclusive
        ORDER BY e.startsAt ASC
        """,
    )
    fun findPublishedEventsCollectingAvailability(
        @Param("fromInclusive") fromInclusive: Instant,
        @Param("toExclusive") toExclusive: Instant,
    ): List<EventEntity>

    @Query(
        """
        SELECT e FROM EventEntity e
        JOIN FETCH e.season s
        JOIN FETCH s.troupe
        WHERE e.archived = false AND s.archived = false
          AND e.availabilityOpenedAt IS NULL
          AND e.participationMode <> 'INFORMATION'
          AND e.startsAt >= :fromInclusive
          AND e.startsAt < :toExclusive
        ORDER BY e.startsAt ASC
        """,
    )
    fun findDraftEventsStartingBetween(
        @Param("fromInclusive") fromInclusive: Instant,
        @Param("toExclusive") toExclusive: Instant,
    ): List<EventEntity>

    /**
     * Last validated event strictly before [beforeEventId] in the same category compartment.
     * Category filter aligned with [com.hatcast.api.composition.EventCompositionSlotRepository].
     */
    @Query(
        """
        SELECT e FROM EventEntity e
        INNER JOIN EventCompositionEntity c ON c.eventId = e.id
        WHERE e.season.id = :seasonId
          AND e.archived = false
          AND e.eventNature = 'SHOW'
          AND c.validatedAt IS NOT NULL
          AND (
            e.startsAt < :beforeStartsAt
            OR (e.startsAt = :beforeStartsAt AND e.createdAt < :beforeCreatedAt)
            OR (e.startsAt = :beforeStartsAt AND e.createdAt = :beforeCreatedAt AND e.id < :beforeEventId)
          )
          AND (
            (:categorySlug = 'principal' AND e.category IS NULL AND e.templateType <> 'deplacement')
            OR (:categorySlug = 'deplacements' AND (e.category = 'deplacements' OR (e.category IS NULL AND e.templateType = 'deplacement')))
            OR (:categorySlug NOT IN ('principal', 'deplacements') AND e.category = :categorySlug)
          )
        ORDER BY e.startsAt DESC, e.createdAt DESC, e.id DESC
        """,
    )
    fun findImmediateValidatedPredecessorInCategory(
        @Param("seasonId") seasonId: UUID,
        @Param("beforeEventId") beforeEventId: UUID,
        @Param("beforeStartsAt") beforeStartsAt: Instant,
        @Param("beforeCreatedAt") beforeCreatedAt: Instant,
        @Param("categorySlug") categorySlug: String,
        pageable: Pageable,
    ): List<EventEntity>
    /** Immediate validated predecessor across all categories, in calendar order. */
    @Query(
        """
        SELECT e FROM EventEntity e
        INNER JOIN EventCompositionEntity c ON c.eventId = e.id
        WHERE e.season.id = :seasonId AND e.archived = false AND e.eventNature = 'SHOW' AND c.validatedAt IS NOT NULL
          AND (e.startsAt < :beforeStartsAt
            OR (e.startsAt = :beforeStartsAt AND e.createdAt < :beforeCreatedAt)
            OR (e.startsAt = :beforeStartsAt AND e.createdAt = :beforeCreatedAt AND e.id < :beforeEventId))
        ORDER BY e.startsAt DESC, e.createdAt DESC, e.id DESC
        """,
    )
    fun findImmediateValidatedPredecessorAcrossCategories(
        @Param("seasonId") seasonId: UUID,
        @Param("beforeEventId") beforeEventId: UUID,
        @Param("beforeStartsAt") beforeStartsAt: Instant,
        @Param("beforeCreatedAt") beforeCreatedAt: Instant,
        pageable: Pageable,
    ): List<EventEntity>

}
