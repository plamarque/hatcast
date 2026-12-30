package com.hatcast.api.agenda

import com.hatcast.api.event.EVENT_LIST_VISIBILITY_JPQL
import com.hatcast.api.event.EventEntity
import com.hatcast.api.participant.ParticipantStatus
import org.springframework.data.domain.Page
import org.springframework.data.domain.Pageable
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query
import org.springframework.data.repository.query.Param
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

interface ParticipatingTroupeCatalogRow {
  val id: UUID
  val name: String
  val slug: String
}

interface ParticipatingSeasonCatalogRow {
  val id: UUID
  val title: String
  val slug: String
  val troupeId: UUID
}

interface UserAgendaRow {
  val eventId: UUID
  val eventSlug: String
  val title: String
  val startsAt: Instant
  val scheduleStartDate: java.time.LocalDate?
  val scheduleStartTime: java.time.LocalTime?
  val scheduleEndDate: java.time.LocalDate?
  val participationMode: String
  val eventNature: String
  val rolePoll: Boolean
  val simpleTeamCapacity: Int?
  val location: String?
  val description: String?
  val troupeId: UUID
  val troupeName: String
  val troupeSlug: String
  val seasonId: UUID
  val seasonSlug: String
  val seasonTitle: String
}

/** Guest invitation visibility for user agenda (ADR-0021, story 3.25). */
private const val USER_AGENDA_GUEST_EVENT_VISIBILITY =
  """
  (
    EXISTS (
      SELECT 1 FROM SeasonParticipantEntity sp
      LEFT JOIN sp.troupeMembership tm
      WHERE sp.season.id = s.id
        AND sp.status = com.hatcast.api.participant.ParticipantStatus.ACTIVE
        AND (
          sp.user.id = :userId
          OR (
            tm IS NOT NULL
            AND tm.user.id = :userId
            AND tm.status = com.hatcast.api.troupe.TroupeMembershipStatus.ACTIVE
          )
        )
        AND (
          sp.participationMode = com.hatcast.api.participant.SeasonParticipationMode.MEMBER_SYNC
          OR sp.participationMode = com.hatcast.api.participant.SeasonParticipationMode.GUEST_SEASON
          OR (
            sp.participationMode IS NULL
            AND (
              sp.invitationScope IS NULL
              OR sp.invitationScope = com.hatcast.api.participant.InvitationScope.SEASON
            )
          )
        )
        AND NOT EXISTS (
          SELECT 1 FROM EventParticipantExclusionEntity ex
          WHERE ex.id.eventId = e.id
            AND ex.id.seasonParticipantId = sp.id
        )
    )
    OR EXISTS (
      SELECT 1 FROM EventParticipantEntity ep
      LEFT JOIN ep.seasonParticipant sp
      LEFT JOIN sp.troupeMembership tm
      WHERE ep.event.id = e.id
        AND ep.status = com.hatcast.api.participant.ParticipantStatus.ACTIVE
        AND (
          ep.user.id = :userId
          OR sp.user.id = :userId
          OR (
            tm IS NOT NULL
            AND tm.user.id = :userId
            AND tm.status = com.hatcast.api.troupe.TroupeMembershipStatus.ACTIVE
          )
        )
    )
  )
  """

private const val USER_AGENDA_LINKED_SEASON_PARTICIPANT =
  """
  sp.status = com.hatcast.api.participant.ParticipantStatus.ACTIVE
  AND (
    sp.user.id = :userId
    OR (
      tm IS NOT NULL
      AND tm.user.id = :userId
      AND tm.status = com.hatcast.api.troupe.TroupeMembershipStatus.ACTIVE
    )
  )
  """

interface PreviousAgendaEvent {
  val latestStart: Instant?
  val latestEnd: LocalDate?
}

private const val USER_AGENDA_VISIBILITY = """
      AND (s.id IN :memberSeasonIds OR $USER_AGENDA_GUEST_EVENT_VISIBILITY)
      AND (:troupeId IS NULL OR t.id = :troupeId)
      AND (:seasonId IS NULL OR s.id = :seasonId)
      AND $EVENT_LIST_VISIBILITY_JPQL
    """

interface UserAgendaRepository : JpaRepository<EventEntity, UUID> {
  @Query("""
    SELECT MAX(e.startsAt) AS latestStart, MAX(CAST(e.scheduleEndDate AS LocalDate)) AS latestEnd
    FROM EventEntity e
    JOIN e.season s
    JOIN s.troupe t
    WHERE e.archived = false
      AND s.archived = false
      AND e.startsAt < :before
      AND (e.scheduleEndDate IS NULL OR e.scheduleEndDate < :beforeDate)
      AND s.id IN :historySeasonIds
      $USER_AGENDA_VISIBILITY
    """)
  fun findPreviousEvent(
    @Param("userId") userId: UUID,
    @Param("viewerUserId") viewerUserId: UUID,
    @Param("applyDraftVisibility") applyDraftVisibility: Boolean,
    @Param("memberSeasonIds") memberSeasonIds: Set<UUID>,
    @Param("historySeasonIds") historySeasonIds: Set<UUID>,
    @Param("troupeId") troupeId: UUID?,
    @Param("seasonId") seasonId: UUID?,
    @Param("before") before: Instant,
    @Param("beforeDate") beforeDate: LocalDate,
  ): PreviousAgendaEvent

  @Query(
    value =
    """
    SELECT DISTINCT
      e.id AS eventId,
      e.slug AS eventSlug,
      e.title AS title,
      e.startsAt AS startsAt,
      e.scheduleStartDate AS scheduleStartDate,
      e.scheduleStartTime AS scheduleStartTime,
      e.scheduleEndDate AS scheduleEndDate,
      e.participationMode AS participationMode,
      e.eventNature AS eventNature,
      e.rolePoll AS rolePoll,
      e.simpleTeamCapacity AS simpleTeamCapacity,
      e.location AS location,
      e.description AS description,
      t.id AS troupeId,
      t.name AS troupeName,
      t.slug AS troupeSlug,
      s.id AS seasonId,
      s.slug AS seasonSlug,
      s.title AS seasonTitle
    FROM EventEntity e
    JOIN e.season s
    JOIN s.troupe t
    WHERE e.archived = false
      AND s.archived = false
      AND (e.startsAt >= :fromInclusive OR COALESCE(e.scheduleEndDate, e.scheduleStartDate) >= :fromDate)
      AND (:bounded = false OR e.startsAt < :untilExclusive)
      AND (:includeInformational = true OR e.participationMode <> 'INFORMATION')
      $USER_AGENDA_VISIBILITY
    ORDER BY e.startsAt ASC, e.id ASC
    """,
    countQuery =
    """
    SELECT COUNT(DISTINCT e.id) FROM EventEntity e
    JOIN e.season s
    JOIN s.troupe t
    WHERE e.archived = false
      AND s.archived = false
      AND (e.startsAt >= :fromInclusive OR COALESCE(e.scheduleEndDate, e.scheduleStartDate) >= :fromDate)
      AND (:bounded = false OR e.startsAt < :untilExclusive)
      AND (:includeInformational = true OR e.participationMode <> 'INFORMATION')
      $USER_AGENDA_VISIBILITY
    """,
  )
  fun findUpcomingForUser(
    @Param("userId") userId: UUID,
    @Param("fromInclusive") fromInclusive: Instant,
    @Param("troupeId") troupeId: UUID?,
    @Param("seasonId") seasonId: UUID?,
    @Param("viewerUserId") viewerUserId: UUID,
    @Param("applyDraftVisibility") applyDraftVisibility: Boolean,
    pageable: Pageable,
    @Param("includeInformational") includeInformational: Boolean = true,
    @Param("fromDate") fromDate: java.time.LocalDate = fromInclusive.atZone(com.hatcast.api.event.EventService.AGENDA_ZONE).toLocalDate(),
    @Param("untilExclusive") untilExclusive: Instant = fromInclusive,
    @Param("bounded") bounded: Boolean = false,
    @Param("memberSeasonIds") memberSeasonIds: Set<UUID> = emptySet(),
  ): Page<UserAgendaRow>

  @Query(
    value =
    """
    SELECT DISTINCT
      e.id AS eventId,
      e.slug AS eventSlug,
      e.title AS title,
      e.startsAt AS startsAt,
      e.scheduleStartDate AS scheduleStartDate,
      e.scheduleStartTime AS scheduleStartTime,
      e.scheduleEndDate AS scheduleEndDate,
      e.participationMode AS participationMode,
      e.eventNature AS eventNature,
      e.rolePoll AS rolePoll,
      e.simpleTeamCapacity AS simpleTeamCapacity,
      e.location AS location,
      e.description AS description,
      t.id AS troupeId,
      t.name AS troupeName,
      t.slug AS troupeSlug,
      s.id AS seasonId,
      s.slug AS seasonSlug,
      s.title AS seasonTitle
    FROM EventEntity e
    JOIN e.season s
    JOIN s.troupe t
    WHERE e.archived = false
      AND s.archived = false
      AND e.id IN :eventIds
      AND $USER_AGENDA_GUEST_EVENT_VISIBILITY
    ORDER BY e.startsAt ASC, e.id ASC
    """,
  )
  fun findParticipatedEventsByIds(
    @Param("userId") userId: UUID,
    @Param("eventIds") eventIds: Collection<UUID>,
  ): List<UserAgendaRow>

  @Query(
    """
    SELECT DISTINCT s.troupe.id FROM SeasonParticipantEntity sp
    JOIN sp.season s
    LEFT JOIN sp.troupeMembership tm
    WHERE sp.status = :status
      AND $USER_AGENDA_LINKED_SEASON_PARTICIPANT
      AND (
        sp.invitationScope IS NULL
        OR sp.invitationScope = com.hatcast.api.participant.InvitationScope.SEASON
      )
      AND s.archived = false
    """,
  )
  fun findParticipatingTroupeIdsFromSeason(
    @Param("userId") userId: UUID,
    @Param("status") status: ParticipantStatus = ParticipantStatus.ACTIVE,
  ): List<UUID>

  @Query(
    """
    SELECT DISTINCT s.id FROM SeasonParticipantEntity sp
    JOIN sp.season s
    LEFT JOIN sp.troupeMembership tm
    WHERE sp.status = :status
      AND s.archived = false
      AND $USER_AGENDA_LINKED_SEASON_PARTICIPANT
      AND (
        sp.invitationScope IS NULL
        OR sp.invitationScope = com.hatcast.api.participant.InvitationScope.SEASON
      )
    """,
  )
  fun findParticipatingSeasonIdsFromSeason(
    @Param("userId") userId: UUID,
    @Param("status") status: ParticipantStatus = ParticipantStatus.ACTIVE,
  ): List<UUID>

  @Query(
    """
    SELECT CASE WHEN COUNT(sp) > 0 THEN true ELSE false END
    FROM SeasonParticipantEntity sp
    JOIN sp.season s
    LEFT JOIN sp.troupeMembership tm
    WHERE sp.status = :status
      AND s.archived = false
      AND $USER_AGENDA_LINKED_SEASON_PARTICIPANT
      AND (
        sp.invitationScope IS NULL
        OR sp.invitationScope = com.hatcast.api.participant.InvitationScope.SEASON
      )
    """,
  )
  fun existsParticipatingSeasonFromSeason(
    @Param("userId") userId: UUID,
    @Param("status") status: ParticipantStatus = ParticipantStatus.ACTIVE,
  ): Boolean

  @Query(
    """
    SELECT DISTINCT e.season.troupe.id FROM EventParticipantEntity ep
    JOIN ep.event e
    JOIN e.season s
    LEFT JOIN ep.seasonParticipant sp
    LEFT JOIN sp.troupeMembership tm
    WHERE ep.status = :status
      AND e.archived = false
      AND s.archived = false
      AND (
        ep.user.id = :userId
        OR sp.user.id = :userId
        OR (
          tm IS NOT NULL
          AND tm.user.id = :userId
          AND tm.status = com.hatcast.api.troupe.TroupeMembershipStatus.ACTIVE
        )
      )
      AND NOT EXISTS (
        SELECT 1 FROM SeasonParticipantEntity sp2
        LEFT JOIN sp2.troupeMembership tm2
        WHERE sp2.season.id = s.id
          AND sp2.status = :status
          AND (
            sp2.user.id = :userId
            OR (
              tm2 IS NOT NULL
              AND tm2.user.id = :userId
              AND tm2.status = com.hatcast.api.troupe.TroupeMembershipStatus.ACTIVE
            )
          )
          AND (
            sp2.invitationScope IS NULL
            OR sp2.invitationScope = com.hatcast.api.participant.InvitationScope.SEASON
          )
      )
    """,
  )
  fun findParticipatingTroupeIdsFromEventOnly(
    @Param("userId") userId: UUID,
    @Param("status") status: ParticipantStatus = ParticipantStatus.ACTIVE,
  ): List<UUID>

  @Query(
    """
    SELECT DISTINCT e.season.id FROM EventParticipantEntity ep
    JOIN ep.event e
    JOIN e.season s
    LEFT JOIN ep.seasonParticipant sp
    LEFT JOIN sp.troupeMembership tm
    WHERE ep.status = :status
      AND e.archived = false
      AND s.archived = false
      AND (
        ep.user.id = :userId
        OR sp.user.id = :userId
        OR (
          tm IS NOT NULL
          AND tm.user.id = :userId
          AND tm.status = com.hatcast.api.troupe.TroupeMembershipStatus.ACTIVE
        )
      )
      AND NOT EXISTS (
        SELECT 1 FROM SeasonParticipantEntity sp2
        LEFT JOIN sp2.troupeMembership tm2
        WHERE sp2.season.id = s.id
          AND sp2.status = :status
          AND (
            sp2.user.id = :userId
            OR (
              tm2 IS NOT NULL
              AND tm2.user.id = :userId
              AND tm2.status = com.hatcast.api.troupe.TroupeMembershipStatus.ACTIVE
            )
          )
          AND (
            sp2.invitationScope IS NULL
            OR sp2.invitationScope = com.hatcast.api.participant.InvitationScope.SEASON
          )
      )
    """,
  )
  fun findParticipatingSeasonIdsFromEventOnly(
    @Param("userId") userId: UUID,
    @Param("status") status: ParticipantStatus = ParticipantStatus.ACTIVE,
  ): List<UUID>

  @Query(
    """
    SELECT s.id AS seasonId, s.troupe.id AS troupeId, s.title AS seasonTitle, s.slug AS seasonSlug,
           s.troupe.name AS troupeName, s.troupe.slug AS troupeSlug
    FROM SeasonEntity s
    WHERE s.archived = false AND (
      EXISTS (
        SELECT 1 FROM SeasonParticipantEntity sp LEFT JOIN sp.troupeMembership tm
        WHERE sp.season.id = s.id AND $USER_AGENDA_LINKED_SEASON_PARTICIPANT
          AND (sp.invitationScope IS NULL OR sp.invitationScope = com.hatcast.api.participant.InvitationScope.SEASON)
      ) OR EXISTS (
        SELECT 1 FROM EventParticipantEntity ep
        JOIN ep.event e LEFT JOIN ep.seasonParticipant sp LEFT JOIN sp.troupeMembership tm
        WHERE e.season.id = s.id AND e.archived = false
          AND ep.status = com.hatcast.api.participant.ParticipantStatus.ACTIVE
          AND (ep.user.id = :userId OR sp.user.id = :userId OR
            (tm.user.id = :userId AND tm.status = com.hatcast.api.troupe.TroupeMembershipStatus.ACTIVE))
      ) OR (:includeMembers = true AND EXISTS (
        SELECT 1 FROM TroupeMembershipEntity m
        WHERE m.troupe.id = s.troupe.id AND m.user.id = :userId
          AND m.status = com.hatcast.api.troupe.TroupeMembershipStatus.ACTIVE
          AND m.baselineRole <> com.hatcast.api.troupe.TroupeBaselineRole.EXTERNE
      ))
    )
    ORDER BY s.title ASC
    """,
  )
  fun findParticipationScopes(userId: UUID, includeMembers: Boolean): List<AgendaSeasonScope>

  @Query(
    """
    SELECT e AS event, c AS composition, slot AS slot, a.status AS availability,
           CASE WHEN :platformAdmin = true OR m.id IS NOT NULL OR so.id IS NOT NULL OR eo.id IS NOT NULL
             THEN true ELSE false END AS canManage
    FROM EventEntity e
    JOIN FETCH e.season s JOIN FETCH s.troupe t
    LEFT JOIN EventCompositionEntity c ON c.eventId = e.id
    LEFT JOIN EventCompositionSlotEntity slot ON slot.eventId = e.id
    LEFT JOIN EventAvailabilityEntity a ON a.event.id = e.id AND a.user.id = :userId
    LEFT JOIN TroupeMembershipEntity m ON m.troupe.id = t.id AND m.user.id = :userId
      AND m.status = com.hatcast.api.troupe.TroupeMembershipStatus.ACTIVE
      AND m.baselineRole = com.hatcast.api.troupe.TroupeBaselineRole.TROUPE_ADMIN
    LEFT JOIN SeasonOrganizerEntity so ON so.season.id = s.id AND so.user.id = :userId
    LEFT JOIN EventOrganizerEntity eo ON eo.event.id = e.id AND eo.user.id = :userId
    WHERE e.id IN :eventIds
    """,
  )
  fun loadAgendaDetails(eventIds: Collection<UUID>, userId: UUID, platformAdmin: Boolean): List<AgendaDetailRow>

  @Query(
    """
    SELECT sp.season.id AS seasonId, sp.id AS participantId, d AS decline
    FROM SeasonParticipantEntity sp LEFT JOIN sp.troupeMembership tm
    LEFT JOIN EventCompositionDeclineEntity d ON d.eventId IN :eventIds
      AND (d.seasonParticipantId = sp.id OR d.eventParticipantId = sp.id)
    WHERE sp.season.id IN :seasonIds AND $USER_AGENDA_LINKED_SEASON_PARTICIPANT
    ORDER BY sp.id
    """,
  )
  fun findFocusParticipants(seasonIds: Collection<UUID>, eventIds: Collection<UUID>, userId: UUID): List<AgendaFocusRow>

  @Query(
    """
    SELECT CASE WHEN COUNT(ep) > 0 THEN true ELSE false END
    FROM EventParticipantEntity ep
    JOIN ep.event e
    JOIN e.season s
    LEFT JOIN ep.seasonParticipant sp
    LEFT JOIN sp.troupeMembership tm
    WHERE ep.status = :status
      AND e.archived = false
      AND s.archived = false
      AND (
        ep.user.id = :userId
        OR sp.user.id = :userId
        OR (
          tm IS NOT NULL
          AND tm.user.id = :userId
          AND tm.status = com.hatcast.api.troupe.TroupeMembershipStatus.ACTIVE
        )
      )
      AND NOT EXISTS (
        SELECT 1 FROM SeasonParticipantEntity sp2
        LEFT JOIN sp2.troupeMembership tm2
        WHERE sp2.season.id = s.id
          AND sp2.status = :status
          AND (
            sp2.user.id = :userId
            OR (
              tm2 IS NOT NULL
              AND tm2.user.id = :userId
              AND tm2.status = com.hatcast.api.troupe.TroupeMembershipStatus.ACTIVE
            )
          )
          AND (
            sp2.invitationScope IS NULL
            OR sp2.invitationScope = com.hatcast.api.participant.InvitationScope.SEASON
          )
      )
    """,
  )
  fun existsParticipatingSeasonFromEventOnly(
    @Param("userId") userId: UUID,
    @Param("status") status: ParticipantStatus = ParticipantStatus.ACTIVE,
  ): Boolean

  @Query(
    """
    SELECT s.id AS seasonId, s.troupe.id AS troupeId
    FROM SeasonEntity s, TroupeMembershipEntity tm
    WHERE tm.troupe.id = s.troupe.id
      AND tm.user.id = :userId
      AND tm.status = com.hatcast.api.troupe.TroupeMembershipStatus.ACTIVE
      AND tm.baselineRole <> com.hatcast.api.troupe.TroupeBaselineRole.EXTERNE
      AND s.archived = false
    """,
  )
  fun findMemberSeasonScopes(@Param("userId") userId: UUID): List<UserAgendaParticipationScope>

  @Query(
    """
    SELECT t.id AS id, t.name AS name, t.slug AS slug
    FROM TroupeEntity t
    WHERE t.id IN :ids
    ORDER BY t.name ASC
    """,
  )
  fun findTroupeCatalogByIds(
    @Param("ids") ids: Collection<UUID>,
  ): List<ParticipatingTroupeCatalogRow>

  @Query(
    """
    SELECT s.id AS id, s.title AS title, s.slug AS slug, s.troupe.id AS troupeId
    FROM SeasonEntity s
    WHERE s.id IN :ids
      AND s.archived = false
    ORDER BY s.title ASC
    """,
  )
  fun findSeasonCatalogByIds(
    @Param("ids") ids: Collection<UUID>,
  ): List<ParticipatingSeasonCatalogRow>
}

interface UserAgendaParticipationScope {
  val seasonId: UUID
  val troupeId: UUID
}


interface AgendaSeasonScope : UserAgendaParticipationScope {
  val seasonTitle: String
  val seasonSlug: String
  val troupeName: String
  val troupeSlug: String
}

interface AgendaDetailRow {
  val event: EventEntity
  val composition: com.hatcast.api.composition.EventCompositionEntity?
  val slot: com.hatcast.api.composition.EventCompositionSlotEntity?
  val availability: com.hatcast.api.availability.StoredAvailabilityStatus?
  val canManage: Boolean
}

interface AgendaFocusRow {
  val seasonId: UUID
  val participantId: UUID
  val decline: com.hatcast.api.composition.EventCompositionDeclineEntity?
}
