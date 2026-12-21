import { TestBed } from '@angular/core/testing'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AgendaEventCreationService } from './agenda-event-creation.service'
import { OrganizerApiService } from '../permissions/organizer-api.service'
import { SeasonApiService } from '../seasons/season-api.service'
import { TroupeApiService } from '../troupes/troupe-api.service'

const troupe = { id: 'troupe', name: 'La troupe', slug: 'la-troupe', membership: { status: 'ACTIVE', baselineRole: 'MEMBER' } }
const season = (id: string, archived = false) => ({ id, troupeId: troupe.id, title: id, slug: id, startDate: '2026-09-01', archived })
const ok = (data: unknown) => ({ ok: true, status: 200, data })
const denied = { ok: false, status: 403 }

const listMyTroupes = vi.fn()
const listDiscoverTroupes = vi.fn()
const listSeasons = vi.fn()
const getSeason = vi.fn()
const mySeasonPermissions = vi.fn()

beforeEach(() => {
  vi.resetAllMocks()
  TestBed.configureTestingModule({ providers: [
    { provide: TroupeApiService, useValue: { listMyTroupes, listDiscoverTroupes } },
    { provide: SeasonApiService, useValue: { listSeasons, getSeason } },
    { provide: OrganizerApiService, useValue: { mySeasonPermissions } },
  ] })
  listMyTroupes.mockResolvedValue(ok([troupe]))
  listSeasons.mockResolvedValue(ok({ content: [season('season')], totalPages: 1 }))
  mySeasonPermissions.mockResolvedValue(ok({ isSeasonOrganizer: true }))
})

const service = () => TestBed.inject(AgendaEventCreationService)

describe('AgendaEventCreationService', () => {
  it('retient une saison autorisée même sans aucun événement', async () => {
    expect(await service().listTargets(false)).toEqual([
      { troupeId: 'troupe', troupeName: 'La troupe', troupeSlug: 'la-troupe', seasonId: 'season', seasonTitle: 'season', seasonSlug: 'season' },
    ])
  })

  it('exclut les saisons archivées et l’organisation d’un seul événement', async () => {
    listSeasons.mockResolvedValue(ok({ content: [season('archived', true), season('single-event'), season('admin')], totalPages: 1 }))
    mySeasonPermissions.mockImplementation(async (id: string) => ok(id === 'admin'
      ? { canManageEvents: true } : { eventOrganizerFor: ['event-id'] }))
    expect((await service().listTargets(false)).map(target => target.seasonId)).toEqual(['admin'])
    expect(mySeasonPermissions).not.toHaveBeenCalledWith('archived')
  })

  it('consulte toutes les pages et écarte un droit non vérifié', async () => {
    listSeasons.mockResolvedValueOnce(ok({ content: [season('denied')], totalPages: 2 }))
      .mockResolvedValueOnce(ok({ content: [season('allowed')], totalPages: 2 }))
    mySeasonPermissions.mockImplementation(async (id: string) => id === 'denied' ? denied : ok({ isSeasonOrganizer: true }))
    expect((await service().listTargets(false)).map(target => target.seasonId)).toEqual(['allowed'])
    expect(listSeasons).toHaveBeenCalledWith('troupe', 1, 50)
  })

  it('revérifie les permissions et exclut une saison archivée au lancement', async () => {
    const target = (await service().listTargets(false))[0]
    getSeason.mockResolvedValue(ok(season('season')))
    mySeasonPermissions.mockResolvedValue(denied)
    expect(await service().canOpenTarget(target)).toBe(false)
    mySeasonPermissions.mockResolvedValue(ok({ isSeasonOrganizer: true }))
    getSeason.mockResolvedValue(ok(season('season', true)))
    expect(await service().canOpenTarget(target)).toBe(false)
  })
})
