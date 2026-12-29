import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatSnackBar } from '@angular/material/snack-bar'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router'
import { BehaviorSubject } from 'rxjs'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { MemberInboxBadgeService } from '../../core/inbox/member-inbox-badge.service'
import { AuthApiService } from '../../core/auth/auth-api.service'
import { DrawFormulaApiService } from '../../core/draw/draw-formula-api.service'
import { DrawPolicyApiService } from '../../core/draw/draw-policy-api.service'
import { TroupeApiService } from '../../core/troupes/troupe-api.service'
import { TroupeContextService } from '../../core/troupes/troupe-context.service'
import { TroupeSettings } from './troupe-settings'

describe('TroupeSettings', () => {
  afterEach(() => {
    TestBed.resetTestingModule()
  })

  const paramMap$ = new BehaviorSubject(convertToParamMap({ slug: 'test-troupe' }))
  const queryParamMap$ = new BehaviorSubject(convertToParamMap({ tab: 'categories' }))

  async function setup(
    role: 'TROUPE_ADMIN' | 'MEMBER' = 'TROUPE_ADMIN',
    platformAdmin = false,
    enabledByDefault = true,
    sharingEnabled = false,
    adventEnabled: boolean | null = null,
  ) {
    const router = { navigate: vi.fn().mockResolvedValue(true) }
    const snack = { open: vi.fn() }
    const troupe = {
      id: 't1',
      name: 'Test Troupe',
      slug: 'test-troupe',
      logoUrl: null,
      isDemo: false,
      googleCalendarEnabled: sharingEnabled,
      joinPolicy: 'INVITE_ONLY' as const,
      membership: {
        id: 'm1',
        displayName: 'Admin',
        status: 'ACTIVE' as const,
        baselineRole: role,
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
      activeMemberCount: 1,
      upcomingEventCount: 0,
    }

    TestBed.resetTestingModule()
    await TestBed.configureTestingModule({
      imports: [TroupeSettings, NoopAnimationsModule],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$.asObservable(),
            queryParamMap: queryParamMap$.asObservable(),
            snapshot: { routeConfig: { path: 'troupes/:slug/admin/parametres' } },
          },
        },
        { provide: Router, useValue: router },
        { provide: MatSnackBar, useValue: snack },
        { provide: MemberInboxBadgeService, useValue: { refresh: vi.fn() } },
        {
          provide: AuthApiService,
          useValue: {
            ensureHatcastSession: vi.fn().mockResolvedValue({
              ok: true,
              status: 200,
              data: { user: { email: 'a@example.com', displayName: 'Admin' }, platformAdmin },
            }),
          },
        },
        {
          provide: TroupeContextService,
          useValue: {
            load: vi.fn().mockResolvedValue(true),
            resolveTroupeBySlug: vi.fn().mockResolvedValue(troupe),
            selectTroupe: vi.fn(),
            updatePollsState: vi.fn(),
            updateImproState: vi.fn(),
          },
        },
        {
          provide: DrawFormulaApiService,
          useValue: { list: vi.fn().mockResolvedValue({ ok: true, status: 200, data: [] }) },
        },
        {
          provide: DrawPolicyApiService,
          useValue: {
            getTroupeDrawPolicy: vi.fn().mockResolvedValue({ ok: true, status: 404, data: null }),
          },
        },
        {
          provide: TroupeApiService,
          useValue: {
            googleCalendarModule: vi.fn().mockResolvedValue({ ok: true, data: { enabled: true, sharingEnabled } }),
            adventModule: vi.fn().mockImplementation((_id, enabled) => Promise.resolve(adventEnabled === null
              ? { ok: false, status: 404 }
              : { ok: true, status: 200, data: { enabled: enabled ?? adventEnabled } })),
            updatePollsModule: vi.fn().mockImplementation((_id, enabled) => Promise.resolve({ ok: true, status: 200, data: { enabled } })),
            updateImproModule: vi.fn().mockImplementation((_id, enabled) => Promise.resolve({ ok: true, status: 200, data: { enabled } })),
            drawSettings: vi.fn().mockImplementation((_id, draft) => Promise.resolve({
              ok: true, status: 200, data: draft ?? {
                enabledByDefault,
                roles: [{ key: 'referee', label: 'Arbitre', archived: false }, { key: 'player', label: 'Joueur', archived: false }],
              },
            })),
            listCategories: vi.fn().mockResolvedValue({ ok: true, status: 200, data: [] }),
            listEventTypes: vi.fn().mockResolvedValue({ ok: true, status: 200, data: {} }),
            listRoles: vi.fn().mockResolvedValue({ ok: true, status: 200, data: {} }),
          },
        },
      ],
    })
      .overrideProvider(MatSnackBar, { useValue: snack })
      .overrideProvider(Router, { useValue: router })
      .overrideProvider(TroupeContextService, {
        useValue: {
          load: vi.fn().mockResolvedValue(true),
          resolveTroupeBySlug: vi.fn().mockResolvedValue(troupe),
          selectTroupe: vi.fn(),
          updatePollsState: vi.fn(),
          updateImproState: vi.fn(),
        },
      })
      .overrideProvider(AuthApiService, {
        useValue: {
          ensureHatcastSession: vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            data: { user: { email: 'a@example.com', displayName: 'Admin' }, platformAdmin },
          }),
        },
      })
      .compileComponents()

    const fixture = TestBed.createComponent(TroupeSettings)
    fixture.detectChanges()
    await vi.waitFor(
      () => {
        const instance = fixture.componentInstance as unknown as { loading: () => boolean }
        expect(instance.loading()).toBe(false)
      },
      { timeout: 3000 },
    )
    return { fixture, router, snack, troupe }
  }

  it('offers the one-off Advent module only for the configured troupe', async () => {
    const { fixture } = await setup('TROUPE_ADMIN', false, true, false, true)
    const toggle = fixture.nativeElement.querySelector('mat-slide-toggle:has(.module-label mat-icon)')
    expect(toggle).not.toBeNull()
    const advent = Array.from(fixture.nativeElement.querySelectorAll('mat-slide-toggle') as NodeListOf<HTMLElement>)
      .find(item => item.textContent?.includes('Avent'))
    advent!.querySelector('button')!.click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(TestBed.inject(TroupeApiService).adventModule).toHaveBeenCalledWith('t1', false)
    expect(advent!.querySelector('button')?.getAttribute('aria-checked')).toBe('false')
  })

  it('hides Advent for another troupe', async () => {
    const { fixture } = await setup()
    expect(fixture.nativeElement.textContent).not.toContain('Avent')
  })

  it('explains the scope of sharing only when the server enables it', async () => {
    const { fixture } = await setup('TROUPE_ADMIN', false, true, true)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.calendar-module mat-icon').textContent).toBe('calendar_month')
    expect(fixture.nativeElement.querySelector('.experimental-badge').textContent).toBe('Expérimental')
    expect(fixture.nativeElement.querySelector('.settings-module mat-icon').textContent).toBe('poll')
    fixture.nativeElement.querySelector('.calendar-module button[mat-button]').click()
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.settings-nav .calendar-consent')).toBeNull()
    const block = fixture.nativeElement.querySelector('.settings-detail .calendar-consent')
    expect(block.textContent).toContain('tous les calendriers dont tu es propriétaire')
    expect(block.querySelector('button').textContent).toContain('Autoriser le partage')
    expect(block.querySelector('img').getAttribute('alt')).toBe('')
  })

  it('renders breadcrumb leaf Paramètres for troupe admin', async () => {
    const { fixture } = await setup()
    await vi.waitFor(() => {
      expect(fixture.nativeElement.textContent).toContain('Paramètres')
    })
    expect(fixture.nativeElement.textContent).toContain('Paramètres troupe')
    expect(fixture.nativeElement.textContent).toContain('Catégories')
  })

  it('restores Départs d’impro after a failed request and applies a successful change', async () => {
    const { fixture } = await setup()
    fixture.detectChanges()
    const api = TestBed.inject(TroupeApiService)
    vi.mocked(api.updateImproModule).mockResolvedValueOnce({ ok: false, status: 403 })
    const switches = [...fixture.nativeElement.querySelectorAll('mat-slide-toggle')] as HTMLElement[]
    const button = switches.find(item => item.textContent?.includes('Départs d’impro'))!.querySelector('button')!
    expect(button.getAttribute('aria-checked')).toBe('false')
    button.click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(button.getAttribute('aria-checked')).toBe('false')
    button.click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(api.updateImproModule).toHaveBeenCalledWith('t1', true)
    expect(button.getAttribute('aria-checked')).toBe('true')
  })

  it('confirms disabling standalone polls independently of Spectacles', async () => {
    const { fixture } = await setup()
    fixture.detectChanges()
    const root = fixture.nativeElement as HTMLElement
    const toggles = root.querySelectorAll<HTMLButtonElement>('.settings-module [role="switch"]')
    expect(toggles.length).toBe(4)
    expect(toggles[2].getAttribute('aria-checked')).toBe('false')
    expect(toggles[1].getAttribute('aria-checked')).toBe('true')
    toggles[1].click()
    fixture.detectChanges()
    await vi.waitFor(() => expect(document.body.textContent).toContain('Désactiver les sondages ?'))
    const confirm = [...document.querySelectorAll<HTMLButtonElement>('mat-dialog-actions button')]
      .find(button => button.textContent?.trim() === 'Désactiver')!
    confirm.click()
    await vi.waitFor(() => {
      fixture.detectChanges()
      expect(toggles[1].getAttribute('aria-checked')).toBe('false')
    })
    expect(TestBed.inject(TroupeApiService).updatePollsModule).toHaveBeenCalledWith('t1', false)
    expect(toggles[0].getAttribute('aria-checked')).toBe('true')
  })

  it('redirects non-admin to troupe hub with snackbar', async () => {
    const { fixture, router, snack } = await setup('MEMBER')
    await fixture.whenStable()
    const instance = fixture.componentInstance as unknown as {
      canManageTroupe: () => boolean
      troupeId: () => string | null
    }
    expect(instance.troupeId()).toBe('t1')
    expect(instance.canManageTroupe()).toBe(false)
    expect(fixture.nativeElement.textContent).not.toContain('Ajouter une catégorie')
    expect(snack.open).toHaveBeenCalledWith('Accès non autorisé', 'OK', { duration: 5000 })
    expect(router.navigate).toHaveBeenCalledWith(['/', 'troupes', 'test-troupe'])
  })

  it('activates formulas tab from deep link query param', async () => {
    queryParamMap$.next(convertToParamMap({ tab: 'formulas' }))
    const { fixture } = await setup()
    await fixture.whenStable()
    const instance = fixture.componentInstance as unknown as {
      currentSection: () => string
    }
    expect(instance.currentSection()).toBe('formulas')
    expect(fixture.nativeElement.textContent).toContain('Formules de tirage')
    expect(fixture.nativeElement.textContent).not.toContain('Politiques')
    const tabLabels = Array.from(
      fixture.nativeElement.querySelectorAll('.settings-nav [matListItemTitle]') as NodeListOf<HTMLElement>,
    ).map((el) => el.textContent?.trim())
    expect(tabLabels).toEqual(['Général', 'Types d’événements', 'Catégories', 'Formats de spectacle', 'Rôles de spectacle', 'Compositions et tirage'])
  })

  it('opens the group type catalog from its deep link', async () => {
    queryParamMap$.next(convertToParamMap({ tab: 'types' }))
    const { fixture } = await setup()
    await fixture.whenStable()
    expect(fixture.nativeElement.textContent).toContain('Ajouter un type')
  })

  it('updates the dedicated draw default and role priority', async () => {
    queryParamMap$.next(convertToParamMap({ tab: 'draw' }))
    const { fixture } = await setup()
    await fixture.whenStable()
    const root = fixture.nativeElement as HTMLElement
    expect(root.textContent).toContain('Ordre de tirage des rôles')
    expect(root.textContent).toContain('Formules de tirage')
    expect(root.textContent).toContain('Activer le tirage au sort')
    root.querySelector<HTMLElement>('mat-expansion-panel-header')!.click()
    fixture.detectChanges()
    root.querySelector<HTMLButtonElement>('button[aria-label="Monter Joueur"]')!.click()
    await fixture.whenStable()
    expect(TestBed.inject(TroupeApiService).drawSettings).toHaveBeenLastCalledWith('t1', {
      enabledByDefault: true,
      roles: [{ key: 'player', label: 'Joueur', archived: false }, { key: 'referee', label: 'Arbitre', archived: false }],
    })
    root.querySelector<HTMLButtonElement>('app-troupe-draw-settings-tab [role="switch"]')!.click()
    fixture.detectChanges()
    expect(root.textContent).not.toContain('Ordre de tirage des rôles')
    expect(root.textContent).not.toContain('Formules de tirage')
    expect(root.textContent).not.toContain('Enregistrer les réglages')
    await fixture.whenStable()
    expect(TestBed.inject(TroupeApiService).drawSettings).toHaveBeenLastCalledWith('t1', {
      enabledByDefault: false,
      roles: [{ key: 'player', label: 'Joueur', archived: false }, { key: 'referee', label: 'Arbitre', archived: false }],
    })
    await vi.waitFor(() => {
      fixture.detectChanges()
      expect(root.textContent).toContain('Réglages enregistrés.')
    })
    expect(root.textContent).not.toContain('Formules de tirage')
    root.querySelector<HTMLButtonElement>('app-troupe-draw-settings-tab [role="switch"]')!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    expect(root.textContent).toContain('Ordre de tirage des rôles')
    expect(root.textContent).toContain('Formules de tirage')
    expect(root.querySelector('.role-priority ol li')?.textContent).toContain('Joueur')
  })

  it('restores persisted draw settings after a failed automatic save', async () => {
    queryParamMap$.next(convertToParamMap({ tab: 'draw' }))
    const { fixture } = await setup()
    await fixture.whenStable()
    const api = TestBed.inject(TroupeApiService)
    let rejectSave!: (result: { ok: boolean; status: number }) => void
    vi.mocked(api.drawSettings).mockImplementationOnce(() => new Promise(resolve => { rejectSave = resolve }))
    const root = fixture.nativeElement as HTMLElement
    root.querySelector<HTMLButtonElement>('app-troupe-draw-settings-tab [role="switch"]')!.click()
    fixture.detectChanges()
    expect(root.textContent).toContain('Enregistrement…')
    rejectSave({ ok: false, status: 500 })
    await vi.waitFor(() => {
      fixture.detectChanges()
      expect(root.querySelector('app-troupe-draw-settings-tab [role="switch"]')?.getAttribute('aria-checked')).toBe('true')
    })
    expect(root.textContent).toContain('Formules de tirage')
    expect(root.textContent).toContain('Impossible d’enregistrer les réglages.')
    expect(api.drawSettings).toHaveBeenLastCalledWith('t1')
  })

  it('hides draw settings for a group with drawing disabled until reactivated', async () => {
    queryParamMap$.next(convertToParamMap({ tab: 'formulas' }))
    const { fixture } = await setup('TROUPE_ADMIN', false, false)
    await fixture.whenStable()
    const root = fixture.nativeElement as HTMLElement
    expect(root.querySelector('[role="switch"]')).not.toBeNull()
    expect(root.textContent).not.toContain('Ordre de tirage des rôles')
    expect(root.querySelector('[data-testid="draw-formulas-tab"]')).toBeNull()
    expect(TestBed.inject(DrawFormulaApiService).list).not.toHaveBeenCalled()
  })

  it('defaults to settings overview without query param', async () => {
    queryParamMap$.next(convertToParamMap({}))
    const { fixture } = await setup()
    await fixture.whenStable()
    const instance = fixture.componentInstance as unknown as {
      currentSection: () => string
    }
    expect(instance.currentSection()).toBe('home')
    expect(fixture.nativeElement.textContent).toContain('Les événements standard sont toujours disponibles')
  })
})
