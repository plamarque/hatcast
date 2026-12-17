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
import org.mockito.kotlin.any
import org.mockito.kotlin.doNothing
import org.mockito.kotlin.mock
import org.mockito.kotlin.verifyNoInteractions
import org.mockito.kotlin.whenever
import org.openapitools.jackson.nullable.JsonNullable
import org.springframework.http.HttpStatus
import org.springframework.web.server.ResponseStatusException
import java.time.Instant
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
    private val troupeId = UUID.fromString("a0000001-0000-4000-8000-000000000001")
    private val seasonId = UUID.fromString("22222222-2222-2222-2222-222222222222")
    private val eventId = UUID.fromString("33333333-3333-3333-3333-333333333333")

    private val service =
        EventService(
            eventRepository,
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
        )

    private val principal = TestAuthSupport.testPrincipal()

    @BeforeEach
    fun setup() {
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
        val edited = service.update(seasonId, eventId, UpdateEventRequest(startsAt = JsonNullable.of(internalTime)), principal)
        assertEquals(internalTime, edited.startsAt)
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
        whenever(organizerAccess.isEventOrganizer(eventId, principal)).thenReturn(true)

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
    fun `booking URL does not grant permission to edit show details`() {
        val event = baseEvent()
        whenever(eventRepository.findForPublicationUpdate(seasonId, eventId)).thenReturn(event)
        whenever(troupeAccess.isTroupeAdmin(principal, troupeId)).thenReturn(false)
        whenever(organizerAccess.isSeasonOrganizer(seasonId, principal)).thenReturn(true)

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
