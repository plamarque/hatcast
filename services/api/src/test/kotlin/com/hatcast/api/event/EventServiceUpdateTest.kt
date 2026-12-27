package com.hatcast.api.event

import com.hatcast.api.audit.AuditEventRecorder
import com.hatcast.api.availability.AvailabilityService
import com.hatcast.api.composition.CompositionLifecycleEnrichmentService
import com.hatcast.api.event.dto.PublicListingDto
import com.hatcast.api.event.dto.UpdateEventRequest
import com.hatcast.api.season.SeasonEntity
import com.hatcast.api.season.SeasonEventCountSync
import com.hatcast.api.season.SeasonRepository
import com.hatcast.api.support.TestAuthSupport
import com.hatcast.api.troupe.TroupeAccessService
import com.hatcast.api.troupe.TroupeEntity
import com.hatcast.api.organizer.OrganizerAccessService
import com.hatcast.api.participant.GuestInvitationAccessService
import com.hatcast.api.troupe.TroupeCategoryService
import org.junit.jupiter.api.Assertions.assertEquals
import org.springframework.context.ApplicationEventPublisher
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import org.mockito.kotlin.argumentCaptor
import org.mockito.kotlin.verify
import org.mockito.kotlin.any
import org.mockito.kotlin.doNothing
import org.mockito.kotlin.doThrow
import org.mockito.kotlin.mock
import org.mockito.kotlin.verifyNoInteractions
import org.mockito.kotlin.whenever
import org.openapitools.jackson.nullable.JsonNullable
import org.springframework.http.HttpStatus
import org.springframework.web.server.ResponseStatusException
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.util.UUID

class EventServiceUpdateTest {
    private val eventRepository = mock<EventRepository>()
    private val seasonRepository = mock<SeasonRepository>()
    private val troupeAccess = mock<TroupeAccessService>()
    private val availabilityService = mock<AvailabilityService>()
    private val participantFocusService = mock<EventParticipantFocusService>()
    private val compositionLifecycleEnrichment = mock<CompositionLifecycleEnrichmentService>()
    private val troupeCategoryService = mock<TroupeCategoryService>()
    private val seasonEventCountSync = mock<SeasonEventCountSync>()
    private val auditRecorder = mock<AuditEventRecorder>()
    private val draftVisibility = mock<EventDraftVisibility>()
    private val organizerAccess = mock<OrganizerAccessService>()
    private val eventPublisher = mock<ApplicationEventPublisher>()
    private val guestInvitationAccess = mock<GuestInvitationAccessService>()
    private val groupRoleCatalogService = mock<com.hatcast.api.role.GroupRoleCatalogService>()
    private val troupeId = UUID.fromString("a0000001-0000-4000-8000-000000000001")
    private val seasonId = UUID.fromString("22222222-2222-2222-2222-222222222222")
    private val eventId = UUID.fromString("33333333-3333-3333-3333-333333333333")

    private val service =
        EventService(
            eventRepository,
            mock(),
            seasonRepository,
            troupeAccess,
            availabilityService,
            participantFocusService,
            compositionLifecycleEnrichment,
            troupeCategoryService,
            seasonEventCountSync,
            auditRecorder,
            draftVisibility,
            organizerAccess,
            eventPublisher,
            guestInvitationAccess,
            groupRoleCatalogService,
            mock(),
            mock(),
        )

    private val principal = TestAuthSupport.testPrincipal()

    @BeforeEach
    fun setup() {
        whenever(groupRoleCatalogService.lockCatalogForEvent(any())).thenReturn(com.hatcast.api.role.GroupRoleCatalog.historicalDefaults())
        doNothing().whenever(troupeAccess).requireCanManageTroupe(any(), any())
        whenever(troupeAccess.isTroupeAdmin(principal, troupeId)).thenReturn(true)
        whenever(eventRepository.save(any())).thenAnswer { it.getArgument(0) }
    }

    private fun baseEvent(): EventEntity {
        val troupe =
            TroupeEntity(
                id = troupeId,
                name = "Troupe",
                slug = "troupe-slug",
            )
        val season =
            SeasonEntity(
                id = seasonId,
                troupe = troupe,
                slug = "saison-slug",
                title = "Saison",
            )
        return EventEntity(
            id = eventId,
            season = season,
            title = "Spectacle",
            slug = "spectacle",
            description = "Ancienne description",
            location = "Salle A",
            startsAt = Instant.parse("2030-01-01T20:00:00Z"),
        )
    }

    @Test
    fun `publish with explicit public fields and withdraw without closing availability`() {
        val event = baseEvent()
        whenever(eventRepository.findForPublicationUpdate(seasonId, eventId)).thenReturn(event)
        whenever(organizerAccess.canManageComposition(eventId, seasonId, principal)).thenReturn(true)
        val listing = PublicListingDto(
            "Titre public", "Description publique", "Lieu public",
            Instant.parse("2030-01-01T22:00:00Z"), Instant.parse("2030-01-01T23:00:00Z"),
        )
        val published = service.openAvailability(seasonId, eventId, principal, listing)
        assertEquals(listing, published.publicListing)
        assertEquals("Description publique", published.description)
        val descriptionEdit = service.update(seasonId, eventId, UpdateEventRequest(description = JsonNullable.of("Description corrigée")), principal)
        assertEquals("Description corrigée", descriptionEdit.publicListing?.description)
        assertEquals(HttpStatus.BAD_REQUEST, assertThrows<ResponseStatusException> {
            service.update(seasonId, eventId, UpdateEventRequest(description = JsonNullable.of(" ")), principal)
        }.statusCode)
        service.update(seasonId, eventId, UpdateEventRequest(description = JsonNullable.of(listing.description)), principal)
        val internalTime = Instant.parse("2030-01-01T21:00:00Z")
        val schedule = EventSchedule(
            startDate = LocalDate.parse("2030-01-01"),
            startTime = LocalTime.parse("22:00"),
            endDate = LocalDate.parse("2030-01-02"),
        )
        val edited = service.update(seasonId, eventId, UpdateEventRequest(schedule = JsonNullable.of(schedule)), principal)
        assertEquals(internalTime, edited.startsAt)
        assertEquals(schedule, edited.schedule)
        assertEquals(listing, edited.publicListing)

        val withdrawn = service.updatePublicListing(seasonId, eventId, principal, null)
        assertEquals(published.availabilityOpenedAt, withdrawn.availabilityOpenedAt)
        assertNull(withdrawn.publicListing)

        val editedListing = listing.copy(location = "Autre salle", endsAt = null)
        assertEquals(editedListing, service.updatePublicListing(seasonId, eventId, principal, editedListing).publicListing)
        assertNull(service.closeAvailability(seasonId, eventId, principal).publicListing)
        assertNull(service.openAvailability(seasonId, eventId, principal).publicListing)

        service.updatePublicListing(seasonId, eventId, principal, listing)
        service.archive(seasonId, eventId, principal)
        assertNull(service.unarchive(seasonId, eventId, principal).publicListing)
    }

    @Test
    fun `private or demo troupes keep internal publishing without public opt-in`() {
        val event = baseEvent()
        whenever(eventRepository.findForPublicationUpdate(seasonId, eventId)).thenReturn(event)
        whenever(organizerAccess.canManageComposition(eventId, seasonId, principal)).thenReturn(true)
        val listing = PublicListingDto("Titre", "Description", "Salle", event.startsAt)

        event.season.troupe.listedInDirectory = false
        assertEquals(HttpStatus.FORBIDDEN, assertThrows<ResponseStatusException> {
            service.openAvailability(seasonId, eventId, principal, listing)
        }.statusCode)
        assertEquals(false, service.openAvailability(seasonId, eventId, principal).publicListingEligible)

        event.season.troupe.listedInDirectory = true
        event.season.troupe.isDemo = true
        assertEquals(HttpStatus.FORBIDDEN, assertThrows<ResponseStatusException> {
            service.updatePublicListing(seasonId, eventId, principal, listing)
        }.statusCode)
    }

    @Test
    fun `the optional public end must follow the start in both publication paths`() {
        val event = baseEvent()
        whenever(eventRepository.findForPublicationUpdate(seasonId, eventId)).thenReturn(event)
        whenever(organizerAccess.canManageComposition(eventId, seasonId, principal)).thenReturn(true)
        val listing = PublicListingDto("Titre", "Description", "Salle", event.startsAt, event.startsAt)
        assertEquals(HttpStatus.BAD_REQUEST, assertThrows<ResponseStatusException> {
            service.openAvailability(seasonId, eventId, principal, listing)
        }.statusCode)
        assertNull(event.availabilityOpenedAt)
        service.openAvailability(seasonId, eventId, principal)
        assertEquals(HttpStatus.BAD_REQUEST, assertThrows<ResponseStatusException> {
            service.updatePublicListing(seasonId, eventId, principal, listing.copy(endsAt = event.startsAt.minusSeconds(1)))
        }.statusCode)
        assertNull(event.publicListing())
    }

    @Test
    fun `publishing and withdrawing public fields require publication permission and eligible format`() {
        val event = baseEvent()
        whenever(eventRepository.findForPublicationUpdate(seasonId, eventId)).thenReturn(event)
        val listing = PublicListingDto("Titre", "Description", "Salle", event.startsAt)
        assertEquals(HttpStatus.FORBIDDEN, assertThrows<ResponseStatusException> {
            service.updatePublicListing(seasonId, eventId, principal, null)
        }.statusCode)
        whenever(organizerAccess.canManageComposition(eventId, seasonId, principal)).thenReturn(true)
        assertEquals(HttpStatus.CONFLICT, assertThrows<ResponseStatusException> {
            service.updatePublicListing(seasonId, eventId, principal, listing)
        }.statusCode)
        event.templateType = "survey"
        assertEquals(HttpStatus.FORBIDDEN, assertThrows<ResponseStatusException> {
            service.openAvailability(seasonId, eventId, principal, listing)
        }.statusCode)
        assertNull(service.openAvailability(seasonId, eventId, principal).publicListing)
    }

    @Test
    fun `event organizer may update and clear the booking URL without notification`() {
        val event = baseEvent().apply { availabilityOpenedAt = startsAt }
        whenever(eventRepository.findForPublicationUpdate(seasonId, eventId)).thenReturn(event)
        whenever(troupeAccess.isTroupeAdmin(principal, troupeId)).thenReturn(false)
        whenever(organizerAccess.canManageComposition(eventId, seasonId, principal)).thenReturn(true)

        val url = "https://example.test/tickets"
        val update = UpdateEventRequest(bookingUrl = JsonNullable.of("  $url  "))
        val updated = service.update(seasonId, eventId, update, principal)
        assertEquals(url, updated.bookingUrl)
        assertEquals(event.startsAt, updated.availabilityOpenedAt)
        val cleared = service.update(
            seasonId, eventId, UpdateEventRequest(bookingUrl = JsonNullable.of(null)), principal,
        )
        assertNull(cleared.bookingUrl)
        verifyNoInteractions(eventPublisher)
    }

    @Test
    fun `historical seconds and repeated-hour occurrence survive end edits`() {
        val event = baseEvent().apply { startsAt = Instant.parse("2026-10-25T01:30:45Z") }
        whenever(eventRepository.findForPublicationUpdate(seasonId, eventId)).thenReturn(event)
        val schedule = EventSchedule(LocalDate.parse("2026-10-25"), LocalTime.parse("02:30"), LocalDate.parse("2026-10-26"))
        service.update(seasonId, eventId, UpdateEventRequest(schedule = JsonNullable.of(schedule)), principal)
        assertEquals(Instant.parse("2026-10-25T01:30:45Z"), event.startsAt)
        service.update(seasonId, eventId, UpdateEventRequest(schedule = JsonNullable.of(schedule.copy(endDate = LocalDate.parse("2026-10-27")))), principal)
        assertEquals(Instant.parse("2026-10-25T01:30:45Z"), event.startsAt)
    }

    @Test
    fun `end cannot precede preserved historical instant`() {
        val event = baseEvent().apply { startsAt = Instant.parse("2030-01-01T20:00:30Z") }
        whenever(eventRepository.findForPublicationUpdate(seasonId, eventId)).thenReturn(event)
        val schedule = EventSchedule(LocalDate.parse("2030-01-01"), LocalTime.parse("21:00"), endTime = LocalTime.parse("21:00"))
        val error = assertThrows<ResponseStatusException> {
            service.update(seasonId, eventId, UpdateEventRequest(schedule = JsonNullable.of(schedule)), principal)
        }
        assertEquals(HttpStatus.BAD_REQUEST, error.statusCode)
        assertEquals(Instant.parse("2030-01-01T20:00:30Z"), event.startsAt)
        assertNull(event.scheduleStartDate)
    }

    @Test
    fun `notification distinguishes unknown time from explicit midnight`() {
        val event = baseEvent().apply {
            startsAt = Instant.parse("2030-01-01T23:00:00Z")
            availabilityOpenedAt = startsAt
            scheduleStartDate = LocalDate.parse("2030-01-02")
            scheduleStartTime = null
        }
        whenever(eventRepository.findForPublicationUpdate(seasonId, eventId)).thenReturn(event)
        val schedule = EventSchedule(LocalDate.parse("2030-01-02"), LocalTime.MIDNIGHT)
        service.update(seasonId, eventId, UpdateEventRequest(schedule = JsonNullable.of(schedule)), principal)
        val captured = argumentCaptor<EventDetailsChangedEvent>()
        verify(eventPublisher).publishEvent(captured.capture())
        val change = requireNotNull(captured.firstValue.changeSummary.startsAtChange)
        assertEquals(change.oldValue, change.newValue)
        assertEquals(false, change.oldTimeKnown)
        assertEquals(true, change.newTimeKnown)
    }

    @Test
    fun `inactive season organizer cannot change booking URL`() {
        val event = baseEvent()
        whenever(eventRepository.findForPublicationUpdate(seasonId, eventId)).thenReturn(event)
        whenever(troupeAccess.isTroupeAdmin(principal, troupeId)).thenReturn(false)
        whenever(organizerAccess.isSeasonOrganizer(seasonId, principal)).thenReturn(true)
        doThrow(ResponseStatusException(HttpStatus.FORBIDDEN, "Adhésion inactive"))
            .whenever(troupeAccess).requireActiveMember(principal, troupeId)
        val error = assertThrows<ResponseStatusException> {
            service.update(seasonId, eventId, UpdateEventRequest(bookingUrl = JsonNullable.of("https://example.test")), principal)
        }
        assertEquals(HttpStatus.FORBIDDEN, error.statusCode)
        assertNull(event.bookingUrl)
        verifyNoInteractions(auditRecorder, eventPublisher)
    }

    @Test
    fun `inactive event organizer cannot change booking URL`() {
        val event = baseEvent()
        whenever(eventRepository.findForPublicationUpdate(seasonId, eventId)).thenReturn(event)
        whenever(troupeAccess.isTroupeAdmin(principal, troupeId)).thenReturn(false)
        whenever(organizerAccess.isEventOrganizer(eventId, principal)).thenReturn(true)
        whenever(organizerAccess.canManageComposition(eventId, seasonId, principal)).thenReturn(false)
        val error = assertThrows<ResponseStatusException> {
            service.update(seasonId, eventId, UpdateEventRequest(bookingUrl = JsonNullable.of("https://example.test")), principal)
        }
        assertEquals(HttpStatus.FORBIDDEN, error.statusCode)
        assertNull(event.bookingUrl)
        verifyNoInteractions(auditRecorder, eventPublisher)
    }

    @Test
    fun `event organizer booking permission does not grant permission to edit general details`() {
        val event = baseEvent()
        whenever(eventRepository.findForPublicationUpdate(seasonId, eventId)).thenReturn(event)
        whenever(troupeAccess.isTroupeAdmin(principal, troupeId)).thenReturn(false)
        whenever(organizerAccess.isEventOrganizer(eventId, principal)).thenReturn(true)

        val mixed = UpdateEventRequest(
            title = JsonNullable.of("Titre interdit"),
            bookingUrl = JsonNullable.of("https://example.test/tickets"),
        )
        val failure = assertThrows<ResponseStatusException> { service.update(seasonId, eventId, mixed, principal) }
        assertEquals(HttpStatus.FORBIDDEN, failure.statusCode)
        assertEquals("Spectacle", event.title)
        assertNull(event.bookingUrl)
    }

    @Test
    fun `update clears description when null sent`() {
        val event = baseEvent()
        whenever(eventRepository.findForPublicationUpdate(seasonId, eventId)).thenReturn(event)

        service.update(
            seasonId,
            eventId,
            UpdateEventRequest(description = JsonNullable.of(null)),
            principal,
        )

        assertNull(event.description)
    }

    @Test
    fun `update clears location when null sent`() {
        val event = baseEvent()
        whenever(eventRepository.findForPublicationUpdate(seasonId, eventId)).thenReturn(event)

        service.update(
            seasonId,
            eventId,
            UpdateEventRequest(location = JsonNullable.of(null)),
            principal,
        )

        assertNull(event.location)
    }

    @Test
    fun `update rejects null title`() {
        val event = baseEvent()
        whenever(eventRepository.findForPublicationUpdate(seasonId, eventId)).thenReturn(event)

        val ex =
            assertThrows<ResponseStatusException> {
                service.update(
                    seasonId,
                    eventId,
                    UpdateEventRequest(title = JsonNullable.of(null)),
                    principal,
                )
            }
        assertEquals(HttpStatus.BAD_REQUEST, ex.statusCode)
    }

    @Test
    fun `update title does not change slug`() {
        val event = baseEvent()
        whenever(eventRepository.findForPublicationUpdate(seasonId, eventId)).thenReturn(event)

        service.update(
            seasonId,
            eventId,
            UpdateEventRequest(title = JsonNullable.of("Nouveau titre")),
            principal,
        )

        assertEquals("spectacle", event.slug)
        assertEquals("Nouveau titre", event.title)
    }

    @Test
    fun `update clears category when null sent`() {
        val event = baseEvent().apply { category = "deplacements" }
        whenever(eventRepository.findForPublicationUpdate(seasonId, eventId)).thenReturn(event)

        service.update(
            seasonId,
            eventId,
            UpdateEventRequest(category = JsonNullable.of(null)),
            principal,
        )

        assertNull(event.category)
    }

    @Test
    fun `update rejects unknown category`() {
        val event = baseEvent()
        whenever(eventRepository.findForPublicationUpdate(seasonId, eventId)).thenReturn(event)
        whenever(troupeCategoryService.requireExistingCategory(troupeId, "inconnue"))
            .thenThrow(ResponseStatusException(HttpStatus.BAD_REQUEST, "Catégorie inconnue."))

        val ex =
            assertThrows<ResponseStatusException> {
                service.update(
                    seasonId,
                    eventId,
                    UpdateEventRequest(category = JsonNullable.of("inconnue")),
                    principal,
                )
            }
        assertEquals(HttpStatus.BAD_REQUEST, ex.statusCode)
        assertEquals("Catégorie inconnue.", ex.reason)
    }

    @Test
    fun `update rejects null startsAt`() {
        val event = baseEvent()
        whenever(eventRepository.findForPublicationUpdate(seasonId, eventId)).thenReturn(event)

        val ex =
            assertThrows<ResponseStatusException> {
                service.update(
                    seasonId,
                    eventId,
                    UpdateEventRequest(startsAt = JsonNullable.of(null)),
                    principal,
                )
            }
        assertEquals(HttpStatus.BAD_REQUEST, ex.statusCode)
    }
}
