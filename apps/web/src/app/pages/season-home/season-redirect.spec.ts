import { TestBed } from '@angular/core/testing'
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router'
import { AuthApiService } from '../../core/auth/auth-api.service'
import { TroupeContextService } from '../../core/troupes/troupe-context.service'
import { TroupeSeasonResolverService } from '../../core/troupes/troupe-season-resolver.service'
import { SeasonRedirect } from './season-redirect'

describe('SeasonRedirect', () => {
  it.each([
    ['agenda', 'FULL', '/agenda', null],
    ['history', 'FULL', '/agenda', 'history'],
    ['history', 'AGENDA_ONLY', '/agenda', null],
    ['stats', 'EVENTS_ONLY', '/agenda', null],
    ['stats', 'FULL', '/statistiques', null],
  ])('resolves %s for %s to %s', async (view, mode, destination, expectedView) => {
    const router = { navigate: vi.fn().mockResolvedValue(true) }
    const result = {
      kind: 'resolved',
      troupe: { id: 'group', slug: 'malice' },
      season: { id: 'season', slug: 'active', guestSeasonWorkspaceMode: mode },
    }
    TestBed.configureTestingModule({
      imports: [SeasonRedirect],
      providers: [
        { provide: AuthApiService, useValue: { ensureHatcastSession: async () => ({ ok: true }) } },
        { provide: TroupeContextService, useValue: {} },
        { provide: TroupeSeasonResolverService, useValue: { resolveSeasonInTroupe: async () => result } },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: {
          paramMap: convertToParamMap({ troupeSlug: 'malice', seasonSlug: 'active' }),
          queryParamMap: convertToParamMap({ view }),
        } } },
      ],
    })
    const fixture = TestBed.createComponent(SeasonRedirect)
    await fixture.componentInstance.ngOnInit()
    const [path, options] = router.navigate.mock.calls[0]
    expect(path[0]).toBe(destination)
    expect(options.replaceUrl).toBe(true)
    if (destination === '/agenda') {
      expect(options.queryParams).toMatchObject({ troupeId: 'group', seasonId: 'season', view: expectedView })
    } else {
      expect(path).toEqual(['/statistiques', 'malice', 'active'])
    }
  })
})
