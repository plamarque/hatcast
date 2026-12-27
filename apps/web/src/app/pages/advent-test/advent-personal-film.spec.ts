import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { provideRouter, Router } from '@angular/router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthApiService, type UserSummary } from '../../core/auth/auth-api.service'
import { AdventTest } from './advent-test'

describe('Film personnel de l’Avent', () => {
  const member = { id: 'membre', slug: 'membre', email: null, displayName: 'Alex' }
  const identity = signal<UserSummary | null>(member)
  const share = vi.fn()
  const revoke = vi.fn()
  const createUrl = vi.fn(() => 'blob:film')
  const mp4 = new Blob(['contenu'], { type: 'video/mp4' })
  const metadata = vi.fn()
  const video = vi.fn()
  const discovery = vi.fn()
  const session = vi.fn()

  beforeEach(async () => {
    identity.set(member)
    session.mockImplementation(() => Response.json({ sessionId: 'session' }))
    metadata.mockImplementation(() => Response.json({ day: 7, name: 'Alex', bonus: true }))
    video.mockImplementation(() => {
      const response = new Response(null, { headers: { 'Content-Type': 'video/mp4' } })
      vi.spyOn(response, 'blob').mockResolvedValue(mp4)
      return response
    })
    discovery.mockImplementation(() => Response.json({ discovered: true }))
    vi.spyOn(window, 'fetch').mockImplementation(async input => {
      switch (String(input)) {
        case '/v1/advent/session': return session()
        case '/v1/advent/entry/dismiss': return new Response(null, { status: 500 })
        case '/v1/advent/clock': return Response.json({ date: '2026-12-29' })
        case '/v1/advent/discovery': return discovery()
        case '/v1/advent/results/latest-unseen': return Response.json({ result: null })
        case '/v1/advent/ranking': return Response.json({ ranking: { entries: [], score: 0, rank: null } })
        case '/v1/advent/calendar': return Response.json({ days: [
          { day: 7, state: 'past-unplayed', bonusState: 'available', bonusPortraitName: 'Alex' },
        ] })
        case '/v1/advent/personal-film': return metadata()
        case '/v1/advent/personal-film/video': return video()
        default: throw new Error('Requête imprévue')
      }
    })
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    vi.stubGlobal('URL', class extends URL {
      static override createObjectURL = createUrl
      static override revokeObjectURL = revoke
    })
    Object.assign(navigator, { canShare: () => true, share })
    await TestBed.configureTestingModule({
      imports: [AdventTest],
      providers: [provideRouter([]), { provide: AuthApiService, useValue: { sessionUser: identity } }],
    }).compileComponents()
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/avent?film=perso')
  })

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'share')
    Reflect.deleteProperty(navigator, 'canShare')
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.resetAllMocks()
  })

  async function enter() {
    const fixture = TestBed.createComponent(AdventTest)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    return fixture
  }

  it.each([true, false])('sélectionne le cadeau autorisé et attend la fermeture pour le lire (bonus %s)', async bonus => {
    metadata.mockImplementationOnce(() => Response.json({ day: 7, name: 'Alex', bonus }))
    const fixture = await enter()
    const page = fixture.componentInstance
    await vi.waitFor(() => expect(page.personalFilm()?.name).toBe('Alex'))
    fixture.detectChanges()
    expect(page.selectedDay()).toBe(7)
    expect(page.selectedBonus()).toBe(bonus)
    const open = vi.spyOn(page, bonus ? 'openCalendarBonus' : 'openCalendarDay').mockResolvedValue(undefined)
    for (const suffix of ['', '/video']) {
      expect(window.fetch).toHaveBeenCalledWith('/v1/advent/personal-film' + suffix, expect.objectContaining({
        cache: 'no-store', credentials: 'include',
        headers: { 'X-Advent-Test-Session': 'session', 'X-Advent-User': 'membre' },
      }))
    }
    fixture.nativeElement.querySelector('app-advent-personal-film header button').click()
    fixture.detectChanges()
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ day: 7 }))
    expect(page.viewingFilm()).toBe(false)
    expect(revoke).toHaveBeenCalledWith('blob:film')
  })

  it('respecte la première découverte et le blocage de la lecture automatique puis partage le MP4', async () => {
    discovery.mockImplementationOnce(() => Response.json({ discovered: false, attemptId: 'découverte' }))
      .mockImplementationOnce(() => Response.json({ days: [] }))
    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(new DOMException('', 'NotAllowedError'))
    const fixture = await enter()
    await vi.waitFor(() => expect(fixture.componentInstance.welcome()).toBe(true))
    expect(metadata).not.toHaveBeenCalled()
    await fixture.componentInstance.discoverCalendar()
    fixture.detectChanges()
    const root: HTMLElement = fixture.nativeElement
    await vi.waitFor(() => {
      fixture.detectChanges()
      expect(root.querySelector('footer')?.textContent).toContain('Lire la vidéo')
    })
    root.querySelector<HTMLButtonElement>('footer button')!.click()
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2)
    expect(root.querySelector('footer')?.textContent).not.toContain('Partager')
    root.querySelector('video')!.dispatchEvent(new Event('ended'))
    fixture.detectChanges()
    expect(root.querySelector('footer a')?.getAttribute('download')).toBe('mon-lutin.mp4')
    root.querySelector<HTMLButtonElement>('footer [mat-flat-button]')!.click()
    expect(share).toHaveBeenCalledWith({ files: [expect.objectContaining({ name: 'mon-lutin.mp4', type: 'video/mp4', size: mp4.size })] })
  })

  it('revient au calendrier sans lire de vidéo en cas de réponse vide', async () => {
    metadata.mockImplementationOnce(() => new Response(null, { status: 204 }))
    const fixture = await enter()
    await vi.waitFor(() => expect(fixture.componentInstance.calendarActionMessage()).toContain('pas disponible'))
    expect(fixture.componentInstance.calendarOpen()).toBe(true)
    expect(video).not.toHaveBeenCalled()
  })

  it.each(['métadonnées', 'vidéo'])('récupère une nouvelle session et le film après un conflit de %s', async target => {
    const request = target === 'vidéo' ? video : metadata
    request.mockImplementationOnce(() => new Response(null, { status: 409 }))
    const fixture = await enter()
    await vi.waitFor(() => {
      fixture.detectChanges()
      expect(fixture.componentInstance.sessionChanged()).toBe(true)
    })
    expect(fixture.componentInstance.viewingFilm()).toBe(false)
    session.mockImplementation(() => Response.json({ sessionId: 'nouvelle' }))
    fixture.nativeElement.querySelector('.advent__film-entry').click()
    await vi.waitFor(() => {
      fixture.detectChanges()
      expect(createUrl).toHaveBeenCalledOnce()
    })
    expect(window.fetch).toHaveBeenCalledWith('/v1/advent/personal-film/video', expect.objectContaining({
      headers: { 'X-Advent-Test-Session': 'nouvelle', 'X-Advent-User': 'membre' },
    }))
  })

  it('rend le retour sans enregistrement accessible après un échec de fermeture du film', async () => {
    const fixture = await enter()
    await vi.waitFor(() => expect(fixture.componentInstance.viewingFilm()).toBe(true))
    await fixture.componentInstance.closeExperience()
    fixture.detectChanges()
    const content = fixture.nativeElement.querySelector('.advent__content')
    expect(content.hidden).toBe(false)
    expect(content.textContent).toContain('Quitter sans enregistrer')
    expect(fixture.nativeElement.querySelector('video')).toBeNull()
  })

  it('réessaie la vidéo sans exposer de lien privé après un refus et propose le téléchargement sans partage natif', async () => {
    video.mockImplementationOnce(() => new Response(null, { status: 403 }))
    Reflect.deleteProperty(navigator, 'share')
    const fixture = await enter()
    const root: HTMLElement = fixture.nativeElement
    await vi.waitFor(() => {
      fixture.detectChanges()
      expect(root.querySelector('.screen [role="alert"]')?.textContent).toContain('Impossible')
    })
    expect(root.querySelector('video')?.hasAttribute('src')).toBe(false)
    root.querySelector<HTMLButtonElement>('.screen button')!.click()
    await vi.waitFor(() => expect(createUrl).toHaveBeenCalledOnce())
    root.querySelector('video')!.dispatchEvent(new Event('ended'))
    fixture.detectChanges()
    expect(root.querySelector('footer')?.textContent).not.toContain('Partager')
    expect(root.querySelector('footer a')?.getAttribute('href')).toBe('blob:film')
  })

  it('propose Mon film dans le calendrier sans notification et charge le MP4 au toucher', async () => {
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/avent')
    const fixture = await enter()
    await vi.waitFor(() => expect(fixture.componentInstance.rankingOpen()).toBe(true))
    await fixture.componentInstance.openCalendar()
    await vi.waitFor(() => expect(fixture.componentInstance.availableFilm()?.day).toBe(7))
    fixture.detectChanges()
    const access = fixture.nativeElement.querySelector('.advent__film-entry')
    expect(access.textContent).toContain('Mon film')
    expect(video).not.toHaveBeenCalled()
    access.click()
    fixture.detectChanges()
    expect(fixture.componentInstance.selectedDay()).toBe(7)
    expect(video).toHaveBeenCalledOnce()
  })

  it('ignore le chargement tardif d’un compte déconnecté', async () => {
    let respond!: (response: Response) => void
    video.mockImplementationOnce(() => new Promise<Response>(resolve => { respond = resolve }))
    const fixture = await enter()
    await vi.waitFor(() => expect(video).toHaveBeenCalledOnce())
    identity.set(null)
    fixture.detectChanges()
    respond(new Response(mp4, { headers: { 'Content-Type': 'video/mp4' } }))
    await fixture.whenStable()
    expect(createUrl).not.toHaveBeenCalled()
    expect(fixture.nativeElement.querySelector('video')).toBeNull()
  })
})
