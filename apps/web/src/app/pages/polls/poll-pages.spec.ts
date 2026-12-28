import { signal, type Type, type WritableSignal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatDialog } from '@angular/material/dialog'
import { MatSnackBar } from '@angular/material/snack-bar'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router'
import { BehaviorSubject, of } from 'rxjs'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AuthApiService } from '../../core/auth/auth-api.service'
import { MemberInboxBadgeService } from '../../core/inbox/member-inbox-badge.service'
import { ContextSwitcherDataService } from '../../core/navigation/context-switcher-data.service'
import { POLLS_DISABLED_MESSAGE, PollApiError, PollApiService, type PollDetail, type PollGroup, type PollSummary } from '../../core/polls/poll-api.service'
import type { TroupeListItem } from '../../core/troupes/troupe-api.service'
import { TroupeContextService } from '../../core/troupes/troupe-context.service'
import { PollDetailPage } from './poll-detail-page'
import { PollFormPage } from './poll-form-page'
import { PollListPage } from './poll-list-page'
import { pollReturnParams, pollReturnPath } from './poll-page.utils'

const group: TroupeListItem = {
  id: 'group', name: 'La Malice', slug: 'malice', isDemo: false, joinPolicy: 'INVITE_ONLY',
  membership: { id: 'member', displayName: 'Test', status: 'ACTIVE', baselineRole: 'MEMBER', createdAt: '', updatedAt: '' },
  activeMemberCount: 2, upcomingEventCount: 0, creationProfile: 'ASSOCIATION', spectaclesEnabled: false,
}
const target: PollGroup = { id: group.id, name: group.name, slug: group.slug }
const poll: PollDetail = {
  id: 'poll', troupeId: group.id, troupeName: group.name, troupeSlug: group.slug,
  question: 'Quel repas ?', multiple: true, deadline: null, closed: false, answered: false,
  choices: [{ id: 'pizza', label: 'Pizza' }, { id: 'buffet', label: 'Buffet partagé' }],
  myChoiceIds: [], canAnswer: true, canClose: false, canEdit: false, canReopen: false, revision: 0, results: null,
}
const closed: PollDetail = {
  ...poll, closed: true, answered: true, canAnswer: false, myChoiceIds: ['buffet'],
  results: { respondentCount: 2, choices: [{ id: 'pizza', count: 1 }, { id: 'buffet', count: 2 }] },
}

async function setup<T>(component: Type<T>, options: {
  slug?: string; query?: Record<string, string>; targets?: PollGroup[]; detail?: PollDetail; listPolls?: PollSummary[]; mode?: 'edit' | 'reopen'
} = {}) {
  const params = convertToParamMap({ slug: options.slug ?? group.slug, pollId: poll.id })
  const paramMap = new BehaviorSubject(params)
  const api = {
    listTargets: vi.fn().mockResolvedValue(options.targets ?? [target]),
    list: vi.fn().mockResolvedValue({ canCreate: false, polls: options.listPolls ?? [poll, { ...closed, id: 'closed', question: 'Quelle journée ?' }] }),
    create: vi.fn().mockResolvedValue(poll),
    update: vi.fn().mockResolvedValue(poll),
    reopen: vi.fn().mockResolvedValue(poll),
    get: vi.fn().mockResolvedValue(options.detail ?? poll),
    respond: vi.fn().mockResolvedValue({ ...poll, answered: true, myChoiceIds: ['buffet'] }),
    remind: vi.fn().mockResolvedValue({ eligible: 2, sent: 1 }),
    close: vi.fn().mockResolvedValue(closed),
  }
  const refresh = vi.fn().mockResolvedValue({ ok: true })
  const context = {
    load: vi.fn().mockResolvedValue(true),
    resolveTroupeBySlug: vi.fn().mockResolvedValue(group),
    selectTroupe: vi.fn(),
    activeTroupes: signal([group]),
  }
  const snapshot = { paramMap: params, queryParamMap: convertToParamMap(options.query ?? {}), data: { pollEditorMode: options.mode ?? 'create' } }
  await TestBed.configureTestingModule({
    imports: [component, NoopAnimationsModule],
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot, paramMap } },
      { provide: AuthApiService, useValue: { ensureHatcastSession: vi.fn().mockResolvedValue({ ok: true }), sessionUser: () => ({ id: 'my-account', displayName: 'Test' }) } },
      { provide: MemberInboxBadgeService, useValue: { refresh } },
      { provide: PollApiService, useValue: api },
      { provide: TroupeContextService, useValue: context },
      { provide: ContextSwitcherDataService, useValue: { initialized: signal(false), showSwitcher: signal(false), loadError: signal(false) } },
      { provide: MatDialog, useValue: { open: vi.fn().mockReturnValue({ afterClosed: () => of(true) }) } },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
    ],
  }).compileComponents()
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true)
  const fixture = TestBed.createComponent(component)
  fixture.detectChanges()
  await vi.waitFor(() => expect((fixture.componentInstance as unknown as { loading: () => boolean }).loading()).toBe(false))
  fixture.detectChanges()
  await fixture.whenStable()
  const changeSlug = (slug: string) => {
    snapshot.paramMap = convertToParamMap({ slug, pollId: poll.id })
    paramMap.next(snapshot.paramMap)
  }
  return { fixture, api, navigate, refresh, context, changeSlug }
}

function pageText(fixture: ComponentFixture<unknown>): string {
  return (fixture.nativeElement as HTMLElement).textContent ?? ''
}

afterEach(() => {
  TestBed.resetTestingModule()
  globalThis.localStorage?.clear()
})

describe('disabled module access', () => {
  it('removes previously loaded detail and results when a vote is refused', async () => {
    const { fixture, api } = await setup(PollDetailPage)
    api.respond.mockRejectedValueOnce(new PollApiError(403, POLLS_DISABLED_MESSAGE))
    const state = fixture.componentInstance as unknown as { saveResponse: (draft: string[]) => Promise<void> }
    await state.saveResponse(['buffet'])
    fixture.detectChanges()
    expect(pageText(fixture)).toContain(POLLS_DISABLED_MESSAGE)
    expect(pageText(fixture)).not.toContain('Buffet partagé')
  })
})

describe('PollFormPage', () => {
  function formState(fixture: ComponentFixture<PollFormPage>) {
    return fixture.componentInstance as unknown as {
      question: WritableSignal<string>; choices: WritableSignal<string[]>; multiple: WritableSignal<boolean>;
      hasDeadline: WritableSignal<boolean>; deadlineDate: WritableSignal<string>; deadlineTime: WritableSignal<string>;
      publish: () => Promise<void>; goBack: () => void;
    }
  }

  it('creates a consultation in the scoped association independently of seasons', async () => {
    const { fixture, api, navigate, refresh } = await setup(PollFormPage, {
      query: { returnTo: 'season', returnSeasonSlug: '2026', returnView: 'agenda' },
    })
    const state = formState(fixture)
    state.question.set(' Quel repas ? ')
    state.choices.set(['Pizza', 'Buffet partagé'])
    state.hasDeadline.set(true)
    state.deadlineDate.set('2027-01-20')
    state.deadlineTime.set('18:00')
    await state.publish()
    expect(api.create).toHaveBeenCalledWith(group.id, {
      question: 'Quel repas ?', choices: ['Pizza', 'Buffet partagé'], multiple: false,
      deadlineDate: '2027-01-20', deadlineTime: '18:00',
    })
    expect(refresh).toHaveBeenCalledWith({ force: true, preserveBadgeOnError: true })
    expect(navigate).toHaveBeenCalledWith(['/troupes', group.slug, 'sondages', poll.id], {
      queryParams: { returnTo: 'season', returnSeasonSlug: '2026', returnView: 'agenda' }, replaceUrl: true,
    })
  })

  it('blocks direct creation outside authorized groups', async () => {
    const { fixture, api } = await setup(PollFormPage, { slug: 'forbidden' })
    expect(pageText(fixture)).toContain('Tu ne peux pas créer de sondage dans cette association.')
    await formState(fixture).publish()
    expect(api.create).not.toHaveBeenCalled()
  })

  it('re-resolves the writable association when Angular reuses the scoped route', async () => {
    const other: PollGroup = { id: 'group-b', name: 'Autre association', slug: 'autre' }
    const { fixture, api, changeSlug } = await setup(PollFormPage, { targets: [target, other] })
    const state = formState(fixture)
    state.question.set('Brouillon du premier groupe')
    state.choices.set(['Pizza', 'Buffet partagé'])
    changeSlug(other.slug)
    await state.publish()
    expect(api.create).not.toHaveBeenCalled()
    await vi.waitFor(() => expect((fixture.componentInstance as unknown as { loading: () => boolean }).loading()).toBe(false))
    expect(state.question()).toBe('')
    state.question.set('Question du second groupe')
    state.choices.set(['A', 'B'])
    api.create.mockResolvedValueOnce({ ...poll, troupeId: other.id, troupeName: other.name, troupeSlug: other.slug })
    await state.publish()
    expect(api.create).toHaveBeenCalledOnce()
    expect(api.create).toHaveBeenCalledWith(other.id, expect.objectContaining({ question: 'Question du second groupe' }))
  })

  it('prevents duplicates and keeps the draft after failed publication', async () => {
    const { fixture, api } = await setup(PollFormPage)
    const state = formState(fixture)
    state.question.set('Quel repas ?')
    state.choices.set(['Pizza', ' pizza '])
    await state.publish()
    fixture.detectChanges()
    expect(api.create).not.toHaveBeenCalled()
    expect(pageText(fixture)).toContain('choix distincts')
    state.choices.set(['Pizza', 'Buffet partagé'])
    api.create.mockRejectedValueOnce(new PollApiError(400, 'Échéance invalide.'))
    await state.publish()
    fixture.detectChanges()
    expect(pageText(fixture)).toContain('Échéance invalide.')
    expect(state.question()).toBe('Quel repas ?')
    expect(state.choices()).toEqual(['Pizza', 'Buffet partagé'])
  })
})

describe('Poll management form', () => {
  it('updates stable choices and leaves the counted choice protected from removal', async () => {
    const details = {
      ...poll, canEdit: true, canClose: true,
      choices: [...poll.choices, { id: 'salad', label: 'Salade' }],
      results: { respondentCount: 1, choices: [{ id: 'pizza', count: 1 }, { id: 'buffet', count: 0 }, { id: 'salad', count: 0 }] },
      revision: 3,
    }
    const { fixture, api, navigate } = await setup(PollFormPage, { mode: 'edit', detail: details })
    expect(pageText(fixture)).toContain('Modifier le sondage')
    const state = fixture.componentInstance as unknown as {
      question: WritableSignal<string>; choices: WritableSignal<string[]>
      removeChoice(index: number): void; updateChoice(index: number, value: string): void
      addChoice(): void; publish(): Promise<void>; canLeaveEditor(): boolean | Promise<boolean>
    }
    expect(state.canLeaveEditor()).toBe(true)
    state.removeChoice(0)
    expect(state.choices()).toHaveLength(3)
    state.removeChoice(2)
    state.question.set('Quel dîner ?')
    state.updateChoice(0, 'Pizzas')
    state.addChoice()
    state.updateChoice(2, 'Dessert')
    await state.publish()
    expect(api.update).toHaveBeenCalledWith(group.id, poll.id, {
      question: 'Quel dîner ?', choices: [{ id: 'pizza', label: 'Pizzas' }, { id: 'buffet', label: 'Buffet partagé' }, { id: null, label: 'Dessert' }],
      deadlineDate: null, deadlineTime: null, revision: 3,
    })
    expect(navigate).toHaveBeenCalled()
  })

  it('reopens a closed poll without retaining an expired deadline', async () => {
    const { fixture, api } = await setup(PollFormPage, {
      mode: 'reopen', detail: { ...closed, canReopen: true, deadline: '2021-01-01T10:00:00Z', revision: 4 },
    })
    expect(pageText(fixture)).toContain('Réouvrir le sondage')
    expect(fixture.nativeElement.querySelector('input[type=date]')).toBeNull()
    await (fixture.componentInstance as unknown as { publish(): Promise<void> }).publish()
    expect(api.reopen).toHaveBeenCalledWith(group.id, poll.id, { deadlineDate: null, deadlineTime: null, revision: 4 })
  })
})

describe('PollDetailPage', () => {
  function detailState(fixture: ComponentFixture<PollDetailPage>) {
    return fixture.componentInstance as unknown as {
      selected: WritableSignal<string[]>; toggleChoice: (id: string, checked: boolean) => Promise<void>;
      selectChoice: (id: string) => Promise<void>; clearResponse: () => Promise<void>;
      confirmClose: () => Promise<void>
    }
  }

  it('renders multiple choices without premature results and refreshes the inbox after voting', async () => {
    const { fixture, api, refresh, navigate } = await setup(PollDetailPage, { query: { returnTo: 'accueil' } })
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('mat-checkbox')).toHaveLength(2)
    expect(pageText(fixture)).not.toContain('Résultats')
    expect(fixture.nativeElement.querySelectorAll('app-availability-poll-row')).toHaveLength(2)
    const summary = fixture.nativeElement.querySelector('app-agenda-poll-card article')
    expect(summary.querySelector('img')?.getAttribute('src')).toBe('/img/sondage.jpg')
    expect(summary.textContent).toContain('Sans échéance')
    expect(summary.textContent).toContain('À répondre')
    expect(fixture.nativeElement.querySelector('app-response-counts')).toBeNull()
    expect(fixture.nativeElement.querySelector('mat-progress-bar')).toBeNull()
    const state = detailState(fixture)
    await state.toggleChoice('buffet', true)
    expect(api.respond).toHaveBeenCalledWith(group.id, poll.id, ['buffet'], 0)
    expect(refresh).toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
    api.respond.mockResolvedValueOnce(poll)
    await state.toggleChoice('buffet', false)
    expect(api.respond).toHaveBeenLastCalledWith(group.id, poll.id, [], 0)
    expect(state.selected()).toEqual([])
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('reloads a poll closed concurrently and hides its submit action', async () => {
    const { fixture, api } = await setup(PollDetailPage)
    const state = detailState(fixture)
    api.respond.mockRejectedValueOnce(new PollApiError(409, 'Clôturé'))
    api.get.mockResolvedValueOnce(closed)
    await state.toggleChoice('pizza', true)
    fixture.detectChanges()
    expect(pageText(fixture)).toContain('Aucune nouvelle réponse ne peut être enregistrée')
    expect(pageText(fixture)).toContain('Résultats')
    expect(pageText(fixture)).toContain('50 %')
    expect(pageText(fixture)).toContain('100 %')
    expect(fixture.nativeElement.querySelectorAll('app-response-counts .event-dispos__count')).toHaveLength(2)
    expect(fixture.nativeElement.querySelector('app-availability-poll-row app-user-avatar')).toBeNull()
    expect(pageText(fixture)).not.toContain('Enregistrer ma réponse')
  })

  it('shows named voters for a choice while the poll is open and expands their names', async () => {
    const { fixture } = await setup(PollDetailPage, {
      detail: {
        ...poll,
        results: { respondentCount: 2, choices: [
          { id: 'pizza', count: 2, voters: [
            { userId: 'other-1', displayName: 'Camille' }, { userId: 'other-2', displayName: 'Léa' },
          ] },
          { id: 'buffet', count: 0, voters: [] },
        ] },
      },
    })
    expect(pageText(fixture)).toContain('Résultats')
    const row = fixture.nativeElement.querySelector('app-availability-poll-row')
    expect(row.querySelectorAll('.poll-row__avatars app-user-avatar')).toHaveLength(2)
    const trigger = row.querySelector('.poll-row__stats-trigger')
    trigger.click()
    fixture.detectChanges()
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(row.querySelector('.poll-row__pool').textContent).toContain('Camille')
    expect(row.querySelector('.poll-row__pool').textContent).toContain('Léa')
  })

  it('ranks result tiles by count, preserves equal ranks and allows horizontal scrolling', async () => {
    const choices = [
      { id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' },
      { id: 'd', label: 'D' }, { id: 'e', label: 'E' }, { id: 'f', label: 'F' },
    ]
    const results = {
      respondentCount: 6,
      choices: [{ id: 'a', count: 0 }, { id: 'b', count: 4 }, { id: 'c', count: 6 },
        { id: 'd', count: 6 }, { id: 'e', count: 2 }, { id: 'f', count: 0 }],
    }
    const { fixture } = await setup(PollDetailPage, { detail: { ...poll, choices, results } })
    const container = fixture.nativeElement.querySelector('.event-dispos__counts--ranked')
    const tiles = Array.from(container.querySelectorAll('.event-dispos__count')) as HTMLElement[]
    expect(tiles.map(tile => tile.querySelector('span')?.textContent)).toEqual(['C', 'D', 'B', 'E', 'A', 'F'])
    expect(tiles.map(tile => Math.round(parseFloat(tile.style.getPropertyValue('--result-strength'))))).toEqual([100, 100, 33, 33, 100, 100])
    expect(tiles[0].classList.contains('event-dispos__count--rank-upper')).toBe(true)
    expect(tiles.at(-1)?.classList.contains('event-dispos__count--rank-lower')).toBe(true)
    expect(container.getAttribute('tabindex')).toBe('0')
  })

  it('uses neutral tiles when all choices are tied, including zero responses', async () => {
    const { fixture } = await setup(PollDetailPage, {
      detail: { ...poll, results: { respondentCount: 0, choices: [] } },
    })
    const tiles = fixture.nativeElement.querySelectorAll('.event-dispos__count')
    expect(tiles).toHaveLength(2)
    for (const tile of tiles) {
      expect(tile.classList.contains('event-dispos__count--rank-upper')).toBe(false)
      expect(tile.classList.contains('event-dispos__count--rank-lower')).toBe(false)
    }
  })

  it('optimistically changes the selected choice, serializes writes and restores the acknowledged vote on failure', async () => {
    const { fixture, api } = await setup(PollDetailPage)
    const state = detailState(fixture)
    let resolve!: (value: PollDetail) => void
    api.respond.mockReturnValueOnce(new Promise<PollDetail>(done => { resolve = done }))
    const saving = state.toggleChoice('pizza', true)
    expect(state.selected()).toEqual(['pizza'])
    await state.toggleChoice('buffet', true)
    expect(api.respond).toHaveBeenCalledTimes(1)
    resolve({ ...poll, answered: true, myChoiceIds: ['pizza'] })
    await saving
    api.respond.mockRejectedValueOnce(new Error('Connexion impossible'))
    await state.toggleChoice('buffet', true)
    fixture.detectChanges()
    expect(state.selected()).toEqual(['pizza'])
    expect(pageText(fixture)).toContain('Connexion impossible')
  })

  it('confirms reminders and shows the delivery count on an open poll', async () => {
    const { fixture, api } = await setup(PollDetailPage, {
      detail: { ...poll, canClose: true, results: { respondentCount: 0, choices: [] } },
    })
    const button = fixture.nativeElement.querySelector('.poll-reminder') as HTMLButtonElement
    button.click()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(api.remind).toHaveBeenCalledWith(group.id, poll.id, 0)
    expect(pageText(fixture)).toContain('Relances envoyées à 1 sur 2')
  })

  it('uses a radio group for a single choice and closes after confirming', async () => {
    const { fixture, api } = await setup(PollDetailPage, {
      detail: { ...poll, multiple: false, canClose: true, results: { respondentCount: 0, choices: [] } },
    })
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('mat-radio-button')).toHaveLength(2)
    const state = detailState(fixture)
    api.respond.mockResolvedValueOnce({ ...poll, multiple: false, answered: true, myChoiceIds: ['pizza'], canClose: true })
    await state.selectChoice('pizza')
    expect(api.respond).toHaveBeenCalledWith(group.id, poll.id, ['pizza'], 0)
    await state.confirmClose()
    fixture.detectChanges()
    expect(api.close).toHaveBeenCalledWith(group.id, poll.id, 0)
    expect(pageText(fixture)).toContain('Le sondage est clôturé.')
    expect(pageText(fixture)).not.toContain('Clôturer le sondage')
  })
})

describe('PollListPage', () => {
  it('refreshes list and inbox at an open poll deadline without clearing the list', async () => {
    const timeout = vi.spyOn(globalThis, 'setTimeout')
    try {
      const deadline = new Date(Date.now() + 60_000).toISOString()
      const { fixture, api, refresh } = await setup(PollListPage, {
        listPolls: [{ ...poll, deadline }],
      })
      const scheduled = timeout.mock.calls.find(([, delay]) => typeof delay === 'number' && delay > 55_000 && delay <= 60_000)
      expect(scheduled).toBeDefined()
      api.list.mockResolvedValueOnce({ canCreate: false, polls: [{ ...closed, deadline }] })
      const callback = scheduled?.[0]
      if (typeof callback !== 'function') throw new Error('Deadline callback missing')
      callback()
      await vi.waitFor(() => {
        fixture.detectChanges()
        expect(pageText(fixture)).toContain('Consulter les résultats')
      })
      expect(refresh).toHaveBeenCalledWith({ force: true, preserveBadgeOnError: true })
      expect(pageText(fixture)).not.toContain('Chargement des sondages')
      fixture.destroy()
    } finally {
      timeout.mockRestore()
    }
  })

  it('separates ongoing and closed polls and hides unauthorized creation', async () => {
    const { fixture } = await setup(PollListPage)
    const text = pageText(fixture)
    expect(text).toContain('En cours')
    expect(text).toContain('À répondre')
    expect(text).toContain('Clôturés')
    expect(text).toContain('Consulter les résultats')
    expect(text).not.toContain('Nouveau sondage')
  })
})

describe('Poll return navigation', () => {
  it('retains the original season view and ignores arbitrary destinations', () => {
    const query = convertToParamMap({ returnTo: 'season', returnSeasonSlug: '2026', returnView: 'history' })
    expect(pollReturnPath(query, 'malice')).toEqual(['/saison', 'malice', '2026'])
    expect(pollReturnParams(query)).toEqual({ view: 'history' })
    expect(pollReturnParams(convertToParamMap({ returnTo: 'season', returnView: 'unknown' }))).toEqual({})
    expect(pollReturnPath(convertToParamMap({ returnTo: '//example.net' }), 'malice')).toEqual(['/troupes', 'malice', 'sondages'])
  })
})
