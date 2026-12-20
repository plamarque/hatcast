import { TestBed } from '@angular/core/testing'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { MatSnackBar } from '@angular/material/snack-bar'
import { describe, expect, it, vi } from 'vitest'

import { AvailabilityApiService } from '../../core/availability/availability-api.service'
import { ProductAnalyticsService } from '../../core/analytics/product-analytics.service'
import { ROLE_TEMPLATES } from '../../core/events/event-types'
import { ChanceBreakdownService } from '../composition/chance-breakdown.service'
import { AvailabilityPoll } from './availability-poll'
import { AvailabilityPersistService } from './availability-persist.service'

const mockSummary = {
  eventId: 'event-1',
  roleSlots: ROLE_TEMPLATES.cabaret,
  participants: [
    {
      participantId: 'p1',
      userId: 'user-1',
      displayName: 'Patrice',
      avatarUrl: null,
      status: 'unknown' as const,
      roleKeys: [],
      comment: null,
    },
    {
      participantId: 'p2',
      userId: 'user-2',
      displayName: 'Alex',
      avatarUrl: null,
      status: 'available' as const,
      roleKeys: ['player'],
      comment: null,
    },
  ],
  roles: [
    {
      roleKey: 'player',
      requiredCount: 12,
      candidates: [
        { participantId: 'p2', displayName: 'Alex', avatarUrl: null, chancePercent: null },
      ],
    },
    {
      roleKey: 'volunteer',
      requiredCount: 4,
      candidates: [],
    },
  ],
}

async function setupPoll(options: {
  subjectId?: string
  proxyMode?: boolean
  readOnly?: boolean
  initialStatus?: 'available' | 'unavailable' | 'unknown'
  initialRoleKeys?: string[]
} = {}) {
  const setMyAvailability = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    data: { status: 'available', roleKeys: ['player'], comment: null },
  })
  const setParticipantAvailability = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    data: { status: 'available', roleKeys: ['player'], comment: null },
  })
  const getEventAvailabilitySummary = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    data: {
      ...mockSummary,
      roles: mockSummary.roles.map((role) => ({
        ...role,
        candidates: role.candidates.map((c) => ({ ...c, chancePercent: 50 })),
      })),
      chanceSource: 'estimated' as const,
    },
  })
  const chanceBreakdownOpen = vi.fn()

  await TestBed.configureTestingModule({
    imports: [AvailabilityPoll, NoopAnimationsModule],
    providers: [
      AvailabilityPersistService,
      {
        provide: AvailabilityApiService,
        useValue: { setMyAvailability, setParticipantAvailability, getEventAvailabilitySummary },
      },
      {
        provide: ProductAnalyticsService,
        useValue: {
          captureAvailabilityFirstSubmission: vi.fn(),
          eventContext: vi.fn().mockImplementation((event_id, season_id, troupe_id) => ({
            event_id, season_id, troupe_id, is_demo_troupe: false,
          })),
        },
      },
      { provide: ChanceBreakdownService, useValue: { open: chanceBreakdownOpen } },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
    ],
  }).compileComponents()

  const subjectId = options.subjectId ?? 'p1'
  const subject = {
    ...mockSummary.participants.find((p) => p.participantId === subjectId)!,
    status: options.initialStatus ?? mockSummary.participants.find((p) => p.participantId === subjectId)!.status,
    roleKeys: options.initialRoleKeys ?? mockSummary.participants.find((p) => p.participantId === subjectId)!.roleKeys,
  }

  const fixture = TestBed.createComponent(AvailabilityPoll)
  fixture.componentRef.setInput('seasonId', 'season-1')
  fixture.componentRef.setInput('eventId', 'event-1')
  fixture.componentRef.setInput('troupeId', 'troupe-1')
  fixture.componentRef.setInput('roleSlots', ROLE_TEMPLATES.cabaret)
  fixture.componentRef.setInput('summary', mockSummary)
  fixture.componentRef.setInput('subject', subject)
  fixture.componentRef.setInput('readOnly', options.readOnly ?? false)
  fixture.componentRef.setInput('proxyMode', options.proxyMode ?? false)
  fixture.componentRef.setInput('archived', false)
  fixture.componentRef.setInput('explainabilityEnabled', true)
  fixture.componentRef.setInput('currentUserId', 'user-1')
  fixture.detectChanges()
  await fixture.whenStable()
  fixture.detectChanges()

  return { fixture, setMyAvailability, setParticipantAvailability, getEventAvailabilitySummary, chanceBreakdownOpen }
}

describe('AvailabilityPoll', () => {
  it('shows a newly available coach immediately and refreshes chances after saving', async () => {
    const { fixture, setMyAvailability, getEventAvailabilitySummary } = await setupPoll({ initialStatus: 'available', initialRoleKeys: ['player'] })
    const subject = { ...mockSummary.participants[0], status: 'available' as const, roleKeys: ['player'] }
    const initial = { ...mockSummary, roleSlots: { player: 4, coach: 1 }, chanceSource: 'live' as const,
      participants: [subject, mockSummary.participants[1]], roles: [
        { roleKey: 'player', requiredCount: 4, candidates: [{ participantId: 'p1', displayName: 'Patrice', chancePercent: 50 }] },
        { roleKey: 'coach', requiredCount: 1, candidates: [{ participantId: 'p2', displayName: 'Alex', chancePercent: 100 }] },
      ] }
    const refreshed = { ...initial, participants: [{ ...subject, roleKeys: ['player', 'coach'] }, mockSummary.participants[1]],
      roles: [initial.roles[0], { ...initial.roles[1], candidates: [...initial.roles[1].candidates, { participantId: 'p1', displayName: 'Patrice', chancePercent: 50 }] }] }
    fixture.componentRef.setInput('roleSlots', { player: 4, coach: 1 })
    fixture.componentRef.setInput('subject', subject)
    fixture.componentRef.setInput('summary', initial)
    fixture.componentInstance.summaryPatch.subscribe(value => fixture.componentRef.setInput('summary', value))
    getEventAvailabilitySummary.mockResolvedValueOnce({ ok: true, status: 200, data: initial })
    getEventAvailabilitySummary.mockResolvedValueOnce({ ok: true, status: 200, data: refreshed })
    fixture.detectChanges()
    const rows = fixture.nativeElement.querySelectorAll('app-availability-poll-row')
    const coachRow = rows[2] as HTMLElement
    ;(coachRow.querySelector('.poll-row__stats-trigger') as HTMLButtonElement).click()
    await vi.waitFor(() => { fixture.detectChanges(); expect(coachRow.textContent).toContain('Alex') })
    let finishVote!: (value: unknown) => void
    setMyAvailability.mockImplementationOnce(() => new Promise(resolve => { finishVote = resolve }))
    const vote = (fixture.componentInstance as any).onRoleToggle('coach', true)
    fixture.detectChanges()
    expect(coachRow.textContent).toContain('Alex')
    expect(coachRow.textContent).toContain('Patrice')
    finishVote({ ok: true, status: 200, data: { status: 'available', roleKeys: ['player', 'coach'], comment: null } })
    await vote
    fixture.detectChanges()
    expect(getEventAvailabilitySummary).toHaveBeenCalledTimes(2)
    expect(coachRow.textContent).toContain('Patrice')
    expect(coachRow.querySelector('[data-testid="composition-draw-segment-p1"]')).toBeTruthy()
  })

  it('shows available people when the event has no role slots and explainability is enabled', async () => {
    const { fixture, getEventAvailabilitySummary } = await setupPoll()
    fixture.componentRef.setInput('roleSlots', {})
    fixture.componentRef.setInput('summary', { ...mockSummary, roleSlots: {}, roles: [] })
    fixture.detectChanges()
    const row = fixture.nativeElement.querySelectorAll('app-availability-poll-row')[1] as HTMLElement
    expect(row.textContent).toContain('1/2')
    ;(row.querySelector('.poll-row__stats-trigger') as HTMLButtonElement).click()
    fixture.detectChanges()
    const list = row.querySelector('[role="list"]') as HTMLElement
    expect(list).toBeTruthy()
    expect(list.textContent).toContain('Alex')
    expect(list.textContent).not.toContain('Patrice')
    expect(getEventAvailabilitySummary).not.toHaveBeenCalled()
  })

  it('shows recorded assignment without detail and keeps live candidates and count', async () => {
    const { fixture, getEventAvailabilitySummary, chanceBreakdownOpen } = await setupPoll()
    const updated = { ...mockSummary, roles: [{ ...mockSummary.roles[0], candidates: [
      { participantId: 'p2', displayName: 'Alex', chancePercent: 100, isCandidate: true },
      { participantId: 'p3', displayName: 'Camille', chancePercent: 37, selectionChanceAt: '2026-01-02T12:00:00Z', publishedAssignment: true, isCandidate: false },
    ] }, ...mockSummary.roles.slice(1)] }
    getEventAvailabilitySummary.mockResolvedValueOnce({ ok: true, status: 200, data: updated })
    fixture.componentInstance.summaryPatch.subscribe(value => fixture.componentRef.setInput('summary', value))
    const row = fixture.nativeElement.querySelectorAll('app-availability-poll-row')[1] as HTMLElement
    expect(row.textContent).toContain('1/12')
    ;(row.querySelector('.poll-row__stats-trigger') as HTMLButtonElement).click()
    await vi.waitFor(() => {
      fixture.detectChanges()
      expect(row.querySelector('app-availability-recorded-candidates')).toBeTruthy()
    })
    expect(row.textContent).toContain('1/12')
    const selected = row.querySelector('[data-testid="composition-draw-segment-p3"]') as HTMLButtonElement
    const other = row.querySelector('[data-testid="composition-draw-segment-p2"]') as HTMLButtonElement
    expect(selected.title).toContain('37 %')
    expect(row.textContent).not.toContain('02/01/2026')
    selected.click()
    expect(chanceBreakdownOpen).toHaveBeenCalledWith(expect.objectContaining({ participantId: 'p3', roleKey: 'player' }))
    other.click()
    expect(chanceBreakdownOpen).toHaveBeenCalledWith(expect.objectContaining({ participantId: 'p2', roleKey: 'player' }))
  })

  it('shows the dated role photograph without substituting a missing candidate value', async () => {
    const { fixture, getEventAvailabilitySummary } = await setupPoll()
    const updated = { ...mockSummary, chanceSource: 'baseline' as const, roles: [{ ...mockSummary.roles[0],
      chanceSnapshotAt: '2026-01-02T12:00:00Z', candidates: [
        { participantId: 'p2', displayName: 'Alex', chancePercent: 67 },
        { participantId: 'p3', displayName: 'Camille', chancePercent: null },
      ] }, ...mockSummary.roles.slice(1)] }
    getEventAvailabilitySummary.mockResolvedValueOnce({ ok: true, status: 200, data: updated })
    fixture.componentInstance.summaryPatch.subscribe(value => fixture.componentRef.setInput('summary', value))
    const row = fixture.nativeElement.querySelectorAll('app-availability-poll-row')[1] as HTMLElement
    ;(row.querySelector('.poll-row__stats-trigger') as HTMLButtonElement).click()
    await vi.waitFor(() => { fixture.detectChanges(); expect(row.textContent).toContain('Capture de référence du 02/01/2026') })
    expect(row.querySelector('[data-testid="composition-draw-segment-p2"]')).toBeTruthy()
    const missing = row.querySelector('.recorded-missing') as HTMLButtonElement
    expect(missing.textContent).toContain('Camille')
    expect(missing.disabled).toBe(false)
    expect(missing.textContent).not.toContain('%')
    expect(row.textContent).not.toContain('La capture ne couvre pas tous les candidats affichés.')
  })

  it('opens the selected person when every role photograph value is missing', async () => {
    const { fixture, getEventAvailabilitySummary, chanceBreakdownOpen } = await setupPoll()
    const updated = { ...mockSummary, chanceSource: 'baseline' as const, roles: [{ ...mockSummary.roles[0], candidates: [
      { participantId: 'p2', displayName: 'Alex', chancePercent: null, publishedAssignment: true },
      { participantId: 'p3', displayName: 'Camille', chancePercent: null },
    ] }, ...mockSummary.roles.slice(1)] }
    getEventAvailabilitySummary.mockResolvedValueOnce({ ok: true, status: 200, data: updated })
    fixture.componentInstance.summaryPatch.subscribe(value => fixture.componentRef.setInput('summary', value))
    const row = fixture.nativeElement.querySelectorAll('app-availability-poll-row')[1] as HTMLElement
    ;(row.querySelector('.poll-row__stats-trigger') as HTMLButtonElement).click()
    await vi.waitFor(() => { fixture.detectChanges(); expect(row.querySelectorAll('.recorded-missing')).toHaveLength(2) })
    const [selected, other] = Array.from(row.querySelectorAll('.recorded-missing')) as HTMLButtonElement[]
    expect(selected.disabled).toBe(false)
    expect(other.disabled).toBe(false)
    selected.click()
    other.click()
    expect(chanceBreakdownOpen).toHaveBeenCalledTimes(2)
    expect(chanceBreakdownOpen).toHaveBeenCalledWith(expect.objectContaining({ participantId: 'p2', roleKey: 'player' }))
    expect(chanceBreakdownOpen).toHaveBeenCalledWith(expect.objectContaining({ participantId: 'p3', roleKey: 'player' }))
  })

  it('opens an available candidate when no one has a captured value', async () => {
    const { fixture, getEventAvailabilitySummary, chanceBreakdownOpen } = await setupPoll()
    const updated = { ...mockSummary, chanceSource: 'baseline' as const, roles: [{ ...mockSummary.roles[0], candidates: [
      { participantId: 'p3', displayName: 'Camille', chancePercent: null, isCandidate: true },
    ] }, ...mockSummary.roles.slice(1)] }
    getEventAvailabilitySummary.mockResolvedValueOnce({ ok: true, status: 200, data: updated })
    fixture.componentInstance.summaryPatch.subscribe(value => fixture.componentRef.setInput('summary', value))
    const row = fixture.nativeElement.querySelectorAll('app-availability-poll-row')[1] as HTMLElement
    ;(row.querySelector('.poll-row__stats-trigger') as HTMLButtonElement).click()
    await vi.waitFor(() => { fixture.detectChanges(); expect(row.querySelector('.recorded-missing')).toBeTruthy() })
    const candidate = row.querySelector('.recorded-missing') as HTMLButtonElement
    expect(candidate.disabled).toBe(false)
    candidate.click()
    expect(chanceBreakdownOpen).toHaveBeenCalledWith(expect.objectContaining({ participantId: 'p3', roleKey: 'player' }))
  })

  it('maps a successful Dispos trigger to its bounded analytics entry point', async () => {
    const { fixture, chanceBreakdownOpen } = await setupPoll()
    fixture.componentRef.setInput('actorScope', 'event_organizer')
    fixture.componentRef.setInput('summary', {
      ...mockSummary,
      roles: [{
        ...mockSummary.roles[0],
        candidates: [{ ...mockSummary.roles[0].candidates[0], chancePercent: 50 }],
      }, ...mockSummary.roles.slice(1)],
    })
    await (fixture.componentInstance as any).onPoolSegmentTap(
      { participantId: 'p2', chancePercent: 50 },
      'player',
    )

    expect(chanceBreakdownOpen).toHaveBeenCalledWith(expect.objectContaining({
      analyticsContext: {
        event_id: 'event-1', season_id: 'season-1', troupe_id: 'troupe-1',
        is_demo_troupe: false, actor_scope: 'event_organizer',
      },
      entryPoint: 'dispos_poll',
    }))
    expect(chanceBreakdownOpen.mock.calls[0][0]).not.toHaveProperty('formulaId')
  })

  it('does not open a breakdown when the Dispos candidate has no chance', async () => {
    const { fixture, chanceBreakdownOpen } = await setupPoll()

    await (fixture.componentInstance as any).onPoolSegmentTap(
      { participantId: 'p2', chancePercent: 0 },
      'player',
    )

    expect(chanceBreakdownOpen).not.toHaveBeenCalled()
  })

  it.each(['vote', 'comment'])('serializes all poll writes while %s is pending', async first => {
    const { fixture, setMyAvailability } = await setupPoll({ initialStatus: 'available', initialRoleKeys: ['player', 'volunteer'] })
    fixture.componentRef.setInput('roleSlots', ROLE_TEMPLATES.match)
    const comp = fixture.componentInstance as any
    comp.onCommentInput('Draft preserved')
    let release!: (value: unknown) => void
    setMyAvailability.mockImplementationOnce(() => new Promise(resolve => { release = resolve }))
    const pending = first === 'vote' ? comp.onRoleToggle('mc', true) : comp.saveComment()
    fixture.detectChanges()
    expect([...fixture.nativeElement.querySelectorAll('input[type="checkbox"]')].every((el: any) => el.disabled)).toBe(true)
    expect(fixture.nativeElement.querySelector('.availability-poll__clear').disabled).toBe(true)
    expect(fixture.nativeElement.querySelector('.availability-poll__comment-save').disabled).toBe(true)
    expect(fixture.nativeElement.querySelector('textarea').readOnly).toBe(true)
    await comp.clearResponse()
    await comp.onUnavailableToggle(true)
    await comp.onAvailableFlatToggle(true)
    await comp.onRoleToggle('player', false)
    await comp.saveComment()
    await comp.persistVote('direct', 'unknown', [])
    expect(setMyAvailability).toHaveBeenCalledTimes(1)
    release({ ok: true, status: 200, data: { status: 'available', roleKeys: ['player', 'volunteer'], comment: 'Draft preserved' } })
    await pending
    fixture.detectChanges()
    expect(comp.busy()).toBe(false)
    expect(fixture.nativeElement.querySelector('.availability-poll__clear').disabled).toBe(false)
    await comp.clearResponse()
    expect(setMyAvailability).toHaveBeenCalledTimes(2)
    expect(setMyAvailability).toHaveBeenLastCalledWith('season-1', 'event-1', expect.objectContaining({ status: 'unknown', roleKeys: [] }))
  })

  it('serializes a held clear against comment and votes without resurrecting availability', async () => {
    const { fixture, setMyAvailability } = await setupPoll({ initialStatus: 'available', initialRoleKeys: ['volunteer'] })
    const comp = fixture.componentInstance as any
    let release!: (value: unknown) => void
    setMyAvailability.mockImplementationOnce(() => new Promise(resolve => { release = resolve }))
    comp.onCommentInput('Draft')
    const pending = comp.clearResponse()
    await comp.saveComment()
    await comp.onRoleToggle('player', true)
    expect(setMyAvailability).toHaveBeenCalledTimes(1)
    release({ ok: true, status: 200, data: { status: 'unknown', roleKeys: [], comment: null } })
    await pending
    expect(setMyAvailability.mock.calls[0][2]).toMatchObject({ status: 'unknown', roleKeys: [] })
  })

  it.each([false, true])('renders locked volunteer, help and correct clear target (proxy=%s)', async proxyMode => {
    const { fixture, setMyAvailability, setParticipantAvailability } = await setupPoll({ proxyMode, initialStatus: 'available', initialRoleKeys: ['volunteer'] })
    fixture.componentRef.setInput('roleSlots', ROLE_TEMPLATES.match)
    fixture.detectChanges()
    const row = [...fixture.nativeElement.querySelectorAll('app-availability-poll-row')].find((el: any) => el.textContent.includes('Bénévole')) as HTMLElement
    const input = row.querySelector('input')!
    expect(input.checked).toBe(true)
    expect(input.disabled).toBe(true)
    const help = row.querySelector('button[aria-label="Pourquoi bénévole est obligatoire"]') as HTMLButtonElement
    help.click()
    fixture.detectChanges()
    expect(row.textContent).toContain('Quand tu es disponible, tu es aussi disponible comme bénévole.')
    const clear = fixture.nativeElement.querySelector('.availability-poll__clear') as HTMLButtonElement
    expect(clear.textContent).toBe(proxyMode ? 'Effacer la réponse' : 'Effacer ma réponse')
    clear.click()
    await fixture.whenStable()
    const api = proxyMode ? setParticipantAvailability : setMyAvailability
    expect(api.mock.calls[0].at(-1)).toMatchObject({ status: 'unknown', roleKeys: [] })
    if (proxyMode) expect(api.mock.calls[0][2]).toBe('p1')
    fixture.componentRef.setInput('readOnly', true)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.availability-poll__clear')).toBeNull()
  })

  it('locks volunteer while allowing explicit unknown and unavailable transitions', async () => {
    const { fixture, setMyAvailability } = await setupPoll({ initialStatus: 'available', initialRoleKeys: ['player', 'volunteer'] })
    fixture.componentRef.setInput('roleSlots', ROLE_TEMPLATES.match)
    fixture.detectChanges()
    const comp = fixture.componentInstance as any
    await comp.onRoleToggle('volunteer', false)
    expect(setMyAvailability).not.toHaveBeenCalled()
    await comp.onRoleToggle('player', false)
    expect(setMyAvailability).toHaveBeenLastCalledWith('season-1', 'event-1', expect.objectContaining({ status: 'available', roleKeys: ['volunteer'] }))
    await comp.clearResponse()
    expect(setMyAvailability).toHaveBeenLastCalledWith('season-1', 'event-1', expect.objectContaining({ status: 'unknown', roleKeys: [] }))
    await comp.onUnavailableToggle(true)
    expect(setMyAvailability).toHaveBeenLastCalledWith('season-1', 'event-1', expect.objectContaining({ status: 'unavailable', roleKeys: [] }))
  })

  it.each([false, true])('adds volunteer to any first optional vote (proxy=%s)', async proxyMode => {
    const { fixture, setMyAvailability, setParticipantAvailability } = await setupPoll({ proxyMode })
    fixture.componentRef.setInput('roleSlots', ROLE_TEMPLATES.match)
    fixture.detectChanges()
    await (fixture.componentInstance as any).onRoleToggle('mc', true)
    const call = (proxyMode ? setParticipantAvailability : setMyAvailability).mock.calls[0]
    expect(call[call.length - 1]).toMatchObject({ status: 'available', roleKeys: ['mc', 'volunteer'], applyVolunteerRule: true })
  })

  it('renders poll rows without Moi/Tous toggle', async () => {
    const { fixture } = await setupPoll()
    const el = fixture.nativeElement as HTMLElement
    expect(el.textContent).toContain('Pas disponible')
    expect(el.textContent).toContain('Comédien·ne')
    expect(el.textContent).not.toContain('Moi')
    expect(el.textContent).not.toContain('Tous')
  })

  it('saves vote immediately when checking a role', async () => {
    const { fixture, setMyAvailability } = await setupPoll()
    fixture.componentRef.setInput('actorScope', 'event_organizer')
    fixture.componentRef.setInput('availabilityOpenedAt', '2026-01-01T00:00:00.000Z')
    const comp = fixture.componentInstance as unknown as {
      onRoleToggle: (roleKey: string, checked: boolean) => Promise<void>
    }
    await comp.onRoleToggle('player', true)
    await fixture.whenStable()

    expect(setMyAvailability).toHaveBeenCalledWith(
      'season-1',
      'event-1',
      expect.objectContaining({ status: 'available', roleKeys: ['player'] }),
    )
    expect(TestBed.inject(ProductAnalyticsService).captureAvailabilityFirstSubmission).toHaveBeenCalledWith(
      expect.objectContaining({ actor_scope: 'event_organizer' }),
      expect.objectContaining({ is_proxy: false }),
    )
  })

  it('checks only the toggled role on first vote', async () => {
    const { fixture, setMyAvailability } = await setupPoll({
      initialStatus: 'unknown',
      initialRoleKeys: [],
    })
    fixture.componentRef.setInput('roleSlots', ROLE_TEMPLATES.cabaret)
    fixture.detectChanges()

    const comp = fixture.componentInstance as unknown as {
      onRoleToggle: (roleKey: string, checked: boolean) => Promise<void>
    }
    await comp.onRoleToggle('dj', true)
    await fixture.whenStable()

    expect(setMyAvailability).toHaveBeenCalledWith(
      'season-1',
      'event-1',
      expect.objectContaining({ status: 'available', roleKeys: ['dj'] }),
    )
  })

  it('sets unavailable when checking Indispo', async () => {
    const { fixture, setMyAvailability } = await setupPoll({
      initialStatus: 'available',
      initialRoleKeys: ['player'],
    })
    const comp = fixture.componentInstance as unknown as {
      onUnavailableToggle: (checked: boolean) => Promise<void>
    }
    await comp.onUnavailableToggle(true)
    await fixture.whenStable()

    expect(setMyAvailability).toHaveBeenCalledWith(
      'season-1',
      'event-1',
      expect.objectContaining({ status: 'unavailable', roleKeys: [] }),
    )
  })

  it('checking a role while Indispo clears unavailable status', async () => {
    const { fixture, setMyAvailability } = await setupPoll({
      initialStatus: 'unavailable',
      initialRoleKeys: [],
    })
    const comp = fixture.componentInstance as unknown as {
      onRoleToggle: (roleKey: string, checked: boolean) => Promise<void>
      rolesDisabled: () => boolean
    }
    expect(comp.rolesDisabled()).toBe(false)
    await comp.onRoleToggle('player', true)
    await fixture.whenStable()

    expect(setMyAvailability).toHaveBeenCalledWith(
      'season-1',
      'event-1',
      expect.objectContaining({ status: 'available', roleKeys: ['player'] }),
    )
  })

  it('uses proxy API when proxyMode is true', async () => {
    const { fixture, setParticipantAvailability, setMyAvailability } = await setupPoll({
      subjectId: 'p2',
      proxyMode: true,
    })
    const comp = fixture.componentInstance as unknown as {
      onRoleToggle: (roleKey: string, checked: boolean) => Promise<void>
    }
    await comp.onRoleToggle('player', true)
    await fixture.whenStable()

    expect(setParticipantAvailability).toHaveBeenCalled()
    expect(setMyAvailability).not.toHaveBeenCalled()
  })

  it('caps gauge at 100 percent for overflow candidates', async () => {
    const { fixture } = await setupPoll()
    const comp = fixture.componentInstance as unknown as {
      roleFillPercent: (roleKey: string) => number
      roleCounterText: (roleKey: string) => string
    }
    expect(comp.roleFillPercent('player')).toBe(8)
    expect(comp.roleCounterText('player')).toBe('1/12')
  })

  it('loads chances lazily on first pool expand', async () => {
    const { fixture, getEventAvailabilitySummary } = await setupPoll()
    const comp = fixture.componentInstance as unknown as {
      onPoolTrigger: (rowKey: string) => Promise<void>
    }
    await comp.onPoolTrigger('role:player')
    await fixture.whenStable()

    expect(getEventAvailabilitySummary).toHaveBeenCalledWith('season-1', 'event-1', true)
  })

  it('shows pool skeleton while chances load on expand (PERF-13)', async () => {
    let resolveSummary: (value: unknown) => void = () => {}
    const summaryPromise = new Promise((resolve) => {
      resolveSummary = resolve
    })
    const getEventAvailabilitySummary = vi.fn().mockReturnValue(summaryPromise)

    await TestBed.configureTestingModule({
      imports: [AvailabilityPoll, NoopAnimationsModule],
      providers: [
        AvailabilityPersistService,
        {
          provide: AvailabilityApiService,
          useValue: {
            setMyAvailability: vi.fn(),
            setParticipantAvailability: vi.fn(),
            getEventAvailabilitySummary,
          },
        },
        {
          provide: ProductAnalyticsService,
          useValue: {
            captureAvailabilityFirstSubmission: vi.fn(),
            eventContext: vi.fn().mockReturnValue({}),
          },
        },
        { provide: MatSnackBar, useValue: { open: vi.fn() } },
      ],
    }).compileComponents()

    const fixture = TestBed.createComponent(AvailabilityPoll)
    fixture.componentRef.setInput('seasonId', 'season-1')
    fixture.componentRef.setInput('eventId', 'event-1')
    fixture.componentRef.setInput('troupeId', 'troupe-1')
    fixture.componentRef.setInput('roleSlots', ROLE_TEMPLATES.cabaret)
    fixture.componentRef.setInput('summary', mockSummary)
    fixture.componentRef.setInput('subject', mockSummary.participants[0])
    fixture.componentRef.setInput('explainabilityEnabled', true)
    fixture.componentRef.setInput('currentUserId', 'user-1')
    fixture.componentInstance.summaryPatch.subscribe((next) => {
      fixture.componentRef.setInput('summary', next)
    })
    fixture.detectChanges()

    const comp = fixture.componentInstance as unknown as {
      onPoolTrigger: (rowKey: string) => Promise<void>
      loadingChances: () => boolean
    }
    void comp.onPoolTrigger('role:player')
    fixture.detectChanges()

    expect(comp.loadingChances()).toBe(true)
    expect(fixture.nativeElement.querySelector('.poll-row__pool-loading')).toBeTruthy()
    expect(getEventAvailabilitySummary).toHaveBeenCalledWith('season-1', 'event-1', true)

    resolveSummary({
      ok: true,
      status: 200,
      data: {
        ...mockSummary,
        roles: mockSummary.roles.map((role) => ({
          ...role,
          candidates: role.candidates.map((c) => ({ ...c, chancePercent: 50 })),
        })),
        chanceSource: 'estimated' as const,
      },
    })
    await fixture.whenStable()
    fixture.detectChanges()

    expect(comp.loadingChances()).toBe(false)
    expect(fixture.nativeElement.querySelector('.poll-row__pool-loading')).toBeFalsy()
    expect(fixture.nativeElement.querySelector('app-composition-pool-preview')).toBeTruthy()
  })

  it('shows neutral pool without fake zero percent when explainability is disabled', async () => {
    const { fixture, getEventAvailabilitySummary } = await setupPoll()
    fixture.componentRef.setInput('explainabilityEnabled', false)
    fixture.detectChanges()

    const comp = fixture.componentInstance as unknown as {
      onPoolTrigger: (rowKey: string) => Promise<void>
      rolePoolShowNeutral: (roleKey: string) => boolean
      rolePoolShowChancePreview: (roleKey: string) => boolean
      poolSegments: (roleKey: string) => unknown[]
    }
    expect(comp.rolePoolShowNeutral('player')).toBe(true)
    expect(comp.rolePoolShowChancePreview('player')).toBe(false)
    expect(comp.poolSegments('player')).toEqual([])

    await comp.onPoolTrigger('role:player')
    await fixture.whenStable()
    fixture.detectChanges()

    expect(getEventAvailabilitySummary).not.toHaveBeenCalled()
    const el = fixture.nativeElement as HTMLElement
    expect(el.querySelector('.poll-row__pool-neutral')).toBeTruthy()
    expect(el.querySelector('app-composition-pool-preview')).toBeFalsy()
  })

  it('shows a confirmed assignment in an expanded manual-only role without chances', async () => {
    const { fixture, getEventAvailabilitySummary } = await setupPoll()
    fixture.componentRef.setInput('explainabilityEnabled', false)
    fixture.componentRef.setInput('summary', { ...mockSummary, roles: [{ ...mockSummary.roles[0], candidates: [
      { ...mockSummary.roles[0].candidates[0], publishedAssignment: true, participationStatus: 'confirmed' },
    ] }] })
    fixture.detectChanges()
    const comp = fixture.componentInstance as unknown as { onPoolTrigger: (rowKey: string) => Promise<void> }
    await comp.onPoolTrigger('role:player')
    await fixture.whenStable()
    fixture.detectChanges()
    const el = fixture.nativeElement as HTMLElement
    expect(el.querySelector('.recorded-neutral')?.textContent).toContain('Alex')
    expect(el.querySelector('.recorded-neutral')?.textContent).toContain('Confirmé')
    expect(el.querySelector('app-composition-pool-preview')).toBeNull()
    expect(getEventAvailabilitySummary).not.toHaveBeenCalled()
  })

  it('shows unavailable respondents as a neutral pool with explainability enabled', async () => {
    const { fixture, getEventAvailabilitySummary } = await setupPoll()
    fixture.componentRef.setInput('summary', {
      ...mockSummary,
      participants: [
        ...mockSummary.participants,
        {
          participantId: 'p3',
          userId: 'user-3',
          displayName: 'Camille',
          avatarUrl: null,
          status: 'unavailable' as const,
          roleKeys: [],
          comment: null,
        },
      ],
    })
    fixture.detectChanges()

    const unavailableRow = fixture.nativeElement.querySelector('app-availability-poll-row') as HTMLElement
    ;(unavailableRow.querySelector('.poll-row__gauge-trigger') as HTMLButtonElement).click()
    await fixture.whenStable()
    fixture.detectChanges()

    expect(getEventAvailabilitySummary).not.toHaveBeenCalled()
    expect(unavailableRow.querySelector('.poll-row__pool-neutral')?.textContent).toContain('Camille')
  })

  it('saves comment without changing vote scope', async () => {
    const { fixture, setMyAvailability } = await setupPoll({
      initialStatus: 'available',
      initialRoleKeys: ['player'],
    })
    const comp = fixture.componentInstance as unknown as {
      onCommentInput: (value: string) => void
      saveComment: () => Promise<void>
    }
    comp.onCommentInput('Je serai en retard')
    await comp.saveComment()
    await fixture.whenStable()

    expect(setMyAvailability).toHaveBeenCalledWith(
      'season-1',
      'event-1',
      expect.objectContaining({
        comment: 'Je serai en retard',
        status: 'available',
        roleKeys: ['player'],
      }),
    )
  })
  it('autosaves unknown when the final explicit role is unchecked', async () => {
    const { fixture, setMyAvailability } = await setupPoll({ initialStatus: 'available', initialRoleKeys: ['dj'] })
    await (fixture.componentInstance as any).onRoleToggle('dj', false)
    expect(setMyAvailability).toHaveBeenCalledWith('season-1', 'event-1', expect.objectContaining({ status: 'unknown', roleKeys: [] }))
  })

  it('requires an explicit role before saving a comment on a legacy general response', async () => {
    const { fixture, setMyAvailability } = await setupPoll({ initialStatus: 'available', initialRoleKeys: [] })
    const component = fixture.componentInstance as any
    fixture.componentRef.setInput('roleSlots', ROLE_TEMPLATES.match)
    fixture.detectChanges()
    component.onCommentInput('Brouillon conservé')
    await component.saveComment()
    fixture.detectChanges()
    expect(setMyAvailability).not.toHaveBeenCalled()
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Choisis au moins un rôle')
    expect(component.commentText()).toBe('Brouillon conservé')
  })

})
