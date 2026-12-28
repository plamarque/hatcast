import { By } from '@angular/platform-browser'
import { MemberNav } from '../../shared/member-nav/member-nav'
import { Component, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { provideRouter, Router } from '@angular/router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthApiService } from '../../core/auth/auth-api.service'
import { PwaInstallService } from '../../core/pwa/pwa-install.service'
import { TroupeContextService } from '../../core/troupes/troupe-context.service'
import { MeInboxApiService } from '../../core/inbox/me-inbox-api.service'
import { MemberInboxBadgeService } from '../../core/inbox/member-inbox-badge.service'
import { getLastMemberEntryPath } from '../../core/navigation/last-member-entry-path-storage'
import { TroupeSeasonResolverService } from '../../core/troupes/troupe-season-resolver.service'
import { MemberShell } from './member-shell'

@Component({ standalone: true, template: '<p>child</p>' })
class ShellChildStub {}

describe('MemberShell', () => {
  let fixture: ComponentFixture<MemberShell>
  let router: Router
  let inboxFetchCount: number

  beforeEach(async () => {
    localStorage.clear()
    sessionStorage.clear()
    inboxFetchCount = 0
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query.includes('max-width: 839px'),
        media: query,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    )
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString()
        if (url.includes('/v1/me/inbox')) {
          inboxFetchCount += 1
          return {
            ok: true,
            status: 200,
            json: async () => ({
              actions: [],
              nextEvent: null,
              shortcuts: { lastSeasonSlug: null, seasonGlanceQuery: {} },
              noParticipation: false,
            }),
          }
        }
        return { ok: false, status: 404, json: async () => ({}) }
      }),
    )

    await TestBed.configureTestingModule({
      imports: [MemberShell, NoopAnimationsModule],
      providers: [
        provideRouter([
          {
            path: '',
            component: MemberShell,
            children: [
              { path: 'accueil', component: ShellChildStub },
              { path: 'agenda', component: ShellChildStub },
              { path: 'avent', component: ShellChildStub },
              { path: 'membre/:userSlug', component: ShellChildStub },
              { path: 'saison/:slug', component: ShellChildStub },
              { path: 'saison/:slug/event/:eventSlug', component: ShellChildStub },
              { path: 'compte', component: ShellChildStub },
              { path: 'saison/:slug/admin/membres', component: ShellChildStub },
            ],
          },
        ]),
        MeInboxApiService,
        MemberInboxBadgeService,
        {
          provide: TroupeSeasonResolverService,
          useValue: { resolveSeasonSlug: vi.fn().mockResolvedValue({ kind: 'not-found' }) },
        },
        {
          provide: AuthApiService,
          useValue: {
            sessionIdentityVersion: signal(0),
            sessionUser: signal({
              id: 'user-1',
              slug: 'alice',
              email: 'alice@example.com',
              displayName: 'Alice',
              avatarUrl: null,
            }),
            ensureHatcastSession: vi.fn().mockResolvedValue({
              ok: true,
              status: 200,
              data: {
                user: {
                  slug: 'alice',
                  email: 'alice@example.com',
                  displayName: 'Alice',
                  avatarUrl: null,
                },
              },
            }),
          },
        },
        {
          provide: TroupeContextService,
          useValue: {
            currentUserDisplayLabel: (u: { displayName?: string | null; email?: string | null }) =>
              u?.displayName ?? u?.email ?? 'Compte',
          },
        },
        {
          provide: PwaInstallService,
          useValue: { isPwaInstalled: () => true, installFromUserMenu: vi.fn() },
        },
      ],
    }).compileComponents()

    router = TestBed.inject(Router)
    TestBed.inject(MeInboxApiService).bindSessionUser('user-1')
    fixture = TestBed.createComponent(MemberShell)
  })

  afterEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.unstubAllGlobals()
  })

  async function renderAt(url: string): Promise<void> {
    await router.navigateByUrl(url)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  it('silently retries a stationary shell and updates access at the boundary', async () => {
    const refresh: (() => void)[] = []
    const interval = vi.spyOn(globalThis, 'setInterval').mockImplementation(((callback: () => void) => {
      refresh.push(callback)
      return 123
    }) as typeof setInterval)
    vi.mocked(fetch).mockRejectedValue(new Error('offline'))
    await renderAt('/accueil')
    expect(fixture.debugElement.query(By.directive(MemberNav))?.componentInstance.adventVisible()).toBe(false)
    vi.mocked(fetch).mockResolvedValue({ ok: true, json: async () => ({ autoOpen: false }) } as Response)
    refresh.forEach(callback => callback())
    await vi.waitFor(() => { fixture.detectChanges(); expect(fixture.debugElement.query(By.directive(MemberNav))?.componentInstance.adventVisible()).toBe(true) })
    vi.mocked(fetch).mockResolvedValue({ ok: false, status: 404 } as Response)
    refresh.forEach(callback => callback())
    await vi.waitFor(() => { fixture.detectChanges(); expect(fixture.debugElement.query(By.directive(MemberNav))?.componentInstance.adventVisible()).toBe(false) })
    interval.mockRestore()
  })

  it('opens an eligible daily entry and remembers the originating route', async () => {
    vi.mocked(fetch).mockImplementation(async input => {
      if (String(input).endsWith('/v1/advent/entry')) return new Response(JSON.stringify({ autoOpen: true }))
      return new Response('', { status: 404 })
    })
    await renderAt('/agenda')
    await vi.waitFor(() => expect(router.url).toBe('/avent'))
    expect(sessionStorage.getItem('hatcast-advent-return')).toBe('/agenda')
  })

  it('does not automatically reopen when returning from Advent without a saved dismissal', async () => {
    const refresh: (() => void)[] = []
    const interval = vi.spyOn(globalThis, 'setInterval').mockImplementation(((callback: () => void) => { refresh.push(callback); return 123 }) as typeof setInterval)
    vi.mocked(fetch).mockImplementation(async input => String(input).endsWith('/v1/advent/entry')
      ? new Response(JSON.stringify({ autoOpen: true })) : new Response('', { status: 404 }))
    await renderAt('/agenda')
    await vi.waitFor(() => expect(router.url).toBe('/avent'))
    await router.navigateByUrl('/agenda')
    await fixture.whenStable()
    expect(router.url).toBe('/agenda')
    refresh.forEach(callback => callback())
    await fixture.whenStable()
    expect(router.url).toBe('/agenda')
    interval.mockRestore()
  })

  it('offers a manual entry without reopening when the day was dismissed', async () => {
    vi.mocked(fetch).mockImplementation(async input => {
      if (String(input).endsWith('/v1/advent/entry')) return new Response(JSON.stringify({ autoOpen: false }))
      return new Response('', { status: 404 })
    })
    await renderAt('/agenda')
    await vi.waitFor(() => { fixture.detectChanges(); expect(fixture.debugElement.query(By.directive(MemberNav))?.componentInstance.adventVisible()).toBe(true) })
    expect(router.url).toBe('/agenda')
    fixture.debugElement.query(By.directive(MemberNav))?.componentInstance.advent.emit(false)
    await vi.waitFor(() => expect(router.url).toBe('/avent'))
  })

  it.each([404, 423, 500, 503])('keeps entry failures silent (%i)', async (status) => {
    vi.mocked(fetch).mockImplementation(async input => {
      if (String(input).endsWith('/v1/advent/entry')) return new Response('', { status })
      return new Response('', { status: 404 })
    })
    await renderAt('/agenda')
    await fixture.whenStable()
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).not.toContain('Avent')
    expect(fixture.debugElement.query(By.directive(MemberNav))?.componentInstance.adventVisible()).toBe(false)
    expect(router.url).toBe('/agenda')
  })

  it('keeps network failures silent', async () => {
    vi.mocked(fetch).mockImplementation(async input => {
      if (String(input).endsWith('/v1/advent/entry')) throw new TypeError('network failure')
      return new Response('', { status: 404 })
    })
    await renderAt('/agenda')
    await fixture.whenStable()
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).not.toContain('Avent')
    expect(fixture.debugElement.query(By.directive(MemberNav))?.componentInstance.adventVisible()).toBe(false)
    expect(router.url).toBe('/agenda')
  })

  it('shows member nav on shell routes', async () => {
    await renderAt('/agenda')
    expect(fixture.nativeElement.querySelector('app-member-nav')).not.toBeNull()
  })

  it('shows member nav on event detail inside shell', async () => {
    await renderAt('/saison/ligue-2026/event/ev-1')
    expect(fixture.nativeElement.querySelector('app-member-nav')).not.toBeNull()
  })

  it('shows member nav on compte', async () => {
    await renderAt('/compte')
    expect(fixture.nativeElement.querySelector('app-member-nav')).not.toBeNull()
  })

  it('shows the mobile shell account trigger on agenda and compte', async () => {
    await renderAt('/agenda')
    const shellTrigger = fixture.nativeElement.querySelector(
      '.member-shell__account-trigger app-member-account-menu-trigger',
    )
    expect(shellTrigger).not.toBeNull()

    await renderAt('/compte')
    expect(
      fixture.nativeElement.querySelector('.member-account-menu-trigger--shell-icon'),
    ).not.toBeNull()
  })

  it('shows a single shell mobile account trigger on agenda', async () => {
    await renderAt('/agenda')
    const shellTriggers = fixture.nativeElement.querySelectorAll(
      '.member-account-menu-trigger--shell-icon',
    )
    expect(shellTriggers.length).toBe(1)
  })

  it('shows shell mobile account trigger on event detail', async () => {
    await renderAt('/saison/ligue-2026/event/ev-1')
    expect(
      fixture.nativeElement.querySelector('.member-shell__account-trigger'),
    ).not.toBeNull()
  })

  it('shows member nav on season admin', async () => {
    await renderAt('/saison/ligue-2026/admin/membres')
    expect(fixture.nativeElement.querySelector('app-member-nav')).not.toBeNull()
  })

  it('loads inbox badge on init for non-accueil routes', async () => {
    await renderAt('/agenda')
    expect(inboxFetchCount).toBe(1)
  })

  it('does not refresh inbox badge from shell on accueil init', async () => {
    const badge = TestBed.inject(MemberInboxBadgeService)
    const refreshSpy = vi.spyOn(badge, 'refresh')
    await renderAt('/accueil')
    expect(refreshSpy).not.toHaveBeenCalled()
    expect(inboxFetchCount).toBe(0)
  })

  it('uses inbox cache when shell remounts within TTL', async () => {
    await renderAt('/agenda')
    expect(inboxFetchCount).toBe(1)
    fixture.destroy()

    fixture = TestBed.createComponent(MemberShell)
    await renderAt('/compte')
    expect(inboxFetchCount).toBe(1)
  })

  it('persists last member entry path on shell NavigationEnd', async () => {
    fixture.detectChanges()
    await router.navigateByUrl('/agenda')
    fixture.detectChanges()
    await fixture.whenStable()

    expect(getLastMemberEntryPath()).toBe('/agenda')
  })

  it('does not persist another member stats path', async () => {
    await renderAt('/membre/bob')

    expect(getLastMemberEntryPath()).toBeNull()
  })

  it('does not persist season workspace on NavigationEnd (SeasonHome owns AC2)', async () => {
    fixture.detectChanges()
    await router.navigateByUrl('/saison/ligue-2026')
    fixture.detectChanges()
    await fixture.whenStable()

    expect(getLastMemberEntryPath()).toBeNull()
  })

  it('does not persist event detail path', async () => {
    fixture.detectChanges()
    await router.navigateByUrl('/saison/ligue-2026/event/ev-1')
    fixture.detectChanges()
    await fixture.whenStable()

    expect(getLastMemberEntryPath()).toBeNull()
  })

  it('persists own member stats path', async () => {
    fixture.detectChanges()
    await router.navigateByUrl('/membre/alice')
    fixture.detectChanges()
    await fixture.whenStable()

    expect(getLastMemberEntryPath()).toBe('/membre/alice')
  })
})
