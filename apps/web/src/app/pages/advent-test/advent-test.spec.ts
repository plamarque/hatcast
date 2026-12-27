import { ComponentFixture, TestBed } from '@angular/core/testing'
import { NavigationEnd, provideRouter, Router } from '@angular/router'
import { Subject } from 'rxjs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AdventTest } from './advent-test'
import { AuthApiService, UserSummary } from '../../core/auth/auth-api.service'
import { WritableSignal } from '@angular/core'
import { PushNotificationsService } from '../../core/push/push-notifications.service'
import { ProductAnalyticsService } from '../../core/analytics/product-analytics.service'

describe('AdventTest', () => {
  let fixture: ComponentFixture<AdventTest>
  beforeEach(async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async input => {
      if (String(input).endsWith('/discovery')) return new Response(JSON.stringify({ discovered: true }))
      if (String(input).endsWith('/christmas-matching')) return new Response(JSON.stringify({ status: 'summary' }))
      if (String(input).endsWith('/session')) return new Response(JSON.stringify({ sessionId: 'test-session', testControls: true }), { status: 200 })
      if (String(input).endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-01' }))
      if (String(input).endsWith('/results/latest-unseen')) return new Response(JSON.stringify({ result: null }))
      if (String(input).endsWith('/ranking')) return new Response(JSON.stringify({ priorityResult: null, ranking: { score: 0, rank: null, entries: [] } }))
      if (String(input).endsWith('/result')) return new Response('', { status: 404 })
      if (String(input).includes('/answer')) return new Response(JSON.stringify({ status: 'available', generation: 'test-generation' }), { status: 200 })
      const day = Number(String(input).split('/').pop())
      return new Response(JSON.stringify({ day, name: day === 12 ? 'Camille' : 'Lutin', portrait: 'data:image/png;base64,aGVsbG8=', statements: ['un', 'deux', 'trois'] }), { status: 200 })
    })
    await TestBed.configureTestingModule({ imports: [AdventTest], providers: [provideRouter([])] }).compileComponents()
    fixture = TestBed.createComponent(AdventTest)
    fixture.detectChanges()
    await fixture.whenStable()
    await new Promise(resolve => setTimeout(resolve, 0))
    fixture.componentInstance.testMode.set(true) // Existing operator scenarios opt in explicitly.
    fixture.detectChanges()
  })
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })
  async function openTestMenu(): Promise<void> {
    fixture.detectChanges()
    ;(fixture.nativeElement.querySelector('[aria-label="Actions du mode test"]') as HTMLButtonElement).click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  it('consumes marked arrivals once per navigation, allowing a later new arrival', async () => {
    const c = fixture.componentInstance
    const capture = vi.spyOn(TestBed.inject(ProductAnalyticsService), 'captureAdventReminderArrival')
    const router = TestBed.inject(Router)
    vi.spyOn(router, 'url', 'get').mockReturnValue('/avent?jour=1&source=advent_reminder')
    c.testMode.set(false)
    window.history.replaceState({}, '', '/avent?jour=1&source=advent_reminder')
    await c.start()
    await c.start()
    expect(capture).toHaveBeenCalledTimes(1)
    expect(capture).toHaveBeenCalledWith(1)
    window.history.replaceState({}, '', '/avent?jour=1&source=advent_reminder')
    await c.start()
    expect(capture).toHaveBeenCalledTimes(2)
    window.history.replaceState({}, '', '/')
  })

  it('shows the portrait bonus only after the server confirms the adoption', async () => {
    const component = fixture.componentInstance
    await component.openDoor()
    const quiz = { ...component.quiz()!, ownElf: true, genericElf: false, bonus: true }
    component.quiz.set(quiz)
    fixture.detectChanges()

    const offer = fixture.nativeElement.querySelector('button.advent__own-portrait') as HTMLButtonElement
    offer.click()
    fixture.detectChanges()
    const dialog = document.querySelector('app-advent-elf-picker')!
    const click = (label: string) => {
      const button = Array.from(dialog.querySelectorAll('button')).find(item => item.textContent?.trim().includes(label))!
      button.click()
      fixture.detectChanges()
    }
    click('Utiliser comme portrait')
    click('Annuler')
    expect(dialog.querySelector('.advent-elf-picker__reward')).toBeNull()

    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ points: 10, simulated: true })))
    click('Utiliser comme portrait')
    click('Confirmer')
    await vi.waitFor(() => {
      TestBed.tick()
      expect(dialog.querySelector('.advent-elf-picker__reward')).not.toBeNull()
    })

    expect(window.fetch).toHaveBeenLastCalledWith('/v1/advent/doors/1/portrait?bonus=true', expect.objectContaining({ method: 'POST' }))
    const reward = dialog.querySelector('.advent-elf-picker__reward')!
    expect(reward.textContent).toContain('+10 points')
    expect(reward.textContent).toContain('Bonus Avent simulé')
    click('Continuer')
  })

  function awardsButton(): HTMLButtonElement | null {
    return fixture.nativeElement.querySelector('app-advent-awards-preview-trigger button')
  }

  function previewCalendar(): void {
    const page = fixture.componentInstance
    page.calendarOpen.set(true)
    page.welcome.set(false)
    page.testMode.set(false)
    page.productionPreview.set(true)
    fixture.detectChanges()
  }

  it('offers the awards only on the authorized calendar after priority reveals', () => {
    previewCalendar()
    expect(awardsButton()?.textContent).toContain('Voir le palmarès provisoire')
    const page = fixture.componentInstance
    page.productionPreview.set(false)
    fixture.detectChanges()
    expect(awardsButton()).toBeNull()
    page.productionPreview.set(true)
    page.result.set({ answerId: 'fixture', day: 1, totalPoints: 1 } as NonNullable<ReturnType<typeof page.result>>)
    fixture.detectChanges()
    expect(awardsButton()).toBeNull()
  })

  it('retries the private binary read, isolates its document and restores calendar focus on close', async () => {
    previewCalendar()
    const create = vi.fn((_blob: Blob) => 'blob:fixture-awards')
    const revoke = vi.fn()
    vi.stubGlobal('URL', class extends URL { static override createObjectURL = create; static override revokeObjectURL = revoke })
    try {
      const trigger = awardsButton()!
      vi.mocked(window.fetch).mockResolvedValueOnce(new Response('', { status: 503 }))
      trigger.focus()
      trigger.click()
      await vi.waitFor(() => {
        TestBed.tick()
        expect(document.querySelector('app-advent-awards-preview [role=alert]')).toBeTruthy()
      })
      expect(window.fetch).toHaveBeenLastCalledWith('/v1/advent/awards-preview', expect.objectContaining({
        credentials: 'include', cache: 'no-store', headers: expect.objectContaining({ 'X-Advent-Preview': 'true' }),
      }))
      vi.mocked(window.fetch).mockResolvedValueOnce(new Response('<p>Prix fictif</p>', { headers: { 'Content-Type': 'application/octet-stream' } }))
      const viewer = document.querySelector('app-advent-awards-preview')!
      ;(viewer.querySelector('[role=alert] + button') as HTMLButtonElement).click()
      await vi.waitFor(() => { TestBed.tick(); expect(viewer.querySelector('iframe')).toBeTruthy() })
      expect(viewer.querySelector('iframe')!.getAttribute('sandbox')).toBe('allow-scripts')
      expect(viewer.textContent).not.toContain('Prix fictif')
      expect(create).toHaveBeenCalledOnce()
      const doc = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(reader.error)
        reader.readAsText(create.mock.calls[0][0])
      })
      expect(doc).toMatch(/^<!doctype html>.*http-equiv="Content-Security-Policy"/)
      expect(doc).toContain("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'")
      expect(doc).toMatch(/"><p>Prix fictif<\/p>$/)
      ;(viewer.querySelector('header button') as HTMLButtonElement).click()
      await vi.waitFor(() => { TestBed.tick(); expect(document.querySelector('app-advent-awards-preview')).toBeNull() })
      expect(revoke).toHaveBeenCalledWith('blob:fixture-awards')
      expect(document.activeElement).toBe(trigger)
    } finally { vi.unstubAllGlobals() }
  })

  it('tears down an open ceremony when the preview parameter is removed on the same route', async () => {
    const router = TestBed.inject(Router)
    const url = vi.spyOn(router, 'url', 'get').mockReturnValue('/avent?preview=1')
    const previousFetch = vi.mocked(window.fetch).getMockImplementation()!
    vi.mocked(window.fetch).mockImplementation(async (input, init) => {
      if (String(input).endsWith('/session')) return Response.json({ sessionId: 'fixture', productionPreview: true })
      if (String(input).endsWith('/calendar')) return Response.json({ days: [], priorityResult: null })
      if (String(input).endsWith('/awards-preview')) return new Response('<h1>Prix fictif</h1>', { headers: { 'Content-Type': 'application/octet-stream' } })
      return previousFetch(input, init)
    })
    const revoke = vi.fn()
    vi.stubGlobal('URL', class extends URL {
      static override createObjectURL = () => 'blob:depart-apercu'
      static override revokeObjectURL = revoke
    })
    try {
      ;(router.events as Subject<unknown>).next(new NavigationEnd(1, router.url, router.url))
      await vi.waitFor(() => { TestBed.tick(); expect(awardsButton()).toBeTruthy() })
      awardsButton()!.click()
      await vi.waitFor(() => { TestBed.tick(); expect(document.querySelector('app-advent-awards-preview iframe')).toBeTruthy() })
      url.mockReturnValue('/avent')
      ;(router.events as Subject<unknown>).next(new NavigationEnd(2, router.url, router.url))
      await vi.waitFor(() => {
        TestBed.tick()
        expect(fixture.componentInstance.productionPreview()).toBe(false)
        expect(document.querySelector('app-advent-awards-preview')).toBeNull()
        expect(awardsButton()).toBeNull()
      })
      expect(revoke).toHaveBeenCalledWith('blob:depart-apercu')
    } finally { vi.unstubAllGlobals() }
  })

  it.each(['route', 'account'])('discards a stale preview startup after a %s change during the editor read', async change => {
    const page = fixture.componentInstance
    const router = TestBed.inject(Router)
    const url = vi.spyOn(router, 'url', 'get').mockReturnValue('/avent?preview=1')
    const auth = TestBed.inject(AuthApiService) as unknown as { sessionUserSignal: WritableSignal<UserSummary | null> }
    const originalFetch = vi.mocked(window.fetch).getMockImplementation()!
    let rejectEditor!: (reason: Error) => void
    let preview = true
    vi.mocked(window.fetch).mockImplementation(async (input, init) => {
      if (String(input).endsWith('/session')) return Response.json({
        sessionId: preview ? 'old' : 'current', productionPreview: preview, quizEditing: preview, testControls: false,
      })
      if (String(input).endsWith('/editor/days')) return new Promise<Response>((_, reject) => { rejectEditor = reject })
      return originalFetch(input, init)
    })
    const pending = page.start()
    await vi.waitFor(() => expect(rejectEditor).toBeDefined())
    preview = false
    if (change === 'account') {
      auth.sessionUserSignal.set({ id: 'ordinary', slug: 'ordinary', email: null, displayName: 'Membre' })
      fixture.detectChanges()
      await vi.waitFor(() => expect(page.loading()).toBe(false))
    } else {
      url.mockReturnValue('/avent')
      await page.start()
    }
    const calls = vi.mocked(window.fetch).mock.calls.length
    rejectEditor(new Error('Interrupted'))
    await pending
    expect(window.fetch).toHaveBeenCalledTimes(calls)
    expect(page.productionPreview()).toBe(false)
    expect(page.quizEditing()).toBe(false)
    expect(awardsButton()).toBeNull()
  })

  it('returns to the calendar for a newly available priority result before displaying awards', async () => {
    previewCalendar()
    const result = { day: 1, answerId: 'priority', seen: false, correct: true, selectedChoice: 0, falseChoice: 0,
      responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11 }
    const previousFetch = vi.mocked(window.fetch).getMockImplementation()!
    vi.mocked(window.fetch).mockImplementation(async (input, init) => {
      if (String(input).endsWith('/awards-preview')) return new Response(null, { status: 412 })
      if (String(input).endsWith('/calendar')) return Response.json({ days: null, priorityResult: result })
      if (String(input).endsWith('/result')) return Response.json(result)
      if (String(input).endsWith('/answer')) return Response.json({ status: 'recorded' })
      return previousFetch(input, init)
    })
    awardsButton()!.click()
    await vi.waitFor(() => {
      TestBed.tick()
      expect(fixture.componentInstance.result()?.answerId).toBe('priority')
      expect(document.querySelector('app-advent-awards-preview')).toBeNull()
      expect(awardsButton()).toBeNull()
    })
  })

  it('discards an interrupted preview read across calendar visits', async () => {
    previewCalendar()
    let finish!: (response: Response) => void
    vi.mocked(window.fetch).mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    awardsButton()!.click()
    TestBed.tick()
    const signal = vi.mocked(window.fetch).mock.lastCall?.[1]?.signal
    fixture.componentInstance.calendarOpen.set(false)
    fixture.detectChanges()
    expect(signal?.aborted).toBe(true)
    previewCalendar()
    finish(new Response('<p>Ancien prix</p>', { headers: { 'Content-Type': 'application/octet-stream' } }))
    await fixture.whenStable()
    expect(document.querySelector('app-advent-awards-preview iframe')).toBeNull()
  })

  it.each([true, false])('opens the revealed portrait in read-only mode (correct=%s)', async correct => {
    const component = fixture.componentInstance
    await component.openDoor()
    const quiz = { ...component.quiz()!, ownElf: false, genericElf: false, portrait: '/fictional-portrait.png', giftIllustration: '/personal-gift.png' }
    const result = { answerId: 'daily', day: 1, selectedChoice: correct ? 0 : 1, falseChoice: 0, correct, responsePoints: correct ? 10 : 0, participationPoints: 1, bonusPoints: 0, totalPoints: correct ? 11 : 1, seen: true }
    component.historicalResult.set(true)
    component.resultContent.set(quiz)
    component.result.set(result)
    fixture.detectChanges()

    const offer = fixture.nativeElement.querySelector('button.advent__admire') as HTMLButtonElement
    const fetch = vi.mocked(window.fetch)
    fetch.mockClear()
    for (let visit = 0; visit < 2; visit++) {
      offer.click()
      fixture.detectChanges()
      const dialog = document.querySelector('app-advent-result-portrait')!
      expect(dialog.querySelector('img')?.getAttribute('src')).toBe(quiz.portrait)
      expect(dialog.querySelectorAll('button, a')).toHaveLength(1)
      const close = dialog.querySelector('button')!
      expect(close.textContent?.trim()).toBe('Fermer')
      close.click()
      await vi.waitFor(() => expect(document.querySelector('app-advent-result-portrait')).toBeNull())
      expect(component.result()).toBe(result)
    }
    expect(fetch).not.toHaveBeenCalled()

    for (const absent of [{ ...quiz, genericElf: true }, { ...quiz, portrait: '' }]) {
      component.resultContent.set(absent)
      fixture.detectChanges()
      expect(fixture.nativeElement.querySelector('button.advent__admire')).toBeNull()
    }
  })

  it('selects the bonus result before opening its portrait and keeps it selected on close', async () => {
    const component = fixture.componentInstance
    await component.openDoor()
    const quiz = { ...component.quiz()!, portrait: '/daily.png', genericElf: false }
    const daily = { answerId: 'daily', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: true, bonus: false }
    const bonus = { ...daily, answerId: 'bonus', bonus: true }
    const bonusQuiz = { ...quiz, name: 'Lutin bonus fictif', portrait: '/bonus.png', bonus: true }
    component.historicalResult.set(true)
    component.resultContent.set(quiz)
    component.result.set(daily)
    component.otherResult.set({ result: bonus, content: bonusQuiz, forAnswer: daily.answerId })
    fixture.detectChanges()
    const fetch = vi.mocked(window.fetch)
    fetch.mockResolvedValueOnce(Response.json(bonusQuiz))
      .mockResolvedValueOnce(Response.json({ status: 'recorded', replayToken: 'fictional' }))
      .mockResolvedValueOnce(Response.json(bonus))

    const tab = fixture.nativeElement.querySelector('#advent-result-tab-bonus') as HTMLButtonElement
    tab.click()
    await vi.waitFor(() => expect(component.result()?.answerId).toBe('bonus'))
    fixture.detectChanges()
    expect(document.querySelector('app-advent-result-portrait')).toBeNull()
    expect(tab.getAttribute('aria-selected')).toBe('true')
    fetch.mockClear()
    tab.click()
    fixture.detectChanges()
    const dialog = document.querySelector('app-advent-result-portrait')!
    expect(dialog.querySelector('img')?.getAttribute('src')).toBe('/bonus.png')
    dialog.querySelector('button')!.click()
    await vi.waitFor(() => expect(document.querySelector('app-advent-result-portrait')).toBeNull())
    expect(tab.getAttribute('aria-selected')).toBe('true')
    expect(component.result()?.answerId).toBe('bonus')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('shows the personal download on a released day without a bonus quiz affordance', () => {
    const component = fixture.componentInstance
    component.welcome.set(false)
    component.calendarOpen.set(true)
    component.calendarDays.set([{ day: 12, state: 'past-unplayed', bonusElfDownload: true }])
    fixture.detectChanges()

    const download = fixture.nativeElement.querySelector('[aria-label="Télécharger mon lutin du 12 décembre"]')
    expect(download?.getAttribute('href')).toBe('/v1/advent/doors/12/bonus-elf-download')
    expect(download?.getAttribute('download')).toBe('mon-lutin.png')
    expect(fixture.nativeElement.querySelector('[aria-label="Quiz bonus du 12 décembre"]')).toBeNull()
  })

  it.each([5, 0])('shows a gift worth %i points after the daily confirmation', async points => {
    const component = fixture.componentInstance
    await component.openDoor()
    component.choice.set(1)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'available' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        status: 'recorded', replayToken: 'token', bonusGift: { name: 'Vivi', points },
      })))
    await component.confirm()
    fixture.detectChanges()

    const offer = fixture.nativeElement.querySelector('.advent__bonus-offer')
    expect(offer.querySelector('h1')?.textContent).toBe('Cadeau surprise !')
    expect(offer.textContent).toContain('Le lutin de Vivi')
    expect(offer.textContent).toContain('bisou')
    expect(offer.textContent).toContain(points ? '5 points' : 'le cadeau ne rapporte plus de points')
    expect(offer.querySelector('.advent__bonus-gift')).toBeNull()

    offer.querySelector('button').click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.advent__bonus-offer')).toBeNull()
    expect(component.answerState()).toBe('recorded')
  })

  it('recovers the gift after an interrupted confirmation and includes it once in the result total', async () => {
    const component = fixture.componentInstance
    await component.openDoor()
    component.choice.set(1)
    const gift = { name: 'Vivi', points: 5 }
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'available' })))
      .mockRejectedValueOnce(new Error('lost confirmation'))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'token', bonusGift: gift })))
    await component.confirm()
    expect(component.bonusGift()).toEqual(gift)
    await component.continueAfterBonusGift()

    component.resultContent.set(component.quiz())
    component.historicalResult.set(true)
    component.result.set({ answerId: 'gift', day: 1, selectedChoice: 1, falseChoice: 1, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 16, seen: true, bonusGift: gift })
    fixture.detectChanges()

    const title = fixture.nativeElement.querySelector('.advent__result-title-band')
    expect(title.querySelector('.advent__result-points')?.textContent).toContain('+16 points gagnés')
    expect(title.textContent).toContain('dont 5 points du cadeau surprise')
  })

  it('does not count the recorded waiting scene as a quiz view', () => {
    const c = fixture.componentInstance
    const capture = vi.spyOn(TestBed.inject(ProductAnalyticsService), 'captureAdventScreen')
    c.testMode.set(false); c.testControls.set(false); c.productionPreview.set(false); c.welcome.set(false)
    c.calendarOpen.set(false); c.rankingOpen.set(false); c.history.set(null); c.result.set(null)
    c.selectedDay.set(3); c.answerState.set('recorded')
    c.quiz.set({ day: 3, name: 'Fictif', portrait: '/private', statements: ['secret'], genericElf: false })
    fixture.detectChanges()
    expect(capture).not.toHaveBeenCalledWith('quiz', 3)
    c.answerState.set('available')
    fixture.detectChanges()
    expect(capture).toHaveBeenCalledTimes(1)
    expect(capture).toHaveBeenCalledWith('quiz', 3)
    c.answerState.set('recorded')
    fixture.detectChanges()
    expect(capture).toHaveBeenCalledTimes(1)
  })

  it('measures bounded screen transitions once and excludes test mode', () => {
    const c = fixture.componentInstance
    const capture = vi.spyOn(TestBed.inject(ProductAnalyticsService), 'captureAdventScreen')
    c.testMode.set(false); c.testControls.set(false); c.productionPreview.set(false); c.welcome.set(false)
    c.calendarOpen.set(true); c.rankingOpen.set(false); c.history.set(null)
    fixture.detectChanges()
    expect(capture).toHaveBeenLastCalledWith('gifts', undefined)
    fixture.detectChanges()
    expect(capture).toHaveBeenCalledTimes(1)
    c.calendarOpen.set(false); c.rankingOpen.set(true)
    fixture.detectChanges()
    expect(capture).toHaveBeenLastCalledWith('ranking', undefined)
    c.rankingOpen.set(false); c.selectedDay.set(3); c.answerState.set('available')
    c.quiz.set({ day: 3, name: 'Fictif', portrait: '/private', statements: ['secret'], genericElf: false })
    fixture.detectChanges()
    expect(capture).toHaveBeenLastCalledWith('quiz', 3)
    c.quiz.set(null)
    c.result.set({ answerId: 'private', day: 3, selectedChoice: 0, falseChoice: 1, correct: false, responsePoints: 0, participationPoints: 1, bonusPoints: 0, totalPoints: 1, seen: true })
    fixture.detectChanges()
    expect(capture).toHaveBeenLastCalledWith('result', 3)
    c.testMode.set(true); c.result.set(null); c.calendarOpen.set(true)
    fixture.detectChanges()
    expect(capture).toHaveBeenCalledTimes(4)
  })

  it('offers the bonus after a recorded daily answer and loads its own quiz', async () => {
    const component = fixture.componentInstance
    component.welcome.set(false); component.calendarOpen.set(false); component.loading.set(false)
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url=String(input)
      if (url.includes('?bonus=true') && url.includes('/answer/reconcile')) return Response.json({status:'available',generation:'bonus-generation'})
      if (url.includes('?bonus=true') && url.includes('/answer')) return Response.json({status:'available'})
      if (url.includes('?bonus=true')) return Response.json({day:1,name:'Bonus fictif',portrait:'',statements:['A','B','C']})
      if (url.endsWith('/answer')) return Response.json({status:'recorded',replayToken:'daily',bonusAvailable:true})
      if (url.endsWith('/result')) return new Response('',{status:404})
      return Response.json({day:1,name:'Lutin',portrait:'',statements:['A','B','C']})
    })
    await component.selectDay(1)
    expect(component.bonusOffer()).toBe(true)
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Surprise !')
    await component.playBonus()
    expect(component.quiz()?.name).toBe('Bonus fictif')
    expect(component.answerState()).toBe('available')
    expect(vi.mocked(window.fetch).mock.calls.some(([url]) => String(url).includes('/doors/1?bonus=true'))).toBe(true)
  })
  it('shows the 24 December bonus before the Christmas summary', async () => {
    const component=fixture.componentInstance
    component.welcome.set(false);component.loading.set(false);component.testMode.set(false)
    const daily={answerId:'daily',day:24,selectedChoice:0,falseChoice:0,correct:true,responsePoints:10,participationPoints:1,bonusPoints:0,totalPoints:22,seen:true,bonusUnseen:true}
    const bonus={...daily,answerId:'bonus',bonus:true,bonusUnseen:false,seen:false}
    component.result.set(daily)
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url=String(input)
      if(url.endsWith('/clock'))return Response.json({date:'2026-12-25'})
      if(url.endsWith('/results/latest-unseen'))return Response.json({result:bonus})
      if(url.endsWith('/doors/24?bonus=true'))return Response.json({day:24,name:'Bonus fictif',portrait:'/elf',statements:['A','B','C']})
      if(url.endsWith('/answer?bonus=true'))return Response.json({status:'recorded'})
      if(url.endsWith('/result?bonus=true'))return Response.json(bonus)
      return Response.json({})
    })
    await component.continueAfterResult()
    expect(component.result()?.answerId).toBe('bonus')
    expect(component.resultContent()?.name).toBe('Bonus fictif')
    expect(component.christmasScore()).toBeNull()
  })
  it('waits for a successful displayed-result acknowledgment before continuing', async () => {
    const component=fixture.componentInstance
    component.loading.set(false);component.testMode.set(false)
    const result={answerId:'daily',day:1,selectedChoice:0,falseChoice:0,correct:true,responsePoints:10,participationPoints:1,bonusPoints:0,totalPoints:11,seen:false,bonusUnseen:true}
    component.result.set(result)
    const internals=component as unknown as { resultAckId:string; resultDisplayed:boolean; resultAcknowledged:boolean }
    internals.resultAckId='daily';internals.resultDisplayed=true;internals.resultAcknowledged=false
    const bonus={...result,answerId:'bonus',bonus:true,bonusUnseen:false}
    let finish!: (response:Response)=>void; let latestReads=0
    vi.mocked(fetch).mockImplementation(async input => {
      if(String(input).includes('/acknowledge'))return new Promise<Response>(resolve=>{finish=resolve})
      if(String(input).endsWith('/clock'))return Response.json({date:'2026-12-02'})
      if(String(input).endsWith('/results/latest-unseen')){latestReads++;return Response.json({result:bonus})}
      if(String(input).endsWith('/doors/1?bonus=true'))return Response.json({day:1,name:'Bonus',portrait:'/elf',statements:['A','B','C']})
      if(String(input).endsWith('/answer?bonus=true'))return Response.json({status:'recorded'})
      if(String(input).endsWith('/result?bonus=true'))return Response.json(bonus)
      return Response.json({})
    })
    const first=component.continueAfterResult()
    await vi.waitFor(()=>expect(finish).toBeDefined())
    expect(component.result()?.answerId).toBe('daily');expect(component.bonusOffer()).toBe(false);expect(latestReads).toBe(0)
    finish(new Response('',{status:503}));await first
    expect(component.result()?.answerId).toBe('daily');expect(component.error()).toBe(true)
    vi.mocked(fetch).mockImplementation(async input=>{const url=String(input);if(url.includes('/acknowledge'))return new Response('',{status:200});if(url.endsWith('/clock'))return Response.json({date:'2026-12-02'});if(url.endsWith('/results/latest-unseen')){latestReads++;return Response.json({result:bonus})}if(url.endsWith('/doors/1?bonus=true'))return Response.json({day:1,name:'Bonus',portrait:'/elf',statements:['A','B','C']});if(url.endsWith('/answer?bonus=true'))return Response.json({status:'recorded'});if(url.endsWith('/result?bonus=true'))return Response.json(bonus);return Response.json({})})
    await component.continueAfterResult()
    expect(latestReads).toBe(1);expect(component.result()?.answerId).toBe('bonus')
  })
  it('offers the bonus after an uncertain daily submission is reconciled', async () => {
    const component=fixture.componentInstance
    component.loading.set(false);component.answerState.set('uncertain');component.selectedBonus.set(false)
    vi.mocked(fetch).mockResolvedValue(Response.json({status:'recorded',replayToken:'daily',bonusAvailable:true}))
    await component.reconcile()
    expect(component.answerState()).toBe('recorded');expect(component.bonusOffer()).toBe(true)
  })
  it('describes a late bonus as play without points', () => {
    const component=fixture.componentInstance
    component.welcome.set(false);component.clockDate.set('2026-12-02');component.selectedDay.set(1);component.bonusOffer.set(true)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.advent__bonus-offer').textContent).toContain('sans points')
    expect(fixture.nativeElement.querySelector('.advent__bonus-offer').textContent).not.toContain('gagner des points')
  })
  it('explains why a daily replay is blocked while its bonus answer exists', async () => {
    const component=fixture.componentInstance
    component.loading.set(false);component.welcome.set(false);component.answerState.set('recorded')
    component.quiz.set({day:1,name:'Fictif',portrait:'',statements:['A','B','C'],genericElf:true})
    ;(component as unknown as {replayToken:string}).replayToken='daily-token'
    vi.mocked(fetch).mockResolvedValue(new Response('',{status:423}))
    await component.replay();fixture.detectChanges()
    expect(component.replayBlocked()).toBe(true);expect(component.sessionChanged()).toBe(false)
    expect(fixture.nativeElement.textContent).toContain('Efface d’abord ta réponse au quiz bonus')
  })
  it('retries a failed private day list without showing stale controls', async () => {
    vi.useFakeTimers()
    const component = fixture.componentInstance
    component.quizEditing.set(true); component.editableDays.set([7])
    const request = vi.mocked(window.fetch)
    request.mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(Response.json({ days: [23], refreshAfterMs: 60000 }))
    const editor = component as unknown as { loadEditableDays(): Promise<void> }
    await editor.loadEditableDays()
    expect(component.editableDays()).toEqual([])
    await vi.advanceTimersByTimeAsync(1000)
    expect(component.editableDays()).toEqual([23])
    fixture.destroy()
  })
  it('normalizes whitespace-only optional values before saving', async () => {
    const component = fixture.componentInstance
    component.editDraft.set({ day: 23, name: 'Fictif', version: '1', content: { statements: ['A', 'B', 'C'], stories: ['  ', ' récit ', null], falseChoice: 0, explanation: '  ' } })
    const request = vi.mocked(window.fetch)
    request.mockImplementationOnce(async (_input, options) => {
      const body = JSON.parse(String(options?.body))
      expect(body.content.stories).toEqual([null, ' récit ', null])
      expect(body.content.explanation).toBeNull()
      return Response.json({ ...component.editDraft(), content: body.content })
    })
    await component.saveEditor()
    expect(component.editMessage()).toContain('enregistrées')
  })

  it('refreshes editable days at the server boundary and clears the timer on destruction', async () => {
    vi.useFakeTimers()
    const component = fixture.componentInstance
    component.quizEditing.set(true)
    const request = vi.mocked(window.fetch)
    request.mockResolvedValueOnce(Response.json({ days: [23], refreshAfterMs: 10 }))
      .mockResolvedValueOnce(Response.json({ days: [], refreshAfterMs: 60000 }))
    const editor = component as unknown as { loadEditableDays(): Promise<void> }
    await editor.loadEditableDays()
    expect(component.editableDays()).toEqual([23])
    await vi.advanceTimersByTimeAsync(10)
    expect(component.editableDays()).toEqual([])
    const count = request.mock.calls.length
    fixture.destroy()
    await vi.advanceTimersByTimeAsync(60001)
    expect(request.mock.calls.length).toBe(count)
  })

  it('shows the edit icon on the quiz only for eligible days', () => {
    const component = fixture.componentInstance
    component.quizEditing.set(true); component.editableDays.set([23])
    component.welcome.set(false); component.calendarOpen.set(false); component.loading.set(false)
    component.quiz.set({ day: 23, name: 'Fictif', portrait: '', statements: ['A', 'B', 'C'], genericElf: true })
    component.answerState.set('available')
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[aria-label="Modifier le quiz du 23 décembre"]')).not.toBeNull()
    component.editableDays.set([]); fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[aria-label="Modifier le quiz du 23 décembre"]')).toBeNull()
  })
  it('returns to the updated quiz after saving and closes clean drafts without confirmation', async () => {
    const component = fixture.componentInstance
    const view = { day: 23, name: 'Fictif', version: '1', content: { statements: ['A', 'B', 'C'], stories: [null, null, null], falseChoice: 0, explanation: null } }
    component.quiz.set({ day: 23, name: 'Fictif', portrait: '', statements: ['A', 'B', 'C'], genericElf: true })
    component.editDraft.set(view)
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    component.closeEditor()
    expect(confirm).not.toHaveBeenCalled()
    component.editDraft.set(view); component.editField('statements', 0, 'Corrigé')
    const saved = { ...view, content: { ...view.content, statements: ['Corrigé', 'B', 'C'] } }
    vi.mocked(window.fetch).mockResolvedValueOnce(Response.json(saved))
    await component.saveEditor()
    expect(component.editDraft()).toBeNull()
    expect(component.editDirty()).toBe(false)
    expect(component.quiz()?.statements[0]).toBe('Corrigé')
    expect(component.editMessage()).toContain('enregistrées')
  })

  it('asks before leaving a modified draft', () => {
    const component = fixture.componentInstance
    component.editDraft.set({ day: 23, name: 'Fictif', version: '1', content: { statements: ['A', 'B', 'C'], stories: [null, null, null], falseChoice: 0, explanation: null } })
    component.editField('statements', 0, 'Brouillon')
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    expect(component.canLeaveEditor()).toBe(false)
    expect(component.editDraft()?.content.statements[0]).toBe('Brouillon')
  })

  it('keeps a private draft on conflict and expiry', async () => {
    const component = fixture.componentInstance
    component.quizEditing.set(true)
    const view = { day: 24, name: 'Fictif', version: '1', content: { statements: ['A', 'B', 'C'], stories: [null, 'Récit', null], falseChoice: 1, explanation: null } }
    vi.mocked(window.fetch).mockImplementation(async (_input, options) => options?.method === 'PUT' ? new Response('', { status: 409 }) : Response.json(view))
    await component.loadEditor(24)
    component.editField('statements', 0, 'Brouillon')
    await component.saveEditor()
    expect(component.editDraft()?.content.statements[0]).toBe('Brouillon')
    expect(component.editConflict()).toBe(true)
    expect(component.editMessage()).toContain('brouillon')
    component.editConflict.set(false)
    vi.mocked(window.fetch).mockResolvedValue(new Response('', { status: 410 }))
    await component.saveEditor()
    expect(component.editDraft()?.content.statements[0]).toBe('Brouillon')
    expect(component.editMessage()).toContain('commencé')
  })

  it.each(['', '0', '25', '06', '-1', '1.5', 'x', '6&jour=7'])('ignores invalid or repeated day parameter %s', value => {
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue(`/avent?jour=${value}`)
    const internal = fixture.componentInstance as unknown as { dayFromUrl(): number | null }
    expect(internal.dayFromUrl()).toBeNull()
  })

  it.each([1, 6, 24])('parses one strict day %i while retaining other parameters', day => {
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue(`/avent?preview=1&jour=${day}&source=notification`)
    const internal = fixture.componentInstance as unknown as { dayFromUrl(): number | null }
    expect(internal.dayFromUrl()).toBe(day)
  })

  it.each(['today', 'locked', 'missing', 'absent'] as const)('uses the authorized calendar for a requested %s day', async state => {
    const component = fixture.componentInstance
    ;(component as unknown as { requestedDay: number | null }).requestedDay = 6
    component.testMode.set(false)
    const requests: string[] = []
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input); requests.push(url)
      if (url.endsWith('/session')) return Response.json({ sessionId: 'fictional', testControls: false })
      if (url.endsWith('/clock')) return Response.json({ date: '2026-12-06' })
      if (url.endsWith('/discovery')) return Response.json({ discovered: true })
      if (url.endsWith('/latest-unseen')) return Response.json({ result: null })
      if (url.endsWith('/calendar')) return Response.json({ days: state === 'absent' ? [] : [{ day: 6, state }], priorityResult: null })
      if (url.endsWith('/answer')) return Response.json({ status: 'available' })
      return Response.json({ day: 6, name: 'Fictif', portrait: '', statements: ['A', 'B', 'C'] })
    })
    await component.start()
    expect(requests.some(url => url.endsWith('/calendar'))).toBe(true)
    expect(requests.some(url => url.endsWith('/doors/6'))).toBe(state === 'today')
    if (state === 'today') expect(component.preview()?.day).toBe(6)
    if (state !== 'today') {
      expect(component.calendarOpen()).toBe(true)
      expect(component.calendarActionMessage()).toContain('pas disponible')
    }
  })

  it('reopens the requested day after first discovery', async () => {
    const component = fixture.componentInstance
    ;(component as unknown as { requestedDay: number | null }).requestedDay = 6
    vi.mocked(window.fetch).mockImplementation(async (input, options) => {
      const url = String(input)
      if (url.endsWith('/session')) return Response.json({ sessionId: 'fictional', testControls: false })
      if (url.endsWith('/clock')) return Response.json({ date: '2026-12-06' })
      if (url.endsWith('/discovery')) return Response.json(options?.method === 'POST' ? { days: [{ day: 6, state: 'today' }] } : { discovered: false, attemptId: 'fictional' })
      if (url.endsWith('/calendar')) return Response.json({ days: [{ day: 6, state: 'today' }], priorityResult: null })
      if (url.endsWith('/answer')) return Response.json({ status: 'available' })
      return Response.json({ day: 6, name: 'Fictif', portrait: '', statements: ['A', 'B', 'C'] })
    })
    await component.start(); expect(component.welcome()).toBe(true)
    await component.discoverCalendar(); expect(component.preview()?.day).toBe(6)
  })

  it.each(['past-unplayed', 'played'] as const)('uses calendar history for a %s day', async state => {
    const component = fixture.componentInstance
    ;(component as unknown as { requestedDay: number | null }).requestedDay = 6
    const calls: string[] = []
    const quiz = { day: 6, name: 'Fictif', portrait: '', statements: ['A', 'B', 'C'] }
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input); calls.push(url)
      if (url.endsWith('/session')) return Response.json({ sessionId: 'fictional', testControls: false })
      if (url.endsWith('/clock')) return Response.json({ date: '2026-12-07' })
      if (url.endsWith('/discovery')) return Response.json({ discovered: true })
      if (url.endsWith('/latest-unseen')) return Response.json({ result: null })
      if (url.endsWith('/calendar')) return Response.json({ days: [{ day: 6, state }], priorityResult: null })
      if (url.endsWith('/history')) return Response.json({ quiz, result: null, priorityResult: null })
      if (url.endsWith('/answer')) return Response.json({ status: 'available' })
      return Response.json(quiz)
    })
    await component.start()
    expect(calls.some(url => url.endsWith('/doors/6/history'))).toBe(true)
    expect(component.preview()?.day).toBe(6)
  })

  it('opens an already played past day as its historical result without reopening it later', async () => {
    const component = fixture.componentInstance
    const internal = component as unknown as { requestedDay: number | null; showResult(result: unknown, historical?: boolean): Promise<void> }
    internal.requestedDay = 6
    const result = { answerId: 'fictional', day: 6 }
    const show = vi.spyOn(internal, 'showResult').mockImplementation(async (value, historical) => { component.historicalResult.set(!!historical); component.result.set(value as never); component.loading.set(false) })
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/session')) return Response.json({ sessionId: 'fictional', testControls: false })
      if (url.endsWith('/clock')) return Response.json({ date: '2026-12-07' })
      if (url.endsWith('/discovery')) return Response.json({ discovered: true })
      if (url.endsWith('/latest-unseen')) return Response.json({ result: null })
      if (url.endsWith('/calendar')) return Response.json({ days: [{ day: 6, state: 'played' }], priorityResult: null })
      if (url.endsWith('/history')) return Response.json({ quiz: { day: 6 }, result, priorityResult: null })
      return Response.json({ status: 'available' })
    })
    await component.start()
    expect(show).toHaveBeenCalledWith(result, true, undefined, true, true)
    expect(internal.requestedDay).toBeNull()
  })

  it('keeps the requested day pending across successive priority results', async () => {
    const component = fixture.componentInstance
    const internal = component as unknown as { requestedDay: number | null; showResult(result: unknown): Promise<void> }
    internal.requestedDay = 6
    const results = [{ answerId: 'a', day: 1 }, { answerId: 'b', day: 2 }]
    let calendarReads = 0
    vi.spyOn(internal, 'showResult').mockImplementation(async result => { component.result.set(result as never); component.loading.set(false) })
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/session')) return Response.json({ sessionId: 'fictional', testControls: false })
      if (url.endsWith('/clock')) return Response.json({ date: '2026-12-06' })
      if (url.endsWith('/discovery')) return Response.json({ discovered: true })
      if (url.endsWith('/latest-unseen')) return Response.json({ result: results[0] })
      if (url.endsWith('/calendar')) return Response.json(++calendarReads === 1 ? { priorityResult: results[1], days: null } : { priorityResult: null, days: [{ day: 6, state: 'today' }] })
      if (url.endsWith('/answer')) return Response.json({ status: 'available' })
      return Response.json({ day: 6, name: 'Fictif', portrait: '', statements: ['A', 'B', 'C'] })
    })
    await component.start(); expect(component.result()?.answerId).toBe('a')
    await component.continueAfterResult(); expect(component.result()?.answerId).toBe('b')
    await component.continueAfterResult(); expect(component.preview()?.day).toBe(6)
  })

  it('does not use preview authority when the server denies preview', async () => {
    const component = fixture.componentInstance
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/avent?preview=1&jour=6')
    ;(component as unknown as { requestedDay: number | null }).requestedDay = 6
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/session')) return Response.json({ sessionId: 'fictional', testControls: false, productionPreview: false })
      if (url.endsWith('/clock')) return new Response('', { status: 404 })
      throw new Error('Protected data should not be requested')
    })
    await component.start()
    expect(component.productionPreview()).toBe(false)
    expect(component.unavailable()).toBe(true)
    expect(vi.mocked(window.fetch).mock.calls.some(([url]) => String(url).includes('/calendar'))).toBe(false)
  })

  it('discards a stale calendar when the account changes', async () => {
    const component = fixture.componentInstance
    const auth = TestBed.inject(AuthApiService) as unknown as { sessionUserSignal: WritableSignal<UserSummary | null> }
    auth.sessionUserSignal.set({ id: 'first', slug: 'first', email: null, displayName: 'Premier' }); fixture.detectChanges(); await fixture.whenStable()
    ;(component as unknown as { requestedDay: number | null }).requestedDay = 6
    component.loading.set(false); component.result.set(null)
    let resolve!: (response: Response) => void
    vi.mocked(window.fetch).mockImplementationOnce(() => new Promise<Response>(r => { resolve = r }))
    const pending = component.openCalendar()
    auth.sessionUserSignal.set(null); fixture.detectChanges()
    resolve(Response.json({ days: [{ day: 6, state: 'today' }], priorityResult: null }))
    await pending
    expect(component.preview()).toBeNull()
    expect(component.calendarDays()).toEqual([])
  })

  it('rechecks the link for a second account and discards the first account calendar', async () => {
    const component = fixture.componentInstance
    const auth = TestBed.inject(AuthApiService) as unknown as { sessionUserSignal: WritableSignal<UserSummary | null> }
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/avent?jour=6')
    let second = false
    let resolveFirst!: (response: Response) => void
    let firstCalendarStarted!: () => void
    const firstCalendar = new Promise<void>(resolve => { firstCalendarStarted = resolve })
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/session')) return Response.json({ sessionId: second ? 'second' : 'first', testControls: false })
      if (url.endsWith('/clock')) return Response.json({ date: '2026-12-06' })
      if (url.endsWith('/discovery')) return Response.json({ discovered: true })
      if (url.endsWith('/latest-unseen')) return Response.json({ result: null })
      if (url.endsWith('/calendar')) {
        if (!second) { firstCalendarStarted(); return new Promise<Response>(resolve => { resolveFirst = resolve }) }
        return Response.json({ days: [{ day: 6, state: 'locked' }], priorityResult: null })
      }
      if (url.endsWith('/answer')) return Response.json({ status: 'available' })
      return Response.json({ day: 6, name: 'Premier compte', portrait: '', statements: ['A', 'B', 'C'] })
    })
    auth.sessionUserSignal.set({ id: 'first', slug: 'first', email: null, displayName: 'Premier' }); fixture.detectChanges()
    await firstCalendar
    second = true
    auth.sessionUserSignal.set({ id: 'second', slug: 'second', email: null, displayName: 'Second' }); fixture.detectChanges()
    await vi.waitFor(() => expect(component.calendarDays()[0]?.state).toBe('locked'))
    resolveFirst(Response.json({ days: [{ day: 6, state: 'today' }], priorityResult: null }))
    await vi.waitFor(() => expect(component.calendarOpen()).toBe(true))
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(component.calendarDays()[0]?.state).toBe('locked')
    expect(component.calendarOpen()).toBe(true)
    expect(component.preview()).toBeNull()
    expect(vi.mocked(window.fetch).mock.calls.some(([url]) => String(url).endsWith('/doors/6'))).toBe(false)
  })

  it('rechecks prerequisites and opens a new day when the active URL changes', async () => {
    const component = fixture.componentInstance
    const router = TestBed.inject(Router)
    vi.spyOn(router, 'url', 'get').mockReturnValue('/avent?jour=6')
    const calls: string[] = []
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input); calls.push(url)
      if (url.endsWith('/session')) return Response.json({ sessionId: 'fictional', testControls: false })
      if (url.endsWith('/clock')) return Response.json({ date: '2026-12-06' })
      if (url.endsWith('/discovery')) return Response.json({ discovered: true })
      if (url.endsWith('/latest-unseen')) return Response.json({ result: null })
      if (url.endsWith('/calendar')) return Response.json({ days: [{ day: 6, state: 'today' }], priorityResult: null })
      if (url.endsWith('/answer')) return Response.json({ status: 'available' })
      return Response.json({ day: 6, name: 'Fictif', portrait: '', statements: ['A', 'B', 'C'] })
    })
    ;(router.events as Subject<unknown>).next(new NavigationEnd(1, '/avent?jour=6', '/avent?jour=6'))
    await vi.waitFor(() => expect(component.preview()?.day).toBe(6))
    expect(calls.findIndex(url => url.endsWith('/discovery'))).toBeLessThan(calls.findIndex(url => url.endsWith('/calendar')))
    expect(calls.findIndex(url => url.endsWith('/calendar'))).toBeLessThan(calls.findIndex(url => url.endsWith('/doors/6')))
  })

  it.each(['history', 'quiz'] as const)('retains the requested day after a failed %s read and retries it', async failure => {
    const component = fixture.componentInstance
    const internal = component as unknown as { requestedDay: number | null }
    internal.requestedDay = 6
    let fail = true
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/session')) return Response.json({ sessionId: 'fictional', testControls: false })
      if (url.endsWith('/clock')) return Response.json({ date: '2026-12-07' })
      if (url.endsWith('/discovery')) return Response.json({ discovered: true })
      if (url.endsWith('/latest-unseen')) return Response.json({ result: null })
      if (url.endsWith('/calendar')) return Response.json({ days: [{ day: 6, state: failure === 'history' ? 'past-unplayed' : 'today' }], priorityResult: null })
      if (url.endsWith('/history')) return fail && failure === 'history' ? new Response('', { status: 500 }) : Response.json({ quiz: { day: 6 }, result: null, priorityResult: null })
      if (url.endsWith('/doors/6') && fail && failure === 'quiz') return new Response('', { status: 500 })
      if (url.endsWith('/answer')) return Response.json({ status: 'available' })
      return Response.json({ day: 6, name: 'Fictif', portrait: '', statements: ['A', 'B', 'C'] })
    })
    await component.start()
    expect(component.error()).toBe(true)
    expect(internal.requestedDay).toBe(6)
    fail = false
    await component.start()
    expect(component.preview()?.day).toBe(6)
    expect(internal.requestedDay).toBeNull()
  })

  it('resumes the requested day after a priority result returned by history', async () => {
    const component = fixture.componentInstance
    const internal = component as unknown as { requestedDay: number | null; showResult(result: unknown): Promise<void> }
    internal.requestedDay = 6
    const result = { answerId: 'priority', day: 5 }
    let historyReads = 0
    vi.spyOn(internal, 'showResult').mockImplementation(async value => { component.result.set(value as never); component.loading.set(false) })
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/session')) return Response.json({ sessionId: 'fictional', testControls: false })
      if (url.endsWith('/clock')) return Response.json({ date: '2026-12-07' })
      if (url.endsWith('/discovery')) return Response.json({ discovered: true })
      if (url.endsWith('/latest-unseen')) return Response.json({ result: null })
      if (url.endsWith('/calendar')) return Response.json({ days: [{ day: 6, state: 'past-unplayed' }], priorityResult: null })
      if (url.endsWith('/history')) return Response.json(++historyReads === 1 ? { priorityResult: result } : { quiz: { day: 6 }, result: null, priorityResult: null })
      if (url.endsWith('/answer')) return Response.json({ status: 'available' })
      return Response.json({ day: 6, name: 'Fictif', portrait: '', statements: ['A', 'B', 'C'] })
    })
    await component.start()
    expect(component.result()?.answerId).toBe('priority')
    expect(internal.requestedDay).toBe(6)
    await component.continueAfterResult()
    expect(component.preview()?.day).toBe(6)
    expect(internal.requestedDay).toBeNull()
    expect(historyReads).toBe(2)
  })

  it('confirms the ordinary date and signs out without recording a dismissal', async () => {
    const component = fixture.componentInstance
    const auth = TestBed.inject(AuthApiService) as unknown as { sessionUserSignal: WritableSignal<UserSummary | null> }
    auth.sessionUserSignal.set({ id: 'operator', slug: 'operator', email: null, displayName: 'Test' })
    fixture.detectChanges()
    component.testMode.set(true)
    const logout = vi.spyOn(TestBed.inject(AuthApiService), 'logout').mockResolvedValue(true)
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ date: '2026-12-02', eligible: true })))
      .mockResolvedValueOnce(new Response('', { status: 200 }))
    await component.prepareOpeningReplay()
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('2026-12-02')
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(document.activeElement?.textContent).toContain('Annuler')
    await component.confirmOpeningReplay()
    const calls = vi.mocked(window.fetch).mock.calls.slice(-2)
    expect(calls[1][0]).toBe('/v1/advent/entry/replay')
    expect(JSON.parse(String(calls[1][1]?.body))).toEqual({ date: '2026-12-02' })
    expect(logout).toHaveBeenCalledOnce()
    expect(navigate).toHaveBeenCalledWith('/connexion')
    expect(calls.some(call => String(call[0]).endsWith('/entry/dismiss'))).toBe(false)
  })

  it('does not sign out when replay is unavailable or mutation fails', async () => {
    const component = fixture.componentInstance
    const auth = TestBed.inject(AuthApiService) as unknown as { sessionUserSignal: WritableSignal<UserSummary | null> }
    auth.sessionUserSignal.set({ id: 'operator', slug: 'operator', email: null, displayName: 'Test' })
    fixture.detectChanges(); component.testMode.set(true)
    const logout = vi.spyOn(TestBed.inject(AuthApiService), 'logout').mockResolvedValue(true)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ date: '2026-11-01', eligible: false, reason: 'outside-period' })))
    await component.prepareOpeningReplay()
    expect(component.openingReplayError()).toContain('hors de la période')
    expect(component.openingReplayDate()).toBeNull()
    component.openingReplayDate.set('2026-12-01')
    vi.mocked(window.fetch).mockImplementation(async (input, init) => String(input).endsWith('/entry/replay') && init?.method === 'POST' ? new Response('', { status: 409 }) : new Response('{}'))
    await component.confirmOpeningReplay()
    expect(component.openingReplayError()).toContain('Impossible')
    expect(logout).not.toHaveBeenCalled()
  })

  it('does not repeat an uncertain deletion and locks other controls', async () => {
    const component = fixture.componentInstance
    const auth = TestBed.inject(AuthApiService) as unknown as { sessionUserSignal: WritableSignal<UserSummary | null> }
    auth.sessionUserSignal.set({ id: 'operator', slug: 'operator', email: null, displayName: 'Test' })
    fixture.detectChanges(); component.testMode.set(true); component.openingReplayDate.set('2026-12-01')
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('main > div[inert]')).not.toBeNull()
    const logout = vi.spyOn(TestBed.inject(AuthApiService), 'logout').mockResolvedValue(true)
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true)
    vi.mocked(window.fetch).mockImplementation(async (input, init) => {
      if (String(input).endsWith('/entry/replay') && init?.method === 'POST') throw new TypeError('lost response')
      return new Response('{}')
    })
    await component.confirmOpeningReplay()
    expect(component.openingReplayOutcome()).toBe('uncertain')
    await component.confirmOpeningReplay()
    expect(vi.mocked(window.fetch).mock.calls.filter(call => String(call[0]).endsWith('/entry/replay') && call[1]?.method === 'POST')).toHaveLength(1)
    await component.closeExperience()
    expect(vi.mocked(window.fetch).mock.calls.some(call => String(call[0]).endsWith('/entry/dismiss'))).toBe(false)
    await component.leaveUncertainReplay()
    expect(logout).toHaveBeenCalledOnce()
  })

  it('can retry logout after the replay succeeded and local identity was cleared', async () => {
    const component = fixture.componentInstance
    const auth = TestBed.inject(AuthApiService) as unknown as { sessionUserSignal: WritableSignal<UserSummary | null> }
    auth.sessionUserSignal.set({ id: 'operator', slug: 'operator', email: null, displayName: 'Test' })
    fixture.detectChanges(); component.testMode.set(true); component.openingReplayDate.set('2026-12-01')
    const logout = vi.spyOn(TestBed.inject(AuthApiService), 'logout').mockImplementationOnce(async () => { auth.sessionUserSignal.set(null); return false }).mockResolvedValueOnce(true)
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true)
    vi.mocked(window.fetch).mockImplementation(async () => new Response('', { status: 200 }))
    await component.confirmOpeningReplay()
    expect(component.openingReplayOutcome()).toBe('logout-failed')
    expect(component.openingReplayError()).toContain('déconnexion a échoué')
    await component.retryOpeningReplayLogout()
    expect(logout).toHaveBeenCalledTimes(2)
    expect(navigate).toHaveBeenCalledWith('/connexion')
  })

  it('shows a local-only reminder simulation without push or API writes in test mode', async () => {
    const component = fixture.componentInstance
    component.testControls.set(true); component.testMode.set(true); component.calendarOpen.set(true)
    fixture.detectChanges()
    const calls = vi.mocked(window.fetch).mock.calls.length
    const activate = vi.spyOn(TestBed.inject(PushNotificationsService), 'activateAdventDevice')
    await openTestMenu()
    ;(document.querySelector('button[aria-label="Revoir la confirmation de réponse"]') as HTMLButtonElement).click()
    fixture.detectChanges()
    const checkbox = fixture.nativeElement.querySelector('.advent__reminder input') as HTMLInputElement
    expect(checkbox).not.toBeNull()
    expect(checkbox.checked).toBe(false)
    checkbox.click(); fixture.detectChanges()
    expect(checkbox.checked).toBe(true)
    expect(activate).not.toHaveBeenCalled()
    expect(vi.mocked(window.fetch).mock.calls.length).toBe(calls)
  })
  it('sends a test reminder only after registering the current device', async () => {
    const component = fixture.componentInstance
    component.testControls.set(true); component.testMode.set(true)
    ;(component as any).simulatedDate.set('2026-12-05')
    const subscription = { endpoint: 'https://push.example/device', keys: { p256dh: 'key', auth: 'auth' } }
    vi.spyOn(TestBed.inject(PushNotificationsService), 'activateAdventDevice').mockImplementation(async register => {
      expect(await register(subscription)).toBe(true)
      return { endpoint: subscription.endpoint }
    })
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response('', { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'accepted' }), { status: 200 }))
    await component.sendTestReminder()
    const calls = vi.mocked(window.fetch).mock.calls.slice(-2)
    expect(calls.map(call => call[0])).toEqual(['/v1/advent/test-reminder-device', '/v1/advent/test-reminder'])
    expect((calls[1][1]?.headers as Record<string, string>)['X-Advent-Simulated-Date']).toBe('2026-12-05')
    expect(component.testReminderMessage()).toContain('accepté')
  })
  it('does not send when the permission is absent or the simulated date is outside the quiz', async () => {
    const component = fixture.componentInstance
    component.testControls.set(true); component.testMode.set(true)
    const activate = vi.spyOn(TestBed.inject(PushNotificationsService), 'activateAdventDevice').mockResolvedValue({ message: 'Autorise les alertes.' })
    ;(component as any).simulatedDate.set('2026-12-25')
    await component.sendTestReminder()
    expect(activate).not.toHaveBeenCalled()
    ;(component as any).simulatedDate.set('2026-12-05')
    const before = vi.mocked(window.fetch).mock.calls.length
    await component.sendTestReminder()
    expect(component.testReminderMessage()).toContain('Autorise')
    expect(vi.mocked(window.fetch).mock.calls.length).toBe(before)
  })
  it('restores notification test mode only after capability validation and only once', async () => {
    const component = fixture.componentInstance
    const router = TestBed.inject(Router)
    vi.spyOn(router, 'url', 'get').mockReturnValue('/avent?jour=5&test=1')
    ;(component as any).notificationParametersConsumed = false
    component.testMode.set(false)
    await component.start()
    expect(component.testMode()).toBe(true)
    expect((component as any).simulatedDate()).toBe('2026-12-05')
    component.testMode.set(false)
    await component.start()
    expect(component.testMode()).toBe(false)
  })
  it('opens a test notification through the shared day intent', async () => {
    const component = fixture.componentInstance
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/avent?jour=5&test=1')
    ;(component as any).requestedDay = 5
    ;(component as any).notificationParametersConsumed = false
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/session')) return Response.json({ sessionId: 'fictional', testControls: true })
      if (url.endsWith('/clock')) return Response.json({ date: '2026-12-05' })
      if (url.endsWith('/discovery')) return Response.json({ discovered: true })
      if (url.endsWith('/latest-unseen')) return Response.json({ result: null })
      if (url.endsWith('/calendar')) return Response.json({ days: [{ day: 5, state: 'missing' }], priorityResult: null })
      return Response.json({ status: 'available' })
    })
    await component.start()
    expect(component.testMode()).toBe(true)
    expect(component.calendarOpen()).toBe(true)
    expect(component.calendarActionMessage()).toContain('pas disponible')
    expect((component as any).requestedDay).toBeNull()
  })
  it('never restores notification test mode when the server denies the capability', async () => {
    const component = fixture.componentInstance
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/avent?jour=5&test=1')
    ;(component as any).notificationParametersConsumed = false
    component.testMode.set(false)
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/session')) return new Response(JSON.stringify({ sessionId: 'test-session', testControls: false }))
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-05' }))
      if (url.endsWith('/discovery')) return new Response(JSON.stringify({ discovered: true }))
      if (url.endsWith('/results/latest-unseen')) return new Response(JSON.stringify({ result: null }))
      if (url.includes('/answer')) return new Response(JSON.stringify({ status: 'available' }))
      return new Response(JSON.stringify({ day: 5, name: 'Lutin', portrait: '', statements: [] }))
    })
    await component.start()
    expect(component.testMode()).toBe(false)
    expect((component as any).simulatedDate()).toBeNull()
  })
  it('hides the reminder when its initial preference cannot be loaded', async () => {
    const component = fixture.componentInstance
    component.testMode.set(false)
    component.reminderEnabled.set(null)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response('', { status: 503 }))
    await component.loadReminder()
    fixture.detectChanges()
    expect(component.reminderEnabled()).toBeNull()
    expect(fixture.nativeElement.textContent).not.toContain('Impossible de charger les rappels')
    expect(fixture.nativeElement.querySelector('.advent__reminder')).toBeNull()
  })
  it('keeps the previous checkbox state until the preference save completes', async () => {
    const component = fixture.componentInstance
    component.testMode.set(false); component.reminderEnabled.set(false)
    let finish!: (response: Response) => void
    vi.spyOn(TestBed.inject(PushNotificationsService), 'activateAdventDevice').mockResolvedValue({ endpoint: 'https://push.example/device' })
    vi.mocked(window.fetch).mockReturnValueOnce(new Promise<Response>(resolve => { finish = resolve }))
    const input = document.createElement('input')
    input.type = 'checkbox'; input.checked = true
    const pending = component.onReminderChange({ target: input } as unknown as Event)
    expect(input.checked).toBe(false)
    await Promise.resolve()
    expect(component.reminderBusy()).toBe(true)
    expect(input.checked).toBe(false)
    finish(new Response(JSON.stringify({ enabled: true }), { status: 200 }))
    await pending
    expect(input.checked).toBe(true)
  })
  it('enables the shared reminder only after device registration and preference save', async () => {
    const component = fixture.componentInstance
    component.testMode.set(false); component.reminderEnabled.set(false)
    const subscription = { endpoint: 'https://push.example/device', keys: { p256dh: 'key', auth: 'auth' } }
    vi.spyOn(TestBed.inject(PushNotificationsService), 'activateAdventDevice').mockImplementation(async register => {
      expect(await register(subscription)).toBe(true)
      return { endpoint: subscription.endpoint }
    })
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response('', { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ enabled: true }), { status: 200 }))
    await component.changeReminder(true)
    const calls = vi.mocked(window.fetch).mock.calls.slice(-2)
    expect(calls[0][0]).toBe('/v1/advent/reminder-device')
    expect(calls[1][0]).toBe('/v1/advent/reminder-preference')
    expect(component.reminderEnabled()).toBe(true)
    expect(component.reminderDeviceOwned()).toBe(true)
  })
  it('keeps the reminder disabled when its preference cannot be saved', async () => {
    const component = fixture.componentInstance
    component.testMode.set(false); component.reminderEnabled.set(false)
    vi.spyOn(TestBed.inject(PushNotificationsService), 'activateAdventDevice').mockResolvedValue({ endpoint: 'https://push.example/device' })
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response('', { status: 503 }))
    await component.changeReminder(true)
    expect(component.reminderEnabled()).toBe(false)
    expect(component.reminderMessage()).toContain('Impossible')
  })
  it('keeps the shared reminder enabled when activation on this device fails', async () => {
    const component = fixture.componentInstance
    component.testMode.set(false); component.reminderEnabled.set(true); component.reminderDeviceOwned.set(false)
    vi.spyOn(TestBed.inject(PushNotificationsService), 'activateAdventDevice').mockResolvedValue({ message: 'Refusé sur cet appareil.' })
    const calls = vi.mocked(window.fetch).mock.calls.length
    await component.changeReminder(true, true)
    expect(component.reminderEnabled()).toBe(true)
    expect(component.reminderDeviceOwned()).toBe(false)
    expect(component.reminderMessage()).toContain('Refusé')
    expect(vi.mocked(window.fetch).mock.calls.length).toBe(calls)
  })
  it('disables only the Advent preference and leaves the device subscribed', async () => {
    const component = fixture.componentInstance
    component.testMode.set(false); component.reminderEnabled.set(true); component.reminderDeviceOwned.set(true)
    const push = TestBed.inject(PushNotificationsService)
    const disable = vi.spyOn(push, 'disable')
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ enabled: false }), { status: 200 }))
    await component.changeReminder(false)
    expect(component.reminderEnabled()).toBe(false)
    expect(component.reminderDeviceOwned()).toBe(true)
    expect(disable).not.toHaveBeenCalled()
    expect(vi.mocked(window.fetch).mock.calls.at(-1)?.[0]).toBe('/v1/advent/reminder-preference')
  })
  it('keeps global autocapture blocked and limits replay blocking to private quiz content', () => {
    const component = fixture.componentInstance
    component.welcome.set(false)
    component.calendarOpen.set(false)
    component.rankingOpen.set(false)
    component.answerState.set('available')
    component.quiz.set({ day: 1, name: 'Lutin privé', portrait: '/private-portrait', statements: ['Anecdote privée'], genericElf: false })
    fixture.detectChanges()
    const root = fixture.nativeElement.querySelector('main.advent') as HTMLElement
    expect(root.classList.contains('ph-no-capture')).toBe(true)
    expect(root.querySelector('.advent__header')?.closest('.ph-no-replay')).toBeNull()
    expect(root.querySelector('.advent__portrait img')?.closest('.ph-no-replay')).toBeTruthy()
    expect(root.querySelector('.advent__options')?.closest('.ph-no-replay')).toBeTruthy()
    const confirmButton = Array.from(root.querySelectorAll('button'))
      .find(button => button.textContent?.includes('Confirmer ma réponse'))
    expect(confirmButton).toBeDefined()
    expect(confirmButton?.closest('.ph-no-replay')).toBeNull()
  })
  it('opens a future test gift without changing the simulated date', async () => {
    const component = fixture.componentInstance
    component.testMode.set(false); component.testControls.set(true)
    component.clockDate.set('2026-12-01'); (component as any).simulatedDate.set('2026-12-01')
    const select = vi.spyOn(component, 'selectDay').mockResolvedValue()
    const gift = { day: 23, state: 'today' as const }
    expect(component.calendarLabel(gift)).toBe('Cadeau disponible')
    await component.openCalendarDay(gift)
    expect(select).toHaveBeenCalledWith(23, false)
    expect((component as any).simulatedDate()).toBe('2026-12-01')
    await component.openCalendarDay({ day: 23, state: 'played', outcome: 'correct' })
    expect(select).toHaveBeenLastCalledWith(23, false)
    expect((component as any).simulatedDate()).toBe('2026-12-01')
  })
  it('does not show the provisional score message on future or today results', () => {
    const component = fixture.componentInstance
    component.testMode.set(true); component.productionPreview.set(false)
    component.clockDate.set('2026-12-01'); component.selectedDay.set(3)
    component.result.set({ answerId: 'a', day: 3, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 22, seen: true })
    component.resultContent.set({ day: 3, name: 'Fictif', portrait: '', statements: ['un', 'deux', 'trois'], genericElf: true })
    component.calendarOpen.set(false); component.welcome.set(false); component.loading.set(false)
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).not.toContain('Ce score est provisoire')
    component.clockDate.set('2026-12-03')
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).not.toContain('Ce score est provisoire')
  })
  it('opens available stories without changing the selected answer', async () => {
    const component = fixture.componentInstance
    component.quiz.set({ day: 1, name: 'Fictif', portrait: '', statements: ['un', 'deux', 'trois'], genericElf: true, stories: ['Premier\n\nParagraphe', null, 'Dernier'] })
    component.calendarOpen.set(false); component.welcome.set(false); component.loading.set(false)
    component.answerState.set('available'); component.choice.set(1)
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges()
    const headers = fixture.nativeElement.querySelectorAll('.advent__options .mat-expansion-panel-header') as NodeListOf<HTMLElement>
    expect(headers.length).toBe(2)
    expect(headers[0].textContent).toContain('un')
    expect(headers[1].textContent).toContain('trois')
    headers[0].click(); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges()
    expect(component.choice()).toBe(1)
    expect(fixture.nativeElement.querySelector('.advent__options .advent__story-text')?.textContent).toContain('Premier\n\nParagraphe')
    headers[1].click(); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges()
    expect(headers[0].getAttribute('aria-expanded')).toBe('true')
    expect(headers[1].getAttribute('aria-expanded')).toBe('true')
    const texts = fixture.nativeElement.querySelectorAll('.advent__options .advent__story-text') as NodeListOf<HTMLElement>
    expect(texts[1].textContent).toBe('Dernier')
    expect(component.choice()).toBe(1)
    headers[0].click(); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges()
    expect(headers[0].getAttribute('aria-expanded')).toBe('false')
    expect(headers[1].getAttribute('aria-expanded')).toBe('true')
    expect(texts[1].textContent).toBe('Dernier')
    expect(component.choice()).toBe(1)
    component.quiz.update(quiz => quiz ? { ...quiz, stories: null } : quiz)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelectorAll('.advent__options .mat-expansion-panel-header').length).toBe(0)
    expect(fixture.nativeElement.querySelectorAll('.advent__options mat-radio-button').length).toBe(3)
  })
  it('opens a story when its answer is selected and reopens it on another click', async () => {
    const component = fixture.componentInstance
    component.quiz.set({ day: 1, name: 'Fictif', portrait: '', statements: ['un', 'deux', 'trois'], genericElf: true, stories: ['Premier récit', null, 'Dernier récit'] })
    component.calendarOpen.set(false); component.welcome.set(false); component.loading.set(false)
    component.answerState.set('available')
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges()
    const labels = fixture.nativeElement.querySelectorAll('.advent__options mat-radio-button label') as NodeListOf<HTMLElement>
    const headers = fixture.nativeElement.querySelectorAll('.advent__options .mat-expansion-panel-header') as NodeListOf<HTMLElement>
    labels[0].click(); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges()
    expect(component.choice()).toBe(0)
    expect(headers[0].getAttribute('aria-expanded')).toBe('true')
    headers[0].click(); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges()
    expect(headers[0].getAttribute('aria-expanded')).toBe('false')
    labels[0].click(); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges()
    expect(headers[0].getAttribute('aria-expanded')).toBe('true')
    labels[1].click(); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges()
    expect(component.choice()).toBe(1)
    expect(headers.length).toBe(2)
  })
  it('shows only supplied ordered stories in initially collapsed accessible panels', async () => {
    const component = fixture.componentInstance
    component.result.set({ answerId: 'a', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: true, stories: ['Paragraphe un\n\nParagraphe deux', null, 'Dernier récit'] })
    component.resultContent.set({ day: 1, name: 'Fictif', portrait: '', statements: ['un', 'deux', 'trois'], genericElf: true })
    component.calendarOpen.set(false); component.welcome.set(false); component.loading.set(false)
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges()
    const headers = fixture.nativeElement.querySelectorAll('mat-expansion-panel-header') as NodeListOf<HTMLElement>
    expect(headers.length).toBe(2)
    expect(headers[0].textContent).toContain('un'); expect(headers[1].textContent).toContain('trois')
    expect(headers[0].getAttribute('aria-expanded')).toBe('false')
    headers[0].click(); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges()
    expect(headers[0].getAttribute('aria-expanded')).toBe('true')
    expect(fixture.nativeElement.querySelector('.advent__story-text')?.textContent).toContain('Paragraphe un\n\nParagraphe deux')
    component.result.update(result => result ? { ...result, stories: null } : result)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.advent__stories')).toBeNull()
  })
  it('opens the authorized direct preview, records a final answer and recovers it', async () => {
    const component = fixture.componentInstance
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/avent?preview=1')
    let recorded = false
    const answer = { answerId: 'answer', day: 23, selectedChoice: 1, falseChoice: 1, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: true, explanation: 'Explication fictive' }
    vi.mocked(fetch).mockImplementation(async (input, options) => {
      const url = String(input)
      if (url.endsWith('/session')) return new Response(JSON.stringify({ sessionId: 'session', testControls: false, productionPreview: true }))
      expect(options?.headers).toMatchObject({ 'X-Advent-Preview': 'true', 'X-Advent-Test-Session': 'session' })
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-11-30' }))
      if (url.endsWith('/discovery')) return new Response(JSON.stringify({ discovered: true }))
      if (url.endsWith('/calendar')) return new Response(JSON.stringify({ days: [{ day: 23, state: recorded ? 'played' : 'today', outcome: recorded ? 'correct' : null }], priorityResult: null }))
      if (url.endsWith('/doors/23')) return new Response(JSON.stringify({ day: 23, name: 'Lutin fictif', portrait: '', statements: ['un', 'deux', 'trois'] }))
      if (url.endsWith('/answer/reconcile')) return new Response(JSON.stringify({ status: 'available', generation: 'generation' }))
      if (url.endsWith('/answer/reserve')) return new Response(JSON.stringify({ status: 'available' }))
      if (url.endsWith('/answer') && options?.method === 'POST') { recorded = true; return new Response(JSON.stringify({ status: 'recorded' })) }
      if (url.endsWith('/answer')) return new Response(JSON.stringify({ status: recorded ? 'recorded' : 'available' }))
      if (url.endsWith('/result')) return recorded ? new Response(JSON.stringify(answer)) : new Response('', { status: 404 })
      if (url.endsWith('/history')) return new Response(JSON.stringify({ quiz: { day: 23, name: 'Lutin fictif', portrait: '', statements: [] }, result: answer }))
      if (url.endsWith('/acknowledge')) return new Response('')
      throw new Error(url)
    })
    await component.start()
    fixture.detectChanges()
    expect(component.productionPreview()).toBe(true)
    expect(component.testMode()).toBe(false)
    expect(component.calendarOpen()).toBe(true)
    expect(fixture.nativeElement.textContent).not.toContain('tu peux effacer ta réponse pour rejouer')
    await component.openCalendarDay(component.calendarDays()[0])
    await component.openDoor()
    component.choice.set(1)
    await component.confirm()
    expect(component.result()?.explanation).toBe('Explication fictive')
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Effacer ma réponse et rejouer')
    expect(fixture.nativeElement.textContent).not.toContain('Prévisualisation privée')
    expect(fixture.nativeElement.textContent).not.toContain('score est provisoire')
    await component.returnToCalendar()
    await component.openCalendarDay(component.calendarDays()[0])
    expect(component.result()?.selectedChoice).toBe(1)
  })
  it('does not activate preview from the URL without server authorization', async () => {
    const component = fixture.componentInstance
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/avent?preview=1')
    vi.mocked(fetch).mockImplementation(async (input, options) => {
      if (String(input).endsWith('/session')) return new Response(JSON.stringify({ sessionId: 'session', testControls: false, productionPreview: false }))
      expect(options?.headers).not.toHaveProperty('X-Advent-Preview')
      return new Response('', { status: 404 })
    })
    await component.start()
    expect(component.productionPreview()).toBe(false)
    expect(component.unavailable()).toBe(true)
    expect(component.calendarDays()).toEqual([])
  })
  it('discards an in-flight private preview when the account changes', async () => {
    const component = fixture.componentInstance
    const auth = TestBed.inject(AuthApiService) as unknown as { sessionUserSignal: WritableSignal<UserSummary | null> }
    component.testMode.set(false); component.productionPreview.set(true)
    let resolveCalendar!: (response: Response) => void
    vi.mocked(fetch).mockImplementation(async (input) => {
      if (String(input).endsWith('/calendar')) return new Promise<Response>(resolve => { resolveCalendar = resolve })
      if (String(input).endsWith('/session')) return new Response(JSON.stringify({ sessionId: 'other-session', testControls: false, productionPreview: false }))
      return new Response('', { status: 404 })
    })
    const pending = component.openCalendar()
    await vi.waitFor(() => expect(resolveCalendar).toBeDefined())
    auth.sessionUserSignal.set({ id: 'other-preview-user', slug: 'other', email: null, displayName: 'Autre' })
    fixture.detectChanges()
    resolveCalendar(new Response(JSON.stringify({ days: [{ day: 23, state: 'played', outcome: 'correct' }], priorityResult: null })))
    await pending
    expect(component.productionPreview()).toBe(false)
    expect(component.calendarDays()).toEqual([])
    expect(component.result()).toBeNull()
  })
  it('opens the waiting state for an already answered bonus from the calendar', async () => {
    const component=fixture.componentInstance
    component.testMode.set(false);component.clockDate.set('2026-12-01');component.calendarOpen.set(true)
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url=String(input)
      if (url.endsWith('/clock')) return Response.json({date:'2026-12-01',effectiveInstant:'2026-12-01T22:00:00Z',nextMidnight:'2026-12-01T23:00:00Z',simulated:false})
      if (url.endsWith('/answer?bonus=true')) return Response.json({status:'recorded',late:false})
      if (url.endsWith('/result?bonus=true')) return new Response('',{status:404})
      if (url.endsWith('/doors/1?bonus=true')) return Response.json({day:1,name:'Bonus fictif',portrait:'/elf',statements:[],genericElf:true})
      throw new Error(url)
    })
    await component.openCalendarBonus({day:1,state:'played',outcome:'pending',bonusState:'recorded'});fixture.detectChanges()
    expect(component.waiting()).toBe(true);expect(component.bonusOffer()).toBe(false)
    expect(fixture.nativeElement.textContent).toContain('Reviens demain !')
    component.ngOnDestroy()
  })
  it('shows a server-timed waiting scene only when revisiting a pending calendar answer', async () => {
    const component = fixture.componentInstance
    component.testMode.set(false); component.clockDate.set('2026-12-01'); component.calendarOpen.set(true)
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-01', effectiveInstant: '2026-12-01T22:00:00Z', nextMidnight: '2026-12-01T23:00:00Z', simulated: false }))
      if (url.endsWith('/answer')) return new Response(JSON.stringify({ status: 'recorded', late: false }))
      if (url.endsWith('/result')) return new Response('', { status: 404 })
      if (url.endsWith('/doors/1')) return new Response(JSON.stringify({ day: 1, name: 'Lutin', portrait: '/elf', statements: [], genericElf: true }))
      throw new Error(url)
    })
    await component.openCalendarDay({ day: 1, state: 'played', outcome: 'pending' }); fixture.detectChanges()
    expect(component.waiting()).toBe(true)
    expect(component.remainingSeconds()).toBeGreaterThan(3598)
    expect(fixture.nativeElement.textContent).toContain('Reviens demain !')
    expect(fixture.nativeElement.textContent).not.toContain('est enregistrée !')
    expect(fixture.nativeElement.textContent).not.toContain('anecdote fausse')
    component.ngOnDestroy()
  })
  it('keeps the waiting state recoverable when the clock cannot be read', async () => {
    const component = fixture.componentInstance
    component.testMode.set(false); component.clockDate.set('2026-12-01'); component.calendarOpen.set(true)
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/clock')) return new Response('', { status: 503 })
      if (url.endsWith('/answer')) return new Response(JSON.stringify({ status: 'recorded' }))
      if (url.endsWith('/result')) return new Response('', { status: 404 })
      if (url.endsWith('/doors/1')) return new Response(JSON.stringify({ day: 1, name: 'Lutin', portrait: '/elf', statements: [], genericElf: true }))
      throw new Error(url)
    })
    await component.openCalendarDay({ day: 1, state: 'played', outcome: 'pending' }); fixture.detectChanges()
    expect(component.waiting()).toBe(true)
    expect(component.waitingError()).toBe(true)
    expect(component.remainingSeconds()).toBeNull()
    expect(fixture.nativeElement.textContent).toContain('Réessayer')
    component.ngOnDestroy()
  })
  it('hands the server-authorized priority result to the reveal after Paris midnight', async () => {
    const component = fixture.componentInstance as any
    component.testMode.set(false); component.selectedDay.set(24)
    const priority = { answerId: 'answer', day: 24, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    const reveal = vi.spyOn(component, 'showResult').mockResolvedValue(undefined)
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-25', effectiveInstant: '2026-12-24T23:00:01Z', nextMidnight: '2026-12-25T23:00:00Z', simulated: false }))
      if (url.endsWith('/results/latest-unseen')) return new Response(JSON.stringify({ result: priority }))
      throw new Error(url)
    })
    await component.beginWaiting()
    expect(reveal).toHaveBeenCalledWith(priority, false, expect.any(Number))
    component.ngOnDestroy()
  })
  it('recovers a result already acknowledged on another device', async () => {
    const component = fixture.componentInstance as any
    component.testMode.set(false); component.selectedDay.set(24)
    const result = { answerId: 'answer', day: 24, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: true }
    const reveal = vi.spyOn(component, 'showResult').mockResolvedValue(undefined)
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-25', effectiveInstant: '2026-12-24T23:00:01Z', nextMidnight: '2026-12-25T23:00:00Z', simulated: false }))
      if (url.endsWith('/results/latest-unseen')) return new Response(JSON.stringify({ result: null }))
      if (url.endsWith('/doors/24/result')) return new Response(JSON.stringify(result))
      throw new Error(url)
    })
    await component.beginWaiting()
    expect(reveal).toHaveBeenCalledWith(result, true, expect.any(Number))
    component.ngOnDestroy()
  })
  it('does not reveal at expiry when the authorized priority read fails', async () => {
    const component = fixture.componentInstance as any
    component.testMode.set(false); component.selectedDay.set(24); component.answerState.set('recorded')
    component.quiz.set({ day: 24, name: 'Lutin', portrait: '/elf', statements: [], genericElf: true })
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-25', effectiveInstant: '2026-12-24T23:00:01Z', nextMidnight: '2026-12-25T23:00:00Z', simulated: false }))
      if (url.endsWith('/results/latest-unseen')) return new Response('', { status: 503 })
      throw new Error(url)
    })
    await component.beginWaiting(); fixture.detectChanges()
    expect(component.waiting()).toBe(true)
    expect(component.waitingError()).toBe(true)
    expect(component.result()).toBeNull()
    expect(fixture.nativeElement.textContent).toContain('Réessayer')
    component.ngOnDestroy()
  })
  it('rechecks the server clock on resume', async () => {
    const component = fixture.componentInstance as any
    component.testMode.set(false); component.selectedDay.set(1)
    component.quiz.set({ day: 1, name: 'Lutin', portrait: '/elf', statements: [], genericElf: true })
    vi.mocked(window.fetch).mockImplementation(async () => new Response(JSON.stringify({ date: '2026-12-01', effectiveInstant: '2026-12-01T21:00:00Z', nextMidnight: '2026-12-01T23:00:00Z', simulated: false })))
    await component.beginWaiting()
    const before = vi.mocked(window.fetch).mock.calls.length
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.waitFor(() => expect(vi.mocked(window.fetch).mock.calls.length).toBeGreaterThan(before))
    component.ngOnDestroy()
  })
  it('ignores a delayed clock after navigating away', async () => {
    const component = fixture.componentInstance as any
    component.testMode.set(false); component.selectedDay.set(1)
    let resolveClock!: (response: Response) => void
    vi.mocked(window.fetch).mockClear()
    vi.mocked(window.fetch).mockImplementation(() => new Promise<Response>(resolve => { resolveClock = resolve }))
    const pending = component.beginWaiting()
    component.stopWaiting()
    resolveClock(new Response(JSON.stringify({ date: '2026-12-02', effectiveInstant: '2026-12-01T23:00:01Z', nextMidnight: '2026-12-02T23:00:00Z', simulated: false })))
    await pending
    expect(component.waiting()).toBe(false)
    expect(component.result()).toBeNull()
    expect(vi.mocked(window.fetch).mock.calls.some(([url]) => String(url).endsWith('/results/latest-unseen'))).toBe(false)
  })
  it('does not advance a fixed simulated date at the countdown boundary', async () => {
    const component = fixture.componentInstance as any
    component.testMode.set(true); component.selectedDay.set(1)
    component.quiz.set({ day: 1, name: 'Lutin', portrait: '/elf', statements: [], genericElf: true })
    vi.useFakeTimers()
    vi.mocked(window.fetch).mockImplementation(async () => new Response(JSON.stringify({ date: '2026-12-01', effectiveInstant: '2026-12-01T22:59:58Z', nextMidnight: '2026-12-01T23:00:00Z', simulated: true })))
    await component.beginWaiting()
    const calls = vi.mocked(window.fetch).mock.calls.length
    await vi.advanceTimersByTimeAsync(5000)
    expect(component.remainingSeconds()).toBe(0)
    expect(component.waiting()).toBe(true)
    expect(component.result()).toBeNull()
    expect(vi.mocked(window.fetch).mock.calls.length).toBe(calls)
    component.ngOnDestroy()
  })
  it('discards a result whose content arrives after leaving the waiting scene', async () => {
    const component = fixture.componentInstance as any
    component.testMode.set(false); component.selectedDay.set(1)
    component.quiz.set({ day: 1, name: 'Lutin', portrait: '/elf', statements: [], genericElf: true })
    const result = { answerId: 'answer', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    let resolveContent!: (response: Response) => void
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-02', effectiveInstant: '2026-12-01T23:00:01Z', nextMidnight: '2026-12-02T23:00:00Z', simulated: false }))
      if (url.endsWith('/results/latest-unseen')) return new Response(JSON.stringify({ result }))
      if (url.endsWith('/doors/1')) return new Promise<Response>(resolve => { resolveContent = resolve })
      throw new Error(url)
    })
    const pending = component.beginWaiting()
    await vi.waitFor(() => expect(resolveContent).toBeDefined())
    component.stopWaiting()
    resolveContent(new Response(JSON.stringify({ day: 1, name: 'Lutin', portrait: '/elf', statements: [], genericElf: true })))
    await pending
    expect(component.result()).toBeNull()
    expect(component.waiting()).toBe(false)
  })
  it.each(['openCalendar', 'openRanking'] as const)('restores waiting after failed %s navigation', async action => {
    const component = fixture.componentInstance as any
    component.testMode.set(false); component.selectedDay.set(1); component.answerState.set('recorded')
    component.quiz.set({ day: 1, name: 'Lutin', portrait: '/elf', statements: [], genericElf: true })
    vi.mocked(window.fetch).mockImplementation(async input => {
      if (String(input).endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-01', effectiveInstant: '2026-12-01T21:00:00Z', nextMidnight: '2026-12-01T23:00:00Z', simulated: false }))
      return new Response('', { status: 503 })
    })
    await component.beginWaiting()
    await component[action]()
    expect(component.waiting()).toBe(true)
    expect(component.remainingSeconds()).toBeGreaterThan(0)
    expect(component.calendarOpen()).toBe(false)
    expect(component.rankingOpen()).toBe(false)
    component.ngOnDestroy()
  })
  it('reveals only after timer expiry and a server-authorized midnight result', async () => {
    const component = fixture.componentInstance as any
    component.testMode.set(false); component.clockDate.set('2026-12-24'); component.selectedDay.set(24); component.answerState.set('recorded')
    component.quiz.set({ day: 24, name: 'Lutin', portrait: '/elf', statements: [], genericElf: true })
    const result = { answerId: 'answer', day: 24, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    let clocks = 0
    vi.useFakeTimers()
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/clock')) return new Response(JSON.stringify(++clocks === 1
        ? { date: '2026-12-24', effectiveInstant: '2026-12-24T22:59:59Z', nextMidnight: '2026-12-24T23:00:00Z', simulated: false }
        : { date: '2026-12-25', effectiveInstant: '2026-12-24T23:00:00Z', nextMidnight: '2026-12-25T23:00:00Z', simulated: false }))
      if (url.endsWith('/results/latest-unseen')) return new Response(JSON.stringify({ result }))
      if (url.endsWith('/doors/24')) return new Response(JSON.stringify({ day: 24, name: 'Lutin', portrait: '/elf', statements: ['A', 'B', 'C'], genericElf: true }))
      if (url.endsWith('/answer')) return new Response(JSON.stringify({ status: 'recorded' }))
      if (url.endsWith('/result')) return new Response(JSON.stringify(result))
      throw new Error(url)
    })
    await component.beginWaiting()
    expect(component.result()).toBeNull()
    expect(component.clockDate()).toBe('2026-12-24')
    await vi.advanceTimersByTimeAsync(1100)
    expect(component.result()?.answerId).toBe('answer')
    expect(component.clockDate()).toBe('2026-12-25')
    expect(clocks).toBe(2)
    component.ngOnDestroy()
  })
  it('waits through intermediate Paris midnights before revealing a future gift', async () => {
    const component = fixture.componentInstance as any
    component.testMode.set(false); component.clockDate.set('2026-12-01'); component.selectedDay.set(3); component.answerState.set('recorded')
    component.quiz.set({ day: 3, name: 'Lutin', portrait: '/elf', statements: ['A', 'B', 'C'], genericElf: true })
    const result = { answerId: 'future-answer', day: 3, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    const dates = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']
    let clocks = 0, priorityReads = 0
    vi.useFakeTimers()
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/clock')) {
        const date = dates[clocks++]
        return new Response(JSON.stringify({ date, effectiveInstant: `${date}T22:59:59Z`, nextMidnight: `${date}T23:00:00Z`, simulated: false }))
      }
      if (url.endsWith('/results/latest-unseen')) { priorityReads++; return new Response(JSON.stringify({ result })) }
      if (url.endsWith('/doors/3')) return new Response(JSON.stringify({ day: 3, name: 'Lutin', portrait: '/elf', statements: ['A', 'B', 'C'], genericElf: true }))
      if (url.endsWith('/answer')) return new Response(JSON.stringify({ status: 'recorded' }))
      if (url.endsWith('/result')) return new Response(JSON.stringify(result))
      throw new Error(url)
    })
    await component.beginWaiting()
    expect(component.remainingSeconds()).toBeNull()
    await vi.advanceTimersByTimeAsync(1100)
    expect(clocks).toBe(2)
    expect(component.waiting()).toBe(true)
    expect(component.remainingSeconds()).toBeNull()
    expect(component.result()).toBeNull()
    expect(priorityReads).toBe(0)
    await vi.advanceTimersByTimeAsync(1000)
    expect(clocks).toBe(3)
    expect(component.waiting()).toBe(true)
    expect(component.result()).toBeNull()
    expect(priorityReads).toBe(0)
    await vi.advanceTimersByTimeAsync(1000)
    expect(clocks).toBe(4)
    expect(priorityReads).toBe(1)
    expect(component.result()?.answerId).toBe('future-answer')
    expect(component.clockDate()).toBe('2026-12-04')
    component.ngOnDestroy()
  })
  it('does not consume a slow request duration as elapsed server time', async () => {
    const component = fixture.componentInstance as any
    component.testMode.set(false); component.selectedDay.set(1)
    vi.useFakeTimers()
    let resolveClock!: (response: Response) => void
    vi.mocked(window.fetch).mockImplementation(() => new Promise<Response>(resolve => { resolveClock = resolve }))
    const pending = component.beginWaiting()
    await vi.advanceTimersByTimeAsync(3000)
    resolveClock(new Response(JSON.stringify({ date: '2026-12-01', effectiveInstant: '2026-12-01T22:59:59Z', nextMidnight: '2026-12-01T23:00:00Z', simulated: false })))
    await pending
    expect(component.remainingSeconds()).toBe(1)
    expect(component.waitingError()).toBe(false)
    expect(component.result()).toBeNull()
    component.ngOnDestroy()
  })
  it('refreshes again when the tab resumes during a clock request', async () => {
    const component = fixture.componentInstance as any
    component.testMode.set(false); component.selectedDay.set(1)
    let resolveClock!: (response: Response) => void
    let calls = 0
    const projection = { date: '2026-12-01', effectiveInstant: '2026-12-01T21:00:00Z', nextMidnight: '2026-12-01T23:00:00Z', simulated: false }
    vi.mocked(window.fetch).mockImplementation(() => {
      calls++
      return calls === 1 ? new Promise<Response>(resolve => { resolveClock = resolve }) : Promise.resolve(new Response(JSON.stringify(projection)))
    })
    const pending = component.beginWaiting()
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    resolveClock(new Response(JSON.stringify(projection)))
    await pending
    await vi.waitFor(() => expect(calls).toBe(2))
    component.ngOnDestroy()
  })
  it('lets any member reopen the welcome without changing discovery', async () => {
    const component = fixture.componentInstance
    component.testControls.set(false); component.testMode.set(false); component.calendarOpen.set(true)
    fixture.detectChanges()
    const preview = fixture.nativeElement.querySelector('button[aria-label="Revoir l’accueil du Quiz de l’Avent"]') as HTMLButtonElement
    expect(preview).not.toBeNull()
    const calls = vi.mocked(window.fetch).mock.calls.length
    preview.click(); fixture.detectChanges()
    expect(component.welcome()).toBe(true)
    expect(vi.mocked(window.fetch).mock.calls.length).toBe(calls)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ days: [{ day: 1, state: 'today' }], priorityResult: null })))
    await component.discoverCalendar(); fixture.detectChanges()
    expect(component.calendarOpen()).toBe(true)
    expect(vi.mocked(window.fetch).mock.calls.at(-1)?.[0]).toBe('/v1/advent/calendar')
    component.result.set({ answerId: 'a', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }); fixture.detectChanges()
    expect(preview.disabled).toBe(true)
  })
  it('previews the acknowledgement for test operators without saving an answer', async () => {
    const component = fixture.componentInstance
    component.testControls.set(true); component.testMode.set(true); component.calendarOpen.set(true)
    fixture.detectChanges()
    const calls = vi.mocked(window.fetch).mock.calls.length
    expect(fixture.nativeElement.querySelector('button[aria-label="Revoir la confirmation de réponse"]')).toBeNull()
    await openTestMenu()
    const button = document.querySelector('button[aria-label="Revoir la confirmation de réponse"]') as HTMLButtonElement
    expect(button).not.toBeNull(); button.click(); fixture.detectChanges()
    expect(fixture.nativeElement.textContent).not.toContain('Aperçu de l’accusé')
    expect(fixture.nativeElement.textContent).toContain('est enregistrée !')
    expect(vi.mocked(window.fetch).mock.calls.length).toBe(calls)
    expect(fixture.nativeElement.querySelector('button[aria-label="Effacer ma réponse et rejouer"]')).toBeNull()
    component.testMode.set(false); component.calendarOpen.set(true); fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('button[aria-label="Revoir la confirmation de réponse"]')).toBeNull()
  })
  it('opens welcome until discovery succeeds and safely retries a failed save', async () => {
    let fail = true
    const attempts: string[] = []
    vi.mocked(window.fetch).mockImplementation(async (input, options) => {
      const url = String(input)
      if (url.endsWith('/session')) return new Response(JSON.stringify({ sessionId: 'test-session', testControls: true }))
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-01' }))
      if (url.endsWith('/discovery') && options?.method === 'POST') {
        attempts.push(JSON.parse(options.body as string).attemptId)
        if (fail) throw new Error('Response lost')
        return fail ? new Response('', { status: 503 }) : new Response(JSON.stringify({ days: [{ day: 1, state: 'today' }] }))
      }
      if (url.endsWith('/discovery')) return new Response(JSON.stringify({ discovered: false, attemptId: 'issued-attempt' }))
      throw new Error(`Unexpected request ${url}`)
    })
    const component = fixture.componentInstance
    await component.start(); fixture.detectChanges()
    expect(component.welcome()).toBe(true)
    expect(fixture.nativeElement.textContent).toContain('Commencer à jouer')
    await component.discoverCalendar()
    expect(component.welcome()).toBe(true)
    expect(component.discoveryError()).toBe(true)
    fail = false
    await component.discoverCalendar(); fixture.detectChanges()
    expect(component.welcome()).toBe(false)
    expect(component.calendarOpen()).toBe(true)
    expect(component.calendarDays()[0].state).toBe('today')
    expect(attempts).toEqual(['issued-attempt', 'issued-attempt'])
    expect(vi.mocked(window.fetch).mock.calls.some(([url]) => String(url).endsWith('/result/acknowledge'))).toBe(false)
  })
  it('offers a reload when discovery session is stale', async () => {
    const component = fixture.componentInstance
    vi.mocked(window.fetch).mockImplementation(async (input, options) => {
      const url = String(input)
      if (url.endsWith('/session')) return new Response(JSON.stringify({ sessionId: 'test-session', testControls: true }))
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-01' }))
      if (url.endsWith('/discovery')) return options?.method === 'POST' ? new Response('', { status: 409 }) : new Response(JSON.stringify({ discovered: false, attemptId: 'issued' }))
      throw new Error(url)
    })
    await component.start(); await component.discoverCalendar(); fixture.detectChanges()
    expect(component.sessionChanged()).toBe(true)
    expect(fixture.nativeElement.textContent).toContain('Recharge pour continuer')
    expect(fixture.nativeElement.querySelector('button[disabled]') !== null).toBe(true)
    const reload = vi.spyOn(component, 'start').mockResolvedValue()
    const button = [...fixture.nativeElement.querySelectorAll('button')].find((el: any) => el.textContent.trim() === 'Recharger') as HTMLButtonElement
    button.click(); expect(reload).toHaveBeenCalled()
  })
  it('keeps discovery error visible if priority content fails to load', async () => {
    const component = fixture.componentInstance
    vi.mocked(window.fetch).mockImplementation(async (input, options) => {
      const url = String(input)
      if (url.endsWith('/session')) return new Response(JSON.stringify({ sessionId: 'test-session', testControls: true }))
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-01' }))
      if (url.endsWith('/discovery')) return options?.method === 'POST' ? new Response(JSON.stringify({ priorityResult: { day: 1, answerId: 'a' } })) : new Response(JSON.stringify({ discovered: false, attemptId: 'issued' }))
      if (url.endsWith('/doors/1')) return new Response('', { status: 503 })
      throw new Error(url)
    })
    await component.start(); await component.discoverCalendar(); fixture.detectChanges()
    expect(component.welcome()).toBe(true)
    expect(component.discoveryError()).toBe(true)
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Impossible d’ouvrir')
  })
  it('dismisses the day when closing welcome without discovering', async () => {
    const component = fixture.componentInstance
    component.welcome.set(true)
    const leave = vi.spyOn(component, 'leaveExperience').mockResolvedValue()
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(null, { status: 204 }))
    fixture.detectChanges()
    const returnButton = fixture.nativeElement.querySelector('.advent__welcome-return') as HTMLButtonElement
    returnButton.click()
    fixture.detectChanges()
    expect((fixture.nativeElement.querySelector('.advent__welcome-primary') as HTMLButtonElement).disabled).toBe(true)
    await fixture.whenStable()
    expect(vi.mocked(window.fetch).mock.calls.at(-1)?.[0]).toBe('/v1/advent/entry/dismiss')
    expect(vi.mocked(window.fetch).mock.calls.some(([url], index) => String(url).endsWith('/discovery') && vi.mocked(window.fetch).mock.calls[index][1]?.method === 'POST')).toBe(false)
    expect(leave).toHaveBeenCalled()
  })
  it('starts opted out, enables controls outside the member window, then reloads without resetting', async () => {
    const component = fixture.componentInstance
    component.testMode.set(false)
    vi.mocked(window.fetch).mockClear().mockImplementation(async (input, options) => {
      if (String(input).endsWith('/discovery')) return new Response(JSON.stringify({ discovered: true }))
      const url = String(input)
      if (url.endsWith('/session')) return new Response(JSON.stringify({ sessionId: 'same', testControls: true }))
      if (url.endsWith('/clock')) return (options?.headers as Record<string, string>)?.['X-Advent-Test-Mode']
        ? new Response(JSON.stringify({ date: '2026-12-01' })) : new Response('', { status: 404 })
      if (url.endsWith('/latest-unseen')) return new Response(JSON.stringify({ result: null }))
      if (url.endsWith('/answer')) return new Response(JSON.stringify({ status: 'available' }))
      return new Response(JSON.stringify({ day: 1, name: 'Fictif', portrait: '', statements: ['A', 'B', 'C'] }))
    })
    await component.start(); fixture.detectChanges()
    expect(component.testMode()).toBe(false)
    expect(component.unavailable()).toBe(true)
    expect(fixture.nativeElement.querySelector('.advent__test-actions')).toBeNull()
    expect(fixture.nativeElement.querySelector('[aria-label="Activer le mode test"]').getAttribute('aria-pressed')).toBe('false')
    await component.toggleTestMode(); fixture.detectChanges()
    expect(component.testMode()).toBe(true)
    expect(component.preview()?.day).toBe(1)
    expect(fixture.nativeElement.querySelector('.advent__test-actions')).not.toBeNull()
    expect(vi.mocked(window.fetch).mock.calls.some(([url, options]) => String(url).endsWith('/clock') && (options?.headers as Record<string, string>)?.['X-Advent-Simulated-Date'] === '2026-12-01')).toBe(true)
    await component.toggleTestMode(); fixture.detectChanges()
    expect(component.unavailable()).toBe(true)
    expect(component.testMode()).toBe(false)
    expect(vi.mocked(window.fetch).mock.calls.some(([url]) => String(url).endsWith('/session/reset'))).toBe(false)
    expect(vi.mocked(window.fetch).mock.calls.some(([url, options]) => String(url).includes('/answer') && options?.method === 'POST')).toBe(false)
  })

  it('uses member entry when test controls are revoked during activation', async () => {
    const component = fixture.componentInstance
    component.testMode.set(false)
    component.clockDate.set('2026-12-01')
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/session')) return new Response(JSON.stringify({ sessionId: 'same', testControls: false }))
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-01', effectiveInstant: '2026-12-01T12:00:00Z', nextMidnight: '2026-12-01T23:00:00Z', simulated: false }))
      if (url.endsWith('/discovery')) return new Response(JSON.stringify({ discovered: true }))
      if (url.endsWith('/latest-unseen')) return new Response(JSON.stringify({ result: null }))
      if (url.endsWith('/answer')) return new Response(JSON.stringify({ status: 'recorded' }))
      if (url.endsWith('/result')) return new Response('', { status: 404 })
      return new Response(JSON.stringify({ day: 1, name: 'Fictif', portrait: '', statements: ['A', 'B', 'C'] }))
    })
    await component.toggleTestMode()
    expect(component.testMode()).toBe(false)
    expect(component.waiting()).toBe(true)
    expect(component.rankingOpen()).toBe(false)
    component.ngOnDestroy()
  })

  it('opens the countdown on member entry after today was answered', async () => {
    const component = fixture.componentInstance
    component.testMode.set(false)
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/session')) return new Response(JSON.stringify({ sessionId: 'same', testControls: false }))
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-01', effectiveInstant: '2026-12-01T12:00:00Z', nextMidnight: '2026-12-01T23:00:00Z', simulated: false }))
      if (url.endsWith('/discovery')) return new Response(JSON.stringify({ discovered: true }))
      if (url.endsWith('/latest-unseen')) return new Response(JSON.stringify({ result: null }))
      if (url.endsWith('/answer')) return new Response(JSON.stringify({ status: 'recorded', late: false }))
      if (url.endsWith('/result')) return new Response('', { status: 404 })
      return new Response(JSON.stringify({ day: 1, name: 'Lutin', portrait: '', statements: [] }))
    })
    await component.start(); fixture.detectChanges()
    expect(component.waiting()).toBe(true)
    expect(fixture.nativeElement.textContent).toContain('Reviens demain !')
    expect(component.rankingOpen()).toBe(false)
    component.ngOnDestroy()
  })

  it('rechecks a priority reveal before opening the waiting scene', async () => {
    const component = fixture.componentInstance
    component.testMode.set(false)
    const result = { answerId: 'reveal', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    let checks = 0
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/session')) return new Response(JSON.stringify({ sessionId: 'same', testControls: false }))
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-02' }))
      if (url.endsWith('/discovery')) return new Response(JSON.stringify({ discovered: true }))
      if (url.endsWith('/latest-unseen')) return new Response(JSON.stringify({ result: ++checks === 1 ? null : result }))
      if (url.endsWith('/answer')) return new Response(JSON.stringify({ status: 'recorded', late: false }))
      if (url.endsWith('/result')) return new Response(JSON.stringify(result))
      return new Response(JSON.stringify({ day: 1, name: 'Lutin', portrait: '', statements: ['A', 'B', 'C'] }))
    })
    await component.start()
    expect(component.result()?.answerId).toBe('reveal')
    expect(component.waiting()).toBe(false)
    component.ngOnDestroy()
  })

  it('blocks a mode switch while a mutation is in flight', async () => {
    const component = fixture.componentInstance
    component.testMode.set(false)
    let resolve!: (response: Response) => void
    vi.mocked(window.fetch).mockImplementationOnce(() => new Promise<Response>(r => { resolve = r }))
    const mutation = component.reconcile()
    await component.toggleTestMode()
    expect(component.testMode()).toBe(false)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[aria-label="Activer le mode test"]').disabled).toBe(true)
    resolve(new Response(JSON.stringify({ status: 'available', generation: 'next' })))
    await mutation
    expect(component.pendingMutations()).toBe(0)
  })

  it.each(['calendar', 'ranking'] as const)('opens the recorded day when enabling test mode from %s', async screen => {
    const component = fixture.componentInstance
    component.testMode.set(false)
    component.clockDate.set('2026-12-01')
    component.calendarOpen.set(screen === 'calendar')
    component.rankingOpen.set(screen === 'ranking')
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/session')) return new Response(JSON.stringify({ sessionId: 'same', testControls: true }))
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-01' }))
      if (url.endsWith('/discovery')) return new Response(JSON.stringify({ discovered: true }))
      if (url.endsWith('/latest-unseen')) return new Response(JSON.stringify({ result: null }))
      if (url.endsWith('/answer')) return new Response(JSON.stringify({ status: 'recorded', replayToken: 'own' }))
      if (url.endsWith('/result')) return new Response('', { status: 404 })
      return new Response(JSON.stringify({ day: 1, name: 'Fictif', portrait: '', statements: ['A', 'B', 'C'] }))
    })
    await component.toggleTestMode()
    fixture.detectChanges()
    expect(component.testMode()).toBe(true)
    expect(component.answerState()).toBe('recorded')
    expect(component.rankingOpen()).toBe(false)
    expect(component.calendarOpen()).toBe(false)
    expect(fixture.nativeElement.querySelector('.advent__recorded')).not.toBeNull()
  })

  it.each(['previousDay', 'nextDay', 'retryEntry'] as const)('shows an answered test day after %s without opening the ranking', async action => {
    const component = fixture.componentInstance
    component.testMode.set(true)
    component.clockDate.set(action === 'previousDay' ? '2026-12-03' : '2026-12-01')
    if (action === 'retryEntry') (component as any).simulatedDate.set('2026-12-02')
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/latest-unseen')) return new Response(JSON.stringify({ result: null }))
      if (url.endsWith('/answer')) return new Response(JSON.stringify({ status: 'recorded', replayToken: 'own' }))
      if (url.endsWith('/result')) return new Response('', { status: 404 })
      return new Response(JSON.stringify({ day: 2, name: 'Fictif', portrait: '', statements: ['A', 'B', 'C'] }))
    })
    await component[action]()
    fixture.detectChanges()
    expect(component.clockDate()).toBe('2026-12-02')
    expect(component.answerState()).toBe('recorded')
    expect(component.rankingOpen()).toBe(false)
    expect(fixture.nativeElement.querySelector('.advent__recorded')).not.toBeNull()
    expect(fixture.nativeElement.querySelector('[aria-label="Avancer au jour suivant"]')).not.toBeNull()
  })

  it('returns to the answered test day after a revelation', async () => {
    const component = fixture.componentInstance
    component.testMode.set(true)
    component.result.set({ answerId: 'a', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: true })
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-02' }))
      if (url.endsWith('/answer')) return new Response(JSON.stringify({ status: 'recorded', replayToken: 'own' }))
      if (url.endsWith('/result')) return new Response('', { status: 404 })
      return new Response(JSON.stringify({ day: 2, name: 'Fictif', portrait: '', statements: ['A', 'B', 'C'] }))
    })
    await component.continueAfterResult()
    expect(component.answerState()).toBe('recorded')
    expect(component.rankingOpen()).toBe(false)
    expect(component.clockDate()).toBe('2026-12-02')
  })

  it('keeps the calendar open while changing test day', async () => {
    const component = fixture.componentInstance
    component.testMode.set(true)
    component.clockDate.set('2026-12-01')
    component.calendarOpen.set(true)
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/latest-unseen')) return new Response(JSON.stringify({ result: null }))
      if (url.endsWith('/calendar')) return new Response(JSON.stringify({ days: [{ day: 2, state: 'today' }], priorityResult: null }))
      throw new Error(`Unexpected request: ${url}`)
    })
    await component.nextDay()
    expect(component.calendarOpen()).toBe(true)
    expect(component.clockDate()).toBe('2026-12-02')
    expect(component.rankingOpen()).toBe(false)
  })

  it.each(['calendar', 'ranking'] as const)('reloads the %s projection when switching mode', async screen => {
    const component = fixture.componentInstance
    component.calendarOpen.set(screen === 'calendar')
    component.rankingOpen.set(screen === 'ranking')
    if (screen === 'ranking') {
      component.ranking.set({ score: 0, rank: null, entries: [] })
      component.generateFictionalRanking()
      expect(component.fictionalRanking()).not.toBeNull()
    }
    const requested: { url: string; mode?: string }[] = []
    vi.mocked(window.fetch).mockImplementation(async (input, options) => {
      if (String(input).endsWith('/discovery')) return new Response(JSON.stringify({ discovered: true }))
      const url = String(input)
      requested.push({ url, mode: (options?.headers as Record<string, string>)?.['X-Advent-Test-Mode'] })
      if (url.endsWith('/session')) return new Response(JSON.stringify({ sessionId: 'same', testControls: true }))
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-01' }))
      if (url.endsWith('/latest-unseen')) return new Response(JSON.stringify({ result: null }))
      if (url.endsWith('/calendar')) return new Response(JSON.stringify({ days: [{ day: 1, state: 'today' }], priorityResult: null }))
      if (url.endsWith('/ranking')) return new Response(JSON.stringify({ priorityResult: null, ranking: { score: 0, rank: 1, entries: [] } }))
      if (url.endsWith('/answer')) return new Response(JSON.stringify({ status: 'available' }))
      return new Response(JSON.stringify({ day: 1, name: 'Fictif', portrait: '', statements: ['A', 'B', 'C'] }))
    })
    await component.toggleTestMode()
    expect(component.testMode()).toBe(false)
    expect(component.fictionalRanking()).toBeNull()
    expect(screen === 'calendar' ? component.calendarOpen() : component.rankingOpen()).toBe(true)
    expect(requested.some(call => call.url.endsWith(`/${screen}`) && !call.mode)).toBe(true)
  })

  it('gives a priority reveal precedence over restoring the previous screen', async () => {
    const component = fixture.componentInstance
    component.rankingOpen.set(true)
    const result = { answerId: 'reveal', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    vi.mocked(window.fetch).mockImplementation(async input => {
      if (String(input).endsWith('/discovery')) return new Response(JSON.stringify({ discovered: true }))
      const url = String(input)
      if (url.endsWith('/session')) return new Response(JSON.stringify({ sessionId: 'same', testControls: true }))
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-02' }))
      if (url.endsWith('/latest-unseen')) return new Response(JSON.stringify({ result }))
      if (url.endsWith('/answer')) return new Response(JSON.stringify({ status: 'recorded' }))
      if (url.endsWith('/result')) return new Response(JSON.stringify(result))
      return new Response(JSON.stringify({ day: 1, name: 'Fictif', portrait: '', statements: ['A', 'B', 'C'] }))
    })
    await component.toggleTestMode()
    expect(component.result()?.answerId).toBe('reveal')
    expect(component.rankingOpen()).toBe(false)
    expect(vi.mocked(window.fetch).mock.calls.some(([url]) => String(url).endsWith('/ranking'))).toBe(false)
  })

  it('keeps an unseen result ahead of the day when enabling test mode', async () => {
    const component = fixture.componentInstance
    component.testMode.set(false)
    component.clockDate.set('2026-12-02')
    component.rankingOpen.set(true)
    const result = { answerId: 'reveal', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/session')) return new Response(JSON.stringify({ sessionId: 'same', testControls: true }))
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-02' }))
      if (url.endsWith('/discovery')) return new Response(JSON.stringify({ discovered: true }))
      if (url.endsWith('/latest-unseen')) return new Response(JSON.stringify({ result }))
      if (url.endsWith('/answer')) return new Response(JSON.stringify({ status: 'recorded', replayToken: 'own' }))
      if (url.endsWith('/result')) return new Response(JSON.stringify(result))
      return new Response(JSON.stringify({ day: 1, name: 'Fictif', portrait: '', statements: ['A', 'B', 'C'] }))
    })
    await component.toggleTestMode()
    expect(component.result()?.answerId).toBe('reveal')
    expect(component.rankingOpen()).toBe(false)
  })

  it('does not restore an old screen after identity changes during a mode switch', async () => {
    const component = fixture.componentInstance
    component.calendarOpen.set(true)
    let finish!: () => void
    vi.spyOn(component, 'start').mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve })).mockResolvedValue()
    const open = vi.spyOn(component, 'openCalendar')
    const switching = component.toggleTestMode()
    const auth = TestBed.inject(AuthApiService) as unknown as { sessionUserSignal: WritableSignal<UserSummary | null> }
    auth.sessionUserSignal.set({ id: 'new', slug: 'new', email: null, displayName: 'Nouvelle' })
    fixture.detectChanges()
    finish()
    await switching
    expect(open).not.toHaveBeenCalled()
  })

  it('keeps calendar and ranking navigation off the door and question, then offers ranking after confirmation', async () => {
    expect(fixture.nativeElement.querySelector('[role="tablist"]')).toBeNull()
    expect(fixture.nativeElement.textContent).not.toContain('Voir le calendrier')
    await fixture.componentInstance.openDoor()
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[role="tablist"]')).toBeNull()
    expect(fixture.nativeElement.textContent).not.toContain('Voir le calendrier')
    fixture.componentInstance.answerState.set('recorded')
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).not.toContain('Voir le calendrier')
    expect(fixture.nativeElement.textContent).toContain('Voir le classement')
  })

  it('offers both destinations when content is missing without changing priority reveal', async () => {
    fixture.componentInstance.unavailable.set(true)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[aria-label="Voir le calendrier"]')).not.toBeNull()
    expect(fixture.nativeElement.textContent).toContain('Voir le classement')
    fixture.componentInstance.unavailable.set(false)
    fixture.componentInstance.result.set({ answerId: 'a', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false })
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[role="tablist"]')).toBeNull()
    expect(fixture.nativeElement.querySelector('[aria-label="Voir le calendrier"]').disabled).toBe(true)
    expect(fixture.nativeElement.querySelector('[aria-label="Classement"]').disabled).toBe(true)
  })

  it('offers calendar from ranking and returns to ranking from calendar', async () => {
    const days = Array.from({ length: 25 }, (_, i) => ({ day: i + 1, state: i === 0 ? 'played' : i === 1 ? 'today' : 'locked' }))
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ days, priorityResult: null })))
    await fixture.componentInstance.openCalendar()
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[aria-label="Classement"]')).not.toBeNull()
    expect(fixture.nativeElement.querySelector('[data-state="played"]').getAttribute('aria-label')).toContain('résultat en attente')
    expect(fixture.nativeElement.querySelector('[data-state="locked"]').getAttribute('aria-label')).toContain('Verrouillé')
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ priorityResult: null, ranking: { score: 0, rank: null, entries: [] } })))
    await fixture.componentInstance.openRanking()
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[aria-label="Voir le calendrier"]')).not.toBeNull()
  })

  it('describes pending and revealed gifts without relying on color', () => {
    const component = fixture.componentInstance
    component.calendarDays.set([
      { day: 1, state: 'played', outcome: 'pending' },
      { day: 2, state: 'played', outcome: 'correct' },
      { day: 3, state: 'played', outcome: 'incorrect' },
      { day: 4, state: 'past-unplayed' },
      { day: 5, state: 'missing' },
    ])
    component.calendarOpen.set(true)
    fixture.detectChanges()
    const buttons = fixture.nativeElement.querySelectorAll('.advent__calendar-door') as NodeListOf<HTMLButtonElement>
    expect(buttons[0].getAttribute('aria-label')).toContain('résultat en attente')
    expect(buttons[1].getAttribute('aria-label')).toContain('Bonne réponse')
    expect(buttons[1].querySelector('.advent__gift-caption')?.textContent?.trim()).toBe('2')
    expect(buttons[2].getAttribute('aria-label')).toContain('Mauvaise réponse')
    expect(buttons[2].querySelector('.advent__gift-caption')?.textContent?.trim()).toBe('3')
    expect(buttons[3].getAttribute('aria-label')).toContain('Cadeau fermé')
    expect(buttons[4].getAttribute('aria-label')).toContain('Sans contenu')
  })

  it('ignores a calendar response after the component is restarted', async () => {
    let resolve!: (response: Response) => void
    vi.mocked(window.fetch).mockImplementationOnce(() => new Promise<Response>(r => { resolve = r }))
    const pending = fixture.componentInstance.openCalendar()
    const restart = fixture.componentInstance.start()
    resolve(new Response(JSON.stringify({ days: [{ day: 1, state: 'played', outcome: 'correct' }], priorityResult: null })))
    await Promise.all([pending, restart])
    expect(fixture.componentInstance.calendarDays()).toEqual([])
    expect(fixture.componentInstance.calendarOpen()).toBe(false)
    expect(fixture.componentInstance.error()).toBe(false)
  })

  it('clears the previous account and ignores a delayed calendar failure', async () => {
    const auth = TestBed.inject(AuthApiService) as unknown as { sessionUserSignal: WritableSignal<UserSummary | null> }
    const component = fixture.componentInstance
    component.calendarDays.set([{ day: 1, state: 'played', outcome: 'correct' }])
    let reject!: (reason: Error) => void
    vi.mocked(window.fetch).mockImplementationOnce(() => new Promise<Response>((_, r) => { reject = r }))
    const oldRequest = component.openCalendar()
    auth.sessionUserSignal.set({ id: 'new', slug: 'new', email: null, displayName: 'Nouvelle' })
    fixture.detectChanges()
    expect(component.calendarDays()).toEqual([])
    reject(new Error('network'))
    await oldRequest
    await fixture.whenStable()
    expect(component.error()).toBe(false)
    expect(component.calendarDays()).toEqual([])
    expect(component.calendarOpen()).toBe(false)
  })

  it('does not clear loading or show an error when an old request fails during a new session', async () => {
    let rejectOld!: (reason: Error) => void
    let resolveNew!: (response: Response) => void
    vi.mocked(window.fetch).mockImplementationOnce(() => new Promise<Response>((_, reject) => { rejectOld = reject }))
      .mockImplementationOnce(() => new Promise<Response>(resolve => { resolveNew = resolve }))
    const oldRequest = fixture.componentInstance.openCalendar()
    const newRequest = fixture.componentInstance.start()
    rejectOld(new Error('offline'))
    await oldRequest
    expect(fixture.componentInstance.loading()).toBe(true)
    expect(fixture.componentInstance.error()).toBe(false)
    resolveNew(new Response(JSON.stringify({ sessionId: 'fresh', testControls: false })))
    await newRequest
    expect(fixture.componentInstance.error()).toBe(false)
  })

  it('discards a delayed revealed calendar after a simulated date rollback', async () => {
    const component = fixture.componentInstance
    let resolve!: (response: Response) => void
    vi.mocked(window.fetch).mockImplementationOnce(() => new Promise<Response>(r => { resolve = r }))
    const oldRequest = component.openCalendar()
    const rollback = (component as unknown as { enterAt(date: string): Promise<void> }).enterAt('2026-12-01')
    resolve(new Response(JSON.stringify({ days: [{ day: 1, state: 'played', outcome: 'correct' }], priorityResult: null })))
    await Promise.all([oldRequest, rollback])
    expect(component.calendarDays()).toEqual([])
    expect(component.error()).toBe(false)
    expect(component.clockDate()).toBe('2026-12-01')
  })

  it('keeps the calendar visible after an operator changes its simulated day', async () => {
    const component = fixture.componentInstance
    component.testControls.set(true)
    component.clockDate.set('2026-12-02')
    component.calendarOpen.set(true)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ result: null })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ days: [{ day: 1, state: 'past-unplayed' }, { day: 2, state: 'today' }], priorityResult: null })))
    await component.previousDay()
    expect(component.clockDate()).toBe('2026-12-01')
    expect(component.calendarOpen()).toBe(true)
    expect(component.calendarDays()).toHaveLength(2)
  })

  it('opens the gift for an unplayed past day without revealing the false statement', async () => {
    const component = fixture.componentInstance
    component.clockDate.set('2026-12-02')
    component.testControls.set(false); component.testMode.set(false)
    const quiz = { day: 1, name: 'Alex', portrait: '', statements: ['A', 'B', 'C'] }
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ quiz, falseChoice: null, result: null, priorityResult: null })))
      .mockResolvedValueOnce(new Response(JSON.stringify(quiz)))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'available' })))
    await component.openCalendarDay({ day: 1, state: 'past-unplayed' })
    fixture.detectChanges()
    expect(component.lateDiscovery()).toBe(true)
    expect(component.preview()?.day).toBe(1)
    expect(fixture.nativeElement.textContent).not.toContain('anecdote fausse')
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'available', generation: 'fresh' })))
    await component.openDoor()
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('sans gagner de points')
    const call = vi.mocked(window.fetch).mock.calls.find(([url]) => String(url).endsWith('/answer/reconcile'))!
    expect(JSON.parse(String(call[1]?.body))).toEqual({ late: true })
  })

  it('opens a played past day on the personal result without celebration and retains operator replay', async () => {
    const component = fixture.componentInstance
    component.clockDate.set('2026-12-02')
    const result = { answerId: 'answer-one', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    const quiz = { day: 1, name: 'Fictif', portrait: '', genericElf: true, statements: ['A', 'B', 'C'] }
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ quiz, falseChoice: 0, result, priorityResult: null })))
      .mockResolvedValueOnce(new Response(JSON.stringify(quiz)))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'answer-one' })))
      .mockResolvedValueOnce(new Response(JSON.stringify(result)))
    await component.openCalendarDay({ day: 1, state: 'played' })
    fixture.detectChanges()
    expect(component.result()?.answerId).toBe('answer-one')
    expect(component.historicalResult()).toBe(true)
    expect(fixture.nativeElement.querySelector('.advent__confetti')).toBeNull()
    await openTestMenu()
    expect(document.querySelector('[aria-label="Effacer ma réponse et rejouer"]')).not.toBeNull()
    expect(fixture.nativeElement.textContent).not.toContain('Retour au calendrier')
    expect(fixture.nativeElement.querySelector('[aria-label="Voir le calendrier"]')).not.toBeNull()
  })

  it.each([true, false])('opens the ranking from a past result (correct: %s)', async correct => {
    const component = fixture.componentInstance
    component.historicalResult.set(true)
    component.resultContent.set({ day: 1, name: 'Fictif', portrait: '', genericElf: true, statements: ['A', 'B', 'C'] })
    component.result.set({ answerId: 'past', day: 1, selectedChoice: 0, falseChoice: correct ? 0 : 1, correct, responsePoints: correct ? 10 : 0, participationPoints: 1, bonusPoints: 0, totalPoints: correct ? 11 : 1, seen: true })
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain(correct ? 'Bravo, tu as trouvé !' : 'Bien tenté !')
    const button = fixture.nativeElement.querySelector('.advent__reveal button[mat-flat-button]') as HTMLButtonElement
    expect(button.textContent).toContain('Voir le classement')
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ ranking: { score: 1, rank: 1, entries: [] }, priorityResult: null })))
    button.click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('#ranking-title')?.textContent).toContain('Classement')
  })

  it('shows an immediately revealed zero point result after late confirmation', async () => {
    const component = fixture.componentInstance
    component.testControls.set(false); component.testMode.set(false)
    component.clockDate.set('2026-12-02')
    component.lateDiscovery.set(true)
    component.selectedDay.set(1)
    component.quiz.set({ day: 1, name: 'Fictif', portrait: '', genericElf: true, statements: ['A', 'B', 'C'] })
    component.choice.set(0)
    component.answerState.set('available')
    ;(component as any).generation = 'fresh'
    const result = { answerId: 'late', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 0, participationPoints: 0, bonusPoints: 0, totalPoints: 0, seen: true, late: true }
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'available' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', late: true })))
      .mockResolvedValueOnce(new Response(JSON.stringify(result)))
      .mockResolvedValueOnce(new Response(JSON.stringify(component.quiz())))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', late: true })))
      .mockResolvedValueOnce(new Response(JSON.stringify(result)))
    await component.confirm()
    fixture.detectChanges()
    expect(component.result()?.late).toBe(true)
    expect(fixture.nativeElement.textContent).not.toContain('réponse après le jour du quiz')
    expect(fixture.nativeElement.querySelector('.advent__result-title-band .advent__result-points')?.textContent).toContain('+0 points gagnés')
    expect(fixture.nativeElement.querySelector('.advent__reveal button[mat-flat-button]')?.textContent).toContain('Voir le classement')
    expect(fixture.nativeElement.querySelector('.advent__confetti')).toBeNull()
  })

  it('recovers an interrupted late confirmation through reconciliation', async () => {
    const component = fixture.componentInstance
    component.testControls.set(false); component.testMode.set(false); component.clockDate.set('2026-12-02'); component.selectedDay.set(1); component.lateDiscovery.set(true)
    const quiz = { day: 1, name: 'Fictif', portrait: '', genericElf: true, statements: ['A', 'B', 'C'] }
    const result = { answerId: 'late', day: 1, selectedChoice: 0, falseChoice: 1, correct: false, responsePoints: 0, participationPoints: 0, bonusPoints: 0, totalPoints: 0, seen: true, late: true }
    component.quiz.set(quiz); component.choice.set(0); component.answerState.set('available'); (component as any).generation = 'fresh'
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'available' })))
      .mockRejectedValueOnce(new Error('lost confirmation'))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', late: true })))
      .mockResolvedValueOnce(new Response(JSON.stringify(result)))
      .mockResolvedValueOnce(new Response(JSON.stringify(quiz)))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', late: true })))
      .mockResolvedValueOnce(new Response(JSON.stringify(result)))
    await component.confirm()
    expect(component.result()?.answerId).toBe('late')
    expect(component.result()?.responsePoints).toBe(0)
  })

  it('shows the bonus portrait before play and offers the daily quiz first', async () => {
    const component = fixture.componentInstance
    component.calendarOpen.set(true)
    const day = { day: 7, state: 'past-unplayed' as const, portraitName: 'Lou', bonusPortraitName: 'Camille' }
    component.calendarDays.set([day])
    fixture.detectChanges()
    const bonus = fixture.nativeElement.querySelector('.advent__bonus-portrait')
    expect(bonus.getAttribute('aria-label')).toContain('Camille')
    expect(bonus.querySelector('img').getAttribute('src')).toBe('/v1/advent/calendar/portrait/7?bonus=true')
    bonus.click()
    fixture.detectChanges()
    expect(component.selectedBonus()).toBe(false)
    expect(component.bonusPrerequisite()).toEqual(day)
    const daily = vi.spyOn(component, 'openCalendarDay').mockResolvedValue(undefined)
    fixture.nativeElement.querySelector('.advent__bonus-continue').click()
    expect(daily).toHaveBeenCalledWith(day)
  })

  it('opens the available bonus directly from its portrait', async () => {
    const component = fixture.componentInstance
    const play = vi.spyOn(component, 'playBonus').mockResolvedValue(undefined)
    await component.openCalendarBonus({day: 7, state: 'played', bonusState: 'available', bonusPortraitName: 'Camille'})
    expect(play).toHaveBeenCalledOnce()
    expect(component.selectedDay()).toBe(7)
  })

  it('identifies the daily elf and restores the gift if its portrait fails', () => {
    const component = fixture.componentInstance
    component.calendarOpen.set(true)
    component.calendarDays.set([
      { day: 1, state: 'past-unplayed', portraitName: 'Camille' },
      { day: 2, state: 'played', outcome: 'correct', portraitName: 'Lou' },
      { day: 25, state: 'christmas' },
    ])
    fixture.detectChanges()
    const doors = fixture.nativeElement.querySelectorAll('.advent__calendar-door')
    expect(doors[0].getAttribute('aria-label')).toContain('Camille, Quiz à jouer')
    const portrait = doors[0].querySelector('.advent__calendar-portrait')
    expect(portrait.getAttribute('src')).toBe('/v1/advent/calendar/portrait/1')
    expect(doors[1].querySelector('.advent__calendar-portrait')).toBeTruthy()
    expect(doors[2].querySelector('.advent__calendar-portrait')).toBeNull()
    portrait.dispatchEvent(new Event('error'))
    expect(portrait.hidden).toBe(true)
    expect(doors[0].querySelector('.advent__gift-art')).toBeTruthy()
  })

  it('uses open artwork only for recorded answers and keeps a fallback on image failure', () => {
    const component = fixture.componentInstance
    component.calendarOpen.set(true)
    component.calendarDays.set([{ day: 1, state: 'past-unplayed' }, { day: 2, state: 'played', outcome: 'pending' }, { day: 3, state: 'locked' }])
    fixture.detectChanges()
    const images = fixture.nativeElement.querySelectorAll('.advent__gift-art') as NodeListOf<HTMLImageElement>
    expect(images[0].getAttribute('src')).toContain('gift-closed')
    expect(images[1].getAttribute('src')).toContain('gift-open')
    expect(images[2].getAttribute('src')).toContain('gift-closed')
    images[1].dispatchEvent(new Event('error'))
    expect(images[1].hidden).toBe(true)
    expect(images[1].parentElement?.querySelector('.advent__gift-lid')).toBeTruthy()
    expect(images[1].closest('button')?.getAttribute('aria-label')).toContain('2 décembre')
    component.calendarDays.set([{ day: 1, state: 'past-unplayed' }, { day: 2, state: 'past-unplayed' }, { day: 3, state: 'locked' }])
    fixture.detectChanges()
    expect(images[1].getAttribute('src')).toContain('gift-closed')
    images[1].dispatchEvent(new Event('load'))
    expect(images[1].hidden).toBe(false)
  })

  it('distinguishes the current day from earlier played days', async () => {
    const component = fixture.componentInstance
    component.clockDate.set('2026-12-06')
    component.calendarOpen.set(true)
    component.calendarDays.set([{ day: 5, state: 'played' }, { day: 6, state: 'played' }])
    fixture.detectChanges()
    const doors = fixture.nativeElement.querySelectorAll('.advent__calendar-door') as NodeListOf<HTMLButtonElement>
    expect(doors[0].getAttribute('data-today')).toBe('false')
    expect(doors[1].getAttribute('data-today')).toBe('true')
    expect(doors[1].getAttribute('aria-label')).toContain('aujourd’hui')
    component.clockDate.set('2026-12-05')
    fixture.detectChanges()
    expect(doors[0].getAttribute('data-today')).toBe('true')
    expect(doors[1].getAttribute('data-today')).toBe('false')
  })

  it('lets only an operator close one played case without leaving the calendar', async () => {
    const component = fixture.componentInstance
    component.calendarOpen.set(true)
    component.clockDate.set('2026-12-01')
    component.calendarDays.set([{ day: 1, state: 'played' }, { day: 2, state: 'past-unplayed' }, { day: 3, state: 'played' }])
    fixture.detectChanges()
    await openTestMenu()
    expect(document.querySelectorAll('[aria-label="Refermer mon cadeau du jour et effacer ma réponse"]')).toHaveLength(1)
    expect(fixture.nativeElement.querySelector('.advent__calendar-door button')).toBeNull()
    component.testControls.set(false); component.testMode.set(false); fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[aria-label="Actions du mode test"]')).toBeNull()
    component.testControls.set(true); component.testMode.set(true); fixture.detectChanges()
    vi.mocked(window.fetch).mockClear().mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'own-answer' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'cleared' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ days: [{ day: 1, state: 'past-unplayed' }, { day: 2, state: 'past-unplayed' }, { day: 3, state: 'played' }], priorityResult: null })))
    await component.closeCalendarDay()
    fixture.detectChanges()
    const call = vi.mocked(window.fetch).mock.calls.find(([url]) => String(url).endsWith('/1/answer/replay'))!
    expect(JSON.parse(String(call[1]?.body))).toEqual({ replayToken: 'own-answer', close: true })
    expect(component.calendarOpen()).toBe(true)
    expect(component.calendarDays()[0].state).toBe('past-unplayed')
    expect(component.calendarDays()[2].state).toBe('played')
    expect(component.calendarActionMessage()).toContain('case 1 est refermée')
  })

  it('only enables reset for the played exact December date and refuses other dates', async () => {
    const component = fixture.componentInstance
    component.calendarOpen.set(true)
    component.calendarDays.set([{ day: 1, state: 'played' }, { day: 2, state: 'today' }, { day: 24, state: 'played' }])
    for (const date of ['2026-12-02', '2026-12-25', '2027-01-01']) {
      component.clockDate.set(date); fixture.detectChanges()
      expect(fixture.nativeElement.querySelector('[aria-label="Refermer mon cadeau du jour et effacer ma réponse"]')).toBeNull()
      vi.mocked(window.fetch).mockClear()
      await component.closeCalendarDay()
      expect(window.fetch).not.toHaveBeenCalled()
    }
    component.clockDate.set('2026-12-24'); fixture.detectChanges()
    await openTestMenu()
    expect((document.querySelector('[aria-label="Refermer mon cadeau du jour et effacer ma réponse"]') as HTMLButtonElement).disabled).toBe(false)
    component.closingDay.set(24); fixture.detectChanges()
    expect((document.querySelector('[aria-label="Refermer mon cadeau du jour et effacer ma réponse"]') as HTMLButtonElement).disabled).toBe(true)
  })

  it('disables both date arrows during a delayed daily reset and keeps the date', async () => {
    const component = fixture.componentInstance
    component.calendarOpen.set(true); component.clockDate.set('2026-12-10')
    component.calendarDays.set([{ day: 10, state: 'played' }])
    let resolve!: (response: Response) => void
    vi.mocked(window.fetch).mockClear().mockImplementationOnce(() => new Promise<Response>(r => { resolve = r }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'cleared' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ days: [{ day: 10, state: 'today' }], priorityResult: null })))
    const closing = component.closeCalendarDay()
    fixture.detectChanges()
    const previous = fixture.nativeElement.querySelector('[aria-label="Revenir au jour précédent"]') as HTMLButtonElement
    const next = fixture.nativeElement.querySelector('[aria-label="Avancer au jour suivant"]') as HTMLButtonElement
    expect(previous.disabled).toBe(true); expect(next.disabled).toBe(true)
    previous.click(); next.click()
    await component.previousDay(); await component.nextDay()
    expect(component.clockDate()).toBe('2026-12-10')
    expect(vi.mocked(window.fetch)).toHaveBeenCalledTimes(1)
    resolve(new Response(JSON.stringify({ status: 'recorded', replayToken: 'own' })))
    await closing
    expect(component.clockDate()).toBe('2026-12-10')
  })

  it('does not send a replay if the identity changes while obtaining the token', async () => {
    const component = fixture.componentInstance
    component.calendarOpen.set(true); component.clockDate.set('2026-12-01')
    component.calendarDays.set([{ day: 1, state: 'played' }])
    let resolve!: (response: Response) => void
    vi.mocked(window.fetch).mockClear().mockImplementationOnce(() => new Promise<Response>(r => { resolve = r }))
    const closing = component.closeCalendarDay()
    const auth = TestBed.inject(AuthApiService) as unknown as { sessionUserSignal: WritableSignal<UserSummary | null> }
    auth.sessionUserSignal.set({ id: 'other', slug: 'other', email: null, displayName: 'Autre' })
    fixture.detectChanges()
    resolve(new Response(JSON.stringify({ status: 'recorded', replayToken: 'old' })))
    await closing
    expect(vi.mocked(window.fetch).mock.calls.some(([url]) => String(url).endsWith('/answer/replay'))).toBe(false)
  })

  it('refuses a close when the answer changed and reloads the calendar', async () => {
    const component = fixture.componentInstance
    component.calendarOpen.set(true); component.clockDate.set('2026-12-01'); component.calendarDays.set([{ day: 1, state: 'played' }])
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'old' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'stale' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ days: [{ day: 1, state: 'played' }], priorityResult: null })))
    await component.closeCalendarDay()
    expect(component.calendarOpen()).toBe(true)
    expect(component.calendarActionMessage()).toContain('Impossible')
    fixture.detectChanges()
    const feedback = fixture.nativeElement.querySelector('[role="status"][aria-live="polite"].advent__feedback') as HTMLElement
    expect(feedback.textContent).toContain('Impossible de refermer')
    expect(feedback.classList.contains('advent__visually-hidden')).toBe(false)
  })

  it('honors a priority revelation returned while closing a calendar case', async () => {
    const component = fixture.componentInstance
    component.calendarOpen.set(true); component.clockDate.set('2026-12-01'); component.calendarDays.set([{ day: 1, state: 'played' }])
    const result = { answerId: 'other', day: 2, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    const quiz = { day: 2, name: 'Fictif', portrait: '', genericElf: true, statements: ['A', 'B', 'C'] }
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'own' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'priority', priorityResult: result })))
      .mockResolvedValueOnce(new Response(JSON.stringify(quiz)))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'other' })))
      .mockResolvedValueOnce(new Response(JSON.stringify(result)))
    await component.closeCalendarDay()
    expect(component.calendarOpen()).toBe(false)
    expect(component.result()?.answerId).toBe('other')
  })

  it.each(['calendar', 'ranking'])('shows priority revelation above the previous %s view', async previous => {
    const component = fixture.componentInstance
    const result = { answerId: 'priority', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    const quiz = { day: 1, name: 'Fictif', portrait: '', genericElf: true, statements: ['A', 'B', 'C'] }
    component.calendarOpen.set(previous === 'calendar')
    component.rankingOpen.set(previous === 'ranking')
    if (previous === 'ranking') component.ranking.set({ score: 0, rank: null, entries: [] })
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ priorityResult: result })))
      .mockResolvedValueOnce(new Response(JSON.stringify(quiz)))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'priority' })))
      .mockResolvedValueOnce(new Response(JSON.stringify(result)))
    if (previous === 'calendar') await component.openRanking()
    else await component.openCalendar()
    fixture.detectChanges()
    expect(component.calendarOpen()).toBe(false)
    expect(component.rankingOpen()).toBe(false)
    expect(fixture.nativeElement.querySelector('#advent-result-title')).not.toBeNull()
    expect(fixture.nativeElement.querySelector('#advent-calendar-panel')).toBeNull()
    expect(fixture.nativeElement.querySelector('#advent-ranking-panel')).toBeNull()
  })

  it('keeps a future recorded answer neutral without a premature countdown', async () => {
    const component = fixture.componentInstance
    component.testControls.set(true); component.testMode.set(false); component.clockDate.set('2026-12-01')
    component.welcome.set(false); component.loading.set(false)
    const quiz = { day: 3, name: 'Fictif', portrait: '', genericElf: true, statements: ['A', 'B', 'C'] }
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify(quiz)))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'own' })))
      .mockResolvedValueOnce(new Response('', { status: 404 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ date: '2026-12-01', effectiveInstant: '2026-12-01T12:00:00Z', nextMidnight: '2026-12-01T23:00:00Z', simulated: false })))
    await component.openCalendarDay({ day: 3, state: 'played', outcome: 'pending' })
    fixture.detectChanges()
    expect(component.result()).toBeNull()
    expect(component.waiting()).toBe(true)
    expect(fixture.nativeElement.textContent).toContain('après le 3 décembre')
    expect(fixture.nativeElement.querySelector('[role="timer"]')).toBeNull()
  })

  it('keeps future gifts dark but clickable and opens the Christmas recap without changing the date', async () => {
    const component = fixture.componentInstance
    component.testControls.set(true); component.testMode.set(false); component.clockDate.set('2026-12-01')
    component.calendarOpen.set(true); component.welcome.set(false); component.loading.set(false)
    component.calendarDays.set([{ day: 2, state: 'today' }, { day: 25, state: 'christmas' }])
    fixture.detectChanges()
    const future = fixture.nativeElement.querySelector('[data-day="2"]') as HTMLButtonElement
    const christmas = fixture.nativeElement.querySelector('[data-day="25"]') as HTMLButtonElement
    expect(future.disabled).toBe(false); expect(future.getAttribute('data-future')).toBe('true')
    expect(christmas.disabled).toBe(false); expect(christmas.getAttribute('data-future')).toBe('true')
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ ranking: { score: 11, rank: null, entries: [] }, priorityResult: null })))
    await component.openCalendarDay({ day: 25, state: 'christmas' }); fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Joyeux Noël')
    expect(fixture.nativeElement.textContent).toContain('Aperçu provisoire du classement')
    expect(fixture.nativeElement.querySelector('.advent__christmas-personal').textContent).toContain('11 points')
    expect(component.clockDate()).toBe('2026-12-01')
    expect(component.testMode()).toBe(false)
  })

  it('recovers a Christmas confirmation that was committed before the response failed', async () => {
    const component = fixture.componentInstance
    component.clockDate.set('2026-12-25')
    component.matching.set({ status: 'play' })
    const fetch = vi.mocked(window.fetch)
    fetch.mockClear()
    fetch.mockRejectedValueOnce(new TypeError('Network interrupted'))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'waiting', date: '2026-12-25' })))

    await component.refreshChristmasMatching([{ anecdoteId: 'anecdote', portraitId: 'portrait' }])

    expect(fetch.mock.calls.map(([url, options]) => [url, options?.method ?? 'GET'])).toEqual([
      ['/v1/advent/christmas-matching', 'POST'],
      ['/v1/advent/christmas-matching', 'GET'],
    ])
    expect(component.matching()?.status).toBe('waiting')
    expect(component.matchingError()).toBe(false)
  })

  it('keeps the Christmas podium provisional and reloads the board at midnight even while ranking is open', async () => {
    const component = fixture.componentInstance
    vi.useFakeTimers()
    component.testMode.set(false)
    component.clockDate.set('2026-12-25')
    const entry = (name: string, score: number, rank: number) => ({ name, score, rank, mine: false })
    const entries = [entry('Alix', 30, 1), entry('Camille', 25, 2), entry('Lou', 20, 4), entry('Noa', 20, 4), entry('Sacha', 15, 5)]
    let revealed = false
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/christmas-matching')) return Response.json(revealed
        ? { status: 'summary', date: '2026-12-26' }
        : { status: 'summary', date: '2026-12-25', refreshAfterMs: 200 })
      if (url.endsWith('/ranking')) return Response.json({ final: revealed, ranking: { score: 0, rank: null, entries: revealed ? entries : [] } })
      throw new Error(url)
    })

    await component.openCalendarDay({ day: 25, state: 'christmas' })
    expect(component.podiumEntries()).toEqual([])
    await component.openRanking()
    expect(component.rankingOpen()).toBe(true)
    revealed = true
    await vi.advanceTimersByTimeAsync(350)
    expect(component.clockDate()).toBe('2026-12-26')
    expect(component.rankingIsFinal()).toBe(true)
    expect(component.podiumEntries()).toEqual(entries.slice(0, 4))
    expect(component.podiumReason()).toContain('4ᵉ place ex æquo')
  })

  it('fetches a private Christmas portrait with the active session and disables caching', async () => {
    const component = fixture.componentInstance
    const portrait = '/v1/advent/christmas-matching/portraits/053f032a-a7e5-4bab-9320-25fa55ed4bac'
    const fetch = vi.mocked(window.fetch)
    fetch.mockResolvedValueOnce(new Response('portrait', { headers: { 'Content-Type': 'image/png' } }))
    const result = await component.loadChristmasPortrait(portrait, new AbortController().signal)
    expect(result.type).toBe('image/png')
    expect(fetch).toHaveBeenLastCalledWith(portrait, expect.objectContaining({
      credentials: 'include',
      cache: 'no-store',
      headers: expect.objectContaining({ 'X-Advent-Test-Session': 'test-session' }),
    }))
  })

  it('keeps the calendar and offers retry when loading the Christmas score fails', async () => {
    const component = fixture.componentInstance
    component.clockDate.set('2026-12-25'); component.calendarOpen.set(true)
    component.calendarDays.set([{ day: 25, state: 'christmas' }])
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response('', { status: 503 })).mockResolvedValueOnce(new Response('', { status: 503 }))
    await component.openCalendarDay({ day: 25, state: 'christmas' })
    fixture.detectChanges()
    expect(component.calendarOpen()).toBe(true)
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('score de Noël')
    expect([...fixture.nativeElement.querySelectorAll('button')].some((button: any) => button.textContent.includes('Réessayer'))).toBe(true)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'summary' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ranking: { score: 0, rank: null, entries: [] }, priorityResult: null })))
    await component.openCalendarDay({ day: 25, state: 'christmas' })
    fixture.detectChanges()
    expect(component.calendarOpen()).toBe(false)
    expect(fixture.nativeElement.textContent).toContain('Joyeux Noël')
    expect(fixture.nativeElement.querySelector('.advent__podium')).toBeNull()
  })

  it('opens the provisional Christmas recap from private preview', async () => {
    const component = fixture.componentInstance
    component.productionPreview.set(true); component.clockDate.set('2026-12-01')
    component.calendarOpen.set(true); component.welcome.set(false); component.loading.set(false)
    component.calendarDays.set([{ day: 25, state: 'christmas' }])
    fixture.detectChanges()
    const button = fixture.nativeElement.querySelector('[data-day="25"]') as HTMLButtonElement
    expect(button.disabled).toBe(false)
    vi.mocked(window.fetch).mockResolvedValueOnce(Response.json({ status: 'summary' }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ranking: { score: 0, rank: null, entries: [] }, priorityResult: null })))
    button.click()
    await fixture.whenStable(); fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Aperçu provisoire du classement')
    expect(fixture.nativeElement.querySelector('.advent__christmas-confetti')).not.toBeNull()
  })

  it('walks through the private Christmas preview without saving a response', async () => {
    const component = fixture.componentInstance
    component.productionPreview.set(true); component.clockDate.set('2026-12-01')
    component.calendarOpen.set(true); component.welcome.set(false); component.loading.set(false)
    const fetch = vi.mocked(window.fetch)
    fetch.mockClear()
    fetch.mockResolvedValueOnce(Response.json({ status: 'play', date: '2026-12-01' }))
      .mockResolvedValueOnce(Response.json({
        status: 'result', date: '2026-12-01',
        result: { choices: [], solution: [], correctCount: 0, points: 0 },
      }))
      .mockResolvedValueOnce(Response.json({ ranking: { score: 0, rank: null, entries: [] }, final: false }))
    await component.openCalendarDay({ day: 25, state: 'christmas' })
    expect(component.matching()?.status).toBe('play')
    await component.refreshChristmasMatching([{ anecdoteId: 'anecdote', portraitId: 'portrait' }])
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Un dernier mot de Foletto')
    const next = [...fixture.nativeElement.querySelectorAll('button')].find((button: any) => button.textContent.includes('Découvrir mon résultat du 26')) as HTMLButtonElement
    next.click(); fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Les lutins de Noël')
    const continueButton = [...fixture.nativeElement.querySelectorAll('button')].find((button: any) => button.textContent.trim() === 'Continuer') as HTMLButtonElement
    continueButton.click(); fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Joyeux Noël')
    expect(fixture.nativeElement.textContent).toContain('Découvrir le palmarès')
    expect(fixture.nativeElement.querySelector('.advent__podium')).toBeNull()
    expect(fetch.mock.calls.map(([url, options]) => [url, options?.method ?? 'GET'])).toEqual([
      ['/v1/advent/christmas-matching', 'GET'], ['/v1/advent/christmas-matching', 'POST'], ['/v1/advent/ranking', 'GET'],
    ])
    expect(fetch.mock.calls.every(([, options]) => (options?.headers as Record<string, string>)['X-Advent-Preview'] === 'true')).toBe(true)
  })

  it('simulates a player who did not play Christmas without posting a response', async () => {
    const component = fixture.componentInstance
    component.productionPreview.set(true)
    component.christmasPreviewOpen.set(true)
    component.matching.set({ status: 'play' })
    component.preview.set(null)
    component.quiz.set(null)
    component.welcome.set(false)
    component.calendarOpen.set(false)
    component.loading.set(false)
    component.submitting.set(false)
    vi.mocked(window.fetch).mockResolvedValueOnce(Response.json({
      ranking: { score: 0, rank: null, entries: [] }, final: false,
    }))
    await component.skipChristmasPreviewGame()
    fixture.detectChanges()
    expect(component.matching()).toBeNull()
    expect(fixture.nativeElement.textContent).toContain('Découvrir le palmarès')
    expect(vi.mocked(window.fetch).mock.calls.every(([, options]) => options?.method !== 'POST')).toBe(true)
  })

  it('requires a private preview before publication and keeps the file private', () => {
    const component = fixture.componentInstance
    component.clockDate.set('2026-12-26')
    component.calendarOpen.set(true)
    component.loading.set(false)
    component.welcome.set(false)
    component.canPublishAwards.set(true)
    component.testMode.set(false)
    component.productionPreview.set(false)
    component.film.set({ id: 'draft', size: 123, previewed: false })
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.advent__publication').disabled).toBe(true)
    expect(component.awardsVisible()).toBe(false)
    component.canPublishAwards.set(false)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.advent__film')).toBeNull()
  })

  it('loads the private ceremony from the Christmas recap in authorized preview', async () => {
    const component = fixture.componentInstance
    component.productionPreview.set(true)
    component.christmasPreviewOpen.set(true)
    component.christmasResultSeen.set(true)
    component.calendarOpen.set(false)
    component.loading.set(false)
    component.sessionChanged.set(false)
    component.result.set(null)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response('fictional ceremony', {
      headers: { 'Content-Type': 'application/octet-stream' },
    }))
    const bytes = await component.readAwardsPreview(new AbortController().signal)
    expect(new TextDecoder().decode(bytes!)).toBe('fictional ceremony')
    expect(window.fetch).toHaveBeenLastCalledWith('/v1/advent/awards-preview', expect.objectContaining({
      headers: expect.objectContaining({ 'X-Advent-Preview': 'true' }),
      cache: 'no-store',
    }))
    component.productionPreview.set(false)
    await expect(component.readAwardsPreview(new AbortController().signal)).rejects.toThrow()
  })

  it('describes missing cases with an accessible label', () => {
    const component = fixture.componentInstance
    component.calendarOpen.set(true)
    component.calendarDays.set([{ day: 1, state: 'missing' }, { day: 2, state: 'past-unplayed' }])
    fixture.detectChanges()
    const missing = fixture.nativeElement.querySelector('[data-state="missing"]')
    const past = fixture.nativeElement.querySelector('[data-state="past-unplayed"]')
    expect(missing.getAttribute('aria-label')).toContain('Sans contenu')
    expect(missing.querySelector('.advent__gift-caption').textContent.trim()).toBe('1')
    expect(past.querySelector('mat-icon')).toBeNull()
  })

  it('retries a timed-out priority lookup before opening the selected quiz', async () => {
    vi.useFakeTimers()
    vi.mocked(window.fetch).mockReturnValueOnce(new Promise(() => {}))
      .mockResolvedValueOnce(new Response(JSON.stringify({ result: null })))
    const entry = fixture.componentInstance.nextDay()
    await vi.advanceTimersByTimeAsync(10_000)
    await entry
    expect(fixture.componentInstance.preview()?.day).toBe(2)
    expect(vi.mocked(window.fetch).mock.calls.filter(([url]) => String(url).endsWith('/latest-unseen')).length).toBeGreaterThanOrEqual(2)
  })
  it('retries an interrupted response body but not invalid JSON', async () => {
    const request = (fixture.componentInstance as any).requestJson.bind(fixture.componentInstance)
    const interrupted = new Response('{}')
    vi.spyOn(interrupted, 'json').mockRejectedValueOnce(new TypeError('connection lost'))
    vi.mocked(window.fetch).mockClear().mockResolvedValueOnce(interrupted).mockResolvedValueOnce(new Response('{"date":"2026-12-02"}'))
    await expect(request('/v1/advent-test/clock', {})).resolves.toEqual({ date: '2026-12-02' })
    expect(vi.mocked(window.fetch)).toHaveBeenCalledTimes(2)
    vi.mocked(window.fetch).mockClear().mockResolvedValueOnce(new Response('invalid json'))
    await expect(request('/v1/advent-test/clock', {})).rejects.toThrow()
    expect(vi.mocked(window.fetch)).toHaveBeenCalledTimes(1)
  })
  it('does not retry client errors or mutation failures', async () => {
    const request = (fixture.componentInstance as any).requestJson.bind(fixture.componentInstance)
    vi.mocked(window.fetch).mockClear().mockResolvedValueOnce(new Response('', { status: 401 }))
    await expect(request('/v1/advent-test/clock', {})).rejects.toThrow()
    expect(vi.mocked(window.fetch)).toHaveBeenCalledTimes(1)
    vi.mocked(window.fetch).mockClear().mockRejectedValueOnce(new Error('offline'))
    await expect(request('/v1/advent-test/doors/1/answer', { method: 'POST' })).rejects.toThrow()
    expect(vi.mocked(window.fetch)).toHaveBeenCalledTimes(1)
  })
  it('follows the server clock until the operator explicitly selects a simulation', async () => {
    const calls = vi.mocked(window.fetch).mock.calls
    expect(calls.some(([, options]) => (options?.headers as Record<string, string>)?.['X-Advent-Simulated-Date'])).toBe(false)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ date: '2026-12-02' })))
    await fixture.componentInstance.continueAfterResult()
    expect(fixture.componentInstance.clockDate()).toBe('2026-12-02')
    expect(vi.mocked(window.fetch).mock.calls.some(([, options]) => (options?.headers as Record<string, string>)?.['X-Advent-Simulated-Date'])).toBe(false)
    await fixture.componentInstance.nextDay()
    expect(fixture.componentInstance.clockDate()).toBe('2026-12-03')
    expect(vi.mocked(window.fetch).mock.calls.some(([url, options]) => String(url).endsWith('/latest-unseen') && (options?.headers as Record<string, string>)?.['X-Advent-Simulated-Date'] === '2026-12-03')).toBe(true)
  })
  it.each(['priority', 'quiz'])('clears stale content and retries the selected date after %s fails', async failure => {
    expect(fixture.componentInstance.preview()?.day).toBe(1)
    const fallback = vi.mocked(window.fetch).getMockImplementation()!
    let failures = 0
    vi.mocked(window.fetch).mockImplementation((input, init) => {
      const target = failure === 'quiz' ? '/doors/2' : '/results/latest-unseen'
      if (String(input).endsWith(target) && failures++ < 2) return Promise.reject(new Error('network'))
      return fallback(input, init)
    })
    await fixture.componentInstance.nextDay()
    fixture.detectChanges()
    expect(fixture.componentInstance.clockDate()).toBe('2026-12-02')
    expect(fixture.componentInstance.preview()).toBeNull()
    expect(fixture.componentInstance.quiz()).toBeNull()
    expect(fixture.componentInstance.result()).toBeNull()
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull()
    await fixture.componentInstance.retryEntry()
    fixture.detectChanges()
    expect(fixture.componentInstance.error()).toBe(false)
    expect(fixture.componentInstance.preview()?.day).toBe(2)
    const request = vi.mocked(window.fetch).mock.calls.filter(([url]) => String(url).endsWith('/latest-unseen')).at(-1)
    expect((request?.[1]?.headers as Record<string, string>)['X-Advent-Simulated-Date']).toBe('2026-12-02')
  })
  it('does not retain an old revealed result when a date change fails', async () => {
    fixture.componentInstance.result.set({ answerId: 'old', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: true })
    fixture.componentInstance.resultContent.set({ day: 1, name: 'Ancien', portrait: '', genericElf: true, statements: ['A', 'B', 'C'] })
    vi.mocked(window.fetch).mockRejectedValueOnce(new Error('network')).mockRejectedValueOnce(new Error('network'))
    await fixture.componentInstance.nextDay()
    fixture.detectChanges()
    expect(fixture.componentInstance.result()).toBeNull()
    expect(fixture.componentInstance.resultContent()).toBeNull()
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull()
    expect(fixture.nativeElement.textContent).not.toContain('Bravo, tu as trouvé')
  })
  it('does not offer final ranking when the priority lookup fails on Christmas', async () => {
    fixture.componentInstance.clockDate.set('2026-12-24')
    vi.mocked(window.fetch).mockRejectedValueOnce(new Error('network')).mockRejectedValueOnce(new Error('network'))
    await fixture.componentInstance.nextDay()
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull()
    expect(fixture.nativeElement.textContent).not.toContain('Voir le classement')
  })
  it('asks for confirmation before resetting the shared development game', async () => {
    await openTestMenu()
    const trigger = document.querySelector('[aria-label="Réinitialiser toute la partie de test"]') as HTMLButtonElement
    expect(trigger).not.toBeNull()
    trigger.click()
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Toutes les réponses de cette partie seront effacées')
    expect(vi.mocked(window.fetch).mock.calls.some(call => String(call[0]).endsWith('/session/reset'))).toBe(false)
    const cancel = [...fixture.nativeElement.querySelectorAll('button')].find((button: any) => button.textContent.includes('Annuler')) as HTMLButtonElement
    cancel.click()
    fixture.detectChanges()
    expect(fixture.componentInstance.resetConfirm()).toBe(false)
  })
  it('allows advancing through January 15 and stops at the access boundary', async () => {
    fixture.componentInstance.clockDate.set('2026-12-25')
    fixture.detectChanges()
    const next = fixture.nativeElement.querySelector('[aria-label="Avancer au jour suivant"]') as HTMLButtonElement
    expect(next.disabled).toBe(false)
    fixture.componentInstance.clockDate.set('2027-01-14')
    fixture.detectChanges()
    expect(next.disabled).toBe(false)
    fixture.componentInstance.clockDate.set('2027-01-15')
    fixture.detectChanges()
    expect(next.disabled).toBe(true)
  })
  it('opens ranking from the header before answering', async () => {
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[aria-label="Classement"]')).not.toBeNull()
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ priorityResult: null, ranking: { score: 0, rank: null, entries: [] } })))
    await fixture.componentInstance.openRanking()
    expect(fixture.componentInstance.rankingOpen()).toBe(true)
  })
  it('shows the current test ranking and returns keyboard focus', async () => {
    fixture.componentInstance.quiz.set(fixture.componentInstance.preview())
    fixture.componentInstance.answerState.set('recorded')
    fixture.detectChanges()
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ priorityResult: null, ranking: { score: 11, rank: 2, entries: [
      { name: 'Alex', score: 12, rank: 1, mine: false }, { name: 'Camille', score: 11, rank: 2, mine: true },
    ] } })))
    await fixture.componentInstance.openRanking()
    fixture.detectChanges()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(document.activeElement?.id).toBe('ranking-title')
    expect(fixture.nativeElement.textContent).not.toContain('tous les points enregistrés')
    expect(fixture.nativeElement.querySelector('.advent__ranking-me .advent__ranking-person').textContent).toContain('Camille')
    expect(fixture.nativeElement.textContent).toContain('même si ta réponse est fausse')
    expect(fixture.nativeElement.textContent).toContain('10 points supplémentaires')
    fixture.componentInstance.closeRanking(true)
    fixture.detectChanges()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(document.activeElement?.textContent).toContain('Voir le classement')
  })
  it('shows released elf portraits and a fallback when absent or unavailable', () => {
    fixture.componentInstance.ranking.set({ score: 0, rank: null, entries: [
      { name: 'Alex', score: 12, rank: 1, mine: false, elfPortraitUrl: '/v1/advent/ranking/portrait/123' },
      { name: 'Camille', score: 11, rank: 2, mine: false, elfPortraitUrl: null },
    ] })
    fixture.componentInstance.rankingOpen.set(true)
    fixture.detectChanges()
    const portraits = fixture.nativeElement.querySelectorAll('.advent__ranking-portrait')
    expect(portraits[0].querySelector('img')?.getAttribute('src')).toBe('/v1/advent/ranking/portrait/123')
    expect(portraits[0].querySelector('mat-icon')).toBeNull()
    expect(portraits[1].querySelector('img')).toBeNull()
    portraits[0].querySelector('img').dispatchEvent(new Event('error'))
    fixture.detectChanges()
    expect(portraits[0].querySelector('img')).toBeNull()
    expect(portraits[0].querySelector('mat-icon')).not.toBeNull()
  })
  it('opens the calendar from the ranking action', async () => {
    fixture.componentInstance.ranking.set({ score: 0, rank: null, entries: [] })
    fixture.componentInstance.rankingOpen.set(true)
    fixture.detectChanges()
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ priorityResult: null, days: [] })))
    const button = fixture.nativeElement.querySelector('.advent__ranking-action button') as HTMLButtonElement
    expect(button.textContent).toContain('Voir le calendrier')
    button.click()
    await vi.waitFor(() => expect(fixture.componentInstance.calendarOpen()).toBe(true))
    expect(fixture.componentInstance.rankingOpen()).toBe(false)
  })
  it('reports a calendar loading failure from the ranking', async () => {
    fixture.componentInstance.ranking.set({ score: 0, rank: null, entries: [] })
    fixture.componentInstance.rankingOpen.set(true)
    fixture.detectChanges()
    vi.mocked(window.fetch).mockRejectedValueOnce(new Error('Network error'))
    ;(fixture.nativeElement.querySelector('.advent__ranking-action button') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(fixture.componentInstance.error()).toBe(true))
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Impossible de charger le calendrier')
  })
  it('projects a transient fictional ranking with ties and restores the server ranking', () => {
    const component = fixture.componentInstance
    const board = { score: 11, rank: 2, entries: [
      { name: 'Alex', score: 22, rank: 1, mine: false },
      { name: 'Camille', score: 11, rank: 2, mine: true },
      { name: 'Sophie', score: 0, rank: 3, mine: false },
    ] }
    component.ranking.set(board); component.rankingOpen.set(true)
    component.testControls.set(true); component.testMode.set(true)
    component.generateFictionalRanking()
    const projected = component.fictionalRanking()!
    fixture.detectChanges()
    const rows = [...fixture.nativeElement.querySelectorAll('.advent__ranking-list li')] as HTMLElement[]
    rows.forEach((row, index) => {
      expect(row.querySelector('.advent__ranking-position')!.textContent).toContain(String(projected.entries[index].rank))
      expect(row.querySelector('.advent__ranking-score strong')!.textContent).toContain(String(projected.entries[index].score))
    })
    expect(fixture.nativeElement.querySelector('.advent__ranking-summary').textContent).toContain(String(projected.score))
    expect(projected.entries.map(e => e.name).sort()).toEqual(['Alex', 'Camille', 'Sophie'])
    expect(projected.score).toBe(projected.entries.find(e => e.mine)!.score)
    expect(projected.rank).toBe(projected.entries.find(e => e.mine)!.rank)
    const tie = projected.entries.filter(e => projected.entries.filter(other => other.score === e.score).length > 1)
    expect(tie.length).toBeGreaterThanOrEqual(2)
    expect(tie.every(e => e.rank === projected.entries.filter(other => other.score >= e.score).length)).toBe(true)
    expect(component.ranking()).toEqual(board)
    component.generateFictionalRanking()
    expect(component.fictionalRanking()).not.toEqual(projected)
    component.restoreCalculatedRanking()
    expect(component.fictionalRanking()).toBeNull()
    fixture.detectChanges()
    const restoredRows = [...fixture.nativeElement.querySelectorAll('.advent__ranking-list li')] as HTMLElement[]
    restoredRows.forEach((row, index) => {
      expect(row.querySelector('.advent__ranking-position')!.textContent).toContain(String(board.entries[index].rank))
      expect(row.querySelector('.advent__ranking-score strong')!.textContent).toContain(String(board.entries[index].score))
    })
    expect(fixture.nativeElement.querySelector('.advent__ranking-summary').textContent).toContain('11')
    component.generateFictionalRanking()
    component.closeRanking()
    expect(component.fictionalRanking()).toBeNull()
  })
  it('discards the projection when opening the welcome screen', () => {
    const component = fixture.componentInstance
    component.ranking.set({ score: 0, rank: null, entries: [] })
    component.rankingOpen.set(true); component.testControls.set(true); component.testMode.set(true)
    component.generateFictionalRanking()
    expect(component.fictionalRanking()).not.toBeNull()
    component.previewWelcome()
    expect(component.welcome()).toBe(true)
    expect(component.rankingOpen()).toBe(false)
    expect(component.ranking()).toBeNull()
    expect(component.fictionalRanking()).toBeNull()
  })
  it('changes an excluded personal score on repeated zero draws with an empty roster', () => {
    const component = fixture.componentInstance
    component.ranking.set({ score: 0, rank: null, entries: [] })
    component.rankingOpen.set(true); component.testControls.set(true); component.testMode.set(true)
    const random = vi.spyOn(Math, 'random').mockReturnValue(0)
    component.generateFictionalRanking()
    expect(component.fictionalRanking()?.score).toBe(0)
    component.generateFictionalRanking()
    expect(component.fictionalRanking()?.score).toBe(1)
    expect(component.fictionalRanking()?.rank).toBeNull()
    random.mockRestore()
  })
  it('varies tied members and handles a repeated random draw', () => {
    const component = fixture.componentInstance
    component.ranking.set({ score: 0, rank: null, entries: ['A', 'B', 'C'].map(name => ({ name, score: 0, rank: 3, mine: false })) })
    component.rankingOpen.set(true); component.testControls.set(true); component.testMode.set(true)
    const random = vi.spyOn(Math, 'random')
    for (const value of [0.04, 0.12, 0.2, 0, 0, 0.04]) random.mockReturnValueOnce(value)
    component.generateFictionalRanking()
    const first = component.fictionalRanking()!
    expect(first.entries.find(e => e.name === 'A')!.score).toBe(first.entries.find(e => e.name === 'B')!.score)
    for (const value of [0.04, 0.12, 0.2, 0.9, 0.9, 0.04]) random.mockReturnValueOnce(value)
    component.generateFictionalRanking()
    const second = component.fictionalRanking()!
    expect(second.entries.find(e => e.name === 'B')!.score).toBe(second.entries.find(e => e.name === 'C')!.score)
    expect(second.entries.find(e => e.name === 'A')!.score).not.toBe(second.entries.find(e => e.name === 'B')!.score)
    random.mockReturnValue(0)
    component.generateFictionalRanking()
    const repeated = component.fictionalRanking()
    component.restoreCalculatedRanking()
    component.generateFictionalRanking()
    expect(component.fictionalRanking()).not.toEqual(repeated)
    random.mockRestore()
  })
  it('discards a fictional projection on a session conflict', async () => {
    const component = fixture.componentInstance
    component.ranking.set({ score: 0, rank: null, entries: [] })
    component.rankingOpen.set(true); component.testControls.set(true); component.testMode.set(true)
    component.generateFictionalRanking()
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response('', { status: 409 }))
    await component.openCalendar()
    expect(component.sessionChanged()).toBe(true)
    expect(component.fictionalRanking()).toBeNull()
  })
  it('shows no projection controls to ordinary members or before generation', () => {
    const component = fixture.componentInstance
    component.ranking.set({ score: 0, rank: null, entries: [] })
    component.rankingOpen.set(true); component.testControls.set(false); component.testMode.set(false)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[aria-label="Générer un classement fictif"]')).toBeNull()
    expect(fixture.nativeElement.querySelector('.advent__ranking-test-actions')).toBeNull()
    component.testControls.set(true); component.testMode.set(true)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[aria-label="Actions du mode test"]')).not.toBeNull()
    expect(fixture.nativeElement.querySelector('.advent__ranking-test-actions')).toBeNull()
    component.generateFictionalRanking(); fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.advent__ranking-test-actions')).not.toBeNull()
  })
  it('keeps excluded testers unranked and rejects unavailable modes', () => {
    const component = fixture.componentInstance
    component.ranking.set({ score: 11, rank: null, entries: [{ name: 'Alex', score: 0, rank: 1, mine: false }] })
    component.rankingOpen.set(true); component.testControls.set(false); component.testMode.set(true)
    component.generateFictionalRanking()
    expect(component.fictionalRanking()).toBeNull()
    component.testControls.set(true); component.productionPreview.set(true)
    component.generateFictionalRanking()
    expect(component.fictionalRanking()).toBeNull()
    component.productionPreview.set(false); component.generateFictionalRanking()
    expect(component.fictionalRanking()!.rank).toBeNull()
    expect(component.fictionalRanking()!.entries.some(e => e.mine)).toBe(false)
  })
  it('identifies shared ranks without marking unique ranks as ties', () => {
    fixture.componentInstance.ranking.set({ score: 0, rank: 3, entries: [
      { name: 'Alex', score: 11, rank: 1, mine: false },
      { name: 'Camille', score: 0, rank: 3, mine: true },
      { name: 'Sophie', score: 0, rank: 3, mine: false },
    ] })
    fixture.componentInstance.rankingOpen.set(true)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.advent__ranking-summary').textContent).toContain('3 ex æquo')
    const rows = fixture.nativeElement.querySelectorAll('.advent__ranking-list li')
    expect(rows[1].querySelector('.advent__ranking-position').textContent).toContain('3')
    expect(rows[1].querySelector('.advent__ranking-tie').textContent).toContain('ex æquo')
    expect(rows[0].querySelector('.advent__ranking-tie')).toBeNull()
  })
  it('shows a newly eligible priority reveal before the ranking', async () => {
    fixture.componentInstance.quiz.set(fixture.componentInstance.preview())
    fixture.componentInstance.answerState.set('recorded')
    fixture.componentInstance.testControls.set(true)
    fixture.componentInstance.testMode.set(true)
    const result = { answerId: 'new', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    vi.mocked(window.fetch)
      .mockResolvedValueOnce(new Response(JSON.stringify({ priorityResult: result, ranking: null })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ day: 1, name: 'Lutin', portrait: '', statements: ['un', 'deux', 'trois'] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'token' })))
      .mockResolvedValueOnce(new Response(JSON.stringify(result)))
    await fixture.componentInstance.openRanking()
    fixture.detectChanges()
    expect(fixture.componentInstance.rankingOpen()).toBe(false)
    expect(fixture.componentInstance.fictionalRanking()).toBeNull()
    expect(fixture.nativeElement.querySelector('[aria-label="Générer un classement fictif"]')).toBeNull()
    expect(fixture.nativeElement.textContent).toContain('Bravo, tu as trouvé')
  })
  it('shows ranking errors and fences a reset session', async () => {
    fixture.componentInstance.quiz.set(fixture.componentInstance.preview())
    fixture.componentInstance.answerState.set('recorded')
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response('', { status: 409 }))
    await fixture.componentInstance.openRanking()
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('réinitialisée')
    expect(fixture.nativeElement.querySelector('#ranking-title')).toBeNull()
  })
  it('blocks ranking while a priority result is displayed', async () => {
    fixture.componentInstance.result.set({ answerId: 'test', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false })
    vi.mocked(window.fetch).mockClear()
    await fixture.componentInstance.openRanking()
    expect(window.fetch).not.toHaveBeenCalled()
    expect(fixture.componentInstance.rankingOpen()).toBe(false)
  })
  it('shows the usual missing quiz screen without an edit action for an editor', async () => {
    fixture.componentInstance.quizEditing.set(true)
    fixture.componentInstance.editableDays.set([1])
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response('', { status: 404 }))
    await fixture.componentInstance.selectDay(2)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.advent__state[role=status]').textContent).toContain('Il n’y a rien ici')
    expect(fixture.nativeElement.querySelector('#advent-edit-button')).toBeNull()
    expect(fixture.nativeElement.querySelector('#advent-editor-title')).toBeNull()
    expect(fixture.nativeElement.textContent).not.toContain('déconnecte-toi')
  })
  it('reports removal while reconciling or reserving', async () => {
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'unavailable' })))
    await fixture.componentInstance.openDoor()
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Il n’y a rien ici')
    expect(fixture.nativeElement.querySelector('mat-radio-group')).toBeNull()
  })
  it('reports removal during reservation and confirmation', async () => {
    const component = fixture.componentInstance
    await component.openDoor()
    component.choice.set(0)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'unavailable' })))
    await component.confirm()
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Il n’y a rien ici')
    await component.selectDay(1)
    await component.openDoor()
    component.choice.set(0)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'available' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'unavailable' })))
    await component.confirm()
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Il n’y a rien ici')
    expect(fixture.nativeElement.querySelector('mat-radio-group')).toBeNull()
  })

  it('allows recovery when an unseen result has lost its content', async () => {
    fixture.componentInstance.selectedDay.set(2)
    const result = { answerId: 'old', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    vi.mocked(window.fetch).mockImplementation(async input => {
      if (String(input).endsWith('/discovery')) return new Response(JSON.stringify({ discovered: true }))
      if (String(input).endsWith('/session')) return new Response(JSON.stringify({ sessionId: 's', testControls: true }))
      if (String(input).endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-02' }))
      if (String(input).endsWith('/latest-unseen')) return new Response(JSON.stringify({ result }))
      return new Response('', { status: 404 })
    })
    await fixture.componentInstance.start()
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Il n’y a rien ici')
    expect(fixture.componentInstance.selectedDay()).toBe(1)
    await fixture.componentInstance.selectDay(fixture.componentInstance.selectedDay())
    expect(vi.mocked(window.fetch).mock.calls.some(([url]) => String(url) === '/v1/advent/doors/1')).toBe(true)
    expect(fixture.nativeElement.querySelector('[aria-label="Avancer au jour suivant"]')).toBeTruthy()
  })
  it('explains that the operator must reset legacy test answers', async () => {
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ sessionId: 's', transitionRequired: true })))
    await fixture.componentInstance.start()
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('réinitialisées par l’opérateur')
  })

  it('keeps the recorded confirmation neutral with the generic elf', async () => {
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'token' })))
    await fixture.componentInstance.openDoor()
    fixture.detectChanges()
    const status = fixture.nativeElement.querySelector('.advent__recorded') as HTMLElement
    expect(status.textContent).toContain('Ta réponse est enregistrée')
    expect(status.textContent).not.toMatch(/bonne réponse|mauvaise réponse|points|un|deux|trois/i)
    expect(fixture.nativeElement.querySelector('.advent__portrait img')).toBeNull()
    const illustration = fixture.nativeElement.querySelector('.advent__recorded-art img') as HTMLImageElement
    expect(illustration.getAttribute('src')).toBe('/advent/confirmation-scene-v2.png')
    expect(illustration.getAttribute('alt')).toBe('')
    expect(fixture.nativeElement.querySelector('mat-radio-group')).toBeNull()
  })

  it('keeps a late replay neutral when its simulated day has not reached reveal', async () => {
    const component = fixture.componentInstance
    component.testMode.set(true)
    component.clockDate.set('2026-12-01')
    component.selectedDay.set(1)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response('', { status: 404 }))
    await expect((component as any).showLateResult()).resolves.toBeUndefined()
    expect(component.result()).toBeNull()
  })

  it('warns that a same-day late replay earns no points', async () => {
    const component = fixture.componentInstance
    component.testMode.set(true)
    component.clockDate.set('2026-12-01')
    component.selectedDay.set(1)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'available', generation: 'replay-generation', late: true })))
    await component.reconcile()
    expect(component.lateDiscovery()).toBe(true)
    expect(component.answerState()).toBe('available')
  })
  it('returns directly to the acknowledgement for a previously answered day', async () => {
    vi.mocked(window.fetch).mockImplementation(async input => {
      if (String(input).endsWith('/discovery')) return new Response(JSON.stringify({ discovered: true }))
      const url = String(input)
      if (url.endsWith('/session')) return new Response(JSON.stringify({ sessionId: 'test-session', testControls: true }))
      if (url.endsWith('/result')) return new Response('', { status: 404 })
      if (url.endsWith('/1/answer')) return new Response(JSON.stringify({ status: 'recorded', replayToken: 'token' }))
      if (url.endsWith('/answer')) return new Response(JSON.stringify({ status: 'available' }))
      const day = Number(url.split('/').pop())
      return new Response(JSON.stringify({ day, name: 'Lutin', portrait: '', statements: ['un', 'deux', 'trois'] }))
    })
    await fixture.componentInstance.selectDay(2)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.advent__gift')).toBeTruthy()
    await fixture.componentInstance.selectDay(1)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.advent__gift')).toBeNull()
    expect(fixture.nativeElement.textContent).toContain('Ta réponse est enregistrée')
    await openTestMenu()
    expect(document.querySelector('[aria-label="Effacer ma réponse et rejouer"]')).toBeTruthy()
  })

  it('announces loading and a closed quiz through request transitions', async () => {
    let resolvePreview!: (response: Response) => void
    vi.mocked(window.fetch).mockReturnValueOnce(new Promise(resolve => { resolvePreview = resolve }))
    const selection = fixture.componentInstance.selectDay(2)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.advent__loading[role=status]').textContent).toContain('Noël approche')
    resolvePreview(new Response(JSON.stringify({ day: 2, name: 'Lutin', portrait: '', statements: ['un', 'deux', 'trois'] })))
    await selection

    let resolveReconciliation!: (response: Response) => void
    vi.mocked(window.fetch).mockReturnValueOnce(new Promise(resolve => { resolveReconciliation = resolve }))
    const opening = fixture.componentInstance.openDoor()
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.advent__state[role=status]').textContent).toContain('Vérification en cours')
    resolveReconciliation(new Response(JSON.stringify({ status: 'closed' })))
    await opening
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.advent__state[role=status]').textContent).toContain('Ce quiz est fermé')
    expect(fixture.nativeElement.querySelector('mat-radio-group')).toBeNull()
  })

  it('requests the quiz and answer state together and handles a reset during loading', async () => {
    let resolveContent!: (response: Response) => void
    let resolveState!: (response: Response) => void
    vi.mocked(window.fetch).mockImplementation(input => {
      if (String(input).endsWith('/doors/2')) return new Promise(resolve => { resolveContent = resolve })
      if (String(input).endsWith('/doors/2/answer')) return new Promise(resolve => { resolveState = resolve })
      throw new Error('Unexpected request')
    })
    const selection = fixture.componentInstance.selectDay(2)
    expect(resolveContent).toBeTypeOf('function')
    expect(resolveState).toBeTypeOf('function')
    resolveContent(new Response('', { status: 404 }))
    resolveState(new Response('', { status: 409 }))
    await selection
    expect(fixture.componentInstance.sessionChanged()).toBe(true)
    expect(fixture.componentInstance.error()).toBe(true)
    expect(fixture.componentInstance.unavailable()).toBe(false)
  })

  it('opens the selected gift and focuses the fictional quiz', async () => {
    await fixture.componentInstance.selectDay(12)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.advent__date').textContent.trim()).toBe('12 décembre')
    expect(fixture.nativeElement.querySelector('h1').textContent.trim()).toBe('Camille a un défi pour toi')
    expect(fixture.nativeElement.querySelector('h1 .advent__name').textContent).toBe('Camille')
    expect(fixture.nativeElement.querySelector('.advent__gift').getAttribute('aria-label')).toBe('Ouvrir le cadeau du jour 12')
    await fixture.componentInstance.openDoor()
    fixture.detectChanges()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(fixture.nativeElement.textContent).toContain('Camille')
    expect(fixture.nativeElement.querySelector('#quiz-title .advent__name').textContent).toBe('Camille')
    expect(fixture.nativeElement.querySelectorAll('mat-radio-button')).toHaveLength(3)
    expect(document.activeElement?.id).toBe('quiz-title')
  })

  it('highlights only the character name in history titles', () => {
    for (const [name, title, highlighted] of [
      ['Max', 'Les anecdotes de Max', 'Max'],
      ['Angie', 'Les anecdotes d’Angie', 'Angie'],
      ['Lutin de Noël', 'Les anecdotes du lutin de Noël', 'lutin de Noël'],
    ]) {
      fixture.componentInstance.history.set({ quiz: { day: 1, name, portrait: '', statements: [], genericElf: false }, falseChoice: 0, result: null })
      fixture.detectChanges()
      const heading = fixture.nativeElement.querySelector('#history-title')
      expect(heading.textContent.trim()).toBe(title)
      expect(heading.querySelector('.advent__name').textContent).toBe(highlighted)
    }
  })

  it('requires a selection and reconciles an uncertain submission', async () => {
    await fixture.componentInstance.openDoor()
    fixture.detectChanges()
    const component = fixture.componentInstance
    expect(component.answerState()).toBe('available')
    expect(fixture.nativeElement.querySelector('button[mat-flat-button]').disabled).toBe(true)
    component.choice.set(1)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'available', generation: 'test-generation' }), { status: 200 }))
      .mockRejectedValueOnce(new Error('lost response'))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'token' }), { status: 200 }))
    await component.confirm()
    fixture.detectChanges()
    expect(component.answerState()).toBe('recorded')
    expect(fixture.nativeElement.textContent).toContain('Ta réponse est enregistrée')
    expect(fixture.nativeElement.querySelector('mat-radio-group')).toBeNull()
  })
  it('does not focus confirmation after its identity or date context is invalidated', async () => {
    const component = fixture.componentInstance
    await component.openDoor()
    component.choice.set(1)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'available' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'token' })))
    vi.useFakeTimers()
    const focus = vi.fn()
    ;(component as any).recordedStatus = { nativeElement: { focus } }
    await component.confirm()
    ;(component as any).projectionEpoch++
    await vi.runAllTimersAsync()
    expect(focus).not.toHaveBeenCalled()
  })
  it('reconciles again when a new instance opens after a lost response', async () => {
    await fixture.componentInstance.openDoor()
    fixture.componentInstance.choice.set(1)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'available', generation: 'test-generation' }), { status: 200 }))
      .mockRejectedValueOnce(new Error('lost response'))
      .mockRejectedValueOnce(new Error('offline'))
    await fixture.componentInstance.confirm()
    expect(fixture.componentInstance.answerState()).toBe('uncertain')
    const replacement = TestBed.createComponent(AdventTest)
    replacement.detectChanges()
    await replacement.whenStable()
    await new Promise(resolve => setTimeout(resolve, 0))
    await replacement.componentInstance.openDoor()
    expect(replacement.componentInstance.answerState()).toBe('available')
    expect(vi.mocked(window.fetch).mock.calls.at(-1)?.[0]).toBe('/v1/advent/doors/1/answer/reconcile')
    replacement.destroy()
  })
  it('sends the selected option to the selected quiz', async () => {
    fixture.componentInstance.clockDate.set('2026-12-12')
    await fixture.componentInstance.selectDay(12)
    await fixture.componentInstance.openDoor()
    fixture.componentInstance.choice.set(2)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'available', generation: 'test-generation' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'token' }), { status: 200 }))
    await fixture.componentInstance.confirm()
    const [url, options] = vi.mocked(window.fetch).mock.calls.at(-1)!
    expect(url).toBe('/v1/advent/doors/12/answer')
    expect(options?.method).toBe('POST')
    expect(JSON.parse(String(options?.body))).toEqual({ choice: 2, attemptId: expect.any(String) })
  })
  it('recovers from a stalled reconciliation without enabling retry', async () => {
    vi.useFakeTimers()
    vi.mocked(window.fetch).mockReturnValueOnce(new Promise(() => {}))
    const opening = fixture.componentInstance.openDoor()
    await vi.advanceTimersByTimeAsync(10_000)
    await opening
    expect(fixture.componentInstance.answerState()).toBe('uncertain')
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ date: '2026-12-02' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ result: null })))
    await fixture.componentInstance.nextDay()
    expect(fixture.componentInstance.selectedDay()).toBe(2)
  })
  it('reconciles a timed-out answer before allowing another confirmation', async () => {
    await fixture.componentInstance.openDoor()
    fixture.componentInstance.choice.set(1)
    vi.useFakeTimers()
    vi.mocked(window.fetch)
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'available' }), { status: 200 }))
      .mockReturnValueOnce(new Promise(() => {}))
      .mockReturnValueOnce(new Promise(() => {}))
    const confirmation = fixture.componentInstance.confirm()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(fixture.componentInstance.submitting()).toBe(true)
    await vi.advanceTimersByTimeAsync(10_000)
    await confirmation
    expect(fixture.componentInstance.submitting()).toBe(false)
    expect(fixture.componentInstance.answerState()).toBe('uncertain')
    expect(vi.mocked(window.fetch).mock.calls.at(-1)?.[0]).toBe('/v1/advent/doors/1/answer/reconcile')
    const calls = vi.mocked(window.fetch).mock.calls.length
    await fixture.componentInstance.confirm()
    expect(vi.mocked(window.fetch).mock.calls.length).toBe(calls)
  })
  it('recovers when the preview never responds', async () => {
    vi.useFakeTimers()
    const fallback = vi.mocked(window.fetch).getMockImplementation()!
    vi.mocked(window.fetch).mockImplementation((input, init) => String(input).endsWith('/doors/10') ? new Promise(() => {}) : fallback(input, init))
    const selection = fixture.componentInstance.selectDay(10)
    await vi.advanceTimersByTimeAsync(20_000)
    await selection
    expect(fixture.componentInstance.loading()).toBe(false)
    expect(fixture.componentInstance.error()).toBe(true)
  })
  it('moves only the tab date by one day with each arrow', async () => {
    const component = fixture.componentInstance
    await component.nextDay()
    expect(component.clockDate()).toBe('2026-12-02')
    expect(component.selectedDay()).toBe(2)
    await component.previousDay()
    expect(component.clockDate()).toBe('2026-12-01')
    expect(component.selectedDay()).toBe(1)
    expect(vi.mocked(window.fetch).mock.calls.some(([url]) => String(url).includes('/clock/previous-day'))).toBe(false)
  })
  it('re-enters at the previous date and prioritizes its latest unseen reveal', async () => {
    const component = fixture.componentInstance
    const result = { answerId: 'a', day: 2, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    component.clockDate.set('2026-12-04')
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ result })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ day: 2, name: 'Lutin', portrait: '', statements: ['un', 'deux', 'trois'] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'token' })))
      .mockResolvedValueOnce(new Response(JSON.stringify(result)))
    await component.previousDay()
    expect(component.clockDate()).toBe('2026-12-03')
    expect(component.result()?.day).toBe(2)
    expect(component.preview()).toBeNull()
  })

  it('opens the previous date quiz when no unseen result is eligible', async () => {
    const component = fixture.componentInstance
    component.clockDate.set('2026-12-04')
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ result: null })))
    await component.previousDay()
    expect(component.clockDate()).toBe('2026-12-03')
    expect(component.result()).toBeNull()
    expect(component.preview()?.day).toBe(3)
  })

  it('locks selection while the selected preview loads', async () => {
    let resolveFetch!: (response: Response) => void
    vi.mocked(window.fetch).mockReturnValueOnce(new Promise(resolve => { resolveFetch = resolve }))
    const request = fixture.componentInstance.selectDay(10)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.advent__test-actions button').disabled).toBe(true)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response('', { status: 503 }))
    resolveFetch(new Response('', { status: 503 }))
    await request
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy()
    expect(fixture.nativeElement.textContent).toContain('Réessayer')
  })
  it('offers replay from a neutral acknowledgement and resets the choice', async () => {
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'token' }), { status: 200 }))
    await fixture.componentInstance.openDoor()
    fixture.componentInstance.choice.set(1)
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).not.toContain('Quelle affirmation est fausse')
    await openTestMenu()
    const button = document.querySelector('[aria-label="Effacer ma réponse et rejouer"]') as HTMLButtonElement
    expect(button).toBeTruthy()
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'available' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'available', generation: 'new' }), { status: 200 }))
    button.click()
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('ta réponse au quiz bonus seront effacées')
    expect(fixture.componentInstance.answerState()).toBe('recorded')
    await fixture.componentInstance.confirmPersonalReset()
    await fixture.whenStable()
    expect(fixture.componentInstance.answerState()).toBe('available')
    expect(fixture.componentInstance.choice()).toBeNull()
  })
  it('replays the selected day and confirms a fresh choice through a stateful API', async () => {
    let recorded = true
    let token = 'token-before'
    const calls: Array<{ url: string; body: any }> = []
    vi.mocked(window.fetch).mockImplementation(async (input, options) => {
      if (String(input).endsWith('/discovery')) return new Response(JSON.stringify({ discovered: true }))
      const url = String(input)
      const body = options?.body ? JSON.parse(String(options.body)) : null
      calls.push({ url, body })
      if (url.endsWith('/session')) return new Response(JSON.stringify({ sessionId: 'test-session', testControls: true }))
      if (url.endsWith('/result')) return new Response('', { status: 404 })
      if (!url.includes('/answer')) return new Response(JSON.stringify({ day: 12, name: 'Camille', portrait: '', statements: ['un', 'deux', 'trois'] }))
      if (url.endsWith('/replay')) {
        expect(body.replayToken).toBe(token)
        recorded = false
        return new Response(JSON.stringify({ status: 'available' }))
      }
      if (url.endsWith('/reconcile')) return new Response(JSON.stringify(recorded ? { status: 'recorded', replayToken: token } : { status: 'available', generation: 'new-generation' }))
      if (url.endsWith('/reserve')) return new Response(JSON.stringify({ status: 'available' }))
      if (url.endsWith('/answer') && options?.method !== 'POST') return new Response(JSON.stringify(recorded ? { status: 'recorded', replayToken: token } : { status: 'available' }))
      recorded = true
      token = 'token-after'
      return new Response(JSON.stringify({ status: 'recorded', replayToken: token }))
    })
    fixture.componentInstance.clockDate.set('2026-12-12')
    await fixture.componentInstance.selectDay(12)
    await fixture.componentInstance.openDoor()
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('section').getAttribute('aria-labelledby')).toBe('recorded-title')
    await fixture.componentInstance.replay()
    expect(fixture.componentInstance.choice()).toBeNull()
    fixture.componentInstance.choice.set(2)
    await fixture.componentInstance.confirm()
    fixture.detectChanges()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('.advent__recorded'))
    expect(calls.find(call => call.url.endsWith('/replay'))).toEqual({ url: '/v1/advent/doors/12/answer/replay', body: { replayToken: 'token-before' } })
    expect(calls.find(call => call.url.endsWith('/reserve'))?.body.generation).toBe('new-generation')
    expect(calls.at(-1)?.body.choice).toBe(2)
    expect(fixture.componentInstance.answerState()).toBe('recorded')
  })
  it('clears the choice when a replay response is lost', async () => {
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'token' })))
    await fixture.componentInstance.openDoor()
    fixture.componentInstance.choice.set(1)
    vi.mocked(window.fetch).mockRejectedValueOnce(new Error('lost'))
    await fixture.componentInstance.replay()
    expect(fixture.componentInstance.choice()).toBeNull()
    expect(fixture.componentInstance.answerState()).toBe('uncertain')
  })
  it('does not display a recorded state without a replay token', async () => {
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded' })))
    await fixture.componentInstance.openDoor()
    expect(fixture.componentInstance.answerState()).toBe('uncertain')
  })
  it('sends the session fence and leaves a stale session uncertain', async () => {
    await fixture.componentInstance.openDoor()
    const options = vi.mocked(window.fetch).mock.calls.at(-1)?.[1]
    expect(options?.headers).toMatchObject({ 'X-Advent-Test-Session': 'test-session' })
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response('', { status: 409 }))
    await fixture.componentInstance.reconcile()
    expect(fixture.componentInstance.answerState()).toBe('uncertain')
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('La partie de test a été réinitialisée')
    const reload = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(button => button.textContent?.includes('Recharger l’aperçu'))!
    reload.click()
    await fixture.whenStable()
    expect(fixture.componentInstance.sessionChanged()).toBe(false)
    await fixture.componentInstance.openDoor()
    expect(fixture.componentInstance.answerState()).toBe('available')
  })

  it('attaches the session fence to every answer mutation', async () => {
    await fixture.componentInstance.openDoor()
    fixture.componentInstance.choice.set(0)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'available' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'token' })))
    await fixture.componentInstance.confirm()
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ status: 'available' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'available', generation: 'new' })))
    await fixture.componentInstance.replay()
    const mutations = vi.mocked(window.fetch).mock.calls.filter(([, options]) => options?.method === 'POST')
    for (const suffix of ['/answer/reconcile', '/answer/reserve', '/answer', '/answer/replay']) {
      const call = mutations.find(([url]) => String(url).endsWith(suffix))
      expect(call, suffix).toBeDefined()
      expect(call?.[1]?.headers).toMatchObject({ 'X-Advent-Test-Session': 'test-session' })
    }
  })
  it('shows a reveal after leaving an unavailable quiz', async () => {
    const component = fixture.componentInstance
    const result = { answerId: 'answer-one', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    component.unavailable.set(true)
    vi.mocked(window.fetch).mockImplementation(async input => {
      if (String(input).endsWith('/discovery')) return new Response(JSON.stringify({ discovered: true }))
      const url = String(input)
      if (url.endsWith('/next-day')) return new Response(JSON.stringify({ date: '2026-12-02' }))
      if (url.endsWith('/latest-unseen')) return new Response(JSON.stringify({ result }))
      if (url.endsWith('/answer')) return new Response(JSON.stringify({ status: 'recorded', replayToken: 'token' }))
      if (url.endsWith('/result')) return new Response(JSON.stringify(result))
      return new Response(JSON.stringify({ day: 1, name: 'Lutin', portrait: '', statements: ['un', 'deux', 'trois'] }))
    })
    await component.advanceClock()
    fixture.detectChanges()
    expect(component.unavailable()).toBe(false)
    expect(fixture.nativeElement.textContent).toContain('Bravo, tu as trouvé')
  })

  it.each(['2026-12-25'])('shows Christmas and the zero score without requiring participation on %s', async date => {
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ sessionId: 'fiction', testControls: false })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ date })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ discovered: true })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ result: null })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'summary' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ priorityResult: null, ranking: { score: 0, rank: 1, entries: [] } })))
    await fixture.componentInstance.start()
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Joyeux Noël')
    expect(fixture.nativeElement.querySelector('.advent__podium')).toBeNull()
    expect(fixture.nativeElement.querySelector('.advent__santa')).not.toBeNull()
    expect((fixture.nativeElement.querySelector('[aria-label="Voir le calendrier"]') as HTMLButtonElement).disabled).toBe(false)
    expect(fixture.nativeElement.textContent).toContain('Voir le classement')
    expect(fixture.nativeElement.querySelector('mat-radio-group')).toBeNull()
    expect(fixture.nativeElement.querySelector('.advent__gift')).toBeNull()
  })

  it.each([
    { entries: [{ name: 'Moi', score: 30, rank: 1, mine: true }, { name: 'Autre', score: 20, rank: 2, mine: false }], count: 2 },
    { entries: [{ name: 'Autre', score: 30, rank: 1, mine: false }], count: 1 },
    { entries: [{ name: 'Moi', score: 0, rank: 1, mine: true }], count: 0 },
  ])('shows only positive ranked players on the Christmas podium %#', async ({ entries, count }) => {
    const component = fixture.componentInstance
    component.clockDate.set('2026-12-25'); component.quiz.set(null); component.preview.set(null); component.result.set(null)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ priorityResult: null, ranking: { score: 0, rank: null, entries } })))
    await (component as any).loadChristmasScore()
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelectorAll('.advent__podium-place').length).toBe(count)
    expect(fixture.nativeElement.textContent).not.toContain('participation')
    expect(fixture.nativeElement.textContent).toContain('Revenir à HatCast')
  })

  it.each([0, 11])('only thanks the player for a positive personal score %s', async score => {
    const component = fixture.componentInstance
    component.clockDate.set('2026-12-25'); component.quiz.set(null); component.preview.set(null); component.result.set(null)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ priorityResult: null, ranking: { score, rank: null, entries: [] } })))
    await (component as any).loadChristmasScore()
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent.includes('Merci pour ta participation !')).toBe(score > 0)
  })

  it('uses a real fourth-place tie for the participant preview', async () => {
    const component = fixture.componentInstance
    component.testControls.set(true); component.testMode.set(true)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ result: null })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ priorityResult: null, ranking: { score: 0, rank: null, entries: [] } })))
    await component.previewChristmas('participant-tied')
    fixture.detectChanges()
    const board = component.christmasBoard()!
    expect(board.entries[2].score).toBe(board.entries[3].score)
    expect(board.entries[2].rank).toBe(3)
    expect(board.entries[3].rank).toBe(4)
    expect(board.entries[2].tieReason).toBe('NAME')
    expect(fixture.nativeElement.querySelector('.advent__podium-reason').textContent).toContain('ordre alphabétique')
    expect(fixture.nativeElement.textContent).toContain('Merci pour ta participation !')
  })

  it('uses the existing close flow from the Christmas return button', () => {
    const component = fixture.componentInstance
    component.clockDate.set('2026-12-25'); component.quiz.set(null); component.preview.set(null); component.result.set(null)
    component.christmasScore.set(10); component.loading.set(false)
    const close = vi.spyOn(component, 'closeExperience').mockResolvedValue(undefined)
    fixture.detectChanges()
    const button = [...fixture.nativeElement.querySelectorAll('button')].find((item: any) => item.textContent.includes('Revenir à HatCast')) as HTMLButtonElement
    button.click()
    expect(close).toHaveBeenCalledOnce()
  })

  it('opens a Christmas preview from welcome and clears it when returning', async () => {
    const component = fixture.componentInstance
    component.testControls.set(true); component.testMode.set(true); component.welcome.set(true)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ result: null })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ priorityResult: null, ranking: { score: 0, rank: null, entries: [] } })))
    await component.previewChristmas('sole')
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Le podium du Quiz de l’Avent')
    component.previewWelcome()
    expect(component.christmasFixture()).toBeNull()
  })

  it('keeps an early Christmas score provisional and allows return to HatCast', () => {
    const component = fixture.componentInstance
    component.clockDate.set('2026-12-10'); component.christmasPreviewOpen.set(true); component.preview.set(null); component.quiz.set(null); component.welcome.set(false)
    component.christmasScore.set(30); component.christmasVictory.set('sole'); component.loading.set(false)
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Aperçu provisoire du classement')
    expect(fixture.nativeElement.textContent).not.toContain('tu remportes')
    expect(fixture.nativeElement.textContent).toContain('Revenir à HatCast')
  })

  it('shows the personal Christmas score and the server-provided rank', () => {
    const component = fixture.componentInstance
    component.clockDate.set('2026-12-25'); component.welcome.set(false); component.loading.set(false)
    component.quiz.set(null); component.preview.set(null); component.result.set(null); component.calendarOpen.set(false); component.rankingOpen.set(false)
    component.christmasScore.set(0)
    component.christmasBoard.set({ score: 0, rank: 8, entries: [] })
    fixture.detectChanges()
    const personal = fixture.nativeElement.querySelector('.advent__christmas-personal') as HTMLElement
    expect(personal.textContent).toContain('0 points')
    expect(personal.textContent).toContain('8ᵉ')
    component.christmasBoard.set({ score: 0, rank: null, entries: [] })
    fixture.detectChanges()
    expect(personal.textContent).toContain('Non classé')
    expect(personal.textContent).not.toContain('Ta place')
  })

  it('keeps Christmas entry loading until ranking resolves', async () => {
    const component = fixture.componentInstance
    component.testControls.set(true); component.testMode.set(true)
    let resolve!: (response: Response) => void
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ result: null })))
      .mockReturnValueOnce(new Promise<Response>(r => { resolve = r }))
    const pending = component.previewChristmas('sole')
    await vi.waitFor(() => expect(resolve).toBeDefined())
    expect(component.loading()).toBe(true)
    fixture.detectChanges()
    expect((fixture.nativeElement.querySelector('[aria-label="Voir le calendrier"]') as HTMLButtonElement).disabled).toBe(true)
    resolve(new Response(JSON.stringify({ priorityResult: null, ranking: { score: 0, rank: null, entries: [] } })))
    await pending
    expect(component.loading()).toBe(false)
    expect(component.podiumEntries()).toHaveLength(1)
  })

  it('discards a Christmas response after navigation changes', async () => {
    const component = fixture.componentInstance
    let resolve!: (response: Response) => void
    vi.mocked(window.fetch).mockReturnValueOnce(new Promise<Response>(r => { resolve = r }))
    const pending = (component as any).loadChristmasScore()
    component.calendarOpen.set(true)
    resolve(new Response(JSON.stringify({ priorityResult: null, ranking: { score: 30, rank: 1, entries: [{ name: 'Moi', score: 30, rank: 1, mine: true }] } })))
    await expect(pending).rejects.toThrow()
    expect(component.christmasScore()).toBeNull()
    expect(component.christmasBoard()).toBeNull()
    expect(component.christmasVictory()).toBeNull()
  })

  it('does not retain a Christmas outcome across a new session', async () => {
    const component = fixture.componentInstance
    component.christmasScore.set(30); component.christmasVictory.set('sole')
    component.christmasBoard.set({ score: 30, rank: 1, entries: [] })
    await component.start()
    expect(component.christmasBoard()).toBeNull()
    expect(component.christmasScore()).toBeNull()
    expect(component.christmasVictory()).toBeNull()
  })

  it('gives a priority result precedence over a Christmas score', async () => {
    const component = fixture.componentInstance
    const result = { answerId: 'last', day: 24, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    const show = vi.spyOn(component as any, 'showResult').mockImplementation(async () => { component.result.set(result) })
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ priorityResult: result, ranking: null })))
    await (component as any).loadChristmasScore()
    expect(show).toHaveBeenCalledWith(result)
    expect(component.christmasScore()).toBeNull()
  })

  it('discards a Christmas ranking returned for an old account', async () => {
    const component = fixture.componentInstance
    const auth = TestBed.inject(AuthApiService) as unknown as { sessionUserSignal: WritableSignal<UserSummary | null> }
    auth.sessionUserSignal.set({ id: 'first', slug: 'first', email: null, displayName: 'First' })
    let resolve!: (response: Response) => void
    vi.mocked(window.fetch).mockReturnValueOnce(new Promise<Response>(r => { resolve = r }))
    const pending = (component as any).loadChristmasScore()
    auth.sessionUserSignal.set({ id: 'second', slug: 'second', email: null, displayName: 'Second' })
    resolve(new Response(JSON.stringify({ priorityResult: null, ranking: { score: 30, rank: 1, entries: [{ name: 'First', score: 30, rank: 1, mine: true }] } })))
    await expect(pending).rejects.toThrow()
    expect(component.christmasScore()).toBeNull()
    expect(component.christmasBoard()).toBeNull()
    expect(component.christmasVictory()).toBeNull()
  })

  it.each(['sole', 'shared', 'participant', 'participant-tied', 'zero'] as const)('routes the %s test preview through the real Christmas flow', async kind => {
    const component = fixture.componentInstance
    component.testControls.set(true); component.testMode.set(true)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ result: null })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ priorityResult: null, ranking: { score: 5, rank: null, entries: [] } })))
    await component.previewChristmas(kind)
    fixture.detectChanges()
    expect(vi.mocked(window.fetch).mock.calls.at(-2)?.[0]).toContain('/results/latest-unseen')
    expect(vi.mocked(window.fetch).mock.calls.at(-1)?.[0]).toContain('/ranking')
    expect(component.clockDate()).toBe('2026-12-25')
    expect(fixture.nativeElement.textContent).toContain('Aperçu provisoire du classement')
    expect(fixture.nativeElement.querySelectorAll('.advent__podium-place').length).toBe(kind === 'zero' ? 0 : kind === 'sole' ? 1 : kind === 'participant-tied' ? 3 : 2)
    expect(fixture.nativeElement.textContent).toContain('Voir le classement')
  })

  it('keeps the server priority reveal ahead of the test Christmas preview', async () => {
    const component = fixture.componentInstance
    component.testControls.set(true); component.testMode.set(true)
    const result = { answerId: 'last', day: 24, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    const show = vi.spyOn(component as any, 'showResult').mockResolvedValue(undefined)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ result })))
    await component.previewChristmas('sole')
    expect(show).toHaveBeenCalledWith(result)
    expect(component.christmasScore()).toBeNull()
  })

  it('does not allow Christmas fixtures outside authorized test mode', async () => {
    const component = fixture.componentInstance
    component.testMode.set(false); component.testControls.set(false)
    const calls = vi.mocked(window.fetch).mock.calls.length
    await component.previewChristmas('sole')
    expect(vi.mocked(window.fetch).mock.calls.length).toBe(calls)
    expect(component.christmasScore()).toBeNull()
  })

  it('shows the real ranking after a Christmas preview', async () => {
    const component = fixture.componentInstance
    component.testControls.set(true); component.testMode.set(true)
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ result: null })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ priorityResult: null, ranking: { score: 5, rank: null, entries: [] } })))
    await component.previewChristmas('sole')
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ priorityResult: null, ranking: { score: 5, rank: null, entries: [] } })))
    await component.openRanking()
    expect(component.ranking()?.score).toBe(5)
    expect(component.fictionalRanking()?.entries[0].name).toBe('Camille')
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Classement fictif')
    expect(fixture.nativeElement.querySelector('.advent__ranking-list').textContent).toContain('Camille')
    component.closeRanking()
    expect(component.christmasScore()).toBe(5)
    expect(component.christmasVictory()).toBeNull()
    expect(component.christmasFixture()).toBeNull()
  })

  it('clears the podium on mode change and ignores a stale mode response', async () => {
    const component = fixture.componentInstance
    component.christmasBoard.set({ score: 30, rank: 1, entries: [{ name: 'Old', score: 30, rank: 1, mine: true }] })
    component.testControls.set(true); component.testMode.set(true)
    const changing = component.toggleTestMode()
    expect(component.christmasBoard()).toBeNull()
    await changing
    let resolve!: (response: Response) => void
    vi.mocked(window.fetch).mockReturnValueOnce(new Promise<Response>(r => { resolve = r }))
    const pending = (component as any).loadChristmasScore()
    component.testMode.set(true)
    resolve(new Response(JSON.stringify({ priorityResult: null, ranking: { score: 30, rank: 1, entries: [{ name: 'Old', score: 30, rank: 1, mine: true }] } })))
    await expect(pending).rejects.toThrow()
    expect(component.christmasBoard()).toBeNull()
  })

  it('names the podium place whose tie criterion is explained', () => {
    const component = fixture.componentInstance
    component.christmasBoard.set({ score: 0, rank: null, entries: [
      { name: 'Alex', score: 20, rank: 1, mine: false, tieReason: 'CORRECT' },
      { name: 'Lou', score: 20, rank: 2, mine: false, tieReason: 'CORRECT' },
      { name: 'Zoé', score: 10, rank: 3, mine: false, tieReason: 'NAME' },
    ] })
    expect(component.podiumReason()).toContain('1ᵉ place')
    expect(component.podiumReason()).toContain('bonnes réponses')
    expect(component.podiumReason()).not.toContain('alphabétique')
  })

  it('shows Christmas after leaving an unavailable quiz', async () => {
    const component = fixture.componentInstance
    component.unavailable.set(true)
    component.clockDate.set('2026-12-24')
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ result: null })))
    await component.advanceClock()
    fixture.detectChanges()
    expect(component.unavailable()).toBe(false)
    expect(fixture.nativeElement.textContent).toContain('Joyeux Noël')
  })

  it('prioritizes a reveal and acknowledges only after it is rendered', async () => {
    const frames: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { frames.push(callback); return frames.length })
    const result = { answerId: 'answer-one', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    vi.mocked(window.fetch).mockImplementation(async input => {
      if (String(input).endsWith('/discovery')) return new Response(JSON.stringify({ discovered: true }))
      const url = String(input)
      if (url.endsWith('/session')) return new Response(JSON.stringify({ sessionId: 'test-session', testControls: true }))
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-02' }))
      if (url.endsWith('/latest-unseen') || url.endsWith('/result')) return new Response(JSON.stringify(url.endsWith('/result') ? result : { result }))
      if (url.endsWith('/answer')) return new Response(JSON.stringify({ status: 'recorded', replayToken: 'token-one' }))
      if (url.endsWith('/acknowledge')) return new Response(null, { status: 200 })
      return new Response(JSON.stringify({ day: 1, name: 'Lutin', portrait: '', statements: ['un', 'deux', 'trois'] }))
    })
    await fixture.componentInstance.start()
    expect(vi.mocked(window.fetch).mock.calls.some(([url]) => String(url).endsWith('/acknowledge'))).toBe(false)
    document.body.appendChild(fixture.nativeElement)
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Bravo, tu as trouvé')
    expect(fixture.nativeElement.querySelector('.advent__result-points').textContent).toContain('+11 points gagnés')
    for (let i = 0; i < 20 && frames.length; i++) frames.shift()!(0)
    const ack = vi.mocked(window.fetch).mock.calls.find(([url]) => String(url).endsWith('/acknowledge'))!
    expect(JSON.parse(String(ack[1]?.body))).toEqual({ answerId: 'answer-one' })
  })

  it('shows only the points earned today, including participation and bonus', () => {
    const component = fixture.componentInstance
    component.resultContent.set({ day: 1, name: 'Lutin', portrait: '', statements: ['un', 'deux', 'trois'], genericElf: true })
    const result = { answerId: 'a', day: 1, selectedChoice: 0, falseChoice: 1, correct: false, responsePoints: 0, participationPoints: 1, bonusPoints: 0, totalPoints: 42, seen: true }
    component.result.set(result)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.advent__result-points').textContent).toContain('+1 point gagné')
    expect(fixture.nativeElement.querySelector('.advent__reveal-mood img').getAttribute('src')).toBe('/advent/elf-disappointed-v1.png')
    expect(fixture.nativeElement.textContent).not.toContain('42 points')
    component.result.set({ ...result, explanation: 'Explication fictive' })
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Explication fictive')
    component.result.set(result)
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).not.toContain('Explication fictive')
    component.result.set({ ...result, correct: true, falseChoice: 0, responsePoints: 10, bonusPoints: 2 })
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.advent__result-points').textContent).toContain('+13 points gagnés')
    expect(fixture.nativeElement.querySelector('.advent__reveal-mood img').getAttribute('src')).toBe('/advent/elf-celebration-v1.webp')
    expect(fixture.nativeElement.querySelectorAll('.advent__result-answer')).toHaveLength(1)
  })

  it('shows the guest outcome without advertising positive daily or bonus gift points', () => {
    const component = fixture.componentInstance
    component.guestPlay.set(true)
    component.resultContent.set({ day: 1, name: 'Lutin', portrait: '', statements: ['un', 'deux', 'trois'], genericElf: true })
    component.result.set({ answerId: 'guest-answer', day: 1, selectedChoice: 0, falseChoice: 0, correct: true,
      responsePoints: 10, participationPoints: 1, bonusPoints: 2, totalPoints: 18, seen: true,
      explanation: 'Explication fictive', bonusGift: { name: 'Lutin bonus', points: 5 } })
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('#advent-result-title').getAttribute('aria-label')).toBe('Bravo, tu as trouvé !')
    expect(fixture.nativeElement.textContent).toContain('Tu joues hors classement.')
    expect(fixture.nativeElement.textContent).toContain('Explication fictive')
    expect(fixture.nativeElement.querySelector('.advent__result-points')).toBeNull()
    expect(fixture.nativeElement.textContent).not.toContain('5 points du cadeau surprise')
  })

  it('distinguishes the simulated day from the quiz date and continues without advancing', async () => {
    const component = fixture.componentInstance
    component.clockDate.set('2026-12-09')
    component.resultContent.set({ day: 8, name: 'Lutin', portrait: '', statements: ['un', 'deux', 'trois'], genericElf: true })
    component.result.set({ answerId: 'a', day: 8, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: true })
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.advent__reveal .advent__date').textContent).toContain('8 décembre')
    const day = fixture.nativeElement.querySelector('.advent__simulated-day') as HTMLElement
    expect(day.textContent?.trim()).toBe('9 déc.')
    expect(day.getAttribute('aria-label')).toBe('Jour simulé : 9 décembre')
    vi.mocked(window.fetch).mockClear()
    vi.mocked(window.fetch).mockImplementation(async input => {
      if (String(input).endsWith('/discovery')) return new Response(JSON.stringify({ discovered: true }))
      const url = String(input)
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-09' }))
      if (url.endsWith('/session')) return new Response(JSON.stringify({ sessionId: 's', testControls: true }))
      if (url.endsWith('/answer')) return new Response(JSON.stringify({ status: 'available' }))
      return new Response(JSON.stringify({ day: 9, name: 'Lutin du jour', portrait: '', statements: ['un', 'deux', 'trois'], genericElf: true }))
    })
    await component.continueAfterResult()
    fixture.detectChanges()
    expect(component.clockDate()).toBe('2026-12-09')
    expect(component.preview()?.day).toBe(9)
    expect(fixture.nativeElement.querySelector('[aria-label="Ouvrir le cadeau du jour 9"]')).toBeTruthy()
    expect(vi.mocked(window.fetch).mock.calls.some(([url]) => String(url).includes('/clock/next-day'))).toBe(false)
  })

  it('refreshes the shared clock before continuing after a result', async () => {
    const component = fixture.componentInstance
    component.result.set({ answerId: 'a', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false })
    component.clockDate.set('2026-12-02')
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ date: '2026-12-25' })))
    await component.continueAfterResult()
    fixture.detectChanges()
    expect(component.clockDate()).toBe('2026-12-25')
    expect(component.result()).toBeNull()
    expect(fixture.nativeElement.textContent).toContain('Joyeux Noël')
  })

  it('keeps the result visible if refreshing the clock fails', async () => {
    const component = fixture.componentInstance
    component.result.set({ answerId: 'a', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false })
    vi.mocked(window.fetch).mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('offline'))
    await component.continueAfterResult()
    expect(component.result()?.answerId).toBe('a')
    expect(component.error()).toBe(true)
  })

  it('reloads the current preview content after personal deletion', async () => {
    const component = fixture.componentInstance
    component.testMode.set(false); component.productionPreview.set(true); component.selectedDay.set(3)
    component.result.set({ answerId: 'a', day: 3, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: true })
    component.resultContent.set({ day: 3, name: 'Ancien', portrait: 'old', statements: ['un', 'deux', 'trois'], genericElf: false })
    component.answerState.set('recorded'); (component as any).replayToken = 'token'
    const current = { day: 3, name: 'Modifié', portrait: 'new', statements: ['nouveau', 'deux', 'trois'] }
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/replay')) return new Response(JSON.stringify({ status: 'available' }))
      if (url.endsWith('/reconcile')) return new Response(JSON.stringify({ status: 'available', generation: 'new' }))
      return new Response(JSON.stringify(current))
    })
    await component.replay()
    expect(component.quiz()).toEqual(current)
    const read = vi.mocked(window.fetch).mock.calls.find(([url]) => String(url).endsWith('/doors/3'))!
    expect(read[1]?.cache).toBe('no-store')
    expect((read[1]?.headers as Record<string, string>)['X-Advent-Preview']).toBe('true')
  })

  it('reports a failed current-content read after deletion without showing the old quiz or result', async () => {
    const component = fixture.componentInstance
    component.testMode.set(false); component.productionPreview.set(true); component.selectedDay.set(3)
    component.result.set({ answerId: 'a', day: 3, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: true })
    component.resultContent.set({ day: 3, name: 'Ancien', portrait: 'old', statements: ['un', 'deux', 'trois'], genericElf: false })
    component.answerState.set('recorded'); (component as any).replayToken = 'token'
    vi.mocked(window.fetch).mockImplementation(async input => String(input).endsWith('/replay') ? new Response(JSON.stringify({ status: 'available' })) : new Response('', { status: 503 }))
    await component.replay()
    expect(component.result()).toBeNull(); expect(component.quiz()).toBeNull(); expect(component.error()).toBe(true)
    expect(vi.mocked(window.fetch).mock.calls.some(([url]) => String(url).endsWith('/reconcile'))).toBe(false)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[role=alert]')?.textContent).toContain('Ta réponse a été effacée')
    const current = { day: 3, name: 'Modifié', portrait: 'new', statements: ['nouveau', 'deux', 'trois'], genericElf: false }
    vi.mocked(window.fetch).mockImplementation(async input => String(input).endsWith('/answer') ? new Response(JSON.stringify({ status: 'available' })) : new Response(JSON.stringify(current)))
    ;(fixture.nativeElement.querySelector('button.advent__retry-replay') as HTMLButtonElement).click()
    await fixture.whenStable(); fixture.detectChanges()
    expect(component.preview()).toEqual(current)
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeNull()
  })

  it('shows loading rather than a failure while preview content is reloading', async () => {
    const component = fixture.componentInstance
    component.testMode.set(false); component.productionPreview.set(true); component.selectedDay.set(3)
    component.result.set({ answerId: 'a', day: 3, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: true })
    component.answerState.set('recorded'); (component as any).replayToken = 'token'
    let resolveRead!: (response: Response) => void
    const pendingRead = new Promise<Response>(resolve => { resolveRead = resolve })
    vi.mocked(window.fetch).mockImplementation(async input => {
      const url = String(input)
      if (url.endsWith('/replay')) return new Response(JSON.stringify({ status: 'available' }))
      if (url.endsWith('/reconcile')) return new Response(JSON.stringify({ status: 'available', generation: 'new' }))
      return pendingRead
    })
    const replay = component.replay()
    await vi.waitFor(() => expect(component.replayReloading()).toBe(true))
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Chargement du quiz')
    expect(fixture.nativeElement.textContent).not.toContain('n’a pas pu être rechargé')
    resolveRead(new Response(JSON.stringify({ day: 3, name: 'Modifié', portrait: '', statements: ['un', 'deux', 'trois'] })))
    await replay; fixture.detectChanges()
    expect(component.replayReloading()).toBe(false)
    expect(component.replayReloadFailed()).toBe(false)
    expect(component.quiz()?.name).toBe('Modifié')
  })

  it('hides the previous reload failure while retrying', async () => {
    const component = fixture.componentInstance
    component.productionPreview.set(true); component.selectedDay.set(3); component.replayReloadFailed.set(true)
    let resolveRead!: (response: Response) => void
    const pendingRead = new Promise<Response>(resolve => { resolveRead = resolve })
    vi.mocked(window.fetch).mockImplementation(async input => String(input).endsWith('/answer')
      ? new Response(JSON.stringify({ status: 'available' })) : pendingRead)
    const retry = component.retryReplayContent()
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Chargement du quiz')
    expect(fixture.nativeElement.textContent).not.toContain('n’a pas pu être rechargé')
    resolveRead(new Response(JSON.stringify({ day: 3, name: 'Modifié', portrait: '', statements: ['un', 'deux', 'trois'] })))
    await retry; fixture.detectChanges()
    expect(component.replayReloading()).toBe(false)
    expect(component.replayReloadFailed()).toBe(false)
  })

  it('focuses the personal deletion confirmation and restores the preview button on cancel', async () => {
    const component = fixture.componentInstance
    component.testMode.set(false); component.productionPreview.set(true); component.selectedDay.set(3)
    component.result.set({ answerId: 'a', day: 3, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: true })
    component.answerState.set('recorded')
    document.body.appendChild(fixture.nativeElement); fixture.detectChanges()
    const trigger = [...fixture.nativeElement.querySelectorAll('button')].find((button: any) => button.textContent?.includes('Effacer ma réponse et rejouer')) as HTMLButtonElement
    trigger.focus(); trigger.click(); fixture.detectChanges(); await new Promise(resolve => setTimeout(resolve, 0))
    expect(document.activeElement?.id).toBe('advent-personal-reset-title')
    expect(document.activeElement?.textContent).toContain('3 décembre')
    ;(fixture.nativeElement.querySelector('#advent-personal-reset-title + p + button') as HTMLButtonElement).click()
    fixture.detectChanges(); await new Promise(resolve => setTimeout(resolve, 0))
    expect(document.activeElement).toBe(trigger)
  })

  it('uses the revealed answer day and its replay token', async () => {
    const component = fixture.componentInstance
    const result = { answerId: 'a', day: 3, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    vi.mocked(window.fetch).mockImplementation(async (input, options) => {
      if (String(input).endsWith('/discovery')) return new Response(JSON.stringify({ discovered: true }))
      const url = String(input)
      if (url.endsWith('/3/answer/replay')) return new Response(JSON.stringify({ status: 'available' }))
      if (url.endsWith('/reconcile')) return new Response(JSON.stringify({ status: 'available', generation: 'new' }))
      if (url.endsWith('/3/answer')) return new Response(JSON.stringify({ status: 'recorded', replayToken: 'right-token' }))
      if (url.endsWith('/3/result')) return new Response(JSON.stringify(result))
      return new Response(JSON.stringify({ day: 3, name: 'Lutin', portrait: '', statements: ['un', 'deux', 'trois'] }))
    })
    await (component as any).showResult(result)
    fixture.detectChanges()
    await openTestMenu()
    expect(document.querySelector('[aria-label="Effacer ma réponse et rejouer"]')).toBeTruthy()
    await component.replay()
    const call = vi.mocked(window.fetch).mock.calls.find(([url]) => String(url).endsWith('/replay'))!
    expect(String(call[0])).toContain('/doors/3/')
    expect(JSON.parse(String(call[1]?.body))).toEqual({ replayToken: 'right-token' })
    expect(component.result()).toBeNull()
    expect(component.answerState()).toBe('available')
  })

  it('does not display a result after the session changes during content retrieval', async () => {
    const component = fixture.componentInstance
    const result = { answerId: 'a', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ day: 1, name: 'Lutin', portrait: '', statements: ['un', 'deux', 'trois'] })))
      .mockResolvedValueOnce(new Response('', { status: 409 }))
    await expect((component as any).showResult(result)).rejects.toThrow()
    expect(component.result()).toBeNull()
    expect(component.sessionChanged()).toBe(true)
  })

  it('waits for a visible tab before acknowledging a displayed reveal', async () => {
    let visibility: DocumentVisibilityState = 'hidden'
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
    const frames: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { frames.push(callback); return frames.length })
    const result = { answerId: 'a', day: 1, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ day: 1, name: 'Lutin', portrait: '', statements: ['un', 'deux', 'trois'] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'token' })))
      .mockResolvedValueOnce(new Response(JSON.stringify(result)))
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
    await (fixture.componentInstance as any).showResult(result)
    document.body.appendChild(fixture.nativeElement)
    fixture.detectChanges()
    expect(vi.mocked(window.fetch).mock.calls.some(([url]) => String(url).endsWith('/acknowledge'))).toBe(false)
    visibility = 'visible'
    document.dispatchEvent(new Event('visibilitychange'))
    for (let i = 0; i < 20 && frames.length; i++) frames.shift()!(0)
    expect(vi.mocked(window.fetch).mock.calls.some(([url]) => String(url).endsWith('/acknowledge'))).toBe(true)
  })

  it('clears the old quiz on Christmas when advancing without a reveal', async () => {
    await fixture.componentInstance.openDoor()
    fixture.componentInstance.selectedDay.set(24)
    fixture.componentInstance.clockDate.set('2026-12-24')
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ result: null })))
    await fixture.componentInstance.nextDay()
    fixture.detectChanges()
    expect(fixture.componentInstance.quiz()).toBeNull()
    expect(fixture.nativeElement.textContent).toContain('Joyeux Noël')
  })

  it('times out a stalled direct result lookup', async () => {
    vi.useFakeTimers()
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ day: 2, name: 'Lutin', portrait: '', statements: ['un', 'deux', 'trois'] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ sessionId: 'test-session', testControls: true })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'token' })))
      .mockReturnValueOnce(new Promise(() => {}))
    const selection = fixture.componentInstance.selectDay(2)
    await vi.advanceTimersByTimeAsync(10_000)
    await selection
    expect(fixture.componentInstance.loading()).toBe(false)
    expect(fixture.componentInstance.error()).toBe(true)
  })

  it('keeps the reveal when its replay token has become stale', async () => {
    const component = fixture.componentInstance
    const result = { answerId: 'a', day: 3, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ day: 3, name: 'Lutin', portrait: '', statements: ['un', 'deux', 'trois'] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'old-token' })))
      .mockResolvedValueOnce(new Response(JSON.stringify(result)))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded', replayToken: 'new-token' })))
    await (component as any).showResult(result)
    await component.replay()
    expect(component.result()?.answerId).toBe('a')
    expect(component.error()).toBe(true)
    expect(vi.mocked(window.fetch).mock.calls.some(([url]) => String(url).endsWith('/reconcile'))).toBe(false)
  })

  it('advances the shared clock when the forward arrow is on the current day', async () => {
    vi.mocked(window.fetch).mockClear()
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ result: null })))
    await fixture.componentInstance.nextDay()
    expect(vi.mocked(window.fetch).mock.calls.some(([url]) => String(url).endsWith('/clock/next-day'))).toBe(false)
    expect(vi.mocked(window.fetch).mock.calls.some(([url, options]) => String(url).endsWith('/results/latest-unseen') && (options?.headers as Record<string, string>)?.['X-Advent-Simulated-Date'] === '2026-12-02')).toBe(true)
    expect(fixture.componentInstance.selectedDay()).toBe(2)
  })

  it('opens the current day when the clock advances without a reveal', async () => {
    await fixture.componentInstance.openDoor()
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ result: null })))
    await fixture.componentInstance.advanceClock()
    expect(fixture.componentInstance.selectedDay()).toBe(2)
    expect(fixture.componentInstance.quiz()).toBeNull()
    expect(fixture.componentInstance.preview()?.day).toBe(2)
  })

})

describe('Advent member journey', () => {
  let fixture: ComponentFixture<AdventTest>
  beforeEach(async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async (input, options) => {
      if (String(input).endsWith('/discovery')) return new Response(JSON.stringify({ discovered: true }))
      const url = String(input)
      if (url.endsWith('/session')) return new Response(JSON.stringify({ testControls: false, sessionId: 'member-session' }))
      if (url.endsWith('/clock')) return new Response(JSON.stringify({ date: '2026-12-02' }))
      if (url.endsWith('/results/latest-unseen')) return new Response(JSON.stringify({ result: null }))
      if (url.endsWith('/answer/reconcile')) return new Response(JSON.stringify({ status: 'available', generation: 'member-generation' }))
      if (url.endsWith('/answer/reserve')) return new Response(JSON.stringify({ status: 'available' }))
      if (url.endsWith('/answer')) return new Response(JSON.stringify({ status: options?.method === 'POST' ? 'recorded' : 'available' }))
      if (url.endsWith('/ranking')) return new Response(JSON.stringify({ ranking: { score: 0, rank: 2, entries: [{ name: 'Camille', score: 0, rank: 2, mine: true }] }, priorityResult: null }))
      return new Response(JSON.stringify({ day: 2, name: 'Camille', portrait: '', statements: ['un', 'deux', 'trois'] }))
    })
    await TestBed.configureTestingModule({ imports: [AdventTest], providers: [provideRouter([])] }).compileComponents()
    fixture = TestBed.createComponent(AdventTest)
    fixture.detectChanges()
    await fixture.whenStable()
    await new Promise(resolve => setTimeout(resolve, 0))
    fixture.detectChanges()
  })
  afterEach(() => { vi.restoreAllMocks() })
  it('uses the member API with a nonprivileged session and shows only revealed score', async () => {
    expect(fixture.nativeElement.textContent).not.toContain('Mode test')
    expect(fixture.nativeElement.querySelector('[aria-label="Avancer au jour suivant"]')).toBeNull()
    expect(fixture.nativeElement.querySelector('[aria-label="Réinitialiser la partie de développement"]')).toBeNull()
    expect(vi.mocked(window.fetch).mock.calls.every(call => !String(call[0]).includes('advent-test'))).toBe(true)
    await fixture.componentInstance.openDoor()
    fixture.componentInstance.choice.set(0)
    await fixture.componentInstance.confirm()
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Voir le classement')
    await fixture.componentInstance.openRanking()
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain('Ton score actuel : 0 points')
    expect(fixture.nativeElement.textContent).not.toContain('tous les points enregistrés')
  })
  it('reloads a stale ordinary member page with a refreshed game session', async () => {
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response('', { status: 409 }))
    await fixture.componentInstance.openDoor()
    fixture.detectChanges()
    expect(fixture.componentInstance.sessionChanged()).toBe(true)
    const reload = [...fixture.nativeElement.querySelectorAll('button')].find((button: any) => button.textContent.includes('Recharger l’aperçu')) as HTMLButtonElement
    reload.click()
    await fixture.whenStable()
    await new Promise(resolve => setTimeout(resolve, 0))
    fixture.detectChanges()
    expect(fixture.componentInstance.sessionChanged()).toBe(false)
    const clockRequest = vi.mocked(window.fetch).mock.calls.filter(call => String(call[0]).endsWith('/clock')).at(-1)
    expect((clockRequest?.[1]?.headers as Record<string, string>)['X-Advent-Test-Session']).toBe('member-session')
  })
  it.each(['2026-12-25'])('opens the final ranking on %s without an answer', async date => {
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ testControls: false, sessionId: 'member-session' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ date })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ discovered: true })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ result: null })))
      .mockResolvedValueOnce(Response.json({ status: 'summary' }))
      .mockResolvedValueOnce(Response.json({ ranking: { score: 0, rank: 2, entries: [] }, final: false }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ranking: { score: 0, rank: 2, entries: [] }, priorityResult: null })))
    await fixture.componentInstance.start()
    fixture.detectChanges()
    const button = fixture.nativeElement.querySelector('button[mat-flat-button]') as HTMLButtonElement
    expect(button.textContent).toContain('Voir le classement')
    button.click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('#ranking-title')?.textContent).toContain('Classement')
    fixture.componentInstance.closeRanking(true)
    fixture.detectChanges()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(document.activeElement?.textContent).toContain('Voir le classement')
  })
  it('keeps a newly revealable result ahead of the final ranking', async () => {
    const result = { answerId: 'final-answer', day: 24, selectedChoice: 0, falseChoice: 0, correct: true, responsePoints: 10, participationPoints: 1, bonusPoints: 0, totalPoints: 11, seen: false }
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ testControls: false, sessionId: 'member-session' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ date: '2026-12-25' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ discovered: true })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ result: null })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'priority', priorityResult: result })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ day: 24, name: 'Lutin', portrait: '', statements: ['un', 'deux', 'trois'] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'recorded' })))
      .mockResolvedValueOnce(new Response(JSON.stringify(result)))
    await fixture.componentInstance.start()
    await fixture.componentInstance.openRanking()
    fixture.detectChanges()
    expect(fixture.componentInstance.rankingOpen()).toBe(false)
    expect(fixture.nativeElement.textContent).toContain('Bravo, tu as trouvé')
  })

  it('counts only the first playback per opening of the published film', () => {
    const capture = vi.spyOn(TestBed.inject(ProductAnalyticsService), 'captureAdventAwardsFilmStarted')
    const component = fixture.componentInstance
    component.clockDate.set('2026-12-26')
    component.film.set({ id: 'film', size: 123, previewed: true })
    component.awardsPublished.set(true)
    const open = (draft: boolean) => {
      component.openFilm(draft)
      fixture.detectChanges()
      return fixture.nativeElement.querySelector('app-advent-awards-film video') as HTMLVideoElement
    }
    const first = open(false)
    expect(capture).not.toHaveBeenCalled()
    first.dispatchEvent(new Event('playing'))
    first.dispatchEvent(new Event('playing'))
    expect(capture).toHaveBeenCalledTimes(1)
    component.closeFilm()
    fixture.detectChanges()
    open(false).dispatchEvent(new Event('playing'))
    component.closeFilm()
    fixture.detectChanges()
    component.canPublishAwards.set(true)
    component.awardsPublished.set(false)
    open(true).dispatchEvent(new Event('playing'))
    expect(capture).toHaveBeenCalledTimes(2)
  })

  it('publishes and withdraws the ceremony from the calendar', async () => {
    const component = fixture.componentInstance
    component.clockDate.set('2026-12-26')
    component.calendarOpen.set(true)
    component.loading.set(false)
    component.welcome.set(false)
    component.canPublishAwards.set(true)
    component.film.set({ id: 'film', size: 123, previewed: true })
    const fetch = vi.mocked(window.fetch)
    fetch.mockResolvedValueOnce(Response.json({ published: true }))
      .mockResolvedValueOnce(Response.json({ published: false }))
    fixture.detectChanges()
    const command = () => fixture.nativeElement.querySelector('.advent__publication') as HTMLButtonElement
    expect(command().textContent).toContain('Publier le palmarès')
    command().click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(command().textContent).toContain('Retirer le palmarès')
    command().click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(component.awardsVisible()).toBe(false)
    expect(fetch.mock.calls.slice(-2).map(([, options]) => options?.body)).toEqual([
      '{"published":true,"filmId":"film"}', '{"published":false,"filmId":"film"}',
    ])
  })

  it('opens the ranking before publication after Christmas for a member who did not play', async () => {
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(JSON.stringify({ testControls: false, sessionId: 'member-session' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ date: '2027-01-15' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ discovered: true })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ result: null })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ranking: { score: 0, rank: 2, entries: [] }, priorityResult: null })))
    await fixture.componentInstance.start()
    fixture.detectChanges()
    expect(fixture.componentInstance.rankingOpen()).toBe(true)
    const icon = () => fixture.nativeElement.querySelector('[aria-label="Découvrir le palmarès"]')
    expect(icon()).toBeNull()
    fixture.componentInstance.film.set({ id: "film", size: 123, previewed: true })
    fixture.componentInstance.awardsPublished.set(true)
    fixture.detectChanges()
    expect(icon()).not.toBeNull()
    fixture.componentInstance.awardsPublished.set(false)
    fixture.detectChanges()
    expect(icon()).toBeNull()
    expect(fixture.nativeElement.querySelector('.advent__podium')).toBeNull()
  })

  it('records a dismissal before returning to the originating route', async () => {
    const router = TestBed.inject(Router)
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true)
    sessionStorage.setItem('hatcast-advent-return', '/agenda')
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response(null, { status: 204 }))
    await fixture.componentInstance.closeExperience()
    expect(vi.mocked(window.fetch).mock.calls.at(-1)?.[0]).toBe('/v1/advent/entry/dismiss')
    expect(vi.mocked(window.fetch).mock.calls.at(-1)?.[1]?.signal).toBeInstanceOf(AbortSignal)
    expect(navigate).toHaveBeenCalledWith('/agenda')
    expect(sessionStorage.getItem('hatcast-advent-return')).toBeNull()
  })

  it('prevents dismissal while an answer mutation is pending', async () => {
    fixture.componentInstance.submitting.set(true)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[aria-label="Fermer le quiz"]').disabled).toBe(true)
    vi.mocked(window.fetch).mockClear()
    await fixture.componentInstance.closeExperience()
    expect(window.fetch).not.toHaveBeenCalled()
  })

  it('keeps the experience open when dismissal fails and offers an explicit exit', async () => {
    vi.mocked(window.fetch).mockResolvedValueOnce(new Response('', { status: 503 }))
    await fixture.componentInstance.closeExperience()
    fixture.detectChanges()
    expect(fixture.componentInstance.closeError()).toBe(true)
    expect(fixture.nativeElement.textContent).toContain('Quitter sans enregistrer')
  })

})
