import { ComponentFixture, TestBed } from '@angular/core/testing'
import { WritableSignal } from '@angular/core'
import { MatDialog } from '@angular/material/dialog'
import { MatSnackBar } from '@angular/material/snack-bar'
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router'
import { BehaviorSubject } from 'rxjs'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AuthApiService } from '../../core/auth/auth-api.service'
import * as lastVisitedTroupeStorage from '../../core/navigation/last-visited-troupe-storage'
import { EventApiService, type EventResponse } from '../../core/events/event-api.service'
import { OrganizerApiService, type MySeasonPermissions } from '../../core/permissions/organizer-api.service'
import { PollApiService } from '../../core/polls/poll-api.service'
import { ParticipantApiService } from '../../core/participants/participant-api.service'
import { SeasonApiService } from '../../core/seasons/season-api.service'
import type { SeasonResponse } from '../../core/seasons/season-api.service'
import { SeasonStatisticsApiService } from '../../core/seasons/season-statistics-api.service'
import { TroupeApiService, type TroupeListItem } from '../../core/troupes/troupe-api.service'
import { SeasonHome } from './season-home'

type SeasonHomeHarness = {
  loadingSession: WritableSignal<boolean>
  season: WritableSignal<SeasonResponse | null>
}

describe('SeasonHome', () => {
  let fixture: ComponentFixture<SeasonHome>
  let router: { navigate: ReturnType<typeof vi.fn> }
  let dialog: { open: ReturnType<typeof vi.fn> }
  let snack: { open: ReturnType<typeof vi.fn> }
  let organizerApi: { mySeasonPermissions: ReturnType<typeof vi.fn> }
  let pollApi: { listTargets: ReturnType<typeof vi.fn> }
  let participantApi: { listSeasonParticipantSelectors: ReturnType<typeof vi.fn> }
  let authApi: { ensureHatcastSession: ReturnType<typeof vi.fn> }
  let troupeApi: {
    listMyTroupes: ReturnType<typeof vi.fn>
    listCategories: ReturnType<typeof vi.fn>
    resolveTroupeContextBySlug: ReturnType<typeof vi.fn>
  }
  let seasonsApi: {
    getSeasonBySlug: ReturnType<typeof vi.fn>
    getSeason: ReturnType<typeof vi.fn>
    listSeasons: ReturnType<typeof vi.fn>
    getSeasonWorkspace: ReturnType<typeof vi.fn>
    resolveSeasonByTroupeAndSeasonSlug: ReturnType<typeof vi.fn>
  }
  let eventsApi: { listEvents: ReturnType<typeof vi.fn> }
  let statisticsApi: { loadStatistics: ReturnType<typeof vi.fn> }
  const paramMap$ = new BehaviorSubject(convertToParamMap({ troupeSlug: 'troupe-1', seasonSlug: 'season-a' }))
  const queryParamMap$ = new BehaviorSubject(convertToParamMap({}))

  afterEach(() => {
    localStorage.clear()
  })

  beforeEach(async () => {
    localStorage.clear()
    paramMap$.next(convertToParamMap({ troupeSlug: 'troupe-1', seasonSlug: 'season-a' }))
    router = { navigate: vi.fn() }
    dialog = { open: vi.fn() }
    snack = { open: vi.fn() }
    authApi = {
      ensureHatcastSession: vi.fn().mockResolvedValue({
        ok: true,
        data: { user: { email: 'a@example.com', displayName: 'Admin' } },
      }),
    }
    troupeApi = {
      listMyTroupes: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        data: [troupe('troupe-1'), troupe('troupe-2')],
      }),
      listCategories: vi.fn().mockResolvedValue({ ok: true, status: 200, data: [] }),
      resolveTroupeContextBySlug: vi.fn().mockResolvedValue({ ok: false, status: 404 }),
    }
    seasonsApi = {
      getSeasonBySlug: vi.fn().mockResolvedValue({ ok: true, status: 200, data: season('season-1', 'troupe-1') }),
      getSeason: vi.fn(),
      resolveSeasonByTroupeAndSeasonSlug: vi.fn().mockResolvedValue({ ok: false, status: 404 }),
      listSeasons: vi.fn().mockResolvedValue({ ok: true, status: 200, data: { content: [], totalPages: 1 } }),
      getSeasonWorkspace: vi.fn().mockImplementation(async (seasonId: string) =>
        ({ ok: false, status: 404 }),
      ),
    }
    eventsApi = {
      listEvents: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        data: { content: [], page: 0, size: 50, totalElements: 0, totalPages: 0 },
      }),
    }
    statisticsApi = {
      loadStatistics: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        data: { participants: [], monthKeys: [], events: [], rows: [] },
      }),
    }
    organizerApi = {
      mySeasonPermissions: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        data: {
          canManageSeasonOrganizers: false,
          canManageEventOrganizers: false,
          canManageMembers: false,
          canManageSeasons: false,
          canManageEvents: false,
          canManageSeasonParticipants: false,
          canManageEventParticipants: false,
          isTroupeAdmin: false,
          isSeasonOrganizer: false,
          eventOrganizerFor: [],
          eventParticipantAdminFor: [],
        },
      }),
    }
    pollApi = { listTargets: vi.fn().mockResolvedValue([]) }
    participantApi = {
      listSeasonParticipantSelectors: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        data: [{ id: 'p-1', displayName: 'Alice', avatarUrl: null, kind: 'MEMBER' }],
      }),
    }

    await TestBed.configureTestingModule({
      imports: [SeasonHome],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: {
          paramMap: paramMap$.asObservable(),
          queryParamMap: queryParamMap$.asObservable(),
          snapshot: { queryParamMap: convertToParamMap({}) },
        } },
        { provide: Router, useValue: router },
        { provide: MatDialog, useValue: dialog },
        { provide: MatSnackBar, useValue: snack },
        { provide: AuthApiService, useValue: authApi },
        { provide: SeasonApiService, useValue: seasonsApi },
        { provide: EventApiService, useValue: eventsApi },
        { provide: TroupeApiService, useValue: troupeApi },
        { provide: OrganizerApiService, useValue: organizerApi },
        { provide: PollApiService, useValue: pollApi },
        { provide: ParticipantApiService, useValue: participantApi },
        { provide: SeasonStatisticsApiService, useValue: statisticsApi },
      ],
    }).compileComponents()
    TestBed.overrideProvider(MatSnackBar, { useValue: snack })
    TestBed.overrideProvider(MatDialog, { useValue: dialog })

    fixture = TestBed.createComponent(SeasonHome)
  })

  it('mémorise la dernière saison visitée après chargement réussi', async () => {
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(localStorage.getItem('lastVisitedSeason')).toBe('season-a')
    })
  })

  it('calls rememberLastVisitedTroupeSlug when season resolves', async () => {
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(lastVisitedTroupeStorage.getLastVisitedTroupeSlug()).toBe('troupe-1')
    })
  })

  it('redirige vers /agenda quand aucune troupe ni saison invitée ne correspond', async () => {
    troupeApi.listMyTroupes.mockResolvedValue({ ok: true, status: 200, data: [] })
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(router.navigate).toHaveBeenCalledWith(['/agenda'], { replaceUrl: true })
    })
    expect(troupeApi.resolveTroupeContextBySlug).toHaveBeenCalledWith('troupe-1')
    expect(seasonsApi.getSeasonBySlug).not.toHaveBeenCalled()
    expect(seasonsApi.resolveSeasonByTroupeAndSeasonSlug).toHaveBeenCalledWith('troupe-1', 'season-a')
    expect(seasonsApi.getSeasonWorkspace).not.toHaveBeenCalled()
    expect(snack.open).not.toHaveBeenCalled()
  })

  it('redirige vers le hub troupe quand le slug de saison est inconnu', async () => {
    seasonsApi.getSeasonBySlug.mockResolvedValue({ ok: false, status: 404 })
    paramMap$.next(convertToParamMap({ troupeSlug: 'troupe-1', seasonSlug: 'inconnue' }))
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(router.navigate).toHaveBeenCalledWith(['/', 'troupes', 'troupe-1'], {
        replaceUrl: true,
      })
    })
    expect(snack.open).not.toHaveBeenCalled()
    expect(seasonsApi.resolveSeasonByTroupeAndSeasonSlug).toHaveBeenCalledWith('troupe-1', 'inconnue')
  })

  it('résout la saison dans la troupe indiquée par la route', async () => {
    localStorage.setItem('hatcast.selectedTroupeId', 'troupe-1')
    paramMap$.next(convertToParamMap({ troupeSlug: 'troupe-2', seasonSlug: 'season-a' }))
    seasonsApi.getSeasonBySlug.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: season('season-2', 'troupe-2'),
    })
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(statisticsApi.loadStatistics).toHaveBeenCalledWith('season-2', expect.any(Object))
    })
    expect(seasonsApi.getSeasonBySlug).toHaveBeenCalledWith('troupe-2', 'season-a')
    expect((fixture.componentInstance as unknown as { troupeId: () => string | null }).troupeId()).toBe('troupe-2')
  })

  it('ne recherche pas le slug dans une autre troupe sur une route qualifiée', async () => {
    localStorage.setItem('hatcast.selectedTroupeId', 'troupe-1')
    seasonsApi.getSeasonBySlug.mockResolvedValue({ ok: false, status: 404 })
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(router.navigate).toHaveBeenCalledWith(['/', 'troupes', 'troupe-1'], { replaceUrl: true })
    })
    expect(seasonsApi.getSeasonBySlug).toHaveBeenCalledOnce()
    expect(seasonsApi.getSeasonBySlug).toHaveBeenCalledWith('troupe-1', 'season-a')
    expect(seasonsApi.getSeasonWorkspace).not.toHaveBeenCalled()
  })

  it('populates participant filter options for the selected season', async () => {
    fixture.detectChanges()

    await vi.waitFor(() => {
      expect(statisticsApi.loadStatistics).toHaveBeenCalledWith('season-1', expect.any(Object))
    })

    const cmp = fixture.componentInstance as unknown as {
      participantOptions: () => Array<{ id: string | null; label: string }>
    }
    expect(cmp.participantOptions()).toEqual([
      { id: null, label: 'Tous' },
      { id: 'p-1', label: 'Alice', avatarUrl: null, gender: null },
    ])
  })

  it('exporte les statistiques complètes depuis la page dédiée', async () => {
    statisticsApi.loadStatistics.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        participants: [{ id: 'p-1', displayName: 'Alice' }],
        monthKeys: ['2026-05'],
        events: [
          {
            id: 'e1',
            title: 'Show',
            slug: 'show',
            startsAt: '2026-05-12T19:00:00.000Z',
            templateType: 'custom',
            category: null,
            monthKey: '2026-05',
          },
        ],
        rows: [
          {
            participantId: 'p-1',
            displayName: 'Alice',
            annual: { totalJeu: { selections: 1, dispos: 1, declines: 0 } },
            monthSummary: {},
            byMonth: {},
            eventCells: { e1: 'Comédien·ne' },
            eventCellDetails: {},
          },
        ],
      },
    })
    const createElementSpy = vi.spyOn(document, 'createElement')
    const cmp = fixture.componentInstance as unknown as SeasonHomeHarness & {
      exportSeasonStatisticsCsv: () => Promise<void>
      seasonPermissions: WritableSignal<MySeasonPermissions | null>
    }
    cmp.loadingSession.set(false)
    cmp.season.set(season('season-1', 'troupe-1'))
    cmp.seasonPermissions.set({
      canManageSeasonOrganizers: false,
      canManageEventOrganizers: false,
      canManageMembers: false,
      canManageSeasons: false,
      canManageEvents: false,
      canManageSeasonParticipants: false,
      canManageEventParticipants: false,
      isTroupeAdmin: false,
      isSeasonOrganizer: true,
      eventOrganizerFor: [],
      eventParticipantAdminFor: [],
    })
    fixture.detectChanges()

    await cmp.exportSeasonStatisticsCsv()

    expect(statisticsApi.loadStatistics).toHaveBeenCalledWith('season-1', { categories: 'all' })
    expect(createElementSpy).toHaveBeenCalledWith('a')
    createElementSpy.mockRestore()
  })

  it('affiche un snack quand l export statistiques n a aucune donnée', async () => {
    statisticsApi.loadStatistics.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        participants: [],
        monthKeys: [],
        events: [],
        rows: [],
      },
    })
    const createElementSpy = vi.spyOn(document, 'createElement')
    const cmp = fixture.componentInstance as unknown as SeasonHomeHarness & {
      exportSeasonStatisticsCsv: () => Promise<void>
      seasonPermissions: WritableSignal<MySeasonPermissions | null>
    }
    cmp.loadingSession.set(false)
    cmp.season.set(season('season-1', 'troupe-1'))
    cmp.seasonPermissions.set({
      canManageSeasonOrganizers: false,
      canManageEventOrganizers: false,
      canManageMembers: false,
      canManageSeasons: false,
      canManageEvents: false,
      canManageSeasonParticipants: false,
      canManageEventParticipants: false,
      isTroupeAdmin: false,
      isSeasonOrganizer: true,
      eventOrganizerFor: [],
      eventParticipantAdminFor: [],
    })

    await cmp.exportSeasonStatisticsCsv()

    expect(statisticsApi.loadStatistics).toHaveBeenCalledWith('season-1', { categories: 'all' })
    expect(snack.open).toHaveBeenCalledWith('Aucune donnée à exporter.', 'OK', { duration: 4000 })
    expect(createElementSpy).not.toHaveBeenCalledWith('a')
    createElementSpy.mockRestore()
  })

  it("n'exporte pas les statistiques pour un membre sans droit admin saison", async () => {
    const cmp = fixture.componentInstance as unknown as SeasonHomeHarness & {
      exportSeasonStatisticsCsv: () => Promise<void>
      seasonPermissions: WritableSignal<MySeasonPermissions | null>
    }
    cmp.loadingSession.set(false)
    cmp.season.set(season('season-1', 'troupe-1'))
    cmp.seasonPermissions.set({
      canManageSeasonOrganizers: false,
      canManageEventOrganizers: false,
      canManageMembers: false,
      canManageSeasons: false,
      canManageEvents: false,
      canManageSeasonParticipants: false,
      canManageEventParticipants: false,
      isTroupeAdmin: false,
      isSeasonOrganizer: false,
      eventOrganizerFor: [],
      eventParticipantAdminFor: [],
    })

    await cmp.exportSeasonStatisticsCsv()

    expect(statisticsApi.loadStatistics).not.toHaveBeenCalled()
    expect(snack.open).toHaveBeenCalledWith('Vous ne pouvez pas exporter ces statistiques.', 'OK', {
      duration: 5000,
    })
  })

  it('ne charge pas une saison quand le slug est ambigu', async () => {
    Object.defineProperty(fixture.componentInstance, 'troupeSeasonResolver', {
      value: {
        resolveSeasonInTroupe: vi.fn().mockResolvedValue({ kind: 'ambiguous', matches: [] }),
      },
    })

    await fixture.componentInstance['loadTroupeAndSeason']('troupe-a', 'season-a')

    expect(router.navigate).not.toHaveBeenCalled()
    expect(snack.open).toHaveBeenCalledWith('Impossible de charger la saison.', 'OK', { duration: 6000 })
    expect(organizerApi.mySeasonPermissions).not.toHaveBeenCalled()
    expect(seasonsApi.getSeasonWorkspace).not.toHaveBeenCalled()
    expect(eventsApi.listEvents).not.toHaveBeenCalled()
  })

  it('charge les statistiques sur la page dédiée', async () => {
    statisticsApi.loadStatistics.mockClear()
    statisticsApi.loadStatistics.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        participants: [],
        monthKeys: ['2026-05'],
        events: [
          {
            id: 'e1',
            title: 'Spectacle',
            slug: 'spectacle',
            startsAt: '2026-05-12T19:00:00.000Z',
            templateType: 'custom',
            category: null,
            monthKey: '2026-05',
          },
        ],
        rows: [
          {
            participantId: 'p-1',
            displayName: 'Alice',
            userSlug: 'alice',
            avatarUrl: null,
            annual: { totalJeu: { selections: 1, dispos: 0, declines: 0 } },
            monthSummary: {},
            byMonth: {},
            eventCells: { e1: '1/0/0' },
            eventCellDetails: {},
          },
        ],
      },
    })
    queryParamMap$.next(convertToParamMap({ view: 'stats' }))
    const activatedRoute = TestBed.inject(ActivatedRoute) as {
      snapshot: { queryParamMap: ReturnType<typeof convertToParamMap> }
    }
    activatedRoute.snapshot.queryParamMap = convertToParamMap({ view: 'stats' })

    const statsFixture = TestBed.createComponent(SeasonHome)
    statsFixture.detectChanges()

    await vi.waitFor(() => {
      expect(statisticsApi.loadStatistics).toHaveBeenCalledWith('season-1', expect.any(Object))
    })

    const cmp = statsFixture.componentInstance as unknown as {
      statisticsData: () => { rows: unknown[] } | null
      seasonView: () => string
    }
    expect(statsFixture.nativeElement.textContent).toContain('Statistiques collectives')
    expect(statsFixture.nativeElement.querySelector('app-season-agenda')).toBeNull()
    expect(cmp.statisticsData()?.rows.length).toBe(1)
  })
})

function troupe(id: string): TroupeListItem {
  return {
    id,
    name: `Troupe ${id}`,
    slug: id,
    isDemo: false,
    joinPolicy: 'OPEN',
    activeMemberCount: 1,
    upcomingEventCount: 0,
    membership: {
      id: `membership-${id}`,
      displayName: id,
      status: 'ACTIVE',
      baselineRole: 'MEMBER',
      createdAt: '',
      updatedAt: '',
    },
  }
}

function season(id: string, troupeId: string): SeasonResponse {
  return {
    id,
    troupeId,
    slug: 'season-a',
    title: `Saison ${id}`,
    description: null,
    startDate: null,
    endDate: null,
    archived: false,
    active: true,
    eventCount: 0,
    participantCount: 0,
    createdAt: '',
    updatedAt: '',
  }
}
