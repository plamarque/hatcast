package com.hatcast.api.event

import com.hatcast.api.calendar.CalendarChanged
import com.hatcast.api.audit.AuditActionType
import com.hatcast.api.audit.AuditEventRecorder
import com.hatcast.api.audit.AuditRecordRequest
import com.hatcast.api.audit.AuditSnapshots
import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.availability.AvailabilityService
import com.hatcast.api.composition.CompositionLifecycleEnrichmentService
import com.hatcast.api.composition.CompositionLifecycleView
import com.hatcast.api.composition.EventCompositionSlotRepository
import com.hatcast.api.composition.WorkshopSelection
import com.hatcast.api.event.dto.CreateEventRequest
import com.hatcast.api.event.dto.EventResponseDto
import com.hatcast.api.event.dto.PagedEventsResponse
import com.hatcast.api.event.dto.ParticipantFocusSummaryDto
import com.hatcast.api.event.dto.PublicListingDto
import com.hatcast.api.event.dto.UpdateEventRequest
import com.hatcast.api.season.SeasonEventCountSync
import com.hatcast.api.season.SeasonRepository
import com.hatcast.api.organizer.OrganizerAccessService
import com.hatcast.api.participant.GuestInvitationAccessService
import com.hatcast.api.participant.GuestSeasonWorkspaceMode
import com.hatcast.api.troupe.TroupeAccessService
import com.hatcast.api.troupe.TroupeCategoryService
import com.hatcast.api.notification.EventDetailsChangeSummary
import org.springframework.context.ApplicationEventPublisher
import org.springframework.data.domain.PageRequest
import org.springframework.data.domain.Sort
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.time.Instant
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.temporal.ChronoUnit
import java.util.UUID

@Service
class EventService(
    private val eventRepository: EventRepository,
    private val slotRepository: EventCompositionSlotRepository,
    private val seasonRepository: SeasonRepository,
    private val troupeAccess: TroupeAccessService,
    private val availabilityService: AvailabilityService,
    private val participantFocusService: EventParticipantFocusService,
    private val compositionLifecycleEnrichment: CompositionLifecycleEnrichmentService,
    private val troupeCategoryService: TroupeCategoryService,
    private val seasonEventCountSync: SeasonEventCountSync,
    private val auditRecorder: AuditEventRecorder,
    private val draftVisibility: EventDraftVisibility,
    private val organizerAccess: OrganizerAccessService,
    private val eventPublisher: ApplicationEventPublisher,
    private val guestInvitationAccess: GuestInvitationAccessService,
    private val groupRoleCatalogService: com.hatcast.api.role.GroupRoleCatalogService,
    private val compositionService: com.hatcast.api.composition.CompositionService,
    private val spectaclesModuleService: com.hatcast.api.troupe.SpectaclesModuleService,
) {
    companion object {
        /** Fuseau pour la borne « début du jour civil » (liste à venir / agenda). */
        val AGENDA_ZONE: ZoneId = ZoneId.of("Europe/Paris")
    }

    @Transactional(readOnly = true)
    fun listForSeason(
        seasonId: UUID,
        page: Int,
        size: Int,
        scope: EventListScope,
        principal: SessionUserPrincipal,
        participantId: UUID? = null,
    ): PagedEventsResponse {
        val season =
            seasonRepository
                .findById(seasonId)
                .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Saison inconnue") }
        val workspaceMode = guestInvitationAccess.requireSeasonWorkspaceAccess(seasonId, principal)
        if (workspaceMode == GuestSeasonWorkspaceMode.AGENDA_ONLY && scope == EventListScope.PAST) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé pour l'historique.")
        }
        if (size < 1 || size > 100) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "size doit être entre 1 et 100")
        }
        if (page < 0) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "page invalide")
        }
        val pr =
            when (scope) {
                EventListScope.PAST ->
                    PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "startsAt"))
                else -> PageRequest.of(page, size, Sort.by(Sort.Direction.ASC, "startsAt"))
            }
        val applyDraftVisibility = draftVisibility.applyDraftVisibilityFilter(principal)
        val viewerUserId = principal.userId
        val guestFiltered =
            workspaceMode == GuestSeasonWorkspaceMode.AGENDA_ONLY ||
                workspaceMode == GuestSeasonWorkspaceMode.EVENTS_ONLY
        val p =
            when (scope) {
                EventListScope.ALL ->
                    if (guestFiltered) {
                        eventRepository.findBySeason_IdForGuestOrderByStartsAtAsc(
                            seasonId,
                            viewerUserId,
                            viewerUserId,
                            applyDraftVisibility,
                            pr,
                        )
                    } else {
                        eventRepository.findBySeason_IdOrderByStartsAtAsc(
                            seasonId,
                            viewerUserId,
                            applyDraftVisibility,
                            pr,
                        )
                    }
                EventListScope.UPCOMING -> {
                    val from = startOfTodayInclusive(AGENDA_ZONE)
                    if (guestFiltered) {
                        eventRepository.findUpcomingNonArchivedForGuest(
                            seasonId,
                            from,
                            viewerUserId,
                            viewerUserId,
                            applyDraftVisibility,
                            pr,
                        )
                    } else {
                        eventRepository.findUpcomingNonArchived(
                            seasonId,
                            from,
                            viewerUserId,
                            applyDraftVisibility,
                            pr,
                        )
                    }
                }
                EventListScope.PAST -> {
                    val before = startOfTodayInclusive(AGENDA_ZONE)
                    if (guestFiltered) {
                        eventRepository.findPastNonArchivedForGuest(
                            seasonId,
                            before,
                            viewerUserId,
                            viewerUserId,
                            applyDraftVisibility,
                            pr,
                        )
                    } else {
                        eventRepository.findPastNonArchived(
                            seasonId,
                            before,
                            viewerUserId,
                            applyDraftVisibility,
                            pr,
                        )
                    }
                }
            }
        val eventIds = p.content.map { it.id }
        val focusParticipantId =
            participantFocusService.resolveFocusParticipantId(seasonId, participantId, principal)
        val availabilityByEvent =
            if (focusParticipantId != null) {
                availabilityService.participantStatusByEventIds(
                    seasonId = seasonId,
                    eventIds = eventIds,
                    seasonParticipantId = focusParticipantId,
                )
            } else {
                availabilityService.myStatusByEventIds(eventIds, principal.userId)
            }
        val focusByEvent =
            if (focusParticipantId != null) {
                participantFocusService.summariesByEventIds(
                    season = season,
                    eventIds = eventIds,
                    focusParticipantId = focusParticipantId,
                    availabilityByEvent = availabilityByEvent,
                    principal = principal,
                )
            } else {
                emptyMap()
            }
        val lifecycleByEvent =
            compositionLifecycleEnrichment.loadViewsByEventIds(p.content, season, principal)
        val countsByEvent = availabilityService.simpleAvailabilityCountsByEvent(p.content)
        return PagedEventsResponse(
            content =
                p.content.map { event ->
                    eventResponse(
                        event,
                        myAvailabilityStatus = availabilityByEvent[event.id],
                        participantFocus = focusByEvent[event.id],
                        compositionView = lifecycleByEvent[event.id],
                        availabilityCounts = countsByEvent[event.id],
                    )
                },
            page = p.number,
            size = p.size,
            totalElements = p.totalElements,
            totalPages = p.totalPages,
        )
    }

    private fun validateWishChoices(catalog: com.hatcast.api.role.GroupRoleCatalog, eventId: UUID, offered: Map<String, Int>) {
        val labels = offered.filterValues { it > 0 }.keys.map { catalog.forEvent(eventId).requireRole(it).label }
        com.hatcast.api.role.requireUnambiguousWishLabels(labels)
    }

    private fun validateWishStorage(slots: Map<String, Int>, capacities: Map<String, Int>) {
        val converter = RoleSlotsJsonConverter()
        if (converter.convertToDatabaseColumn(slots).length > 4096 || converter.convertToDatabaseColumn(capacities).length > 4096) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Trop de souhaits pour cet événement.")
        }
    }

    private fun validateRoleCapacities(offered: Map<String, Int>, capacities: Map<String, Int>): Map<String, Int> {
        RoleTemplates.validate(capacities)
        if (capacities.keys.any { (offered[it] ?: 0) <= 0 }) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "La capacité doit correspondre à un choix proposé.")
        }
        return capacities.filterValues { it > 0 }
    }

    @Transactional
    fun create(
        seasonId: UUID,
        body: CreateEventRequest,
        principal: SessionUserPrincipal,
    ): EventResponseDto {
        val season =
            seasonRepository
                .findById(seasonId)
                .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Saison inconnue") }
        if (organizerAccess.isSeasonOrganizer(seasonId, principal)) {
            troupeAccess.requireActiveMember(principal, season.troupe.id)
        } else {
            troupeAccess.requireCanManageTroupe(principal, season.troupe.id)
        }
        if ((body.startsAt == null) == (body.schedule == null)) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Renseigne soit la date de début, soit startsAt.")
        }
        val titleTrim = body.title.trim()
        if (titleTrim.isEmpty() || titleTrim.length > 255) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Le titre doit contenir de 1 à 255 caractères.")
        }
        val mode = body.participationMode ?: "SELECTION"
        val nature = body.eventNature ?: if (mode == "INFORMATION") "ANNOUNCEMENT" else "SHOW"
        if (nature !in setOf("SHOW", "EVENT", "ANNOUNCEMENT", "STAGE", "TRAINING") ||
            (when (nature) {
                "SHOW" -> mode != "SELECTION"
                "EVENT", "STAGE", "TRAINING" -> mode !in setOf("INFORMATION", "AVAILABILITY", "SELECTION")
                else -> mode !in setOf("INFORMATION", "AVAILABILITY")
            })
        ) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Nature ou mode de participation indisponible.")
        }
        if (nature == "SHOW") spectaclesModuleService.requireEnabled(season.troupe.id)
        val information = mode == "INFORMATION"
        val simpleAvailability = mode == "AVAILABILITY"
        if ((information || simpleAvailability) && body.roleSlots.orEmpty().values.any { it != 0 }) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Ce mode de participation ne peut pas proposer de rôles.")
        }
        val eventId = UUID.randomUUID()
        val rolePoll = nature in setOf("EVENT", "STAGE", "TRAINING") && !information && !simpleAvailability
        if (!rolePoll && body.newWishes.isNotEmpty()) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Les choix concernent un événement avec collecte de souhaits.")
        val requestedType = body.templateType?.trim()?.takeIf { it.isNotEmpty() }
        val newWishes = groupRoleCatalogService.appendEventWishes(season.troupe, eventId, body.newWishes, emptyList(), emptyMap(), principal, requestedType)
        val needsRoles = !information && !simpleAvailability
        val typedActivity = !needsRoles && requestedType != null && requestedType != EventTypes.DEFAULT_LEGACY
        val catalog = if (needsRoles || typedActivity) groupRoleCatalogService.lockCatalogForEvent(season.troupe) else null
        val types = season.troupe.eventTypeCatalog
        val templateType = if (needsRoles && nature == "SHOW") requestedType ?: types.defaultType() else requestedType ?: EventTypes.DEFAULT_LEGACY
        if (typedActivity) types.requireForNature(templateType, nature)
        if (rolePoll && types.definitions[templateType]?.choiceCapacities != null &&
            !body.choiceCatalogAware && body.roleSlots != null
        ) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Actualise HatCast avant de modifier les choix de ce type.")
        }
        val roleSlots = if (information || simpleAvailability) {
            RoleTemplates.emptySlots()
        } else {
            val definition = if (nature != "SHOW" && templateType == EventTypes.DEFAULT_LEGACY) null else types.requireForNature(templateType, nature)
            val roleCatalog = requireNotNull(catalog)
            val requested = if (body.roleSlots != null) RoleTemplates.normalize(body.roleSlots) else {
                RoleTemplates.normalize(definition?.roleSlots.orEmpty().filterKeys { !roleCatalog.requireRole(it).archived })
            }
            roleCatalog.validateNeeds(requested, eventId = eventId, scope = if (nature == "SHOW") com.hatcast.api.role.GroupRoleScope.SHOW else com.hatcast.api.role.GroupRoleScope.CHOICE)
            val offered = requested + newWishes.mapValues { it.value ?: 1 }
            if (rolePoll) validateWishChoices(requireNotNull(catalog), eventId, offered)
            if (nature != "SHOW" && offered.values.none { it > 0 }) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Propose au moins un choix pour recueillir les souhaits.")
            }
            offered
        }
        if (!rolePoll && body.roleCapacities != null) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Les capacités concernent uniquement les choix proposés.")
        }
        val capacities = if (rolePoll) {
            val existing = body.roleCapacities ?: if (body.roleSlots == null) {
                types.definitions[templateType]?.choiceCapacities?.filterKeys { it !in newWishes && (roleSlots[it] ?: 0) > 0 }
                    ?: roleSlots.filter { (key, count) -> key !in newWishes && count > 0 }
            } else roleSlots.filter { (key, count) -> key !in newWishes && count > 0 }
            validateRoleCapacities(roleSlots, existing + newWishes.mapNotNull { (key, capacity) -> capacity?.let { key to it } }.toMap())
        } else emptyMap()
        if (rolePoll) validateWishStorage(roleSlots, capacities)
        val slugBase =
            body.slug?.trim()?.takeIf { it.isNotEmpty() }?.also { EventSlugGenerator.requireValidExplicitSlug(it) }
                ?: body.schedule?.let { EventSlugGenerator.forDraftTitle(titleTrim) }
                ?: EventSlugGenerator.slugify(titleTrim).also { base ->
                    if (base.isEmpty()) {
                        throw ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            "Le titre ne permet pas de générer un identifiant URL.",
                        )
                    }
                }
        val uniqueSlug =
            EventSlugGenerator.allocateUniqueSlug(seasonId, slugBase, eventRepository, null)
        val now = Instant.now()
        val category = resolveCategoryForCreate(season.troupe.id, body.category)
        val entity =
            EventEntity(
                id = eventId,
                season = season,
                title = titleTrim,
                slug = uniqueSlug,
                description = body.description?.trim()?.takeIf { it.isNotEmpty() },
                bookingUrl = normalizeBookingUrl(body.bookingUrl, nature),
                location = body.location?.trim()?.takeIf { it.isNotEmpty() },
                startsAt = body.schedule?.validatedStart() ?: requireNotNull(body.startsAt),
                archived = false,
                templateType = templateType,
                roleSlots = roleSlots,
                roleCapacities = capacities,
                rolePoll = rolePoll,
                eventNature = nature,
                participationMode = mode,
                drawEnabled = nature == "SHOW" && needsRoles && season.troupe.drawEnabledDefault,
                category = category,
                createdAt = now,
                updatedAt = now,
            )
        // Resolve legacy roleless surveys as simple availability before persisting the effective default.
        entity.drawEnabled = EventDrawEligibility.allowsDraw(entity)
        body.schedule?.storeOn(entity)
        val saved = eventRepository.save(entity)
        if (saved.isPublished()) eventPublisher.publishEvent(CalendarChanged(saved.season.troupe.id, saved.id))
        season.eventCount += 1
        season.updatedAt = now
        seasonRepository.save(season)
        auditRecorder.record(
            AuditRecordRequest(
                actionType = AuditActionType.EVENT_CREATED,
                actorUserId = principal.userId,
                troupeId = season.troupe.id,
                seasonId = seasonId,
                eventId = saved.id,
                after = AuditSnapshots.event(saved),
            ),
        )
        organizerAccess.seedEventOrganizersFromSeason(saved, principal.userId)
        if (!information) eventPublisher.publishEvent(
            EventDraftCreatedEvent(
                eventId = saved.id,
                seasonId = seasonId,
                troupeId = season.troupe.id,
                actorUserId = principal.userId,
            ),
        )
        return eventResponse(saved)
    }

    @Transactional
    fun startSelection(seasonId: UUID, eventId: UUID, principal: SessionUserPrincipal, capacity: Int? = null): EventResponseDto {
        val event = loadEventForPublicationUpdate(seasonId, eventId)
        troupeAccess.requireActiveMember(principal, event.season.troupe.id)
        if (!organizerAccess.canManageComposition(eventId, seasonId, principal)) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé")
        }
        if (event.archived || (!EventDrawEligibility.isRolePoll(event) &&
                (event.eventNature == "SHOW" || event.participationMode != "AVAILABILITY" || !event.isPublished()))) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "La sélection manuelle est indisponible pour cet événement.")
        }
        if (event.participationMode == "AVAILABILITY") {
            if (capacity == null || capacity !in 1..RoleKeys.MAX_COUNT) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Indique un nombre de places de 1 à 100.")
            }
            if (event.simpleTeamCapacity != null && event.simpleTeamCapacity != capacity) {
                throw ResponseStatusException(HttpStatus.CONFLICT, "Une équipe a déjà été activée pour cet événement.")
            }
            event.simpleTeamCapacity = capacity
        } else if (capacity != null) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Cet événement utilise les capacités de ses choix.")
        }
        WorkshopSelection.activate(event, principal.userId, auditRecorder)
        eventRepository.save(event)
        return getById(seasonId, eventId, principal)
    }

    @Transactional
    fun update(
        seasonId: UUID,
        eventId: UUID,
        body: UpdateEventRequest,
        principal: SessionUserPrincipal,
    ): EventResponseDto {
        val e = loadEventForPublicationUpdate(seasonId, eventId)
        if (!troupeAccess.isTroupeAdmin(principal, e.season.troupe.id)) {
            val seasonOrganizer = organizerAccess.isSeasonOrganizer(seasonId, principal)
            val changesDetails = body.participationMode.isPresent || body.title.isPresent || body.startsAt.isPresent || body.schedule.isPresent ||
                body.description.isPresent || body.location.isPresent ||
                body.slug.isPresent || body.category.isPresent || (e.eventNature != "SHOW" && body.templateType.isPresent) ||
                (EventDrawEligibility.isRolePoll(e) && (body.roleSlots.isPresent || body.roleCapacities.isPresent || body.newWishes.isNotEmpty() || body.reusableWishKeys.isNotEmpty() || body.renamedWishLabels.isNotEmpty()))
            val changesFormat = (e.eventNature == "SHOW" && body.templateType.isPresent) || (body.roleSlots.isPresent && !EventDrawEligibility.isRolePoll(e))
            val changesBooking = body.bookingUrl.isPresent
            if (seasonOrganizer && (changesDetails || changesBooking)) {
                troupeAccess.requireActiveMember(principal, e.season.troupe.id)
            }
            if ((changesDetails && !seasonOrganizer) || (!changesDetails && !changesFormat && !changesBooking) ||
                (changesFormat && !organizerAccess.canManageComposition(eventId, seasonId, principal)) ||
                (changesBooking && !seasonOrganizer &&
                    !organizerAccess.canManageComposition(eventId, seasonId, principal))
            ) {
                throw ResponseStatusException(HttpStatus.FORBIDDEN, "Modification non autorisée.")
            }
        }
        val beforeSnapshot = AuditSnapshots.event(e)
        val modeBefore = e.participationMode
        val resumingRolePoll = e.rolePoll
        if (body.participationMode.isPresent) {
            val mode = body.participationMode.get()
                ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Le mode de participation est obligatoire.")
            changeParticipationMode(e, mode)
        }
        if (body.roleSlots.isPresent || body.roleCapacities.isPresent || body.newWishes.isNotEmpty() ||
            body.reusableWishKeys.isNotEmpty() || body.renamedWishLabels.isNotEmpty()
        ) WorkshopSelection.requireEditable(e)
        if ((e.participationMode == "INFORMATION" || e.participationMode == "AVAILABILITY") &&
            body.roleSlots.isPresent
        ) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Ce mode de participation ne propose pas de rôles.")
        }
        if ((body.roleCapacities.isPresent || body.newWishes.isNotEmpty() || body.reusableWishKeys.isNotEmpty() || body.renamedWishLabels.isNotEmpty()) && !EventDrawEligibility.isRolePoll(e)) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Les capacités concernent uniquement les choix proposés.")
        }
        if (body.bookingUrl.isPresent) {
            if (e.archived) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Le spectacle est archivé.")
            }
            e.bookingUrl = normalizeBookingUrl(body.bookingUrl.get(), e.eventNature)
        }
        val beforeStartsAt = e.startsAt
        val beforeTimeKnown = e.scheduleStartDate == null || e.scheduleStartTime != null
        val beforeLocation = e.location
        val beforeTemplateType = e.templateType
        if (body.title.isPresent) {
            val rawTitle = body.title.get()
            if (rawTitle == null) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Le titre ne peut pas être effacé.")
            }
            val t = rawTitle.trim()
            if (t.isEmpty()) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Titre vide")
            }
            if (t.length > 255) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "title trop long (max 255).")
            }
            e.title = t
        }
        if (body.schedule.isPresent) {
            if (body.startsAt.isPresent) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Modifie soit le calendrier interne, soit startsAt.")
            }
            val schedule = body.schedule.get()
                ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "La date de début ne peut pas être effacée.")
            val projectedStart = schedule.validatedStart()
            val historicalStart = e.startsAt.atZone(AGENDA_ZONE)
            val unchangedStart = if (e.scheduleStartDate == null) {
                schedule.startDate == historicalStart.toLocalDate() &&
                    schedule.startTime == historicalStart.toLocalTime().truncatedTo(ChronoUnit.MINUTES)
            } else {
                schedule.startDate == e.scheduleStartDate && schedule.startTime == e.scheduleStartTime
            }
            if (unchangedStart) {
                schedule.validatedStart(e.startsAt)
            } else {
                e.startsAt = projectedStart
            }
            schedule.storeOn(e)
        }
        if (body.startsAt.isPresent) {
            val rawStartsAt = body.startsAt.get()
            if (rawStartsAt == null) {
                throw ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "La date de début ne peut pas être effacée.",
                )
            }
            if (e.scheduleStartDate != null && rawStartsAt != e.startsAt) {
                throw ResponseStatusException(HttpStatus.CONFLICT, "Actualise HatCast pour modifier le calendrier de cet événement.")
            }
            e.startsAt = rawStartsAt
        }
        if (body.description.isPresent) {
            val raw = body.description.get()
            if (e.publicTitle != null && raw.isNullOrBlank()) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "La description est requise pour un spectacle public.")
            }
            if (raw == null) {
                e.description = null
            } else {
                if (raw.length > 4000) {
                    throw ResponseStatusException(HttpStatus.BAD_REQUEST, "description trop longue (max 4000).")
                }
                e.description = raw.trim().takeIf { it.isNotEmpty() }
            }
        }
        if (body.location.isPresent) {
            val raw = body.location.get()
            if (raw == null) {
                e.location = null
            } else {
                if (raw.length > 512) {
                    throw ResponseStatusException(HttpStatus.BAD_REQUEST, "location trop longue (max 512).")
                }
                e.location = raw.trim().takeIf { it.isNotEmpty() }
            }
        }
        if (body.templateType.isPresent && e.templateType !in EventTypes.ALLOWED && !body.eventTypeCatalogAware) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Actualise HatCast pour modifier le type de cet événement.")
        }
        if (body.templateType.isPresent) {
            val raw = body.templateType.get()
            if (raw == null) {
                throw ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Le format ne peut pas être effacé.",
                )
            }
            val t = raw.trim()
            groupRoleCatalogService.lockCatalogForEvent(e.season.troupe)
            if (e.eventNature == "SHOW" || t != EventTypes.DEFAULT_LEGACY) {
                e.season.troupe.eventTypeCatalog.requireForNature(t, e.eventNature, e.templateType)
            }
            e.templateType = t
            if (t == "survey") e.setPublicListing(null)
        }
        val newWishes = groupRoleCatalogService.appendEventWishes(e.season.troupe, eventId, body.newWishes, body.reusableWishKeys, body.renamedWishLabels, principal, e.templateType)
        if (body.roleSlots.isPresent || newWishes.isNotEmpty()) {
            val raw = if (body.roleSlots.isPresent) body.roleSlots.get() else e.roleSlots
            if (raw == null) {
                throw ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "roleSlots doit être un objet.",
                )
            }
            // Older clients submit only the historical slot keys. A custom role is
            // removed explicitly by sending its key with a zero count.
            val existingCustomSlots = e.roleSlots.filterKeys(RoleKeys::isCustom)
            val normalized = RoleTemplates.normalize(existingCustomSlots + raw + newWishes.mapValues { it.value ?: 1 })
            val catalog = groupRoleCatalogService.lockCatalogForEvent(e.season.troupe)
            catalog.validateNeeds(normalized, e.roleSlots, eventId, if (e.eventNature == "SHOW") com.hatcast.api.role.GroupRoleScope.SHOW else com.hatcast.api.role.GroupRoleScope.CHOICE)
            if (EventDrawEligibility.isRolePoll(e)) {
                validateWishChoices(catalog, eventId, normalized)
                availabilityService.requireNoWishVotesRemoved(e, normalized)
            }
            if (EventDrawEligibility.isRolePoll(e) && normalized.values.none { it > 0 }) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Propose au moins un choix pour recueillir les souhaits.")
            }
            e.roleSlots = normalized
            if (EventDrawEligibility.isRolePoll(e)) {
                e.roleCapacities = e.roleCapacities.filterKeys { (normalized[it] ?: 0) > 0 }
            }
        }
        if (body.roleCapacities.isPresent || newWishes.isNotEmpty()) {
            val capacities = if (body.roleCapacities.isPresent) body.roleCapacities.get() ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "roleCapacities doit être un objet.") else e.roleCapacities
            e.roleCapacities = validateRoleCapacities(e.roleSlots, capacities + newWishes.mapNotNull { (key, capacity) -> capacity?.let { key to it } }.toMap())
        }
        if (EventDrawEligibility.isRolePoll(e)) {
            if (body.renamedWishLabels.isNotEmpty()) validateWishChoices(groupRoleCatalogService.lockCatalogForEvent(e.season.troupe), eventId, e.roleSlots)
            if (e.roleSlots.values.none { it > 0 }) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Propose au moins un choix pour recueillir les souhaits.")
            }
            validateWishStorage(e.roleSlots, e.roleCapacities)
        }
        if (e.manualSelection && (body.roleSlots.isPresent || body.roleCapacities.isPresent)) {
            WorkshopSelection.checkOccupancy(e, slotRepository.findByEventId(eventId))
        }
        if (body.slug.isPresent) {
            val rawSlug = body.slug.get()
            if (rawSlug == null) {
                throw ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "L’identifiant URL ne peut pas être effacé.",
                )
            }
            EventSlugGenerator.requireValidExplicitSlug(rawSlug)
            e.slug =
                EventSlugGenerator.allocateUniqueSlug(
                    seasonId,
                    rawSlug.trim(),
                    eventRepository,
                    e.id,
                )
        }
        if (body.category.isPresent) {
            val raw = body.category.get()
            e.category =
                if (raw == null) {
                    null
                } else {
                    troupeCategoryService.requireExistingCategory(e.season.troupe.id, raw)
                }
        }
        e.updatedAt = Instant.now()
        val saved = eventRepository.save(e)
        if (body.title.isPresent || body.startsAt.isPresent || body.schedule.isPresent ||
            body.description.isPresent || body.location.isPresent || body.slug.isPresent
        ) {
            eventPublisher.publishEvent(CalendarChanged(saved.season.troupe.id, saved.id))
        }
        val afterSnapshot = AuditSnapshots.event(saved)
        val (beforeDiff, afterDiff) = AuditSnapshots.mapDiff(beforeSnapshot, afterSnapshot)
        if (beforeDiff != null && afterDiff != null) {
            auditRecorder.record(
                AuditRecordRequest(
                    actionType = AuditActionType.EVENT_UPDATED,
                    actorUserId = principal.userId,
                    troupeId = saved.season.troupe.id,
                    seasonId = seasonId,
                    eventId = saved.id,
                    before = beforeDiff,
                    after = afterDiff,
                ),
            )
        }
        if (saved.eventNature == "SHOW" && saved.isPublished() && !saved.archived &&
            saved.startsAt.truncatedTo(ChronoUnit.MICROS) != beforeStartsAt.truncatedTo(ChronoUnit.MICROS)
        ) {
            compositionService.reopenAfterStartChange(saved, beforeStartsAt, principal.userId)
        }
        maybePublishEventDetailsChanged(
            saved = saved,
            seasonId = seasonId,
            actorUserId = principal.userId,
            beforeStartsAt = beforeStartsAt,
            beforeTimeKnown = beforeTimeKnown,
            beforeLocation = beforeLocation,
            beforeTemplateType = beforeTemplateType,
        )
        if (modeBefore == "INFORMATION" && saved.participationMode != "INFORMATION" && saved.isPublished() &&
            !resumingRolePoll && !availabilityService.hasRecordedResponses(saved) && !saved.manualSelection
        ) {
            eventPublisher.publishEvent(
                EventAvailabilityOpenedEvent(
                    eventId = saved.id,
                    seasonId = seasonId,
                    troupeId = saved.season.troupe.id,
                    actorUserId = principal.userId,
                ),
            )
        }
        return eventResponse(saved)
    }

    private fun changeParticipationMode(event: EventEntity, mode: String) {
        if (mode == event.participationMode) return
        if (event.simpleTeamCapacity != null) throw ResponseStatusException(HttpStatus.CONFLICT, "Une équipe est déjà activée pour cet événement.")
        val allowed = when (event.eventNature) {
            "EVENT", "STAGE", "TRAINING" -> setOf("INFORMATION", "AVAILABILITY", "SELECTION")
            "ANNOUNCEMENT" -> setOf("INFORMATION", "AVAILABILITY")
            else -> emptySet()
        }
        if (mode !in allowed) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Ce mode de participation ne convient pas à cet événement.")
        }
        if (event.archived) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "L’événement est archivé.")
        }
        if (event.participationMode == "SELECTION" && !event.rolePoll) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Cet ancien mode de sélection n’est pas modifiable.")
        }
        if (event.manualSelection && mode == "AVAILABILITY") {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Réactive la sélection existante pour conserver les affectations.")
        }
        val retainedMode = if (event.rolePoll) "SELECTION" else "AVAILABILITY"
        if (mode != "INFORMATION" && mode != retainedMode && availabilityService.hasRecordedResponses(event)) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Des réponses existent déjà. Réactive le mode de disponibilité précédent.")
        }
        // Keep configured wishes while availability is disabled. A return to simple
        // availability explicitly discards the empty wish configuration.
        if (mode == "SELECTION") {
            event.rolePoll = true
        } else if (mode == "AVAILABILITY") {
            event.rolePoll = false
            event.roleSlots = RoleTemplates.emptySlots()
            event.roleCapacities = emptyMap()
        }
        event.participationMode = mode
    }

    private fun normalizeBookingUrl(raw: String?, eventNature: String): String? {
        val value = raw?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        if (eventNature != "SHOW") {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "La billetterie est réservée aux spectacles.")
        }
        val uri = runCatching { java.net.URI(value) }.getOrNull()
        if (uri?.host.isNullOrEmpty() || uri?.scheme?.lowercase() !in setOf("http", "https")) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Le lien de billetterie doit être une URL HTTP ou HTTPS valide.")
        }
        return value
    }

    private fun maybePublishEventDetailsChanged(
        saved: EventEntity,
        seasonId: UUID,
        actorUserId: UUID,
        beforeStartsAt: Instant,
        beforeTimeKnown: Boolean,
        beforeLocation: String?,
        beforeTemplateType: String,
    ) {
        if (!saved.isAvailabilityOpen() || saved.archived) {
            return
        }
        val afterTimeKnown = saved.scheduleStartDate == null || saved.scheduleStartTime != null
        val startsAtChange =
            if (saved.startsAt != beforeStartsAt || beforeTimeKnown != afterTimeKnown) {
                EventDetailsChangeSummary.StartsAtChange(beforeStartsAt, saved.startsAt, beforeTimeKnown, afterTimeKnown)
            } else {
                null
            }
        val locationChange =
            if (saved.location != beforeLocation) {
                EventDetailsChangeSummary.LocationChange(beforeLocation, saved.location)
            } else {
                null
            }
        val templateTypeChange =
            if (saved.templateType != beforeTemplateType) {
                EventDetailsChangeSummary.TemplateTypeChange(
                    beforeTemplateType, saved.templateType,
                    saved.season.troupe.eventTypeCatalog.definitions[beforeTemplateType]?.label,
                    saved.season.troupe.eventTypeCatalog.definitions[saved.templateType]?.label,
                )
            } else {
                null
            }
        if (startsAtChange == null && locationChange == null && templateTypeChange == null) {
            return
        }
        eventPublisher.publishEvent(
            EventDetailsChangedEvent(
                eventId = saved.id,
                seasonId = seasonId,
                troupeId = saved.season.troupe.id,
                actorUserId = actorUserId,
                changeSummary =
                    EventDetailsChangeSummary(
                        startsAtChange = startsAtChange,
                        locationChange = locationChange,
                        templateTypeChange = templateTypeChange,
                    ),
            ),
        )
    }

    @Transactional(readOnly = true)
    fun getBySlug(
        seasonId: UUID,
        slug: String,
        principal: SessionUserPrincipal,
    ): EventResponseDto {
        val season =
            seasonRepository
                .findById(seasonId)
                .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Saison inconnue") }
        val e =
            eventRepository.findBySeason_IdAndSlug(seasonId, slug.trim())
                ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Événement inconnu")
        guestInvitationAccess.requireMemberOrInvitedGuestForEventOrNotFound(seasonId, e.id, principal)
        val availability = availabilityService.myStatusByEventIds(listOf(e.id), principal.userId)
        val lifecycle =
            compositionLifecycleEnrichment
                .loadViewsByEventIds(listOf(e), season, principal)[e.id]
        return eventResponse(
            e,
            myAvailabilityStatus = availability[e.id],
            compositionView = lifecycle,
        )
    }

    @Transactional(readOnly = true)
    fun getById(
        seasonId: UUID,
        eventId: UUID,
        principal: SessionUserPrincipal,
    ): EventResponseDto {
        val e = loadEventInSeason(seasonId, eventId)
        guestInvitationAccess.requireMemberOrInvitedGuestForEventOrNotFound(seasonId, eventId, principal)
        val season =
            seasonRepository
                .findById(seasonId)
                .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Saison inconnue") }
        val availability = availabilityService.myStatusByEventIds(listOf(eventId), principal.userId)
        val lifecycle =
            compositionLifecycleEnrichment
                .loadViewsByEventIds(listOf(e), season, principal)[eventId]
        return eventResponse(
            e,
            myAvailabilityStatus = availability[eventId],
            compositionView = lifecycle,
        )
    }

    @Transactional
    fun archive(
        seasonId: UUID,
        eventId: UUID,
        principal: SessionUserPrincipal,
        informationDraft: Boolean = false,
    ): EventResponseDto {
        val e = loadEventForPublicationUpdate(seasonId, eventId)
        requireArchiveAccess(e, principal, informationDraft)
        if (!e.archived) {
            val beforeArchived = e.archived
            e.archived = true
            e.setPublicListing(null)
            e.updatedAt = Instant.now()
            eventRepository.save(e)
            eventPublisher.publishEvent(CalendarChanged(e.season.troupe.id, e.id))
            seasonEventCountSync.recountEvents(seasonId)
            auditRecorder.record(
                AuditRecordRequest(
                    actionType = AuditActionType.EVENT_ARCHIVED,
                    actorUserId = principal.userId,
                    troupeId = e.season.troupe.id,
                    seasonId = seasonId,
                    eventId = e.id,
                    before = mapOf("archived" to beforeArchived, "title" to e.title),
                    after = mapOf("archived" to true, "title" to e.title),
                ),
            )
            eventPublisher.publishEvent(
                EventArchivedEvent(
                    eventId = e.id,
                    seasonId = seasonId,
                    troupeId = e.season.troupe.id,
                    actorUserId = principal.userId,
                ),
            )
        }
        return eventResponse(e)
    }

    @Transactional
    fun unarchive(
        seasonId: UUID,
        eventId: UUID,
        principal: SessionUserPrincipal,
        informationDraft: Boolean = false,
    ): EventResponseDto {
        val e = loadEventForPublicationUpdate(seasonId, eventId)
        requireArchiveAccess(e, principal, informationDraft)
        if (e.archived) {
            val beforeArchived = e.archived
            e.archived = false
            e.updatedAt = Instant.now()
            eventRepository.save(e)
            eventPublisher.publishEvent(CalendarChanged(e.season.troupe.id, e.id))
            seasonEventCountSync.recountEvents(seasonId)
            auditRecorder.record(
                AuditRecordRequest(
                    actionType = AuditActionType.EVENT_UNARCHIVED,
                    actorUserId = principal.userId,
                    troupeId = e.season.troupe.id,
                    seasonId = seasonId,
                    eventId = e.id,
                    before = mapOf("archived" to beforeArchived, "title" to e.title),
                    after = mapOf("archived" to false, "title" to e.title),
                ),
            )
        }
        return eventResponse(e)
    }

    @Transactional
    fun openAvailability(
        seasonId: UUID,
        eventId: UUID,
        principal: SessionUserPrincipal,
        publicListing: PublicListingDto? = null,
    ): EventResponseDto {
        val e = loadEventForPublicationUpdate(seasonId, eventId)
        if (!organizerAccess.canManageComposition(eventId, seasonId, principal)) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Droits insuffisants")
        }
        if (e.archived) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Événement archivé")
        }
        if (publicListing != null) requirePublicListingEligible(e, publicListing)
        if (e.availabilityOpenedAt != null) {
            if (publicListing != null) savePublicListing(e, publicListing)
            return eventResponse(e)
        }
        val beforeSnapshot = AuditSnapshots.event(e)
        val now = Instant.now()
        e.availabilityOpenedAt = now
        if (publicListing != null) e.setPublicListing(publicListing)
        e.updatedAt = now
        val saved = eventRepository.save(e)
        eventPublisher.publishEvent(CalendarChanged(saved.season.troupe.id, saved.id))
        val afterSnapshot = AuditSnapshots.event(saved)
        auditRecorder.record(
            AuditRecordRequest(
                actionType = AuditActionType.EVENT_AVAILABILITY_OPENED,
                actorUserId = principal.userId,
                troupeId = saved.season.troupe.id,
                seasonId = seasonId,
                eventId = saved.id,
                before = beforeSnapshot,
                after = afterSnapshot,
            ),
        )
        if (saved.participationMode != "INFORMATION") eventPublisher.publishEvent(
            EventAvailabilityOpenedEvent(
                eventId = saved.id,
                seasonId = seasonId,
                troupeId = saved.season.troupe.id,
                actorUserId = principal.userId,
            ),
        )
        val lifecycle =
            compositionLifecycleEnrichment
                .loadViewsByEventIds(listOf(saved), saved.season, principal)[saved.id]
        return eventResponse(saved, compositionView = lifecycle)
    }

    @Transactional
    fun closeAvailability(
        seasonId: UUID,
        eventId: UUID,
        principal: SessionUserPrincipal,
    ): EventResponseDto {
        val e = loadEventForPublicationUpdate(seasonId, eventId)
        if (!organizerAccess.canManageComposition(eventId, seasonId, principal)) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Droits insuffisants")
        }
        if (e.archived) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Événement archivé")
        }
        if (e.availabilityOpenedAt == null) {
            val lifecycle =
                compositionLifecycleEnrichment
                    .loadViewsByEventIds(listOf(e), e.season, principal)[e.id]
            return eventResponse(e, compositionView = lifecycle)
        }
        val beforeSnapshot = AuditSnapshots.event(e)
        val now = Instant.now()
        e.availabilityOpenedAt = null
        e.setPublicListing(null)
        e.updatedAt = now
        val saved = eventRepository.save(e)
        eventPublisher.publishEvent(CalendarChanged(saved.season.troupe.id, saved.id))
        val afterSnapshot = AuditSnapshots.event(saved)
        auditRecorder.record(
            AuditRecordRequest(
                actionType = AuditActionType.EVENT_AVAILABILITY_CLOSED,
                actorUserId = principal.userId,
                troupeId = saved.season.troupe.id,
                seasonId = seasonId,
                eventId = saved.id,
                before = beforeSnapshot,
                after = afterSnapshot,
            ),
        )
        val lifecycle =
            compositionLifecycleEnrichment
                .loadViewsByEventIds(listOf(saved), saved.season, principal)[saved.id]
        return eventResponse(saved, compositionView = lifecycle)
    }

    @Transactional
    fun updatePublicListing(
        seasonId: UUID,
        eventId: UUID,
        principal: SessionUserPrincipal,
        listing: PublicListingDto?,
    ): EventResponseDto {
        val e = loadEventForPublicationUpdate(seasonId, eventId)
        if (!organizerAccess.canManageComposition(eventId, seasonId, principal)) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Droits insuffisants")
        }
        if (listing != null) {
            requirePublicListingEligible(e, listing)
            if (!e.isPublished()) {
                throw ResponseStatusException(HttpStatus.CONFLICT, "Publie d’abord le spectacle dans HatCast.")
            }
        } else if (!PublicListingScope.eligibleTroupe(e.season.troupe)) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Diffusion indisponible pour cette troupe.")
        }
        savePublicListing(e, listing)
        val lifecycle =
            compositionLifecycleEnrichment
                .loadViewsByEventIds(listOf(e), e.season, principal)[e.id]
        return eventResponse(e, compositionView = lifecycle)
    }

    private fun requirePublicListingEligible(event: EventEntity, listing: PublicListingDto) {
        if (!PublicListingScope.eligible(event)) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Diffusion indisponible pour cet événement.")
        }
        val end = listing.endsAt
        if (end != null && end.truncatedTo(ChronoUnit.MICROS) <= listing.startsAt.truncatedTo(ChronoUnit.MICROS)) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "L’heure de fin publique doit être après l’heure de début.")
        }
    }

    private fun savePublicListing(event: EventEntity, listing: PublicListingDto?) {
        if (event.publicListing() == listing) return
        event.setPublicListing(listing)
        event.updatedAt = Instant.now()
        eventRepository.save(event)
        eventPublisher.publishEvent(CalendarChanged(event.season.troupe.id, event.id))
    }

    private fun eventResponse(
        event: EventEntity,
        myAvailabilityStatus: String? = null,
        participantFocus: ParticipantFocusSummaryDto? = null,
        compositionView: CompositionLifecycleView? = null,
        availabilityCounts: com.hatcast.api.event.dto.AvailabilityCountsDto? = availabilityService.simpleAvailabilityCounts(event),
    ): EventResponseDto = EventResponseDto.from(
        event,
        myAvailabilityStatus,
        participantFocus,
        compositionView,
        PublicListingScope.eligible(event),
        availabilityCounts,
    )

    private fun requireArchiveAccess(
        event: EventEntity,
        principal: SessionUserPrincipal,
        informationDraft: Boolean,
    ) {
        val season = event.season
        if (informationDraft && organizerAccess.isSeasonOrganizer(season.id, principal)) {
            troupeAccess.requireActiveMember(principal, season.troupe.id)
        } else {
            troupeAccess.requireCanManageTroupe(principal, season.troupe.id)
        }
        if (informationDraft && (event.participationMode != "INFORMATION" || event.isPublished())) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "L’annonce n’est plus un brouillon d’information.")
        }
    }

    private fun loadEventForPublicationUpdate(seasonId: UUID, eventId: UUID): EventEntity =
        eventRepository.findForPublicationUpdate(seasonId, eventId)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Événement inconnu")

    private fun loadEventInSeason(
        seasonId: UUID,
        eventId: UUID,
    ): EventEntity {
        val e =
            eventRepository
                .findById(eventId)
                .orElseThrow { ResponseStatusException(HttpStatus.NOT_FOUND, "Événement inconnu") }
        if (e.season.id != seasonId) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Événement inconnu")
        }
        return e
    }

    private fun resolveCategoryForCreate(
        troupeId: UUID,
        raw: String?,
    ): String? {
        if (raw == null) {
            return null
        }
        return troupeCategoryService.requireExistingCategory(troupeId, raw)
    }

    private fun startOfTodayInclusive(zone: ZoneId): Instant {
        val z: ZonedDateTime = ZonedDateTime.now(zone)
        return z.toLocalDate().atStartOfDay(zone).toInstant()
    }
}

enum class EventListScope {
    ALL,
    UPCOMING,
    PAST,
}
