import { signal } from '@angular/core'
import { By } from '@angular/platform-browser'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatSnackBar } from '@angular/material/snack-bar'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
  Router,
  type Routes,
} from '@angular/router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MePreferencesApiService } from '../../core/account/me-preferences-api.service'
import { AuthApiService } from '../../core/auth/auth-api.service'
import { USER_AGENDA_FILTERS_STORAGE_KEY } from '../../core/agenda/user-agenda-filters-storage'
import {
  UserAgendaApiService,
  type UserAgendaItem,
  type UserAgendaParticipationFilters,
  type UserAgendaResponse,
} from '../../core/agenda/user-agenda-api.service'
import { TroupeContextService } from '../../core/troupes/troupe-context.service'
import { getPendingPostLoginRedirect } from '../../core/navigation/post-login-redirect-storage'
import { AgendaParticipationStatus } from '../../shared/participation/agenda-participation-status'
import type { UserSummary } from '../../core/auth/auth-api.service'
import { UserAgenda } from './user-agenda'
import { AgendaEventActionsService } from '../../shared/participation/agenda-event-actions.service'
import { AgendaEventCreationService } from '../../core/agenda/agenda-event-creation.service'
import { PollApiService, type PollSummary } from '../../core/polls/poll-api.service'

const TROUPE_A = 'a0000001-0000-4000-8000-000000000001'
const SEASON_A = 'b0000001-0000-4000-8000-000000000001'

const testRoutes: Routes = [
  { path: 'agenda', component: UserAgenda },
  { path: 'troupes/:slug', component: UserAgenda },
  { path: 'saison/:slug', component: UserAgenda },
  { path: 'saison/:slug/event/:eventSlug', component: UserAgenda },
]

async function settle(fixture: ComponentFixture<UserAgenda>): Promise<void> {
  fixture.detectChanges()
  for (let i = 0; i < 20; i++) {
    await fixture.whenStable()
    await new Promise((resolve) => setTimeout(resolve, 0))
    if (!fixture.componentInstance['loadingSession']() && !fixture.componentInstance['loadingAgenda']()) {
      break
    }
  }
  fixture.detectChanges()
}

describe('UserAgenda', () => {
  let fixture: ComponentFixture<UserAgenda>
  let agendaApi: { listAgenda: ReturnType<typeof vi.fn> }
  let auth: {
    sessionUser: ReturnType<typeof signal<UserSummary | null>>
    ensureHatcastSession: ReturnType<typeof vi.fn>
    logout: ReturnType<typeof vi.fn>
  }
  let troupeContext: { load: ReturnType<typeof vi.fn>; activeTroupes: ReturnType<typeof vi.fn>; currentUserDisplayLabel: ReturnType<typeof vi.fn> }
  let getPreferences: ReturnType<typeof vi.fn>
  let router: Router
  let navigateSpy: ReturnType<typeof vi.fn>
  let snack: { open: ReturnType<typeof vi.fn> }
  let creation: { listTargets: ReturnType<typeof vi.fn>; canOpenTarget: ReturnType<typeof vi.fn> }
  let pollApi: { listTargets: ReturnType<typeof vi.fn> }
  it('masque la création quand aucune saison ne l’autorise', async () => {
    await settle(fixture)
    expect(fixture.nativeElement.querySelector('[aria-label="Nouvel événement"]')).toBeNull()
  })

  it('affiche le raccourci et revérifie les droits au lancement', async () => {
    const target = { troupeId: TROUPE_A, troupeName: 'Troupe A', troupeSlug: 'troupe-a', seasonId: SEASON_A, seasonTitle: 'Saison A', seasonSlug: 'saison-a', spectaclesEnabled: false }
    creation.listTargets.mockResolvedValue([target])
    await settle(fixture)
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('[aria-label="Nouvel événement"]')
    expect(button).not.toBeNull()
    button.click()
    await fixture.whenStable()
    expect(creation.canOpenTarget).toHaveBeenCalledWith(target)
    expect(snack.open).toHaveBeenCalledWith('Tu ne peux pas créer d’événement dans cette saison.', 'OK', { duration: 5000 })
  })

  it('ouvre le formulaire pleine page depuis Agenda et transmet les filtres de retour', async () => {
    const target = { troupeId: TROUPE_A, troupeName: 'Troupe A', troupeSlug: 'troupe-a', seasonId: SEASON_A, seasonTitle: 'Saison A', seasonSlug: 'saison-a' }
    creation.listTargets.mockResolvedValue([target])
    creation.canOpenTarget.mockResolvedValue(true)
    await settle(fixture)
    fixture.componentInstance['selectedTroupeId'].set(TROUPE_A)
    fixture.componentInstance['selectedSeasonId'].set(SEASON_A)
    fixture.componentInstance['selectedDate'].set('2026-01-15')
    fixture.componentInstance['calendarOpen'].set(true)
    fixture.detectChanges()
    await fixture.componentInstance['openCreationTarget'](target)
    expect(navigateSpy).toHaveBeenLastCalledWith(['/saison', 'troupe-a', 'saison-a', 'evenement', 'nouveau'], {
      queryParams: { returnTo: 'agenda', kind: 'EVENT', returnTroupeId: TROUPE_A, returnSeasonId: SEASON_A },
    })
    expect(localStorage.getItem('hatcast:agenda-calendar:user-1')).toBe('open')
    expect(JSON.parse(sessionStorage.getItem('hatcast:agenda-calendar:user-1')!)).toEqual(expect.objectContaining({ date: '2026-01-15', troupeId: TROUPE_A, seasonId: SEASON_A }))
  })

  beforeEach(async () => {
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'))
    localStorage.clear()
    sessionStorage.clear()
    agendaApi = {
      listAgenda: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        data: agendaResponse([
          agendaItem('event-jan', 'Cabaret de janvier', '2026-01-15T19:30:00Z'),
          agendaItem('event-feb', 'Cabaret de février', '2026-02-02T20:00:00Z'),
        ]),
      }),
    }
    const sessionUser = signal<UserSummary | null>({
      id: 'user-1',
      slug: 'patrice',
      email: 'patrice@example.com',
      displayName: 'Patrice',
      avatarUrl: null,
    })
    auth = {
      sessionUser,
      ensureHatcastSession: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        data: {
          user: sessionUser(),
          platformAdmin: false,
        },
      }),
      logout: vi.fn().mockResolvedValue(true),
    }
    troupeContext = {
      load: vi.fn().mockResolvedValue(true),
      activeTroupes: vi.fn().mockReturnValue([]),
      currentUserDisplayLabel: vi.fn().mockReturnValue('Patrice'),
    }
    snack = { open: vi.fn() }
    creation = { listTargets: vi.fn().mockResolvedValue([]), canOpenTarget: vi.fn().mockResolvedValue(false) }
    pollApi = { listTargets: vi.fn().mockResolvedValue([]) }
    getPreferences = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      data: { memberDisplayName: 'Patrice', preferredRoleKeys: [], gender: 'female' },
    })

    await TestBed.configureTestingModule({
      imports: [UserAgenda, NoopAnimationsModule],
      providers: [
        provideRouter(testRoutes),
        { provide: AuthApiService, useValue: auth },
        { provide: TroupeContextService, useValue: troupeContext },
        { provide: UserAgendaApiService, useValue: agendaApi },
        { provide: AgendaEventCreationService, useValue: creation },
        { provide: PollApiService, useValue: pollApi },
        { provide: MePreferencesApiService, useValue: { getPreferences, cacheRevision: () => 0 } },
        { provide: MatSnackBar, useValue: snack },
      ],
    }).compileComponents()
    TestBed.overrideProvider(MatSnackBar, { useValue: snack })

    router = TestBed.inject(Router)
    navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true)
    fixture = TestBed.createComponent(UserAgenda)
  })

  afterEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('attend les deux listes de destinations avant d’afficher le menu de création', async () => {
    const target = { troupeId: TROUPE_A, troupeName: 'Troupe A', troupeSlug: 'troupe-a',
      seasonId: SEASON_A, seasonTitle: 'Saison A', seasonSlug: 'saison-a' }
    let resolveTargets!: (targets: typeof target[]) => void
    creation.listTargets.mockReturnValue(new Promise(resolve => { resolveTargets = resolve }))
    pollApi.listTargets.mockResolvedValue([{ id: TROUPE_A, name: 'Association A', slug: 'asso-a' }])
    await settle(fixture)
    expect(fixture.nativeElement.querySelector('[aria-label="Créer"]')).toBeNull()
    resolveTargets([target])
    await vi.waitFor(() => {
      fixture.detectChanges()
      expect(fixture.componentInstance['showCreationButton']()).toBe(true)
    })
    const plus = fixture.nativeElement.querySelector('[aria-label="Créer"]') as HTMLButtonElement
    expect(plus).not.toBeNull()
    plus.click()
    fixture.detectChanges()
    await fixture.whenStable()
    const menuItems = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'))
    expect(menuItems.map(item => item.textContent?.trim())).toEqual(
      expect.arrayContaining([expect.stringContaining('Spectacle'), expect.stringContaining('Sondage')]),
    )
  })

  it('propose un sondage sans droit de création dans une saison', async () => {
    pollApi.listTargets.mockResolvedValue([{ id: TROUPE_A, name: 'Association A', slug: 'asso-a' }])
    await settle(fixture)
    const plus = fixture.nativeElement.querySelector('[aria-label="Créer"]') as HTMLButtonElement
    expect(plus).not.toBeNull()
    plus.click()
    fixture.detectChanges()
    await fixture.whenStable()
    const menuItems = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'))
    const poll = menuItems.find(item => item.textContent?.includes('Sondage'))
    expect(poll).toBeDefined()
    expect(menuItems.some(item => item.textContent?.includes('Spectacle'))).toBe(false)
    poll!.click()
    await fixture.whenStable()
    expect(navigateSpy).toHaveBeenLastCalledWith(['/troupes', 'asso-a', 'sondages', 'nouveau'], {
      queryParams: { returnTo: 'agenda' },
    })
  })

  it('affiche et ouvre une échéance dans le calendrier de Paris même sans saison', async () => {
    const poll: PollSummary = {
      id: 'poll-a', troupeId: TROUPE_A, troupeName: 'Association A', troupeSlug: 'asso-a',
      question: 'Quel repas ?', multiple: false, deadline: '2026-01-15T23:30:00Z', closed: false, answered: false,
    }
    agendaApi.listAgenda.mockResolvedValue({
      ok: true, status: 200,
      data: agendaResponse([], { noParticipation: true, pollDeadlines: [poll], pollGroups: [{ id: TROUPE_A, name: 'Association A', slug: 'asso-a' }] }),
    })
    await settle(fixture)
    fixture.componentInstance['toggleCalendar']()
    fixture.detectChanges()
    const day = fixture.nativeElement.querySelector('[data-day="2026-01-16"]')
    expect(day.getAttribute('aria-label')).toContain('1 échéance de sondage')
    const card = fixture.nativeElement.querySelector('[data-date="2026-01-16"] [data-testid="agenda-poll-deadline"]')
    expect(card.textContent).toContain(poll.question)
    expect(card.textContent).toContain('00:30')
    expect(card.textContent).toContain('À répondre')
    expect(card.textContent).not.toContain(poll.troupeName)
    expect(fixture.nativeElement.querySelector('app-agenda-event-card')).toBeNull()
    card.click()
    expect(navigateSpy).toHaveBeenLastCalledWith(['/troupes', 'asso-a', 'sondages', 'poll-a'], {
      queryParams: { returnTo: 'agenda' },
    })
  })

  it('réunit les catalogues de sondages et la saison accessible par invitation', async () => {
    const invitedGroup = 'a0000002-0000-4000-8000-000000000002'
    const catalog = {
      troupes: [{ id: invitedGroup, name: 'Association B', slug: 'asso-b' }],
      seasons: [{ id: SEASON_A, title: 'Saison invitée', slug: 'invitee', troupeId: invitedGroup }],
    }
    agendaApi.listAgenda.mockResolvedValue({
      ok: true, status: 200,
      data: agendaResponse([], {
        pollGroups: [{ id: TROUPE_A, name: 'Association A', slug: 'asso-a' }],
        pollEventFilters: catalog,
      }),
    })
    await settle(fixture)
    expect(fixture.componentInstance['filterBarVisible']()).toBe(true)
    expect(fixture.componentInstance['participationFilters']()?.troupes.map(group => group.id)).toEqual([invitedGroup, TROUPE_A])
    await fixture.componentInstance['onTroupeFilterChange'](invitedGroup)
    await fixture.componentInstance['onSeasonFilterChange'](SEASON_A)
    expect(agendaApi.listAgenda).toHaveBeenLastCalledWith(expect.objectContaining({ troupeId: invitedGroup, seasonId: SEASON_A }))
    expect(fixture.componentInstance['selectedSeasonId']()).toBe(SEASON_A)
  })

  it('permet de filtrer la saison unique lorsque son association a des échéances autonomes', async () => {
    const group = { id: TROUPE_A, name: 'Association A', slug: 'asso-a' }
    agendaApi.listAgenda.mockResolvedValue({
      ok: true, status: 200,
      data: agendaResponse([], {
        pollGroups: [group],
        pollEventFilters: { troupes: [group], seasons: [
          { id: SEASON_A, title: 'Saison A', slug: 'saison-a', troupeId: TROUPE_A },
        ] },
      }),
    })
    await settle(fixture)
    expect(fixture.componentInstance['filterBarVisible']()).toBe(true)
    await fixture.componentInstance['onSeasonFilterChange'](SEASON_A)
    expect(agendaApi.listAgenda).toHaveBeenLastCalledWith(expect.objectContaining({ seasonId: SEASON_A }))
    expect(fixture.componentInstance['selectedSeasonId']()).toBe(SEASON_A)
  })

  it('keeps the restricted guest calendar on upcoming events', async () => {
    const catalog = sampleParticipationFilters()
    const season = { ...catalog.seasons[0], historyAllowed: false }
    agendaApi.listAgenda.mockResolvedValue({
      ok: true, status: 200, data: agendaResponse([], {
        participationFilters: { troupes: [catalog.troupes[0]], seasons: [season] },
      }),
    })
    await settle(fixture)
    expect(fixture.componentInstance['historyAvailable']()).toBe(false)
    await fixture.componentInstance['chooseDate']('2025-12-10')
    expect(fixture.componentInstance['history']()).toBe(false)
    expect(fixture.nativeElement.textContent).not.toContain('Passés')
  })

  it('switches the calendar and list to past events without enabling participation actions', async () => {
    const past = agendaItem('past', 'Hier', '2025-12-31T18:00:00Z')
    const upcoming = agendaItem('next', 'Demain', '2026-01-02T18:00:00Z')
    agendaApi.listAgenda.mockResolvedValue({ ok: true, status: 200, data: agendaResponse([past, upcoming]) })
    await settle(fixture)
    expect(fixture.componentInstance['displayedItems']()).toEqual([upcoming])
    await fixture.componentInstance['setPeriod'](true)
    await settle(fixture)
    expect(fixture.componentInstance['displayedItems']()).toEqual([past])
    expect(fixture.componentInstance['timelineDays']().map(day => day.date)).toEqual(['2025-12-31'])
    expect(fixture.componentInstance['canEditAvailabilityForItem'](past)).toBe(false)
    expect(fixture.componentInstance['canConfirmParticipationForItem'](past)).toBe(false)
    expect(fixture.nativeElement.textContent).toContain('Hier')
    expect(fixture.nativeElement.textContent).not.toContain('Demain')
    await fixture.componentInstance['chooseDate']('2026-01-02')
    await settle(fixture)
    expect(fixture.componentInstance['history']()).toBe(false)
  })

  it('opens the last populated period across a gap and respects explicit period changes', async () => {
    await settle(fixture)
    const past = agendaItem('past', 'Dernier spectacle', '2025-08-10T18:00:00Z')
    agendaApi.listAgenda.mockResolvedValueOnce({
      ok: true, status: 200, data: agendaResponse([], { previousEventDate: '2025-08-10' }),
    }).mockResolvedValueOnce({ ok: true, status: 200, data: agendaResponse([past]) })
    await fixture.componentInstance['setPeriod'](true)
    await settle(fixture)
    expect(agendaApi.listAgenda).toHaveBeenLastCalledWith(expect.objectContaining({
      fromDate: '2025-05-01', toDate: '2025-08-31', includePreviousEvent: false,
    }))
    expect(fixture.componentInstance['selectedDate']()).toBe('2025-08-10')
    expect(fixture.nativeElement.textContent).toContain('Dernier spectacle')
    agendaApi.listAgenda.mockResolvedValue({ ok: true, status: 200, data: agendaResponse([]) })
    fixture.componentInstance['changePeriod'](-1)
    await settle(fixture)
    expect(agendaApi.listAgenda).toHaveBeenLastCalledWith(expect.objectContaining({
      toDate: '2025-04-30', includePreviousEvent: false,
    }))
  })

  it('loads all pages and counts an ongoing event once per covered day', async () => {
    const stage = agendaItem('stage', 'Stage', '2026-01-09T10:00:00Z', { endDate: '2026-01-10' })
    const show = agendaItem('show', 'Spectacle', '2026-01-10T18:00:00Z')
    agendaApi.listAgenda
      .mockResolvedValueOnce({ ok: true, status: 200, data: agendaResponse([stage], { totalPages: 2 }) })
      .mockResolvedValueOnce({ ok: true, status: 200, data: agendaResponse([show], { page: 1, totalPages: 2 }) })
    await settle(fixture)
    fixture.componentInstance['toggleCalendar']()
    fixture.detectChanges()
    const day = (date: string) => fixture.nativeElement.querySelector('[data-day="' + date + '"]')
    expect(day('2026-01-09').getAttribute('aria-label')).toContain('1 événement')
    expect(day('2026-01-10').getAttribute('aria-label')).toContain('2 événements')
    expect(day('2026-01-09').classList.contains('after')).toBe(true)
    expect(day('2026-01-10').classList.contains('before')).toBe(true)
    await fixture.componentInstance['chooseDate']('2026-01-10')
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[data-date="2026-01-10"]').querySelectorAll('app-agenda-event-card')).toHaveLength(2)
    expect(fixture.nativeElement.querySelectorAll('app-agenda-event-card')).toHaveLength(2)
    await fixture.componentInstance['chooseDate']('2026-01-12')
    fixture.detectChanges()
    expect(day('2026-01-12').getAttribute('aria-pressed')).toBe('true')
    expect(fixture.nativeElement.querySelector('[data-date="2026-01-12"]').textContent).toContain('Aucun événement')
  })

  it('keeps only monthly dividers while retaining the individual date anchors', async () => {
    agendaApi.listAgenda.mockResolvedValue({
      ok: true, status: 200, data: agendaResponse([
        agendaItem('jan-a', 'Spectacle A', '2026-01-09T18:00:00Z'),
        agendaItem('jan-b', 'Spectacle B', '2026-01-10T18:00:00Z'),
        agendaItem('feb', 'Spectacle C', '2026-02-02T18:00:00Z'),
      ]),
    })
    await settle(fixture)
    const dividers = () => [...fixture.nativeElement.querySelectorAll('.user-agenda__month-pill')]
      .map((element: Element) => element.textContent?.trim())
    expect(dividers()).toEqual(['janvier 2026', 'février 2026'])
    await fixture.componentInstance['chooseDate']('2026-01-10')
    fixture.detectChanges()
    expect(dividers()).toEqual(['janvier 2026', 'février 2026'])
    expect(fixture.nativeElement.querySelector('[data-date="2026-01-10"] .agenda-card__title').textContent)
      .toContain('Spectacle B')
    expect(fixture.nativeElement.querySelector('[data-date="2026-01-10"] .user-agenda__month-pill')).toBeNull()
  })

  it('ignores a delayed response when the member jumps to a newer month', async () => {
    await settle(fixture)
    let resolveSlow!: (value: unknown) => void
    agendaApi.listAgenda
      .mockImplementationOnce(() => new Promise(resolve => { resolveSlow = resolve }))
      .mockResolvedValueOnce({ ok: true, status: 200, data: agendaResponse([
        agendaItem('new', 'Spectacle de mai', '2027-05-01T18:00:00Z'),
      ]) })
    const first = fixture.componentInstance['chooseDate']('2027-01-01')
    await fixture.componentInstance['chooseDate']('2027-05-01')
    resolveSlow({ ok: true, status: 200, data: agendaResponse([
      agendaItem('old', 'Ancien résultat', '2027-01-01T18:00:00Z'),
    ]) })
    await first
    fixture.detectChanges()
    expect(fixture.componentInstance['selectedDate']()).toBe('2027-05-01')
    expect(fixture.nativeElement.textContent).toContain('Spectacle de mai')
    expect(fixture.nativeElement.textContent).not.toContain('Ancien résultat')
  })

  it('preloads viewer gender once and passes it to participation status cards', async () => {
    await settle(fixture)

    const cards = fixture.debugElement.queryAll(By.directive(AgendaParticipationStatus))
    expect(cards.length).toBe(2)
    expect(getPreferences).toHaveBeenCalledTimes(1)
    for (const card of cards) {
      expect(card.componentInstance.viewerGender()).toBe('female')
    }
  })

  it('n’affiche pas le raccourci Ma saison dans le header', async () => {
    await settle(fixture)
    expect(fixture.nativeElement.querySelector('app-member-season-shortcut')).toBeNull()
  })

  it('n’affiche pas les badges troupe et saison sur les cartes', async () => {
    await settle(fixture)

    expect(
      fixture.nativeElement.querySelector('a.agenda-card__badge--link[href="/troupes/la-bim"]'),
    ).toBeNull()
    expect(
      fixture.nativeElement.querySelector('a.agenda-card__badge--season[href="/saison/ligue-2026"]'),
    ).toBeNull()
  })

  it('affiche le badge composition quand teamStatusBadge est présent', async () => {
    agendaApi.listAgenda.mockResolvedValue({
      ok: true,
      status: 200,
      data: agendaResponse([
        agendaItem('event-prep', 'Cabaret préparation', '2026-06-15T19:30:00Z', {
          teamStatusBadge: {
            key: 'preparing',
            label: 'Équipe en préparation',
            tone: 'preparing',
            shortLabel: 'Préparation',
          },
        }),
      ]),
    })

    await settle(fixture)

    const badge = fixture.nativeElement.querySelector('.composition-status-badge--preparing')
    expect(badge).toBeTruthy()
    expect(badge.textContent?.trim()).toBe('Préparation')
  })

  it('affiche les événements groupés par mois avec le statut de disponibilité', async () => {
    agendaApi.listAgenda.mockResolvedValue({
      ok: true,
      status: 200,
      data: agendaResponse([
        agendaItem('event-jan', 'Cabaret de janvier', '2026-01-15T19:30:00Z', {
          location: 'Salle A',
          myAvailabilityStatus: 'available',
          troupeName: 'La BIM',
          seasonTitle: 'Festibask 2026',
        }),
        agendaItem('event-feb', 'Cabaret de février', '2026-02-02T20:00:00Z', {
          myAvailabilityStatus: null,
          troupeName: 'Les Improbots',
          seasonTitle: 'Matchs impro',
        }),
      ]),
    })

    await settle(fixture)

    const text = fixture.nativeElement.textContent
    expect(agendaApi.listAgenda).toHaveBeenCalledWith(expect.objectContaining({ page: 0, size: 50, scope: 'range' }))
    expect(text).toContain('Mon agenda')
    expect(text).toContain('janvier 2026')
    expect(text).toContain('février 2026')
    expect(text).toContain('Cabaret de janvier')
    expect(fixture.nativeElement.querySelector('.agenda-card__loc')).toBeNull()
    expect(text).not.toContain('La BIM')
    expect(text).not.toContain('Festibask 2026')
    expect(text).toContain('Dispo')
    expect(text).not.toContain('Filtres')
  })

  it('conserve deux lignes ayant le même titre et la même date dans deux troupes', async () => {
    agendaApi.listAgenda.mockResolvedValue({
      ok: true,
      status: 200,
      data: agendaResponse([
        agendaItem('event-home', 'Rencontre partagée', '2026-03-12T18:30:00Z', {
          troupeId: 'troupe-a',
          troupeName: 'Troupe A',
        }),
        agendaItem('event-away', 'Rencontre partagée', '2026-03-12T18:30:00Z', {
          troupeId: 'troupe-b',
          troupeName: 'Troupe B',
        }),
      ]),
    })

    await settle(fixture)

    const cards = fixture.nativeElement.querySelectorAll('.agenda-card')
    expect(cards).toHaveLength(2)
    expect(fixture.nativeElement.textContent).toContain('Rencontre partagée')
    expect(fixture.nativeElement.textContent).not.toContain('Troupe A')
    expect(fixture.nativeElement.textContent).not.toContain('Troupe B')
  })

  it('affiche l’état vide sans participation', async () => {
    agendaApi.listAgenda.mockResolvedValue({
      ok: true,
      status: 200,
      data: agendaResponse([], { noParticipation: true }),
    })

    await settle(fixture)

    const text = fixture.nativeElement.textContent
    expect(text).toContain('troupe de démonstration')
    expect(text).toContain('Rejoindre la troupe de démonstration')
    expect(text).toContain('Mes troupes')
  })

  it('affiche l’état vide sans spectacles à venir', async () => {
    agendaApi.listAgenda.mockResolvedValue({
      ok: true,
      status: 200,
      data: agendaResponse([], { noParticipation: false }),
    })

    await settle(fixture)

    expect(fixture.nativeElement.textContent).toContain('Aucun événement le')
    expect(fixture.nativeElement.textContent).not.toContain('Chargement impossible')
  })

  it('redirige vers connexion avec snackbar si la session est invalide', async () => {
    auth.ensureHatcastSession.mockResolvedValue({ ok: false, status: 401 })
    auth.sessionUser.set(null)
    agendaApi.listAgenda.mockResolvedValue({ ok: false, status: 401 })
    Object.defineProperty(router, 'url', { value: '/agenda', configurable: true })

    await settle(fixture)

    expect(snack.open).toHaveBeenCalledWith(
      'Votre session a expiré ou vous n’êtes pas connecté.',
      'OK',
      { duration: 6000 },
    )
    expect(getPendingPostLoginRedirect()).toBe('/agenda')
    expect(navigateSpy).toHaveBeenCalledWith(['/connexion'], { replaceUrl: true })
    expect(agendaApi.listAgenda).not.toHaveBeenCalled()
    expect(fixture.nativeElement.querySelectorAll('app-agenda-event-card')).toHaveLength(0)
    expect(troupeContext.load).not.toHaveBeenCalled()
  })

  it('redirige vers connexion quand le chargement agenda retourne 401', async () => {
    agendaApi.listAgenda.mockResolvedValue({ ok: false, status: 401 })

    await settle(fixture)

    expect(snack.open).toHaveBeenCalledWith(
      'Votre session a expiré ou vous n’êtes pas connecté.',
      'OK',
      { duration: 6000 },
    )
    expect(navigateSpy).toHaveBeenCalledWith(['/connexion'], { replaceUrl: true })
  })

  it('affiche une erreur retryable pour les erreurs non-auth', async () => {
    agendaApi.listAgenda.mockResolvedValue({ ok: false, status: 500 })

    await settle(fixture)

    expect(fixture.nativeElement.textContent).toContain('Chargement impossible')
    const retry = fixture.nativeElement.querySelector('button[data-testid="agenda-retry"]') as HTMLButtonElement
    agendaApi.listAgenda.mockResolvedValue({
      ok: true,
      status: 200,
      data: agendaResponse([agendaItem('event-retry', 'Retour agenda', '2026-04-01T18:00:00Z')]),
    })
    retry.click()
    await settle(fixture)

    expect(agendaApi.listAgenda).toHaveBeenCalledTimes(2)
    expect(fixture.nativeElement.textContent).toContain('Retour agenda')
  })

  it('active une ligne au clavier et ouvre le détail existant de saison', async () => {
    agendaApi.listAgenda.mockResolvedValue({
      ok: true,
      status: 200,
      data: agendaResponse([
        agendaItem('event-keyboard', 'Cabaret clavier', '2026-05-03T18:00:00Z', {
          seasonSlug: 'ligue-clavier',
        }),
      ]),
    })

    await settle(fixture)

    const card = fixture.nativeElement.querySelector('.agenda-card__clickable') as HTMLElement
    card.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))

    expect(navigateSpy).toHaveBeenCalledWith([
      '/saison',
      'la-bim',
      'ligue-clavier',
      'event',
      'event-keyboard',
    ])
  })

  it('active une ligne avec la touche Space', async () => {
    agendaApi.listAgenda.mockResolvedValue({
      ok: true,
      status: 200,
      data: agendaResponse([
        agendaItem('event-space', 'Cabaret espace', '2026-05-04T18:00:00Z', {
          seasonSlug: 'ligue-espace',
        }),
      ]),
    })

    await settle(fixture)

    const card = fixture.nativeElement.querySelector('.agenda-card__clickable') as HTMLElement
    card.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))

    expect(navigateSpy).toHaveBeenCalledWith(['/saison', 'la-bim', 'ligue-espace', 'event', 'event-space'])
  })

  it('propose uniquement la période dans le panneau sans autre filtre', async () => {
    agendaApi.listAgenda.mockResolvedValue({
      ok: true,
      status: 200,
      data: agendaResponse([agendaItem('event-1', 'Show', '2026-06-01T18:00:00Z')], {
        filterBarVisible: false,
      }),
    })

    await settle(fixture)

    const agenda: HTMLElement = fixture.nativeElement
    const trigger = agenda.querySelector<HTMLButtonElement>('[data-testid="filter-trigger"]')!
    expect(agenda.querySelector('.agenda-period')).toBeNull()
    trigger.click()
    await settle(fixture)
    expect(agenda.querySelector('[data-testid="user-agenda-criteria-panel"] .agenda-period')).not.toBeNull()
    expect(agenda.querySelector('app-filter-criteria-bar')).toBeNull()
    trigger.click()
    await settle(fixture)
    expect(agenda.querySelector('.agenda-period')).toBeNull()
    expect(fixture.nativeElement.textContent).not.toContain('Tout effacer')
  })

  it('affiche la barre de filtres et appelle l’API avec troupeId', async () => {
    agendaApi.listAgenda.mockResolvedValue({
      ok: true,
      status: 200,
      data: agendaResponse([agendaItem('event-1', 'Show', '2026-06-01T18:00:00Z')], {
        filterBarVisible: true,
        participationFilters: sampleParticipationFilters(),
      }),
    })

    await settle(fixture)

    expect(fixture.nativeElement.querySelector('[data-testid="filter-trigger"]')).not.toBeNull()
    expect(fixture.nativeElement.querySelector('[data-testid="agenda-troupe-filter"]')).toBeNull()

    agendaApi.listAgenda.mockClear()
    await fixture.componentInstance['onTroupeFilterChange'](TROUPE_A)
    await settle(fixture)

    expect(agendaApi.listAgenda).toHaveBeenCalledWith(
      expect.objectContaining({ troupeId: TROUPE_A, scope: 'range' }),
    )
  })

  it('appelle l’API avec seasonId et efface les filtres au reset', async () => {
    agendaApi.listAgenda.mockResolvedValue({
      ok: true,
      status: 200,
      data: agendaResponse([], {
        filterBarVisible: true,
        participationFilters: sampleParticipationFilters(),
      }),
    })

    await settle(fixture)
    agendaApi.listAgenda.mockClear()

    await fixture.componentInstance['onSeasonFilterChange'](SEASON_A)
    await settle(fixture)

    expect(agendaApi.listAgenda).toHaveBeenCalledWith(
      expect.objectContaining({ seasonId: SEASON_A }),
    )

    const agenda: HTMLElement = fixture.nativeElement
    const column = agenda.querySelector('[data-testid="filter-trigger-column"]')!
    expect(column.classList.contains('has-active-filters')).toBe(true)
    expect(agenda.textContent).not.toContain('Festibask 2026')
    expect(agenda.textContent).not.toContain('Tout effacer')

    column.querySelector<HTMLButtonElement>('button')!.click()
    await settle(fixture)
    const panel = agenda.querySelector('[data-testid="user-agenda-criteria-panel"]')!
    expect(panel.textContent).toContain('Festibask 2026')
    agendaApi.listAgenda.mockClear()
    panel.querySelector<HTMLButtonElement>('[data-testid="filter-clear-all"]')!.click()
    await settle(fixture)
    expect(column.classList.contains('has-active-filters')).toBe(false)

    expect(agendaApi.listAgenda).toHaveBeenCalledWith(expect.objectContaining({
      page: 0,
      size: 50,
      scope: 'range',
    }))
    expect(sessionStorage.getItem(USER_AGENDA_FILTERS_STORAGE_KEY)).toBeNull()
  })

  it('affiche l’état vide filtré avec indication d’élargir les filtres', async () => {
    agendaApi.listAgenda.mockResolvedValue({
      ok: true,
      status: 200,
      data: agendaResponse([], {
        filterBarVisible: true,
        participationFilters: sampleParticipationFilters(),
      }),
    })

    await settle(fixture)
    await fixture.componentInstance['onTroupeFilterChange'](TROUPE_A)
    await settle(fixture)

    expect(fixture.nativeElement.textContent).toContain('Aucun événement le')
    expect(fixture.nativeElement.textContent).toContain('Essaie d’élargir les filtres.')
    expect(fixture.nativeElement.textContent).not.toContain('Tu n\'es inscrit')
  })

  it('bootstrap les filtres depuis les query params URL', async () => {
    TestBed.resetTestingModule()
    sessionStorage.clear()
    agendaApi.listAgenda.mockResolvedValue({
      ok: true,
      status: 200,
      data: agendaResponse([], { filterBarVisible: true, participationFilters: sampleParticipationFilters() }),
    })

    await TestBed.configureTestingModule({
      imports: [UserAgenda, NoopAnimationsModule],
      providers: [
        provideRouter(testRoutes),
        { provide: AuthApiService, useValue: auth },
        { provide: TroupeContextService, useValue: troupeContext },
        { provide: UserAgendaApiService, useValue: agendaApi },
        { provide: AgendaEventCreationService, useValue: creation },
        { provide: MatSnackBar, useValue: snack },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({
                troupeId: TROUPE_A,
                seasonId: SEASON_A,
              }),
            },
          },
        },
      ],
    }).compileComponents()

    router = TestBed.inject(Router)
    navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true)
    fixture = TestBed.createComponent(UserAgenda)
    await settle(fixture)

    expect(agendaApi.listAgenda).toHaveBeenCalledWith(
      expect.objectContaining({ troupeId: TROUPE_A, seasonId: SEASON_A }),
    )
  })

  it('restaure les filtres depuis sessionStorage et synchronise l’URL', async () => {
    TestBed.resetTestingModule()
    sessionStorage.setItem(
      USER_AGENDA_FILTERS_STORAGE_KEY,
      JSON.stringify({ troupeId: TROUPE_A, seasonId: null }),
    )
    agendaApi.listAgenda.mockResolvedValue({
      ok: true,
      status: 200,
      data: agendaResponse([], { filterBarVisible: true, participationFilters: sampleParticipationFilters() }),
    })

    await TestBed.configureTestingModule({
      imports: [UserAgenda, NoopAnimationsModule],
      providers: [
        provideRouter(testRoutes),
        { provide: AuthApiService, useValue: auth },
        { provide: TroupeContextService, useValue: troupeContext },
        { provide: UserAgendaApiService, useValue: agendaApi },
        { provide: AgendaEventCreationService, useValue: creation },
        { provide: MatSnackBar, useValue: snack },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    }).compileComponents()

    router = TestBed.inject(Router)
    Object.defineProperty(router, 'url', { value: '/agenda', configurable: true })
    navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true)
    fixture = TestBed.createComponent(UserAgenda)
    await settle(fixture)

    expect(agendaApi.listAgenda).toHaveBeenCalledWith(
      expect.objectContaining({ troupeId: TROUPE_A }),
    )
    expect(navigateSpy).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { troupeId: TROUPE_A, seasonId: null },
      }),
    )
  })

  it('conserve la barre de filtres pendant le rechargement', async () => {
    agendaApi.listAgenda.mockResolvedValue({
      ok: true,
      status: 200,
      data: agendaResponse([agendaItem('event-1', 'Show', '2026-06-01T18:00:00Z')], {
        filterBarVisible: true,
        participationFilters: sampleParticipationFilters(),
      }),
    })

    await settle(fixture)
    expect(fixture.nativeElement.querySelector('[data-testid="filter-trigger"]')).not.toBeNull()

    let resolveReload: ((value: unknown) => void) | undefined
    agendaApi.listAgenda.mockReturnValue(
      new Promise((resolve) => {
        resolveReload = resolve
      }),
    )

    void fixture.componentInstance['onTroupeFilterChange'](TROUPE_A)
    fixture.detectChanges()

    expect(fixture.nativeElement.querySelector('[data-testid="filter-trigger"]')).not.toBeNull()

    resolveReload?.({
      ok: true,
      status: 200,
      data: agendaResponse([], {
        filterBarVisible: true,
        participationFilters: sampleParticipationFilters(),
      }),
    })
    await settle(fixture)
  })

  it('efface seasonId quand la troupe change et invalide la saison', async () => {
    const TROUPE_B = 'a0000002-0000-4000-8000-000000000002'
    const SEASON_B = 'b0000002-0000-4000-8000-000000000003'
    const filters: UserAgendaParticipationFilters = {
      troupes: [
        { id: TROUPE_A, name: 'La BIM', slug: 'la-bim' },
        { id: TROUPE_B, name: 'Autre troupe', slug: 'autre-troupe' },
      ],
      seasons: [
        { id: SEASON_A, title: 'Saison A', slug: 'saison-a', troupeId: TROUPE_A },
        { id: SEASON_B, title: 'Saison B', slug: 'saison-b', troupeId: TROUPE_B },
      ],
    }

    agendaApi.listAgenda.mockResolvedValue({
      ok: true,
      status: 200,
      data: agendaResponse([], { filterBarVisible: true, participationFilters: filters }),
    })

    await settle(fixture)
    await fixture.componentInstance['onSeasonFilterChange'](SEASON_B)
    await settle(fixture)
    agendaApi.listAgenda.mockClear()

    await fixture.componentInstance['onTroupeFilterChange'](TROUPE_A)
    await settle(fixture)

    expect(agendaApi.listAgenda).toHaveBeenCalledWith(
      expect.objectContaining({ troupeId: TROUPE_A, seasonId: undefined }),
    )
  })

  it('vide sessionStorage quand les filtres sont remis à null via les menus', async () => {
    agendaApi.listAgenda.mockResolvedValue({
      ok: true,
      status: 200,
      data: agendaResponse([], {
        filterBarVisible: true,
        participationFilters: sampleParticipationFilters(),
      }),
    })

    await settle(fixture)
    await fixture.componentInstance['onTroupeFilterChange'](TROUPE_A)
    await settle(fixture)
    expect(sessionStorage.getItem(USER_AGENDA_FILTERS_STORAGE_KEY)).not.toBeNull()

    await fixture.componentInstance['onTroupeFilterChange'](null)
    await settle(fixture)

    expect(sessionStorage.getItem(USER_AGENDA_FILTERS_STORAGE_KEY)).toBeNull()
  })

  it('ignore une réponse agenda obsolète quand un filtre plus récent est appliqué', async () => {
    const TROUPE_B = 'a0000002-0000-4000-8000-000000000002'
    const filters: UserAgendaParticipationFilters = {
      troupes: [
        { id: TROUPE_A, name: 'La BIM', slug: 'la-bim' },
        { id: TROUPE_B, name: 'Autre troupe', slug: 'autre-troupe' },
      ],
      seasons: [
        { id: SEASON_A, title: 'Festibask 2026', slug: 'ligue-2026', troupeId: TROUPE_A },
      ],
    }

    agendaApi.listAgenda.mockResolvedValue({
      ok: true,
      status: 200,
      data: agendaResponse([], { filterBarVisible: true, participationFilters: filters }),
    })

    await settle(fixture)

    const itemA = agendaItem('event-a', 'Spectacle Troupe A', '2026-06-10T18:00:00Z', {
      troupeId: TROUPE_A,
      troupeName: 'La BIM',
    })
    const itemB = agendaItem('event-b', 'Spectacle Troupe B', '2026-06-11T18:00:00Z', {
      troupeId: TROUPE_B,
      troupeName: 'Autre troupe',
      troupeSlug: 'autre-troupe',
    })

    let resolveSlow: ((value: unknown) => void) | undefined
    agendaApi.listAgenda
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSlow = resolve
          }),
      )
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: agendaResponse([itemB], { filterBarVisible: true, participationFilters: filters }),
      })

    void fixture.componentInstance['onTroupeFilterChange'](TROUPE_A)
    await fixture.componentInstance['onTroupeFilterChange'](TROUPE_B)

    resolveSlow?.({
      ok: true,
      status: 200,
      data: agendaResponse([itemA], { filterBarVisible: true, participationFilters: filters }),
    })
    await settle(fixture)

    const text = fixture.nativeElement.textContent
    expect(text).toContain('Spectacle Troupe B')
    expect(text).not.toContain('Spectacle Troupe A')
  })

  it('ignore les UUID invalides dans l’URL', async () => {
    TestBed.resetTestingModule()
    agendaApi.listAgenda.mockResolvedValue({
      ok: true,
      status: 200,
      data: agendaResponse([agendaItem('event-1', 'Show', '2026-06-01T18:00:00Z')]),
    })

    await TestBed.configureTestingModule({
      imports: [UserAgenda, NoopAnimationsModule],
      providers: [
        provideRouter(testRoutes),
        { provide: AuthApiService, useValue: auth },
        { provide: TroupeContextService, useValue: troupeContext },
        { provide: UserAgendaApiService, useValue: agendaApi },
        { provide: AgendaEventCreationService, useValue: creation },
        { provide: MatSnackBar, useValue: snack },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({
                troupeId: 'not-a-uuid',
                seasonId: 'also-bad',
              }),
            },
          },
        },
      ],
    }).compileComponents()

    fixture = TestBed.createComponent(UserAgenda)
    await settle(fixture)

    expect(agendaApi.listAgenda).toHaveBeenCalledWith(expect.objectContaining({ page: 0, size: 50, scope: 'range' }))
  })
  it.each(['openAvailability', 'openParticipation'] as const)('refreshes only after a saved %s action', async action => {
    await settle(fixture)
    const service = TestBed.inject(AgendaEventActionsService)
    const open = vi.spyOn(service, action).mockResolvedValue(false)
    const reload = vi.spyOn(fixture.componentInstance as any, 'loadAgenda').mockResolvedValue(undefined)
    const item = agendaItem('edited', 'Edited event', '2030-01-01T18:00:00Z')
    await (fixture.componentInstance as any)[action](item)
    expect(reload).not.toHaveBeenCalled()
    open.mockResolvedValue({ kind: 'saved', item: { ...item, myAvailabilityStatus: 'available' } })
    await (fixture.componentInstance as any)[action](item)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(navigateSpy).not.toHaveBeenCalledWith(expect.arrayContaining(['saison']))
  })

  it('keeps the saved card and list if refresh fails after saving', async () => {
    await settle(fixture)
    const before = fixture.componentInstance['items']()
    const item = before[0]
    vi.spyOn(TestBed.inject(AgendaEventActionsService), 'openAvailability').mockResolvedValue({ kind: 'saved', item: { ...item, myAvailabilityStatus: 'available' } })
    agendaApi.listAgenda.mockResolvedValue({ ok: false, status: 500 })
    await fixture.componentInstance['openAvailability'](item)
    fixture.detectChanges()
    expect(fixture.componentInstance['items']()).toHaveLength(before.length)
    expect(fixture.componentInstance['items']()[0].myAvailabilityStatus).toBe('available')
    expect(fixture.componentInstance['loadError']()).toBe(false)
    expect(snack.open).toHaveBeenLastCalledWith(expect.stringContaining("n'a pas pu être actualisé"), 'OK', expect.anything())
  })

  it('refreshes a stale participation card without an availability save', async () => {
    await settle(fixture)
    const item = fixture.componentInstance['items']()[0]
    vi.spyOn(TestBed.inject(AgendaEventActionsService), 'openAvailability').mockResolvedValue({ kind: 'refresh', item: { ...item, participantFocus: { inTeam: true, compositionRoleKey: 'player', availabilityStatus: 'available' } } })
    agendaApi.listAgenda.mockResolvedValue({ ok: false, status: 500 })
    await fixture.componentInstance['openAvailability'](item)
    expect(fixture.componentInstance['items']()[0].participantFocus?.inTeam).toBe(true)
  })

})

function sampleParticipationFilters(): UserAgendaParticipationFilters {
  return {
    troupes: [{ id: TROUPE_A, name: 'La BIM', slug: 'la-bim' }],
    seasons: [
      { id: SEASON_A, title: 'Festibask 2026', slug: 'ligue-2026', troupeId: TROUPE_A },
      {
        id: 'b0000002-0000-4000-8000-000000000002',
        title: 'Autre saison',
        slug: 'autre-saison',
        troupeId: TROUPE_A,
      },
    ],
  }
}

function agendaResponse(
  content: UserAgendaItem[],
  overrides: Partial<UserAgendaResponse> = {},
): UserAgendaResponse {
  return {
    content,
    page: 0,
    size: 50,
    totalElements: content.length,
    totalPages: content.length > 0 ? 1 : 0,
    filterBarVisible: false,
    noParticipation: false,
    ...overrides,
  }
}

function agendaItem(
  eventId: string,
  title: string,
  startsAt: string,
  overrides: Partial<UserAgendaItem> = {},
): UserAgendaItem {
  return {
    eventId,
    eventSlug: overrides.eventSlug ?? eventId,
    title,
    startsAt,
    location: null,
    troupeId: 'troupe-1',
    troupeName: 'La BIM',
    troupeSlug: 'la-bim',
    seasonId: 'league-1',
    seasonSlug: 'ligue-2026',
    seasonTitle: 'Festibask 2026',
    myAvailabilityStatus: 'unknown',
    ...overrides,
  }
}
