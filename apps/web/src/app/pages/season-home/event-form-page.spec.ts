import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog'
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router'
import { of } from 'rxjs'
import { describe, expect, it, vi } from 'vitest'
import { AuthApiService } from '../../core/auth/auth-api.service'
import { ProductAnalyticsService } from '../../core/analytics/product-analytics.service'
import { EventApiService, type EventResponse } from '../../core/events/event-api.service'
import { OrganizerApiService, type MySeasonPermissions } from '../../core/permissions/organizer-api.service'
import { TroupeSeasonResolverService } from '../../core/troupes/troupe-season-resolver.service'
import { MatSnackBar } from '@angular/material/snack-bar'
import { EVENT_FORM_PAGE_HOST } from './event-form-dialog'
import { EventFormPage } from './event-form-page'

const basePermissions: MySeasonPermissions = {
  canManageSeasonOrganizers: false, canManageEventOrganizers: false, canManageMembers: false,
  canManageSeasons: false, canManageEvents: false, canManageSeasonParticipants: false,
  canManageEventParticipants: false, isTroupeAdmin: false, isSeasonOrganizer: false,
  eventOrganizerFor: [], eventParticipantAdminFor: [],
}
const event: EventResponse = {
  id: 'event-1', seasonId: 'season-id', slug: 'atelier', title: 'Atelier', location: null, description: null,
  startsAt: '2027-01-21T18:30:00Z', archived: false, templateType: 'custom', roleSlots: {}, createdAt: '', updatedAt: '',
  eventNature: 'TRAINING', participationMode: 'AVAILABILITY',
}

describe('EventFormPage', () => {
  async function setup(options: { edit?: boolean; permissions?: MySeasonPermissions; archived?: boolean; spectaclesEnabled?: boolean; query?: Record<string, string> } = {}) {
    const permissions = options.permissions ?? basePermissions
    const paramMap = convertToParamMap({ troupeSlug: 'troupe', seasonSlug: 'season', ...(options.edit ? { eventSlug: 'atelier' } : {}) })
    const navigate = vi.fn().mockResolvedValue(true)
    const getEventPage = vi.fn().mockResolvedValue({ ok: true, data: { event: { ...event, archived: options.archived ?? false }, permissions, organizers: [] } })
    const analytics = { eventContext: vi.fn().mockReturnValue({}), captureCompositionMutation: vi.fn() }
    const snack = { open: vi.fn() }
    await TestBed.configureTestingModule({
      imports: [EventFormPage],
      providers: [
        { provide: ActivatedRoute, useValue: { paramMap: of(paramMap), snapshot: { paramMap, queryParamMap: convertToParamMap(options.query ?? { returnView: 'history', returnTab: 'equipe' }) } } },
        { provide: Router, useValue: { navigate } },
        { provide: AuthApiService, useValue: { ensureHatcastSession: vi.fn().mockResolvedValue({ ok: true, data: {} }) } },
        { provide: TroupeSeasonResolverService, useValue: { resolveSeasonInTroupe: vi.fn().mockResolvedValue({ kind: 'resolved', troupe: { id: 'troupe-id', slug: 'troupe', name: 'Troupe', spectaclesEnabled: options.spectaclesEnabled }, season: { id: 'season-id', slug: 'season', title: 'Saison' } }) } },
        { provide: OrganizerApiService, useValue: { mySeasonPermissions: vi.fn().mockResolvedValue({ ok: true, data: permissions }) } },
        { provide: EventApiService, useValue: { getEventPage } },
        { provide: MatDialog, useValue: { open: vi.fn() } },
        { provide: MatSnackBar, useValue: snack },
        { provide: ProductAnalyticsService, useValue: analytics },
      ],
    }).overrideComponent(EventFormPage, { set: { template: '' } }).compileComponents()
    const fixture: ComponentFixture<EventFormPage> = TestBed.createComponent(EventFormPage)
    fixture.detectChanges()
    await fixture.whenStable()
    const state = fixture.componentInstance as unknown as { formInjector: () => import('@angular/core').Injector | null; loading: () => boolean; error: () => string; goBack(): void }
    await vi.waitFor(() => expect(state.loading()).toBe(false))
    return { fixture, state, navigate, getEventPage, analytics, snack }
  }

  it('resolves create permissions and returns to the original season view', async () => {
    const { state, navigate } = await setup({ permissions: { ...basePermissions, isSeasonOrganizer: true } })
    expect(state.formInjector()?.get(MAT_DIALOG_DATA)).toEqual(expect.objectContaining({ mode: 'create', seasonId: 'season-id', troupeId: 'troupe-id' }))
    state.goBack()
    expect(navigate).toHaveBeenCalledWith(['/saison', 'troupe', 'season'], { queryParams: { view: 'history' }, replaceUrl: true })
  })

  it('rejects direct show creation with the module disabled', async () => {
    const { state } = await setup({ permissions: { ...basePermissions, isSeasonOrganizer: true }, spectaclesEnabled: false, query: { kind: 'SHOW' } })
    expect(state.formInjector()).toBeNull()
    expect(state.error()).toContain('Spectacles est désactivé')
  })

  it('opens the ordinary editor when Spectacles is disabled', async () => {
    const { state } = await setup({ permissions: { ...basePermissions, isSeasonOrganizer: true }, spectaclesEnabled: false, query: { kind: 'EVENT' } })
    expect(state.formInjector()?.get(MAT_DIALOG_DATA)).toEqual(expect.objectContaining({ creationKind: 'EVENT', spectaclesEnabled: false }))
  })

  it('returns to Agenda with the original filters after cancelling creation', async () => {
    const troupeId = 'a0000001-0000-4000-8000-000000000001'
    const seasonId = 'b0000001-0000-4000-8000-000000000001'
    const { state, navigate } = await setup({ permissions: { ...basePermissions, isSeasonOrganizer: true }, query: {
      returnTo: 'agenda', returnTroupeId: troupeId, returnSeasonId: seasonId,
    } })
    state.formInjector()!.get(EVENT_FORM_PAGE_HOST).cancel()
    expect(navigate).toHaveBeenCalledWith(['/agenda'], { queryParams: { troupeId, seasonId }, replaceUrl: true })
  })

  it('returns from denied Agenda creation, ignoring invalid filter values', async () => {
    const { state, navigate } = await setup({ query: { returnTo: 'agenda', returnTroupeId: 'invalid' } })
    expect(state.formInjector()).toBeNull()
    state.goBack()
    expect(navigate).toHaveBeenCalledWith(['/agenda'], { queryParams: { troupeId: null, seasonId: null }, replaceUrl: true })
  })

  it('opens the created event detail after creation from Agenda', async () => {
    const { state, navigate, snack } = await setup({ permissions: { ...basePermissions, isSeasonOrganizer: true }, query: { returnTo: 'agenda' } })
    state.formInjector()!.get(EVENT_FORM_PAGE_HOST).complete(event)
    expect(navigate).toHaveBeenCalledWith(['/saison', 'troupe', 'season', 'event', 'atelier'], { queryParams: {}, replaceUrl: true })
    expect(snack.open).toHaveBeenCalledWith('Événement créé.', 'OK', { duration: 4000 })
  })

  it('denies a direct create route to a member', async () => {
    const { state } = await setup()
    expect(state.formInjector()).toBeNull()
    expect(state.error()).toContain('ne pouvez pas créer')
  })

  it('preserves event-specific permissions, returns to persisted slug and tracks format change', async () => {
    const { state, navigate, getEventPage, analytics } = await setup({ edit: true, permissions: { ...basePermissions, eventOrganizerFor: [event.id] } })
    expect(getEventPage).toHaveBeenCalledWith('season-id', 'atelier', { tab: 'infos', bySlug: true })
    const injector = state.formInjector()!
    expect(injector.get(MAT_DIALOG_DATA)).toEqual(expect.objectContaining({ canManageEvents: false, canManageComposition: true, canManageEventOrganizers: true, canManageBooking: true }))
    const updated = { ...event, slug: 'atelier-modifie', templateType: 'training' }
    injector.get(EVENT_FORM_PAGE_HOST).persisted(updated)
    state.goBack()
    expect(navigate).toHaveBeenLastCalledWith(['/saison', 'troupe', 'season', 'event', 'atelier-modifie'], { queryParams: { tab: 'equipe' }, replaceUrl: true })
    injector.get(EVENT_FORM_PAGE_HOST).complete(updated)
    expect(analytics.captureCompositionMutation).toHaveBeenCalledWith(expect.anything(), { action: 'slot', outcome: 'succeeded' })
  })

  it.each([{ archived: true, permissions: { ...basePermissions, canManageEvents: true } }, { archived: false, permissions: basePermissions }])('refuses archived or unauthorized direct editing: %j', async (options) => {
    const { state } = await setup({ edit: true, ...options })
    expect(state.formInjector()).toBeNull()
    expect(state.error()).toContain('ne pouvez pas modifier')
  })
})
